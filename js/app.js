// Routeur par le hash de l'URL : #/carte, #/fil?…, #/industrie/<id>, #/themes, #/theme/<id>.
import { D, init } from "./data.js";
import { h, fullDate } from "./ui.js";

const views = {
  carte: () => import("./views/carte.js"),
  fil: () => import("./views/fil.js"),
  industrie: () => import("./views/industrie.js"),
  themes: () => import("./views/theme.js"),
  theme: () => import("./views/theme.js"),
};

export function parseHash() {
  const raw = location.hash.replace(/^#\/?/, "");
  const [path, query = ""] = raw.split("?");
  const [view, ...rest] = path.split("/");
  return { view: view || "carte", arg: rest.map(decodeURIComponent).join("/"), params: new URLSearchParams(query) };
}

export function go(view, arg = "", params = null) {
  const q = params && [...params].length ? `?${params}` : "";
  location.hash = `#/${view}${arg ? "/" + encodeURIComponent(arg) : ""}${q}`;
}

async function route() {
  const app = document.getElementById("app");
  const { view, arg, params } = parseHash();
  document.querySelectorAll(".nav a").forEach(a => {
    const active = a.dataset.view === view || (a.dataset.view === "themes" && view === "theme");
    if (active) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  const loader = views[view] || views.carte;
  try {
    const mod = await loader();
    app.replaceChildren();
    await mod.render(app, { view, arg, params });
  } catch (e) {
    console.error(e);
    app.replaceChildren(h("div", { class: "empty" }, `Impossible d'afficher cette vue : ${e.message}`));
  }
  app.focus({ preventScroll: true });
  if (!params.has("keep-scroll")) window.scrollTo(0, 0);
}

function setupChrome() {
  const btn = document.getElementById("theme-toggle");
  const label = () => (btn.textContent = document.documentElement.dataset.theme === "dark" ? "Clair" : "Sombre");
  label();
  btn.addEventListener("click", () => {
    const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = t;
    localStorage.setItem("theme", t);
    label();
    window.dispatchEvent(new CustomEvent("themechange"));
  });
  const form = document.getElementById("search-form");
  const q = document.getElementById("q");
  form.addEventListener("submit", e => {
    e.preventDefault();
    const p = new URLSearchParams();
    if (q.value.trim()) p.set("q", q.value.trim());
    go("fil", "", p);
  });
}

(async function main() {
  setupChrome();
  try {
    await init();
  } catch (e) {
    document.getElementById("app").replaceChildren(h("div", { class: "empty" },
      "Les données du site sont introuvables. Lancez `make site` pour les générer, puis rechargez.", h("br"), e.message));
    return;
  }
  document.getElementById("foot").replaceChildren(
    `Données au ${fullDate(new Date(D.generatedAt))} · ${D.news.length.toLocaleString("fr-FR")} news sur ${D.tax.industries.length} industries. `,
    "Résumés courts et liens vers les articles originaux ; les chiffres de marché sont des ordres de grandeur (guides CaseCoach).");
  window.addEventListener("hashchange", route);
  route();
})();
