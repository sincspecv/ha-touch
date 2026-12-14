import { z } from 'zod';

/** Opaque Home Assistant card configuration: preserved exactly as configured. */
export interface CardConfig {
  type: string;
  [key: string]: unknown;
}

export type NavigationMode = 'auto' | 'rail' | 'tabs';
export type AppearanceMode = 'auto' | 'light' | 'dark';
export type PageIcon =
  | 'home'
  | 'media'
  | 'camera'
  | 'climate'
  | 'light'
  | 'list'
  | 'calendar'
  | 'grid';

export interface HaTouchPage {
  id: string;
  title: string;
  icon?: PageIcon;
  /** Wide-layout column spans (1-12), one per card. */
  spans?: number[];
  cards: unknown[];
}

export interface HaTouchModal {
  title: string;
  card: unknown;
}

export interface HaTouchConfig {
  type: 'custom:ha-touch';
  title?: string;
  navigation?: NavigationMode;
  appearance?: AppearanceMode;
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

const ICONS = [
  'home',
  'media',
  'camera',
  'climate',
  'light',
  'list',
  'calendar',
  'grid',
] as const;

const pageSchema = z
  .strictObject({
    id: z
      .string({ error: 'Page id must be a string.' })
      .regex(PAGE_ID, {
        error: 'Page id must be lowercase letters and digits separated by single hyphens.',
      }),
    title: titleSchema,
    icon: z.enum(ICONS, {
      error: `Icon must be one of: ${ICONS.join(', ')}.`,
    }).optional(),
    spans: z
      .array(z.number().int().min(1).max(12), {
        error: 'Spans must be integers between 1 and 12.',
      })
      .optional(),
    cards: z
      .array(z.unknown(), { error: 'Cards must be an array.' })
      .min(1, { error: 'At least one card is required.' }),
  })
  .superRefine((page, ctx) => {
    if (page.spans !== undefined && page.spans.length !== page.cards.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['spans'],
        message: 'Spans must have one entry per card.',
      });
    }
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
  navigation: z.enum(['auto', 'rail', 'tabs'], {
    error: 'Navigation must be one of: auto, rail, tabs.',
  }).optional(),
  appearance: z.enum(['auto', 'light', 'dark'], {
    error: 'Appearance must be one of: auto, light, dark.',
  }).optional(),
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
  const pages: HaTouchPage[] = parsed.pages.map((page) => {
    const entry: HaTouchPage = {
      id: page.id,
      title: page.title,
      cards: page.cards,
    };
    if (page.icon !== undefined) {
      entry.icon = page.icon;
    }
    if (page.spans !== undefined) {
      entry.spans = page.spans;
    }
    return entry;
  });
  const config: HaTouchConfig = {
    type: parsed.type,
    pages,
  };
  if (parsed.title !== undefined) {
    config.title = parsed.title;
  }
  if (parsed.navigation !== undefined) {
    config.navigation = parsed.navigation;
  }
  if (parsed.appearance !== undefined) {
    config.appearance = parsed.appearance;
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