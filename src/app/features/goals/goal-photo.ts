import { HttpContext } from '@angular/common/http';
import { Component, DestroyRef, computed, effect, inject, input, resource } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SILENT } from '../../core/http/loading.interceptor';
import { Api } from '../../shared/api/api';
import { getGoalCover$Jpeg } from '../../shared/api/functions';
import { Goal } from '../../shared/api/models';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    photoOf: 'Foto de ',
    thePhotoCouldntBeLoaded: 'No se pudo cargar la foto.',
  },
  en: {
    photoOf: 'Photo of ',
    thePhotoCouldntBeLoaded: 'We couldn’t load the photo.',
  },
});

/** La foto de una meta. Exige sesión, así que no vale ponerla directamente en un `<img>`: se pide y se muestra. */
@Component({
  selector: 'app-goal-photo',
  template: `
    @if (url(); as src) {
      <img [src]="src" [alt]="t.photoOf + goal().name" />
    } @else if (photo.error()) {
      <p class="hint">{{ t.thePhotoCouldntBeLoaded }}</p>
    }
  `,
  styles: `
    :host {
      display: grid;
      place-items: center;
      overflow: hidden;
      min-block-size: 160px;
      inline-size: 100%;
      border-radius: var(--radius-card);
      background: var(--color-primary-soft);
    }
    img {
      /* Entera, sea vertical u horizontal: recortada no se veía lo de abajo */
      max-inline-size: 100%;
      max-block-size: min(480px, 70vh);
    }
  `,
})
export class GoalPhoto {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  readonly goal = input.required<Goal>();

  protected readonly photo = resource({
    // Cambia con cada foto: así se pide de nuevo solo si hay otra
    params: () => this.goal().coverUrl,
    loader: async ({ abortSignal }) => {
      const context = new HttpContext().set(SILENT, true);
      const goalId = this.goal().id;
      const file = await firstValueFrom(this.api.invoke(getGoalCover$Jpeg, { goalId }, context));
      // Ya nadie la va a mostrar, así que tampoco a soltar
      abortSignal.throwIfAborted();
      return URL.createObjectURL(file);
    },
  });
  protected readonly url = computed(() => (this.photo.hasValue() ? this.photo.value() : undefined));

  constructor() {
    // Sin soltarla, cada foto vista se queda en la memoria
    let last: string | undefined;
    const release = (next?: string) => {
      if (last && last !== next) URL.revokeObjectURL(last);
      last = next;
    };
    effect(() => release(this.url()));
    inject(DestroyRef).onDestroy(() => release());
  }
}
