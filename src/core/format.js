/**
 * Number, date and id formatting.
 *
 * Everything here is pure: no DOM, no storage, no globals. That keeps the
 * formatting rules testable in Node and identical on the phone.
 */

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';
const EXTENDED_ARABIC_INDIC = '۰۱۲۳۴۵۶۷۸۹';

/**
 * Read a number the way a rider types it.
 *
 * Accepts Arabic-Indic digits (٠١٢), Persian digits (۰۱۲), the Arabic decimal
 * separator (٫) and a plain dot. Returns NaN when there is nothing usable, so
 * callers can branch on Number.isFinite instead of catching exceptions.
 */
export function parseNum(text) {
  if (text == null) return NaN;
  const source = String(text);
  let cleaned = '';
  for (const ch of source) {
    const arabic = ARABIC_INDIC.indexOf(ch);
    const persian = EXTENDED_ARABIC_INDIC.indexOf(ch);
    if (arabic > -1) cleaned += String(arabic);
    else if (persian > -1) cleaned += String(persian);
    else if (ch === '٫' || ch === '.') cleaned += '.';
    else if (ch >= '0' && ch <= '9') cleaned += ch;
  }
  if (!cleaned || cleaned === '.') return NaN;
  const value = Number.parseFloat(cleaned);
  return Number.isFinite(value) ? value : NaN;
}

const moneyFormat = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function fmtMoney(value) {
  if (value == null || !Number.isFinite(value)) return '—';
  return moneyFormat.format(value);
}

export function fmtNum(value, digits = 1) {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(value);
}

/** "7:28 م" — the way times read on an Egyptian phone. */
export function fmtTime(iso) {
  const d = new Date(iso);
  const hours = d.getHours();
  const minutes = d.getMinutes();
  const suffix = hours < 12 ? 'ص' : 'م';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${minutes < 10 ? '0' : ''}${minutes} ${suffix}`;
}

let longDate = null;
let shortDate = null;
try {
  longDate = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  shortDate = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short' });
} catch {
  longDate = null;
  shortDate = null;
}

/** "الجمعة، 11 ديسمبر" */
export function fmtDate(iso) {
  const d = new Date(iso);
  if (longDate) return longDate.format(d);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

/** "11 ديسمبر" */
export function fmtShort(iso) {
  const d = new Date(iso);
  if (shortDate) return shortDate.format(d);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

/**
 * The local calendar day of an instant, as "2026-12-11".
 *
 * Deliberately local, not UTC: a shift that ends at 1 AM belongs to the day the
 * rider lived through, and a phone in Cairo is not on UTC.
 */
export function dayKey(iso) {
  const d = new Date(iso);
  const month = `0${d.getMonth() + 1}`.slice(-2);
  const day = `0${d.getDate()}`.slice(-2);
  return `${d.getFullYear()}-${month}-${day}`;
}

/** Short, sortable id for a ledger entry. Collisions are irrelevant at this scale. */
export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
