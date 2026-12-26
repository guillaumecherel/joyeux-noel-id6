import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TITLE } from '../game.js';

test('game.js can be imported without a browser', () => {
  assert.equal(TITLE, 'Joyeux Noël');
});
