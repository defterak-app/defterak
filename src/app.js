/**
 * Composition root.
 *
 * This file owns the one mutable object (the ledger state), builds every view
 * with the dependencies it needs, and wires the DOM. All the thinking lives in
 * src/core (money, storage, actions) and src/ui (rendering); nothing here is
 * allowed to do arithmetic.
 */

import { createStore, resetInPlace } from './core/storage.js';
import { endDay as closeDay, startDay as openDay } from './core/actions.js';
import { dayKey, fmtMoney, fmtNum, parseNum, uid } from './core/format.js';
import { cashInHand, dayMetrics, dueNow, orders } from './core/ledger.js';
import { addFact, byId, createSheets, createToast, el, setSegmented } from './ui/dom.js';
import { createDeductionsView } from './ui/deductions.js';
import { createFuelView } from './ui/fuel.js';
import { createHistoryView } from './ui/history.js';
import { createTodayView } from './ui/today.js';
import { deductions } from './core/ledger.js';
import { normalize } from './core/storage.js';

export function createApp({ storage = window.localStorage } = {}) {
  const store = createStore(storage);
  const state = store.load();

  const $ = byId;
  const toast = createToast(byId('toast'));
  const sheets = createSheets(byId('backdrop'));
  const openSheet = sheets.open;
  const closeSheet = sheets.close;
  const setSeg = setSegmented;

  function saveState() {
    if (!store.save(state)) toast('المتصفح رافض يحفظ. متأكد إنك مش في وضع التصفح المتخفي؟');
  }

  let currentView = 'today';
  let payType = 'cash';
  let dedFrom = 'pay';

  const ctx = {
    $,
    el,
    addFact,
    toast,
    saveState,
    state,
    openSheet,
    closeSheet,
    setSeg,
    renderAll,
    syncSettings,
    updateOrderSheet,
  };

  const todayView = createTodayView(ctx);
  const historyView = createHistoryView(ctx);
  const deductionsView = createDeductionsView(ctx);
  const fuelView = createFuelView(ctx);

  const { renderToday, renderHero, renderLastDay } = todayView;
  const { renderHistory } = historyView;
  const { renderDeductions } = deductionsView;
  const { renderFuel, renderTrip, renderUse } = fuelView;

  function syncSettings() {
    $('s-cap').value = state.settings.walletCap ? String(state.settings.walletCap) : '';
    $('s-payday').value = String(state.settings.payday);
    $('s-kmpl').value = state.settings.kmPerL ? String(state.settings.kmPerL) : '';
    $('s-price').value = state.settings.fuelPrice ? String(state.settings.fuelPrice) : '';
    Array.prototype.forEach.call(document.querySelectorAll('[data-vehicle]'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-vehicle') === state.settings.vehicle ? 'true' : 'false');
    });
  }

  /* ================= export / import ================= */

  function exportData() {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    var d = new Date();
    var stamp = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    a.href = url;
    a.download = 'defterak-' + stamp + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    toast('الملف نزل على موبايلك');
  }

  function importData(file) {
    var note = $('import-note');
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.events)) throw new Error('bad');
        var incoming = normalize(parsed);
        var known = {};
        state.events.forEach(function (e) { known[e.id] = true; });
        var added = 0;
        incoming.events.forEach(function (e) {
          if (!known[e.id]) { state.events.push(e); added += 1; }
        });
        if (incoming.day && !state.day) state.day = incoming.day;
        if (incoming.settings.walletCap && !state.settings.walletCap) state.settings.walletCap = incoming.settings.walletCap;
        if (incoming.settings.fuelPrice && !state.settings.fuelPrice) state.settings.fuelPrice = incoming.settings.fuelPrice;
        saveState();
        syncSettings();
        renderAll();
        note.hidden = false;
        note.textContent = added
          ? 'اتضاف ' + added + ' سطر من الملف.'
          : 'الملف فيه نفس السطور الموجودة عندك، مفيش حاجة اتضافت.';
      } catch (e) {
        note.hidden = false;
        note.textContent = 'الملف مش مقروء. لازم يكون الملف اللي صدّرته من دفترك.';
      }
    };
    reader.readAsText(file);
  }

  /* ================= close-out ================= */

  function showCloseout(key) {
    var m = dayMetrics(state, key);
    var body = $('closeout-body');
    body.textContent = '';

    body.appendChild(el('p', 'result-label', 'صافي اليوم'));
    var value = el('p', 'result-value');
    value.appendChild(el('span', 'num', fmtMoney(m.net)));
    value.appendChild(el('span', 'unit', 'جنيه'));
    body.appendChild(value);

    var dl = el('dl', 'facts');
    addFact(dl, 'حقك من الأوردرات', fmtMoney(m.earned) + ' جنيه');
    addFact(dl, 'البنزين', m.fuel != null ? fmtMoney(m.fuel) + ' جنيه' : (m.km ? 'محتاج سعر اللتر' : 'مفيش كيلو متسجل'));
    if (m.other > 0) addFact(dl, 'مصاريف تانية', fmtMoney(m.other) + ' جنيه');
    if (m.dedPay > 0) addFact(dl, 'خصومات من الأجر', fmtMoney(m.dedPay) + ' جنيه');
    addFact(dl, 'كاش الشركة معاك دلوقتي', fmtMoney(cashInHand(state)) + ' جنيه');
    addFact(dl, 'حقك اللي لسه عندهم', fmtMoney(dueNow(state)) + ' جنيه');
    body.appendChild(dl);

    if (m.fuel == null) {
      var note = el('p', 'sheet-note');
      note.textContent = m.km
        ? 'البنزين مش محسوب لأن سعر اللتر مش مكتوب. اكتبه في الإعدادات وهيتحسب من بكره.'
        : 'مفيش كيلو متسجل النهاردة، فالبنزين مش محسوب. سجّل الكيلو مع الأوردر عشان الرقم يبقى كامل.';
      body.appendChild(note);
    }

    openSheet('sheet-closeout');
  }

  /* ================= actions ================= */


  function startDay() {
  if (state.day) return;
  openDay(state);
  saveState();
  renderAll();
  toast('يومك بدأ');
  }

  function endDay(otherCost, km) {
  if (!state.day) return null;
  const key = closeDay(state, otherCost, km);
  saveState();
  return key;
  }

  function switchView(name) {
    currentView = name;
    ['today', 'history', 'deductions', 'fuel'].forEach((view) => {
      $('view-' + view).hidden = view !== name;
    });
    document.querySelectorAll('.tab').forEach((tab) => {
      const active = tab.getAttribute('data-view') === name;
      tab.classList.toggle('is-active', active);
      if (active) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
    if (name === 'history') renderHistory();
    if (name === 'deductions') renderDeductions();
    if (name === 'fuel') renderFuel();
  }

  function renderAll() {
    renderToday();
    if (currentView === 'history') renderHistory();
    if (currentView === 'deductions') renderDeductions();
    if (currentView === 'fuel') renderFuel();
  }


  function updateOrderSheet() {
    $('collected-field').hidden = payType !== 'cash';
    $('o-collected').placeholder = '0';
    var count = 0;
    if (state.day) {
      count = orders(state.events.filter(function (e) { return dayKey(e.at) === dayKey(state.day.startedAt); })).length;
    }
    $('sheet-order-title').textContent = count
      ? 'أوردر جديد · ' + (count === 1 ? 'واحد النهاردة' : count + ' النهاردة')
      : 'أوردر جديد';
  }

  function wire() {
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (tab) {
      tab.addEventListener('click', function () { switchView(tab.getAttribute('data-view')); });
    });

    /* اليوم */
    $('btn-start-day').addEventListener('click', startDay);
    $('btn-start-day-2').addEventListener('click', startDay);

    $('btn-add-order').addEventListener('click', function () {
      payType = state.last.pay || 'cash';
      setSeg('[data-pay]', 'data-pay', payType);
      $('o-collected').value = '';
      $('o-earn').value = state.last.earn ? String(state.last.earn) : '';
      $('o-tip').value = '';
      $('o-km').value = '';
      $('order-error').hidden = true;
      updateOrderSheet();
      openSheet('sheet-order');
      setTimeout(function () {
        if (payType === 'cash') $('o-collected').focus();
        else $('o-earn').focus();
      }, 70);
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-pay]'), function (b) {
      b.addEventListener('click', function () {
        payType = b.getAttribute('data-pay');
        setSeg('[data-pay]', 'data-pay', payType);
        updateOrderSheet();
        if (payType === 'cash') $('o-collected').focus();
        else $('o-earn').focus();
      });
    });

    $('btn-save-order').addEventListener('click', function () {
      var collected = payType === 'cash' ? parseNum($('o-collected').value) : 0;
      var earn = parseNum($('o-earn').value);
      var tip = parseNum($('o-tip').value);
      var km = parseNum($('o-km').value);
      var err = $('order-error');

      if (payType === 'cash' && !(collected > 0)) {
        err.hidden = false;
        err.textContent = 'العميل دفع كام كاش؟ اكتب المبلغ.';
        $('o-collected').focus();
        return;
      }
      if (!(earn > 0) && !(tip > 0)) {
        err.hidden = false;
        err.textContent = 'حقك في الأوردر كام؟ اكتب الرقم اللي بتاخده.';
        $('o-earn').focus();
        return;
      }
      err.hidden = true;

      state.events.push({
        id: uid(),
        type: 'order',
        at: new Date().toISOString(),
        pay: payType,
        collected: payType === 'cash' ? collected : 0,
        earn: earn > 0 ? earn : 0,
        tip: tip > 0 ? tip : 0,
        km: km > 0 ? km : null
      });
      state.last = { pay: payType, earn: earn > 0 ? earn : state.last.earn };
      saveState();
      renderAll();
      $('o-collected').value = '';
      $('o-tip').value = '';
      $('o-km').value = '';
      $('o-earn').value = state.last.earn ? String(state.last.earn) : '';
      updateOrderSheet();
      toast('اتسجّل');
      if (payType === 'cash') $('o-collected').focus();
      else $('o-earn').focus();
    });

    $('btn-order-done').addEventListener('click', closeSheet);

    $('btn-add-deduction').addEventListener('click', function () {
      dedFrom = 'pay';
      setSeg('[data-from]', 'data-from', dedFrom);
      $('d-amount').value = '';
      $('d-reason').value = '';
      $('deduction-error').hidden = true;
      openSheet('sheet-deduction');
      setTimeout(function () { $('d-amount').focus(); }, 70);
    });

    $('btn-new-deduction').addEventListener('click', function () {
      dedFrom = 'pay';
      setSeg('[data-from]', 'data-from', dedFrom);
      $('d-amount').value = '';
      $('d-reason').value = '';
      $('deduction-error').hidden = true;
      openSheet('sheet-deduction');
      setTimeout(function () { $('d-amount').focus(); }, 70);
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-from]'), function (b) {
      b.addEventListener('click', function () {
        dedFrom = b.getAttribute('data-from');
        setSeg('[data-from]', 'data-from', dedFrom);
      });
    });

    $('btn-save-deduction').addEventListener('click', function () {
      var amount = parseNum($('d-amount').value);
      var reason = $('d-reason').value.trim();
      var err = $('deduction-error');

      if (!(amount > 0)) {
        err.hidden = false;
        err.textContent = 'اتخصم كام؟ اكتب المبلغ.';
        $('d-amount').focus();
        return;
      }
      if (!reason) {
        err.hidden = false;
        err.textContent = 'اكتب السبب. ده أهم حاجة في الخصم.';
        $('d-reason').focus();
        return;
      }
      err.hidden = true;

      state.events.push({
        id: uid(),
        type: 'deduction',
        at: new Date().toISOString(),
        amount: amount,
        reason: reason.slice(0, 200),
        from: dedFrom
      });
      saveState();
      renderAll();
      closeSheet();
      toast('الخصم اتسجّل');
    });

    $('btn-handover').addEventListener('click', function () {
      $('h-amount').value = '';
      $('handover-error').hidden = true;
      openSheet('sheet-handover');
      setTimeout(function () { $('h-amount').focus(); }, 70);
    });

    $('btn-save-handover').addEventListener('click', function () {
      var amount = parseNum($('h-amount').value);
      var err = $('handover-error');
      if (!(amount > 0)) {
        err.hidden = false;
        err.textContent = 'سلّمت كام؟ اكتب المبلغ.';
        return;
      }
      state.events.push({ id: uid(), type: 'handover', at: new Date().toISOString(), amount: amount });
      saveState();
      renderAll();
      closeSheet();
      toast('اتسجّل. الكاش اللي معاك قلّ');
    });

    $('btn-payout').addEventListener('click', function () {
      var due = dueNow(state);
      $('p-amount').value = due > 0 ? String(Math.round(due * 100) / 100) : '';
      $('payout-note').textContent = 'المستحق ليك دلوقتي ' + fmtMoney(due) + ' جنيه. عدّل المبلغ لو استلمت جزء منه.';
      $('payout-error').hidden = true;
      openSheet('sheet-payout');
      setTimeout(function () { $('p-amount').focus(); }, 70);
    });

    $('btn-save-payout').addEventListener('click', function () {
      var amount = parseNum($('p-amount').value);
      var err = $('payout-error');
      if (!(amount > 0)) {
        err.hidden = false;
        err.textContent = 'استلمت كام؟ اكتب المبلغ.';
        return;
      }
      state.events.push({ id: uid(), type: 'payout', at: new Date().toISOString(), amount: amount });
      saveState();
      renderAll();
      closeSheet();
      toast('تمام. المستحق اتخصم');
    });

    $('btn-end-day').addEventListener('click', function () {
      if (!state.day) return;
      openEndDay(state.day.startedAt);
    });

    $('btn-close-overnight').addEventListener('click', function () {
      if (!state.day) return;
      openEndDay(state.day.startedAt);
    });

    function openEndDay(startedAt) {
      var key = dayKey(startedAt);
      var m = dayMetrics(state, key);
      $('endday-summary').textContent = m.count === 0
        ? 'مفيش أوردرات في اليوم ده. لو قفلته هيتحفظ بصفر.'
        : m.count + (m.count === 1 ? ' أوردر · ' : ' أوردر · ') + 'حقك ' + fmtMoney(m.earned) + ' جنيه · كاش معاك ' + fmtMoney(cashInHand(state)) + ' جنيه';
      $('e-other').value = '';
      $('e-km').value = m.km ? String(Math.round(m.km * 10) / 10) : '';
      openSheet('sheet-endday');
    }

    $('btn-confirm-endday').addEventListener('click', function () {
      var other = parseNum($('e-other').value);
      var km = parseNum($('e-km').value);
      var key = endDay(isFinite(other) ? other : 0, isFinite(km) ? km : null);
      renderAll();
      closeSheet();
      if (key) showCloseout(key);
    });

    /* الإعدادات */
    $('btn-settings').addEventListener('click', function () {
      syncSettings();
      $('import-note').hidden = true;
      openSheet('sheet-settings');
    });

    $('btn-set-cap').addEventListener('click', function () {
      syncSettings();
      openSheet('sheet-settings');
      setTimeout(function () { $('s-cap').focus(); }, 80);
    });

    $('btn-edit-cap').addEventListener('click', function () {
      syncSettings();
      openSheet('sheet-settings');
      setTimeout(function () { $('s-cap').focus(); }, 80);
    });

    $('s-cap').addEventListener('input', function () {
      var v = parseNum($('s-cap').value);
      state.settings.walletCap = isFinite(v) && v > 0 ? v : null;
      saveState();
      renderToday();
    });

    $('s-payday').addEventListener('change', function () {
      state.settings.payday = Number($('s-payday').value);
      saveState();
      renderToday();
    });

    $('s-kmpl').addEventListener('input', function () {
      var v = parseNum($('s-kmpl').value);
      state.settings.kmPerL = isFinite(v) && v > 0 ? v : 0;
      saveState();
      renderAll();
    });

    $('s-price').addEventListener('input', function () {
      var v = parseNum($('s-price').value);
      state.settings.fuelPrice = isFinite(v) && v > 0 ? v : null;
      saveState();
      renderAll();
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-vehicle]'), function (b) {
      b.addEventListener('click', function () {
        var presets = { moto: 40, car: 14, tuk: 25 };
        var value = b.getAttribute('data-vehicle');
        state.settings.vehicle = value;
        if (presets[value]) {
          state.settings.kmPerL = presets[value];
          $('s-kmpl').value = String(presets[value]);
        }
        saveState();
        Array.prototype.forEach.call(document.querySelectorAll('[data-vehicle]'), function (x) {
          x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        });
        renderAll();
      });
    });

    $('btn-export').addEventListener('click', exportData);
    var legacyExport = $('btn-legacy-export');
    if (legacyExport) legacyExport.addEventListener('click', exportData);
    $('btn-import').addEventListener('click', function () { $('import-file').click(); });
    $('import-file').addEventListener('change', function (event) {
      var file = event.target.files && event.target.files[0];
      if (file) importData(file);
      event.target.value = '';
    });

    var resetArmed = false, resetTimer = null;
    $('btn-reset').addEventListener('click', function () {
      var btn = $('btn-reset');
      if (!resetArmed) {
        resetArmed = true;
        btn.textContent = 'متأكد؟ اضغط تاني';
        resetTimer = setTimeout(function () {
          resetArmed = false;
          btn.textContent = 'امسح كل حاجة';
        }, 4000);
        return;
      }
      clearTimeout(resetTimer);
      resetArmed = false;
      btn.textContent = 'امسح كل حاجة';
      resetInPlace(state);
      saveState();
      historyView.resetExpanded();
      syncSettings();
      renderAll();
      closeSheet();
      toast('اتمسح كل حاجة');
    });

    /* بنزين */
    Array.prototype.forEach.call(document.querySelectorAll('[role="tab"]'), function (tab) {
      tab.addEventListener('click', function () {
        Array.prototype.forEach.call(document.querySelectorAll('[role="tab"]'), function (t) {
          var on = t === tab;
          t.classList.toggle('is-active', on);
          t.setAttribute('aria-selected', on ? 'true' : 'false');
          var panel = $(t.getAttribute('aria-controls'));
          if (panel) panel.hidden = !on;
        });
      });
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-round]'), function (b) {
      b.addEventListener('click', function () {
        roundTrip = b.getAttribute('data-round') === 'both';
        Array.prototype.forEach.call(document.querySelectorAll('[data-round]'), function (x) {
          var on = x === b;
          x.classList.toggle('is-active', on);
          x.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        renderTrip();
      });
    });

    ['c-km', 'c-extra'].forEach(function (id) {
      if ($(id)) $(id).addEventListener('input', renderTrip);
    });
    ['u-km', 'u-litres'].forEach(function (id) {
      if ($(id)) $(id).addEventListener('input', renderUse);
    });

    $('btn-use-kmpl').addEventListener('click', function () {
      var v = parseNum(this.dataset.kmpl);
      if (!(v > 0)) {
        toast('اكتب الكيلو واللترات الأول');
        return;
      }
      state.settings.kmPerL = Math.round(v * 10) / 10;
      saveState();
      syncSettings();
      renderAll();
      toast('الاستهلاك اتظبط على ' + fmtNum(state.settings.kmPerL, 1) + ' كم/لتر');
    });

    /* sheets */
    $('backdrop').addEventListener('click', closeSheet);
    Array.prototype.forEach.call(document.querySelectorAll('[data-close-sheet]'), function (btn) {
      btn.addEventListener('click', closeSheet);
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && openSheetId) closeSheet();
    });
  }


  wire();
  syncSettings();
  switchView('today');
  renderAll();

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) renderAll();
  });

  return { renderAll, state };
}
