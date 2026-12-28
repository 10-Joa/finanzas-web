import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    pageNotFound: 'Página no encontrada',
    thisAddressDoesntExist: 'Esta dirección no existe',
    goToSummary: 'Ir al Resumen',
    theLinkMayBeIncomplete:
      'Puede que el enlace esté incompleto o que la página haya cambiado de lugar.',
  },
  en: {
    pageNotFound: 'Page not found',
    thisAddressDoesntExist: 'This address doesn’t exist',
    goToSummary: 'Go to Summary',
    theLinkMayBeIncomplete: 'The link may be incomplete, or the page may have moved.',
  },
});

@Component({
  selector: 'app-not-found-page',
  imports: [EmptyState, PageHeader, RouterLink],
  template: `
    <app-page-header [heading]="t.pageNotFound" />
    <app-empty-state [heading]="t.thisAddressDoesntExist" [description]="t.theLinkMayBeIncomplete">
      <a class="btn" routerLink="/summary">{{ t.goToSummary }}</a>
    </app-empty-state>
  `,
})
export class NotFoundPage {
  protected readonly t = TEXT;
}
