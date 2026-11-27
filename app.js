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
const FOTO_MAX = 1280; // delší strana fotky v px
const NAHLED_MAX = 320; // delší strana náhledu v seznamu

const IKONA_FOTO =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/></svg>';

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
    return true;
  } catch {
    return false; /* soukromé okno, plné úložiště apod. */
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
const platnaFotka = (s) => typeof s === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s);

const clovek = (n) => (LIDE.includes(n) ? `<b class="${n === "Verča" ? "p-veru" : "p-mila"}">${n}</b>` : "");
const sloveso = (n, ona, on) => (n === "Verča" ? ona : on);

function stav(zprava, chyba) {
  const el = $("status");
  el.hidden = !zprava;
  el.textContent = zprava || "";
  el.classList.toggle("err", !!chyba);
}

// ---------- Fotky: zmenšení v prohlížeči ----------

function nactiObrazek(soubor) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(soubor);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("obrázek nejde načíst"));
    };
    img.src = url;
  });
}

function zmensi(img, max, kvalita) {
  const pomer = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * pomer));
  const h = Math.max(1, Math.round(img.naturalHeight * pomer));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return c.toDataURL("image/jpeg", kvalita);
}

async function pripravFotku(soubor) {
  const { img, url } = await nactiObrazek(soubor);
  try {
    let foto = zmensi(img, FOTO_MAX, 0.8);
    if (foto.length > 1400000) foto = zmensi(img, 1024, 0.7);
    const male = zmensi(img, NAHLED_MAX, 0.7);
    return { foto, male };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------- Data: Supabase ----------

const SLOUPCE_SEZNAMU = "id, created_at, nazev, popis, pro, pridal, termin, hotovo_at, hotovo_kdo, foto_male";

function supabaseApi(client) {
  const tbl = () => client.from("ukoly");
  return {
    async nacti() {
      const { data, error } = await tbl().select(SLOUPCE_SEZNAMU).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    async fotka(id) {
      const { data, error } = await tbl().select("foto").eq("id", id).maybeSingle();
      if (error) throw error;
      return data?.foto ?? null;
    },
    async pridej(u) {
      const { error } = await tbl().insert(u);
      if (error) throw error;
    },
    async uprav(id, zmeny) {
      const { error } = await tbl().update(zmeny).eq("id", id);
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
  const save = (rows) => {
    if (!lsSet(LS_DEMO, rows)) throw new Error("Úložiště prohlížeče je plné.");
  };
  return {
    async nacti() {
      return load()
        .map(({ foto, ...r }) => r)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async fotka(id) {
      return load().find((r) => r.id === id)?.foto ?? null;
    },
    async pridej(u) {
      save([...load(), { ...u, id: crypto.randomUUID(), created_at: new Date().toISOString(), hotovo_at: null, hotovo_kdo: null }]);
    },
    async uprav(id, zmeny) {
      save(load().map((r) => (r.id === id ? { ...r, ...zmeny } : r)));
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
const fotkyCache = new Map();

// ---------- Vykreslení ----------

function stitekTerminu(s) {
  if (!platnyTermin(s)) return "";
  const rozdil = Math.round((terminTs(s) - dnesNula()) / DEN);
  const text = rozdil < 0 ? `<span class="pre">po termínu · </span>${kratce(terminTs(s))}` : rozdil === 0 ? "dnes" : rozdil === 1 ? "zítra" : `do ${kratce(terminTs(s))}`;
  return `<span class="due ${rozdil < 0 ? "late" : rozdil <= 2 ? "soon" : ""}">${text}</span>`;
}

function kdoText(u) {
  if (u.hotovo_at) return LIDE.includes(u.hotovo_kdo) ? `${sloveso(u.hotovo_kdo, "odškrtla", "odškrtl")} ${clovek(u.hotovo_kdo)} · ${kdy(u.hotovo_at)}` : "";
  return LIDE.includes(u.pridal) ? `${sloveso(u.pridal, "přidala", "přidal")} ${clovek(u.pridal)} · ${kdy(u.created_at)}` : "";
}

function radek(u) {
  const hotovo = !!u.hotovo_at;
  const nahled = platnaFotka(u.foto_male) ? u.foto_male : null;
  const termin = hotovo ? "" : stitekTerminu(u.termin);
  const ikonaFoto = hotovo && nahled ? `<span class="has-photo" title="Má fotku">${IKONA_FOTO}</span>` : "";
  const kdo = kdoText(u);
  return `<li class="item ${hotovo ? "done" : ""}">
    ${nahled && !hotovo ? `<img class="thumb" src="${esc(nahled)}" alt="" data-open="${esc(u.id)}" loading="lazy">` : ""}
    <input type="checkbox" class="check" data-id="${esc(u.id)}" ${hotovo ? "checked" : ""} aria-label="Hotovo: ${esc(u.nazev)}">
    <button type="button" class="open" data-open="${esc(u.id)}" aria-label="Upravit: ${esc(u.nazev)}">
      <span class="t">${esc(u.nazev)}</span>
      ${u.popis ? `<span class="d">${esc(u.popis)}</span>` : ""}
    </button>
    <div class="foot">${termin}${ikonaFoto}${kdo ? `<span class="who">${kdo}</span>` : ""}</div>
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
    const odznak = zbyvajici.length
      ? `<span class="num">${zbyvajici.length}</span><span class="lbl"> zbývá</span>`
      : `<span class="num">✓</span><span class="lbl"> hotovo</span>`;
    return `<section class="col ${c.cls}" aria-label="Úkoly ${c.title}">
      <div class="col-head">
        <span class="av ${c.av.length > 1 ? "both" : ""}" aria-hidden="true">${c.av}</span>
        <h2>${c.title}</h2>
        ${nacteno ? `<span class="badge">${odznak}</span>` : ""}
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

// ---------- Okno pro přidání / úpravu ----------

const dlg = $("dlg");
let ed = null; // { id | null, pro, foto: {zmena, foto, male} }

function nastavPro(pro) {
  ed.pro = pro;
  document.querySelectorAll("[data-owner]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.owner === pro));
  lzeUlozit();
}

function ukazFotku(src) {
  $("f-photo-box").hidden = !src;
  $("f-file-label").hidden = !!src;
  if (src) $("f-photo").src = src;
  else $("f-photo").removeAttribute("src");
}

function lzeUlozit() {
  $("f-save").disabled = !ed || ed.ukladam || ed.fotkaNacita || !($("f-title").value.trim() && ed.pro);
}

function chybaOkna(text) {
  $("f-err").hidden = !text;
  $("f-err").textContent = text || "";
}

function otevriEditor(u) {
  ed = { id: u?.id ?? null, pro: null, foto: { zmena: false, foto: null, male: null }, smazatPotvrzeni: false };
  $("dlg-title").textContent = u ? "Upravit úkol" : "Nový úkol";
  $("f-save").textContent = u ? "Uložit" : "Přidat";
  $("f-title").value = u?.nazev ?? "";
  $("f-desc").value = u?.popis ?? "";
  $("f-count").textContent = `${$("f-desc").value.length} / 200`;
  $("f-due").value = platnyTermin(u?.termin) ? u.termin : "";
  $("f-due-clear").hidden = !$("f-due").value;
  $("f-file").value = "";
  $("f-delete").hidden = !u;
  $("f-delete").textContent = "Smazat";
  chybaOkna("");
  nastavPro(u?.pro ?? null);

  const meta = u ? [kdoText({ ...u, hotovo_at: null }), u.hotovo_at ? kdoText(u) : ""].filter(Boolean).join(" · ") : "";
  $("f-meta").innerHTML = meta;
  $("f-meta").hidden = !meta;

  const nahled = u && platnaFotka(u.foto_male) ? u.foto_male : null;
  ukazFotku(nahled);
  if (nahled) {
    // Plnou fotku dotáhnout dodatečně (v seznamu je jen malý náhled)
    const id = u.id;
    const hotova = fotkyCache.get(id);
    if (hotova) ukazFotku(hotova);
    else
      api.fotka(id).then((f) => {
        if (!platnaFotka(f)) return;
        fotkyCache.set(id, f);
        if (ed?.id === id && !ed.foto.zmena) ukazFotku(f);
      }).catch((e) => console.error(e));
  }

  lzeUlozit();
  dlg.showModal();
  if (!u) $("f-title").focus();
}

function zavriEditor() {
  if (dlg.open) dlg.close();
  ed = null;
}

$("f-title").addEventListener("input", lzeUlozit);
$("f-desc").addEventListener("input", () => ($("f-count").textContent = `${$("f-desc").value.length} / 200`));
$("f-due").addEventListener("input", () => ($("f-due-clear").hidden = !$("f-due").value));
$("f-due-clear").addEventListener("click", () => {
  $("f-due").value = "";
  $("f-due-clear").hidden = true;
});

$("f-file").addEventListener("change", async () => {
  const soubor = $("f-file").files?.[0];
  if (!soubor || !ed) return;
  chybaOkna("");
  ed.fotkaNacita = true;
  $("f-file-label").classList.add("busy");
  lzeUlozit();
  try {
    const { foto, male } = await pripravFotku(soubor);
    if (!ed) return;
    ed.foto = { zmena: true, foto, male };
    ukazFotku(foto);
  } catch (e) {
    console.error(e);
    chybaOkna("Tuhle fotku se nepodařilo načíst. Zkuste jinou (JPG nebo PNG).");
  } finally {
    $("f-file").value = "";
    $("f-file-label").classList.remove("busy");
    if (ed) { ed.fotkaNacita = false; lzeUlozit(); }
  }
});

$("f-photo-remove").addEventListener("click", () => {
  ed.foto = { zmena: true, foto: null, male: null };
  ukazFotku(null);
});

$("f-delete").addEventListener("click", async () => {
  if (!ed?.id) return;
  if (!ed.smazatPotvrzeni) {
    ed.smazatPotvrzeni = true;
    $("f-delete").textContent = "Opravdu smazat?";
    return;
  }
  const id = ed.id;
  ed.ukladam = true;
  lzeUlozit();
  try {
    await api.smaz(id);
    fotkyCache.delete(id);
    zavriEditor();
    obnov();
  } catch (e) {
    console.error(e);
    chybaOkna("Úkol se nepodařilo smazat. Zkuste to prosím znovu.");
    ed.ukladam = false;
    lzeUlozit();
  }
});

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!ed) return;
  const nazev = $("f-title").value.trim();
  if (!nazev || !ed.pro) return;
  const data = { nazev, popis: $("f-desc").value.trim(), pro: ed.pro, termin: $("f-due").value || null };
  if (ed.foto.zmena) Object.assign(data, { foto: ed.foto.foto, foto_male: ed.foto.male });

  ed.ukladam = true;
  $("f-save").textContent = "Ukládám…";
  lzeUlozit();
  chybaOkna("");
  try {
    if (ed.id) {
      await api.uprav(ed.id, data);
      if (ed.foto.zmena) {
        if (ed.foto.foto) fotkyCache.set(ed.id, ed.foto.foto);
        else fotkyCache.delete(ed.id);
      }
    } else {
      await api.pridej({ ...data, pridal: ja });
    }
    zavriEditor();
    stav("");
    obnov();
  } catch (err) {
    console.error(err);
    chybaOkna(
      ed.foto.zmena && ed.foto.foto
        ? "Úkol se neuložil. Zkuste to znovu, případně s menší fotkou."
        : "Úkol se neuložil. Zkontrolujte připojení a zkuste to znovu.",
    );
    ed.ukladam = false;
    $("f-save").textContent = ed.id ? "Uložit" : "Přidat";
    lzeUlozit();
  }
});

dlg.addEventListener("click", (e) => {
  if (e.target === dlg) zavriEditor(); // klik mimo okno
});
dlg.addEventListener("close", () => (ed = null));

// ---------- Ovládání ----------

document.addEventListener("change", (e) => {
  const id = e.target.classList?.contains("check") && e.target.dataset.id;
  if (!id) return;
  proved(() => api.odskrtni(id, e.target.checked, ja), "Změna se neuložila. Zkuste to prosím znovu.");
});

document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-open], [data-new], [data-close], [data-me], [data-owner]");
  if (!t) return;
  if (t.dataset.open) {
    const u = ukoly.find((x) => x.id === t.dataset.open);
    if (u) otevriEditor(u);
  } else if (t.hasAttribute("data-new")) {
    otevriEditor(null);
  } else if (t.hasAttribute("data-close")) {
    zavriEditor();
  } else if (t.dataset.me) {
    ja = t.dataset.me;
    lsSet(LS_JA, ja);
    document.querySelectorAll("[data-me]").forEach((b) => b.setAttribute("aria-pressed", b === t));
  } else if (t.dataset.owner && ed) {
    nastavPro(t.dataset.owner);
  }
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
      document.querySelectorAll("[data-new]").forEach((b) => (b.hidden = true));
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
  setInterval(() => { if (!document.hidden && !dlg.open) obnov(); }, 60000);
}

start();
