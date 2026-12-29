import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FileAccess } from '../../core/auth/file-access';
import { ApiError } from '../../core/http/api-error';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import {
  deleteGoalCover,
  deleteGoalItem,
  deletePlace,
  updatePlace,
  uploadGoalCover,
} from '../../shared/api/functions';
import { Goal, GoalItem, GoalPlace } from '../../shared/api/models';
import { formatMoney } from '../../shared/format/money';
import { askToConfirm } from '../../shared/ui/confirm-dialog';
import { openForm } from '../../shared/ui/dialog-frame';
import { ProgressBar } from '../../shared/ui/progress-bar';
import { Toaster } from '../../shared/ui/toast';
import { itemsTotal } from './goal';
import { GoalPhoto } from './goal-photo';
import { ItemDialog, ItemDialogData } from './item-dialog';
import { shrinkPhoto } from './photo';
import { PlaceDialog, PlaceDialogData } from './place-dialog';
import { ProfileDialog } from './profile-dialog';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    profile: 'Ficha',
    editProfile: 'Editar ficha',
    uploading: 'Subiendo…',
    changePhoto: 'Cambiar foto',
    addPhoto: 'Agregar foto',
    removePhoto: 'Quitar foto',
    goalPhoto: 'Foto de la meta',
    giveItAPhotoA: 'Ponle una foto, el destino y una frase que te anime a seguir.',
    whatWillTheMoneyGo: '¿En qué se irá el dinero?',
    addExpense: '+ Agregar gasto',
    goalExpenses: 'Gastos de la meta',
    ofYourGoal: (percent: Value) => `${percent} % de tu meta`,
    editExpense: 'Editar gasto ',
    edit: 'Editar',
    deleteExpense: 'Eliminar gasto ',
    deleteIt: 'Eliminar',
    placesToVisit: 'Lugares por visitar',
    addPlace: '+ Agregar lugar',
    editPlace: 'Editar lugar ',
    deletePlace: 'Eliminar lugar ',
    destination: 'Destino',
    duration: 'Duración',
    notes: 'Notas',
    ticketsHotelFoodTheyreParts: 'Pasajes, hotel, comida… Son partes de tu meta. Son opcionales.',
    theyAddUpToAnd: (sum: Value) =>
      `Suman ${sum}, y ese es el monto de tu meta porque no escribiste otro.`,
    theyAddUpToMore: (sum: Value, left: Value, targetAmount: Value) =>
      `Suman ${sum}: ${left} más que tu meta de ${targetAmount}.`,
    ofInExpensesAndUnassigned: (targetAmount: Value, sum: Value, left: Value) =>
      `De ${targetAmount}: ${sum} en gastos y ${left} sin repartir.`,
    writeDownWhereYouWant: 'Anota a dónde quieres ir y márcalo cuando lo hayas visitado.',
    youVisitedOf: (visited: Value, all: Value) => `Visitaste ${visited} de ${all}.`,
    thatImageCouldntBeOpened: 'No se pudo abrir esa imagen. Prueba con una JPG o PNG.',
    photoSaved: 'Foto guardada.',
    removeThePhoto: '¿Quitar la foto?',
    theGoalWillHaveNo: 'La meta se queda sin foto. Puedes poner otra cuando quieras.',
    photoRemoved: 'Foto quitada.',
    deleteThisExpense: '¿Eliminar este gasto?',
    isRemovedFromTheList: (name: Value, part: Value) => `«${name}» sale de la lista. ${part}`,
    yourGoalIsTheSum: 'Tu meta vale la suma de sus gastos: también bajará.',
    yourGoalAmountDoesntChange: 'El monto de tu meta no cambia.',
    expenseDeleted: 'Gasto eliminado.',
    deleteThisPlace: '¿Eliminar este lugar?',
    placeIsRemoved: (name: Value) => `«${name}» sale de la lista. No cambia el monto de tu meta.`,
    placeDeleted: 'Lugar eliminado.',
  },
  en: {
    profile: 'Details',
    editProfile: 'Edit details',
    uploading: 'Uploading…',
    changePhoto: 'Change photo',
    addPhoto: 'Add photo',
    removePhoto: 'Remove photo',
    goalPhoto: 'Goal photo',
    giveItAPhotoA: 'Add a photo, a destination and a quote to keep you motivated.',
    whatWillTheMoneyGo: 'What’s the money for?',
    addExpense: '+ Add expense',
    goalExpenses: 'Goal expenses',
    ofYourGoal: (percent: Value) => `${percent}% of your goal`,
    editExpense: 'Edit expense ',
    edit: 'Edit',
    deleteExpense: 'Delete expense ',
    deleteIt: 'Delete',
    placesToVisit: 'Places to visit',
    addPlace: '+ Add place',
    editPlace: 'Edit place ',
    deletePlace: 'Delete place ',
    destination: 'Destination',
    duration: 'Duration',
    notes: 'Notes',
    ticketsHotelFoodTheyreParts:
      'Tickets, hotel, food… They’re part of your goal, and they’re optional.',
    theyAddUpToAnd: (sum: Value) =>
      `They add up to ${sum}. That’s your goal amount, since you didn’t set a different one.`,
    theyAddUpToMore: (sum: Value, left: Value, targetAmount: Value) =>
      `They add up to ${sum}, ${left} over your ${targetAmount} goal.`,
    ofInExpensesAndUnassigned: (targetAmount: Value, sum: Value, left: Value) =>
      `Out of ${targetAmount}, ${sum} is in expenses and ${left} isn’t assigned.`,
    writeDownWhereYouWant: 'List the places you want to go and check them off as you visit them.',
    youVisitedOf: (visited: Value, all: Value) => `Visited ${visited} of ${all}.`,
    thatImageCouldntBeOpened: 'We couldn’t open that image. Try a JPG or PNG.',
    photoSaved: 'Photo saved.',
    removeThePhoto: 'Remove the photo?',
    theGoalWillHaveNo: 'The goal won’t have a photo. You can add another one anytime.',
    photoRemoved: 'Photo removed.',
    deleteThisExpense: 'Delete this expense?',
    isRemovedFromTheList: (name: Value, part: Value) =>
      `“${name}” will be removed from the list. ${part}`,
    yourGoalIsTheSum: 'Your goal is the total of its expenses, so it will go down too.',
    yourGoalAmountDoesntChange: 'Your goal amount won’t change.',
    expenseDeleted: 'Expense deleted.',
    deleteThisPlace: 'Delete this place?',
    placeIsRemoved: (name: Value) =>
      `“${name}” will be removed from the list. Your goal amount won’t change.`,
    placeDeleted: 'Place deleted.',
  },
});

/** Lo que la hace tuya: foto, frase, en qué se irá el dinero y los lugares. */
@Component({
  selector: 'app-goal-profile',
  imports: [GoalPhoto, ProgressBar],
  template: `
    <section class="card" aria-labelledby="profile">
      <div class="head">
        <h3 id="profile">{{ t.profile }}</h3>
        @if (active.canEdit()) {
          <div class="buttons">
            <button type="button" class="btn" (click)="editProfile()">{{ t.editProfile }}</button>
            <button
              type="button"
              class="btn"
              [attr.aria-disabled]="uploading() || null"
              (click)="uploading() || !files.canUpload() || file.click()"
            >
              {{ uploading() ? t.uploading : goal().coverUrl ? t.changePhoto : t.addPhoto }}
            </button>
            @if (goal().coverUrl) {
              <button type="button" class="btn btn-danger" (click)="removePhoto()">
                {{ t.removePhoto }}
              </button>
            }
            <input
              type="file"
              accept="image/*"
              [attr.aria-label]="t.goalPhoto"
              hidden
              (change)="upload(file)"
              #file
            />
          </div>
        }
      </div>
      @if (goal().coverUrl) {
        <app-goal-photo [goal]="goal()" />
      }
      @if (goal().motivationQuote; as quote) {
        <blockquote>{{ quote }}</blockquote>
      }
      @if (facts().length > 0) {
        <dl>
          @for (fact of facts(); track fact.label) {
            <div>
              <dt class="hint">{{ fact.label }}</dt>
              <dd>{{ fact.value }}</dd>
            </div>
          }
        </dl>
      } @else if (!goal().coverUrl && !goal().motivationQuote) {
        <p class="hint">{{ t.giveItAPhotoA }}</p>
      }
    </section>

    <section class="card" aria-labelledby="items">
      <div class="head">
        <h3 id="items">{{ t.whatWillTheMoneyGo }}</h3>
        @if (active.canEdit()) {
          <button type="button" class="btn" (click)="openItem()">{{ t.addExpense }}</button>
        }
      </div>
      <p class="hint">{{ shared() }}</p>
      <ul class="rows" [attr.aria-label]="t.goalExpenses">
        @for (row of costs(); track row.item.id) {
          <li>
            <div>
              <p class="name">{{ row.item.name }}</p>
              <app-progress-bar [percent]="row.percent" />
              <p class="hint">{{ t.ofYourGoal(row.percent) }}</p>
            </div>
            <strong>{{ row.amount }}</strong>
            @if (active.canEdit()) {
              <div class="buttons">
                <button
                  type="button"
                  class="btn"
                  [attr.aria-label]="t.editExpense + row.item.name"
                  (click)="openItem(row.item)"
                >
                  {{ t.edit }}
                </button>
                <button
                  type="button"
                  class="btn btn-danger"
                  [attr.aria-label]="t.deleteExpense + row.item.name"
                  (click)="removeItem(row.item)"
                >
                  {{ t.deleteIt }}
                </button>
              </div>
            }
          </li>
        }
      </ul>
    </section>

    <section class="card" aria-labelledby="places">
      <div class="head">
        <h3 id="places">{{ t.placesToVisit }}</h3>
        @if (active.canEdit()) {
          <button type="button" class="btn" (click)="openPlace()">{{ t.addPlace }}</button>
        }
      </div>
      <p class="hint">{{ visited() }}</p>
      <ul class="rows" [attr.aria-label]="t.placesToVisit">
        @for (place of shown(); track place.id) {
          <li>
            <label class="check">
              <input
                type="checkbox"
                [checked]="place.visited"
                [disabled]="!active.canEdit()"
                (change)="visit(place, box.checked)"
                #box
              />
              <span>
                <span class="name" [class.gone]="place.visited">{{ place.name }}</span>
                @if (place.note) {
                  <span class="hint note">{{ place.note }}</span>
                }
              </span>
            </label>
            @if (place.estimatedCost) {
              <strong>{{ money(place.estimatedCost) }}</strong>
            }
            @if (active.canEdit()) {
              <div class="buttons">
                <button
                  type="button"
                  class="btn"
                  [attr.aria-label]="t.editPlace + place.name"
                  (click)="openPlace(place)"
                >
                  {{ t.edit }}
                </button>
                <button
                  type="button"
                  class="btn btn-danger"
                  [attr.aria-label]="t.deletePlace + place.name"
                  (click)="removePlace(place)"
                >
                  {{ t.deleteIt }}
                </button>
              </div>
            }
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    :host,
    section {
      display: grid;
      gap: var(--space-4);
      min-inline-size: 0;
    }
    section {
      gap: var(--space-3);
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
    }
    h3 {
      margin: 0;
      font-size: var(--text-h2);
    }
    blockquote {
      margin: 0;
      padding-inline-start: var(--space-3);
      border-inline-start: 4px solid var(--color-primary);
      font-size: var(--text-h2);
      font-style: italic;
      overflow-wrap: anywhere;
    }
    dl {
      display: grid;
      gap: var(--space-3);
      margin: 0;

      @media (width >= 768px) {
        grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
      }
    }
    dd {
      margin: 0;
      overflow-wrap: anywhere;
      white-space: pre-line;
    }
    .rows:empty,
    .rows:not(:has(li)) {
      display: none;
    }
    .name {
      font-weight: 600;
    }
    .gone {
      color: var(--color-text-muted);
      text-decoration: line-through;
    }
    .note {
      display: block;
    }
    strong {
      font-variant-numeric: tabular-nums;
    }
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .rows .btn {
      padding-inline: var(--space-3);
      font-size: var(--text-sm);
    }
  `,
})
export class GoalProfile {
  protected readonly t = TEXT;
  protected readonly files = inject(FileAccess);
  private readonly api = inject(Api);
  private readonly dialog = inject(Dialog);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  protected readonly active = inject(ActiveWorkspace);
  readonly goal = input.required<Goal>();
  readonly items = input.required<readonly GoalItem[]>();
  readonly places = input.required<readonly GoalPlace[]>();

  protected readonly uploading = signal(false);
  protected readonly facts = computed(() => {
    const { destination, durationLabel, notes } = this.goal();
    return [
      { label: TEXT.destination, value: destination },
      { label: TEXT.duration, value: durationLabel },
      { label: TEXT.notes, value: notes },
    ].filter(({ value }) => value);
  });

  /** Son partes de la meta. Si no tiene monto escrito, el monto es su suma. */
  protected readonly shared = computed(() => {
    const { targetAmount, targetFromItems } = this.goal();
    const sum = itemsTotal(this.items());
    if (sum === 0) {
      return TEXT.ticketsHotelFoodTheyreParts;
    }
    if (!targetAmount || targetFromItems) {
      return TEXT.theyAddUpToAnd(this.money(sum));
    }
    const left = targetAmount - sum;
    return left < 0
      ? TEXT.theyAddUpToMore(this.money(sum), this.money(-left), this.money(targetAmount))
      : TEXT.ofInExpensesAndUnassigned(this.money(targetAmount), this.money(sum), this.money(left));
  });
  protected readonly costs = computed(() => {
    const total = this.goal().targetAmount ?? itemsTotal(this.items());
    return this.items().map((item) => ({
      item,
      amount: this.money(item.amount),
      percent: Math.round((item.amount / total) * 1000) / 10,
    }));
  });

  /** Se marca al instante; lo que diga el servidor lo reemplaza. */
  protected readonly shown = linkedSignal(() => [...this.places()]);
  protected readonly visited = computed(() => {
    const all = this.shown();
    return all.length === 0
      ? TEXT.writeDownWhereYouWant
      : TEXT.youVisitedOf(all.filter(({ visited }) => visited).length, all.length);
  });

  protected money(amount: number): string {
    return formatMoney(amount, this.goal().currency);
  }

  protected editProfile(): void {
    openForm(this.dialog, ProfileDialog, this.goal());
  }

  protected async upload(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    // Para poder elegir la misma otra vez
    input.value = '';
    if (!file || this.uploading()) {
      return;
    }
    const goalId = this.goal().id;
    this.uploading.set(true);
    try {
      const photo = await shrinkPhoto(file);
      if (!photo) {
        this.toaster.show(TEXT.thatImageCouldntBeOpened);
        return;
      }
      await firstValueFrom(this.api.invoke(uploadGoalCover, { goalId, body: { file: photo } }));
      this.toaster.show(TEXT.photoSaved);
      this.transactions.notify();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.toaster.show(error.message);
    } finally {
      this.uploading.set(false);
    }
  }

  protected removePhoto(): void {
    const goalId = this.goal().id;
    askToConfirm(this.dialog, {
      heading: TEXT.removeThePhoto,
      message: TEXT.theGoalWillHaveNo,
      action: TEXT.removePhoto,
      run: () => this.done(this.api.invoke(deleteGoalCover, { goalId }), TEXT.photoRemoved),
    });
  }

  protected openItem(item?: GoalItem): void {
    const data: ItemDialogData = { goal: this.goal(), items: this.items(), item };
    openForm(this.dialog, ItemDialog, data);
  }

  protected removeItem({ id: itemId, name }: GoalItem): void {
    const { id: goalId, targetFromItems } = this.goal();
    askToConfirm(this.dialog, {
      heading: TEXT.deleteThisExpense,
      message: TEXT.isRemovedFromTheList(
        name,
        targetFromItems ? TEXT.yourGoalIsTheSum : TEXT.yourGoalAmountDoesntChange,
      ),
      action: TEXT.deleteIt,
      run: () =>
        this.done(this.api.invoke(deleteGoalItem, { goalId, itemId }), TEXT.expenseDeleted),
    });
  }

  protected openPlace(place?: GoalPlace): void {
    const data: PlaceDialogData = { goal: this.goal(), places: this.places(), place };
    openForm(this.dialog, PlaceDialog, data);
  }

  protected removePlace({ id: placeId, name }: GoalPlace): void {
    const goalId = this.goal().id;
    askToConfirm(this.dialog, {
      heading: TEXT.deleteThisPlace,
      message: TEXT.placeIsRemoved(name),
      action: TEXT.deleteIt,
      run: () => this.done(this.api.invoke(deletePlace, { goalId, placeId }), TEXT.placeDeleted),
    });
  }

  protected async visit(place: GoalPlace, visited: boolean): Promise<void> {
    const { id, name, estimatedCost, note, sortOrder } = place;
    const mark = (value: boolean) =>
      this.shown.update((all) =>
        all.map((one) => (one.id === id ? { ...one, visited: value } : one)),
      );
    mark(visited);
    const body = { name, estimatedCost, note, sortOrder, visited };
    try {
      await firstValueFrom(
        this.api.invoke(updatePlace, { goalId: this.goal().id, placeId: id, body }),
      );
      this.transactions.notify();
    } catch (error) {
      mark(!visited);
      if (!(error instanceof ApiError)) throw error;
      this.toaster.show(error.message);
    }
  }

  private async done(request: ReturnType<Api['invoke']>, says: string): Promise<void> {
    await firstValueFrom(request);
    this.toaster.show(says);
    this.transactions.notify();
  }
}
