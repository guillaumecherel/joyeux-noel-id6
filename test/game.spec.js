import { test, expect } from '@playwright/test';

const GAME = new URL('../index.html', import.meta.url).href;

let errors, requests;
test.beforeEach(async ({ page }) => {
  errors = [];
  requests = [];
  page.on('request', (r) => !r.url().startsWith('data:') && requests.push(r.url().split('/').pop()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(GAME);
});
test.afterEach(() => expect(errors).toEqual([]));

// game.js is a classic script: its top-level names can be read from the page.
const inGame = (page) => page.waitForFunction(() => scene === gameScene);
const colors = (page) => page.evaluate(() => new Set(new Uint32Array(ctx.getImageData(0, 0, W, H).data.buffer)).size);

test('the title is drawn and nothing else is downloaded', async ({ page }) => {
  await expect(page).toHaveTitle('Joyeux Noël');
  await page.waitForFunction(() => titleScene.t > 0.5);
  expect(await colors(page)).toBeGreaterThan(60);
  expect(requests).toEqual(['index.html', 'game.js']);
});

test('arrow keys fly the sleigh, with music, and it delivers', async ({ page }) => {
  await page.keyboard.press('Enter');
  await inGame(page);
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => gameScene.g.boost > 0);
  expect(await page.evaluate(() => [input.x, input.y, snd.playing, gameScene.g.delivered > 0])).toEqual([1, 0, true, true]);
  await page.keyboard.down('ArrowUp');
  expect(await page.evaluate(() => [input.x, input.y])).toEqual([1, -1]);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('ArrowUp');
  expect(await page.evaluate(() => [input.x, input.y])).toEqual([0, 0]);
  await page.keyboard.press('m');
  expect(await page.evaluate(() => snd.muted)).toBe(true);
});

test('the last house leads to the message and the fireworks, then to a new game', async ({ page }) => {
  await page.evaluate(() => { setScene(gameScene); for (const h of gameScene.g.course.houses) h.state = 2; gameScene.g.delivered = gameScene.g.course.houses.length; });
  await page.waitForFunction(() => scene === finaleScene);
  await page.evaluate(() => { finaleScene.t = ZOOM_T + TRACE_T - 0.2; });
  await page.waitForFunction(() => finaleScene.finished && finaleScene.sparks.length > 50);
  const [inside, n] = await page.evaluate(() => { const c = finaleScene.camera(), hs = finaleScene.g.course.houses; return [hs.filter((h) => sx(h.x, c) > 5 && sx(h.x, c) < W - 5 && sy(h.y, c) > 5 && sy(h.y, c) < H - 5).length, hs.length]; });
  expect(inside).toBe(n);
  await page.waitForFunction(() => finaleScene.t > ZOOM_T + TRACE_T + 1.6);
  await page.keyboard.press('Enter');
  await inGame(page);
});

test('on a phone, the finger is an 8-way stick', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => setScene(gameScene));
  const send = (type, x, y) => page.evaluate(([t, a, b]) => canvas.dispatchEvent(new PointerEvent(t, { pointerId: 5, pointerType: 'touch', clientX: a, clientY: b, bubbles: true })), [type, x, y]);
  await send('pointerdown', 200, 600);
  await send('pointermove', 250, 645);
  expect(await page.evaluate(() => [input.x, input.y])).toEqual([1, 1]);
  await send('pointerup', 250, 645);
  expect(await page.evaluate(() => [input.x, input.y])).toEqual([0, 0]);
});
