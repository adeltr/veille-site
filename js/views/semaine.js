// Accueil « La semaine » : ce qu'il faut retenir, puis où l'actualité se concentre.
import { D, heatOf, pickUne, trend, within } from "../data.js";
import { day, h, newsCard, nf, plural, setTitle } from "../ui.js";

const list = xs => xs.length > 1 ? `${xs.slice(0, -1).join(", ")} et ${xs.at(-1)}` : xs[0] || "";

function rankRows(kind, ids, name, href, limit) {
  const rows = ids.map(id => ({ id, x: heatOf(kind, id), t: trend(kind, id) }))
    .filter(r => r.x.n7 > 0).sort((a, b) => b.x.h7 - a.x.h7).slice(0, limit);
  const max = Math.max(1, ...rows.map(r => r.x.h7));
  return h("ol", { class: "rank" },
    h("li", { class: "cols", "aria-hidden": "true" }, h("span", {}), h("span", {}), h("span", {}), h("span", {}, "news 7 j"), h("span", {}, "vs sem. préc.")),
    rows.map((r, k) => h("li", {},
    h("span", { class: "pos" }, String(k + 1)),
    h("a", { href: href(r.id) }, name(r.id)),
    h("span", { class: "bar" }, h("i", { style: `width:${Math.max(4, 100 * r.x.h7 / max)}%` })),
    h("span", { class: "n" }, nf.format(r.x.n7)),
    h("span", { class: `delta${r.t.dir > 0 ? " up" : r.t.dir < 0 ? " down" : ""}` }, r.t.text))));
}

export function render(app) {
  setTitle("");
  const week = within(D.news, 7).filter(n => n.i.length);
  const top = pickUne(week, { limit: 6 });
  const indIds = [...D.ind.keys()];
  const hot = indIds.map(id => [id, heatOf("industry", id).h7]).sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([id]) => D.ind.get(id).name);
  // Parmi les 15 industries les plus actives, les deux qui progressent le plus (base de comparaison suffisante).
  const active15 = indIds.map(id => ({ id, x: heatOf("industry", id) })).sort((a, b) => b.x.h7 - a.x.h7).slice(0, 15);
  const rising = active15.filter(r => r.x.p7 >= 10 && r.x.n7 > r.x.p7 * 1.25)
    .map(r => ({ ...r, g: (r.x.n7 - r.x.p7) / r.x.p7 })).sort((a, b) => b.g - a.g).slice(0, 2);
  const themeRows = [...D.themes.keys()].map(id => ({ id, x: heatOf("theme", id), t: trend("theme", id) })).sort((a, b) => b.x.h7 - a.x.h7);
  const themeUp = themeRows.slice(1).filter(r => r.x.p7 >= 10 && r.t.dir > 0)
    .sort((a, b) => (b.x.n7 / b.x.p7) - (a.x.n7 / a.x.p7))[0];
  const from = new Date(D.ref.getTime() - 7 * 864e5);
  const nSources = new Set(week.flatMap(n => n.s.map(s => s.p))).size;

  app.append(
    h("div", { class: "kicker" }, `Semaine du ${day(from)} au ${day(D.ref)}`),
    h("h1", {}, `${list(hot)} concentrent l'actualité de la semaine`),
    h("p", { class: "lede" }, `${plural(week.length, "news classée", "news classées")} cette semaine, tirées de ${nf.format(nSources)} sources : `,
      "presse, cabinets, études de marché et recherche."),

    h("section", {},
      h("h2", {}, "À retenir cette semaine"),
      top.length ? h("div", { class: "une" },
        newsCard(top[0], { lead: true }),
        h("div", { class: "une-rest" }, top.slice(1, 5).map(n => newsCard(n, { compact: true }))))
        : h("div", { class: "empty" }, "Pas encore de news cette semaine."),
      h("p", { class: "more-link" }, h("a", { href: "#/fil?tri=une&periode=7" }, "Toutes les news de la semaine, les plus importantes d'abord →"))),

    h("div", { class: "grid grid-2 home-cols" },
      h("section", {},
        h("h2", {}, rising.length
          ? `${list(rising.map(r => `${D.ind.get(r.id).name} (${trend("industry", r.id).text})`))} ${rising.length > 1 ? "accélèrent" : "accélère"} le plus`
          : "Les industries les plus actives"),
        rankRows("industry", indIds, id => D.ind.get(id).name, id => `#/industrie/${id}`, 10),
        h("p", { class: "more-link" }, h("a", { href: "#/industries" }, `Voir les ${D.ind.size} industries →`))),
      h("section", {},
        h("h2", {}, themeUp ? `${themeRows[0] && D.themes.get(themeRows[0].id).name} reste le premier thème, ${D.themes.get(themeUp.id).name.toLowerCase()} progresse (${themeUp.t.text})`
          : "Les thèmes qui traversent les industries"),
        rankRows("theme", [...D.themes.keys()], id => D.themes.get(id).name, id => `#/theme/${id}`, 8),
        h("p", { class: "more-link" }, h("a", { href: "#/carte" }, "Explorer la carte des liens entre industries et thèmes →")))),
  );
}
