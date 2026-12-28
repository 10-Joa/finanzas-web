import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { FormField, FormRoot, maxLength } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { returnUrl } from '../../core/auth/guards';
import { apiForm } from '../../core/forms/api-form';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { createCategory, listCategories } from '../../shared/api/functions';
import { CategoryKind } from '../../shared/api/models';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    food: 'Comida',
    utilities: 'Servicios',
    transport: 'Transporte',
    health: 'Salud',
    home: 'Hogar',
    shopping: 'Compras',
    education: 'Educación',
    tithesAndDonations: 'Diezmo y donaciones',
    entertainment: 'Ocio',
    others: 'Otros',
    salary: 'Sueldo',
    business: 'Negocio',
    refunds: 'Devoluciones',
    otherIncome: 'Otros ingresos',
    chooseYourCategories: 'Elige tus categorías',
    checkTheExamples: (space: Value) =>
      `Para «${space}». Marca los ejemplos que te sirvan o escribe las tuyas. Es opcional.`,
    addTo: 'Añadir a ',
    add: 'Añadir',
    youCanAlsoStartWithout:
      'Sin ninguna también puedes empezar: las creas al registrar un movimiento o en Ajustes.',
    youCanChangeThemAnytime: (chosen: Value) =>
      `${chosen} Puedes cambiarlas cuando quieras en Ajustes.`,
    oneChosen: '1 elegida.',
    chosen: (count: Value) => `${count} elegidas.`,
    start: 'Empezar',
    expenses: 'Egresos',
    anotherExpense: 'Otro egreso',
    forExampleGym: 'Ej.: Gym',
    income: 'Ingresos',
    anotherIncome: 'Otro ingreso',
    forExampleRent: 'Ej.: Alquiler',
    useUpTo80Characters: 'Usa hasta 80 caracteres.',
  },
  en: {
    food: 'Food',
    utilities: 'Utilities',
    transport: 'Transport',
    health: 'Health',
    home: 'Home',
    shopping: 'Shopping',
    education: 'Education',
    tithesAndDonations: 'Tithes and donations',
    entertainment: 'Entertainment',
    others: 'Others',
    salary: 'Salary',
    business: 'Business',
    refunds: 'Refunds',
    otherIncome: 'Other income',
    chooseYourCategories: 'Choose your categories',
    checkTheExamples: (space: Value) =>
      `For “${space}”. Check the examples that suit you or write your own. It’s optional.`,
    addTo: 'Add to ',
    add: 'Add',
    youCanAlsoStartWithout:
      'You can also start without any: create them when you record a transaction or in Settings.',
    youCanChangeThemAnytime: (chosen: Value) =>
      `${chosen} You can change them anytime in Settings.`,
    oneChosen: '1 chosen.',
    chosen: (count: Value) => `${count} chosen.`,
    start: 'Start',
    expenses: 'Expenses',
    anotherExpense: 'Another expense',
    forExampleGym: 'E.g. Gym',
    income: 'Income',
    anotherIncome: 'Another income',
    forExampleRent: 'E.g. Rent',
    useUpTo80Characters: 'Use up to 80 characters.',
  },
});

interface Choice {
  kind: CategoryKind;
  name: string;
  chosen: boolean;
}

/** Solo ejemplos: el servidor no crea ninguna. */
const EXAMPLES: Record<CategoryKind, readonly string[]> = {
  EXPENSE: [
    TEXT.food,
    TEXT.utilities,
    TEXT.transport,
    TEXT.health,
    TEXT.home,
    TEXT.shopping,
    TEXT.education,
    TEXT.tithesAndDonations,
    TEXT.entertainment,
    TEXT.others,
  ],
  INCOME: [TEXT.salary, TEXT.business, TEXT.refunds, TEXT.otherIncome],
};

const isSame = (one: Pick<Choice, 'kind' | 'name'>, other: Pick<Choice, 'kind' | 'name'>) =>
  one.kind === other.kind && one.name.toLowerCase() === other.name.toLowerCase();

/** Al estrenar un espacio, que empieza sin categorías. Es opcional: también se crean al registrar y en Ajustes. */
@Component({
  selector: 'app-first-categories-page',
  imports: [Control, ErrorMessage, Field, FormField, FormRoot, LoadState, PageHeader, SubmitButton],
  template: `
    <app-page-header
      [heading]="t.chooseYourCategories"
      [subtitle]="t.checkTheExamples(active.workspace()?.name ?? '')"
    />
    <app-load-state [of]="data" />
    @if (data.hasValue() && data.value()) {
      <form class="form" [formRoot]="form.fields">
        <div class="kinds">
          @for (group of groups; track group.kind) {
            <fieldset>
              <legend>{{ group.label }}</legend>
              <div class="options">
                @for (choice of choices(); track choice.kind + choice.name) {
                  @if (choice.kind === group.kind) {
                    <label>
                      <input type="checkbox" [checked]="choice.chosen" (change)="toggle(choice)" />
                      {{ choice.name }}
                    </label>
                  }
                }
              </div>
              <div class="own">
                <app-field [label]="group.own">
                  <input
                    appControl
                    autocomplete="off"
                    [placeholder]="group.example"
                    [formField]="form.fields[group.kind]"
                    (keydown.enter)="$event.preventDefault(); add(group.kind)"
                  />
                </app-field>
                <button
                  type="button"
                  class="btn"
                  [attr.aria-label]="t.addTo + group.label"
                  (click)="add(group.kind)"
                >
                  {{ t.add }}
                </button>
              </div>
            </fieldset>
          }
        </div>
        <p class="hint" role="status">
          @if (count() === 0) {
            {{ t.youCanAlsoStartWithout }}
          } @else {
            {{ t.youCanChangeThemAnytime(count() === 1 ? t.oneChosen : t.chosen(count())) }}
          }
        </p>
        <app-error-message [error]="form.error()" />
        <app-submit-button [label]="t.start" [busy]="form.busy()" [wait]="form.wait()" />
      </form>
    }
  `,
  styles: `
    :host {
      overflow-wrap: anywhere;
    }
    .kinds {
      display: grid;
      gap: var(--space-6);

      @media (width >= 768px) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    fieldset {
      min-inline-size: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      padding: 0;
      font-weight: 600;
    }
    .options {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0 var(--space-3);
      margin-block-end: var(--space-2);
    }
    .options label {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-block-size: var(--touch);
    }
    .options input {
      flex: none;
      inline-size: 1.25rem;
      block-size: 1.25rem;
      margin: 0;
      accent-color: var(--color-primary);
    }
    .own {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: var(--space-2);
    }
    /* A la altura del campo, bajo su etiqueta, aunque salga un error */
    .own .btn {
      align-self: start;
      margin-block-start: calc(var(--text-sm) * 1.5 + var(--space-1));
    }
  `,
})
export class FirstCategoriesPage {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly active = inject(ActiveWorkspace);
  /** De la dirección: a dónde se iba antes de crear la cuenta. */
  readonly returnUrl = input<string>();

  protected readonly groups: readonly {
    kind: CategoryKind;
    label: string;
    own: string;
    example: string;
  }[] = [
    {
      kind: 'EXPENSE',
      label: TEXT.expenses,
      own: TEXT.anotherExpense,
      example: TEXT.forExampleGym,
    },
    { kind: 'INCOME', label: TEXT.income, own: TEXT.anotherIncome, example: TEXT.forExampleRent },
  ];

  protected readonly data = resource({
    params: () => this.active.id() ?? undefined,
    loader: () => this.isEmpty(),
  });
  protected readonly choices = signal<readonly Choice[]>(
    this.groups.flatMap(({ kind }) =>
      EXAMPLES[kind].map((name) => ({ kind, name, chosen: false })),
    ),
  );
  protected readonly count = computed(() => this.choices().filter(({ chosen }) => chosen).length);

  protected readonly form = apiForm<Record<CategoryKind, string>>({
    initial: { EXPENSE: '', INCOME: '' },
    rules: (path) => {
      maxLength(path.EXPENSE, 80, { message: TEXT.useUpTo80Characters });
      maxLength(path.INCOME, 80, { message: TEXT.useUpTo80Characters });
    },
    send: () => this.save(),
  });

  /** Con categorías ya creadas, lo que toca es ordenarlas en Ajustes. */
  private async isEmpty(): Promise<boolean> {
    const categories = await firstValueFrom(this.api.invoke(listCategories));
    if (categories.length > 0) {
      await this.router.navigateByUrl('/settings/categories', { replaceUrl: true });
    }
    return categories.length === 0;
  }

  protected toggle(choice: Choice): void {
    this.choices.update((all) =>
      all.map((one) => (one === choice ? { ...one, chosen: !one.chosen } : one)),
    );
  }

  /** La escrita queda marcada. Si ya estaba en la lista, se marca esa. */
  protected add(kind: CategoryKind): void {
    const field = this.form.fields[kind]();
    const added = { kind, name: field.value().trim(), chosen: true };
    if (!added.name || added.name.length > 80) {
      return;
    }
    this.choices.update((all) =>
      all.some((one) => isSame(one, added))
        ? all.map((one) => (isSame(one, added) ? { ...one, chosen: true } : one))
        : [...all, added],
    );
    field.reset('');
  }

  private async save(): Promise<void> {
    // Lo escrito sin pulsar «Añadir» también cuenta
    this.groups.forEach(({ kind }) => this.add(kind));
    const chosen = this.choices().filter((choice) => choice.chosen);
    if (chosen.length > 0) {
      // Se compara con lo que hay ahora: si algo falló a medias, reintentar solo crea las que faltan
      const current = await firstValueFrom(this.api.invoke(listCategories));
      for (const choice of chosen) {
        if (!current.some((category) => isSame(category, choice))) {
          const { name, kind } = choice;
          await firstValueFrom(this.api.invoke(createCategory, { body: { name, kind } }));
        }
      }
    }
    await this.router.navigateByUrl(returnUrl(this.router, this.returnUrl() ?? null), {
      replaceUrl: true,
    });
  }
}
