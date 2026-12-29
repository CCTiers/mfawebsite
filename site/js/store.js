// Firebase data layer.
//
// The whole list lives in ONE document, catalog/mods:
//   { items: { <modrinthProjectId>: "<JSON string>" }, updatedAt }
// A visitor therefore costs 1 Firestore read, not one read per mod, which
// matters on the free plan. Each entry is a JSON string so Firestore does not
// index every version number. Single entries can still be updated independently.
import { firebaseConfig, FIREBASE_SDK } from './config.js';

export const isConfigured = !Object.values(firebaseConfig).some((v) => !v || v.includes('YOUR_'));
const MAX_BYTES = 950_000; // Firestore documents are capped at 1 MiB

let core, authApi;
const listeners = new Set();
let state = { phase: 'loading', mods: [] };
let raw = {};
let stop = null;

function loadCore() {
  core ??= Promise.all([
    import(`${FIREBASE_SDK}/firebase-app.js`),
    import(`${FIREBASE_SDK}/firebase-firestore.js`),
  ]).then(([appSdk, fs]) => {
    const app = appSdk.initializeApp(firebaseConfig);
    return { app, fs, ref: fs.doc(fs.getFirestore(app), 'catalog', 'mods'), db: fs.getFirestore(app) };
  });
  return core;
}

export function parseMod(id, json) {
  try {
    const m = JSON.parse(json);
    if (!m.slug || !m.title || !['allowed', 'banned'].includes(m.status)) return null;
    return {
      id, slug: String(m.slug), title: String(m.title), description: String(m.description || ''),
      iconUrl: String(m.iconUrl || '').startsWith('https://cdn.modrinth.com/') ? m.iconUrl : '',
      categories: Array.isArray(m.categories) ? m.categories.map(String) : [],
      versions: Array.isArray(m.versions) ? m.versions.map(String) : [],
      status: m.status,
    };
  } catch { return null; }
}

function emit(next) {
  state = next;
  listeners.forEach((fn) => fn(state));
}

async function start() {
  if (!isConfigured) return emit({ phase: 'unconfigured', mods: [] });
  try {
    const { fs, ref } = await loadCore();
    stop = fs.onSnapshot(ref, (snap) => {
      // A first, empty answer from the local cache only means we are offline.
      if (!snap.exists() && snap.metadata.fromCache) return emit({ phase: 'error', mods: [] });
      raw = snap.data()?.items || {};
      const mods = Object.entries(raw).map(([id, json]) => parseMod(id, json)).filter(Boolean)
        .sort((a, b) => a.title.localeCompare(b.title));
      emit({ phase: 'ready', mods });
    }, (err) => {
      console.error(err);
      stop = null;
      emit({ phase: 'error', mods: [] });
    });
  } catch (err) {
    console.error(err);
    core = undefined;
    emit({ phase: 'error', mods: [] });
  }
}

let started = false;
export function subscribe(fn) {
  listeners.add(fn);
  fn(state);
  if (!started || (state.phase === 'error' && !stop)) { started = true; start(); }
  return () => listeners.delete(fn);
}

export async function saveMods(mods) {
  const { fs, ref } = await loadCore();
  const items = {};
  for (const { id, ...rest } of mods) items[id] = JSON.stringify(rest);
  const size = new TextEncoder().encode(JSON.stringify({ ...raw, ...items })).length;
  if (size > MAX_BYTES) throw new Error('The list is full (Firestore 1 MB document limit). Remove unused mods first.');
  await fs.setDoc(ref, { items, updatedAt: fs.serverTimestamp() }, { merge: true });
}

export async function removeMod(id) {
  const { fs, ref } = await loadCore();
  await fs.updateDoc(ref, new fs.FieldPath('items', id), fs.deleteField(), 'updatedAt', fs.serverTimestamp());
}

// Authentication is only downloaded when someone opens the dashboard.
export async function loadAuth() {
  authApi ??= Promise.all([loadCore(), import(`${FIREBASE_SDK}/firebase-auth.js`)]).then(([{ app, fs, db }, a]) => {
    const auth = a.getAuth(app);
    return {
      onChange: (fn) => a.onAuthStateChanged(auth, fn),
      signIn: (email, password) => a.signInWithEmailAndPassword(auth, email, password),
      signOut: () => a.signOut(auth),
      // Only for choosing which screen to show. firestore.rules does the enforcing.
      isAdmin: async (uid) => (await fs.getDoc(fs.doc(db, 'admins', uid))).exists(),
    };
  }).catch((err) => { authApi = undefined; throw err; });
  return authApi;
}
