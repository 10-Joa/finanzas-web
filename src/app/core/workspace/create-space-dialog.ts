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

@Component({
  selector: 'app-create-space-dialog',
  imports: [DialogFrame, ErrorMessage, FormRoot, ModuleChoice, SpaceFields, SubmitButton],
  template: `
    <app-dialog-frame heading="Crear nuevo espacio" [busy]="form.busy()">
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
            Cancelar
          </button>
          <app-submit-button label="Crear espacio" [busy]="form.busy()" [wait]="form.wait()" />
        </div>
      </form>
    </app-dialog-frame>
  `,
})
export class CreateSpaceDialog {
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
      this.toaster.show(`Ya estás en «${name}».`);
      this.dialog.close();
    },
  });

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
