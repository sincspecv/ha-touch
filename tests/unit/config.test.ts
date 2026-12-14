import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';

import { parseCardConfig, parseConfig } from '../../src/config';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function field(value: unknown, key: string): unknown {
  if (!isRecord(value) || !(key in value)) {
    throw new Error(`Missing field: ${key}`);
  }
  return value[key];
}

function cardsOf(value: unknown): unknown[] {
  const cards = field(value, 'cards');
  if (!Array.isArray(cards)) {
    throw new Error('cards must be an array');
  }
  return cards;
}

function readExampleCard(): Record<string, unknown> {
  const text = readFileSync(
    new URL('../../examples/dashboard.yaml', import.meta.url),
    'utf8',
  );
  const document: unknown = parseYaml(text);
  const views = field(document, 'views');
  if (!Array.isArray(views) || views.length === 0) {
    throw new Error('expected at least one view');
  }
  const card = cardsOf(views[0])[0];
  if (!isRecord(card)) {
    throw new Error('expected the first card to be an object');
  }
  return card;
}

function exampleShell(): Record<string, unknown> {
  return structuredClone(readExampleCard());
}

function page(id: unknown, title: unknown, cards: unknown): Record<string, unknown> {
  return { id, title, cards };
}

describe('example dashboard', () => {
  it('is a panel view holding exactly one HA Touch card', () => {
    const document: unknown = parseYaml(
      readFileSync(new URL('../../examples/dashboard.yaml', import.meta.url), 'utf8'),
    );
    const views = field(document, 'views');
    expect(Array.isArray(views)).toBe(true);
    if (!Array.isArray(views)) {
      return;
    }
    expect(views).toHaveLength(1);
    const view = views[0];
    expect(field(view, 'type')).toBe('panel');
    expect(field(view, 'path')).toBe('touch');
    expect(cardsOf(view)).toHaveLength(1);
    expect(field(cardsOf(view)[0], 'type')).toBe('custom:ha-touch');
  });

  it('parses into the documented shell contract', () => {
    const config = parseConfig(readExampleCard());

    expect(config.type).toBe('custom:ha-touch');
    expect(config.title).toBe('HA Touch');
    expect(config.navigation).toBe('auto');
    expect(config.appearance).toBe('dark');
    expect(config.pages[0]?.icon).toBe('grid');
    expect(config.pages[0]?.spans).toEqual([7, 5, 12]);
    expect(config.pages[1]?.icon).toBe('list');
    expect(config.pages[1]?.spans).toBeUndefined();
    expect(config.pages.map((entry) => entry.id)).toEqual(['overview', 'details']);
    expect(config.pages.map((entry) => entry.title)).toEqual(['Overview', 'Details']);
    expect(config.pages[0]?.cards).toHaveLength(3);
    expect(config.pages[1]?.cards).toHaveLength(1);
    expect(config.modal?.title).toBe('Demo controls');
    expect(config.modal?.card).toBeDefined();
  });

  it('preserves opaque object identity and nested values from input to leaf', () => {
    const raw = exampleShell();
    const rawPages = field(raw, 'pages');
    if (!Array.isArray(rawPages)) {
      throw new Error('pages must be an array');
    }
    const rawOverview = rawPages[0];
    const rawDetails = rawPages[1];
    const rawStack = cardsOf(rawOverview)[2];
    const rawVertical = cardsOf(rawStack)[1];

    const config = parseConfig(raw);

    expect(config.pages[0]?.cards[0]).toBe(cardsOf(rawOverview)[0]);
    expect(config.pages[0]?.cards[2]).toBe(rawStack);
    expect(config.pages[1]?.cards[0]).toBe(cardsOf(rawDetails)[0]);
    expect(config.modal?.card).toBe(field(field(raw, 'modal'), 'card'));

    const verticalTiles = cardsOf(rawVertical);
    expect(field(verticalTiles[1], 'name')).toBe('Vertical tile two');
    expect(field(verticalTiles[1], 'entity')).toBe('input_boolean.ha_touch_demo');
    expect(field(verticalTiles[1], 'tap_action')).toEqual({ action: 'toggle' });
    expect(field(cardsOf(rawOverview)[1], 'show_state')).toBe(true);
    expect(field(cardsOf(rawOverview)[1], 'type')).toBe('custom:button-card');
    expect(field(rawStack, 'type')).toBe('horizontal-stack');
    expect(field(rawVertical, 'type')).toBe('vertical-stack');
    const verticalLeaf = config.pages[0]?.cards[2];
    expect(field(cardsOf(cardsOf(verticalLeaf)[1])[1], 'name')).toBe(
      'Vertical tile two',
    );
  });

  it('accepts and ignores Home Assistant card metadata', () => {
    const shell = exampleShell();
    const config = parseConfig({
      ...shell,
      index: 0,
      view_index: 1,
      view_layout: { grid: 1 },
      layout_options: { view: 'panel' },
      grid_options: { columns: 12 },
      visibility: [{ condition: 'state', entity: 'input_boolean.ha_touch_demo' }],
      disabled: false,
    });
    expect(config.pages).toHaveLength(2);
    expect('index' in config).toBe(false);
    expect('visibility' in config).toBe(false);
  });

  it('accepts a modal without a card so the rest of the shell still renders', () => {
    const shell = exampleShell();
    const config = parseConfig({
      ...shell,
      modal: { title: 'Demo controls' },
    });
    expect(config.pages).toHaveLength(2);
    expect(config.modal?.title).toBe('Demo controls');
    expect(config.modal?.card).toBeUndefined();
  });
});

describe('shell configuration errors', () => {
  it('reports an empty page list', () => {
    expect(() => parseConfig({ ...exampleShell(), pages: [] })).toThrow(
      /^HA Touch: pages: At least one page is required\.$/,
    );
  });

  it('reports an empty card list at the page path', () => {
    const shell = exampleShell();
    const pages = field(shell, 'pages') as unknown[];
    const broken = { ...shell, pages: [page('overview', 'Overview', []), pages[1]] };
    expect(() => parseConfig(broken)).toThrow(
      /^HA Touch: pages\[0\]\.cards: At least one card is required\.$/,
    );
  });

  it('rejects unknown shell keys', () => {
    expect(() => parseConfig({ ...exampleShell(), extra: true })).toThrow(
      /^HA Touch: extra: /,
    );
  });

  it('rejects unknown page and modal keys', () => {
    const shell = exampleShell();
    expect(() =>
      parseConfig({
        ...shell,
        pages: [{ id: 'overview', title: 'Overview', cards: [{ type: 'tile' }], paths: [] }],
      }),
    ).toThrow(/^HA Touch: pages\[0\]\.paths: /);

    expect(() =>
      parseConfig({
        ...shell,
        modal: { title: 'Demo controls', card: { type: 'tile' }, open: true },
      }),
    ).toThrow(/^HA Touch: modal\.open: /);
  });

  it('requires a page title', () => {
    const shell = exampleShell();
    expect(() =>
      parseConfig({ ...shell, pages: [{ id: 'overview', cards: [{ type: 'tile' }] }] }),
    ).toThrow(/^HA Touch: pages\[0\]\.title: Title is required\.$/);
  });

  it('rejects blank page, shell, and modal titles', () => {
    const shell = exampleShell();
    expect(() =>
      parseConfig({ ...shell, pages: [page('overview', '   ', [{ type: 'tile' }])] }),
    ).toThrow(/^HA Touch: pages\[0\]\.title: Title must not be blank\.$/);
    expect(() => parseConfig({ ...shell, title: ' ' })).toThrow(
      /^HA Touch: title: Title must not be blank\.$/,
    );
    expect(() =>
      parseConfig({ ...shell, modal: { title: '', card: { type: 'tile' } } }),
    ).toThrow(/^HA Touch: modal\.title: Title must not be blank\.$/);
  });

  it('rejects malformed page ids at their index', () => {
    const shell = exampleShell();
    for (const id of ['Overview', 'over view', '-overview', 'overview_1', '']) {
      expect(() => parseConfig({ ...shell, pages: [page(id, 'Overview', [{ type: 'tile' }])] })).toThrow(
        /^HA Touch: pages\[0\]\.id: /,
      );
    }
  });

  it('rejects duplicate page ids at the later index', () => {
    const shell = exampleShell();
    expect(() =>
      parseConfig({
        ...shell,
        pages: [
          page('overview', 'Overview', [{ type: 'tile' }]),
          page('details', 'Details', [{ type: 'tile' }]),
          page('overview', 'Again', [{ type: 'tile' }]),
        ],
      }),
    ).toThrow(
      /^HA Touch: pages\[2\]\.id: Page id "overview" duplicates pages\[0\]\.id\.$/,
    );
  });

  it('requires the exact shell type literal', () => {
    expect(() => parseConfig({ ...exampleShell(), type: 'custom:ha-touchx' })).toThrow(
      /^HA Touch: type: /,
    );
  });
});

describe('card configuration', () => {
  it('preserves the original object and its opaque values', () => {
    const card = {
      type: 'tile',
      entity: undefined,
      show_state: false,
      columns: 0,
      name: '',
      nested: { list: [1, { deep: true }] },
    };
    const parsed = parseCardConfig(card);
    expect(parsed).toBe(card);
    expect(parsed.show_state).toBe(false);
    expect(parsed.columns).toBe(0);
    expect(parsed.nested).toBe(card.nested);
    expect(parsed['unknown_option']).toBeUndefined();
  });

  it.each([
    ['null', null],
    ['an array', [{ type: 'tile' }]],
    ['an absent type', { entity: 'input_boolean.ha_touch_demo' }],
    ['a non-string type', { type: 3 }],
    ['an empty type', { type: '' }],
    ['a whitespace type', { type: 'custom:button card' }],
    ['a primitive', 'tile'],
    ['undefined', undefined],
  ])('rejects %s', (_name, value) => {
    expect(() => parseCardConfig(value)).toThrow(
      'Expected a card object with a nonblank type.',
    );
  });
});

describe('shell presentation options', () => {
  const card = { type: 'tile' };

  it('accepts every navigation and appearance mode', () => {
    for (const navigation of ['auto', 'rail', 'tabs']) {
      expect(parseConfig({ ...exampleShell(), navigation }).navigation).toBe(navigation);
    }
    for (const appearance of ['auto', 'light', 'dark']) {
      expect(parseConfig({ ...exampleShell(), appearance }).appearance).toBe(appearance);
    }
  });

  it('defaults presentation options to undefined', () => {
    const shell = exampleShell();
    delete shell['navigation'];
    delete shell['appearance'];
    const config = parseConfig(shell);
    expect(config.navigation).toBeUndefined();
    expect(config.appearance).toBeUndefined();
  });

  it('rejects unknown navigation and appearance values', () => {
    expect(() => parseConfig({ ...exampleShell(), navigation: 'sidebar' })).toThrow(
      /^HA Touch: navigation: /,
    );
    expect(() => parseConfig({ ...exampleShell(), appearance: 'sepia' })).toThrow(
      /^HA Touch: appearance: /,
    );
  });

  it('validates per-card spans', () => {
    expect(() =>
      parseConfig({ ...exampleShell(), pages: [{ id: 'home', title: 'Home', spans: [6], cards: [card, card] }] }),
    ).toThrow(/^HA Touch: pages\[0\]\.spans: Spans must have one entry per card\.$/);

    expect(() =>
      parseConfig({ ...exampleShell(), pages: [{ id: 'home', title: 'Home', spans: [0], cards: [card] }] }),
    ).toThrow(/^HA Touch: pages\[0\]\.spans\[0\]: /);

    expect(() =>
      parseConfig({ ...exampleShell(), pages: [{ id: 'home', title: 'Home', spans: [6.5], cards: [card] }] }),
    ).toThrow(/^HA Touch: pages\[0\]\.spans\[0\]: /);

    expect(() =>
      parseConfig({ ...exampleShell(), pages: [{ id: 'home', title: 'Home', spans: [13], cards: [card] }] }),
    ).toThrow(/^HA Touch: pages\[0\]\.spans\[0\]: /);
  });

  it('accepts a page icon and rejects unknown icons', () => {
    const config = parseConfig({
      ...exampleShell(),
      pages: [{ id: 'home', title: 'Home', icon: 'camera', cards: [card] }],
    });
    expect(config.pages[0]?.icon).toBe('camera');

    expect(() =>
      parseConfig({ ...exampleShell(), pages: [{ id: 'home', title: 'Home', icon: 'rocket', cards: [card] }] }),
    ).toThrow(/^HA Touch: pages\[0\]\.icon: Icon must be one of:/);
  });
});
