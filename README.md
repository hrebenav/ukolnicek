# Veru & Míla ✅

Společný seznam úkolů pro Veru a Mílu. Oba můžou přidávat úkoly sobě i tomu druhému, odškrtávat je i mazat.
Nikdo se nepřihlašuje, stačí znát odkaz.

## Jak to funguje

- Úvodní stránka má tři sloupce: **Veru**, **Míla** a **Oba**.
- Úkol má **název**, nepovinný **krátký popis** (max. 200 znaků) a nepovinný **termín**.
- Při přidání se vždy vybírá, **pro koho** úkol je (Veru / Mílu / Oba).
- Úkoly s nejbližším termínem jsou nahoře. Termín do 2 dnů je žlutý, po termínu červený.
- Odškrtnuté úkoly se přesunou do sbalené sekce **Hotovo** v daném sloupci a zůstávají tam.
- Přepínač **Jsem Veru / Míla** si každý nastaví jednou (pamatuje si ho prohlížeč). Podle něj se ukazuje, kdo co přidal a odškrtl.
- Mazání chce dvě kliknutí (× → „Smazat?“), ať se nic nesmaže omylem.
- Změny se druhému ukážou hned, bez obnovování stránky.

## Zprovoznění (jednorázově, cca 5 minut)

### 1. Databáze Supabase

Stránka používá **stejný Supabase projekt jako Aktivity**, jen vlastní tabulku `ukoly`. Nový účet ani projekt není potřeba.

1. Na <https://supabase.com> otevři projekt, který používají Aktivity.
2. Vlevo **SQL Editor** → vlož celý obsah souboru [`supabase-setup.sql`](supabase-setup.sql) → **Run**.

Údaje k projektu už jsou v [`config.js`](config.js). Kdyby se stránka měla přesunout do jiného projektu, stačí tam přepsat **Project URL** a **publishable / anon** klíč.
Anon klíč je veřejný a smí být v repozitáři. Dokud je `config.js` prázdný, stránka běží v DEMO režimu a data ukládá jen v daném prohlížeči.

### 2. Zveřejnění přes GitHub Pages

1. V repozitáři na GitHubu: **Settings → Pages**.
2. **Source:** *Deploy from a branch*, **Branch:** `main`, složka `/ (root)` → **Save**.
3. Za minutu bude stránka na `https://hrebenav.github.io/<název-repozitáře>/`.

## Bezpečnost

Kdo zná odkaz, může seznam číst i upravovat. Stránka je skrytá před vyhledávači (`noindex`), ale odkaz neposílej dál, než je potřeba.
Upravit jde jen odškrtnutí; název a popis existujícího úkolu přepsat nejde (smazat a přidat znovu ano).

## Technicky

Čisté HTML/CSS/JS bez sestavování (`index.html`, `app.js`, `styles.css`). Data jsou v tabulce `ukoly` v Supabase,
živé změny přes Supabase Realtime (pro jistotu se seznam obnovuje i každou minutu a při návratu na stránku).
Lokálně stačí spustit `python3 -m http.server` a otevřít <http://localhost:8000>.
