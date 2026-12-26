// Vue Fil : toutes les news, filtres dans l'URL (partageables), recherche plein texte.
import { D, byRecency, within } from "../data.js";
import { h, newsList, nf, plural, setTitle } from "../ui.js";
import { go } from "../app.js";

const TYPES = { presse: "Presse", expert: "Experts", cabinet: "Cabinets", etude: "Études de marché",
  recherche: "Recherche", agregateur: "Agrégateurs (Google News)" };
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
  return out.sort(byRecency);
}

// Titre qui énonce une conclusion sur la sélection courante.
function headline(news, p) {
  if (!news.length) return "Aucune news ne correspond à ces filtres";
  const per = +(p.get("periode") || 30);
  const span = per === 7 ? "cette semaine" : per === 30 ? "sur 30 jours" : "sur la période";
  if (p.get("q")) return `«\u00a0${p.get("q")}\u00a0» : ${plural(news.length, "news", "news")} ${span}`;
  const count = new Map();
  for (const n of news) for (const i of new Set(n.i)) count.set(i, (count.get(i) || 0) + 1);
  const top = [...count].sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (p.get("industrie") || !top.length) {
    const major = news.filter(n => n.imp === 3).length;
    return `${plural(news.length, "news", "news")} ${span}, dont ${plural(major, "majeure", "majeures")}`;
  }
  const names = top.map(([id]) => D.ind.get(id).name);
  const lead = names.length > 1 ? `${names.slice(0, -1).join(", ")} et ${names.at(-1)}` : names[0];
  return `${span[0].toUpperCase() + span.slice(1)}, l'actualité est menée par ${lead}`;
}

export function render(app, { params }) {
  setTitle("Fil");
  const p = new URLSearchParams(params);
  p.delete("keep-scroll");
  const update = (key, val) => {
    if (val) p.set(key, val); else p.delete(key);
    if (key === "groupe") { p.delete("industrie"); p.delete("maillon"); }
    if (key === "industrie") p.delete("maillon");
    p.set("keep-scroll", "1");
    go("fil", "", p);
  };
  const sel = (key, label, options, value) => h("select", { "aria-label": label, onchange: e => update(key, e.target.value) },
    h("option", { value: "" }, label),
    options.map(([v, l]) => h("option", { value: v, selected: v === value }, l)));

  const g = p.get("groupe"), ind = p.get("industrie");
  const indOptions = (g ? D.groups.get(g)?.industries || [] : [...D.ind.keys()])
    .map(id => [id, D.ind.get(id).name]).sort((a, b) => a[1].localeCompare(b[1], "fr"));
  const segOptions = ind ? D.ind.get(ind).segments.map(s => [s.id, s.name]) : [];

  const news = filterNews(p);
  const search = h("input", { type: "search", placeholder: "Rechercher dans le fil…", value: p.get("q") || "",
    "aria-label": "Recherche plein texte" });
  search.addEventListener("change", e => update("q", e.target.value.trim()));

  app.append(
    h("div", { class: "kicker" }, "Fil d'actualité"),
    h("h1", {}, headline(news, p)),
    h("p", { class: "lede" }, "Toutes les news classées, de la plus récente à la plus ancienne. Chaque carte renvoie à l'article original ; ",
      "les résumés et angles conseil apparaissent quand une couche LLM les a produits."),
    h("div", { class: "filters", role: "group", "aria-label": "Filtres" },
      search,
      sel("groupe", "Tous les groupes", [...D.groups.values()].map(x => [x.id, x.name]).sort((a, b) => a[1].localeCompare(b[1], "fr")), g),
      sel("industrie", "Toutes les industries", indOptions, ind),
      ind ? sel("maillon", "Tous les maillons", segOptions, p.get("maillon")) : null,
      sel("theme", "Tous les thèmes", [...D.themes.values()].map(t => [t.id, t.name]), p.get("theme")),
      sel("type", "Toutes les sources", Object.entries(TYPES), p.get("type")),
      sel("periode", "Période", [["7", "7 jours"], ["30", "30 jours"], ["0", "Tout"]], p.get("periode") || "30"),
      sel("importance", "Importance", [["1", "Toutes"], ["2", "À lire et plus"], ["3", "Majeures"]], p.get("importance") || "1"),
      h("span", { class: "count", "aria-live": "polite" }, plural(news.length, "news", "news"))),
    newsList(news, { empty: "Aucune news pour ces critères. Élargissez la période ou retirez un filtre." }),
  );
}
