import { LitElement, css, html, nothing } from 'lit';
import type { PropertyValues } from 'lit';
import { keyed } from 'lit/directives/keyed.js';

import type { Hass } from './card-helpers';
import { parseConfig, type HaTouchConfig } from './config';

const DEFAULT_TITLE = 'HA Touch';

/**
 * The touch shell: one card in a panel view that composes opaque cards in pages
 * plus one modal. Page and modal content identity is owned by the configuration;
 * `hass` is only forwarded.
 */
export class HaTouch extends LitElement {
  static override properties = {
    config: { state: true },
    activePage: { state: true },
    modalOpen: { state: true },
    hass: { attribute: false },
  };

  static override styles = css`
    :host {
      display: block;
      color: var(--primary-text-color, #1c1c1c);
      font-family: var(
        --ha-font-family-body,
        -apple-system,
        BlinkMacSystemFont,
        'Segoe UI',
        Roboto,
        sans-serif
      );
    }

    .shell {
      container-type: inline-size;
      display: block;
    }

    .header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    h1 {
      margin: 0;
      font-size: 1.25rem;
      line-height: 1.3;
    }

    .nav {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-left: auto;
    }

    button {
      min-height: 44px;
      min-width: 44px;
      padding: 8px 16px;
      border: 1px solid var(--divider-color, #d0d0d0);
      border-radius: 8px;
      background: var(--card-background-color, #ffffff);
      color: inherit;
      font: inherit;
      cursor: pointer;
    }

    button[aria-pressed='true'] {
      border: 2px solid var(--primary-color, #03a9f4);
      font-weight: 700;
      text-decoration: underline;
      text-underline-offset: 3px;
    }

    button:focus-visible {
      outline: 2px solid var(--primary-color, #03a9f4);
      outline-offset: 2px;
    }

    .page {
      margin-top: 12px;
    }

    h2 {
      margin: 0 0 8px;
      font-size: 1.05rem;
      line-height: 1.3;
    }

    .grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
    }

    .slot {
      min-width: 0;
    }

    @container (min-width: 48rem) {
      .grid {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      }

      .grid > .slot:last-child:nth-child(odd) {
        grid-column: 1 / -1;
      }
    }

    dialog {
      width: min(36rem, calc(100% - 2rem));
      max-height: calc(100vh - 2rem);
      padding: 16px;
      border: 1px solid var(--divider-color, #d0d0d0);
      border-radius: 12px;
      background: var(--card-background-color, #ffffff);
      color: var(--primary-text-color, #1c1c1c);
      overflow: auto;
    }

    dialog::backdrop {
      background: rgba(0, 0, 0, 0.4);
    }

    .modal-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .modal-header h2 {
      margin: 0;
    }

    .modal-body {
      margin-top: 12px;
    }
  `;

  declare private config: HaTouchConfig | undefined;
  declare private activePage: number;
  declare private modalOpen: boolean;
  declare hass?: Hass;

  private modalTrigger: HTMLElement | null = null;

  constructor() {
    super();
    this.activePage = 0;
    this.modalOpen = false;
  }

  /**
   * Validates first, so an invalid configuration never mutates the current shell.
   * A valid replacement closes the modal, resets to the first page, and invalidates
   * previous slots even when page ids are unchanged.
   */
  setConfig(input: unknown): void {
    const config = parseConfig(input);
    this.dismissModal();
    this.activePage = 0;
    this.config = config;
  }

  override disconnectedCallback(): void {
    const dialog = this.dialogElement;
    if (dialog?.open) {
      dialog.close();
    }
    this.modalOpen = false;
    this.modalTrigger = null;
    super.disconnectedCallback();
  }

  protected override updated(changed: PropertyValues): void {
    if (!changed.has('modalOpen') && !changed.has('config')) {
      return;
    }
    const dialog = this.dialogElement;
    if (!dialog) {
      return;
    }
    if (this.modalOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      this.closeButton?.focus();
      return;
    }
    if (dialog.open) {
      dialog.close();
    }
  }

  protected override render() {
    const config = this.config;
    if (!config) {
      return nothing;
    }
    const pageIndex = Math.min(this.activePage, config.pages.length - 1);
    const page = config.pages[pageIndex] ?? config.pages[0];
    if (!page) {
      return nothing;
    }
    const modal = config.modal;

    return html`
      <div class="shell">
        <header class="header">
          <h1>${config.title ?? DEFAULT_TITLE}</h1>
          <nav class="nav" aria-label="HA Touch pages">
            ${config.pages.map(
              (entry, index) => html`
                <button
                  type="button"
                  aria-pressed=${index === pageIndex ? 'true' : 'false'}
                  @click=${() => this.selectPage(index)}
                >
                  ${entry.title}
                </button>
              `,
            )}
            ${modal
              ? html`
                  <button
                    type="button"
                    class="modal-button"
                    @click=${this.openModal}
                  >
                    Open ${modal.title}
                  </button>
                `
              : nothing}
          </nav>
        </header>

        <section
          class="page"
          aria-labelledby="ha-touch-page-title"
          data-page-id=${page.id}
        >
          <h2 id="ha-touch-page-title">${page.title}</h2>
          <div class="grid">
            ${keyed(
              page,
              html`${page.cards.map(
                (card, index) => html`
                  <ha-touch-card-slot
                    class="slot"
                    .config=${card}
                    .configPath=${`pages[${pageIndex}].cards[${index}]`}
                    .hass=${this.hass}
                  ></ha-touch-card-slot>
                `,
              )}`,
            )}
          </div>
        </section>

        ${modal
          ? html`
              <dialog
                aria-labelledby="ha-touch-modal-title"
                @close=${this.handleDialogClose}
              >
                <div class="modal-header">
                  <h2 id="ha-touch-modal-title">${modal.title}</h2>
                  <button
                    type="button"
                    class="modal-close"
                    autofocus
                    @click=${this.closeModal}
                  >
                    Close
                  </button>
                </div>
                <div class="modal-body">
                  ${this.modalOpen
                    ? keyed(
                        modal,
                        html`
                          <ha-touch-card-slot
                            .config=${modal.card}
                            .configPath=${'modal.card'}
                            .hass=${this.hass}
                          ></ha-touch-card-slot>
                        `,
                      )
                    : nothing}
                </div>
              </dialog>
            `
          : nothing}
      </div>
    `;
  }

  private get dialogElement(): HTMLDialogElement | null {
    return this.shadowRoot?.querySelector('dialog') ?? null;
  }

  private get closeButton(): HTMLButtonElement | null {
    return this.shadowRoot?.querySelector('button.modal-close') ?? null;
  }

  private selectPage(index: number): void {
    if (index === this.activePage) {
      return;
    }
    if (index < 0 || index >= (this.config?.pages.length ?? 0)) {
      return;
    }
    this.activePage = index;
  }

  private openModal = (event: Event): void => {
    const target = event.currentTarget;
    this.modalTrigger = target instanceof HTMLElement ? target : null;
    this.modalOpen = true;
  };

  private closeModal = (): void => {
    const dialog = this.dialogElement;
    if (dialog?.open) {
      // The native close event owns the state change and focus restore.
      dialog.close();
      return;
    }
    this.modalOpen = false;
    this.restoreFocus();
  };

  private handleDialogClose = (): void => {
    if (this.dialogElement?.open) {
      // Ignore a queued close event if the modal was reopened in the meantime.
      return;
    }
    if (!this.modalOpen) {
      // Already dismissed through reconfiguration or disconnection.
      return;
    }
    this.modalOpen = false;
    this.restoreFocus();
  };

  private dismissModal(): void {
    const dialog = this.dialogElement;
    this.modalOpen = false;
    this.modalTrigger = null;
    if (dialog?.open) {
      dialog.close();
    }
  }

  private restoreFocus(): void {
    const trigger = this.modalTrigger;
    this.modalTrigger = null;
    if (trigger?.isConnected) {
      trigger.focus();
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'ha-touch': HaTouch;
  }
}