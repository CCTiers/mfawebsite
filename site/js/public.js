import { el, icon, badge, label, compareVersions, versionSummary, empty, spinner, fillSelect } from './ui.js';
import { subscribe } from './store.js';
import { projectUrl } from './modrinth.js';
import { siteConfig } from './config.js';

const HEADINGS = {
  all: ['Is your mod allowed?', 'Search the official CCTiers list before your next test.'],
  allowed: ['Allowed Mods', 'Mods officially permitted in CCTiers testing.'],
  banned: ['Banned Mods', 'Mods that are not permitted in CCTiers testing.'],
};

export function card(mod) {
  return el('article', { class: `card ${mod.status}` },
    el('div', { class: 'card-head' }, icon(mod.iconUrl, mod.title),
      el('div', { class: 'card-title' }, el('h3', {}, mod.title), badge(mod.status))),
    el('p', { class: 'card-desc' }, mod.description || 'No description on Modrinth.'),
    mod.categories.length ? el('ul', { class: 'tags' }, mod.categories.slice(0, 3).map((c) => el('li', {}, label(c)))) : null,
    el('p', { class: 'versions', title: mod.versions.join(', ') }, el('span', {}, 'Minecraft '), versionSummary(mod.versions)),
    el('a', { class: 'btn ghost', href: projectUrl(mod.slug), target: '_blank', rel: 'noopener noreferrer',
      'aria-label': `View ${mod.title} on Modrinth (opens in a new tab)` }, 'View on Modrinth'));
}

export function renderPublic(root, route, params) {
  let data = { phase: 'loading', mods: [] };
  const [title, sub] = HEADINGS[route];

  const search = el('input', { type: 'search', id: 'q', placeholder: 'Search mods by name', value: params.get('q') || '', autocomplete: 'off', 'aria-label': 'Search mods by name' });
  const category = el('select', { 'aria-label': 'Category' });
  const version = el('select', { 'aria-label': 'Minecraft version' });
  fillSelect(category, [], 'All categories');
  fillSelect(version, [], 'All versions');
  for (const [select, key] of [[category, 'c'], [version, 'v']]) {
    const preset = params.get(key);
    if (preset) { select.append(el('option', { value: preset }, preset)); select.value = preset; }
  }
  const summary = el('p', { class: 'summary', 'aria-live': 'polite' });
  const results = el('div');

  root.replaceChildren(
    el('section', { class: `hero ${route}` },
      el('h1', {}, title), el('p', {}, sub),
      el('div', { class: 'filters' }, search, category, version),
      el('p', { class: 'note' }, siteConfig.unlistedNotice)),
    summary, results);

  // Keep filters in the address so a result can be shared as a link.
  function syncUrl() {
    const q = new URLSearchParams();
    if (search.value.trim()) q.set('q', search.value.trim());
    if (category.value) q.set('c', category.value);
    if (version.value) q.set('v', version.value);
    const query = q.toString() ? `?${q}` : '';
    history.replaceState(null, '', `#/${route === 'all' ? '' : route}${query}`);
  }

  function clear() {
    search.value = ''; category.value = ''; version.value = '';
    syncUrl(); draw();
  }

  function draw() {
    if (data.phase === 'loading') { summary.textContent = ''; return results.replaceChildren(spinner('Loading mods')); }
    if (data.phase === 'unconfigured') return results.replaceChildren(empty('Connect Firebase to finish setup', 'Add your Firebase web config in js/config.js. The README lists each step.'));
    if (data.phase === 'error') return results.replaceChildren(empty('The mod list could not be loaded', 'Check your connection and reload the page. Ad blockers can also block Firebase.',
      el('button', { class: 'btn', onclick: () => location.reload() }, 'Reload page')));

    const term = search.value.trim().toLowerCase();
    const matches = data.mods.filter((m) =>
      (!term || m.title.toLowerCase().includes(term) || m.slug.includes(term)) &&
      (!category.value || m.categories.includes(category.value)) &&
      (!version.value || m.versions.includes(version.value)));
    const shown = route === 'all' ? matches : matches.filter((m) => m.status === route);
    const other = route === 'allowed' ? 'banned' : 'allowed';
    const elsewhere = route === 'all' ? 0 : matches.length - shown.length;

    summary.replaceChildren(`${shown.length} ${shown.length === 1 ? 'mod' : 'mods'}`);
    if (term && elsewhere) {
      summary.append(el('a', { class: `elsewhere ${other}`, href: `#/${other}?q=${encodeURIComponent(search.value.trim())}` },
        `${elsewhere} matching ${elsewhere === 1 ? 'mod is' : 'mods are'} ${other}. Show ${elsewhere === 1 ? 'it' : 'them'}`));
    }

    if (shown.length) return results.replaceChildren(el('div', { class: 'grid' }, shown.map(card)));
    if (!data.mods.length) return results.replaceChildren(empty('No mods listed yet', 'CCTiers staff have not published any mods. Check back soon.'));
    const filtered = term || category.value || version.value;
    results.replaceChildren(empty(
      filtered ? 'No matching mods' : `No ${route} mods yet`,
      filtered ? siteConfig.unlistedNotice : 'Nothing has been added to this list.',
      filtered ? el('button', { class: 'btn', onclick: clear }, 'Clear filters') : null));
  }

  search.addEventListener('input', () => { syncUrl(); draw(); });
  category.addEventListener('change', () => { syncUrl(); draw(); });
  version.addEventListener('change', () => { syncUrl(); draw(); });

  return subscribe((next) => {
    data = next;
    if (next.phase === 'ready') {
      fillSelect(category, [...new Set(next.mods.flatMap((m) => m.categories))].sort(), 'All categories', label);
      fillSelect(version, [...new Set(next.mods.flatMap((m) => m.versions))].sort(compareVersions).reverse(), 'All versions');
    }
    draw();
  });
}
