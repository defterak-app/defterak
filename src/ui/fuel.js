/**
 * The fuel tool. Deliberately small: it is a calculator, not the point of the
 * app.
 */

import { el } from './dom.js';
import { fmtMoney, fmtNum, parseNum } from '../core/format.js';
import { fuelFor } from '../core/ledger.js';

export function createFuelView(ctx) {
  const { $, state, saveState, toast } = ctx;

var roundTrip = false;

function renderFuel() {
  renderTrip();
  renderUse();
}

function renderTrip() {
  var km = parseNum($('c-km').value);
  var distance = isFinite(km) ? km * (roundTrip ? 2 : 1) : NaN;
  var price = state.settings.fuelPrice || 0;
  var kmPerL = state.settings.kmPerL || 0;
  var ready = price > 0 && kmPerL > 0 && distance > 0;
  var factsEl = $('c-facts');
  factsEl.textContent = '';

  if (!ready) {
    $('c-cost').textContent = '—';
    $('c-prompt').hidden = false;
    $('c-prompt').textContent = price > 0
      ? 'اكتب المسافة بالكيلو عشان الرقم يطلع.'
      : 'اكتب سعر اللتر في الإعدادات عشان الرقم يطلع.';
    return;
  }

  var litres = distance / kmPerL;
  var fuel = litres * price;
  $('c-prompt').hidden = true;
  $('c-cost').textContent = fmtMoney(fuel);
  addFact(factsEl, 'المسافة الكلية', fmtNum(distance) + ' كم');
  addFact(factsEl, 'البنزين اللي هيحرقه', fmtNum(litres, 2) + ' لتر');
  addFact(factsEl, 'تكلفة الكيلو', fmtMoney(price / kmPerL) + ' جنيه');
}

function renderUse() {
  var km = parseNum($('u-km').value);
  var litres = parseNum($('u-litres').value);
  var factsEl = $('u-facts');
  factsEl.textContent = '';

  if (!(km > 0 && litres > 0)) {
    $('u-kmpl').textContent = '—';
    $('u-prompt').hidden = false;
    $('btn-use-kmpl').dataset.kmpl = '';
    return;
  }

  var kmPerL = km / litres;
  $('u-prompt').hidden = true;
  $('u-kmpl').textContent = fmtNum(kmPerL, 1);
  addFact(factsEl, 'كل 100 كم', fmtNum((litres / km) * 100, 1) + ' لتر');
  var price = state.settings.fuelPrice || 0;
  addFact(factsEl, 'تكلفة الكيلو', price > 0 ? fmtMoney(price / kmPerL) + ' جنيه' : 'اكتب سعر اللتر في الإعدادات');
  $('btn-use-kmpl').dataset.kmpl = kmPerL.toFixed(2);
}

/* ================= settings ================= */

  return { renderFuel, renderTrip, renderUse };
}
