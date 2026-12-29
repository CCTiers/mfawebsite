// Official Modrinth API (public GET endpoints, no key needed).
// Docs: https://docs.modrinth.com/api/
const API = 'https://api.modrinth.com/v2';
const RELEASE = /^\d+\.\d+(\.\d+)?$/; // drops snapshots and pre-releases

async function get(path, signal) {
  const res = await fetch(API + path, { signal });
  if (res.status === 429) throw new Error('Modrinth rate limit reached. Wait a minute and try again.');
  if (res.status === 404) throw new Error('That project was not found on Modrinth.');
  if (!res.ok) throw new Error(`Modrinth request failed (${res.status}).`);
  return res.json();
}

export const projectUrl = (slug) => `https://modrinth.com/mod/${encodeURIComponent(slug)}`;

export function toMod(p) {
  return {
    id: p.id,
    slug: p.slug,
    title: String(p.title || p.slug).slice(0, 120),
    description: String(p.description || '').slice(0, 300),
    iconUrl: p.icon_url || '',
    categories: (p.categories || []).slice(0, 8),
    versions: (p.game_versions || []).filter((v) => RELEASE.test(v)),
  };
}

// Accepts a name, or a pasted modrinth.com project link.
export async function searchMods(input, signal) {
  const link = input.match(/modrinth\.com\/(?:mod|plugin|datapack|project)\/([\w!@$()`.+,"\-']+)/i);
  if (link) {
    const p = await get(`/project/${encodeURIComponent(link[1])}`, signal);
    return [{ project_id: p.id, slug: p.slug, title: p.title, description: p.description, icon_url: p.icon_url, downloads: p.downloads }];
  }
  const params = new URLSearchParams({ query: input, limit: '12', facets: JSON.stringify([['project_type:mod']]) });
  return (await get(`/search?${params}`, signal)).hits;
}

export async function getMod(id) {
  return toMod(await get(`/project/${encodeURIComponent(id)}`));
}

export async function getMods(ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += 80) {
    const params = new URLSearchParams({ ids: JSON.stringify(ids.slice(i, i + 80)) });
    out.push(...(await get(`/projects?${params}`)).map(toMod));
  }
  return out;
}
