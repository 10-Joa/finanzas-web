import { DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { FormRoot } from '@angular/forms/signals';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { apiForm } from '../forms/api-form';
import { MODULES, ModuleChoice } from './module-choice';
import { SpaceFields, spaceData, spaceRules } from './space-fields';
import { Workspaces } from './workspaces';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    createANewSpace: 'Crear nuevo espacio',
    cancel: 'Cancelar',
    createSpace: 'Crear espacio',
    youreNowIn: (name: Value) => `Ya estás en «${name}».`,
  },
  en: {
    createANewSpace: 'Create a new space',
    cancel: 'Cancel',
    createSpace: 'Create space',
    youreNowIn: (name: Value) => `You’re now in “${name}”.`,
  },
});

@Component({
  selector: 'app-create-space-dialog',
  imports: [DialogFrame, ErrorMessage, FormRoot, ModuleChoice, SpaceFields, SubmitButton],
  template: `
    <app-dialog-frame [heading]="t.createANewSpace" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <app-space-fields [fields]="form.fields" [initial]="initial" [brandNew]="true" />
        <app-module-choice [(selected)]="modules" [disabled]="form.busy()" />
        <app-error-message [error]="form.error()" />
        <div class="actions">
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="form.busy() || null"
            (click)="cancel()"
          >
            {{ t.cancel }}
          </button>
          <app-submit-button [label]="t.createSpace" [busy]="form.busy()" [wait]="form.wait()" />
        </div>
      </form>
    </app-dialog-frame>
  `,
})
export class CreateSpaceDialog {
  protected readonly t = TEXT;
  private readonly workspaces = inject(Workspaces);
  private readonly dialog = inject<DialogRef>(DialogRef);
  private readonly toaster = inject(Toaster);
  protected readonly modules = signal(MODULES);
  protected readonly initial = spaceData();
  protected readonly form = apiForm({
    initial: this.initial,
    rules: spaceRules,
    send: async (space) => {
      const name = space.name.trim();
      await this.workspaces.create({ ...space, name, enabledModules: [...this.modules()] });
      this.toaster.show(TEXT.youreNowIn(name));
      this.dialog.close();
    },
  });

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
