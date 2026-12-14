import { z } from 'zod';

/** Opaque Home Assistant card configuration: preserved exactly as configured. */
export interface CardConfig {
  type: string;
  [key: string]: unknown;
}

export interface HaTouchPage {
  id: string;
  title: string;
  cards: unknown[];
}

export interface HaTouchModal {
  title: string;
  card: unknown;
}

export interface HaTouchConfig {
  type: 'custom:ha-touch';
  title?: string;
  pages: HaTouchPage[];
  modal?: HaTouchModal;
}

const PAGE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Home Assistant card metadata that may accompany any Lovelace card config.
 * HA Touch accepts and ignores these; it never interprets them.
 */
const HA_CARD_METADATA = {
  index: z.unknown().optional(),
  view_index: z.unknown().optional(),
  view_layout: z.unknown().optional(),
  layout_options: z.unknown().optional(),
  grid_options: z.unknown().optional(),
  visibility: z.unknown().optional(),
  disabled: z.unknown().optional(),
} as const;

const titleSchema = z.string({
  error: 'Title is required.',
}).refine((value) => value.trim().length > 0, {
  error: 'Title must not be blank.',
});

const pageSchema = z.strictObject({
  id: z
    .string({ error: 'Page id must be a string.' })
    .regex(PAGE_ID, {
      error: 'Page id must be lowercase letters and digits separated by single hyphens.',
    }),
  title: titleSchema,
  cards: z
    .array(z.unknown(), { error: 'Cards must be an array.' })
    .min(1, { error: 'At least one card is required.' }),
});

const pagesSchema = z
  .array(pageSchema, { error: 'Pages must be an array.' })
  .min(1, { error: 'At least one page is required.' })
  .superRefine((pages, ctx) => {
    const seen = new Map<string, number>();
    pages.forEach((page, index) => {
      const first = seen.get(page.id);
      if (first === undefined) {
        seen.set(page.id, index);
        return;
      }
      ctx.addIssue({
        code: 'custom',
        path: [index, 'id'],
        message: `Page id "${page.id}" duplicates pages[${first}].id.`,
      });
    });
  });

const modalSchema = z.strictObject({
  title: titleSchema,
  // Missing modal.card is accepted here so the rest of the shell still renders;
  // the slot reports it inline when the modal is opened.
  card: z.unknown().optional(),
});

const shellSchema = z.strictObject({
  type: z.literal('custom:ha-touch', {
    error: 'type must be "custom:ha-touch".',
  }),
  title: titleSchema.optional(),
  pages: pagesSchema,
  modal: modalSchema.optional(),
  ...HA_CARD_METADATA,
});

const cardConfigSchema = z.custom<CardConfig>(
  (value): value is CardConfig => isCardConfig(value),
  { error: 'Expected a card object with a nonblank type.' },
);

function isCardConfig(value: unknown): value is CardConfig {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  if (!('type' in value)) {
    return false;
  }
  const type = value.type;
  return typeof type === 'string' && type.length > 0 && !/\s/.test(type);
}

function formatPath(path: readonly PropertyKey[]): string {
  let formatted = '';
  for (const segment of path) {
    if (typeof segment === 'number') {
      formatted += `[${segment}]`;
    } else if (formatted === '') {
      formatted = String(segment);
    } else {
      formatted += `.${String(segment)}`;
    }
  }
  return formatted;
}

/**
 * Validates the HA Touch shell configuration.
 *
 * Throws synchronously, which is the documented `setConfig` contract for
 * configuration errors. Card slots stay opaque here and are validated when they
 * mount.
 */
export function parseConfig(input: unknown): HaTouchConfig {
  const result = shellSchema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues.flatMap((issue) => {
      if (issue.code === 'unrecognized_keys') {
        return issue.keys.map((key) => {
          const path = formatPath([...issue.path, key]);
          return `${path}: Unrecognized key "${key}".`;
        });
      }
      const path = formatPath(issue.path);
      return [path === '' ? issue.message : `${path}: ${issue.message}`];
    });
    throw new Error(`HA Touch: ${details.join('; ')}`);
  }
  const parsed = result.data;
  const config: HaTouchConfig = {
    type: parsed.type,
    pages: parsed.pages,
  };
  if (parsed.title !== undefined) {
    config.title = parsed.title;
  }
  if (parsed.modal !== undefined) {
    config.modal = { title: parsed.modal.title, card: parsed.modal.card };
  }
  return config;
}

/**
 * Validates one card slot. Returns the original object, so nested references,
 * identifiers, falsy options, and unknown keys survive unchanged.
 */
export function parseCardConfig(input: unknown): CardConfig {
  const result = cardConfigSchema.safeParse(input);
  if (!result.success) {
    throw new Error('Expected a card object with a nonblank type.');
  }
  return result.data;
}