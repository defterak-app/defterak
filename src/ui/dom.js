/**
 * The small DOM helpers every view shares.
 *
 * Two rules the rest of the app relies on:
 *   - text goes in through textContent, never innerHTML, so a rider's own words
 *     (an order note, a deduction reason) can never become markup;
 *   - sheets are opened and closed through one place, so the backdrop and the
 *     body scroll lock can never get out of step.
 */

export function byId(id) {
  return document.getElementById(id);
}

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

export function addFact(list, label, value) {
  const row = el('div', 'fact');
  row.appendChild(el('dt', null, label));
  row.appendChild(el('dd', null, value));
  list.appendChild(row);
}

/** A short message at the bottom of the screen. */
export function createToast(node, { timeout = 2600 } = {}) {
  let timer = null;
  return function toast(message) {
    node.textContent = message;
    node.hidden = false;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      node.hidden = true;
    }, timeout);
  };
}

/** Bottom sheets: one open at a time, with the backdrop and scroll lock. */
export function createSheets(backdrop) {
  let openId = null;

  function open(id) {
    if (openId) byId(openId).hidden = true;
    openId = id;
    backdrop.hidden = false;
    byId(id).hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function close() {
    if (openId) {
      byId(openId).hidden = true;
      openId = null;
    }
    backdrop.hidden = true;
    document.body.style.overflow = '';
  }

  return { open, close, current: () => openId };
}

/** Toggle a segmented control group to one value. */
export function setSegmented(selector, attribute, value) {
  document.querySelectorAll(selector).forEach((button) => {
    const on = button.getAttribute(attribute) === value;
    button.classList.toggle('is-active', on);
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

/**
 * The one inline icon the app draws in JavaScript: the x that removes an entry.
 * Built with the DOM instead of an HTML string so nothing in this codebase has
 * to use innerHTML.
 */
export function closeIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M6.5 6.5l11 11M17.5 6.5l-11 11');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2');
  path.setAttribute('stroke-linecap', 'round');
  svg.appendChild(path);
  return svg;
}
