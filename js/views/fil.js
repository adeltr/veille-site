// Vue Fil : toutes les news, filtres dans l'URL (partageables), recherche plein texte.
import { D, byRecency, byUne, within } from "../data.js";
import { h, newsList, plural, setTitle } from "../ui.js";
import { go } from "../app.js";

const TYPES = { presse: "Presse", expert: "Experts", cabinet: "Cabinets de conseil", etude: "Études de marché",
  recherche: "Recherche", agregateur: "Google News" };
const norm = s => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function filterNews(p) {
  let out = within(D.news, +(p.get("periode") || 30));
  const g = p.get("groupe"), i = p.get("industrie"), m = p.get("maillon"), t = p.get("theme");
  const ty = p.get("type"), imp = +(p.get("importance") || 1), q = norm(p.get("q"));
  if (g) { const inds = new Set(D.groups.get(g)?.industries || []); out = out.filter(n => n.i.some(x => inds.has(x))); }
  if (i) out = out.filter(n => n.i.includes(i));
  if (m) out = out.filter(n => n.m.includes(m));
  if (t) out = out.filter(n => n.th.includes(t));
  if (ty) out = out.filter(n => n.s.some(s => s.y === ty));
  if (imp > 1) out = out.filter(n => n.imp >= imp);
  if (q) {
    const words = q.split(/\s+/).filter(Boolean);
    out = out.filter(n => {
      const hay = norm([n.t, n.r, n.a, n.e, n.ac.join(" "), n.s.map(s => s.p).join(" "),
        n.i.map(x => D.ind.get(x)?.name).join(" ")].join(" "));
      return words.every(w => hay.includes(w));
    });
  }
  if ((p.get("tri") || "une") === "une") {
    // Une seule version par histoire, le meilleur titre en premier.
    const seen = new Set();
    return out.sort(byUne).filter(n => { const k = n.sg || n.id; if (seen.has(k)) return false; seen.add(k); return true; });
  }
  return out.sort(byRecency);
}

function headline(news, p) {
  if (!news.length) return "Aucune news ne correspond à ces filtres";
  const per = +(p.get("periode") || 30);
  const span = per === 7 ? "cette semaine" : per === 30 ? "sur 30 jours" : "sur la période";
  if (p.get("q")) return `«\u00a0${p.get("q")}\u00a0» : ${plural(news.length, "news", "news")} ${span}`;
  const ind = p.get("industrie") && D.ind.get(p.get("industrie"));
  if (ind) return `${ind.name} : ${plural(news.length, "news", "news")} ${span}`;
  const count = new Map();
  for (const n of news) for (const i of new Set(n.i)) count.set(i, (count.get(i) || 0) + 1);
  const top = [...count].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => D.ind.get(id).name);
  if (!top.length) return `${plural(news.length, "news", "news")} ${span}`;
  const lead = top.length > 1 ? `${top.slice(0, -1).join(", ")} et ${top.at(-1)}` : top[0];
  return `${span[0].toUpperCase() + span.slice(1)}, ${lead} font le plus parler`;
}

// Bouton segmenté (un seul choix) : plus lisible qu'une liste déroulante pour 2 ou 3 options.
function seg(label, key, options, value, update) {
  return h("div", { class: "seg", role: "radiogroup", "aria-label": label },
    options.map(([v, l]) => h("button", { type: "button", role: "radio", "aria-checked": String(v === value),
      onclick: () => update(key, v) }, l)));
}

export function render(app, { params }) {
  setTitle("Fil");
  const p = new URLSearchParams(params);
  p.delete("keep-scroll");
  const update = (key, val) => {
    if (val) p.set(key, val); else p.delete(key);
    if (key === "groupe") { p.delete("industrie"); p.delete("maillon"); }
    if (key === "industrie") { p.delete("maillon"); p.delete("groupe"); }
    p.set("keep-scroll", "1");
    go("fil", "", p);
  };
  const sel = (key, label, options, value) => h("label", { class: "field" }, h("span", {}, label),
    h("select", { onchange: e => update(key, e.target.value) },
      h("option", { value: "" }, "Tous"), options.map(([v, l]) => h("option", { value: v, selected: v === value }, l))));

  const ind = p.get("industrie");
  const indSelect = h("label", { class: "field" }, h("span", {}, "Industrie"),
    h("select", { onchange: e => update("industrie", e.target.value) },
      h("option", { value: "" }, "Toutes"),
      [...D.groups.values()].sort((a, b) => a.name.localeCompare(b.name, "fr")).map(g => h("optgroup", { label: g.name },
        g.industries.map(id => D.ind.get(id)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, "fr"))
          .map(i => h("option", { value: i.id, selected: i.id === ind }, i.name))))));

  const news = filterNews(p);
  const search = h("input", { type: "search", placeholder: "Rechercher : entreprise, sujet, source…", value: p.get("q") || "",
    "aria-label": "Recherche plein texte" });
  search.addEventListener("change", e => update("q", e.target.value.trim()));

  // Filtres actifs, retirables d'un clic.
  const active = [];
  const add = (key, text) => active.push(h("button", { class: "chip active", type: "button", onclick: () => update(key, ""),
    "aria-label": `Retirer le filtre ${text}` }, text, h("span", { "aria-hidden": "true" }, "×")));
  if (p.get("q")) add("q", `«\u00a0${p.get("q")}\u00a0»`);
  if (p.get("groupe")) add("groupe", D.groups.get(p.get("groupe"))?.name || p.get("groupe"));
  if (ind) add("industrie", D.ind.get(ind)?.name || ind);
  if (p.get("maillon")) add("maillon", D.seg.get(p.get("maillon"))?.name || p.get("maillon"));
  if (p.get("theme")) add("theme", D.themes.get(p.get("theme"))?.name || p.get("theme"));
  if (p.get("type")) add("type", TYPES[p.get("type")] || p.get("type"));

  const nMore = ["theme", "type", "maillon"].filter(k => p.get(k)).length;
  const more = h("details", { class: "more-filters" },
    h("summary", {}, nMore ? `Plus de filtres (${nMore})` : "Plus de filtres"),
    h("div", { class: "filters" },
      ind ? sel("maillon", "Maillon", D.ind.get(ind).segments.map(s => [s.id, s.name]), p.get("maillon")) : null,
      sel("theme", "Thème", [...D.themes.values()].map(t => [t.id, t.name]), p.get("theme")),
      sel("type", "Type de source", Object.entries(TYPES), p.get("type"))));
  if (nMore) more.open = true;

  const mainFilters = h("div", { class: "toolbar" },
    indSelect,
    seg("Période", "periode", [["7", "7 jours"], ["30", "30 jours"]], p.get("periode") || "30", update),
    seg("Importance", "importance", [["1", "Toutes"], ["3", "Majeures"]], p.get("importance") === "3" ? "3" : "1", update));
  // Sur téléphone, les filtres se replient sous un bouton pour que les news apparaissent tout de suite.
  const narrow = matchMedia("(max-width: 640px)").matches;
  const nSet = ["industrie", "groupe", "theme", "type", "maillon"].filter(k => p.get(k)).length
    + (p.get("periode") === "7") + (p.get("importance") === "3");
  let filtersBlock;
  if (narrow) {
    filtersBlock = h("details", { class: "mobile-filters" },
      h("summary", { class: "btn" }, nSet ? `Filtres (${nSet})` : "Filtres"), mainFilters, more);
  } else {
    filtersBlock = h("div", {}, mainFilters, more);
  }

  app.append(
    h("h1", {}, headline(news, p)),
    h("div", { class: "toolbar" },
      search,
      seg("Tri", "tri", [["une", "Les plus importantes"], ["recent", "Les plus récentes"]], p.get("tri") || "une", update)),
    filtersBlock,
    h("div", { class: "result-bar", "aria-live": "polite" },
      h("span", { class: "count" }, plural(news.length, "news", "news")),
      active),
    newsList(news, { showImp: (p.get("tri") || "une") === "recent", empty: "Aucune news pour ces critères. Élargissez la période ou retirez un filtre." }),
  );
}
