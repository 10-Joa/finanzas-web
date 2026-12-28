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
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    inviteTo: 'Invitar a ',
    invitationLink: 'Enlace de la invitación',
    copyItNowForSecurity: 'Cópialo ahora: por seguridad no se vuelve a mostrar. Vence en 7 días.',
    done: 'Listo',
    openWhatsapp: 'Abrir WhatsApp',
    copyLink: 'Copiar enlace',
    personsEmail: 'Correo de la persona',
    role: 'Rol',
    viewer: 'Visualizador',
    chooseHowToSendIt:
      'Elige cómo enviarla: por correo, por WhatsApp (se abre con el mensaje listo) o copiando el enlace. Si aún no tiene cuenta, la crea y entra a este espacio. Solo verá este espacio, nunca tus otros espacios.',
    cancel: 'Cancelar',
    sendByWhatsapp: 'Enviar por WhatsApp',
    sendByEmail: 'Enviar por correo',
    enterThePersonsEmail: 'Escribe el correo de la persona.',
    thatEmailDoesntLookValid: 'Ese correo no parece válido.',
    linkCopied: 'Enlace copiado.',
    imInvitingYouToOn: (name: Value, url: Value) =>
      `Te invito a «${name}» en Finanzas. Entra con este enlace: ${url}`,
    invitationSentTo: (address: Value) => `Invitación enviada a ${address}.`,
    theInvitationForIsReady: (address: Value) =>
      `La invitación para ${address} está creada, pero no pudimos enviar el correo. Comparte el enlace.`,
    invitationIsReady: (address: Value) => `La invitación para ${address} está lista.`,
    emailExample: 'ana@correo.com',
  },
  en: {
    inviteTo: 'Invite to ',
    invitationLink: 'Invitation link',
    copyItNowForSecurity:
      'Copy it now: for security it won’t be shown again. It expires in 7 days.',
    done: 'Done',
    openWhatsapp: 'Open WhatsApp',
    copyLink: 'Copy link',
    personsEmail: 'Person’s email',
    role: 'Role',
    viewer: 'Viewer',
    chooseHowToSendIt:
      'Choose how to send it: by email, by WhatsApp (it opens with the message ready) or by copying the link. If they don’t have an account yet, they create one and enter this space. They’ll only see this space, never your other ones.',
    cancel: 'Cancel',
    sendByWhatsapp: 'Send by WhatsApp',
    sendByEmail: 'Send by email',
    enterThePersonsEmail: 'Enter the person’s email.',
    thatEmailDoesntLookValid: 'That email doesn’t look valid.',
    linkCopied: 'Link copied.',
    imInvitingYouToOn: (name: Value, url: Value) =>
      `I’m inviting you to “${name}” on Finanzas. Join with this link: ${url}`,
    invitationSentTo: (address: Value) => `Invitation sent to ${address}.`,
    theInvitationForIsReady: (address: Value) =>
      `The invitation for ${address} is ready, but we couldn’t send the email. Share the link.`,
    invitationIsReady: (address: Value) => `The invitation for ${address} is ready.`,
    emailExample: 'ana@example.com',
  },
});

type Channel = 'email' | 'whatsapp' | 'link';

/** El servidor da el enlace una sola vez, al crear la invitación: si no salió por correo, se queda a la vista. */
@Component({
  selector: 'app-invite-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="t.inviteTo + workspace.name" [busy]="form.busy()">
      @if (link(); as url) {
        <div class="form">
          <p role="status">{{ result() }}</p>
          <div>
            <label for="invitation-link">{{ t.invitationLink }}</label>
            <input
              class="control"
              id="invitation-link"
              readonly
              [value]="url"
              (focus)="selectAll($event)"
            />
          </div>
          <p class="hint">{{ t.copyItNowForSecurity }}</p>
          <div class="actions">
            <button type="button" class="btn" (click)="dialog.close()">{{ t.done }}</button>
            <a class="btn" target="_blank" rel="noopener noreferrer" [href]="whatsapp(url)">{{
              t.openWhatsapp
            }}</a>
            <button type="button" class="btn btn-primary" (click)="copy(url)">
              {{ t.copyLink }}
            </button>
          </div>
        </div>
      } @else {
        <form #sender class="form" [formRoot]="form.fields">
          <app-field [label]="t.personsEmail">
            <input
              appControl
              type="email"
              autocomplete="off"
              [placeholder]="t.emailExample"
              [formField]="form.fields.email"
            />
          </app-field>
          <app-field [label]="t.role">
            <select appControl [formField]="form.fields.role">
              <option value="EDITOR">Editor</option>
              <option value="VIEWER">{{ t.viewer }}</option>
            </select>
          </app-field>
          <p class="info">
            {{ t.chooseHowToSendIt }}
          </p>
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
            <button
              type="button"
              class="btn"
              [attr.aria-disabled]="form.busy() || null"
              (click)="send('link')"
            >
              {{ t.copyLink }}
            </button>
            <button
              type="button"
              class="btn"
              [attr.aria-disabled]="form.busy() || null"
              (click)="send('whatsapp')"
            >
              {{ t.sendByWhatsapp }}
            </button>
            <app-submit-button
              [label]="t.sendByEmail"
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
  protected readonly t = TEXT;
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
      required(path.email, { message: TEXT.enterThePersonsEmail });
      email(path.email, { message: TEXT.thatEmailDoesntLookValid });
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
      this.toaster.show(TEXT.linkCopied);
    } catch {
      // Algunos navegadores solo dejan copiar justo al tocar: el enlace sigue a la vista
    }
  }

  protected whatsapp(url: string): string {
    const message = TEXT.imInvitingYouToOn(this.workspace.name, url);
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
      this.toaster.show(TEXT.invitationSentTo(address));
      this.dialog.close();
      return;
    }
    const url = invitation.link ?? '';
    this.result.set(
      channel === 'email' ? TEXT.theInvitationForIsReady(address) : TEXT.invitationIsReady(address),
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
