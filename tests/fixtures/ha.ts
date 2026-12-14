import { isRecord, messageOf } from './guards';

export type HelperMode = 'ok' | 'missing' | 'noncallable' | 'rejecting' | 'pending';

export const EXAMPLE_ENTITY = 'input_boolean.ha_touch_demo';

interface HelpersWindow extends Window {
  loadCardHelpers?: () => Promise<unknown>;
}

interface ConfigurableElement extends HTMLElement {
  setConfig?(config: unknown): void;
}

interface HassElement extends HTMLElement {
  hass?: unknown;
}

interface ShellElement extends HTMLElement {
  setConfig?(config: unknown): void;
  hass?: unknown;
}

export interface FixtureApi {
  helperMode: HelperMode;
  mount(config?: unknown): void;
  mountWithoutHass(config?: unknown): void;
  unmount(): void;
  configure(config: unknown): { ok: true } | { ok: false; error: string };
  setState(state: 'on' | 'off'): void;
  pushHass(): void;
  currentHass(): object;
  defineCustom(name: string): void;
  defineLazy(): void;
  defineRebuild(): void;
  resolveHelpers(): void;
  subscriptions(): number;
  factoryCalls(type: string): number;
}

const CARD_TAGS: Record<string, string> = {
  tile: 'hui-tile-card',
  'horizontal-stack': 'hui-horizontal-stack-card',
  'vertical-stack': 'hui-vertical-stack-card',
};

let helperMode: HelperMode = 'ok';
let pendingHelperResolve: ((value: unknown) => void) | null = null;
let hassState: 'on' | 'off' = 'off';
let liveSubscriptions = 0;
let host: ShellElement | null = null;
const callCounts: Record<string, number> = {};

const helpersWindow: HelpersWindow = window;

function makeHass(): object {
  return {
    states: {
      [EXAMPLE_ENTITY]: {
        entity_id: EXAMPLE_ENTITY,
        state: hassState,
        attributes: { friendly_name: 'HA Touch Demo' },
      },
    },
  };
}

let latestHass: object = makeHass();

/**
 * A minimal card implementation: two text nodes plus one local interactive marker
 * whose count must survive `hass` updates. State arrives both through the `hass`
 * property and through a real window event, so listener teardown is observable.
 */
abstract class MockLeaf extends HTMLElement {
  #config: Record<string, unknown> | null = null;
  #hass: unknown = undefined;
  #clicks = 0;
  #name: HTMLSpanElement | null = null;
  #state: HTMLSpanElement | null = null;
  #marker: HTMLButtonElement | null = null;

  setConfig(config: unknown): void {
    if (!isRecord(config)) {
      throw new Error('Invalid configuration');
    }
    const entity = config.entity;
    if (typeof entity !== 'string' || entity === '') {
      throw new Error('Specify an entity');
    }
    this.#config = config;
    this.#render();
  }

  get hass(): unknown {
    return this.#hass;
  }

  set hass(value: unknown) {
    this.#hass = value;
    this.#render();
  }

  connectedCallback(): void {
    liveSubscriptions += 1;
    window.addEventListener('mock-hass', this.#onHass);
    this.#render();
  }

  disconnectedCallback(): void {
    liveSubscriptions -= 1;
    window.removeEventListener('mock-hass', this.#onHass);
  }

  #onHass = (event: Event): void => {
    if (event instanceof CustomEvent) {
      this.#hass = event.detail;
    }
    this.#render();
  };

  #render(): void {
    const config = this.#config;
    if (config === null) {
      return;
    }
    if (this.#name === null || this.#state === null || this.#marker === null) {
      this.#build();
    }
    const name =
      typeof config.name === 'string' ? config.name : String(config.entity);
    const state = stateOf(this.#hass, config.entity);
    if (this.#name !== null) {
      this.#name.textContent = name;
    }
    if (this.#state !== null) {
      this.#state.textContent =
        state === 'on' ? 'On' : state === 'off' ? 'Off' : 'Unknown';
    }
    if (this.#marker !== null) {
      this.#marker.textContent = `marker ${this.#clicks}`;
    }
  }

  #build(): void {
    const name = document.createElement('span');
    name.dataset['mock'] = 'name';
    const state = document.createElement('span');
    state.dataset['mock'] = 'state';
    const marker = document.createElement('button');
    marker.type = 'button';
    marker.dataset['mock'] = 'marker';
    marker.addEventListener('click', () => {
      this.#clicks += 1;
      this.#render();
    });
    this.#name = name;
    this.#state = state;
    this.#marker = marker;
    this.replaceChildren(name, state, marker);
  }
}

class MockTileCard extends MockLeaf {}

class MockButtonCard extends MockLeaf {}

class MockHuiCard extends HTMLElement {
  #child: HTMLElement | null = null;
  #hass: unknown = undefined;

  setConfig(config: unknown): void {
    const child = configuredCard(config);
    this.#child = child;
    this.replaceChildren(child);
    if (this.#hass !== undefined) {
      const target: HassElement = child;
      target.hass = this.#hass;
    }
  }

  get hass(): unknown {
    return this.#hass;
  }

  set hass(value: unknown) {
    this.#hass = value;
    const child = this.#child;
    if (child !== null) {
      const target: HassElement = child;
      target.hass = value;
    }
  }
}

class MockStackCard extends HTMLElement {
  #children: MockHuiCard[] = [];
  #hass: unknown = undefined;

  setConfig(config: unknown): void {
    if (!isRecord(config)) {
      throw new Error('Invalid configuration');
    }
    const cards = config.cards;
    if (!Array.isArray(cards)) {
      throw new Error('Stacks require cards');
    }
    this.#children = cards.map((childConfig) => {
      const wrapper = new MockHuiCard();
      wrapper.setConfig(childConfig);
      return wrapper;
    });
    this.replaceChildren(...this.#children);
    if (this.#hass !== undefined) {
      this.hass = this.#hass;
    }
  }

  get hass(): unknown {
    return this.#hass;
  }

  set hass(value: unknown) {
    this.#hass = value;
    for (const child of this.#children) {
      child.hass = value;
    }
  }
}

class MockHorizontalStackCard extends MockStackCard {}

class MockVerticalStackCard extends MockStackCard {}

class MockErrorCard extends HTMLElement {
  #message = '';

  setConfig(config: unknown): void {
    if (isRecord(config) && typeof config.error === 'string') {
      this.#message = config.error;
    }
    this.dataset['mock'] = 'error';
    this.textContent = this.#message;
  }
}

class MockThrowingHassCard extends HTMLElement {
  setConfig(): void {
    // Configuration succeeds; only live state forwarding fails.
  }

  get hass(): unknown {
    return undefined;
  }

  set hass(_value: unknown) {
    throw new Error('hass exploded');
  }
}

class MockRebuildCard extends HTMLElement {
  setConfig(): void {
    throw new Error('Lazy configuration failed');
  }
}

function configuredCard(config: unknown): HTMLElement {
  const created = createCardElement(config);
  if (!(created instanceof HTMLElement)) {
    throw new Error('Card factory did not return an element');
  }
  return created;
}

function configure(element: HTMLElement, config: unknown): void {
  const target: ConfigurableElement = element;
  if (typeof target.setConfig !== 'function') {
    throw new Error(`Card ${element.localName} did not become ready`);
  }
  target.setConfig(config);
}

function createErrorCard(message: string, origConfig: unknown): HTMLElement {
  const element = document.createElement('hui-error-card');
  configure(element, { type: 'error', error: message, origConfig });
  return element;
}

function createUnupgraded(
  tag: string,
  config: Record<string, unknown>,
): HTMLElement {
  const element = document.createElement(tag);
  customElements.whenDefined(tag).then(() => {
    try {
      configure(element, config);
    } catch {
      // Home Assistant reports a failed lazy configuration on the element.
      element.dispatchEvent(new Event('ll-rebuild'));
    }
  });
  return element;
}

function createCardElement(config: unknown): unknown {
  if (!isRecord(config) || typeof config.type !== 'string' || config.type === '') {
    throw new Error('Invalid configuration');
  }
  const type = config.type;
  callCounts[type] = (callCounts[type] ?? 0) + 1;

  switch (type) {
    case 'throwing-factory':
      throw new Error('factory exploded');
    case 'non-element':
      return null;
    case 'lazy-native':
      return createUnupgraded('mock-lazy-native', config);
    case 'rebuild-native':
      if (customElements.get('mock-rebuild-native') !== undefined) {
        return createErrorCard('Lazy configuration failed', config);
      }
      return createUnupgraded('mock-rebuild-native', config);
    case 'never-ready':
      return document.createElement('mock-never-ready');
    case 'throwing-hass': {
      const element = document.createElement('mock-throwing-hass');
      configure(element, config);
      return element;
    }
    default:
      break;
  }

  if (type.startsWith('custom:')) {
    const name = type.slice('custom:'.length);
    if (customElements.get(name) === undefined) {
      throw new Error(`Unknown custom element: ${name}`);
    }
    const element = document.createElement(name);
    try {
      configure(element, config);
    } catch (error) {
      return createErrorCard(messageOf(error), config);
    }
    return element;
  }

  const tag = CARD_TAGS[type];
  if (tag === undefined) {
    return createErrorCard(`Unknown type encountered: ${type}`, config);
  }
  const element = document.createElement(tag);
  try {
    configure(element, config);
  } catch (error) {
    return createErrorCard(messageOf(error), config);
  }
  return element;
}

function stateOf(hass: unknown, entity: unknown): string | undefined {
  if (
    !isRecord(hass) ||
    !isRecord(hass.states) ||
    typeof entity !== 'string'
  ) {
    return undefined;
  }
  const record = hass.states[entity];
  if (!isRecord(record) || typeof record.state !== 'string') {
    return undefined;
  }
  return record.state;
}

function defineMocks(): void {
  if (customElements.get('hui-tile-card') === undefined) {
    customElements.define('hui-tile-card', MockTileCard);
    customElements.define('button-card', MockButtonCard);
    customElements.define('hui-card', MockHuiCard);
    customElements.define('hui-horizontal-stack-card', MockHorizontalStackCard);
    customElements.define('hui-vertical-stack-card', MockVerticalStackCard);
    customElements.define('hui-error-card', MockErrorCard);
    customElements.define('mock-throwing-hass', MockThrowingHassCard);
  }
}

function installHelpers(): void {
  if (helperMode === 'missing') {
    delete helpersWindow.loadCardHelpers;
    return;
  }
  helpersWindow.loadCardHelpers = () => requestHelpers();
}

function requestHelpers(): Promise<unknown> {
  switch (helperMode) {
    case 'noncallable':
      return Promise.resolve({ createCardElement: 'not callable' });
    case 'rejecting':
      return Promise.reject(new Error('helper load failed'));
    case 'pending':
      return new Promise((resolve) => {
        pendingHelperResolve = resolve;
      });
    default:
      return Promise.resolve({ createCardElement });
  }
}

function resolveHelpers(): void {
  helperMode = 'ok';
  installHelpers();
  const resolve = pendingHelperResolve;
  pendingHelperResolve = null;
  resolve?.({ createCardElement });
}

function defineCustomCard(name: string): void {
  if (customElements.get(name) !== undefined) {
    return;
  }
  customElements.define(name, class extends MockLeaf {});
}

function defineLazy(): void {
  if (customElements.get('mock-lazy-native') !== undefined) {
    return;
  }
  customElements.define('mock-lazy-native', class extends MockLeaf {});
}

function defineRebuild(): void {
  if (customElements.get('mock-rebuild-native') !== undefined) {
    return;
  }
  customElements.define('mock-rebuild-native', MockRebuildCard);
}

function appElement(): HTMLElement {
  const app = document.getElementById('app');
  if (app === null) {
    throw new Error('Fixture app container is missing');
  }
  return app;
}

function pushHass(): void {
  const hass = makeHass();
  latestHass = hass;
  if (host !== null) {
    host.hass = hass;
  }
  window.dispatchEvent(new CustomEvent('mock-hass', { detail: hass }));
}

export function installFixture(baseConfig: unknown): FixtureApi {
  defineMocks();
  installHelpers();

  return {
    get helperMode() {
      return helperMode;
    },
    set helperMode(mode) {
      helperMode = mode;
      installHelpers();
    },
    mount(config) {
      const element: ShellElement = document.createElement('ha-touch');
      element.setConfig?.(config ?? baseConfig);
      element.hass = latestHass;
      appElement().append(element);
      host = element;
    },
    mountWithoutHass(config) {
      const element: ShellElement = document.createElement('ha-touch');
      element.setConfig?.(config ?? baseConfig);
      appElement().append(element);
      host = element;
    },
    unmount() {
      host?.remove();
      host = null;
    },
    configure(config) {
      if (host === null) {
        return { ok: false, error: 'No shell mounted' };
      }
      try {
        host.setConfig?.(config);
        return { ok: true };
      } catch (error) {
        return { ok: false, error: messageOf(error) };
      }
    },
    setState(state) {
      hassState = state;
      pushHass();
    },
    pushHass,
    currentHass() {
      return latestHass;
    },
    defineCustom: defineCustomCard,
    defineLazy,
    defineRebuild,
    resolveHelpers,
    subscriptions() {
      return liveSubscriptions;
    },
    factoryCalls(type) {
      return callCounts[type] ?? 0;
    },
  };
}

declare global {
  interface Window {
    __haTouch?: FixtureApi;
  }
}