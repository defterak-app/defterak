import test from 'node:test';
import assert from 'node:assert/strict';

import { dayKey, fmtMoney, fmtNum, fmtTime, parseNum, uid } from '../src/core/format.js';

test('parseNum reads Arabic-Indic digits', () => {
  assert.equal(parseNum('١٢٣'), 123);
  assert.equal(parseNum('٤٥٫٥'), 45.5);
});

test('parseNum reads Persian digits', () => {
  assert.equal(parseNum('۱۲۳'), 123);
});

test('parseNum reads plain digits and dots', () => {
  assert.equal(parseNum('120'), 120);
  assert.equal(parseNum('12.75'), 12.75);
  assert.equal(parseNum(' 3.5 '), 3.5);
});

test('parseNum ignores currency words the rider might type', () => {
  assert.equal(parseNum('120 جنيه'), 120);
});

test('parseNum returns NaN when there is no number', () => {
  assert.ok(Number.isNaN(parseNum('')));
  assert.ok(Number.isNaN(parseNum('.')));
  assert.ok(Number.isNaN(parseNum(null)));
  assert.ok(Number.isNaN(parseNum('مفيش')));
});

test('fmtMoney drops pointless decimals and keeps real ones', () => {
  assert.equal(fmtMoney(120), '120');
  assert.equal(fmtMoney(40.7), '40.7');
  assert.equal(fmtMoney(15.25), '15.25');
  assert.equal(fmtMoney(1000), '1,000');
});

test('fmtMoney shows a dash instead of a broken number', () => {
  assert.equal(fmtMoney(null), '—');
  assert.equal(fmtMoney(NaN), '—');
});

test('fmtNum respects the requested digits', () => {
  assert.equal(fmtNum(3.82), '3.8');
  assert.equal(fmtNum(3.82, 2), '3.82');
  assert.equal(fmtNum(null), '—');
});

test('fmtTime uses the 12-hour clock with an Arabic suffix', () => {
  const evening = new Date(2026, 11, 11, 19, 28).toISOString();
  const morning = new Date(2026, 11, 11, 9, 5).toISOString();
  assert.equal(fmtTime(evening), '7:28 م');
  assert.equal(fmtTime(morning), '9:05 ص');
});

test('dayKey is the local calendar day, not the UTC one', () => {
  const late = new Date(2026, 11, 11, 23, 30);
  assert.equal(dayKey(late.toISOString()), '2026-12-11');
  const afterMidnight = new Date(2026, 11, 12, 0, 30);
  assert.equal(dayKey(afterMidnight.toISOString()), '2026-12-12');
});

test('uid returns something usable as an id', () => {
  const id = uid();
  assert.equal(typeof id, 'string');
  assert.ok(id.length >= 6);
  assert.notEqual(uid(), uid());
});
