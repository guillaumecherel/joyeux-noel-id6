import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// game.js is a classic script: run it in a context without a DOM, then read its top-level names from there.
const context = vm.createContext({});
vm.runInContext(readFileSync(new URL('../game.js', import.meta.url), 'utf8'), context, { filename: 'game.js' });
const get = (name) => vm.runInContext(name, context);
const [newGame, step, nextHouse, makeTown, RULES, TUNE] = ['newGame', 'step', 'nextHouse', 'makeTown', 'RULES', 'TUNE'].map(get);
const DT = 1 / 60;
const run = (g, x, y, seconds) => { for (let t = 0; t < seconds; t += DT) step(g, x, y, DT); };

test('game.js can be loaded without a browser', () => {
  assert.equal(get('TITLE'), 'Joyeux Noël');
});

test('the town gets denser: one house in sight, then three, then five, then more and more', () => {
  const { houses, start } = makeTown();
  assert.ok(houses.length > 700 && houses.length < 1200, `${houses.length} houses`);
  for (const a of houses) for (const b of houses) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 18);
  const seen = (x) => houses.filter((h) => Math.abs(h.x - x) < 320 && Math.abs(h.y - 40) < 180).length;
  assert.equal(seen(start.x + 60), 1);
  assert.equal(seen(start.x + 525), 3);
  assert.equal(seen(start.x + 945), 5);
  const way = [-900, -700, -500, -300, 0].map(seen);
  assert.deepEqual(way, [...way].sort((a, b) => a - b));
  assert.ok(way.at(-1) > 180);
  for (const kind of ['mairie', 'eglise', 'ecole', 'pompiers', 'police', 'magasin']) assert.ok(houses.some((h) => h.kind === kind), kind);
});

test('the houses are at random, and the lights of those near the message write it without holes', () => {
  const { houses } = makeTown(), points = get('messageCurves')().flat(), message = houses.filter((h) => h.msg);
  for (const [x, y] of points) assert.ok(message.some((h) => Math.hypot(h.mx - x, h.my - y) < 25), `hole at ${x | 0}, ${y | 0}`);
  const moves = message.map((h) => Math.hypot(h.x - h.mx, h.y - h.my));
  assert.ok(Math.max(...moves) < 60, `a light moves by ${Math.max(...moves).toFixed()} px`);
  // In play nothing gives the letters away: houses are not closer together there than just beside.
  const count = (dx, dy) => houses.filter((h) => points.some(([x, y]) => Math.hypot(h.x - x - dx, h.y - y - dy) < 10)).length;
  const beside = [[25, 0], [-25, 0], [0, 25], [0, -25]].map(([x, y]) => count(x, y)).reduce((a, b) => a + b) / 4;
  assert.ok(Math.abs(count(0, 0) / beside - 1) < 0.2, `${count(0, 0)} houses on the strokes, ${beside} beside`);
});

test('the sleigh accelerates to its target speed, and skids when it turns', () => {
  const g = newGame();
  g.x += 1000; g.y = -700; // away from the houses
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
    g.y = -700; // away from the houses
    run(g, 1, 0, 1.5);
    const from = g.x;
    let far = 0, t = 0;
    for (; g.vx * x + g.vy * y < RULES.speed * 0.9 && t < 3; t += DT) { step(g, x, y, DT); far = Math.max(far, g.x - from); }
    assert.ok(t < 0.45, `${t.toFixed(2)} s`);
    assert.ok(far > 5 && far < slide, `${far.toFixed()} px`);
  }
});

test('a house nearby gets a gift, then its heart joins the combo', () => {
  const g = newGame(), h = g.town.houses[0];
  g.x = h.x - 50; g.y = h.y;
  const seen = [];
  for (let t = 0; t < 2; t += DT) { step(g, 0, 0, DT); seen.push(...g.events.splice(0).map((e) => e.e)); if (seen.includes('heart')) break; }
  assert.deepEqual(['throw', 'land', 'heart'].map((e) => seen.includes(e)), [true, true, true]);
  assert.ok(g.combo > 0 && h.state === 2);
});

test('gifts leave in volleys on the beat of the music, and only if a house is within reach', () => {
  const g = newGame(), volleys = [];
  g.x = -300; g.y = 0;
  for (let i = 0; i < 180; i++) { step(g, 1, 0, DT, i / 20); for (const e of g.events.splice(0)) if (e.e === 'throw') volleys.push([i, e.n]); } // 3 beats a second
  assert.ok(volleys.length > 5 && volleys.every(([i]) => i % 20 === 0), 'on the beat');
  assert.ok(Math.max(...volleys.map(([, n]) => n)) > 5, 'many at once');
  const alone = newGame();
  alone.y = -600;
  for (let i = 0; i < 180; i++) step(alone, 0, 0, DT, i / 20);
  assert.equal(alone.gifts.length + alone.delivered + alone.events.length, 0);
});

test('the combo lasts while a direction is held, and half a second more', () => {
  const g = newGame();
  g.y = -700; g.combo = 7; // away from the houses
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
  const g = newGame(), n = g.town.houses.length, at = [];
  for (const h of g.town.houses) { h.state = 1; g.gifts = [{ h, x: g.x, y: g.y, t: 0.999 }]; step(g, 0, 0, DT); for (const e of g.events.splice(0)) if (e.e === 'tier') at.push([g.delivered, e.tier]); }
  assert.deepEqual(at, [1, 2, 3, 4].map((k) => [Math.ceil((n * k) / 5), k + 1]));
});

/** Plays by flying to the closest house; the direction changes every `react` seconds. */
function fly(react, steer) {
  const g = newGame();
  let t = 0;
  while (!g.done && t < 240) {
    const h = nextHouse(g), a = steer ? steer(t) : h ? Math.round(Math.atan2(h.y - g.y, h.x - g.x) / (Math.PI / 4)) * (Math.PI / 4) : g.a;
    for (let i = 0; i < react * 60; i++) { step(g, Math.round(Math.cos(a)), Math.round(Math.sin(a)), DT); t += DT; }
  }
  assert.ok(g.done && g.delivered === g.town.houses.length);
  return t;
}

test('a game lasts less than a minute, whatever the player does', () => {
  for (const react of [0.15, 0.25, 0.5]) { const t = fly(react); assert.ok(t > 30 && t < 50, `${t.toFixed()} s`); console.log(`reacting in ${react} s: flown in ${t.toFixed()} s`); }
  const lost = fly(0.5, (t) => Math.floor(t) * (Math.PI / 4)); // flying in circles, far from the town
  assert.ok(lost < 53, `${lost.toFixed()} s`);
});

test('Santa throws all the remaining gifts once most of them are delivered', () => {
  const g = newGame(), hs = g.town.houses, n = Math.ceil(hs.length * RULES.lastShare);
  for (const h of hs.slice(0, n)) h.state = 2;
  g.delivered = n;
  run(g, 0, 0, 0.4); // on the next beat
  assert.ok(g.last && !nextHouse(g));
  run(g, 0, 0, 6);
  assert.ok(g.done && g.delivered === hs.length);
});

test('the reach grows at each level, up to the full one', () => {
  const g = newGame(), n = g.town.houses.length, reachOf = get('reachOf');
  const levels = [0, 0.2, 0.4, 0.6, 0.8, 1].map((k) => { g.delivered = Math.ceil(n * k); return reachOf(g); });
  assert.deepEqual(levels, [80, 105, 130, 155, 180, 180]);
});

test('the blinking falls into step: the message, then the rest of the town', () => {
  const { houses } = makeTown(), [blink, SYNC_T, BLINK, MESSAGE] = ['blink', 'SYNC_T', 'BLINK', 'MESSAGE'].map(get);
  const share = (t, msg) => { const hs = houses.filter((h) => h.msg === msg); return hs.filter((h) => blink(h, t) > 0.5).length / hs.length; };
  assert.equal(share(0, true) + share(0, false), 2); // all lit at first
  for (const msg of [true, false]) assert.ok(share(1.2, msg) > 0.2 && share(1.2, msg) < 0.8, 'at random');
  for (const turn of [0, 1, 5]) {
    const t = SYNC_T + turn * BLINK;
    assert.deepEqual([share(t + BLINK * MESSAGE / 2, true), share(t + BLINK * MESSAGE / 2, false)], [1, 0]);
    assert.deepEqual([share(t + BLINK * (1 + MESSAGE) / 2, true), share(t + BLINK * (1 + MESSAGE) / 2, false)], [0, 1]);
  }
});

test('every bar of the tune is complete', () => {
  assert.equal(TUNE.lead.length, TUNE.chords.length * 8);
  assert.equal(TUNE.chords.length, 2 + 16 + 16);
  for (let bar = 0; bar < TUNE.chords.length; bar++) assert.ok(TUNE.lead[bar * 8], `bar ${bar} starts with a note`);
});
