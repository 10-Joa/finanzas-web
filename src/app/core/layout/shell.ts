import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { distinctUntilChanged, filter, map, skip } from 'rxjs';
import { Icon } from '../../shared/ui/icon';
import { Account } from '../auth/account';
import { loginUrl } from '../auth/guards';
import { Session } from '../auth/session';
import { News } from '../history/news';
import { NewsButton } from '../history/news-button';
import { readStored, writeStored } from '../storage/browser-storage';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { SpaceSwitcher } from '../workspace/space-switcher';
import { DeletionNotice } from './deletion-notice';
import { EmailNotice } from './email-notice';
import { Navigation } from './navigation';
import { UpdateNotice } from './update-notice';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    skipToContent: 'Saltar al contenido',
    showMenu: 'Mostrar menú',
    withNews: ', con novedades',
    sections: 'Secciones',
    hideMenu: 'Ocultar menú',
    signingOut: 'Cerrando…',
    signOut: 'Cerrar sesión',
    mainSections: 'Secciones principales',
    newTransaction: 'Nuevo movimiento',
    more: 'Más',
  },
  en: {
    skipToContent: 'Skip to content',
    showMenu: 'Show menu',
    withNews: ', with new activity',
    sections: 'Sections',
    hideMenu: 'Hide menu',
    signingOut: 'Signing out…',
    signOut: 'Sign out',
    mainSections: 'Main sections',
    newTransaction: 'New transaction',
    more: 'More',
  },
});

const MENU = 'finanzas.menu';

/** Marco de la app: barra lateral (≥ 1024 px), riel (768 a 1023) o barra inferior (< 768). */
@Component({
  selector: 'app-shell',
  imports: [
    DeletionNotice,
    EmailNotice,
    Icon,
    NewsButton,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    SpaceSwitcher,
    UpdateNotice,
  ],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
  host: { '[class.menu-hidden]': 'menuHidden()' },
})
export class Shell {
  protected readonly t = TEXT;
  private readonly router = inject(Router);
  protected readonly navigation = inject(Navigation);
  protected readonly account = inject(Account);
  protected readonly news = inject(News);
  protected readonly workspace = inject(ActiveWorkspace);
  private readonly session = inject(Session);
  private readonly injector = inject(Injector);
  private readonly toggles = viewChildren<ElementRef<HTMLElement>>('toggle');
  private readonly content = viewChild.required<ElementRef<HTMLElement>>('content');

  private readonly path$ = this.router.events.pipe(
    filter((event) => event instanceof NavigationEnd),
    map((event) => event.urlAfterRedirects.split(/[?#]/, 1)[0]),
  );
  private readonly path = toSignal(this.path$, { initialValue: this.router.url });

  /**
   * Al cambiar de espacio la página se crea de nuevo, así no queda en pantalla nada del anterior. Al cerrar la sesión no:
   * pediría datos sin permiso justo antes de ir a Entrar.
   */
  protected readonly pageKey = linkedSignal<string | null, string | null>({
    source: this.workspace.id,
    computation: (id, previous) => id ?? previous?.value ?? null,
  });

  /** Se recuerda en cada equipo. En el celular no hay menú lateral que ocultar. */
  protected readonly menuHidden = signal(readStored('local', MENU) === 'hidden');

  protected readonly bottomStart = computed(() => this.navigation.bottom().slice(0, 2));
  protected readonly bottomEnd = computed(() => this.navigation.bottom().slice(2));
  /** «Más» queda marcado también dentro de las secciones que contiene. */
  protected readonly moreActive = computed(() =>
    ['/more', ...this.navigation.more().map((item) => item.path)].some(
      (path) => this.path() === path || this.path().startsWith(`${path}/`),
    ),
  );

  constructor() {
    // La sesión terminó, aquí o en otra pestaña. Si la cerró la persona no se guarda dónde estaba
    effect(() => {
      if (!this.session.active()) {
        const from = this.session.closedBy() === 'server' ? this.router.url : null;
        void this.router.navigateByUrl(loginUrl(this.router, from));
      }
    });
    // Al cambiar de página el foco va al contenido: con teclado o lector de pantalla no se repite el menú. Pasar de una
    // semana a otra no es cambiar de página: el foco se queda en la flecha
    this.path$
      .pipe(distinctUntilChanged(), skip(this.router.navigated ? 0 : 1), takeUntilDestroyed())
      .subscribe(() => {
        this.focusContent();
        this.news.refresh();
      });
  }

  /** El botón que se pulsó desaparece: el foco pasa al que hace lo contrario. */
  protected showMenu(visible: boolean): void {
    this.menuHidden.set(!visible);
    writeStored('local', MENU, visible ? null : 'hidden');
    afterNextRender(() => this.toggles().at(0)?.nativeElement.focus(), { injector: this.injector });
  }

  protected focusContent(): void {
    this.content().nativeElement.focus();
  }
}
