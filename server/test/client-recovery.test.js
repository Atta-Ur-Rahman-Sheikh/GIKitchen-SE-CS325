import test from 'node:test';
import assert from 'node:assert/strict';
import { api, ApiError } from '../../client/src/lib/api.js';
import { getSprite, PALETTE } from '../../client/src/pixel/sprites.js';
import { UI_ICONS } from '../../client/src/pixel/interface.js';
import { SPRITES } from '../src/shared.js';

test('interface icons render on the pixel grid and stay out of food pickers', () => {
  for (const [name, grid] of Object.entries(UI_ICONS)) {
    assert.equal(SPRITES.has(name), false, name);
    assert.equal(getSprite(name).grid, grid, name);
    assert.equal(grid.length, 16, name);
    for (const row of grid) {
      assert.equal(row.length, 16, name);
      for (const ch of row) assert.ok(ch === '.' || PALETTE[ch], name);
    }
  }
});

test('older recipes keep food icons and can pass icon validation on edit', () => {
  for (const name of ['toastie', 'eggBowl', 'mugCake', 'pulao']) {
    assert.ok(SPRITES.has(name));
    assert.notEqual(getSprite(name).grid, getSprite('sparkle').grid);
  }
});

test('a stalled request times out and a retry can succeed', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const request = t.mock.method(globalThis, 'fetch', (_, { signal }) =>
    new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason))));
  const pending = api('/bootstrap', { auth: false });
  t.mock.timers.tick(20000);
  await assert.rejects(pending, (err) => err instanceof ApiError && err.status === 408);
  request.mock.mockImplementation(() => Response.json({ recipes: [] }));
  assert.deepEqual(await api('/bootstrap', { auth: false }), { recipes: [] });
});

test('non-JSON responses surface actionable errors', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', () => new Response('Busy', { status: 429 }));
  await assert.rejects(api('/bootstrap', { auth: false }), /Too many requests/);
  request.mock.mockImplementation(() => new Response('<html>'));
  await assert.rejects(api('/bootstrap', { auth: false }), /Unexpected response/);
});
