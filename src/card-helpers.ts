import type { CardConfig } from './config';

/** The Home Assistant `hass` object, forwarded verbatim and never inspected. */
export type Hass = object;

/** A card element produced by Home Assistant's own card factory. */
export interface EmbeddedCard extends HTMLElement {
  hass?: Hass;
  setConfig(config: CardConfig): void;
}

interface CardHelpers {
  createCardElement(config: CardConfig): unknown;
}

interface HaTouchWindow extends Window {
  loadCardHelpers?: () => Promise<CardHelpers>;
}

const ATTEMPT_DEADLINE_MS = 5_000;
const DISPOSED_MESSAGE = 'Card load was disposed.';
const UNAVAILABLE_MESSAGE =
  'Home Assistant card helpers are unavailable. Open HA Touch in a Home Assistant dashboard.';
const INVALID_CUSTOM_NAME = /^[a-z][a-z0-9._-]*-[a-z0-9._-]*$/;
const RESERVED_ELEMENT_NAMES: Record<string, true> = {
  'annotation-xml': true,
  'color-profile': true,
  'font-face': true,
};

export class CardLoadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CardLoadError';
  }
}

/**
 * Creates one card through the documented Home Assistant helper API.
 *
 * Version-sensitive behavior is contained here: the factory can return an element
 * that is not yet upgraded, and Home Assistant reports a failed lazy configuration
 * by emitting `ll-rebuild` on that element. The attempt is bounded by one 5 second
 * deadline and by the caller's abort signal.
 */
export async function createEmbeddedCard(
  config: CardConfig,
  signal: AbortSignal,
): Promise<EmbeddedCard> {
  const type = config.type;
  if (signal.aborted) {
    throw new CardLoadError(DISPOSED_MESSAGE);
  }

  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), ATTEMPT_DEADLINE_MS);

  const helpersTimeout = (): CardLoadError =>
    new CardLoadError(
      `Could not load ${type}: Home Assistant card helpers did not respond.`,
    );
  const registrationTimeout = (): CardLoadError =>
    new CardLoadError(
      `Custom card ${type} is not registered. Install its dashboard resource and reload.`,
    );
  const readinessTimeout = (): CardLoadError =>
    new CardLoadError(`Could not load ${type}: the card did not become ready.`);

  try {
    let helpers: CardHelpers;
    try {
      helpers = await waitFor(
        requestHelpers(),
        deadline.signal,
        helpersTimeout,
        signal,
      );
    } catch (error) {
      throw asLoadError(error, type);
    }
    if (signal.aborted) {
      throw new CardLoadError(DISPOSED_MESSAGE);
    }

    const customName = type.startsWith('custom:')
      ? type.slice('custom:'.length)
      : null;
    if (customName !== null) {
      if (!isValidCustomElementName(customName)) {
        throw new CardLoadError(`Invalid custom card type: ${type}.`);
      }
      if (customElements.get(customName) === undefined) {
        const definition = customElements.whenDefined(customName).catch(() => {
          throw new CardLoadError(`Invalid custom card type: ${type}.`);
        });
        await waitFor(definition, deadline.signal, registrationTimeout, signal);
      }
    }
    if (signal.aborted) {
      throw new CardLoadError(DISPOSED_MESSAGE);
    }

    const created = callFactory(helpers, config, type);
    if (!(created instanceof HTMLElement)) {
      throw new CardLoadError(
        `Could not load ${type}: the card factory did not return an element.`,
      );
    }
    if (isConfigured(created)) {
      return created;
    }
    return await awaitLazyUpgrade(created, {
      type,
      helpers,
      config,
      deadline,
      signal,
      readinessTimeout,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function requestHelpers(): Promise<CardHelpers> {
  const haWindow: HaTouchWindow = window;
  const loadHelpers = haWindow.loadCardHelpers;
  if (typeof loadHelpers !== 'function') {
    throw new CardLoadError(UNAVAILABLE_MESSAGE);
  }
  const helpers: unknown = await loadHelpers();
  if (!isCardHelpers(helpers)) {
    throw new CardLoadError(UNAVAILABLE_MESSAGE);
  }
  return helpers;
}

function isCardHelpers(value: unknown): value is CardHelpers {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  if (!('createCardElement' in value)) {
    return false;
  }
  return typeof value.createCardElement === 'function';
}

function isValidCustomElementName(name: string): boolean {
  return INVALID_CUSTOM_NAME.test(name) && RESERVED_ELEMENT_NAMES[name] !== true;
}

function isConfigured(element: HTMLElement): element is EmbeddedCard {
  if (!('setConfig' in element)) {
    return false;
  }
  return typeof element.setConfig === 'function';
}

function callFactory(
  helpers: CardHelpers,
  config: CardConfig,
  type: string,
): unknown {
  try {
    // The original object and the helper's own receiver are required.
    return helpers.createCardElement(config);
  } catch (error) {
    throw new CardLoadError(`Could not load ${type}: ${reasonOf(error)}`);
  }
}

interface LazyContext {
  type: string;
  helpers: CardHelpers;
  config: CardConfig;
  deadline: AbortController;
  signal: AbortSignal;
  readinessTimeout: () => CardLoadError;
}

async function awaitLazyUpgrade(
  element: HTMLElement,
  context: LazyContext,
): Promise<EmbeddedCard> {
  const { type, helpers, config, deadline, signal, readinessTimeout } = context;
  let rebuilt = false;
  const onRebuild = (event: Event): void => {
    if (event.target === element) {
      rebuilt = true;
    }
  };
  element.addEventListener('ll-rebuild', onRebuild);
  try {
    await waitFor(
      definitionOf(element.localName, type),
      deadline.signal,
      readinessTimeout,
      signal,
    );
    if (signal.aborted) {
      throw new CardLoadError(DISPOSED_MESSAGE);
    }

    if (rebuilt) {
      // Home Assistant rejected the lazy configuration. One more factory call
      // lets it return its own configured error card; never rebuild again.
      const replacement = callFactory(helpers, config, type);
      if (!(replacement instanceof HTMLElement)) {
        throw new CardLoadError(
          `Could not load ${type}: the card factory did not return an element.`,
        );
      }
      if (!isConfigured(replacement)) {
        await waitFor(
          definitionOf(replacement.localName, type),
          deadline.signal,
          readinessTimeout,
          signal,
        );
      }
      if (!isConfigured(replacement)) {
        throw new CardLoadError(
          `Could not load ${type}: the card did not become ready.`,
        );
      }
      return replacement;
    }

    if (!isConfigured(element)) {
      throw new CardLoadError(
        `Could not load ${type}: the card did not become ready.`,
      );
    }
    return element;
  } finally {
    element.removeEventListener('ll-rebuild', onRebuild);
  }
}

function definitionOf(tag: string, type: string): Promise<void> {
  try {
    return customElements.whenDefined(tag).then(() => undefined);
  } catch {
    return Promise.reject(
      new CardLoadError(`Could not load ${type}: the card did not become ready.`),
    );
  }
}

function asLoadError(error: unknown, type: string): CardLoadError {
  if (error instanceof CardLoadError) {
    return error;
  }
  return new CardLoadError(`Could not load ${type}: ${reasonOf(error)}`);
}

function reasonOf(error: unknown): string {
  if (error instanceof Error && error.message !== '') {
    return error.message;
  }
  const text = String(error);
  return text === '' ? 'unknown error' : text;
}

/**
 * Races an uninterruptible promise against the attempt deadline and the caller's
 * abort signal. Listeners and the captured card references are released as soon as
 * the race settles, so late helper or element callbacks retain nothing.
 */
function waitFor<T>(
  source: Promise<T>,
  deadline: AbortSignal,
  onTimeout: () => Error,
  abort: AbortSignal,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let resolveRef: ((value: T) => void) | null = resolve;
    let rejectRef: ((error: unknown) => void) | null = reject;

    const detach = (): void => {
      deadline.removeEventListener('abort', onDeadline);
      abort.removeEventListener('abort', onAbort);
    };

    const succeed = (value: T): void => {
      const fn = resolveRef;
      resolveRef = null;
      rejectRef = null;
      detach();
      fn?.(value);
    };

    const fail = (error: unknown): void => {
      const fn = rejectRef;
      resolveRef = null;
      rejectRef = null;
      detach();
      fn?.(error);
    };

    const onDeadline = (): void => fail(onTimeout());
    const onAbort = (): void => fail(new CardLoadError(DISPOSED_MESSAGE));

    if (deadline.aborted) {
      onDeadline();
      return;
    }
    if (abort.aborted) {
      onAbort();
      return;
    }

    deadline.addEventListener('abort', onDeadline, { once: true });
    abort.addEventListener('abort', onAbort, { once: true });
    source.then(succeed, fail);
  });
}