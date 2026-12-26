// Vue Thème : index des 12 thèmes, puis une fiche par thème (industries classées par intensité, news associées).
import { D, byRecency, heatOf, within } from "../data.js";
import { h, indLink, newsList, nf, plural, setTitle } from "../ui.js";

// Intensité d'une industrie pour un thème : lien structurel (tendances, analyses) + actualité du thème sur 30 jours.
function intensities(theme) {
  const news30 = within(D.byTheme.get(theme.id) || [], 30);
  const inNews = new Map();
  for (const n of news30) for (const i of n.i) inNews.set(i, (inNews.get(i) || 0) + 1);
  const ids = new Set([...theme.industries.map(x => x.id), ...inNews.keys()]);
  const structural = new Map(theme.industries.map(x => [x.id, x.score]));
  return [...ids].filter(id => D.ind.has(id)).map(id => ({
    id, structural: structural.get(id) || 0, news: inNews.get(id) || 0,
    score: (structural.get(id) || 0) + 2 * (inNews.get(id) || 0),
  })).sort((a, b) => b.score - a.score);
}

function index(app) {
  setTitle("Thèmes");
  const rows = [...D.themes.values()].map(t => ({ t, x: heatOf("theme", t.id) })).sort((a, b) => b.x.h7 - a.x.h7);
  const max = Math.max(1, rows[0].x.h7);
  app.append(
    h("div", { class: "kicker" }, "Thèmes transversaux"),
    h("h1", {}, `${rows[0].t.name} domine l'actualité transversale cette semaine, devant ${rows[1].t.name}`),
    h("p", { class: "lede" }, "Douze tendances qui traversent les industries. Chaque thème relie les industries qui y sont exposées par leurs tendances ",
      "(guides CaseCoach, analyses Umbrex) et par l'actualité."),
    h("div", { class: "grid grid-2", style: "margin-top:20px" }, rows.map(({ t, x }) => {
      const top = intensities(t).slice(0, 3);
      return h("a", { class: "panel", href: `#/theme/${t.id}`, style: "text-decoration:none;display:block" },
        h("h3", {}, t.name),
        h("div", { class: "hot-row", style: "grid-template-columns:minmax(0,1fr) 40px" },
          h("div", { class: "bar", style: `width:${Math.max(3, 100 * x.h7 / max)}%` }),
          h("span", { class: "num muted" }, nf.format(x.n7))),
        h("p", { class: "muted", style: "margin:8px 0 0;font-size:13.5px" },
          `${plural(x.n7, "news", "news")} en 7 jours · surtout ${top.map(r => D.ind.get(r.id).name).join(", ") || "—"}`));
    })));
}

function detail(app, theme, params) {
  setTitle(theme.name);
  const rows = intensities(theme);
  const news = within(D.byTheme.get(theme.id) || [], 30).slice().sort(byRecency);
  const sel = params.get("industrie");
  const shown = sel ? news.filter(n => n.i.includes(sel)) : news;
  const max = Math.max(1, rows[0]?.score || 1);
  const x = heatOf("theme", theme.id);
  const lead = rows.slice(0, 2).map(r => D.ind.get(r.id).name);
  app.append(
    h("div", { class: "kicker" }, h("a", { href: "#/themes" }, "Thèmes transversaux")),
    h("h1", {}, rows.length ? `${theme.name} : ${lead.join(" et ")} sont les plus exposées` : theme.name),
    h("p", { class: "lede" }, `${plural(x.n7, "news", "news")} en 7 jours, ${plural(x.n30, "news", "news")} sur 30 jours. `,
      "Mots-clés suivis : ", [...theme.keywords.fr, ...theme.keywords.en].slice(0, 14).join(", "), "…"),
    h("div", { class: "sheet", style: "margin-top:18px" },
      h("section", {},
        h("h2", { style: "margin-top:0" }, sel ? `${D.ind.get(sel).name} : ${plural(shown.length, "news", "news")} sur ce thème`
          : `Les news du thème sur 30 jours`),
        sel ? h("p", {}, h("a", { class: "chip", href: `#/theme/${theme.id}` }, "Retirer le filtre industrie")) : null,
        newsList(shown, { empty: "Aucune news sur ce thème ces 30 derniers jours." })),
      h("aside", { class: "side" },
        h("h3", { style: "margin-top:0" }, "Industries touchées, par intensité"),
        h("p", { class: "muted", style: "font-size:12.5px;margin:0 0 8px" },
          "Intensité = lien structurel (tendances, analyses) + 2 × news du thème sur 30 jours. Nombre : news sur 30 jours."),
        h("div", { class: "hot-list" }, rows.slice(0, 25).map(r => h("div", { class: "hot-row" },
          h("a", { href: `#/theme/${theme.id}?industrie=${r.id}`, title: D.ind.get(r.id).name,
            style: r.id === sel ? "font-weight:600" : "" }, D.ind.get(r.id).name),
          h("div", { class: "bar", style: `width:${Math.max(4, 64 * r.score / max)}px` }),
          h("span", { class: "num muted" }, nf.format(r.news))))),
        h("h3", {}, "Ouvrir une fiche"),
        h("div", { class: "chips" }, rows.slice(0, 8).map(r => indLink(r.id))))));
}

export function render(app, { view, arg, params }) {
  if (view === "theme" && D.themes.has(arg)) return detail(app, D.themes.get(arg), params);
  return index(app);
}
