import { expect, test } from '@playwright/test';
import { PASSWORD, login, register } from './support';

test('el color elegido llega a los demás equipos; el tema, no', async ({ browser, page }) => {
  const email = await register(page);
  await page.goto('/settings');
  const card = page.getByRole('region', { name: 'Apariencia' });
  await expect(card.getByRole('radio', { name: 'Verde' })).toBeChecked();
  await card.getByRole('radio', { name: 'Oscuro' }).check();
  const saved = page.waitForResponse('**/me/appearance');
  await card.getByRole('radio', { name: 'Morado' }).check();
  expect((await saved).status()).toBe(200);
  await page.reload();
  await expect(card.getByRole('radio', { name: 'Morado' })).toBeChecked();

  const other = await (await browser.newContext()).newPage();
  await other.goto('/login');
  await login(other, email, PASSWORD);
  await expect(other).toHaveURL('/summary');
  await expect(other.locator('html')).toHaveAttribute('data-color', 'PURPLE');
  await expect(other.locator('html')).toHaveAttribute('data-theme', 'light');
});
