// « Préparer un case » : assemble snapshot, cas types, news majeures et questions à poser, à copier.
import { D, byImportance, heatOf, loadAnalyses, within } from "../data.js";
import { day, h, money } from "../ui.js";

async function buildText(ind) {
  const group = D.groups.get(ind.group);
  const snap = ind.snapshot || {};
  const news = within(D.byInd.get(ind.id) || [], 30).slice().sort(byImportance).slice(0, 5);
  const hotThemes = new Set(news.flatMap(n => n.th));
  const hotSeg = ind.segments.map(s => [s, heatOf("segment", s.id).h7]).sort((a, b) => b[1] - a[1])[0];

  // Questions : analyses types Umbrex, celles qui touchent les thèmes de l'actualité d'abord.
  const an = await loadAnalyses();
  const prof = an.profiles.filter(p => p.target && (p.target.industry === ind.id || p.target.group === ind.group));
  const analyses = prof.flatMap(p => p.analyses)
    .map(a => ({ ...a, hot: a.th.filter(t => hotThemes.has(t)).length }))
    .sort((a, b) => b.hot - a.hot);
  const picked = [], seenCat = new Set();
  for (const a of analyses) {              // une analyse par catégorie, pour couvrir le sujet
    if (picked.length >= 5) break;
    if (seenCat.has(a.c) && a.hot === 0) continue;
    picked.push(a); seenCat.add(a.c);
  }

  const L = [];
  L.push(`PRÉPARATION DE CASE — ${ind.name} (${group.name})`, "");
  L.push("1. Snapshot");
  L.push(`- Marché : ${snap.market_usd_bn != null ? money(snap.market_usd_bn) : "n.d."}${snap.year ? ` (${snap.year})` : ""}${snap.market_basis ? `, ${snap.market_basis}` : ""}`);
  if (snap.margin) L.push(`- Marges : ${snap.margin}`);
  if (snap.growth) L.push(`- Croissance : ${snap.growth}`);
  L.push("- Chiffres CaseCoach = ordres de grandeur, à vérifier.", "");
  if (ind.segments.length) L.push("2. Chaîne de valeur", `- ${ind.segments.map(s => s.name).join(" → ")}`, "");
  L.push("3. Acteurs clés", `- ${ind.actors.slice(0, 10).map(a => a.name).join(", ") || "n.d."}`, "");
  if (ind.metrics.length) L.push("4. Métriques à demander au client", ...ind.metrics.map(m => `- ${m}`), "");
  if (ind.cases.length) L.push("5. Cas types (CaseCoach)", ...ind.cases.map(c => `- ${c}`), "");
  L.push("6. Actualité à connaître (5 news les plus importantes, 30 jours)");
  if (!news.length) L.push("- Pas d'actualité notable sur 30 jours.");
  for (const n of news) {
    L.push(`- ${day(n.date)} · ${n.t} (${n.s[0].p})`);
    if (n.r) L.push(`  ${n.r}`);
    if (n.a) L.push(`  Angle : ${n.a}`);
    if (!n.l.includes("news.google.com")) L.push(`  ${n.l}`);   // liens Google News illisibles : la source suffit
  }
  L.push("", "7. Questions à poser");
  if (hotSeg && hotSeg[1] > 0) L.push(`- Le maillon «\u00a0${hotSeg[0].name}\u00a0» concentre l'actualité : où le client se situe-t-il sur ce maillon, et qu'est-ce que cela change pour lui ?`);
  for (const t of hotThemes) {
    const th = D.themes.get(t);
    if (th) L.push(`- ${th.name} : quelle exposition du client, et à quel horizon ?`);
  }
  for (const a of picked) L.push(`- ${a.t}${a.g ? ` : ${a.g}` : ""}`);
  if (!picked.length && ind.cases.length) L.push(`- Par où commencer : ${ind.cases[0]} ?`);
  return L.join("\n");
}

export async function openCase(ind) {
  const dlg = document.getElementById("case-dialog");
  const pre = h("pre", {}, "Assemblage en cours…");
  const status = h("span", { class: "muted", "aria-live": "polite" });
  const copy = h("button", { class: "btn primary", type: "button" }, "Copier");
  dlg.replaceChildren(
    h("div", { class: "dlg-head" }, h("h2", { id: "case-title", style: "margin:0" }, `Préparer un case : ${ind.name}`),
      h("button", { class: "btn", type: "button", onclick: () => dlg.close(), "aria-label": "Fermer" }, "Fermer")),
    h("div", { class: "dlg-body" }, pre),
    h("div", { class: "dlg-foot" }, status, copy));
  dlg.showModal();
  const text = await buildText(ind);
  pre.textContent = text;
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(text); status.textContent = "Copié."; }
    catch { status.textContent = "Copie impossible : sélectionnez le texte à la main."; }
  };
}
