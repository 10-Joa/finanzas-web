import { Component, computed, input } from '@angular/core';

/** Trazos de 24 × 24. Un ícono nuevo se agrega aquí. */
const PATHS = {
  summary: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',
  week: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  accounts: 'M3 7h18v12H3zM3 7l12-4v4M16 13h2',
  installments: 'M3 6h18v12H3zM3 10h18M7 15h4',
  repeat: 'M4 11a7 7 0 0 1 12-4l3 3M19 5v5h-5M20 13a7 7 0 0 1-12 4l-3-3M5 19v-5h5',
  goals: 'M5 21V4M5 4h13l-3 4 3 4H5',
  projects: 'M4 20V9l8-5 8 5v11zM10 20v-6h4v6',
  budgets: 'M12 4a8 8 0 1 0 8 8h-8zM16 4.5A8 8 0 0 1 19.5 8H16z',
  reports: 'M4 20h16M7 20v-7M12 20V5M17 20v-10',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 5h4v4h-4zM7 15h4v4H7z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  sidebar: 'M4 5h16v14H4zM9.5 5v14',
  plus: 'M12 5v14M5 12h14',
  alert: 'M12 4l9 16H3zM12 10v4M12 17h.01',
  bell: 'M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4',
  chevron: 'M9 6l6 6-6 6',
  close: 'M7 7l10 10M17 7L7 17',
  leave: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9',
  income: 'M12 5v14M6 13l6 6 6-6',
  expense: 'M12 19V5M6 11l6-6 6 6',
  transfer: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4',
  tag: 'M4 4h8l8 8-8 8-8-8zM8.5 8.5h.01',
  people:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20a6 6 0 0 1 12 0M16 4.5a3.5 3.5 0 0 1 0 6M18 14.5a6 6 0 0 1 3 5.5',
  import: 'M12 4v11M7 10l5 5 5-5M4 20h16',
  switch: 'M8 10l4-4 4 4M8 14l4 4 4-4',
} as const;

export type IconName = keyof typeof PATHS;

/** Siempre decorativo: el texto (o `aria-label`) va en el botón o enlace que lo contiene. */
@Component({
  selector: 'app-icon',
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path [attr.d]="path()" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
    svg {
      inline-size: 1.5rem;
      block-size: 1.5rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.75;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
})
export class Icon {
  readonly name = input.required<IconName>();
  protected readonly path = computed(() => PATHS[this.name()]);
}
