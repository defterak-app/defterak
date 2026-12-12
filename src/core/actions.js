/**
 * Ledger actions: the few things that change the stored state.
 *
 * These are pure functions over the state object. They never touch the DOM or
 * storage, so the rules ("one open day at a time", "a closed day records the
 * kilometres he actually rode") are testable on their own.
 */

import { dayKey, uid } from './format.js';

/**
 * Open a new day. Returns the day that is now open, or the existing one when a
 * day is already open, because two open days would make every total ambiguous.
 */
export function startDay(state, now = new Date()) {
  if (state.day) return state.day;
  state.day = { id: uid(), startedAt: now.toISOString() };
  return state.day;
}

/**
 * Close the open day, recording what he paid out of pocket and the distance he
 * actually covered. Returns the day key that was closed, or null when no day is
 * open.
 */
export function endDay(state, otherCost, km, now = new Date()) {
  if (!state.day) return null;
  const key = dayKey(state.day.startedAt);
  state.events.push({
    id: uid(),
    type: 'dayend',
    at: now.toISOString(),
    otherCost: Number(otherCost) > 0 ? Number(otherCost) : 0,
    km: Number(km) > 0 ? Number(km) : null,
  });
  state.day = null;
  return key;
}

/** Append an entry, giving it an id and a timestamp when it has none. */
export function addEntry(state, entry, now = new Date()) {
  const stored = { id: entry.id || uid(), at: entry.at || now.toISOString(), ...entry };
  state.events.push(stored);
  return stored;
}

/** Remove one entry by id. Returns true when something was removed. */
export function removeEntry(state, id) {
  const index = state.events.findIndex((entry) => entry.id === id);
  if (index < 0) return false;
  state.events.splice(index, 1);
  return true;
}
