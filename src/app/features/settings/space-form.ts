import { Component, computed, inject } from '@angular/core';
import { FormField, FormRoot } from '@angular/forms/signals';
import { apiForm } from '../../core/forms/api-form';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { SpaceData, SpaceFields, spaceData, spaceRules } from '../../core/workspace/space-fields';
import { Workspaces } from '../../core/workspace/workspaces';
import { WeekStart, WorkspaceSettings } from '../../shared/api/models';
import { deviceTimezone, sameClock } from '../../shared/format/regional';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';

type Settings = SpaceData & { weekStartsOn: WeekStart };

/** Se crea con los datos del espacio abierto; al cambiar de espacio, la página entera se crea de nuevo. */
@Component({
  selector: 'app-space-form',
  imports: [Control, ErrorMessage, Field, FormField, FormRoot, SpaceFields, SubmitButton],
  template: `
    <form class="form" [formRoot]="form.fields">
      <app-space-fields [fields]="form.fields" [initial]="initial">
        @if (elsewhere()) {
          <p class="hint">Este dispositivo está en {{ device }}.</p>
        }
        <app-field label="La semana empieza">
          <select appControl [formField]="form.fields.weekStartsOn">
            <option value="MONDAY">Lunes</option>
            <option value="SUNDAY">Domingo</option>
          </select>
        </app-field>
      </app-space-fields>
      @if (changes().baseCurrency) {
        <p class="notice">
          Los montos ya registrados no se convierten: cambia la moneda en la que se muestran los
          totales.
        </p>
      }
      <app-error-message [error]="form.error()" />
      <app-submit-button label="Guardar cambios" [busy]="form.busy()" [wait]="form.wait()" />
    </form>
  `,
  styles: `
    .notice {
      margin: 0;
    }
  `,
})
export class SpaceForm {
  private readonly active = inject(ActiveWorkspace);
  private readonly workspaces = inject(Workspaces);
  private readonly toaster = inject(Toaster);
  private readonly opened = this.active.workspace();
  protected readonly device = deviceTimezone();

  protected readonly initial: Settings = {
    ...spaceData(this.opened ?? undefined),
    weekStartsOn: this.opened?.weekStartsOn ?? 'MONDAY',
  };
  protected readonly form = apiForm({
    initial: this.initial,
    rules: spaceRules,
    send: () => this.save(),
  });

  protected readonly elsewhere = computed(
    () => !sameClock(this.form.model().timezone, this.device),
  );

  /** Solo lo que cambió: no pisa lo que se haya guardado desde otro equipo. */
  protected readonly changes = computed<WorkspaceSettings>(() => {
    const wanted = { ...this.form.model(), name: this.form.model().name.trim() };
    const saved = this.active.workspace();
    return Object.fromEntries(
      Object.entries(wanted).filter(([key, value]) => saved?.[key as keyof Settings] !== value),
    );
  });

  private async save(): Promise<void> {
    if (this.opened && Object.keys(this.changes()).length > 0) {
      await this.workspaces.save(this.opened.id, this.changes());
    }
    this.toaster.show('Cambios guardados.');
  }
}
