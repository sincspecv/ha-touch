import { LitElement, css, html, nothing } from 'lit';
import type { PropertyValues, TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';

import type { Hass } from './card-helpers';
import { parseConfig, type HaTouchConfig, type HaTouchPage } from './config';

const DEFAULT_TITLE = 'HA Touch';
const RAIL_MIN_WIDTH = 960;

type NavMode = 'rail' | 'tabs';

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
    navMode: { state: true },
    hass: { attribute: false },
  };

  static override styles = css`
    :host {
      display: block;
    }

    .frame {
      container-type: inline-size;
    }

    .shell {
      --ht-bg: var(--ha-touch-bg, #171411);
      --ht-card: var(--ha-touch-card, #221f1a);
      --ht-ink: var(--ha-touch-ink, #f5efe4);
      --ht-muted: var(--ha-touch-muted, #a79f90);
      --ht-line: var(--ha-touch-line, #363128);
      --ht-accent: var(--ha-touch-accent, #e7b53f);
      --ht-accent-ink: var(--ha-touch-accent-ink, #171411);
      --ht-active-bg: var(--ha-touch-active-bg, #2f2a22);
      --ht-active-ink: var(--ha-touch-active-ink, #f5efe4);

      display: flex;
      flex-direction: column;
      min-height: 100%;
      background: var(--ht-bg);
      color: var(--ht-ink);
      font-family: var(
        --ha-font-family-body,
        system-ui,
        -apple-system,
        'Segoe UI',
        Roboto,
        sans-serif
      );
    }

    .appearance-light {
      --ht-bg: var(--ha-touch-bg, #f5f1e8);
      --ht-card: var(--ha-touch-card, #ffffff);
      --ht-ink: var(--ha-touch-ink, #1b1a17);
      --ht-muted: var(--ha-touch-muted, #7c776c);
      --ht-line: var(--ha-touch-line, #e8e2d6);
      --ht-accent: var(--ha-touch-accent, #e9b93c);
      --ht-accent-ink: var(--ha-touch-accent-ink, #3a2c08);
      --ht-active-bg: var(--ha-touch-active-bg, #1b1a17);
      --ht-active-ink: var(--ha-touch-active-ink, #ffffff);
    }

    .appearance-auto {
      --ht-bg: var(--ha-touch-bg, #f5f1e8);
      --ht-card: var(--ha-touch-card, #ffffff);
      --ht-ink: var(--ha-touch-ink, #1b1a17);
      --ht-muted: var(--ha-touch-muted, #7c776c);
      --ht-line: var(--ha-touch-line, #e8e2d6);
      --ht-accent: var(--ha-touch-accent, #e9b93c);
      --ht-accent-ink: var(--ha-touch-accent-ink, #3a2c08);
      --ht-active-bg: var(--ha-touch-active-bg, #1b1a17);
      --ht-active-ink: var(--ha-touch-active-ink, #ffffff);
    }

    @media (prefers-color-scheme: dark) {
      .appearance-auto {
        --ht-bg: var(--ha-touch-bg, #171411);
        --ht-card: var(--ha-touch-card, #221f1a);
        --ht-ink: var(--ha-touch-ink, #f5efe4);
        --ht-muted: var(--ha-touch-muted, #a79f90);
        --ht-line: var(--ha-touch-line, #363128);
        --ht-accent: var(--ha-touch-accent, #e7b53f);
        --ht-accent-ink: var(--ha-touch-accent-ink, #171411);
        --ht-active-bg: var(--ha-touch-active-bg, #2f2a22);
        --ht-active-ink: var(--ha-touch-active-ink, #f5efe4);
      }
    }

    .layout {
      display: grid;
      grid-template-areas: 'nav' 'content';
      grid-template-rows: auto 1fr;
      min-height: 100%;
    }

    .nav {
      grid-area: nav;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 14px 20px;
      border-bottom: 1px solid var(--ht-line);
      overflow-x: auto;
    }

    .brand {
      display: none;
    }

    .nav-items {
      display: flex;
      gap: 8px;
    }

    .nav-button {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-height: 44px;
      min-width: 44px;
      padding: 0 14px;
      border: 1px solid transparent;
      border-radius: 14px;
      background: transparent;
      color: var(--ht-muted);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }

    .nav-button[aria-pressed='true'] {
      background: var(--ht-active-bg);
      color: var(--ht-active-ink);
    }

    .nav-button:focus-visible,
    .modal-button:focus-visible,
    .modal-close:focus-visible {
      outline: 2px solid var(--ht-accent);
      outline-offset: 2px;
    }

    .nav-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
    }

    .monogram {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.02em;
    }

    .page {
      grid-area: content;
      display: flex;
      flex-direction: column;
      gap: 16px;
      min-width: 0;
      padding: 22px 24px 26px;
    }

    .page-header {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    h1 {
      margin: 0;
      font-size: clamp(26px, 3vw, 34px);
      line-height: 1.1;
      font-weight: 700;
      letter-spacing: -0.02em;
    }

    .modal-button {
      margin-left: auto;
      min-height: 44px;
      min-width: 44px;
      padding: 0 18px;
      border: 1px solid var(--ht-line);
      border-radius: 14px;
      background: var(--ht-card);
      color: var(--ht-ink);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }

    .grid {
      display: grid;
      grid-template-columns: 1fr;
      align-items: start;
      gap: 14px;
    }

    .slot {
      min-width: 0;
      grid-column: 1 / -1;
    }

    @container (min-width: 48rem) {
      .grid {
        grid-template-columns: repeat(12, minmax(0, 1fr));
      }

      .slot {
        grid-column: span var(--ht-span, 6);
      }
    }

    .shell[data-nav='rail'] .layout {
      grid-template-areas: 'nav content';
      grid-template-columns: 92px minmax(0, 1fr);
      grid-template-rows: 1fr;
    }

    .shell[data-nav='rail'] .nav {
      flex-direction: column;
      align-items: center;
      gap: 10px;
      padding: 20px 0;
      border-right: 1px solid var(--ht-line);
      border-bottom: 0;
      overflow-x: visible;
      overflow-y: auto;
    }

    .shell[data-nav='rail'] .brand {
      display: grid;
      place-items: center;
      flex: none;
      width: 44px;
      height: 44px;
      margin-bottom: 14px;
      border-radius: 14px;
      background: var(--ht-accent);
      color: var(--ht-accent-ink);
      font-size: 14px;
      font-weight: 700;
    }

    .shell[data-nav='rail'] .nav-items {
      flex-direction: column;
      gap: 8px;
    }

    .shell[data-nav='rail'] .nav-button {
      flex-direction: column;
      gap: 4px;
      width: 68px;
      height: 64px;
      min-height: 64px;
      padding: 8px;
      border-radius: 18px;
      font-size: 11px;
    }

    .shell[data-nav='rail'] .nav-label {
      max-width: 100%;
      font-size: 11px;
      line-height: 1.1;
      text-align: center;
    }

    dialog {
      width: min(36rem, calc(100% - 2rem));
      max-height: calc(100vh - 2rem);
      padding: 20px 22px 22px;
      border: 1px solid var(--ht-line);
      border-radius: 26px;
      background: var(--ht-card);
      color: var(--ht-ink);
      overflow: auto;
    }

    dialog::backdrop {
      background: rgba(0, 0, 0, 0.55);
    }

    .modal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .modal-header h2 {
      margin: 0;
      font-size: 20px;
      font-weight: 700;
    }

    .modal-close {
      min-height: 44px;
      min-width: 44px;
      padding: 0 18px;
      border: 1px solid var(--ht-line);
      border-radius: 14px;
      background: var(--ht-bg);
      color: var(--ht-ink);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }

    .modal-body {
      margin-top: 16px;
    }
  `;

  declare private config: HaTouchConfig | undefined;
  declare private activePage: number;
  declare private modalOpen: boolean;
  declare private navMode: NavMode;
  declare hass?: Hass;

  private modalTrigger: HTMLElement | null = null;
  private resizeObserver: ResizeObserver | undefined;

  constructor() {
    super();
    this.activePage = 0;
    this.modalOpen = false;
    this.navMode = 'tabs';
  }

  /**
   * Validates first, so invalid configuration never mutates the current shell.
   * A valid replacement closes the modal, resets to the first page, and invalidates
   * previous slots even when page ids are unchanged.
   */
  setConfig(input: unknown): void {
    const config = parseConfig(input);
    this.dismissModal();
    this.activePage = 0;
    this.config = config;
    this.updateNavMode();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.updateNavMode());
      this.resizeObserver.observe(this);
    }
    this.updateNavMode();
  }

  override disconnectedCallback(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = undefined;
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
    const title = config.title ?? DEFAULT_TITLE;
    const appearance = config.appearance ?? 'dark';

    return html`
      <div class="frame">
        <div
          class="shell appearance-${appearance}"
          data-nav=${this.navMode}
        >
          <div class="layout">
            <nav class="nav" aria-label="HA Touch pages">
              <div class="brand" aria-hidden="true">${initials(title)}</div>
              <div class="nav-items">
                ${config.pages.map(
                  (entry, index) => html`
                    <button
                      type="button"
                      class="nav-button"
                      aria-pressed=${index === pageIndex ? 'true' : 'false'}
                      @click=${() => this.selectPage(index)}
                    >
                      <span class="nav-icon" aria-hidden="true"
                        >${pageMark(entry)}</span
                      >
                      <span class="nav-label">${entry.title}</span>
                    </button>
                  `,
                )}
              </div>
            </nav>

            <section
              class="page"
              aria-labelledby="ha-touch-page-title"
              data-page-id=${page.id}
            >
              <header class="page-header">
                <h1 id="ha-touch-page-title">${page.title}</h1>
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
              </header>
              <div class="grid">
                ${keyed(
                  page,
                  html`${page.cards.map(
                    (card, index) => html`
                      <ha-touch-card-slot
                        class="slot"
                        style=${`--ht-span:${spanFor(page, index)}`}
                        .config=${card}
                        .configPath=${`pages[${pageIndex}].cards[${index}]`}
                        .hass=${this.hass}
                      ></ha-touch-card-slot>
                    `,
                  )}`,
                )}
              </div>
            </section>
          </div>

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
      </div>
    `;
  }

  private updateNavMode(): void {
    const mode = this.config?.navigation ?? 'auto';
    const next: NavMode =
      mode === 'auto'
        ? this.getBoundingClientRect().width >= RAIL_MIN_WIDTH
          ? 'rail'
          : 'tabs'
        : mode;
    if (next !== this.navMode) {
      this.navMode = next;
    }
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
      dialog.close();
      return;
    }
    this.modalOpen = false;
    this.restoreFocus();
  };

  private handleDialogClose = (): void => {
    if (this.dialogElement?.open) {
      return;
    }
    if (!this.modalOpen) {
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

function initials(title: string): string {
  const letters = title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
  return letters === '' ? 'HT' : letters;
}

function pageMark(page: HaTouchPage): TemplateResult {
  if (page.icon !== undefined) {
    return iconSvg(page.icon);
  }
  const letter = page.title.trim().charAt(0).toUpperCase();
  return html`<span class="monogram">${letter === '' ? '•' : letter}</span>`;
}

function spanFor(page: HaTouchPage, index: number): number {
  const explicit = page.spans?.[index];
  if (explicit !== undefined) {
    return explicit;
  }
  const lastOdd = page.cards.length % 2 === 1 && index === page.cards.length - 1;
  return lastOdd ? 12 : 6;
}

function iconSvg(icon: NonNullable<HaTouchPage['icon']>): TemplateResult {
  switch (icon) {
    case 'home':
      return html`<svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2h-4v-6H9v6H5a2 2 0 0 1-2-2Z" />
      </svg>`;
    case 'media':
      return html`<svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <rect x="3" y="5" width="18" height="12" rx="2" />
        <path d="M8 21h8" />
      </svg>`;
    case 'camera':
      return html`<svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3Z" />
        <circle cx="12" cy="13" r="3" />
      </svg>`;
    case 'climate':
      return html`<svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M14 14.76V5a2 2 0 0 0-4 0v9.76a4 4 0 1 0 4 0Z" />
      </svg>`;
    case 'light':
      return html`<svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M9 18h6" />
        <path d="M10 22h4" />
        <path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2Z" />
      </svg>`;
    case 'list':
      return html`<svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
      </svg>`;
    case 'calendar':
      return html`<svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <rect x="3" y="4" width="18" height="17" rx="3" />
        <path d="M8 2v4M16 2v4M3 10h18" />
      </svg>`;
    case 'grid':
    default:
      return html`<svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'ha-touch': HaTouch;
  }
}