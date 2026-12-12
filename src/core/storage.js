/**
 * Persistence.
 *
 * The app stores everything in localStorage under one key and never talks to a
 * server. This module owns the shape of that data and the only code that reads
 * or writes it.
 *
 * `createStore` takes the storage backend as an argument so tests can pass a
 * plain object instead of a browser.
 */

import { uid } from './format.js';

export const STORAGE_KEY = 'defterak.v1';
export const SCHEMA_VERSION = 2;

/** A brand new ledger: no settings, no day, no entries. */
export function blankState() {
  return {
    v: SCHEMA_VERSION,
    settings: { walletCap: null, payday: 4, kmPerL: 40, fuelPrice: null, vehicle: 'moto' },
    day: null,
    events: [],
    last: { pay: 'cash', earn: null },
  };
}

const VEHICLES = new Set(['moto', 'car', 'tuk']);

function nonNegative(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function positiveOrNull(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Keep one entry, or throw it away.
 *
 * Anything read from storage or from an imported file is untrusted: a rider
 * could edit the file, and an old version of the app could have written a
 * shape we no longer understand. Every field is clamped or defaulted here so
 * the rest of the app never has to check.
 */
export function cleanEvent(raw) {
  if (!raw || typeof raw !== 'object' || !raw.type || !raw.at) return null;
  const at = new Date(raw.at);
  if (Number.isNaN(at.getTime())) return null;

  const base = { id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 40) : uid(), type: raw.type, at: at.toISOString() };

  if (raw.type === 'order') {
    return {
      ...base,
      pay: raw.pay === 'card' ? 'card' : 'cash',
      collected: nonNegative(raw.collected),
      earn: nonNegative(raw.earn),
      tip: nonNegative(raw.tip),
      km: positiveOrNull(raw.km),
    };
  }
  if (raw.type === 'deduction') {
    return {
      ...base,
      amount: nonNegative(raw.amount),
      reason: String(raw.reason || '').slice(0, 200),
      from: raw.from === 'cash' ? 'cash' : 'pay',
    };
  }
  if (raw.type === 'handover' || raw.type === 'payout') {
    return { ...base, amount: nonNegative(raw.amount) };
  }
  if (raw.type === 'dayend') {
    return { ...base, otherCost: nonNegative(raw.otherCost), km: positiveOrNull(raw.km) };
  }
  return null;
}

/** Turn whatever was in storage into a state the app can trust. */
export function normalize(raw) {
  const state = blankState();
  if (!raw || typeof raw !== 'object') return state;

  const settings = raw.settings;
  if (settings && typeof settings === 'object') {
    const cap = Number(settings.walletCap);
    if (cap > 0) state.settings.walletCap = cap;
    const payday = Number(settings.payday);
    if (Number.isInteger(payday) && payday >= 0 && payday <= 6) state.settings.payday = payday;
    const kmPerL = Number(settings.kmPerL);
    if (kmPerL > 0) state.settings.kmPerL = kmPerL;
    const fuelPrice = Number(settings.fuelPrice);
    if (fuelPrice > 0) state.settings.fuelPrice = fuelPrice;
    if (VEHICLES.has(settings.vehicle)) state.settings.vehicle = settings.vehicle;
  }

  if (Array.isArray(raw.events)) {
    state.events = raw.events.map(cleanEvent).filter(Boolean);
  }

  if (raw.day && typeof raw.day === 'object' && raw.day.startedAt) {
    const startedAt = new Date(raw.day.startedAt);
    if (!Number.isNaN(startedAt.getTime())) {
      state.day = {
        id: typeof raw.day.id === 'string' && raw.day.id ? raw.day.id.slice(0, 40) : uid(),
        startedAt: startedAt.toISOString(),
      };
    }
  }

  if (raw.last && typeof raw.last === 'object') {
    state.last = {
      pay: raw.last.pay === 'card' ? 'card' : 'cash',
      earn: positiveOrNull(raw.last.earn),
    };
  }

  return state;
}

/**
 * A store bound to one backend (localStorage in the browser, a fake in tests).
 * save() reports failure instead of throwing so the UI can warn the rider when
 * the browser refuses to persist, which happens in private mode.
 */
export function createStore(backend, key = STORAGE_KEY) {
  return {
    load() {
      try {
        const raw = backend.getItem(key);
        if (!raw) return blankState();
        return normalize(JSON.parse(raw));
      } catch {
        return blankState();
      }
    },
    save(state) {
      try {
        backend.setItem(key, JSON.stringify(state));
        return true;
      } catch {
        return false;
      }
    },
    clear() {
      try {
        backend.removeItem(key);
        return true;
      } catch {
        return false;
      }
    },
  };
}

/**
 * Reset a state object in place.
 *
 * The app hands the same state object to every view, so "start over" has to
 * empty it rather than replace it, or the views would keep pointing at the old
 * one.
 */
export function resetInPlace(state) {
  const fresh = blankState();
  state.v = fresh.v;
  state.settings = fresh.settings;
  state.day = fresh.day;
  state.events = fresh.events;
  state.last = fresh.last;
  return state;
}
