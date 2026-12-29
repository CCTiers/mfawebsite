// DOM helpers. All external text goes through textContent, never innerHTML.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'value') node.value = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

export function icon(url, title) {
  const slot = el('span', { class: 'slot' });
  const letter = () => el('span', { class: 'slot-letter', 'aria-hidden': 'true' }, (title || '?').charAt(0).toUpperCase());
  if (!url) { slot.append(letter()); return slot; }
  const img = el('img', { src: url, alt: '', loading: 'lazy', width: 48, height: 48 });
  img.addEventListener('error', () => img.replaceWith(letter()));
  slot.append(img);
  return slot;
}

export const badge = (status) =>
  el('span', { class: `badge ${status}` }, status === 'allowed' ? '✓ Allowed' : '✕ Banned');

export const label = (slug) => slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

export function compareVersions(a, b) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (x[i] || 0) - (y[i] || 0);
    if (diff) return diff;
  }
  return 0;
}

export function versionSummary(versions) {
  if (!versions.length) return 'Versions not listed';
  const newest = [...versions].sort(compareVersions).reverse();
  const shown = newest.slice(0, 3).join(', ');
  return newest.length > 3 ? `${shown} and ${newest.length - 3} older` : shown;
}

export function empty(title, text, action) {
  return el('div', { class: 'empty' }, el('h2', {}, title), el('p', {}, text), action);
}

export const spinner = (text) =>
  el('div', { class: 'loading' }, el('span', { class: 'blocks', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')), el('p', {}, text));

export function toast(message, kind = 'ok') {
  const node = el('div', { class: `toast ${kind}` }, message);
  document.getElementById('toasts').append(node);
  setTimeout(() => node.remove(), kind === 'error' ? 7000 : 3500);
}

export function fillSelect(select, values, allLabel, format = (v) => v) {
  const current = select.value;
  const list = current && !values.includes(current) ? [current, ...values] : values;
  select.replaceChildren(el('option', { value: '' }, allLabel), ...list.map((v) => el('option', { value: v }, format(v))));
  select.value = current;
}
