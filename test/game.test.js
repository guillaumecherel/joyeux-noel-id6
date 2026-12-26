import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// game.js is a classic script: run it in a context without a DOM, then read its top-level names from there.
const context = vm.createContext({});
vm.runInContext(readFileSync(new URL('../game.js', import.meta.url), 'utf8'), context, { filename: 'game.js' });
const get = (name) => vm.runInContext(name, context);
const [newGame, step, nextHouse, makeCourse, RULES, TUNE] = ['newGame', 'step', 'nextHouse', 'makeCourse', 'RULES', 'TUNE'].map(get);
const DT = 1 / 60;
const run = (g, x, y, seconds) => { for (let t = 0; t < seconds; t += DT) step(g, x, y, DT); };

test('game.js can be loaded without a browser', () => {
  assert.equal(get('TITLE'), 'Joyeux Noël');
});

test('houses are apart from each other and the next one is always near, or lamps lead to it', () => {
  const { houses, lamps } = makeCourse();
  assert.ok(houses.length > 700 && houses.length < 1400);
  for (const a of houses) for (const b of houses) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 15);
  for (let i = 1; i < houses.length; i++) {
    const a = houses[i - 1], b = houses[i];
    // Where a stroke goes back over itself, the houses already visited lead the way. 150 px: well inside the screen.
    if (Math.hypot(a.x - b.x, a.y - b.y) > 150) assert.ok([...lamps, ...houses.slice(0, i)].some((l) => Math.hypot(b.x - l.x, b.y - l.y) < 150), `before house ${i}`);
  }
});

test('the sleigh accelerates to its target speed, and skids when it turns', () => {
  const g = newGame();
  g.x += 1000; g.y = -850; // away from the houses
  step(g, -1, 0, DT);
  assert.ok(Math.hypot(g.vx, g.vy) < RULES.speed / 4);
  run(g, -1, 0, 2);
  assert.ok(Math.abs(g.vx + RULES.speed) < 5);
  run(g, 0, 1, 0.1);
  assert.ok(g.vx < -40, 'still slides sideways');
  assert.ok(Math.abs(g.drift) > 0.2);
  run(g, 0, 1, 2);
  assert.ok(Math.abs(g.vx) < 5 && g.vy > RULES.speed - 5);
});

test('turning is quick: a missed house can be fetched', () => {
  for (const [x, y, slide] of [[-1, 0, 25], [0, 1, 55]]) { // half-turn, then right angle
    const g = newGame();
    g.x += 600; g.y = -850; // away from the houses
    run(g, 1, 0, 1.5);
    const from = g.x;
    let far = 0, t = 0;
    for (; g.vx * x + g.vy * y < RULES.speed * 0.9 && t < 3; t += DT) { step(g, x, y, DT); far = Math.max(far, g.x - from); }
    assert.ok(t < 0.45, `${t.toFixed(2)} s`);
    assert.ok(far > 5 && far < slide, `${far.toFixed()} px`);
  }
});

test('a house nearby gets a gift, then its heart joins the combo', () => {
  const g = newGame(), h = g.course.houses[0];
  g.x = h.x - 60; g.y = h.y;
  const seen = [];
  for (let t = 0; t < 2; t += DT) { step(g, 0, 0, DT); seen.push(...g.events.splice(0).map((e) => e.e)); if (seen.includes('heart')) break; }
  assert.deepEqual(['throw', 'land', 'heart'].map((e) => seen.includes(e)), [true, true, true]);
  assert.ok(g.combo > 0 && h.state === 2);
});

test('the combo lasts while a direction is held, and half a second more', () => {
  const g = newGame();
  g.y = -850; g.combo = 7; // away from the houses
  run(g, -1, 0, 1);
  run(g, 0, 0, 0.45);
  assert.equal(g.combo, 7);
  run(g, 0, -1, 0.1);
  run(g, 0, 0, 0.45);
  assert.equal(g.combo, 7);
  run(g, 0, 0, 0.1);
  assert.equal(g.combo, 0);
});

test('a message comes at each fifth of the gifts, and the finale at the last', () => {
  const g = newGame(), n = g.course.houses.length, at = [];
  for (const h of g.course.houses) { h.state = 1; g.gifts = [{ h, x: g.x, y: g.y, t: 0.999 }]; step(g, 0, 0, DT); for (const e of g.events.splice(0)) if (e.e === 'tier') at.push([g.delivered, e.tier]); }
  assert.deepEqual(at, [1, 2, 3, 4].map((k) => [Math.ceil((n * k) / 5), k + 1]));
});

test('the whole course can be flown with 8 directions, in a reasonable time', () => {
  const g = newGame();
  let t = 0;
  while (!g.done && t < 180) {
    const h = nextHouse(g), a = h ? Math.round(Math.atan2(h.y - g.y, h.x - g.x) / (Math.PI / 4)) * (Math.PI / 4) : g.a;
    // A human reacts about 7 times a second.
    for (let i = 0; i < 9; i++) { step(g, Math.round(Math.cos(a)), Math.round(Math.sin(a)), DT); t += DT; }
  }
  assert.ok(g.done, `${g.delivered}/${g.course.houses.length} after ${t.toFixed()} s`);
  assert.ok(t > 30 && t < 120, `${t.toFixed()} s`);
  console.log(`flown in ${t.toFixed()} s, best combo ${g.best}`);
});

test('flying about 130 px beside the streets is enough to deliver to every house of a letter', () => {
  const g = newGame(), I = g.course.strokes[10]; // the I: a straight line
  const near = g.course.houses.filter((h) => I.some(([x, y]) => Math.hypot(h.x - x, h.y - y) < 20));
  g.x = I[0][0] - 130; g.y = I[0][1] + 60;
  run(g, 0, -1, 4);
  assert.ok(near.length > 30 && near.every((h) => h.state === 2));
});

test('every bar of the tune is complete', () => {
  assert.equal(TUNE.lead.length, TUNE.chords.length * 8);
  assert.equal(TUNE.chords.length, 2 + 16 + 16);
  for (let bar = 0; bar < TUNE.chords.length; bar++) assert.ok(TUNE.lead[bar * 8], `bar ${bar} starts with a note`);
});
