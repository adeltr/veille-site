// Vue Carte : graphe de connaissance (D3 force, rendu canvas pour rester fluide au-delà de 500 nœuds).
// Zoom sémantique : groupes -> industries (clic sur un groupe) -> maillons (clic sur une industrie).
import { D, byRecency, heatLevel, heatOf, within } from "../data.js";
import { day, h, nf, plural, setTitle } from "../ui.js";
import { go } from "../app.js";

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function palette() {
  return {
    surface: css("--surface"), ink: css("--ink"), ink2: css("--ink-2"), ink3: css("--ink-3"),
    line: css("--line"), lineStrong: css("--line-strong"), accent: css("--accent"),
    heat: [0, 1, 2, 3, 4, 5].map(k => css(`--heat-${k}`)),
  };
}

export async function render(app) {
  setTitle("Carte");
  const d3 = window.d3;

  // ------------------------------------------------------------ chaleur par famille
  const maxOf = kind => Math.max(1, ...Object.values(D.heat[kind] || {}).map(x => x.h7));
  const MAX = { group: maxOf("group"), industry: maxOf("industry"), segment: maxOf("segment"), theme: maxOf("theme") };
  const hotInd = [...D.ind.keys()].map(id => [id, heatOf("industry", id)]).sort((a, b) => b[1].h7 - a[1].h7);
  const topNames = hotInd.slice(0, 3).map(([id]) => D.ind.get(id).name);

  // ------------------------------------------------------------ mise en page
  const canvas = h("canvas", { role: "img", "aria-label": "Graphe des groupes, industries, maillons et thèmes ; la liste à côté en donne le contenu accessible." });
  const tip = h("div", { class: "map-tip", hidden: true });
  const btnAll = h("button", { class: "btn", type: "button" }, "Déplier toutes les industries");
  const btnReset = h("button", { class: "btn", type: "button" }, "Revenir aux groupes");
  const toggles = {
    themes: h("input", { type: "checkbox", checked: true }),
    actors: h("input", { type: "checkbox", checked: true }),
  };
  const wrap = h("div", { class: "map-wrap" }, canvas, tip,
    h("div", { class: "map-tools" }, btnReset, btnAll,
      h("label", { class: "btn" }, toggles.themes, "Thèmes"),
      h("label", { class: "btn" }, toggles.actors, "Acteurs partagés")),
    h("div", { class: "map-legend", "aria-hidden": "true" },
      h("div", {}, "Activité de la semaine (faible → forte)"),
      h("div", { class: "ramp" }, [0, 1, 2, 3, 4, 5].map(k => h("i", { style: `background:var(--heat-${k})` }))),
      h("div", {}, h("span", { class: "shape" }, "● groupe / industrie"), h("span", { class: "shape" }, "◆ thème"), h("span", { class: "shape" }, "▪ acteur"))));

  const hotList = h("div", { class: "hot-list" }, hotInd.slice(0, 15).map(([id, x]) => h("div", { class: "hot-row" },
    h("a", { href: `#/industrie/${id}`, title: D.ind.get(id).name }, D.ind.get(id).name),
    h("div", { class: "bar", style: `width:${Math.max(4, 64 * x.h7 / hotInd[0][1].h7)}px`, title: `activité ${x.h7}` }),
    h("span", { class: "num muted", title: "news en 7 jours" }, nf.format(x.n7)))));

  const themeHot = [...D.themes.values()].map(t => [t, heatOf("theme", t.id)]).sort((a, b) => b[1].h7 - a[1].h7);

  app.append(
    h("h1", {}, `Les liens entre industries et thèmes : ${topNames.slice(0, -1).join(", ")} et ${topNames.at(-1)} au centre de l'actualité`),
    h("p", { class: "lede" }, "Les cercles sont les groupes d'industries, les losanges les thèmes transversaux. Plus un cercle est grand et foncé, plus il y a d'actualité cette semaine. ",
      "Cliquez un cercle pour l'ouvrir, cliquez à nouveau une industrie pour afficher sa fiche."),
    h("div", { class: "sheet", style: "margin-top:18px" },
      wrap,
      h("aside", { class: "side" },
        h("h3", { style: "margin-top:0" }, "Les plus actives cette semaine"),
        h("p", { class: "muted", style: "font-size:12.5px;margin:0 0 8px" }, "Nombre : news en 7 jours."),
        hotList,
        h("h3", {}, "Thèmes les plus présents"),
        h("div", { class: "hot-list" }, themeHot.slice(0, 6).map(([t, x]) => h("div", { class: "hot-row" },
          h("a", { href: `#/theme/${t.id}` }, t.name),
          h("div", { class: "bar", style: `width:${Math.max(4, 64 * x.h7 / Math.max(1, themeHot[0][1].h7))}px` }),
          h("span", { class: "num muted" }, nf.format(x.n7))))))));

  // ------------------------------------------------------------ graphe
  const expandedGroups = new Set();
  const expandedInds = new Set();
  let nodes = [], links = [];
  const pos = new Map();   // positions conservées entre deux reconstructions

  const radius = (kind, n7) => ({ group: 14, industry: 6, segment: 3.5, theme: 7, actor: 3 }[kind] + Math.sqrt(n7) * ({ group: 1.1, industry: 1.1, segment: .9, theme: .6, actor: .5 }[kind] || 1));

  function build() {
    const N = [], L = [], byId = new Map();
    const add = n => { const p = pos.get(n.id); if (p) Object.assign(n, p); N.push(n); byId.set(n.id, n); return n; };
    for (const g of D.groups.values()) {
      const x = heatOf("group", g.id);
      if (!expandedGroups.has(g.id)) {
        add({ id: "g:" + g.id, kind: "group", ref: g.id, label: g.name, n7: x.n7, n30: x.n30,
          level: heatLevel(x.h7, MAX.group), r: radius("group", x.n7) });
        continue;
      }
      const hub = add({ id: "g:" + g.id, kind: "group", ref: g.id, label: g.name, n7: x.n7, n30: x.n30,
        level: heatLevel(x.h7, MAX.group), r: 5, open: true });
      for (const iid of g.industries) {
        const i = D.ind.get(iid), xi = heatOf("industry", iid);
        const parent = pos.get(hub.id);
        const n = add({ id: "i:" + iid, kind: "industry", ref: iid, label: i.name, n7: xi.n7, n30: xi.n30,
          level: heatLevel(xi.h7, MAX.industry), r: radius("industry", xi.n7), group: g.id,
          ...(pos.has("i:" + iid) || !parent ? {} : { x: parent.x + Math.random() * 20 - 10, y: parent.y + Math.random() * 20 - 10 }) });
        L.push({ source: hub.id, target: n.id, kind: "member" });
        if (expandedInds.has(iid)) {
          n.open = true;
          for (const s of i.segments) {
            const xs = heatOf("segment", s.id);
            add({ id: "s:" + s.id, kind: "segment", ref: s.id, label: s.name, n7: xs.n7, n30: xs.n30, industry: iid,
              level: heatLevel(xs.h7, MAX.segment), r: radius("segment", xs.n7),
              ...(pos.has("s:" + s.id) ? {} : { x: (n.x || 0) + Math.random() * 10, y: (n.y || 0) + Math.random() * 10 }) });
            L.push({ source: n.id, target: "s:" + s.id, kind: "chain" });
          }
        }
      }
    }
    if (toggles.themes.checked) {
      for (const t of D.themes.values()) {
        const x = heatOf("theme", t.id);
        add({ id: "t:" + t.id, kind: "theme", ref: t.id, label: t.name, n7: x.n7, n30: x.n30,
          level: heatLevel(x.h7, MAX.theme), r: radius("theme", x.n7) });
        // Rattachement : aux industries visibles, sinon à leur groupe (un lien par groupe).
        const seen = new Set();
        for (const ti of t.industries.slice(0, 25)) {
          const ind = D.ind.get(ti.id); if (!ind) continue;
          const target = byId.has("i:" + ti.id) ? "i:" + ti.id : "g:" + ind.group;
          if (seen.has(target)) continue; seen.add(target);
          L.push({ source: "t:" + t.id, target, kind: "theme", w: ti.score });
        }
      }
    }
    if (toggles.actors.checked) {
      for (const a of D.tax.shared_actors) {
        const visible = a.industries.filter(i => byId.has("i:" + i));
        if (visible.length < 2) continue;
        const n7 = within(D.byActor.get(a.name.toLowerCase()) || [], 7).length;
        add({ id: "a:" + a.id, kind: "actor", ref: a.name, label: a.name, n7, n30: 0, level: n7 ? 3 : 0, r: radius("actor", n7) });
        for (const i of visible) L.push({ source: "a:" + a.id, target: "i:" + i, kind: "actor" });
      }
    }
    nodes = N; links = L;
  }

  // ------------------------------------------------------------ rendu canvas
  let userZoomed = false, fitPending = true;
  const ctx = canvas.getContext("2d");
  let W = 0, H = 0, dpr = 1, transform = d3.zoomIdentity, hover = null, P = palette();
  function resize() {
    const r = wrap.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1; W = r.width; H = r.height;
    canvas.width = W * dpr; canvas.height = H * dpr;
    draw();
  }

  const fill = n => n.kind === "theme" || n.kind === "actor" ? P.surface : P.heat[n.level];
  function labelVisible(n) {
    if (n.kind === "group" || n.kind === "theme") return true;
    if (n === hover) return true;
    if (n.kind === "industry") return transform.k > 1.4 || n.level >= 4 || expandedInds.has(n.ref);
    if (n.kind === "segment") return true;
    return transform.k > 2.2;
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.translate(transform.x, transform.y);
    ctx.scale(transform.k, transform.k);
    // liens
    for (const l of links) {
      if (!l.source.x) continue;
      const hi = hover && (l.source === hover || l.target === hover);
      ctx.strokeStyle = hi ? P.ink2 : P.line;
      ctx.globalAlpha = l.kind === "theme" ? (hi ? .9 : .35) : (hi ? 1 : .8);
      ctx.lineWidth = (l.kind === "chain" ? 1.5 : 1) / transform.k;
      ctx.beginPath(); ctx.moveTo(l.source.x, l.source.y); ctx.lineTo(l.target.x, l.target.y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // halos (chaleur forte)
    for (const n of nodes) {
      if (n.level < 4 || n.kind === "theme" || n.kind === "actor") continue;
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r + 6 + (n.level - 3) * 3, 0, 2 * Math.PI);
      ctx.fillStyle = P.accent; ctx.globalAlpha = .14; ctx.fill(); ctx.globalAlpha = 1;
    }
    // nœuds
    for (const n of nodes) {
      ctx.beginPath();
      if (n.kind === "theme") {
        ctx.moveTo(n.x, n.y - n.r); ctx.lineTo(n.x + n.r, n.y); ctx.lineTo(n.x, n.y + n.r); ctx.lineTo(n.x - n.r, n.y); ctx.closePath();
      } else if (n.kind === "actor") {
        ctx.rect(n.x - n.r, n.y - n.r, 2 * n.r, 2 * n.r);
      } else {
        ctx.arc(n.x, n.y, n.r, 0, 2 * Math.PI);
      }
      ctx.fillStyle = fill(n); ctx.fill();
      ctx.lineWidth = (n === hover ? 2.5 : n.open ? 2 : 1) / transform.k;
      ctx.strokeStyle = n === hover ? P.ink : n.kind === "theme" ? P.ink2 : n.kind === "actor" ? P.ink3 : P.lineStrong;
      ctx.stroke();
    }
    // étiquettes (texte à l'encre, jamais à la couleur de chaleur) ; les plus importantes d'abord,
    // une étiquette qui en chevaucherait une autre n'est pas dessinée.
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    const prio = n => (n === hover ? 1e6 : 0) + ({ group: 5e4, theme: 3e4, industry: 1e4, segment: 5e3, actor: 0 }[n.kind]) + n.n7;
    const boxes = [];
    for (const n of nodes.filter(labelVisible).sort((a, b) => prio(b) - prio(a))) {
      const size = (n.kind === "group" ? 13 : n.kind === "theme" ? 11.5 : 11) / Math.sqrt(transform.k);
      ctx.font = `${n.kind === "group" || n === hover ? 600 : 400} ${size}px ${css("--font-body")}`;
      const w = ctx.measureText(n.label).width, x0 = n.x - w / 2, y0 = n.y + n.r + 3, x1 = x0 + w, y1 = y0 + size * 1.2;
      if (n !== hover && boxes.some(b => x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1])) continue;
      boxes.push([x0, y0, x1, y1]);
      ctx.lineWidth = 3 / transform.k; ctx.strokeStyle = P.surface; ctx.fillStyle = n.kind === "theme" ? P.ink2 : P.ink;
      ctx.strokeText(n.label, n.x, y0); ctx.fillText(n.label, n.x, y0);
    }
    ctx.restore();
  }

  // ------------------------------------------------------------ simulation
  const sim = d3.forceSimulation()
    .force("link", d3.forceLink().id(d => d.id)
      .distance(l => ({ member: 46, chain: 26, theme: 150, actor: 40 }[l.kind] || 60))
      .strength(l => ({ member: .9, chain: 1, theme: .04, actor: .25 }[l.kind] || .2)))
    .force("charge", d3.forceManyBody().strength(n => ({ group: -260, industry: -70, segment: -25, theme: -120, actor: -20 }[n.kind] || -40)))
    .force("collide", d3.forceCollide(n => n.r + 3))
    .force("x", d3.forceX(0).strength(n => n.kind === "group" || n.kind === "theme" ? .08 : .03))
    .force("y", d3.forceY(0).strength(n => n.kind === "group" || n.kind === "theme" ? .08 : .03))
    .on("tick", () => { draw(); if (fitPending && !userZoomed && sim.alpha() < .12) { fitPending = false; fit(); } });

  function restart(alpha = .9) {
    fitPending = true;
    for (const n of nodes) if (n.x != null) pos.set(n.id, { x: n.x, y: n.y });
    build();
    sim.nodes(nodes);
    sim.force("link").links(links);
    if (reduceMotion) { sim.stop(); sim.alpha(1); for (let k = 0; k < 300; k++) sim.tick(); draw(); if (!userZoomed) fit(); }
    else sim.alpha(alpha).restart();
  }

  // ------------------------------------------------------------ interactions
  const zoom = d3.zoom().scaleExtent([.3, 6]).on("zoom", e => { transform = e.transform; if (e.sourceEvent) userZoomed = true; draw(); });
  const sel = d3.select(canvas).call(zoom).on("dblclick.zoom", null);
  // Cadrage automatique quand la simulation se stabilise, tant que l'utilisateur n'a pas zoomé.
  function fit() {
    if (!nodes.length) return;
    const xs = nodes.map(n => n.x), ys = nodes.map(n => n.y);
    const [x0, x1, y0, y1] = [Math.min(...xs) - 60, Math.max(...xs) + 60, Math.min(...ys) - 70, Math.max(...ys) + 110];
    const k = Math.min(3, .92 * Math.min(W / (x1 - x0), H / (y1 - y0)));
    const t = d3.zoomIdentity.translate(W / 2 - k * (x0 + x1) / 2, H / 2 - k * (y0 + y1) / 2).scale(k);
    sel.transition().duration(reduceMotion ? 0 : 450).call(zoom.transform, t);
  }
  sim.on("end", () => { if (fitPending && !userZoomed) fit(); fitPending = false; });


  function nodeAt(ev) {
    const [mx, my] = d3.pointer(ev, canvas);
    const [x, y] = transform.invert([mx, my]);
    let best = null, bd = Infinity;
    for (const n of nodes) {
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < n.r + 6 / transform.k && d < bd) { best = n; bd = d; }   // cible plus large que la marque
    }
    return best;
  }
  function showTip(n, ev) {
    if (!n) { tip.hidden = true; return; }
    let items = [];
    if (n.kind === "group") { const inds = new Set(D.groups.get(n.ref).industries); items = D.news.filter(x => x.i.some(i => inds.has(i))); }
    else if (n.kind === "industry") items = D.byInd.get(n.ref) || [];
    else if (n.kind === "segment") items = D.bySeg.get(n.ref) || [];
    else if (n.kind === "theme") items = D.byTheme.get(n.ref) || [];
    else if (n.kind === "actor") items = D.byActor.get(n.ref.toLowerCase()) || [];
    const latest = within(items, 30).slice().sort(byRecency).slice(0, 3);
    const hint = { group: n.open ? "Clic : replier le groupe" : "Clic : voir ses industries",
      industry: expandedInds.has(n.ref) ? "Clic : ouvrir la fiche" : "Clic : voir ses maillons", theme: "Clic : ouvrir le thème",
      segment: "Clic : ouvrir la fiche, filtrée sur ce maillon", actor: "Clic : ses news dans le fil" }[n.kind];
    tip.replaceChildren(h("b", {}, n.label),
      h("div", { class: "muted" }, `${plural(n.n7, "news", "news")} en 7 jours` + (n.n30 ? ` · ${n.n30} sur 30 jours` : "")),
      latest.length ? h("ul", {}, latest.map(x => h("li", {}, `${day(x.date)} — ${x.t}`))) : null,
      h("div", { class: "muted", style: "margin-top:6px;font-size:12px" }, hint));
    tip.hidden = false;
    const [mx, my] = d3.pointer(ev, wrap);
    const left = Math.min(mx + 14, W - 330), top = my + 14 > H - 160 ? my - 150 : my + 14;
    tip.style.left = `${Math.max(6, left)}px`; tip.style.top = `${Math.max(6, top)}px`;
  }
  sel.on("mousemove", ev => { const n = nodeAt(ev); if (n !== hover) { hover = n; draw(); } showTip(n, ev); canvas.style.cursor = n ? "pointer" : "grab"; })
    .on("mouseleave", () => { hover = null; tip.hidden = true; draw(); })
    .on("click", ev => {
      const n = nodeAt(ev); if (!n) return;
      if (n.kind === "group") { expandedGroups.has(n.ref) ? expandedGroups.delete(n.ref) : expandedGroups.add(n.ref); restart(); }
      // 1er clic : affiche les maillons ; 2e clic sur une industrie déjà ouverte : sa fiche.
      else if (n.kind === "industry") { if (expandedInds.has(n.ref)) go("industrie", n.ref); else { expandedInds.add(n.ref); restart(.5); } }
      else if (n.kind === "theme") go("theme", n.ref);
      else if (n.kind === "segment") location.hash = `#/industrie/${n.industry}?maillon=${encodeURIComponent(n.ref)}`;
      else if (n.kind === "actor") go("fil", "", new URLSearchParams({ q: n.ref }));
    })
    .on("dblclick", ev => { const n = nodeAt(ev); if (n && n.kind === "industry") go("industrie", n.ref); });

  btnAll.onclick = () => { for (const g of D.groups.keys()) expandedGroups.add(g); userZoomed = false; restart(); };
  btnReset.onclick = () => { expandedGroups.clear(); expandedInds.clear(); userZoomed = false; restart(); };
  toggles.themes.onchange = toggles.actors.onchange = () => restart(.4);

  const onTheme = () => { P = palette(); draw(); };
  window.addEventListener("themechange", onTheme);
  const ro = new ResizeObserver(resize);
  ro.observe(wrap);
  // Nettoyage quand on quitte la vue.
  window.addEventListener("hashchange", () => { sim.stop(); ro.disconnect(); window.removeEventListener("themechange", onTheme); }, { once: true });

  resize();
  sel.call(zoom.transform, d3.zoomIdentity.translate(W / 2, H / 2).scale(W < 600 ? .55 : .85));
  restart();
}
