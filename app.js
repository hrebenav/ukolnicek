import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

// ---------- Konstanty ----------

const SLOUPCE = [
  { key: "Verča", title: "Verča", cls: "c-veru", av: "V" },
  { key: "Míla", title: "Míla", cls: "c-mila", av: "M" },
  { key: "Oba", title: "Oba", cls: "c-oba", av: "V+M" },
];
const LIDE = ["Verča", "Míla"];
const LS_JA = "veru-mila.ja";
const LS_DEMO = "veru-mila.demo";
const DEN = 864e5;

// ---------- Pomocné funkce ----------

const $ = (id) => document.getElementById(id);

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function lsGet(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}

function lsSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* soukromé okno apod. – nevadí */
  }
}

function dnesNula() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

const kratce = (t) => new Date(t).toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric" });

function kdy(iso) {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  const d = Math.floor((dnesNula() + DEN - t) / DEN) - 1;
  return d <= 0 ? "dnes" : d === 1 ? "včera" : kratce(t);
}

const platnyTermin = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const terminTs = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d).getTime();
};

const clovek = (n) => (LIDE.includes(n) ? `<b class="${n === "Verča" ? "p-veru" : "p-mila"}">${n}</b>` : "");
const sloveso = (n, ona, on) => (n === "Verča" ? ona : on);
const zbyva = (n) => (n === 0 ? "hotovo" : `${n} zbývá`);

function stav(zprava, chyba) {
  const el = $("status");
  el.hidden = !zprava;
  el.textContent = zprava || "";
  el.classList.toggle("err", !!chyba);
}

// ---------- Data: Supabase ----------

function supabaseApi(client) {
  const tbl = () => client.from("ukoly");
  const sloupce = "id, created_at, nazev, popis, pro, pridal, termin, hotovo_at, hotovo_kdo";
  return {
    async nacti() {
      const { data, error } = await tbl().select(sloupce).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    async pridej(u) {
      const { error } = await tbl().insert(u);
      if (error) throw error;
    },
    async odskrtni(id, hotovo, kdo) {
      const zmena = hotovo ? { hotovo_at: new Date().toISOString(), hotovo_kdo: kdo } : { hotovo_at: null, hotovo_kdo: null };
      const { error } = await tbl().update(zmena).eq("id", id);
      if (error) throw error;
    },
    async smaz(id) {
      const { error } = await tbl().delete().eq("id", id);
      if (error) throw error;
    },
    sleduj(priZmene) {
      client
        .channel("ukoly")
        .on("postgres_changes", { event: "*", schema: "public", table: "ukoly" }, priZmene)
        .subscribe();
    },
  };
}

// ---------- Data: DEMO (jen v tomhle prohlížeči) ----------

function demoApi() {
  const load = () => lsGet(LS_DEMO, []);
  const save = (rows) => lsSet(LS_DEMO, rows);
  return {
    async nacti() {
      return load().sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async pridej(u) {
      save([...load(), { ...u, id: crypto.randomUUID(), created_at: new Date().toISOString(), hotovo_at: null, hotovo_kdo: null }]);
    },
    async odskrtni(id, hotovo, kdo) {
      save(load().map((r) => (r.id === id ? { ...r, hotovo_at: hotovo ? new Date().toISOString() : null, hotovo_kdo: hotovo ? kdo : null } : r)));
    },
    async smaz(id) {
      save(load().filter((r) => r.id !== id));
    },
    sleduj() {},
  };
}

// ---------- Stav stránky ----------

let api;
let ukoly = [];
let nacteno = false;
const ulozenyJa = lsGet(LS_JA, null) === "Veru" ? "Verča" : lsGet(LS_JA, null); // dřív se jmenovala Veru
let ja = LIDE.includes(ulozenyJa) ? ulozenyJa : "Verča";
let pro = null;

// ---------- Vykreslení ----------

function stitekTerminu(s) {
  if (!platnyTermin(s)) return "";
  const rozdil = Math.round((terminTs(s) - dnesNula()) / DEN);
  const text = rozdil < 0 ? `po termínu · ${kratce(terminTs(s))}` : rozdil === 0 ? "dnes" : rozdil === 1 ? "zítra" : `do ${kratce(terminTs(s))}`;
  return `<span class="due ${rozdil < 0 ? "late" : rozdil <= 2 ? "soon" : ""}">${text}</span>`;
}

function radek(u) {
  const hotovo = !!u.hotovo_at;
  const kdo = hotovo
    ? LIDE.includes(u.hotovo_kdo) ? `${sloveso(u.hotovo_kdo, "odškrtla", "odškrtl")} ${clovek(u.hotovo_kdo)} · ${kdy(u.hotovo_at)}` : ""
    : LIDE.includes(u.pridal) ? `${sloveso(u.pridal, "přidala", "přidal")} ${clovek(u.pridal)} · ${kdy(u.created_at)}` : "";
  const termin = hotovo ? "" : stitekTerminu(u.termin);
  return `<li class="item ${hotovo ? "done" : ""}">
    <input type="checkbox" class="check" data-id="${esc(u.id)}" ${hotovo ? "checked" : ""} aria-label="Hotovo: ${esc(u.nazev)}">
    <div class="body">
      <div class="t">${esc(u.nazev)}</div>
      ${u.popis ? `<div class="d">${esc(u.popis)}</div>` : ""}
      <div class="meta">${termin}<span>${kdo}</span></div>
    </div>
    <button class="del" data-del="${esc(u.id)}" aria-label="Smazat ${esc(u.nazev)}" title="Smazat">×</button>
  </li>`;
}

function podleTerminu(a, b) {
  const at = platnyTermin(a.termin), bt = platnyTermin(b.termin);
  if (at && bt) return terminTs(a.termin) - terminTs(b.termin);
  if (at) return -1;
  if (bt) return 1;
  return b.created_at.localeCompare(a.created_at);
}

function vykresli() {
  const otevreneHotovo = new Set([...document.querySelectorAll("details[open]")].map((d) => d.dataset.col));
  $("board").innerHTML = SLOUPCE.map((c) => {
    const moje = ukoly.filter((u) => u.pro === c.key);
    const zbyvajici = moje.filter((u) => !u.hotovo_at).sort(podleTerminu);
    const hotove = moje.filter((u) => u.hotovo_at).sort((a, b) => b.hotovo_at.localeCompare(a.hotovo_at));
    return `<section class="col ${c.cls}" aria-label="Úkoly ${c.title}">
      <div class="col-head">
        <span class="av ${c.av.length > 1 ? "both" : ""}" aria-hidden="true">${c.av}</span>
        <h2>${c.title}</h2>
        ${nacteno ? `<span class="badge">${zbyva(zbyvajici.length)}</span>` : ""}
      </div>
      <ul>${zbyvajici.length ? zbyvajici.map(radek).join("") : `<li class="empty">${nacteno ? "Nic nezbývá" : "Načítám…"}</li>`}</ul>
      ${hotove.length ? `<details data-col="${c.key}" ${otevreneHotovo.has(c.key) ? "open" : ""}><summary>Hotovo (${hotove.length})</summary><ul>${hotove.map(radek).join("")}</ul></details>` : ""}
    </section>`;
  }).join("");
}

// ---------- Načítání ----------

let nacitam = false, znovu = false;
async function obnov() {
  if (nacitam) { znovu = true; return; }
  nacitam = true;
  try {
    ukoly = await api.nacti();
    nacteno = true;
    if ($("status").classList.contains("err")) stav("");
  } catch (e) {
    console.error(e);
    stav("Seznam se nepodařilo načíst. Zkontrolujte připojení k internetu.", true);
  }
  nacitam = false;
  vykresli();
  if (znovu) { znovu = false; obnov(); }
}

async function proved(akce, chyba) {
  try {
    await akce();
    if ($("status").classList.contains("err")) stav("");
    await obnov();
    return true;
  } catch (e) {
    console.error(e);
    stav(chyba, true);
    vykresli();
    return false;
  }
}

// ---------- Ovládání ----------

function lzeOdeslat() {
  $("submit").disabled = !($("title").value.trim() && pro);
}

document.addEventListener("change", (e) => {
  const id = e.target.dataset?.id;
  if (!id) return;
  proved(() => api.odskrtni(id, e.target.checked, ja), "Změna se neuložila. Zkuste to prosím znovu.");
});

const potvrzeniSmazani = new Set();
document.addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t) return;
  if (t.dataset.del) {
    const id = t.dataset.del;
    if (!potvrzeniSmazani.has(id)) {
      potvrzeniSmazani.add(id);
      t.textContent = "Smazat?";
      Object.assign(t.style, { fontSize: "12px", width: "auto", opacity: 1, padding: "0 8px", borderRadius: "999px" });
      setTimeout(() => {
        potvrzeniSmazani.delete(id);
        if (t.isConnected) { t.textContent = "×"; t.removeAttribute("style"); }
      }, 3000);
      return;
    }
    potvrzeniSmazani.delete(id);
    proved(() => api.smaz(id), "Úkol se nepodařilo smazat. Zkuste to prosím znovu.");
  } else if (t.dataset.me) {
    ja = t.dataset.me;
    lsSet(LS_JA, ja);
    document.querySelectorAll("[data-me]").forEach((b) => b.setAttribute("aria-pressed", b === t));
  } else if (t.dataset.owner) {
    pro = t.dataset.owner;
    document.querySelectorAll("[data-owner]").forEach((b) => b.setAttribute("aria-pressed", b === t));
    lzeOdeslat();
  }
});

$("title").addEventListener("input", lzeOdeslat);
$("desc").addEventListener("input", () => ($("count").textContent = `${$("desc").value.length} / 200`));

$("add").addEventListener("submit", async (e) => {
  e.preventDefault();
  const nazev = $("title").value.trim();
  if (!nazev || !pro) return;
  $("submit").disabled = true;
  const ok = await proved(
    () => api.pridej({ nazev, popis: $("desc").value.trim(), pro, pridal: ja, termin: $("due").value || null }),
    "Úkol se neuložil. Zkontrolujte připojení a zkuste to znovu.",
  );
  if (ok) {
    $("title").value = "";
    $("desc").value = "";
    $("due").value = "";
    $("count").textContent = "0 / 200";
    pro = null;
    document.querySelectorAll("[data-owner]").forEach((b) => b.setAttribute("aria-pressed", "false"));
    $("title").focus();
  }
  lzeOdeslat();
});

// ---------- Start ----------

$("today").textContent = ((s) => s.charAt(0).toUpperCase() + s.slice(1))(
  new Date().toLocaleDateString("cs-CZ", { weekday: "long", day: "numeric", month: "long" }),
);
document.querySelectorAll("[data-me]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.me === ja));
vykresli();

async function start() {
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    try {
      const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.99.3/+esm");
      api = supabaseApi(createClient(SUPABASE_URL, SUPABASE_ANON_KEY));
    } catch (e) {
      console.error(e);
      nacteno = true;
      vykresli();
      stav("Nepodařilo se připojit k databázi. Zkuste stránku obnovit.", true);
      $("submit").hidden = true;
      return;
    }
  } else {
    api = demoApi();
    $("demo-banner").hidden = false;
  }

  await obnov();
  api.sleduj(() => obnov());
  // Pojistka, kdyby živé aktualizace vypadly: obnovit při návratu na stránku a každou minutu
  document.addEventListener("visibilitychange", () => { if (!document.hidden) obnov(); });
  setInterval(() => { if (!document.hidden) obnov(); }, 60000);
}

start();
