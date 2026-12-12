/**
 * The deduction log: every amount taken off him, with the reason as the company
 * gave it and the date.
 */

import { closeIcon, el } from './dom.js';
import { fmtDate, fmtMoney, fmtTime } from '../core/format.js';
import { deductions, sum } from '../core/ledger.js';
import { monthStart } from '../core/ledger.js';

export function createDeductionsView(ctx) {
  const { $, state, toast } = ctx;

function renderDeductions() {
  var all = deductions(state.events).slice().sort(function (a, b) { return new Date(b.at) - new Date(a.at); });
  var ms = monthStart(new Date()).getTime();
  var monthTotal = 0;
  all.forEach(function (d) {
    if (new Date(d.at).getTime() >= ms) monthTotal += d.amount;
  });
  var allTotal = sum(all, function (d) { return d.amount; });

  $('deduction-month').textContent = fmtMoney(monthTotal) + ' جنيه';
  $('deduction-all').textContent = 'الإجمالي كله: ' + fmtMoney(allTotal) + ' جنيه';

  var list = $('deduction-list');
  list.textContent = '';
  $('deduction-empty').hidden = all.length > 0;

  all.forEach(function (d) {
    var li = el('li', 'entry');
    var main = el('div', 'entry-main');
    main.appendChild(el('span', 'entry-tag is-deduction', d.from === 'cash' ? 'من الكاش' : 'من الأجر'));
    var text = el('div', 'entry-text');
    text.appendChild(el('span', 'entry-title', d.reason || 'بدون سبب'));
    text.appendChild(el('span', 'entry-meta', fmtDate(d.at) + ' · ' + fmtTime(d.at)));
    main.appendChild(text);
    li.appendChild(main);
    var amt = el('span', 'entry-amount is-out', fmtMoney(d.amount) + ' جنيه');
    li.appendChild(amt);

    var del = el('button', 'entry-del');
    del.type = 'button';
    del.setAttribute('aria-label', 'امسح الخصم');
    del.appendChild(closeIcon());
    del.addEventListener('click', function () { deleteEvent(d.id); });
    li.appendChild(del);

    list.appendChild(li);
  });
}

/* ================= fuel ================= */

  return { renderDeductions };
}
