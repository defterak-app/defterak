/**
 * The home screen: company cash, what he is owed, and today's entries.
 */

import { addFact, closeIcon, el } from './dom.js';
import { dayKey, fmtDate, fmtMoney, fmtNum, fmtShort, fmtTime } from '../core/format.js';
import { allDayKeys, cashInHand, dayMetrics, dueNow, nextPayday } from '../core/ledger.js';
import { orders } from '../core/ledger.js';

export function createTodayView(ctx) {
  const { $, state, saveState, renderAll, toast } = ctx;

function renderToday() {
  var day = state.day;
  var hasData = state.events.length > 0;

  $('hero-block').hidden = !(day || hasData);
  $('day-empty').hidden = !!day || hasData;
  $('day-idle').hidden = !(!day && hasData);
  $('day-active').hidden = !day;

  /* تحذير اليوم المفتوح من امبارح */
  var banner = $('overnight');
  if (day && dayKey(day.startedAt) !== dayKey(new Date().toISOString())) {
    banner.hidden = false;
    $('overnight-text').textContent = 'اليوم اللي فات لسه مفتوح، بدأ ' + fmtDate(day.startedAt) + ' الساعة ' + fmtTime(day.startedAt) + '.';
  } else {
    banner.hidden = true;
  }

  if (day || hasData) renderHero();

  if (!day) {
    var closedAny = state.events.some(function (e) { return e.type === 'dayend'; });
    $('idle-title').textContent = closedAny ? 'قفلت يومك، وحسابك متظبط' : 'مفيش يوم مفتوح';
    $('idle-text').textContent = closedAny
      ? 'الكاش اللي معاك وحقك فوق زي ما هما. أول ما تبدأ يوم جديد، الأوردرات الجديدة بتتحسب لوحدها.'
      : 'كل أوردر سجلته محفوظ في سجلك. ابدأ يوم جديد وكل أوردر بيتحسب لوحده.';
    $('btn-start-day-2').textContent = closedAny ? 'ابدأ يوم جديد' : 'ابدأ اليوم';
    renderLastDay();
    return;
  }

  var m = dayMetrics(state, dayKey(day.startedAt));
  $('today-orders').textContent = String(m.count);
  $('today-earned').textContent = fmtMoney(m.earned);
  $('today-fuel').textContent = m.fuel != null ? fmtMoney(m.fuel) : (m.km ? 'حدد السعر' : '—');

  renderTodayList(day);
}

function renderHero() {
  var cash = cashInHand(state);
  var due = dueNow(state);
  $('cash-in-hand').textContent = fmtMoney(cash);
  $('due-now').textContent = fmtMoney(due);

  var cap = state.settings.walletCap;
  if (cap > 0) {
    $('cap-wrap').hidden = false;
    $('btn-set-cap').hidden = true;
    var pct = Math.max(0, Math.min(100, (cash / cap) * 100));
    var fill = $('cap-fill');
    fill.style.width = pct.toFixed(1) + '%';
    fill.className = 'cap-fill' + (pct >= 100 ? ' is-over' : pct >= 80 ? ' is-warn' : '');
    $('cap-text').textContent = 'من سقف ' + fmtMoney(cap) + ' جنيه';
    var left = cap - cash;
    $('cap-left').textContent = left >= 0
      ? 'فاضل ' + fmtMoney(left) + ' جنيه'
      : 'عديت السقف بـ ' + fmtMoney(Math.abs(left)) + ' جنيه';
  } else {
    $('cap-wrap').hidden = true;
    $('btn-set-cap').hidden = false;
  }

  var paydayChip = $('payday-chip');
  if (due > 0) {
    paydayChip.hidden = false;
    $('payday-text').textContent = 'القبض ' + fmtDate(nextPayday(state).toISOString()) + ' · مستحق لك ' + fmtMoney(due) + ' جنيه';
  } else {
    paydayChip.hidden = true;
  }
}

function renderLastDay() {
  var box = $('last-day');
  var keys = allDayKeys(state);
  if (!keys.length) { box.hidden = true; return; }
  var key = keys[0];
  var m = dayMetrics(state, key);
  var stamp = new Date(key + 'T12:00:00').toISOString();
  var isToday = key === dayKey(new Date().toISOString());
  box.hidden = false;
  box.textContent = '';
  box.appendChild(el('h2', null, (isToday ? 'النهاردة · ' : 'آخر يوم قفلته · ') + fmtDate(stamp)));
  var row = el('div', 'last-row');
  row.appendChild(el('strong', 'last-net', fmtMoney(m.net) + ' جنيه'));
  row.appendChild(el('span', 'last-meta', m.count === 1 ? 'أوردر واحد' : m.count === 2 ? 'أوردرين' : m.count + ' أوردرات'));
  box.appendChild(row);
  box.appendChild(el('p', 'last-sub', 'صافي بعد البنزين والمصاريف'));
}

function renderTodayList(day) {
  var list = $('today-list');
  list.textContent = '';
  var items = state.events
    .filter(function (e) { return dayKey(e.at) === dayKey(day.startedAt); })
    .slice()
    .sort(function (a, b) { return new Date(b.at) - new Date(a.at); });

  $('today-empty').hidden = items.length > 0;

  items.forEach(function (e) {
    list.appendChild(entryRow(e));
  });
}

function entryRow(e) {
  var li = el('li', 'entry');
  var main = el('div', 'entry-main');
  var text = el('div', 'entry-text');
  var amount = el('span', 'entry-amount');
  var showAmount = true;

  if (e.type === 'order') {
    var tag = el('span', 'entry-tag ' + (e.pay === 'cash' ? 'is-cash' : 'is-card'), e.pay === 'cash' ? 'كاش' : 'كارد');
    main.appendChild(tag);
    var bits = [];
    if (e.pay === 'cash') {
      text.appendChild(el('span', 'entry-title', fmtMoney(e.collected + e.tip) + ' جنيه'));
      bits.push('لميت ' + fmtMoney(e.collected));
      bits.push('حقك ' + fmtMoney(e.earn));
      if (e.tip > 0) bits.push('تبس ' + fmtMoney(e.tip));
    } else {
      text.appendChild(el('span', 'entry-title', 'حقك ' + fmtMoney(e.earn + e.tip) + ' جنيه'));
      bits.push('دفع أونلاين');
      if (e.tip > 0) bits.push('تبس ' + fmtMoney(e.tip));
    }
    if (e.km) bits.push(fmtNum(e.km, 1) + ' كم');
    bits.push(fmtTime(e.at));
    text.appendChild(el('span', 'entry-meta', bits.join(' · ')));
    showAmount = false;
  } else if (e.type === 'deduction') {
    main.appendChild(el('span', 'entry-tag is-deduction', 'خصم'));
    text.appendChild(el('span', 'entry-title', e.reason || 'بدون سبب'));
    text.appendChild(el('span', 'entry-meta',
      (e.from === 'cash' ? 'من الكاش' : 'من الأجر') + ' · ' + fmtTime(e.at)));
    amount.textContent = fmtMoney(e.amount) + ' جنيه';
    amount.classList.add('is-out');
  } else if (e.type === 'handover') {
    main.appendChild(el('span', 'entry-tag', 'سلّمت'));
    text.appendChild(el('span', 'entry-title', 'كاش سلّمته للشركة'));
    text.appendChild(el('span', 'entry-meta', fmtTime(e.at)));
    amount.textContent = fmtMoney(e.amount) + ' جنيه';
    amount.classList.add('is-out');
  } else if (e.type === 'payout') {
    main.appendChild(el('span', 'entry-tag is-cash', 'استلمت'));
    text.appendChild(el('span', 'entry-title', 'قبض من الشركة'));
    text.appendChild(el('span', 'entry-meta', fmtTime(e.at)));
    amount.textContent = fmtMoney(e.amount) + ' جنيه';
    amount.classList.add('is-in');
  } else {
    return li;
  }

  main.appendChild(text);
  li.appendChild(main);
  if (showAmount) li.appendChild(amount);

  var del = el('button', 'entry-del');
  del.type = 'button';
  del.setAttribute('aria-label', 'امسح السطر');
  del.appendChild(closeIcon());
  del.addEventListener('click', function () { deleteEvent(e.id); });
  li.appendChild(del);

  return li;
}

function deleteEvent(id) {
  var index = state.events.findIndex(function (e) { return e.id === id; });
  if (index < 0) return;
  state.events.splice(index, 1);
  saveState();
  renderAll();
  toast('اتشال');
}

/* ================= history ================= */

  return { renderToday, renderHero, renderLastDay, renderTodayList };
}
