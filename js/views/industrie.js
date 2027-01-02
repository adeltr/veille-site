// Vue Industrie : fiche consultant.
import { D, byRecency, heatLevel, heatOf, loadAnalyses, loadBrief, loadBriefIndex, pickUne, trend, within } from "../data.js";
import { day, h, indLink, money, newsCard, newsList, nf, plural, setTitle, themeLink } from "../ui.js";
import { go } from "../app.js";
import { openCase } from "./case.js";

const TOPIC = { value_chain: "chaîne de valeur", economics: "économie", profit_pools: "profit pools",
  customers: "clients", regulation: "réglementation", players: "acteurs", market_size: "taille de marché",
  trends: "tendances", distribution: "distribution", overview: "vue d'ensemble", conclusion: "conclusion", other: "autre" };

async function latestBrief(id) {
  const idx = await loadBriefIndex();
  for (const w of idx.semaines || []) {
    if (w.briefs.some(b => b.type === "industries" && b.id === id)) return loadBrief(w.semaine, "industries", id);
  }
  return null;
}

function conclusion(ind, news7, segCounts) {
  if (!news7.length) return `${ind.name} : pas d'actualité notable cette semaine`;
  const top = [...segCounts].sort((a, b) => b[1] - a[1])[0];
  const major = news7.filter(n => n.imp === 3).length;
  const seg = top && top[1] >= 2 ? `, surtout sur le maillon «\u00a0${D.seg.get(top[0]).name}\u00a0»` : "";
  const maj = major ? ` (${plural(major, "majeure", "majeures")})` : "";
  return `${ind.name} : ${plural(news7.length, "news", "news")} en 7 jours${maj}${seg}`;
}

export async function render(app, { arg, params }) {
  const ind = D.ind.get(arg);
  if (!ind) {
    app.append(h("div", { class: "empty" }, "Industrie introuvable. ", h("a", { href: "#/industries" }, "Voir toutes les industries")));
    return;
  }
  setTitle(ind.name);
  const group = D.groups.get(ind.group);
  const all = (D.byInd.get(ind.id) || []).slice().sort(byRecency);
  const news30 = within(all, 30), news7 = within(all, 7);
  const selSeg = params.get("maillon");

  // Chaleur des maillons : relative au maillon le plus chaud de l'industrie.
  const segHeat = new Map(ind.segments.map(s => [s.id, heatOf("segment", s.id)]));
  const maxH = Math.max(0, ...[...segHeat.values()].map(x => x.h7));
  const segCounts7 = new Map(ind.segments.map(s => [s.id, segHeat.get(s.id).n7]));

  // Rang de chaleur parmi toutes les industries.
  const ranked = [...D.ind.keys()].map(id => [id, heatOf("industry", id).h7]).sort((a, b) => b[1] - a[1]);
  const rank = ranked.findIndex(([id]) => id === ind.id) + 1;
  const hi = heatOf("industry", ind.id);

  const setSeg = id => {
    const p = new URLSearchParams(params);
    if (id && id !== selSeg) p.set("maillon", id); else p.delete("maillon");
    p.set("keep-scroll", "1");
    go("industrie", ind.id, p);
  };

  // ---------------------------------------------------------------- en-tête
  const snap = ind.snapshot || {};
  const tr = trend("industry", ind.id);
  const facts = [];
  if (snap.market_usd_bn != null) facts.push(h("div", { class: "fact" }, h("span", { class: "label" }, "Taille de marché"),
    h("span", { class: "value" }, money(snap.market_usd_bn)),
    h("span", { class: "note" }, [snap.market_basis, snap.year].filter(Boolean).join(" · "))));
  else if (snap.raw) facts.push(h("div", { class: "fact" }, h("span", { class: "label" }, "Marché"), h("span", { class: "note" }, snap.raw)));
  if (snap.margin) facts.push(h("div", { class: "fact" }, h("span", { class: "label" }, "Marges"),
    h("span", { class: "value small" }, snap.margin), snap.growth ? h("span", { class: "note" }, `Croissance : ${snap.growth}`) : null));
  facts.push(h("div", { class: "fact" }, h("span", { class: "label" }, "Cette semaine"),
    h("span", { class: "value" }, plural(hi.n7, "news", "news")),
    h("span", { class: "note" }, `${rank}e industrie la plus active sur ${D.ind.size}`, tr.text !== "—" ? ` · ${tr.text} sur une semaine` : "")));

  const header = h("div", {},
    h("div", { class: "kicker" }, h("a", { href: `#/industries` }, "Industries"), " · ",
      h("a", { href: `#/fil?groupe=${group.id}` }, group.name)),
    h("h1", {}, conclusion(ind, news7, segCounts7)),
    h("p", { class: "lede small" }, ind.name_en && ind.name_en !== ind.name ? `Nom d'origine : ${ind.name_en}. ` : "",
      ind.origin === "casecoach" ? "Fiche tirée du guide CaseCoach" : "Fiche construite à partir des notes Umbrex",
      ind.subsectors.length ? ` (sous-secteurs : ${ind.subsectors.map(s => s.name).join(", ")})` : "", "."),
    h("div", { class: "facts" }, facts),
    h("div", { class: "actions" },
      h("button", { class: "btn primary", type: "button", onclick: () => openCase(ind) }, "Préparer un case sur cette industrie"),
      h("a", { class: "btn", href: `#/fil?industrie=${ind.id}` }, "Toutes ses news dans le fil")));

  // ---------------------------------------------------------------- chaîne de valeur
  const chain = ind.segments.length ? h("section", {},
    h("h2", {}, maxH ? `La chaîne de valeur : l'actualité chauffe sur «\u00a0${D.seg.get([...segHeat].sort((a, b) => b[1].h7 - a[1].h7)[0][0]).name}\u00a0»`
      : "La chaîne de valeur, maillon par maillon"),
    h("div", { class: "chain", role: "group", "aria-label": "Maillons de la chaîne de valeur (cliquer pour filtrer les news)" },
      ind.segments.map(s => {
        const x = segHeat.get(s.id);
        return h("button", { class: "chain-step", type: "button", "aria-pressed": String(s.id === selSeg),
          dataset: { heat: String(heatLevel(x.h7, maxH)) }, onclick: () => setSeg(s.id),
          title: `${s.name} : ${x.n7} news en 7 jours, ${x.n30} sur 30 jours` },
          h("span", { class: "name" }, s.name),
          h("span", { class: "count" }, x.n30 ? `${x.n7 || "aucune"} cette semaine · ${x.n30} sur 30 j` : "aucune news"));
      })),
    h("div", { class: "chain-legend" }, "Activité de la semaine :",
      h("span", {}, "faible"), [1, 2, 3, 4, 5].map(k => h("i", { style: `background:var(--heat-${k})` })), h("span", {}, "forte"),
      selSeg ? h("button", { class: "chip", type: "button", onclick: () => setSeg(null) }, "Retirer le filtre maillon") : null),
    selSeg && D.seg.get(selSeg)?.sub.length ? h("p", { class: "muted", style: "font-size:14px" },
      "Sous-maillons : ", D.seg.get(selSeg).sub.join(" · ")) : null) : null;

  // ---------------------------------------------------------------- news
  const listNews = selSeg ? news30.filter(n => n.m.includes(selSeg)) : news30;
  const top = selSeg ? [] : pickUne(news7, { limit: 3, perInd: 3 });
  const topIds = new Set(top.map(n => n.id));
  const newsSection = h("section", {},
    top.length ? [h("h2", {}, "À retenir cette semaine"), h("div", { class: "news-list" }, top.map(n => newsCard(n, { skipInd: ind.id })))] : null,
    h("h2", {}, selSeg ? `${D.seg.get(selSeg).name} : ${plural(listNews.length, "news", "news")} sur 30 jours`
      : `Toutes les news, des plus récentes aux plus anciennes (${nf.format(news30.length)} sur 30 jours)`),
    newsList(listNews.filter(n => !topIds.has(n.id)), { skipInd: ind.id, step: 10, showImp: true, empty: "Aucune news sur ce maillon ces 30 derniers jours." }));

  // ---------------------------------------------------------------- colonne latérale
  const actorCount = a => within(D.byActor.get(a.toLowerCase()) || [], 7).length;
  const side = h("aside", { class: "side" },
    h("h3", {}, "Acteurs"),
    h("div", { class: "chips" }, ind.actors.map(a => {
      const c = actorCount(a.name);
      return h("a", { class: `chip${a.manual ? " manual" : ""}`, href: `#/fil?q=${encodeURIComponent(a.name)}`,
        title: a.manual ? "Acteur ajouté à la main (absent du guide CaseCoach)" : null },
        a.name, c ? h("span", { class: "badge", title: `${c} news en 7 jours` }, String(c)) : null);
    })),
    ind.metrics.length ? [h("h3", {}, "Métriques clés"), h("ul", {}, ind.metrics.map(m => h("li", {}, m)))] : null,
    ind.cases.length ? [h("h3", {}, "Cas types (CaseCoach)"), h("ul", {}, ind.cases.map(c => h("li", {}, c)))] : null,
    ind.trends.length ? [h("h3", {}, "Tendances"), h("ul", {}, ind.trends.map(t =>
      h("li", {}, t.name, " ", t.themes.map(themeLink))))] : null,
    ind.related.length ? [h("h3", {}, "Industries voisines"), h("div", { class: "chips" }, ind.related.map(indLink))] : null,
    ind.themes.length ? [h("h3", {}, "Thèmes transversaux"), h("div", { class: "chips" },
      ind.themes.sort((a, b) => b.score - a.score).map(t => themeLink(t.id)))] : null,
  );

  const briefSlot = h("div", {});
  const analysesSlot = h("div", {});
  const prov = h("section", {},
    h("h2", {}, "D'où viennent ces données"),
    h("div", { class: "prov" },
      h("p", {}, "Fichiers sources : ", ind.sources.map(f => h("code", {}, f)).reduce((acc, x) => acc.concat(acc.length ? [" ", x] : [x]), [])),
      ind.references.length ? h("details", {},
        h("summary", {}, `${ind.references.length} notes Umbrex de référence`),
        h("ul", {}, ind.references.map(r => h("li", {}, r.t, r.sub ? ` — ${r.sub}` : "", r.topic ? ` (${TOPIC[r.topic] || r.topic})` : "")))) : null,
      h("p", {}, "Les acteurs en pointillés ont été ajoutés à la main (absents du guide d'origine).")));

  app.append(header, chain,
    h("div", { class: "sheet", style: "margin-top:8px" },
      h("div", {}, newsSection, briefSlot, analysesSlot, prov),
      side));

  // Chargements secondaires (brief, analyses types) sans bloquer l'affichage.
  latestBrief(ind.id).then(b => {
    if (!b) return;
    briefSlot.append(h("section", { class: "brief" },
      h("h2", {}, b.methode === "llm" ? b.titre : `Le brief de la semaine du ${day(new Date(b.du))}`),
      h("div", { class: "panel" },
        h("div", { class: "muted", style: "font-size:13px" }, `Semaine du ${day(new Date(b.du))} au ${day(new Date(b.au))} · ${plural(b.nb_news, "news", "news")}`
          + (b.methode === "llm" ? " · rédigé par un modèle de langage" : " · sélection automatique")),
        h("ol", {}, b.points.map(p => h("li", {}, p.texte))),
        b.a_surveiller.length ? h("div", { class: "watch" }, h("b", {}, "À surveiller : "), b.a_surveiller.join(" · ")) : null)));
  });
  loadAnalyses().then(an => {
    const prof = an.profiles.filter(p => p.target && (p.target.industry === ind.id || p.target.group === ind.group));
    if (!prof.length) return;
    analysesSlot.append(h("section", {},
      h("h2", {}, `${plural(prof.reduce((s, p) => s + p.analyses.length, 0), "analyse type", "analyses types")} pour attaquer un case`),
      prof.map(p => h("details", { class: "panel", style: "margin-bottom:8px" },
        h("summary", {}, `${p.name} — ${p.analyses.length} analyses (guide Umbrex)`),
        p.categories.map(cat => {
          const items = p.analyses.filter(a => a.c === cat);
          return items.length ? [h("h3", { style: "margin-top:12px" }, cat),
            h("ul", {}, items.map(a => h("li", {}, h("b", {}, a.t), a.g ? ` — ${a.g}` : "")))] : null;
        })))));
  });
}
