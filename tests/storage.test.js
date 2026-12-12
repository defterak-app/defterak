import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SCHEMA_VERSION,
  STORAGE_KEY,
  blankState,
  cleanEvent,
  createStore,
  normalize,
} from '../src/core/storage.js';

function memoryBackend(seed = {}) {
  const data = new Map(Object.entries(seed));
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
    dump: () => Object.fromEntries(data),
  };
}

test('a blank state has the schema version and no entries', () => {
  const state = blankState();
  assert.equal(state.v, SCHEMA_VERSION);
  assert.deepEqual(state.events, []);
  assert.equal(state.day, null);
});

test('normalize survives junk instead of throwing', () => {
  for (const junk of [null, undefined, 42, 'text', [], {}]) {
    const state = normalize(junk);
    assert.deepEqual(state.events, []);
    assert.equal(state.day, null);
  }
});

test('normalize keeps valid settings and rejects nonsense', () => {
  const state = normalize({
    settings: { walletCap: 1000, payday: 9, kmPerL: -3, fuelPrice: 'abc', vehicle: 'rocket' },
  });
  assert.equal(state.settings.walletCap, 1000);
  assert.equal(state.settings.payday, 4, 'out of range payday falls back to the default');
  assert.equal(state.settings.kmPerL, 40);
  assert.equal(state.settings.fuelPrice, null);
  assert.equal(state.settings.vehicle, 'moto');
});

test('cleanEvent clamps negative money to zero', () => {
  const entry = cleanEvent({ type: 'order', at: '2026-12-11T17:00:00.000Z', collected: -50, earn: '18', tip: -2, km: -1 });
  assert.equal(entry.collected, 0);
  assert.equal(entry.earn, 18);
  assert.equal(entry.tip, 0);
  assert.equal(entry.km, null);
});

test('cleanEvent drops entries it cannot place in time', () => {
  assert.equal(cleanEvent({ type: 'order', at: 'not a date' }), null);
  assert.equal(cleanEvent({ type: 'order' }), null);
  assert.equal(cleanEvent({ at: '2026-12-11T17:00:00.000Z' }), null);
});

test('cleanEvent keeps a deduction reason but caps its length', () => {
  const entry = cleanEvent({
    type: 'deduction',
    at: '2026-12-11T17:00:00.000Z',
    amount: 15,
    reason: 'x'.repeat(500),
    from: 'cash',
  });
  assert.equal(entry.amount, 15);
  assert.equal(entry.from, 'cash');
  assert.equal(entry.reason.length, 200);
});

test('unknown entry types are dropped', () => {
  assert.equal(cleanEvent({ type: 'bonus', at: '2026-12-11T17:00:00.000Z' }), null);
});

test('normalize keeps an open day only when it has a start time', () => {
  assert.equal(normalize({ day: { startedAt: 'nope' } }).day, null);
  const open = normalize({ day: { startedAt: '2026-12-11T17:00:00.000Z' } });
  assert.equal(open.day.startedAt, '2026-12-11T17:00:00.000Z');
});

test('a store round-trips a state through its backend', () => {
  const backend = memoryBackend();
  const store = createStore(backend);
  const state = blankState();
  state.events.push({ id: 'a1', type: 'order', at: '2026-12-11T17:00:00.000Z', pay: 'cash', collected: 120, earn: 22, tip: 5, km: 3.5 });

  assert.equal(store.save(state), true);
  assert.ok(backend.dump()[STORAGE_KEY], 'the backend actually received the data');

  const loaded = store.load();
  assert.equal(loaded.events.length, 1);
  assert.equal(loaded.events[0].collected, 120);
});

test('loading an empty backend gives a blank state, not an error', () => {
  const store = createStore(memoryBackend());
  assert.deepEqual(store.load().events, []);
});

test('loading corrupted JSON gives a blank state', () => {
  const store = createStore(memoryBackend({ [STORAGE_KEY]: '{not json' }));
  assert.deepEqual(store.load().events, []);
});

test('a browser that refuses to save is reported, not thrown', () => {
  const store = createStore({
    getItem: () => null,
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {},
  });
  assert.equal(store.save(blankState()), false);
});

test('an imported file is normalized before it reaches the app', () => {
  const store = createStore(memoryBackend());
  const imported = normalize({
    v: 1,
    events: [
      { type: 'order', at: '2026-12-11T17:00:00.000Z', pay: 'card', collected: 0, earn: 18, tip: 0 },
      { type: 'nonsense', at: '2026-12-11T17:00:00.000Z' },
    ],
  });
  assert.equal(imported.events.length, 1);
  assert.equal(store.save(imported), true);
});
