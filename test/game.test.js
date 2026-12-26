import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// game.js is a classic script: run it in a context without a DOM, then read its top-level names from there.
const context = vm.createContext({});
vm.runInContext(readFileSync(new URL('../game.js', import.meta.url), 'utf8'), context, { filename: 'game.js' });
const get = (name) => vm.runInContext(name, context);

test('game.js can be loaded without a browser', () => {
  assert.equal(get('TITLE'), 'Joyeux Noël');
});
