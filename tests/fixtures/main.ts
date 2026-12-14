import { parse } from 'yaml';

import dashboardRaw from '../../examples/dashboard.yaml?raw';
import { isRecord } from './guards';
import { installFixture } from './ha';

function firstCard(): unknown {
  const dashboard: unknown = parse(dashboardRaw);
  if (!isRecord(dashboard)) {
    throw new Error('Dashboard root must be an object');
  }
  const views = dashboard.views;
  if (!Array.isArray(views) || views.length === 0) {
    throw new Error('Dashboard needs at least one view');
  }
  const view = views[0];
  if (!isRecord(view)) {
    throw new Error('View must be an object');
  }
  const cards = view.cards;
  if (!Array.isArray(cards) || cards.length === 0) {
    throw new Error('View needs at least one card');
  }
  return cards[0];
}

window.__haTouch = installFixture(firstCard());

await customElements.whenDefined('ha-touch');

document.getElementById('boot-note')?.remove();
document.body.dataset['ready'] = 'true';