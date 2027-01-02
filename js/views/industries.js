// Annuaire : les 143 industries, par groupe, avec leur activité de la semaine.
import { D, heatLevel, heatOf, trend } from "../data.js";
import { h, nf, plural, setTitle } from "../ui.js";

const norm = s => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function render(app, { params }) {
  setTitle("Industries");
  const maxH = Math.max(1, ...[...D.ind.keys()].map(id => heatOf("industry", id).h7));
  const groups = [...D.groups.values()].map(g => ({ g, x: heatOf("group", g.id) })).sort((a, b) => b.x.h7 - a.x.h7);
  const input = h("input", { type: "search", placeholder: "Filtrer : banque, santé, Nvidia, semi…", value: params.get("q") || "",
    "aria-label": "Filtrer les industries par nom ou acteur" });
  const body = h("div", { class: "dir" });

  function draw() {
    const q = norm(input.value.trim());
    body.replaceChildren();
    let shown = 0;
    for (const { g, x } of groups) {
      const inds = g.industries.map(id => D.ind.get(id)).filter(Boolean).filter(i => !q || norm([i.name, i.name_en,
        i.aliases.join(" "), i.actors.map(a => a.name).join(" "), i.segments.map(s => s.name).join(" ")].join(" ")).includes(q))
        .map(i => ({ i, x: heatOf("industry", i.id), t: trend("industry", i.id) }))
        .sort((a, b) => b.x.h7 - a.x.h7);
      if (!inds.length) continue;
      shown += inds.length;
      body.append(h("section", { class: "dir-group", id: `g-${g.id}` },
        h("div", { class: "dir-head" },
          h("h2", {}, g.name),
          h("span", { class: "muted" }, `${plural(x.n7, "news", "news")} cette semaine · `,
            h("a", { href: `#/fil?groupe=${g.id}` }, "voir le fil du groupe"))),
        h("div", { class: "cols", "aria-hidden": "true" }, h("span", {}, "news 7 j"), h("span", {}, "vs sem. préc.")),
        h("ul", { class: "dir-list" }, inds.map(({ i, x, t }) => h("li", {},
          h("a", { href: `#/industrie/${i.id}` },
            h("span", { class: "heat-dot", dataset: { heat: String(heatLevel(x.h7, maxH)) } }),
            h("span", { class: "nm" }, i.name),
            h("span", { class: "n" }, x.n7 ? nf.format(x.n7) : ""),
            h("span", { class: `delta${t.dir > 0 ? " up" : t.dir < 0 ? " down" : ""}` }, t.text === "—" ? "" : t.text)))))));
    }
    if (!shown) body.append(h("div", { class: "empty" }, "Aucune industrie ne correspond. Essayez un nom d'entreprise ou un mot plus court."));
  }
  input.addEventListener("input", draw);

  app.append(
    h("h1", {}, `${D.ind.size} industries, des plus actives aux plus calmes cette semaine`),
    h("p", { class: "lede" }, "Chaque fiche réunit la chaîne de valeur, les acteurs, les chiffres clés et l'actualité."),
    h("div", { class: "filters" }, input),
    body);
  draw();
}
