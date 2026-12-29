import { Component, computed, inject, signal } from '@angular/core';
import { FormField, FormRoot, maxLength, validate } from '@angular/forms/signals';
import { FileAccess } from '../auth/file-access';
import { apiForm } from '../forms/api-form';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Workspaces } from '../workspace/workspaces';
import { formatInstant } from '../../shared/format/dates';
import { DisplayableError, ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { BackupSummary, MAX_BYTES, freeName, readBackup, sameName } from './backup-file';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    loadABackup: 'Cargar una copia',
    chooseAFileYouDownloaded: 'Elige un archivo que hayas descargado aquí. Primero verás qué trae.',
    backupFile: 'Archivo de la copia',
    chooseAnotherFile: 'Elegir otro archivo',
    chooseFile: 'Elegir archivo',
    backupOf: (name: Value) => `Copia de «${name}»`,
    fromItContains: (when: Value, contents: Value) => `, del ${when}. Trae ${contents}.`,
    youAlreadyHaveASpace: (name: Value) =>
      `Ya tienes un espacio que se llama «${name}». ¿Qué hacemos?`,
    replaceTheOneIHave: 'Reemplazar el que tengo',
    itsTheOneYouHave: 'Es el que tienes abierto.',
    theCurrentOneWillBe:
      'El de ahora se borrará dentro de 14 días. Hasta entonces puedes recuperarlo. Si lo compartes, tendrás que invitar a los demás al nuevo.',
    createANewOne: 'Crear uno nuevo',
    theOneYouHaveDoesnt: 'El que tienes no cambia.',
    spaceName: 'Nombre del espacio',
    yourPassword: 'Tu contraseña',
    replace: (name: Value) => `Reemplazar «${name}»`,
    loadTheBackup: 'Cargar la copia',
    chooseWhetherToReplaceIt: 'Falta elegir si lo reemplazas o creas uno nuevo.',
    giveTheSpaceAName: 'Ponle un nombre al espacio.',
    useUpTo120Characters: 'Usa hasta 120 caracteres.',
    enterYourPassword: 'Escribe tu contraseña.',
    theFileIsLargerThan: 'El archivo pasa de 100 MB.',
    thisFileIsntAFinanzas:
      'Este archivo no es una copia de Finanzas. Elige uno que termine en «.finanzas».',
  },
  en: {
    loadABackup: 'Restore a backup',
    chooseAFileYouDownloaded: 'Choose a file you downloaded here. You’ll see what’s in it first.',
    backupFile: 'Backup file',
    chooseAnotherFile: 'Choose another file',
    chooseFile: 'Choose file',
    backupOf: (name: Value) => `Backup of “${name}”`,
    fromItContains: (when: Value, contents: Value) => `, from ${when}. It contains ${contents}.`,
    youAlreadyHaveASpace: (name: Value) =>
      `You already have a space called “${name}”. What should we do?`,
    replaceTheOneIHave: 'Replace the one I have',
    itsTheOneYouHave: 'It’s the one you’re using now.',
    theCurrentOneWillBe:
      'The current one will be deleted in 14 days, and you can recover it until then. If you share it, you’ll need to invite everyone to the new one.',
    createANewOne: 'Create a new one',
    theOneYouHaveDoesnt: 'Your current one won’t change.',
    spaceName: 'Space name',
    yourPassword: 'Your password',
    replace: (name: Value) => `Replace “${name}”`,
    loadTheBackup: 'Restore backup',
    chooseWhetherToReplaceIt: 'Choose whether to replace it or create a new one.',
    giveTheSpaceAName: 'Enter a name for the space.',
    useUpTo120Characters: 'Use up to 120 characters.',
    enterYourPassword: 'Enter your password.',
    theFileIsLargerThan: 'The file is larger than 100 MB.',
    thisFileIsntAFinanzas:
      'This file isn’t a Finanzas backup. Choose one that ends in “.finanzas”.',
  },
});

/** Lo elegido cuando no sustituye a ninguno. */
const NEW = 'NEW';

/** Elegir una copia, ver qué trae y cargarla. Si ya hay un espacio suyo con ese nombre, pregunta si lo reemplaza. */
@Component({
  selector: 'app-restore-card',
  imports: [Control, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <section class="card" aria-labelledby="restore">
      <h2 id="restore">{{ t.loadABackup }}</h2>
      <p>{{ t.chooseAFileYouDownloaded }}</p>
      <input
        type="file"
        [attr.aria-label]="t.backupFile"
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
          (click)="form.busy() || !files.canUpload() || picker.click()"
        >
          {{ copy() ? t.chooseAnotherFile : t.chooseFile }}
        </button>
      </div>
      <app-error-message [error]="fileError()" />
      @if (copy(); as found) {
        <form class="form" [formRoot]="form.fields">
          <p class="notice" role="status">
            <strong>{{ t.backupOf(found.name) }}</strong>{{
              t.fromItContains(when(found.createdAt), found.contents)
            }}
          </p>
          @if (rivals().length > 0) {
            <fieldset [disabled]="form.busy()">
              <legend>{{ t.youAlreadyHaveASpace(found.name) }}</legend>
              @for (rival of rivals(); track rival.id) {
                <label class="choice">
                  <input
                    type="radio"
                    name="target"
                    [checked]="form.model().target === rival.id"
                    (change)="aim(rival.id)"
                  />
                  <span>
                    <strong>{{ t.replaceTheOneIHave }}</strong>
                    <span class="hint">
                      @if (rivals().length > 1 && rival.id === active.id()) {
                        {{ t.itsTheOneYouHave }}
                      }
                      {{ t.theCurrentOneWillBe }}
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
                  <strong>{{ t.createANewOne }}</strong>
                  <span class="hint">{{ t.theOneYouHaveDoesnt }}</span>
                </span>
              </label>
            </fieldset>
          }
          @if (form.model().target === brandNew) {
            <app-field [label]="t.spaceName">
              <input appControl autocomplete="off" [formField]="form.fields.name" />
            </app-field>
          } @else if (form.model().target) {
            <app-field [label]="t.yourPassword">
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
            [label]="replacing() ? t.replace(found.name) : t.loadTheBackup"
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
  protected readonly t = TEXT;
  private readonly workspaces = inject(Workspaces);
  protected readonly files = inject(FileAccess);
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
        value() ? undefined : { kind: 'required', message: TEXT.chooseWhetherToReplaceIt },
      );
      validate(path.name, ({ value, valueOf }) =>
        valueOf(path.target) === NEW && !value().trim()
          ? { kind: 'required', message: TEXT.giveTheSpaceAName }
          : undefined,
      );
      maxLength(path.name, 120, { message: TEXT.useUpTo120Characters });
      validate(path.password, ({ value, valueOf }) =>
        ![NEW, ''].includes(valueOf(path.target)) && !value()
          ? { kind: 'required', message: TEXT.enterYourPassword }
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
            message: file.size > MAX_BYTES ? TEXT.theFileIsLargerThan : TEXT.thisFileIsntAFinanzas,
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
