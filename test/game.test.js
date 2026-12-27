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

test('the game starts close to a small village, in a network of places of all sizes', () => {
  const { houses, places, start } = makeTown();
  assert.ok(houses.length > 500 && houses.length < 900, `${houses.length} houses`);
  for (const a of houses) for (const b of houses) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 18);
  const from = houses.map((h) => Math.hypot(h.x - start.x, h.y - start.y)).sort((a, b) => a - b), village = houses.filter((h) => Math.hypot(h.x - places[1].x, h.y - places[1].y) < places[1].r + 5);
  assert.ok(from[0] > 60 && from[0] < 180, `first house at ${from[0].toFixed()} px`);
  assert.ok(village.length >= 5 && village.length <= 14, `${village.length} houses in the first village`);
  const sizes = places.map((p) => houses.filter((h) => Math.hypot(h.x - p.x, h.y - p.y) < p.r + 5).length).sort((a, b) => b - a);
  assert.ok(sizes[0] > 60 && sizes.some((n) => n > 20 && n < 50) && sizes.at(-1) > 0 && sizes.at(-1) < 9, `${sizes}`);
  for (const kind of ['mairie', 'eglise', 'ecole', 'pompiers', 'police', 'magasin']) assert.ok(houses.some((h) => h.kind === kind), kind);
});

test('roads link all the places, and no house stands on a road', () => {
  const { houses, places, roads } = makeTown(), ends = roads.map((r) => [r[0], r.at(-1)]);
  const reached = new Set([places[0]]);
  const at = (p, [x, y]) => Math.hypot(p.x - x, p.y - y) < 1;
  for (let more = true; more;) {
    more = false;
    for (const e of ends) { const [a, b] = e.map((q) => places.find((p) => at(p, q))); if (a && b && reached.has(a) !== reached.has(b)) { reached.add(a).add(b); more = true; } }
  }
  assert.equal(reached.size, places.length);
  for (const h of houses) assert.ok(roads.every((r) => r.every(([x, y]) => Math.hypot(h.x - x, h.y - y) > 7)), `house ${h.i}`);
});

test('houses that never move write the message: no large hole, nothing far from the strokes, nothing that shows in play', () => {
  const { houses } = makeTown(), curves = get('messageCurves')(), points = curves.flat(), message = houses.filter((h) => h.msg);
  const away = (h) => Math.min(...points.map(([x, y]) => Math.hypot(h.x - x, h.y - y)));
  for (const h of message) assert.ok(away(h) < 31, `house ${h.i} is ${away(h).toFixed()} px away`);
  const holes = points.filter(([x, y]) => !message.some((h) => Math.hypot(h.x - x, h.y - y) < 32));
  assert.ok(holes.length / points.length < 0.02, `${holes.length} of ${points.length} points in the dark`);
  assert.ok(houses.length - message.length > message.length, 'more houses outside the message than in it');
  const farms = houses.filter((h) => h.kind === 'ferme');
  assert.ok(farms.some((h) => h.msg) && farms.some((h) => !h.msg), 'farms do not give the message away');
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
  const g = newGame(), seen = [];

  for (let t = 0; t < 3 && !seen.includes('heart'); t += DT) { step(g, 0, 0, DT); seen.push(...g.events.splice(0).map((e) => e.e)); }
  assert.deepEqual(['throw', 'land', 'heart'].map((e) => seen.includes(e)), [true, true, true]);
  assert.ok(g.combo > 0 && g.love > 0 && g.town.houses.some((h) => h.state === 2));
});

test('gifts leave in volleys on the beat of the music, and only if a house is within reach', () => {
  const g = newGame(), volleys = [];
  g.x = -300; g.y = 0; g.love = 50;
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
  g.y = -900; g.combo = 7; // away from the houses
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
  for (const react of [0.15, 0.25, 0.5]) { const t = fly(react); assert.ok(t > 18 && t < 45, `${t.toFixed()} s`); console.log(`reacting in ${react} s: flown in ${t.toFixed()} s`); }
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

test('one gift at a time at first, then as many as hearts received, up to 100', () => {
  const g = newGame(), sent = () => { const out = []; for (let i = 0; i < 25; i++) { step(g, 0, 0, DT); out.push(...g.events.splice(0).filter((e) => e.e === 'throw').map((e) => e.n)); } return out[0]; };
  g.x = 0; g.y = 0; // over the city
  assert.equal(sent(), 1);
  g.love = 7;
  assert.equal(sent(), 7);
  g.love = 5000;
  assert.ok(sent() <= 100);
  assert.equal(get('volleyOf')(g), 100);
  run(g, 0, 0, 2);
  assert.ok(g.town.houses.every((h) => h.state || Math.hypot(h.x, h.y) >= RULES.reach), 'the full reach from the start');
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
