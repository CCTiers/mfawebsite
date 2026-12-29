// Hash routing, so every URL works on GitHub Pages without server rewrites.
import { renderPublic } from './public.js';
import { subscribe } from './store.js';

const root = document.getElementById('main');
const links = [...document.querySelectorAll('[data-route]')];
let dispose = () => {};
let turn = 0;

async function route() {
  const [path, search = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const name = ['allowed', 'banned', 'admin'].includes(path) ? path : 'all';
  const mine = ++turn;
  dispose(); dispose = () => {};
  links.forEach((a) => (a.dataset.route === name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  document.title = `CCTiers – ${{ all: 'Allowed Mods', allowed: 'Allowed Mods', banned: 'Banned Mods', admin: 'Dashboard' }[name]}`;

  if (name === 'admin') {
    const { renderAdmin } = await import('./admin.js');
    if (mine === turn) dispose = renderAdmin(root);
  } else {
    dispose = renderPublic(root, name, new URLSearchParams(search));
  }
}

// The skip link must not change the hash, which is the route.
document.querySelector('.skip').addEventListener('click', (e) => { e.preventDefault(); root.focus(); });

window.addEventListener('hashchange', () => { route(); window.scrollTo(0, 0); });
route();

// Live totals beside the navigation links.
subscribe(({ phase, mods }) => {
  if (phase !== 'ready') return;
  for (const a of links) {
    const n = a.dataset.route === 'all' ? mods.length : mods.filter((m) => m.status === a.dataset.route).length;
    let tag = a.querySelector('b');
    if (!tag) { tag = document.createElement('b'); a.append(tag); }
    tag.textContent = n;
  }
});
