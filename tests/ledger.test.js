import test from 'node:test';
import assert from 'node:assert/strict';

import {
  allDayKeys,
  cashInHand,
  dayMetrics,
  dueNow,
  fuelFor,
  nextPayday,
  weekStart,
} from '../src/core/ledger.js';
import { blankState } from '../src/core/storage.js';

const DAY = '2026-12-11';

function at(dayKey, hours, minutes = 0) {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(y, m - 1, d, hours, minutes).toISOString();
}

function order(pay, collected, earn, tip = 0, km = null) {
  return { id: `o${Math.random()}`, type: 'order', at: at(DAY, 17), pay, collected, earn, tip, km };
}

function stateWith(events, settings = {}) {
  const state = blankState();
  state.settings = { ...state.settings, ...settings };
  state.events = events;
  return state;
}

test('cash in hand counts cash orders only', () => {
  const state = stateWith([order('cash', 120, 22, 5), order('card', 0, 18)]);
  assert.equal(cashInHand(state), 120);
});

test('cash in hand drops handovers and cash deductions', () => {
  const state = stateWith([
    order('cash', 215, 53, 15),
    { id: 'h1', type: 'handover', at: at(DAY, 18), amount: 100 },
    { id: 'd1', type: 'deduction', at: at(DAY, 18), amount: 15, reason: 'تأخير', from: 'cash' },
  ]);
  assert.equal(cashInHand(state), 100);
});

test('due now is earnings plus tips, minus pay deductions and payouts', () => {
  const state = stateWith([
    order('cash', 120, 22, 5),
    order('card', 0, 18, 0),
    order('cash', 95, 31, 10),
    { id: 'd1', type: 'deduction', at: at(DAY, 18), amount: 15, reason: 'تأخير', from: 'pay' },
  ]);
  assert.equal(dueNow(state), 71);
});

test('a cash deduction does not touch what the company owes him', () => {
  const state = stateWith([
    order('cash', 120, 22, 5),
    { id: 'd1', type: 'deduction', at: at(DAY, 18), amount: 15, reason: 'غرامة', from: 'cash' },
  ]);
  assert.equal(dueNow(state), 27);
  assert.equal(cashInHand(state), 105);
});

test('a payout clears part of the debt', () => {
  const state = stateWith([
    order('cash', 120, 22, 5),
    { id: 'p1', type: 'payout', at: at(DAY, 19), amount: 20 },
  ]);
  assert.equal(dueNow(state), 7);
});

test('fuel is null until a price is set', () => {
  const state = stateWith([], { fuelPrice: null, kmPerL: 40 });
  assert.equal(fuelFor(state, 48), null);
});

test('fuel uses litres per kilometre at the rider’s own price', () => {
  const state = stateWith([], { fuelPrice: 12.75, kmPerL: 40 });
  assert.equal(Number(fuelFor(state, 48).toFixed(2)), 15.3);
  assert.equal(fuelFor(state, 0), null);
});

test('day metrics add up the way the close-out screen shows them', () => {
  const state = stateWith(
    [
      order('cash', 120, 22, 5, 3.5),
      order('card', 0, 18, 0, 2.4),
      order('cash', 95, 31, 10, 6.1),
      { id: 'd1', type: 'deduction', at: at(DAY, 18), amount: 15, reason: 'تأخير', from: 'pay' },
      { id: 'e1', type: 'dayend', at: at(DAY, 19), otherCost: 15, km: 48 },
    ],
    { fuelPrice: 12.75, kmPerL: 40 },
  );
  const m = dayMetrics(state, DAY);
  assert.equal(m.count, 3);
  assert.equal(m.earned, 86);
  assert.equal(m.collected, 215);
  assert.equal(m.km, 48);
  assert.equal(Number(m.fuel.toFixed(2)), 15.3);
  assert.equal(m.other, 15);
  assert.equal(m.dedPay, 15);
  assert.equal(Number(m.net.toFixed(2)), 40.7);
  assert.equal(m.closed, true);
});

test('an open day falls back to the kilometres on the orders', () => {
  const state = stateWith([order('cash', 120, 22, 5, 3.5), order('cash', 95, 31, 10, 6.1)]);
  const m = dayMetrics(state, DAY);
  assert.equal(Number(m.km.toFixed(1)), 9.6);
  assert.equal(m.closed, false);
});

test('a day with no orders is measurable and empty', () => {
  const state = stateWith([]);
  const m = dayMetrics(state, DAY);
  assert.equal(m.count, 0);
  assert.equal(m.earned, 0);
  assert.equal(m.km, null);
  assert.equal(m.closed, false);
});

test('day keys come back newest first', () => {
  const state = stateWith([
    { id: 'a', type: 'order', at: at('2026-12-09', 12), pay: 'cash', collected: 10, earn: 5, tip: 0, km: null },
    { id: 'b', type: 'order', at: at('2026-12-11', 12), pay: 'cash', collected: 10, earn: 5, tip: 0, km: null },
    { id: 'c', type: 'order', at: at('2026-12-10', 12), pay: 'cash', collected: 10, earn: 5, tip: 0, km: null },
  ]);
  assert.deepEqual(allDayKeys(state), ['2026-12-11', '2026-12-10', '2026-12-09']);
});

test('weeks start on Saturday', () => {
  // 2026-12-11 is a Friday.
  const friday = new Date(2026, 11, 11, 20, 0);
  const start = weekStart(friday);
  assert.equal(start.getDay(), 6);
  assert.equal(start.getDate(), 5);
});

test('the next payday is today when today is payday', () => {
  const state = stateWith([], { payday: 5 }); // Friday
  const from = new Date(2026, 11, 11, 9, 0); // Friday
  assert.equal(nextPayday(state, from).getDate(), 11);
});

test('the next payday rolls into next week when today has passed it', () => {
  const state = stateWith([], { payday: 4 }); // Thursday
  const from = new Date(2026, 11, 11, 9, 0); // Friday
  assert.equal(nextPayday(state, from).getDate(), 17);
});
