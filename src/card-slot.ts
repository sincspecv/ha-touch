import { LitElement, css, html, nothing } from 'lit';
import type { PropertyValues } from 'lit';

import {
  CardLoadError,
  createEmbeddedCard,
  type EmbeddedCard,
  type Hass,
} from './card-helpers';
import { parseCardConfig, type CardConfig } from './config';

const LOADING_MESSAGE = 'Loading card…';

/**
 * Owns exactly one embedded card for one connection: parse, create, assign the
 * latest `hass`, and tear down. The shell decides slot identity; once mounted, an
 * update only forwards `hass` and never recreates or reconfigures the node.
 */
export class HaTouchCardSlot extends LitElement {
  static override properties = {
    config: { attribute: false },
    configPath: { attribute: false },
    hass: { attribute: false },
    status: { state: true },
    failed: { state: true },
  };

  static override styles = css`
    :host {
      display: block;
      min-width: 0;
    }

    .status {
      margin: 0;
      padding: 8px 12px;
      font-size: 0.875rem;
      line-height: 1.4;
      color: var(--secondary-text-color, #555);
      overflow-wrap: anywhere;
    }

    .status[role='alert'] {
      color: var(--error-color, #b00020);
    }
  `;

  declare config: unknown;
  declare configPath: string;
  declare hass?: Hass;
  declare private status: string;
  declare private failed: boolean;

  private parsedConfig: CardConfig | null = null;
  private configFailure: string | null = null;
  private node: EmbeddedCard | null = null;
  private attempt: { controller: AbortController; token: number } | null = null;
  private attemptToken = 0;
  private attempted = false;

  constructor() {
    super();
    this.configPath = '';
    this.status = LOADING_MESSAGE;
    this.failed = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // Properties set in the same task as insertion may not have produced an update
    // yet, and a reconnect does not trigger one. Start from a microtask instead.
    void Promise.resolve().then(() => {
      if (!this.isConnected) {
        return;
      }
      this.prepareConfig();
      this.startAttempt();
    });
  }

  override disconnectedCallback(): void {
    this.attemptToken += 1;
    this.attempt?.controller.abort();
    this.attempt = null;
    this.attempted = false;
    const node = this.node;
    this.node = null;
    node?.remove();
    super.disconnectedCallback();
  }

  protected override updated(changed: PropertyValues): void {
    if (!changed.has('hass')) {
      return;
    }
    this.startAttempt();
    this.forwardHass();
  }

  protected override render() {
    return html`
      <div class="card" part="card"></div>
      ${this.status === ''
        ? nothing
        : html`<p class="status" role=${this.failed ? 'alert' : nothing}>${this.status}</p>`}
    `;
  }

  private get container(): HTMLDivElement | null {
    const card = this.renderRoot.querySelector('.card');
    return card instanceof HTMLDivElement ? card : null;
  }

  private prepareConfig(): void {
    if (this.parsedConfig !== null || this.configFailure !== null) {
      return;
    }
    try {
      this.parsedConfig = parseCardConfig(this.config);
    } catch (error) {
      this.configFailure = messageOf(error);
      this.showFailure(this.configFailure);
    }
  }

  private startAttempt(): void {
    const config = this.parsedConfig;
    if (
      !this.isConnected ||
      this.attempted ||
      config === null ||
      this.node !== null ||
      this.attempt !== null ||
      this.hass === undefined
    ) {
      return;
    }
    this.attempted = true;
    const controller = new AbortController();
    const token = ++this.attemptToken;
    this.attempt = { controller, token };
    this.status = LOADING_MESSAGE;
    this.failed = false;

    createEmbeddedCard(config, controller.signal).then(
      (node) => this.finishAttempt(node, token, controller),
      (error: unknown) => this.failAttempt(error, token, controller),
    );
  }

  private finishAttempt(
    node: EmbeddedCard,
    token: number,
    controller: AbortController,
  ): void {
    if (controller.signal.aborted || token !== this.attemptToken) {
      node.remove();
      return;
    }
    this.attempt = null;
    if (!this.isConnected) {
      node.remove();
      return;
    }
    this.node = node;
    this.forwardHass();
  }

  private failAttempt(
    error: unknown,
    token: number,
    controller: AbortController,
  ): void {
    if (controller.signal.aborted || token !== this.attemptToken) {
      return;
    }
    this.attempt = null;
    this.showFailure(messageOf(error));
  }

  private forwardHass(): void {
    const node = this.node;
    const hass = this.hass;
    if (!node || hass === undefined) {
      return;
    }
    try {
      node.hass = hass;
    } catch (error) {
      const type = this.parsedConfig?.type ?? 'card';
      const message = `Could not update ${type}: ${messageOf(error)}`;
      node.remove();
      this.node = null;
      this.showFailure(message);
      return;
    }
    if (node.parentNode !== this.container) {
      this.container?.append(node);
      this.status = '';
      this.failed = false;
    }
  }

  private showFailure(message: string): void {
    this.status =
      this.configPath === '' ? message : `${this.configPath}: ${message}`;
    this.failed = true;
  }
}

function messageOf(error: unknown): string {
  if (error instanceof CardLoadError) {
    return error.message;
  }
  if (error instanceof Error && error.message !== '') {
    return error.message;
  }
  const text = String(error);
  return text === '' ? 'Unknown error.' : text;
}

if (customElements.get('ha-touch-card-slot') === undefined) {
  customElements.define('ha-touch-card-slot', HaTouchCardSlot);
}

declare global {
  interface HTMLElementTagNameMap {
    'ha-touch-card-slot': HaTouchCardSlot;
  }
}