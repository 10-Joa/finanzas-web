import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import { updateLanguage } from '../../shared/api/functions';
import { LANGUAGE, LANGUAGE_KEY, Language } from '../../shared/i18n/language';
import { readStored, writeStored } from '../storage/browser-storage';
import { RESTART_APP, Session } from './session';

/** El idioma es de la cuenta. En el navegador se guarda para abrir la app ya en él. */
@Injectable({ providedIn: 'root' })
export class AppLanguage {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly restart = inject(RESTART_APP);

  /**
   * Al entrar o al abrir la app: si la cuenta usa otro idioma, vuelve a cargar. Entonces **no termina**, para que nada más
   * empiece (aceptar una invitación, por ejemplo) y quede a medias. Con la app ya en uso no se llama: se perdería lo escrito.
   */
  async follow(): Promise<void> {
    const locale = this.session.user()?.locale;
    if (locale && this.use(locale.startsWith('en') ? 'en' : 'es')) {
      await new Promise<never>(() => undefined);
    }
  }

  /** En la cuenta: vale para los demás equipos y para los correos. */
  async save(language: Language): Promise<void> {
    const user = await firstValueFrom(this.api.invoke(updateLanguage, { body: { language } }));
    this.session.speak(user.locale);
  }

  /** Lo recuerda y, si no es el que se ve, vuelve a cargar. Si el navegador no deja guardarlo, recargar sería un bucle. */
  use(language: Language): boolean {
    writeStored('local', LANGUAGE_KEY, language);
    if (language === LANGUAGE || readStored('local', LANGUAGE_KEY) !== language) {
      return false;
    }
    this.restart();
    return true;
  }
}
