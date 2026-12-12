/**
 * The history screen: totals for today, the week and the month, then one card
 * per day that opens to show how the number was reached.
 */

import { addFact, el } from './dom.js';
import { fmtDate, fmtMoney, fmtNum, fmtShort, fmtTime } from '../core/format.js';
import { allDayKeys, dayMetrics, monthStart, startOfDay, weekStart } from '../core/ledger.js';
import { dayKey } from '../core/format.js';
import { deductions, sum } from '../core/ledger.js';

export function createHistoryView(ctx) {
  const { $, state, toast } = ctx;

  const expanded = {};

function renderHistory() {
  var todayK = dayKey(new Date().toISOString());
  var ws = weekStart(new Date()).getTime();
  var ms = monthStart(new Date()).getTime();

  var todayM = dayMetrics(state, todayK);

  var weekTotal = 0, weekDays = 0;
  var monthTotal = 0, monthDays = 0;
  allDayKeys(state).forEach(function (k) {
    var m = dayMetrics(state, k);
    var t = new Date(k + 'T12:00:00').getTime();
    if (t >= ws) { weekTotal += m.net; weekDays += 1; }
    if (t >= ms) { monthTotal += m.net; monthDays += 1; }
  });

  $('sum-today').textContent = todayM.count ? fmtMoney(todayM.net) + ' جنيه' : '—';
  $('sum-today-sub').textContent = todayM.count
    ? (todayM.count === 1 ? 'أوردر واحد' : todayM.count + ' أوردر')
    : 'مفيش أوردرات النهاردة';

  $('sum-week').textContent = weekDays ? fmtMoney(weekTotal) + ' جنيه' : '—';
  $('sum-week-sub').textContent = weekDays
    ? (weekDays === 1 ? 'يوم واحد' : weekDays + ' أيام')
    : 'مفيش أيام الأسبوع ده';

  $('sum-month').textContent = monthDays ? fmtMoney(monthTotal) + ' جنيه' : '—';
  $('sum-month-sub').textContent = monthDays
    ? (monthDays === 1 ? 'يوم واحد' : monthDays + ' أيام')
    : 'مفيش أيام الشهر ده';

  var body = $('history-body');
  body.textContent = '';

  var keys = allDayKeys(state);
  if (!keys.length) {
    var box = el('div', 'list-empty-box');
    box.appendChild(el('h2', null, 'لسه مفيش أيام'));
    box.appendChild(el('p', null, 'أول ما تسجّل أوردر، اليوم هيظهر هنا بأرقامه: حقك، الكاش اللي لميته، البنزين، والصافي.'));
    body.appendChild(box);
    return;
  }

  /* أحسن وأوحش يوم */
  var closedKeys = keys.filter(function (k) { return dayMetrics(state, k).count > 0; });
  if (closedKeys.length >= 2) {
    var best = null, worst = null;
    closedKeys.forEach(function (k) {
      var m = dayMetrics(state, k);
      if (!best || m.net > best.m.net) best = { k: k, m: m };
      if (!worst || m.net < worst.m.net) worst = { k: k, m: m };
    });
    var strip = el('div', 'insight-strip');
    strip.appendChild(insightCard('أحسن يوم', best.m.net, fmtShort(new Date(best.k + 'T12:00:00').toISOString()) + ' · ' + best.m.count + ' أوردر'));
    strip.appendChild(insightCard('أوحش يوم', worst.m.net, fmtShort(new Date(worst.k + 'T12:00:00').toISOString()) + ' · ' + worst.m.count + ' أوردر'));
    body.appendChild(strip);
  }

  keys.forEach(function (k) {
    body.appendChild(dayCard(k));
  });
}

function insightCard(title, value, note) {
  var card = el('div', 'insight-card');
  card.appendChild(el('h2', null, title));
  card.appendChild(el('div', 'insight-value', fmtMoney(value) + ' جنيه'));
  card.appendChild(el('p', 'insight-note', note));
  return card;
}

function dayCard(key) {
  var m = dayMetrics(state, key);
  var stamp = new Date(key + 'T12:00:00').toISOString();
  var card = el('div', 'day-card');
  var head = el('button', 'day-head');
  head.type = 'button';
  head.setAttribute('aria-expanded', expanded[key] ? 'true' : 'false');

  var left = el('div');
  left.appendChild(el('div', 'day-date', fmtDate(stamp)));
  left.appendChild(el('div', 'day-when',
    (m.closed ? 'مقفول' : 'مفتوح دلوقتي') + ' · ' + (m.count === 1 ? 'أوردر واحد' : m.count + ' أوردر')));
  head.appendChild(left);

  var right = el('div', 'day-net');
  right.appendChild(el('strong', null, fmtMoney(m.net) + ' جنيه'));
  right.appendChild(el('span', null, m.fuel != null ? 'بعد البنزين' : 'من غير بنزين'));
  head.appendChild(right);

  card.appendChild(head);

  var detail = el('div', 'day-detail');
  detail.hidden = !expanded[key];
  var dl = el('dl', 'facts');
  addFact(dl, 'حقك', fmtMoney(m.earned) + ' جنيه');
  addFact(dl, 'كاش لميته للشركة', fmtMoney(m.collected) + ' جنيه');
  addFact(dl, 'البنزين', m.fuel != null ? fmtMoney(m.fuel) + ' جنيه' : (m.km ? 'محتاج سعر اللتر' : 'مفيش كيلو متسجل'));
  if (m.other > 0) addFact(dl, 'مصاريف تانية', fmtMoney(m.other) + ' جنيه');
  if (m.dedPay > 0) addFact(dl, 'خصومات من الأجر', fmtMoney(m.dedPay) + ' جنيه');
  if (m.dedCash > 0) addFact(dl, 'خصومات من الكاش', fmtMoney(m.dedCash) + ' جنيه');
  addFact(dl, 'الصافي', fmtMoney(m.net) + ' جنيه');
  detail.appendChild(dl);
  card.appendChild(detail);

  head.addEventListener('click', function () {
    expanded[key] = !expanded[key];
    detail.hidden = !expanded[key];
    head.setAttribute('aria-expanded', expanded[key] ? 'true' : 'false');
  });

  return card;
}

/* ================= deductions ================= */

  function resetExpanded() { Object.keys(expanded).forEach((key) => delete expanded[key]); }

  return { renderHistory, resetExpanded };
}
