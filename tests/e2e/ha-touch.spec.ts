import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

const FIXTURE = '/tests/fixtures/index.html';
const ENTITY = 'input_boolean.ha_touch_demo';

declare global {
  interface Window {
    __refs?: Record<string, Element | undefined>;
  }
}

async function open(page: Page): Promise<void> {
  await page.goto(FIXTURE);
  await expect(
    page.locator('body'),
    'run `pnpm build` before the browser fixture so dist/ha-touch.js exists',
  ).toHaveAttribute('data-ready', 'true', { timeout: 15_000 });
}

function shell(page: Page): Locator {
  return page.locator('ha-touch');
}

function tile(name: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { type: 'tile', entity: ENTITY, name, ...extra };
}

function shellWith(
  cards: unknown[],
  modal?: Record<string, unknown>,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  const config: Record<string, unknown> = {
    type: 'custom:ha-touch',
    title: 'HA Touch',
    pages: [{ id: 'overview', title: 'Overview', cards }],
    ...extra,
  };
  if (modal !== undefined) {
    config['modal'] = modal;
  }
  return config;
}

function cardNamed(
  scope: Locator,
  selector: string,
  name: string,
): Locator {
  return scope.locator(selector).filter({ hasText: name });
}

async function mount(page: Page, config?: Record<string, unknown>): Promise<void> {
  await page.evaluate((input) => {
    window.__haTouch?.mount(input);
  }, config);
}

async function rememberCard(
  page: Page,
  key: string,
  selector: string,
  name: string,
): Promise<void> {
  await page.evaluate(
    ({ key, selector, name }) => {
      const root = document.querySelector('ha-touch')?.shadowRoot;
      const found = [...(root?.querySelectorAll('ha-touch-card-slot') ?? [])]
        .flatMap((slot) => [...(slot.shadowRoot?.querySelectorAll(selector) ?? [])])
        .find((element) => element.textContent?.includes(name));
      window.__refs = { ...(window.__refs ?? {}), [key]: found };
    },
    { key, selector, name },
  );
}

async function isSameCard(
  page: Page,
  key: string,
  selector: string,
  name: string,
): Promise<boolean> {
  return page.evaluate(
    ({ key, selector, name }) => {
      const root = document.querySelector('ha-touch')?.shadowRoot;
      const found = [...(root?.querySelectorAll('ha-touch-card-slot') ?? [])]
        .flatMap((slot) => [...(slot.shadowRoot?.querySelectorAll(selector) ?? [])])
        .find((element) => element.textContent?.includes(name));
      return found !== undefined && found === window.__refs?.[key];
    },
    { key, selector, name },
  );
}

async function isDetached(page: Page, key: string): Promise<boolean> {
  return page.evaluate((cardKey) => {
    const element = window.__refs?.[cardKey];
    return element !== undefined && !element.isConnected;
  }, key);
}

async function subscriptions(page: Page): Promise<number | undefined> {
  return page.evaluate(() => window.__haTouch?.subscriptions());
}

test.describe('rendering and live state', () => {
  test('composes native, community, and nested cards and forwards state without recreating nodes', async ({
    page,
  }) => {
    await open(page);
    await mount(page);

    const host = shell(page);
    await expect(host.getByRole('heading', { level: 1 })).toHaveText('Overview');
    await expect(host.locator('nav')).toHaveAttribute('aria-label', 'HA Touch navigation');
    await expect(page.getByRole('button', { name: 'Overview' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('button', { name: 'Details' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    const demo = cardNamed(host, 'hui-tile-card', 'Demo tile');
    const community = cardNamed(host, 'button-card', 'Community button');
    const horizontal = cardNamed(host, 'hui-tile-card', 'Horizontal tile');
    const nested = cardNamed(host, 'hui-tile-card', 'Vertical tile two');

    await expect(host.locator('hui-tile-card')).toHaveCount(4);
    await expect(host.locator('button-card')).toHaveCount(1);
    await expect(host.locator('hui-horizontal-stack-card hui-tile-card')).toHaveCount(3);
    await expect(host.locator('hui-horizontal-stack-card hui-vertical-stack-card hui-tile-card')).toHaveCount(
      2,
    );
    for (const card of [demo, community, horizontal, nested]) {
      await expect(card.locator('[data-mock="state"]')).toHaveText('Off');
    }
    expect(await subscriptions(page)).toBe(5);

    await demo.locator('[data-mock="marker"]').click();
    await expect(demo.locator('[data-mock="marker"]')).toHaveText('marker 1');

    await rememberCard(page, 'demo', 'hui-tile-card', 'Demo tile');
    await rememberCard(page, 'community', 'button-card', 'Community button');
    await rememberCard(page, 'nested', 'hui-tile-card', 'Vertical tile two');

    await page.evaluate(() => window.__haTouch?.setState('on'));

    for (const card of [demo, community, horizontal, nested]) {
      await expect(card.locator('[data-mock="state"]')).toHaveText('On');
    }
    await expect(demo.locator('[data-mock="marker"]')).toHaveText('marker 1');
    expect(await isSameCard(page, 'demo', 'hui-tile-card', 'Demo tile')).toBe(true);
    expect(await isSameCard(page, 'community', 'button-card', 'Community button')).toBe(true);
    expect(await isSameCard(page, 'nested', 'hui-tile-card', 'Vertical tile two')).toBe(true);

    await page.evaluate(() => window.__haTouch?.setState('off'));
    await expect(demo.locator('[data-mock="state"]')).toHaveText('Off');
    expect(await isSameCard(page, 'demo', 'hui-tile-card', 'Demo tile')).toBe(true);
  });

  test('mounts cards with the latest hass only after it arrives', async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__haTouch?.mountWithoutHass());

    const host = shell(page);
    await expect(host.locator('ha-touch-card-slot')).toHaveCount(3);
    await expect(host.locator('hui-tile-card')).toHaveCount(0);
    await expect(host.locator('ha-touch-card-slot').first().locator('.status')).toHaveText(
      'Loading card…',
    );

    await page.evaluate(() => window.__haTouch?.pushHass());
    await expect(host.locator('hui-tile-card')).toHaveCount(4);
    await expect(host.locator('ha-touch-card-slot').first().locator('.status')).toHaveCount(0);
  });
});

test.describe('configuration lifecycle', () => {
  test('replaces slots when a valid config with identical page ids is applied', async ({
    page,
  }) => {
    await open(page);
    await mount(page);
    const host = shell(page);
    await rememberCard(page, 'demo', 'hui-tile-card', 'Demo tile');

    const result = await page.evaluate((config) => window.__haTouch?.configure(config), {
      type: 'custom:ha-touch',
      pages: [
        {
          id: 'overview',
          title: 'Overview',
          cards: [{ type: 'tile', entity: ENTITY, name: 'Replacement tile' }],
        },
      ],
    });

    expect(result).toEqual({ ok: true });
    await expect(host.locator('hui-tile-card')).toHaveCount(1);
    await expect(cardNamed(host, 'hui-tile-card', 'Replacement tile')).toBeVisible();
    expect(await isDetached(page, 'demo')).toBe(true);
    expect(await subscriptions(page)).toBe(1);
  });

  test('keeps the previous valid display when a configuration is rejected', async ({ page }) => {
    await open(page);
    await mount(page);
    const host = shell(page);
    await rememberCard(page, 'demo', 'hui-tile-card', 'Demo tile');

    const result = await page.evaluate(() =>
      window.__haTouch?.configure({ type: 'custom:ha-touch', pages: [] }),
    );

    expect(result).toEqual({
      ok: false,
      error: 'HA Touch: pages: At least one page is required.',
    });
    await expect(host.getByRole('heading', { level: 1 })).toHaveText('Overview');
    await expect(cardNamed(host, 'hui-tile-card', 'Demo tile')).toBeVisible();
    expect(await isSameCard(page, 'demo', 'hui-tile-card', 'Demo tile')).toBe(true);
    expect(await subscriptions(page)).toBe(5);
  });
});

test.describe('navigation', () => {
  test('mounts only the active page and remounts with current state', async ({ page }) => {
    await open(page);
    await mount(page);
    await page.evaluate(() => window.__haTouch?.setState('on'));
    const urlBefore = page.url();
    const host = shell(page);
    await rememberCard(page, 'demo', 'hui-tile-card', 'Demo tile');

    await page.getByRole('button', { name: 'Details' }).click();

    await expect(host.locator('section[data-page-id="details"]')).toHaveCount(1);
    await expect(host.locator('section[data-page-id="details"] h1')).toHaveText('Details');
    await expect(host.locator('hui-tile-card')).toHaveCount(1);
    await expect(
      cardNamed(host, 'hui-tile-card', 'Details tile').locator('[data-mock="state"]'),
    ).toHaveText('On');
    expect(await isDetached(page, 'demo')).toBe(true);
    expect(await subscriptions(page)).toBe(1);

    await page.getByRole('button', { name: 'Overview' }).click();
    await expect(host.locator('section[data-page-id="overview"]')).toHaveCount(1);
    await expect(host.locator('hui-tile-card')).toHaveCount(4);
    await expect(
      cardNamed(host, 'hui-tile-card', 'Demo tile').locator('[data-mock="state"]'),
    ).toHaveText('On');
    expect(await subscriptions(page)).toBe(5);
    expect(page.url()).toBe(urlBefore);
  });

  test('keeps the current cards when the active page is clicked again', async ({ page }) => {
    await open(page);
    await mount(page);
    await rememberCard(page, 'demo', 'hui-tile-card', 'Demo tile');

    await page.getByRole('button', { name: 'Overview' }).click();

    expect(await isSameCard(page, 'demo', 'hui-tile-card', 'Demo tile')).toBe(true);
    expect(await subscriptions(page)).toBe(5);
  });
});

test.describe('modal', () => {
  test('mounts on open, inerts the page, and restores focus on close and Escape', async ({
    page,
  }) => {
    await open(page);
    await mount(page);
    const host = shell(page);
    const dialog = host.locator('dialog');

    await expect(dialog).toHaveCount(1);
    await expect(host.locator('dialog ha-touch-card-slot')).toHaveCount(0);
    await expect(dialog).not.toHaveJSProperty('open', true);

    await page.getByRole('button', { name: 'Demo controls', exact: true }).click();

    await expect(dialog).toHaveJSProperty('open', true);
    await expect(host.locator('dialog h2')).toHaveText('Demo controls');
    await expect(host.locator('dialog ha-touch-card-slot')).toHaveCount(1);
    expect(await dialog.evaluate((element) => element.matches(':modal'))).toBe(true);
    await expect(host.locator('button.modal-close')).toBeFocused();

    const modalTile = host.locator('dialog hui-tile-card');
    await expect(modalTile.locator('[data-mock="state"]')).toHaveText('Off');
    await page.evaluate(() => window.__haTouch?.setState('on'));
    await expect(modalTile.locator('[data-mock="state"]')).toHaveText('On');
    await expect(
      cardNamed(host, 'hui-tile-card', 'Demo tile').locator('[data-mock="state"]'),
    ).toHaveText('On');

    await host.locator('button.modal-close').click();
    await expect(dialog).not.toHaveJSProperty('open', true);
    await expect(host.locator('dialog ha-touch-card-slot')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Demo controls', exact: true })).toBeFocused();

    await page.getByRole('button', { name: 'Demo controls', exact: true }).click();
    await expect(dialog).toHaveJSProperty('open', true);
    await expect(host.locator('dialog ha-touch-card-slot')).toHaveCount(1);

    await page.keyboard.press('Escape');
    await expect(dialog).not.toHaveJSProperty('open', true);
    await expect(host.locator('dialog ha-touch-card-slot')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Demo controls', exact: true })).toBeFocused();
    expect(await subscriptions(page)).toBe(5);
  });
});

test.describe('layout and input', () => {
  test('narrow layout is one column without horizontal overflow, wide layout is two columns', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await mount(page);

    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.client);

    const buttons = await shell(page).locator('nav button').evaluateAll((elements) =>
      elements.map((element) => {
        const rect = element.getBoundingClientRect();
        return { width: rect.width, height: rect.height };
      }),
    );
    expect(buttons.length).toBe(3);
    for (const button of buttons) {
      expect(button.height).toBeGreaterThanOrEqual(44);
      expect(button.width).toBeGreaterThanOrEqual(44);
    }

    const navAction = shell(page).locator('button.nav-action');
    await expect(navAction).toBeVisible();
    await expect(shell(page).locator('.nav-items button.nav-action')).toHaveCount(0);
    await expect(navAction).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(navAction).not.toHaveAttribute('aria-pressed');
    await expect(navAction.locator('.nav-label')).toBeHidden();
    const actionBox = await navAction.boundingBox();
    expect(actionBox).not.toBeNull();
    expect(actionBox!.x + actionBox!.width).toBeLessThanOrEqual(390);
    const navItemsBox = await shell(page).locator('.nav-items').evaluate((element) => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
    }));
    expect(navItemsBox.scrollWidth).toBeLessThanOrEqual(navItemsBox.clientWidth);

    const restingBackground = await navAction.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    );
    await navAction.hover();
    await expect
      .poll(async () => navAction.evaluate((element) => getComputedStyle(element).backgroundColor))
      .not.toBe(restingBackground);

    const narrow = await page.evaluate(() => {
      const root = document.querySelector('ha-touch')?.shadowRoot;
      return [...(root?.querySelectorAll('ha-touch-card-slot') ?? [])].map((element) => {
        const rect = element.getBoundingClientRect();
        return { x: rect.x, y: rect.y, width: rect.width };
      });
    });
    expect(narrow.length).toBe(3);
    expect(narrow[1]?.y).toBeGreaterThan(narrow[0]?.y ?? 0);
    await page.screenshot({ path: 'test-results/screenshots/narrow.png', fullPage: true });

    await page.setViewportSize({ width: 1280, height: 800 });
    await expect.poll(async () => {
      return page.evaluate(() => {
        const root = document.querySelector('ha-touch')?.shadowRoot;
        const first = root?.querySelectorAll('ha-touch-card-slot')[0];
        const second = root?.querySelectorAll('ha-touch-card-slot')[1];
        if (!first || !second) {
          return false;
        }
        const a = first.getBoundingClientRect();
        const b = second.getBoundingClientRect();
        return Math.abs(a.y - b.y) < 1 && b.x > a.x + 100;
      });
    }).toBe(true);
    await expect(navAction.locator('.nav-label')).toBeVisible();
    await navAction.hover();
    await expect
      .poll(async () => navAction.evaluate((element) => getComputedStyle(element).backgroundColor))
      .not.toBe('rgba(0, 0, 0, 0)');
    await page.screenshot({ path: 'test-results/screenshots/wide.png', fullPage: true });

    await page.getByRole('button', { name: 'Demo controls', exact: true }).click();
    await expect(shell(page).locator('dialog')).toHaveJSProperty('open', true);
    await page.screenshot({ path: 'test-results/screenshots/modal.png' });
  });

  test('caps long modal action labels while keeping page tabs intact', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 700 });
    await open(page);
    await mount(page, {
      type: 'custom:ha-touch',
      title: 'HA Touch',
      pages: [
        { id: 'overview', title: 'Overview', cards: [tile('Demo tile')] },
        { id: 'details', title: 'Details', cards: [tile('Details tile')] },
      ],
      modal: {
        title: 'A very long modal title that should not squeeze the page tabs',
        card: tile('Modal tile'),
      },
    });

    const navAction = shell(page).locator('button.nav-action');
    await expect(navAction).toBeVisible();
    const box = await navAction.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeLessThanOrEqual(192.5);
    const truncated = await navAction
      .locator('.nav-label')
      .evaluate((element) => element.scrollWidth > element.clientWidth);
    expect(truncated).toBe(true);
    const navItems = await shell(page).locator('.nav-items').evaluate((element) => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
    }));
    expect(navItems.scrollWidth).toBeLessThanOrEqual(navItems.clientWidth);
  });

  test('keyboard activates page buttons and closes the modal', async ({ page }) => {
    await open(page);
    await mount(page);

    await page.getByRole('button', { name: 'Details' }).focus();
    await page.keyboard.press('Enter');
    await expect(shell(page).locator('section[data-page-id="details"]')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Details' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const detailsButton = page.getByRole('button', { name: 'Details' });
    await expect
      .poll(async () => detailsButton.evaluate((element) => getComputedStyle(element).backgroundColor))
      .not.toBe('rgba(0, 0, 0, 0)');
    const focusRing = await detailsButton.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        color: style.outlineColor,
        background: style.backgroundColor,
        outlineStyle: style.outlineStyle,
        focusVisible: element.matches(':focus-visible'),
      };
    });
    expect(focusRing.focusVisible).toBe(true);
    expect(focusRing.outlineStyle).not.toBe('none');
    expect(focusRing.color).not.toBe(focusRing.background);

    await page.getByRole('button', { name: 'Overview' }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Demo controls', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(shell(page).locator('dialog')).toHaveJSProperty('open', true);
    await page.keyboard.press('Escape');
    await expect(shell(page).locator('dialog')).not.toHaveJSProperty('open', true);
    await expect(page.getByRole('button', { name: 'Demo controls', exact: true })).toBeFocused();
  });
});

test.describe('touch input', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('taps page and modal controls', async ({ page }) => {
    await open(page);
    await mount(page);

    await page.getByRole('button', { name: 'Details' }).tap();
    await expect(shell(page).locator('section[data-page-id="details"]')).toHaveCount(1);
    await page.getByRole('button', { name: 'Overview' }).tap();
    await expect(shell(page).locator('section[data-page-id="overview"]')).toHaveCount(1);

    await page.getByRole('button', { name: 'Demo controls', exact: true }).tap();
    await expect(shell(page).locator('dialog')).toHaveJSProperty('open', true);
    await expect(shell(page).locator('dialog ha-touch-card-slot')).toHaveCount(1);
    await shell(page).locator('button.modal-close').tap();
    await expect(shell(page).locator('dialog ha-touch-card-slot')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Demo controls', exact: true })).toBeFocused();
  });
});

test.describe('deferred work and teardown', () => {
  test('discards a registration that completes after the page was left', async ({ page }) => {
    await open(page);
    await mount(page, {
      type: 'custom:ha-touch',
      pages: [
        {
          id: 'overview',
          title: 'Overview',
          cards: [
            { type: 'custom:pending-card', entity: ENTITY, name: 'Pending card' },
            tile('Sibling tile'),
          ],
        },
        { id: 'details', title: 'Details', cards: [tile('Details tile')] },
      ],
    });

    const host = shell(page);
    await expect(cardNamed(host, 'hui-tile-card', 'Sibling tile')).toBeVisible();
    expect(await subscriptions(page)).toBe(1);

    await page.getByRole('button', { name: 'Details' }).click();
    await expect(host.locator('section[data-page-id="details"]')).toHaveCount(1);

    await page.evaluate(async () => {
      window.__haTouch?.defineCustom('pending-card');
      await customElements.whenDefined('pending-card');
      await Promise.resolve();
    });

    expect(await page.evaluate(() => window.__haTouch?.factoryCalls('custom:pending-card'))).toBe(0);
    await expect(host.locator('pending-card')).toHaveCount(0);
    expect(await subscriptions(page)).toBe(1);

    // Returning to the page starts a fresh attempt.
    await page.getByRole('button', { name: 'Overview' }).click();
    await expect(cardNamed(host, 'pending-card', 'Pending card')).toBeVisible();
    expect(await page.evaluate(() => window.__haTouch?.factoryCalls('custom:pending-card'))).toBe(1);
  });

  test('drops a helper promise that resolves after unmount, then mounts one fresh card', async ({
    page,
  }) => {
    await open(page);
    await page.evaluate(() => {
      if (window.__haTouch) {
        window.__haTouch.helperMode = 'pending';
      }
    });
    await mount(page);
    await page.evaluate(() => window.__haTouch?.setState('on'));
    expect(await subscriptions(page)).toBe(0);

    await page.evaluate(() => window.__haTouch?.unmount());
    await page.evaluate(() => {
      window.__haTouch?.resolveHelpers();
      window.__haTouch?.mount();
    });

    const host = shell(page);
    await expect(host.locator('hui-tile-card')).toHaveCount(4);
    await expect(host.locator('button-card')).toHaveCount(1);
    await expect(
      cardNamed(host, 'hui-tile-card', 'Demo tile').locator('[data-mock="state"]'),
    ).toHaveText('On');

    const usesLatestHass = await page.evaluate(() => {
      const root = document.querySelector('ha-touch')?.shadowRoot;
      const slot = root?.querySelector('ha-touch-card-slot');
      const card = slot?.shadowRoot?.querySelector('hui-tile-card') ?? null;
      return card !== null && 'hass' in card && card.hass === window.__haTouch?.currentHass();
    });
    expect(usesLatestHass).toBe(true);
    expect(await subscriptions(page)).toBe(5);
  });
});

test.describe('scoped failures', () => {
  test('reports a malformed card at its indexed path while the sibling keeps working', async ({
    page,
  }) => {
    await open(page);
    await mount(page, shellWith([tile('Good tile'), { entity: ENTITY }]));

    const host = shell(page);
    await expect(host.locator('ha-touch-card-slot').nth(1).locator('.status')).toHaveText(
      'pages[0].cards[1]: Expected a card object with a nonblank type.',
    );
    await expect(host.locator('ha-touch-card-slot').nth(1).locator('.status')).toHaveAttribute(
      'role',
      'alert',
    );
    await page.evaluate(() => window.__haTouch?.setState('on'));
    await expect(
      cardNamed(host, 'hui-tile-card', 'Good tile').locator('[data-mock="state"]'),
    ).toHaveText('On');
  });

  test('leaves Home Assistant error cards intact and keeps siblings live', async ({ page }) => {
    await open(page);
    await mount(
      page,
      shellWith([
        { type: 'tile', name: 'Broken tile' },
        tile('Good tile'),
        { type: 'bogus-card', entity: ENTITY },
      ]),
    );

    const host = shell(page);
    await expect(host.locator('hui-error-card')).toHaveCount(2);
    await expect(host.locator('hui-error-card').first()).toHaveText('Specify an entity');
    await expect(host.locator('hui-error-card').last()).toHaveText(
      'Unknown type encountered: bogus-card',
    );
    await page.evaluate(() => window.__haTouch?.setState('on'));
    await expect(
      cardNamed(host, 'hui-tile-card', 'Good tile').locator('[data-mock="state"]'),
    ).toHaveText('On');
    await expect(host.locator('hui-error-card').first()).toHaveText('Specify an entity');
  });

  test('reports factory failures without affecting the sibling', async ({ page }) => {
    await open(page);
    await mount(
      page,
      shellWith([
        { type: 'non-element', entity: ENTITY },
        { type: 'throwing-factory', entity: ENTITY },
        { type: 'throwing-hass', entity: ENTITY },
        tile('Good tile'),
        { type: 'custom:nohyphen', entity: ENTITY },
      ]),
    );

    const host = shell(page);
    const slots = host.locator('ha-touch-card-slot');
    await expect(slots.nth(0).locator('.status')).toHaveText(
      'pages[0].cards[0]: Could not load non-element: the card factory did not return an element.',
    );
    await expect(slots.nth(1).locator('.status')).toHaveText(
      'pages[0].cards[1]: Could not load throwing-factory: factory exploded',
    );
    await expect(slots.nth(2).locator('.status')).toHaveText(
      'pages[0].cards[2]: Could not update throwing-hass: hass exploded',
    );
    await expect(slots.nth(4).locator('.status')).toHaveText(
      'pages[0].cards[4]: Invalid custom card type: custom:nohyphen.',
    );
    await page.evaluate(() => window.__haTouch?.setState('on'));
    await expect(
      cardNamed(host, 'hui-tile-card', 'Good tile').locator('[data-mock="state"]'),
    ).toHaveText('On');
  });

  test('mounts a lazily upgraded native element and replaces a failed one with the HA error card', async ({
    page,
  }) => {
    await open(page);
    await mount(
      page,
      shellWith([
        { type: 'lazy-native', entity: ENTITY, name: 'Lazy tile' },
        { type: 'rebuild-native', entity: ENTITY, name: 'Rebuild tile' },
        tile('Good tile'),
      ]),
    );

    const host = shell(page);
    await expect(host.locator('ha-touch-card-slot').nth(0).locator('.status')).toHaveText(
      'Loading card…',
    );

    await page.evaluate(async () => {
      window.__haTouch?.defineLazy();
      await customElements.whenDefined('mock-lazy-native');
    });
    await expect(host.locator('mock-lazy-native')).toHaveCount(1);
    await expect(
      host.locator('mock-lazy-native').locator('[data-mock="state"]'),
    ).toHaveText('Off');

    await page.evaluate(async () => {
      window.__haTouch?.defineRebuild();
      await customElements.whenDefined('mock-rebuild-native');
    });
    await expect(host.locator('ha-touch-card-slot').nth(1).locator('.status')).toHaveCount(0);
    await expect(host.locator('hui-error-card')).toHaveText('Lazy configuration failed');
    expect(await page.evaluate(() => window.__haTouch?.factoryCalls('rebuild-native'))).toBe(2);

    await page.evaluate(() => window.__haTouch?.setState('on'));
    await expect(
      cardNamed(host, 'hui-tile-card', 'Good tile').locator('[data-mock="state"]'),
    ).toHaveText('On');
    await expect(
      host.locator('mock-lazy-native').locator('[data-mock="state"]'),
    ).toHaveText('On');
  });

  test('waits for a delayed custom card registration', async ({ page }) => {
    await open(page);
    await mount(
      page,
      shellWith([
        { type: 'custom:delayed-card', entity: ENTITY, name: 'Delayed card' },
        tile('Good tile'),
      ]),
    );

    const host = shell(page);
    await expect(host.locator('ha-touch-card-slot').nth(0).locator('.status')).toHaveText(
      'Loading card…',
    );

    await page.evaluate(async () => {
      window.__haTouch?.defineCustom('delayed-card');
      await customElements.whenDefined('delayed-card');
    });

    await expect(cardNamed(host, 'delayed-card', 'Delayed card')).toBeVisible();
    await page.evaluate(() => window.__haTouch?.setState('on'));
    await expect(
      cardNamed(host, 'delayed-card', 'Delayed card').locator('[data-mock="state"]'),
    ).toHaveText('On');
  });
});

test.describe('availability failures', () => {
  test('reports missing and unusable card helpers as a scoped error', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      if (window.__haTouch) {
        window.__haTouch.helperMode = 'missing';
      }
    });
    await mount(page, shellWith([tile('Unavailable tile')]));

    let host = shell(page);
    await expect(host.locator('ha-touch-card-slot').first().locator('.status')).toHaveText(
      'pages[0].cards[0]: Home Assistant card helpers are unavailable. Open HA Touch in a Home Assistant dashboard.',
    );

    await page.evaluate(() => window.__haTouch?.unmount());
    await page.evaluate(() => {
      if (window.__haTouch) {
        window.__haTouch.helperMode = 'noncallable';
      }
    });
    await mount(page, shellWith([tile('Unavailable tile')]));
    host = shell(page);
    await expect(host.locator('ha-touch-card-slot').first().locator('.status')).toHaveText(
      'pages[0].cards[0]: Home Assistant card helpers are unavailable. Open HA Touch in a Home Assistant dashboard.',
    );

    await page.evaluate(() => window.__haTouch?.unmount());
    await page.evaluate(() => {
      if (window.__haTouch) {
        window.__haTouch.helperMode = 'rejecting';
      }
    });
    await mount(page, shellWith([tile('Unavailable tile')]));
    host = shell(page);
    await expect(host.locator('ha-touch-card-slot').first().locator('.status')).toHaveText(
      'pages[0].cards[0]: Could not load tile: helper load failed',
    );
  });
});

test.describe('deadlines', () => {
  test('times out native readiness, custom registration, and helper responses', async ({
    page,
  }) => {
    await open(page);
    await page.clock.install();

    await mount(
      page,
      shellWith([
        { type: 'never-ready', entity: ENTITY, name: 'Never ready' },
        tile('Good tile'),
      ]),
    );
    const host = shell(page);
    await expect(host.locator('ha-touch-card-slot').nth(0).locator('.status')).toHaveText(
      'Loading card…',
    );
    await page.clock.fastForward(6_000);
    await expect(host.locator('ha-touch-card-slot').nth(0).locator('.status')).toHaveText(
      'pages[0].cards[0]: Could not load never-ready: the card did not become ready.',
    );
    await expect(
      cardNamed(host, 'hui-tile-card', 'Good tile').locator('[data-mock="state"]'),
    ).toHaveText('Off');

    await page.evaluate(() => window.__haTouch?.unmount());
    await mount(page, shellWith([{ type: 'custom:missing-card', entity: ENTITY }]));
    await page.clock.fastForward(6_000);
    const afterRegistration = shell(page);
    await expect(
      afterRegistration.locator('ha-touch-card-slot').first().locator('.status'),
    ).toHaveText(
      'pages[0].cards[0]: Custom card custom:missing-card is not registered. Install its dashboard resource and reload.',
    );

    await page.evaluate(() => window.__haTouch?.unmount());
    await page.evaluate(() => {
      if (window.__haTouch) {
        window.__haTouch.helperMode = 'pending';
      }
    });
    await mount(page, shellWith([tile('Pending helpers tile')]));
    await page.clock.fastForward(6_000);
    const afterHelpers = shell(page);
    await expect(
      afterHelpers.locator('ha-touch-card-slot').first().locator('.status'),
    ).toHaveText(
      'pages[0].cards[0]: Could not load tile: Home Assistant card helpers did not respond.',
    );
  });
});

test.describe('shell presentation', () => {
  const shellRoot = (page: Page) => page.locator('ha-touch').locator('.shell');

  test('auto navigation follows the shell width and modes can be forced', async ({ page }) => {
    await open(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await mount(page);
    const shell = shellRoot(page);
    await expect(shell).toHaveAttribute('data-nav', 'rail');

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(shell).toHaveAttribute('data-nav', 'tabs');

    await page.evaluate((config) => window.__haTouch?.configure(config), {
      type: 'custom:ha-touch',
      navigation: 'tabs',
      pages: [{ id: 'overview', title: 'Overview', cards: [{ type: 'tile', entity: ENTITY, name: 'One' }] }],
    });
    await expect(shell).toHaveAttribute('data-nav', 'tabs');

    await page.evaluate((config) => window.__haTouch?.configure(config), {
      type: 'custom:ha-touch',
      navigation: 'rail',
      pages: [{ id: 'overview', title: 'Overview', cards: [{ type: 'tile', entity: ENTITY, name: 'One' }] }],
    });
    await expect(shell).toHaveAttribute('data-nav', 'rail');
    const navWidth = await shell.locator('nav').evaluate((element) => element.getBoundingClientRect().width);
    expect(navWidth).toBeLessThan(120);
  });

  test('appearance modes set the palette and auto follows the color scheme', async ({ page }) => {
    await open(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await mount(page);
    const shell = shellRoot(page);
    await expect(shell).toHaveAttribute('class', /appearance-dark/);
    const dark = await shell.evaluate((element) => getComputedStyle(element).backgroundColor);
    expect(dark).toBe('rgb(23, 20, 17)');

    await page.evaluate((config) => window.__haTouch?.configure(config), {
      type: 'custom:ha-touch',
      appearance: 'light',
      pages: [{ id: 'overview', title: 'Overview', cards: [{ type: 'tile', entity: ENTITY, name: 'One' }] }],
    });
    await expect(shell).toHaveAttribute('class', /appearance-light/);
    const light = await shell.evaluate((element) => getComputedStyle(element).backgroundColor);
    expect(light).toBe('rgb(245, 241, 232)');

    await page.evaluate((config) => window.__haTouch?.configure(config), {
      type: 'custom:ha-touch',
      appearance: 'auto',
      pages: [{ id: 'overview', title: 'Overview', cards: [{ type: 'tile', entity: ENTITY, name: 'One' }] }],
    });
    expect(await shell.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(
      'rgb(23, 20, 17)',
    );
    await page.emulateMedia({ colorScheme: 'light' });
    expect(await shell.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(
      'rgb(245, 241, 232)',
    );
  });

  test('icon-only modal action keeps sufficient contrast in light appearance', async ({
    page,
  }) => {
    await open(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await mount(
      page,
      shellWith(
        [tile('Demo tile')],
        { title: 'Quick controls', card: tile('Modal tile') },
        { appearance: 'light' },
      ),
    );

    const action = shellRoot(page).locator('button.nav-action');
    await expect(action.locator('.nav-label')).toBeHidden();
    const ratio = await action.evaluate((element) => {
      const icon = element.querySelector('.nav-icon');
      if (!icon) throw new Error('missing action icon');
      const parse = (value: string): [number, number, number] => {
        const srgb = value.match(/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
        if (srgb) {
          return [Number(srgb[1]) * 255, Number(srgb[2]) * 255, Number(srgb[3]) * 255];
        }
        const rgb = value.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
        if (rgb) {
          return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
        }
        throw new Error(`Unexpected color: ${value}`);
      };
      const luminance = (value: string): number => {
        const [r, g, b] = parse(value).map((channel) => {
          const normalized = channel / 255;
          return normalized <= 0.03928
            ? normalized / 12.92
            : ((normalized + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
      };
      const foreground = luminance(getComputedStyle(icon).color);
      const background = luminance(getComputedStyle(element).backgroundColor);
      return (
        (Math.max(foreground, background) + 0.05) /
        (Math.min(foreground, background) + 0.05)
      );
    });
    expect(ratio).toBeGreaterThanOrEqual(3);
  });

  test('spans control the wide grid and collapse on narrow widths', async ({ page }) => {
    await open(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await mount(page, {
      type: 'custom:ha-touch',
      pages: [
        {
          id: 'overview',
          title: 'Overview',
          spans: [8, 4],
          cards: [
            { type: 'tile', entity: ENTITY, name: 'Wide' },
            { type: 'tile', entity: ENTITY, name: 'Narrow' },
          ],
        },
      ],
    });

    const widths = async () =>
      page.locator('ha-touch').locator('ha-touch-card-slot').evaluateAll((elements) =>
        elements.map((element) => element.getBoundingClientRect().width),
      );

    const wide = await widths();
    expect(wide[0]).toBeGreaterThan((wide[1] ?? 0) * 1.5);

    await page.setViewportSize({ width: 390, height: 844 });
    const narrow = await widths();
    expect(Math.abs((narrow[0] ?? 0) - (narrow[1] ?? 0))).toBeLessThan(1);
  });
});
