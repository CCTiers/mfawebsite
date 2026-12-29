import { el, icon, badge, label, versionSummary, empty, spinner, toast, fillSelect } from './ui.js';
import { subscribe, saveMods, removeMod, loadAuth, isConfigured } from './store.js';
import { searchMods, getMod, getMods, projectUrl } from './modrinth.js';

const explain = (err) =>
  err?.code === 'permission-denied'
    ? 'Firestore refused the change. Check that the rules are published and your admins/{UID} document exists.'
    : err?.message || 'Something went wrong.';

export function renderAdmin(root) {
  let cleanup = () => {};
  let stopAuth = () => {};
  let alive = true;

  if (!isConfigured) {
    root.replaceChildren(empty('Connect Firebase to use the dashboard', 'Add your Firebase web config in js/config.js. The README lists each step.'));
    return () => {};
  }
  root.replaceChildren(spinner('Checking your sign-in'));

  loadAuth().then((auth) => {
    if (!alive) return;
    let turn = 0;
    stopAuth = auth.onChange(async (user) => {
      const mine = ++turn;
      cleanup(); cleanup = () => {};
      if (!user) return root.replaceChildren(loginForm(auth));
      root.replaceChildren(spinner('Checking admin access'));
      try {
        const ok = await auth.isAdmin(user.uid);
        if (!alive || mine !== turn) return;
        if (!ok) {
          return root.replaceChildren(empty('This account is not an admin',
            `To grant access, create a document in the "admins" collection with this ID: ${user.uid}`,
            el('button', { class: 'btn', onclick: () => auth.signOut() }, 'Sign out')));
        }
        cleanup = dashboard(root, auth, user);
      } catch (err) {
        if (alive && mine === turn) root.replaceChildren(empty('Admin access could not be checked', explain(err),
          el('button', { class: 'btn', onclick: () => auth.signOut() }, 'Sign out')));
      }
    });
  }).catch((err) => {
    console.error(err);
    if (alive) root.replaceChildren(empty('Sign-in could not be loaded', 'Check your connection and reload the page.'));
  });

  return () => { alive = false; stopAuth(); cleanup(); };
}

function loginForm(auth) {
  const email = el('input', { type: 'email', id: 'email', required: true, autocomplete: 'username' });
  const password = el('input', { type: 'password', id: 'password', required: true, autocomplete: 'current-password' });
  const error = el('p', { class: 'form-error', role: 'alert' });
  const button = el('button', { class: 'btn primary', type: 'submit' }, 'Sign in');
  return el('form', { class: 'login', onsubmit: async (e) => {
    e.preventDefault();
    error.textContent = '';
    button.disabled = true;
    try { await auth.signIn(email.value.trim(), password.value); }
    catch (err) {
      error.textContent = err.code === 'auth/too-many-requests' ? 'Too many attempts. Try again later.'
        : err.code === 'auth/network-request-failed' ? 'No connection to Firebase.'
        : 'Email or password is incorrect.';
      button.disabled = false;
    }
  } },
    el('h1', {}, 'Staff sign in'),
    el('label', { for: 'email' }, 'Email'), email,
    el('label', { for: 'password' }, 'Password'), password,
    error, button);
}

function dashboard(root, auth, user) {
  let data = { phase: 'loading', mods: [] };
  let hits = [];
  let timer, controller;
  const busy = new Set();

  async function run(id, task, done) {
    if (busy.has(id)) return;
    busy.add(id); drawAll();
    try { await task(); toast(done); }
    catch (err) { console.error(err); toast(explain(err), 'error'); }
    finally { busy.delete(id); drawAll(); }
  }

  const find = (id) => data.mods.find((m) => m.id === id);

  const add = (hit, status) => run(hit.project_id, async () => {
    const mod = await getMod(hit.project_id);
    await saveMods([{ ...mod, status }]);
  }, `${hit.title} added as ${status}`);

  const setStatus = (mod, status) => mod.status !== status &&
    run(mod.id, () => saveMods([{ ...(find(mod.id) || mod), status }]), `${mod.title} is now ${status}`);

  const remove = (mod) => {
    if (confirm(`Remove ${mod.title} from the website?`)) run(mod.id, () => removeMod(mod.id), `${mod.title} removed`);
  };

  // Add mods
  const query = el('input', { type: 'search', placeholder: 'Mod name or Modrinth link', 'aria-label': 'Search Modrinth', autocomplete: 'off' });
  const found = el('div', { class: 'rows' });
  let note = 'Type at least 2 characters to search Modrinth.';

  function drawFound() {
    if (!hits.length) return found.replaceChildren(el('p', { class: 'hint' }, note));
    found.replaceChildren(...hits.map((hit) => {
      const existing = find(hit.project_id);
      const disabled = busy.has(hit.project_id) || data.phase !== 'ready';
      const choose = (status) => el('button', { class: `btn small ${status}`, disabled, onclick: () => add(hit, status) }, status === 'allowed' ? 'Add as allowed' : 'Add as banned');
      return el('div', { class: 'row' }, icon(hit.icon_url, hit.title),
        el('div', { class: 'row-main' },
          el('h3', {}, el('a', { href: projectUrl(hit.slug), target: '_blank', rel: 'noopener noreferrer' }, hit.title)),
          el('p', {}, hit.description),
          el('small', {}, `${Number(hit.downloads || 0).toLocaleString('en')} downloads`)),
        el('div', { class: 'row-actions' }, existing
          ? [el('span', { class: 'hint' }, 'On your list'), badge(existing.status)]
          : [choose('allowed'), choose('banned')]));
    }));
  }

  query.addEventListener('input', () => {
    clearTimeout(timer);
    controller?.abort();
    const text = query.value.trim();
    hits = [];
    if (text.length < 2) { note = 'Type at least 2 characters to search Modrinth.'; return drawFound(); }
    note = 'Searching Modrinth…'; drawFound();
    timer = setTimeout(async () => {
      controller = new AbortController();
      try {
        hits = await searchMods(text, controller.signal);
        note = 'No mods found on Modrinth.';
      } catch (err) {
        if (err.name === 'AbortError') return;
        note = err.message === 'Failed to fetch' ? 'Modrinth could not be reached.' : err.message;
      }
      drawFound();
    }, 350);
  });

  // Manage mods
  const filter = el('input', { type: 'search', placeholder: 'Search your list', 'aria-label': 'Search your list' });
  const statusFilter = el('select', { 'aria-label': 'Status' },
    el('option', { value: '' }, 'All statuses'), el('option', { value: 'allowed' }, 'Allowed'), el('option', { value: 'banned' }, 'Banned'));
  const categoryFilter = el('select', { 'aria-label': 'Category' });
  fillSelect(categoryFilter, [], 'All categories');
  const list = el('div', { class: 'rows' });
  const counts = el('p', { class: 'summary' });
  const refresh = el('button', { class: 'btn', onclick: () => run('refresh', async () => {
    const fresh = await getMods(data.mods.map((m) => m.id));
    // Merge onto the latest list so status changes and removals are respected.
    const merged = fresh.flatMap((f) => { const cur = find(f.id); return cur ? [{ ...f, status: cur.status }] : []; });
    if (merged.length) await saveMods(merged);
  }, 'Mod details updated from Modrinth') }, 'Refresh details from Modrinth');

  function drawList() {
    refresh.disabled = busy.has('refresh') || !data.mods.length;
    if (data.phase === 'loading') return list.replaceChildren(spinner('Loading your list'));
    if (data.phase !== 'ready') return list.replaceChildren(empty('Your list could not be loaded', 'Check the Firestore rules and your connection, then reload.'));
    const banned = data.mods.filter((m) => m.status === 'banned').length;
    counts.textContent = `${data.mods.length} mods: ${data.mods.length - banned} allowed, ${banned} banned`;
    const term = filter.value.trim().toLowerCase();
    const shown = data.mods.filter((m) =>
      (!term || m.title.toLowerCase().includes(term)) &&
      (!statusFilter.value || m.status === statusFilter.value) &&
      (!categoryFilter.value || m.categories.includes(categoryFilter.value)));
    if (!shown.length) return list.replaceChildren(el('p', { class: 'hint' }, data.mods.length ? 'No mods match these filters.' : 'Your list is empty. Add a mod from the Modrinth search.'));
    list.replaceChildren(...shown.map((mod) => {
      const disabled = busy.has(mod.id);
      const toggle = (status) => el('button', { class: `seg ${status}`, disabled, 'aria-pressed': String(mod.status === status), onclick: () => setStatus(mod, status) }, label(status));
      return el('div', { class: 'row' }, icon(mod.iconUrl, mod.title),
        el('div', { class: 'row-main' }, el('h3', {}, mod.title), el('small', {}, versionSummary(mod.versions))),
        el('div', { class: 'row-actions' },
          el('div', { class: 'segmented', role: 'group', 'aria-label': `Status of ${mod.title}` }, toggle('allowed'), toggle('banned')),
          el('button', { class: 'btn small ghost', disabled, onclick: () => remove(mod), 'aria-label': `Remove ${mod.title}` }, 'Remove')));
    }));
  }

  function drawAll() { drawFound(); drawList(); }
  filter.addEventListener('input', drawList);
  statusFilter.addEventListener('change', drawList);
  categoryFilter.addEventListener('change', drawList);

  root.replaceChildren(
    el('div', { class: 'dash-head' },
      el('div', {}, el('h1', {}, 'Mod dashboard'), el('p', {}, `Signed in as ${user.email}`)),
      el('button', { class: 'btn', onclick: () => auth.signOut() }, 'Sign out')),
    el('div', { class: 'dash' },
      el('section', { class: 'panel' }, el('h2', {}, 'Add mods'), query, found),
      el('section', { class: 'panel' }, el('h2', {}, 'Manage mods'),
        el('div', { class: 'filters compact' }, filter, statusFilter, categoryFilter),
        el('div', { class: 'list-bar' }, counts, refresh), list)));

  const unsubscribe = subscribe((next) => {
    data = next;
    fillSelect(categoryFilter, [...new Set(next.mods.flatMap((m) => m.categories))].sort(), 'All categories', label);
    drawAll();
  });

  return () => { unsubscribe(); clearTimeout(timer); controller?.abort(); };
}
