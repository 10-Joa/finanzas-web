import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormField, FormRoot, email, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { apiForm } from '../../core/forms/api-form';
import { Api } from '../../shared/api/api';
import { createInvitation } from '../../shared/api/functions';
import { InviteRole, Workspace } from '../../shared/api/models';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';

type Channel = 'email' | 'whatsapp' | 'link';

/** El servidor da el enlace una sola vez, al crear la invitación: si no salió por correo, se queda a la vista. */
@Component({
  selector: 'app-invite-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="'Invitar a ' + workspace.name" [busy]="form.busy()">
      @if (link(); as url) {
        <div class="form">
          <p role="status">{{ result() }}</p>
          <div>
            <label for="invitation-link">Enlace de la invitación</label>
            <input
              class="control"
              id="invitation-link"
              readonly
              [value]="url"
              (focus)="selectAll($event)"
            />
          </div>
          <p class="hint">Cópialo ahora: por seguridad no se vuelve a mostrar. Vence en 7 días.</p>
          <div class="actions">
            <button type="button" class="btn" (click)="dialog.close()">Listo</button>
            <a class="btn" target="_blank" rel="noopener noreferrer" [href]="whatsapp(url)"
              >Abrir WhatsApp</a
            >
            <button type="button" class="btn btn-primary" (click)="copy(url)">Copiar enlace</button>
          </div>
        </div>
      } @else {
        <form #sender class="form" [formRoot]="form.fields">
          <app-field label="Correo de la persona">
            <input
              appControl
              type="email"
              autocomplete="off"
              placeholder="ana@correo.com"
              [formField]="form.fields.email"
            />
          </app-field>
          <app-field label="Rol">
            <select appControl [formField]="form.fields.role">
              <option value="EDITOR">Editor</option>
              <option value="VIEWER">Visualizador</option>
            </select>
          </app-field>
          <p class="info">
            Elige cómo enviarla: por correo, por WhatsApp (se abre con el mensaje listo) o copiando
            el enlace. Si aún no tiene cuenta, la crea y entra a este espacio. Solo verá este
            espacio, nunca tus otros espacios.
          </p>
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
            <button
              type="button"
              class="btn"
              [attr.aria-disabled]="form.busy() || null"
              (click)="send('link')"
            >
              Copiar enlace
            </button>
            <button
              type="button"
              class="btn"
              [attr.aria-disabled]="form.busy() || null"
              (click)="send('whatsapp')"
            >
              Enviar por WhatsApp
            </button>
            <app-submit-button
              label="Enviar por correo"
              [busy]="form.busy()"
              [wait]="form.wait()"
              (click)="channel = 'email'"
            />
          </div>
        </form>
      }
    </app-dialog-frame>
  `,
  styles: `
    label {
      display: block;
      margin-block-end: var(--space-1);
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    .info {
      padding: var(--space-3);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-control);
      background: var(--color-page);
    }
  `,
})
export class InviteDialog {
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  protected readonly dialog = inject<DialogRef>(DialogRef);
  protected readonly workspace = inject<Workspace>(DIALOG_DATA);
  private readonly sender = viewChild<ElementRef<HTMLFormElement>>('sender');
  protected readonly link = signal<string | null>(null);
  protected readonly result = signal('');
  protected channel: Channel = 'email';

  protected readonly form = apiForm<{ email: string; role: InviteRole }>({
    initial: { email: '', role: 'EDITOR' },
    rules: (path) => {
      required(path.email, { message: 'Escribe el correo de la persona.' });
      email(path.email, { message: 'Ese correo no parece válido.' });
    },
    fieldOfCode: { ALREADY_MEMBER: 'email', INVITATION_PENDING: 'email' },
    send: ({ email: address, role }) => this.create(address.trim(), role),
  });

  /** Enter equivale a pulsar «Enviar por correo», que es el botón del formulario. */
  protected send(channel: Channel): void {
    if (this.form.busy()) {
      return;
    }
    this.channel = channel;
    this.sender()?.nativeElement.requestSubmit();
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }

  protected selectAll(event: Event): void {
    (event.target as HTMLInputElement).select();
  }

  protected async copy(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      this.toaster.show('Enlace copiado.');
    } catch {
      // Algunos navegadores solo dejan copiar justo al tocar: el enlace sigue a la vista
    }
  }

  protected whatsapp(url: string): string {
    const message = `Te invito a «${this.workspace.name}» en Finanzas. Entra con este enlace: ${url}`;
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  }

  private async create(address: string, role: InviteRole): Promise<void> {
    const channel = this.channel;
    const invitation = await firstValueFrom(
      this.api.invoke(createInvitation, {
        workspaceId: this.workspace.id,
        body: { email: address, role, sendEmail: channel === 'email' },
      }),
    );
    if (channel === 'email' && invitation.emailSent) {
      this.toaster.show(`Invitación enviada a ${address}.`);
      this.dialog.close();
      return;
    }
    const url = invitation.link ?? '';
    this.result.set(
      channel === 'email'
        ? `La invitación para ${address} está creada, pero no pudimos enviar el correo. Comparte el enlace.`
        : `La invitación para ${address} está lista.`,
    );
    this.link.set(url);
    if (channel === 'link') {
      await this.copy(url);
    } else if (channel === 'whatsapp') {
      // Si el navegador lo impide, queda el botón «Abrir WhatsApp»
      window.open(this.whatsapp(url), '_blank', 'noopener');
    }
  }
}
