// Chargement des données et index en mémoire.
const cache = {};

async function load(name) {
  if (!cache[name]) cache[name] = fetch(`data/${name}.json`).then(r => {
    if (!r.ok) throw new Error(`${name}.json : HTTP ${r.status}`);
    return r.json();
  });
  return cache[name];
}

export const D = { ready: false };

export async function init() {
  const [tax, news, heat] = await Promise.all([load("taxonomy"), load("news"), load("heat")]);
  D.tax = tax;
  D.news = news.items;
  D.generatedAt = news.generated_at;
  D.heat = heat;
  D.ref = new Date(heat.ref + "Z");
  D.groups = new Map(tax.groups.map(g => [g.id, g]));
  D.ind = new Map(tax.industries.map(i => [i.id, i]));
  D.themes = new Map(tax.themes.map(t => [t.id, t]));
  D.seg = new Map();
  for (const i of tax.industries) for (const s of i.segments) D.seg.set(s.id, { ...s, industry: i.id });
  D.byInd = new Map(); D.bySeg = new Map(); D.byTheme = new Map(); D.byActor = new Map();
  const push = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  for (const n of D.news) {
    n.date = new Date(n.d + "Z");
    for (const i of n.i) push(D.byInd, i, n);
    for (const s of n.m) push(D.bySeg, s, n);
    for (const t of n.th) push(D.byTheme, t, n);
    for (const a of n.ac) push(D.byActor, a.toLowerCase(), n);
  }
  D.sources = [...new Set(D.news.flatMap(n => n.s.map(s => s.p)))].sort((a, b) => a.localeCompare(b, "fr"));
  D.ready = true;
}

export const loadAnalyses = () => load("analyses");
export const loadBriefIndex = () => load("briefs/index").catch(() => ({ semaines: [] }));
export async function loadBrief(week, kind, id) {
  const r = await fetch(`data/briefs/${week}/${kind}/${id}.json`);
  return r.ok ? r.json() : null;
}

// Les news les plus récentes d'abord, puis les plus importantes.
export const byRecency = (a, b) => b.date - a.date || b.imp - a.imp;
export const byImportance = (a, b) => b.imp - a.imp || b.s.length - a.s.length || b.date - a.date;

export function within(news, days) {
  if (!days) return news;
  const lim = D.ref.getTime() - days * 864e5;
  return news.filter(n => n.date.getTime() >= lim);
}

export function heatOf(kind, id) {
  return (D.heat[kind] || {})[id] || { n7: 0, n30: 0, h7: 0 };
}

// Niveau de chaleur 0-5 relatif au maximum de la même famille (quantiles simples).
export function heatLevel(value, max) {
  if (!value || !max) return 0;
  const r = value / max;
  return r > .8 ? 5 : r > .55 ? 4 : r > .33 ? 3 : r > .15 ? 2 : 1;
}

// « À la une » : score éditorial (importance, reprise, opération notable ; bourse et people déclassés).
export const byUne = (a, b) => b.u - a.u || b.date - a.date;

// Sélection « à retenir » : une seule version par histoire, pas de bruit, au plus `perInd` news par industrie.
export function pickUne(news, { limit = 5, perInd = 1, noise = false } = {}) {
  const out = [], seen = new Map(), stories = new Set();
  for (const n of news.slice().sort(byUne)) {
    if (!noise && n.nz) continue;
    const story = n.sg || n.id;
    if (stories.has(story)) continue;
    const ind = n.i[0] || "_";
    if ((seen.get(ind) || 0) >= perInd) continue;
    out.push(n); stories.add(story); seen.set(ind, (seen.get(ind) || 0) + 1);
    if (out.length >= limit) break;
  }
  return out;
}

// Évolution par rapport à la semaine précédente, en texte court (« +35 % », « stable », « nouveau »).
export function trend(kind, id) {
  const x = heatOf(kind, id);
  const prev = x.p7 || 0;
  if (x.n7 < 3 && prev < 3) return { text: "—", dir: 0 };
  if (!prev) return { text: "nouveau", dir: 1 };
  const r = Math.round(100 * (x.n7 - prev) / prev);
  if (Math.abs(r) < 10) return { text: "stable", dir: 0 };
  return { text: `${r > 0 ? "+" : "−"}${Math.abs(r)} %`, dir: Math.sign(r) };
}
