import { Component, ElementRef, computed, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map, skip } from 'rxjs';
import { Icon } from '../../shared/ui/icon';
import { LoadingTracker } from '../http/loading-tracker';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Navigation } from './navigation';

/** Marco de la app: barra lateral (≥ 1024 px), riel (768 a 1023) o barra inferior (< 768). */
@Component({
  selector: 'app-shell',
  imports: [Icon, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  private readonly router = inject(Router);
  protected readonly navigation = inject(Navigation);
  protected readonly workspace = inject(ActiveWorkspace);
  protected readonly loading = inject(LoadingTracker);
  private readonly content = viewChild.required<ElementRef<HTMLElement>>('content');

  private readonly path$ = this.router.events.pipe(
    filter((event) => event instanceof NavigationEnd),
    map((event) => event.urlAfterRedirects.split(/[?#]/, 1)[0]),
  );
  private readonly path = toSignal(this.path$, { initialValue: this.router.url });

  protected readonly bottomStart = computed(() => this.navigation.bottom().slice(0, 2));
  protected readonly bottomEnd = computed(() => this.navigation.bottom().slice(2));
  /** «Más» queda marcado también dentro de las secciones que contiene. */
  protected readonly moreActive = computed(() =>
    ['/more', ...this.navigation.more().map((item) => item.path)].some(
      (path) => this.path() === path || this.path().startsWith(`${path}/`),
    ),
  );

  constructor() {
    // Al cambiar de página el foco va al contenido: con teclado o lector de pantalla no se repite el menú
    this.path$
      .pipe(skip(this.router.navigated ? 0 : 1), takeUntilDestroyed())
      .subscribe(() => this.focusContent());
  }

  protected focusContent(): void {
    this.content().nativeElement.focus();
  }
}
