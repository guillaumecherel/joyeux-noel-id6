import { test, expect } from '@playwright/test';

test('the game loads without errors and draws', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/');
  await expect(page).toHaveTitle('Joyeux Noël');
  const pixel = await page.locator('#game').evaluate((c) => [...c.getContext('2d').getImageData(0, 0, 1, 1).data]);
  expect(pixel).toEqual([11, 29, 58, 255]);
  expect(errors).toEqual([]);
});
