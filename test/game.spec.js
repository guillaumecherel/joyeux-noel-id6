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
  await page.waitForFunction(() => gameScene.g.delivered > 0);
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
  await page.evaluate(() => { setScene(gameScene); for (const h of gameScene.g.town.houses) h.state = 2; gameScene.g.delivered = gameScene.g.town.houses.length; });
  await page.waitForFunction(() => scene === finaleScene);
  await page.evaluate(() => { finaleScene.t = ZOOM_T - 0.2; });
  await page.waitForFunction(() => finaleScene.finished && finaleScene.sparks.length > 50);
  const [inside, n] = await page.evaluate(() => { const c = finaleScene.camera(), hs = finaleScene.g.town.houses.filter((h) => h.msg); return [hs.filter((h) => sx(h.x, c) > 5 && sx(h.x, c) < W - 5 && sy(h.y, c) > 5 && sy(h.y, c) < H - 5).length, hs.length]; });
  expect(inside).toBe(n);
  await page.evaluate(() => { finaleScene.t = ZOOM_T + SYNC_T - 0.1; });
  await page.waitForFunction(() => finaleScene.t > ZOOM_T + SYNC_T + 1.1);
  await page.keyboard.press('Enter');
  await inGame(page);
});

test('hidden sliders tune the reach and the speed', async ({ page }) => {
  await expect(page.locator('#tuning')).toHaveCount(0);
  await page.evaluate(() => setScene(gameScene));
  await page.keyboard.press('r');
  const before = await page.evaluate(() => ({ ...RULES }));
  await page.locator('input[name=reach]').fill('200');
  await page.locator('input[name=speed]').fill('100');
  expect(await page.evaluate(() => [RULES.reach, RULES.speed])).toEqual([200, 100]);
  await expect(page.locator('#tuning')).toContainText('Vitesse : 100');
  await page.getByText('Par défaut').click();
  expect(await page.evaluate(() => ({ ...RULES }))).toEqual(before);
  await page.locator('input[name=speed]').click(); // the arrows still steer after using a slider
  await page.keyboard.down('ArrowLeft');
  expect(await page.evaluate(() => input.x)).toBe(-1);
  await page.keyboard.press('r');
  await expect(page.locator('#tuning')).toBeHidden();
});

test('the game draws the same way with the processor and the graphics chip, and remembers the faster one', async ({ page }) => {
  await page.evaluate(() => setScene(gameScene));
  await page.keyboard.press('r');
  expect(await page.evaluate(() => drawing.way)).toBe('cpu');
  await page.getByText('Dessin : processeur').click();
  await page.waitForFunction(() => drawing.way === 'gpu' && gameScene.t > 0.8);
  expect(await colors(page)).toBeGreaterThan(60);
  await expect(page.locator('canvas')).toHaveCount(1);
  await expect(page.locator('#tuning')).toContainText('images/s');
  const choose = (ms) => page.evaluate((v) => { drawing.forced = null; localStorage.setItem('drawing', JSON.stringify(v)); chooseDrawing(); return drawing.way; }, ms);
  expect([await choose({}), await choose({ cpu: 17 }), await choose({ cpu: 25 }), await choose({ cpu: 25, gpu: 30 }), await choose({ cpu: 25, gpu: 17 })]).toEqual(['cpu', 'cpu', 'gpu', 'cpu', 'gpu']);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });

  for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
    test(`eight arrows steer the sleigh, ${size.width}×${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.waitForFunction((w) => canvas.clientWidth === w && W > 0 && (W > H) === (canvas.clientWidth > canvas.clientHeight), size.width);
      await page.evaluate(() => setScene(gameScene));
      const send = (type, x, y) => page.evaluate(([t, a, b]) => canvas.dispatchEvent(new PointerEvent(t, { pointerId: 5, pointerType: 'touch', clientX: a, clientY: b, bubbles: true })), [type, x, y]);
      const held = () => page.evaluate(() => [input.x + 0, input.y + 0]); // + 0: no -0
      const buttons = await page.evaluate(() => { const p = pad(), k = canvas.clientWidth / W; return [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].map(([x, y]) => { const l = Math.hypot(x, y); return { x: (p.x + (x / l) * p.R) * k, y: (p.y + (y / l) * p.R) * k, r: (p.size / 2) * k, dir: [x, y] }; }); });
      for (const b of buttons) { // on the screen, big enough, and each one gives its direction
        expect(b.x - b.r > 0 && b.x + b.r < size.width && b.y + b.r < size.height && b.y - b.r > size.height * 0.4).toBe(true);
        expect(b.r * 2).toBeGreaterThan(44);
        await send('pointerdown', b.x, b.y);
        expect(await held()).toEqual(b.dir);
        await send('pointerup', b.x, b.y);
        expect(await held()).toEqual([0, 0]);
      }
      await send('pointerdown', buttons[0].x, buttons[0].y);
      await send('pointermove', buttons[1].x, buttons[1].y); // sliding to the next arrow
      expect(await held()).toEqual([1, 1]);
      await send('pointerup', 0, 0);
      await send('pointerdown', 100, 60); // elsewhere: nothing
      expect(await held()).toEqual([0, 0]);
    });
  }
});
