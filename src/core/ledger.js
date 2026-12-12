/**
 * The ledger: the only place that knows what the numbers mean.
 *
 * Every function here is pure and takes the state object as its first
 * argument, so the whole money model can be tested without a browser.
 *
 * The two numbers the rider actually cares about:
 *   cashInHand(state) — company cash in his pocket right now.
 *   dueNow(state)     — what the company still owes him.
 */

import { dayKey } from './format.js';

export const ORDER = 'order';
export const DEDUCTION = 'deduction';
export const HANDOVER = 'handover';
export const PAYOUT = 'payout';
export const DAY_END = 'dayend';

export function orders(list) {
  return list.filter((entry) => entry.type === ORDER);
}

export function deductions(list) {
  return list.filter((entry) => entry.type === DEDUCTION);
}

export function handovers(list) {
  return list.filter((entry) => entry.type === HANDOVER);
}

export function payouts(list) {
  return list.filter((entry) => entry.type === PAYOUT);
}

export function sum(list, pick) {
  return list.reduce((total, item) => total + pick(item), 0);
}

/**
 * Company cash in hand.
 *
 * Cash orders he collected, minus what he handed back to the company, minus
 * deductions the company took straight out of that cash.
 */
export function cashInHand(state) {
  const cashOrders = orders(state.events).filter((order) => order.pay === 'cash');
  const collected = sum(cashOrders, (order) => order.collected);
  const handedOver = sum(handovers(state.events), (entry) => entry.amount);
  const takenFromCash = sum(
    deductions(state.events).filter((entry) => entry.from === 'cash'),
    (entry) => entry.amount,
  );
  return collected - handedOver - takenFromCash;
}

/**
 * What the company still owes him.
 *
 * Everything he earned, tips included, minus deductions taken off his pay,
 * minus payouts he already received.
 */
export function dueNow(state) {
  const earned = sum(orders(state.events), (order) => order.earn + order.tip);
  const takenFromPay = sum(
    deductions(state.events).filter((entry) => entry.from === 'pay'),
    (entry) => entry.amount,
  );
  const paidOut = sum(payouts(state.events), (entry) => entry.amount);
  return earned - takenFromPay - paidOut;
}

export function eventsOn(state, key) {
  return state.events.filter((entry) => dayKey(entry.at) === key);
}

/**
 * Fuel cost for a distance, or null when the price is not set.
 *
 * Null is a real answer here: the app says "we cannot compute this yet"
 * instead of inventing a number.
 */
export function fuelFor(state, km) {
  const price = state.settings.fuelPrice;
  const kmPerLitre = state.settings.kmPerL;
  if (!(price > 0) || !(kmPerLitre > 0) || !(km > 0)) return null;
  return (km / kmPerLitre) * price;
}

/**
 * Everything one day adds up to.
 *
 * km comes from the close-of-day entry when he corrected it, otherwise from the
 * orders themselves. A day with no close-of-day entry is still measurable; it
 * is just not `closed`.
 */
export function dayMetrics(state, key) {
  const list = eventsOn(state, key);
  const dayOrders = orders(list);
  const dayEnd = list.find((entry) => entry.type === DAY_END) || null;
  const earned = sum(dayOrders, (order) => order.earn + order.tip);
  const collected = sum(
    dayOrders.filter((order) => order.pay === 'cash'),
    (order) => order.collected,
  );
  const orderKm = sum(dayOrders, (order) => order.km || 0);
  const km = dayEnd && dayEnd.km ? dayEnd.km : orderKm > 0 ? orderKm : null;
  const fuel = fuelFor(state, km);
  const other = dayEnd ? dayEnd.otherCost : 0;
  const dedPay = sum(
    deductions(list).filter((entry) => entry.from === 'pay'),
    (entry) => entry.amount,
  );
  const dedCash = sum(
    deductions(list).filter((entry) => entry.from === 'cash'),
    (entry) => entry.amount,
  );
  return {
    key,
    count: dayOrders.length,
    earned,
    collected,
    km,
    fuel,
    other,
    dedPay,
    dedCash,
    net: earned - (fuel || 0) - other - dedPay,
    closed: Boolean(dayEnd),
    startAt: list.length ? list.map((entry) => entry.at).sort()[0] : null,
  };
}

/** Day keys with any activity, newest first. */
export function allDayKeys(state) {
  const seen = new Set();
  const keys = [];
  for (const entry of state.events) {
    const key = dayKey(entry.at);
    if (!seen.has(key)) {
      seen.add(key);
      keys.push(key);
    }
  }
  return keys.sort().reverse();
}

export function startOfDay(date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

/** Saturday-first weeks, the way the Egyptian work week runs. */
export function weekStart(date) {
  const copy = startOfDay(date);
  const daysBack = (copy.getDay() + 1) % 7;
  copy.setDate(copy.getDate() - daysBack);
  return copy;
}

export function monthStart(date) {
  const copy = startOfDay(date);
  copy.setDate(1);
  return copy;
}

/** The next time his payday falls, today included. */
export function nextPayday(state, from = new Date()) {
  const today = startOfDay(from);
  const target = state.settings.payday;
  const diff = (target - today.getDay() + 7) % 7;
  const result = new Date(today);
  result.setDate(result.getDate() + diff);
  return result;
}
