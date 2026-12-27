import { Component, computed, inject, signal } from '@angular/core';
import { FormField, FormRoot, maxLength, validate } from '@angular/forms/signals';
import { apiForm } from '../forms/api-form';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Workspaces } from '../workspace/workspaces';
import { formatInstant } from '../../shared/format/dates';
import { DisplayableError, ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { BackupSummary, MAX_BYTES, freeName, readBackup, sameName } from './backup-file';

/** Lo elegido cuando no sustituye a ninguno. */
const NEW = 'NEW';

/** Elegir una copia, ver qué trae y cargarla. Si ya hay un espacio suyo con ese nombre, pregunta si lo reemplaza. */
@Component({
  selector: 'app-restore-card',
  imports: [Control, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <section class="card" aria-labelledby="restore">
      <h2 id="restore">Cargar una copia</h2>
      <p>Elige un archivo que hayas descargado aquí. Primero verás qué trae.</p>
      <input
        type="file"
        aria-label="Archivo de la copia"
        hidden
        (change)="choose(picker)"
        #picker
      />
      <div>
        <button
          type="button"
          class="btn"
          [class.btn-primary]="!copy()"
          [attr.aria-disabled]="form.busy() || null"
          (click)="form.busy() || picker.click()"
        >
          {{ copy() ? 'Elegir otro archivo' : 'Elegir archivo' }}
        </button>
      </div>
      <app-error-message [error]="fileError()" />
      @if (copy(); as found) {
        <form class="form" [formRoot]="form.fields">
          <p class="notice" role="status">
            <strong>Copia de «{{ found.name }}»</strong>, del {{ when(found.createdAt) }}. Trae
            {{ found.contents }}.
          </p>
          @if (rivals().length > 0) {
            <fieldset [disabled]="form.busy()">
              <legend>Ya tienes un espacio que se llama «{{ found.name }}». ¿Qué hacemos?</legend>
              @for (rival of rivals(); track rival.id) {
                <label class="choice">
                  <input
                    type="radio"
                    name="target"
                    [checked]="form.model().target === rival.id"
                    (change)="aim(rival.id)"
                  />
                  <span>
                    <strong>Reemplazar el que tengo</strong>
                    <span class="hint">
                      @if (rivals().length > 1 && rival.id === active.id()) {
                        Es el que tienes abierto.
                      }
                      El de ahora se borrará dentro de 14 días. Hasta entonces puedes recuperarlo.
                      Si lo compartes, tendrás que invitar a los demás al nuevo.
                    </span>
                  </span>
                </label>
              }
              <label class="choice">
                <input
                  type="radio"
                  name="target"
                  [checked]="form.model().target === brandNew"
                  (change)="aim(brandNew)"
                />
                <span>
                  <strong>Crear uno nuevo</strong>
                  <span class="hint">El que tienes no cambia.</span>
                </span>
              </label>
            </fieldset>
          }
          @if (form.model().target === brandNew) {
            <app-field label="Nombre del espacio">
              <input appControl autocomplete="off" [formField]="form.fields.name" />
            </app-field>
          } @else if (form.model().target) {
            <app-field label="Tu contraseña">
              <input
                appControl
                type="password"
                autocomplete="current-password"
                [formField]="form.fields.password"
              />
            </app-field>
          }
          <p class="problem" role="alert">{{ undecided() }}</p>
          <app-error-message [error]="form.error()" />
          <app-submit-button
            [label]="replacing() ? 'Reemplazar «' + found.name + '»' : 'Cargar la copia'"
            [danger]="replacing()"
            [busy]="form.busy()"
            [wait]="form.wait()"
          />
        </form>
      }
    </section>
  `,
  styles: `
    section {
      display: grid;
      gap: var(--space-3);
      overflow-wrap: anywhere;
    }
    app-error-message:empty,
    .problem:empty {
      display: none;
    }
    .notice {
      margin: 0;
    }
    fieldset {
      display: grid;
      gap: var(--space-2);
      min-inline-size: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      margin-block-end: var(--space-2);
      padding: 0;
      font-weight: 600;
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

      input {
        flex: none;
        inline-size: 1.25rem;
        block-size: 1.25rem;
        margin: 0;
        accent-color: var(--color-primary);
      }
    }
    .problem {
      color: var(--color-danger);
    }
  `,
})
export class RestoreCard {
  private readonly workspaces = inject(Workspaces);
  protected readonly active = inject(ActiveWorkspace);
  protected readonly brandNew = NEW;
  protected readonly when = formatInstant;
  private readonly file = signal<File | null>(null);
  protected readonly copy = signal<BackupSummary | null>(null);
  protected readonly fileError = signal<DisplayableError | null>(null);

  /** Los suyos que se llaman igual. Los que ya se van a borrar no estorban. */
  protected readonly rivals = computed(() => {
    const name = this.copy()?.name ?? '';
    return this.active
      .all()
      .filter((space) => space.role === 'OWNER' && !space.deletionAt && sameName(space.name, name));
  });
  protected readonly replacing = computed(
    () => !['', NEW].includes(this.form.model().target) && this.copy() !== null,
  );

  protected readonly form = apiForm({
    initial: { target: '', name: '', password: '' },
    rules: (path) => {
      validate(path.target, ({ value }) =>
        value()
          ? undefined
          : { kind: 'required', message: 'Falta elegir si lo reemplazas o creas uno nuevo.' },
      );
      validate(path.name, ({ value, valueOf }) =>
        valueOf(path.target) === NEW && !value().trim()
          ? { kind: 'required', message: 'Ponle un nombre al espacio.' }
          : undefined,
      );
      maxLength(path.name, 120, { message: 'Usa hasta 120 caracteres.' });
      validate(path.password, ({ value, valueOf }) =>
        ![NEW, ''].includes(valueOf(path.target)) && !value()
          ? { kind: 'required', message: 'Escribe tu contraseña.' }
          : undefined,
      );
    },
    fieldOfCode: { CURRENT_PASSWORD_INCORRECT: 'password' },
    send: async ({ target, name, password }) => {
      const file = this.file();
      if (file) {
        await this.workspaces.restore(
          target === NEW
            ? { file, name: name.trim() }
            : { file, replaceWorkspaceId: target, password },
        );
      }
    },
  });
  protected readonly undecided = computed(() => {
    const target = this.form.fields.target();
    return target.dirty() ? (target.errors().at(0)?.message ?? '') : '';
  });

  protected async choose(picker: HTMLInputElement): Promise<void> {
    const file = picker.files?.[0];
    // Para poder elegir el mismo otra vez
    picker.value = '';
    if (!file) {
      return;
    }
    const copy = file.size > MAX_BYTES ? null : await readBackup(file);
    this.file.set(copy && file);
    this.copy.set(copy);
    this.fileError.set(
      copy
        ? null
        : {
            message:
              file.size > MAX_BYTES
                ? 'El archivo pasa de 100 MB.'
                : 'Este archivo no es una copia de Finanzas. Elige uno que termine en «.finanzas».',
          },
    );
    this.form.fields().reset({
      target: this.rivals().length > 0 ? '' : NEW,
      name: copy ? freeName(copy.name, this.active.all()) : '',
      password: '',
    });
  }

  protected aim(target: string): void {
    // Si el servidor rechazó la contraseña, su error impediría enviar aunque ya no haga falta
    this.form.model.update((model) => ({ ...model, target, password: '' }));
  }
}
