import { Component, input, model, output } from '@angular/core';
import { Member, Workspace } from '../../shared/api/models';
import { ROLE_LABELS } from '../../shared/format/labels';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    enterTheEmailOfThe: 'Escribe el correo de la persona a la que quieres pasárselo.',
    thatsYourEmailEnterSomeone: 'Ese es tu correo. Escribe el de otra persona.',
    thatPersonIsAlreadyIn: 'Esa persona ya está en el espacio: elígela en la lista.',
    whatShouldWeDoWith: (name: Value) => `¿Qué hacemos con «${name}»?`,
    onlyYouUseIt: 'Solo lo usas tú.',
    oneOtherPersonUsesIt: 'También lo usa otra persona.',
    othersUseIt: (count: Value) => `También lo usan otras ${count} personas.`,
    handItOverTo: (name: Value) => `Pasarlo a ${name}`,
    theyCantTakeItTheyre: 'No puede recibirlo: también va a eliminar su cuenta.',
    handItOverToSomeone: 'Pasarlo a alguien de fuera',
    personsEmail: 'Correo de la persona',
    deleteIt: 'Borrarlo',
    withEverythingInIt: 'Con todo lo que contiene.',
    deleteItForEveryone: 'Borrarlo para todos',
    theOthersWillSeeA: 'Los demás verán un aviso con la fecha y también lo perderán.',
    emailExample: 'carla@correo.com',
  },
  en: {
    enterTheEmailOfThe: 'Enter the email of the person you want to hand it over to.',
    thatsYourEmailEnterSomeone: 'That’s your email. Enter someone else’s.',
    thatPersonIsAlreadyIn: 'That person is already in the space: choose them from the list.',
    whatShouldWeDoWith: (name: Value) => `What should we do with “${name}”?`,
    onlyYouUseIt: 'Only you use it.',
    oneOtherPersonUsesIt: 'One other person uses it too.',
    othersUseIt: (count: Value) => `${count} other people use it too.`,
    handItOverTo: (name: Value) => `Hand it over to ${name}`,
    theyCantTakeItTheyre: 'They can’t take it: they’re also deleting their account.',
    handItOverToSomeone: 'Hand it over to someone else',
    personsEmail: 'Person’s email',
    deleteIt: 'Delete it',
    withEverythingInIt: 'With everything in it.',
    deleteItForEveryone: 'Delete it for everyone',
    theOthersWillSeeA: 'The others will see a notice with the date and will lose it too.',
    emailExample: 'carla@example.com',
  },
});

/** Lo elegido cuando no se pasa a nadie. */
export const DELETE = 'DELETE';
/** Lo elegido cuando se invita a alguien que no es miembro. */
export const INVITE = 'INVITE';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Qué le falta al correo de esa persona, si le falta algo. */
export function guestProblem(address: string, others: readonly Member[], own = ''): string {
  const wanted = address.trim().toLowerCase();
  if (!EMAIL.test(wanted)) {
    return TEXT.enterTheEmailOfThe;
  }
  if (wanted === own.toLowerCase()) {
    return TEXT.thatsYourEmailEnterSomeone;
  }
  return others.some((other) => other.email === wanted) ? TEXT.thatPersonIsAlreadyIn : '';
}

/** La persona elegida ya no puede recibirlo: hay que volver a mirar quién queda. */
export const HEIR_GONE = ['MEMBER_NOT_FOUND', 'NEW_OWNER_LEAVING', 'ALREADY_MEMBER'];

/** Pasar un espacio a uno de sus miembros o a alguien de fuera, o borrarlo para todos. */
@Component({
  selector: 'app-space-choice-card',
  template: `
    <fieldset class="card" [disabled]="disabled()">
      <legend>
        <h2>{{ t.whatShouldWeDoWith(space().name) }}</h2>
      </legend>
      <p class="hint">
        {{
          others().length === 0
            ? t.onlyYouUseIt
            : others().length === 1
              ? t.oneOtherPersonUsesIt
              : t.othersUseIt(others().length)
        }}
      </p>
      @for (other of others(); track other.userId) {
        <label class="choice">
          <input
            type="radio"
            [name]="space().id"
            [checked]="selected() === other.userId"
            [disabled]="other.leaving"
            (change)="choose.emit(other.userId)"
          />
          <span>
            <strong>{{ t.handItOverTo(other.name) }}</strong>
            <span class="hint"
              >{{ roles[other.role] }} · {{ other.email }}.
              {{ other.leaving ? t.theyCantTakeItTheyre : transferHint() }}</span
            >
          </span>
        </label>
      }
      <div class="choice guest">
        <label>
          <input
            type="radio"
            [name]="space().id"
            [checked]="selected() === guest"
            (change)="choose.emit(guest)"
          />
          <span>
            <strong>{{ t.handItOverToSomeone }}</strong>
            <span class="hint">{{ guestHint() }}</span>
          </span>
        </label>
        @if (selected() === guest) {
          <label class="address">
            <span class="hint">{{ t.personsEmail }}</span>
            <input
              class="control"
              type="email"
              autocomplete="off"
              maxlength="254"
              [placeholder]="t.emailExample"
              [value]="address()"
              (input)="write($event)"
            />
          </label>
        }
      </div>
      <label class="choice">
        <input
          type="radio"
          [name]="space().id"
          [checked]="selected() === remove"
          (change)="choose.emit(remove)"
        />
        <span>
          @if (others().length === 0) {
            <strong>{{ t.deleteIt }}</strong>
            <span class="hint">{{ t.withEverythingInIt }}</span>
          } @else {
            <strong>{{ t.deleteItForEveryone }}</strong>
            <span class="hint">{{ t.theOthersWillSeeA }}</span>
          }
        </span>
      </label>
    </fieldset>
  `,
  styles: `
    fieldset {
      display: grid;
      gap: var(--space-2);
      min-inline-size: 0;
      margin: 0;
    }
    legend {
      float: inline-start;
      padding: 0;
    }
    .choice {
      display: flex;
      gap: var(--space-3);
      min-block-size: var(--touch);
      padding: var(--space-3);
      border: 1px solid var(--color-field-border);
      border-radius: var(--radius-control);
      cursor: pointer;

      &:has(:checked) {
        border-color: var(--color-primary);
        box-shadow: inset 0 0 0 1px var(--color-primary);
      }

      > span {
        display: grid;
      }

      &:has(:disabled) {
        cursor: default;
      }

      input[type='radio'] {
        flex: none;
        inline-size: 1.25rem;
        block-size: 1.25rem;
        margin: 0;
        accent-color: var(--color-primary);
      }
    }
    .guest {
      flex-direction: column;

      > label:first-child {
        display: flex;
        gap: var(--space-3);
        min-height: 44px;
        cursor: pointer;

        > span {
          display: grid;
        }
      }
    }
    .address {
      display: grid;
      gap: var(--space-1);
      // Alineado con el texto, no con el círculo
      margin-inline-start: 2rem;
    }
  `,
})
export class SpaceChoiceCard {
  protected readonly t = TEXT;
  readonly space = input.required<Workspace>();
  readonly others = input.required<readonly Member[]>();
  readonly selected = input<string>();
  readonly transferHint = input.required<string>();
  readonly guestHint = input.required<string>();
  /** El correo de la persona de fuera. */
  readonly address = model('');
  readonly disabled = input(false);
  readonly choose = output<string>();
  protected readonly remove = DELETE;
  protected readonly guest = INVITE;
  protected readonly roles = ROLE_LABELS;

  protected write(event: Event): void {
    this.address.set((event.target as HTMLInputElement).value);
  }
}
