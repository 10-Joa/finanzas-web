import { Page, expect } from '@playwright/test';
import { Answer, PERSON, TOKENS, expectSound, ok } from './support';

/** La cuenta usa el inglés. */
export const IN_ENGLISH: Record<string, Answer> = {
  'POST /auth/refresh': ok({ ...TOKENS, user: { ...PERSON, locale: 'en-US' } }),
};

/** Como quien ya la usó en inglés en este navegador. La cuenta simulada también tiene que decirlo: `IN_ENGLISH`. */
export const inEnglish = (page: Page) =>
  page.addInitScript(() => {
    localStorage.setItem('finanzas.language', 'en');
  });

/**
 * Lo que se ve y lo que lee un lector de pantalla, si aún tiene palabras o signos del español. Las opciones de moneda y
 * zona no cuentan: hay nombres propios como «Costa Rican Colón» o «La Paz».
 */
async function spanishIn(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [document.title];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const parent = walker.currentNode.parentElement;
      if (!parent?.closest('script, style, noscript, option, [lang="es"]'))
        found.push(walker.currentNode.textContent ?? '');
    }
    for (const element of document.querySelectorAll(
      '[aria-label], [placeholder], [title], [alt]',
    )) {
      for (const name of ['aria-label', 'placeholder', 'title', 'alt']) {
        found.push(element.getAttribute(name) ?? '');
      }
    }
    const spanish =
      /[áéíóúñ¿¡«»]|\b(el|la|los|las|un|una|de|del|en|con|sin|para|por|que|tu|tus|su|y|se|es|al|no hay|mes|meses|semanas?|día|hoy|ayer|falta|espacio|cuentas?|correo|cerrar|guardar|volver|crear|entrar|ajustes|pag[oa]|pagad[oa]|recibid[oa]|gastos?|ingresos?|cuotas?|metas?|movimientos?|aportes?|retiros?|trabajos?|fijos?|undefined|null|NaN)\b/i;
    return [...new Set(found.map((text) => text.trim()).filter((text) => spanish.test(text)))];
  });
}

export async function expectEnglish(page: Page): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading').first()).toBeVisible();
  await expect(page.getByText('Loading…')).toHaveCount(0);
  expect(await spanishIn(page)).toEqual([]);
  await expectSound(page);
}
