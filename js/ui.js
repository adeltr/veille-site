// Petits outils d'interface. Tout le texte passe par textContent (aucun HTML injecté depuis les données).
import { D } from "./data.js";

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const fmtDay = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const fmtFull = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });
export const day = d => fmtDay.format(d);
export const fullDate = d => fmtFull.format(d);
export const nf = new Intl.NumberFormat("fr-FR");
export const plural = (n, one, many) => `${nf.format(n)} ${n > 1 ? many : one}`;

export function money(bn) {
  if (bn == null) return "—";
  return bn >= 1000 ? `${nf.format(Math.round(bn / 100) / 10)} T$` : `${nf.format(Math.round(bn))} Md$`;
}

export function importanceDots(imp) {
  // Conservé pour compatibilité : seule l'importance « majeure » s'affiche désormais (badge).
  return imp === 3 ? h("span", { class: "badge-major", title: "News majeure : opération, décision ou chiffre qui change la donne" }, "Majeur") : null;
}

const TYPE_LABEL = { etude: "Étude de marché", recherche: "Recherche", cabinet: "Cabinet", expert: "Expert" };

export const indLink = id => {
  const i = D.ind.get(id);
  return i ? h("a", { class: "tag", href: `#/industrie/${id}` }, i.name) : null;
};
export const themeLink = id => {
  const t = D.themes.get(id);
  return t ? h("a", { class: "tag theme", href: `#/theme/${id}` }, t.name) : null;
};
export const segLink = id => {
  const s = D.seg.get(id);
  return s ? h("a", { class: "tag", href: `#/industrie/${s.industry}?maillon=${encodeURIComponent(id)}` }, s.name) : null;
};

// Deux étiquettes au plus : l'industrie principale et son maillon (ou, dans une fiche industrie, le maillon puis un thème).
function cardTags(n, skipInd) {
  const out = [];
  const ind = n.i.find(i => i !== skipInd);
  const own = skipInd ? n.m.find(m => D.seg.get(m)?.industry === skipInd) : null;
  if (own) out.push(segLink(own));
  if (ind && !skipInd) {
    out.push(indLink(ind));
    const m = n.m.find(x => D.seg.get(x)?.industry === ind);
    if (m) out.push(segLink(m));
  }
  if (out.length < 2 && n.th[0]) out.push(themeLink(n.th[0]));
  return out.filter(Boolean).slice(0, 2);
}

export function newsCard(n, opts = {}) {
  const pubs = [...new Set(n.s.map(s => s.p))];
  const srcText = pubs.length > 1 ? `${pubs[0]} et ${pubs.length - 1} autre${pubs.length > 2 ? "s" : ""}` : pubs[0];
  const kind = TYPE_LABEL[n.s.find(s => TYPE_LABEL[s.y])?.y];
  const body = n.r
    ? [h("p", {}, n.r), n.a ? h("p", { class: "angle" }, h("b", {}, "Pour un consultant : "), n.a) : null]
    : [n.e && !opts.compact ? h("p", {}, n.e) : null];
  return h("article", { class: `news${opts.lead ? " lead" : ""}` },
    h("div", { class: "meta" },
      opts.showImp ? importanceDots(n.imp) : null,
      h("time", { datetime: n.d }, day(n.date)),
      h("span", { title: pubs.join(", ") }, srcText),
      kind ? h("span", { class: "kind" }, kind) : null),
    h("h3", {}, h("a", { href: n.l, target: "_blank", rel: "noopener" }, n.t)),
    body,
    opts.tags === false ? null : h("div", { class: "tags" }, cardTags(n, opts.skipInd)));
}

// Liste paginée (« Voir plus ») : rend 30 cartes, puis 30 de plus à chaque clic.
export function newsList(news, opts = {}) {
  const wrap = h("div", {});
  const list = h("div", { class: "news-list" });
  const step = opts.step || 30;
  let shown = 0;
  const more = h("button", { class: "btn more", type: "button", onclick: () => render() }, "Voir plus");
  function render() {
    const next = news.slice(shown, shown + step);
    list.append(...next.map(n => newsCard(n, opts)));
    shown += next.length;
    more.hidden = shown >= news.length;
    more.textContent = `Voir plus (${nf.format(news.length - shown)} restantes)`;
  }
  if (!news.length) return h("div", { class: "empty" }, opts.empty || "Aucune news pour ces critères.");
  wrap.append(list, more);
  render();
  return wrap;
}

export function setTitle(t) { document.title = t ? `${t} · Radar sectoriel` : "Radar sectoriel"; }
