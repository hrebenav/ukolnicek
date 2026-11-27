# Úkolníček: Verča & Míla ✅

Společný seznam úkolů pro Verču a Mílu. Oba můžou přidávat úkoly sobě i tomu druhému, odškrtávat je i mazat.
Nikdo se nepřihlašuje, stačí znát odkaz.

## Jak to funguje

- Úvodní stránka má tři sloupce: **Verča**, **Míla** a **Oba** – vedle sebe i na telefonu.
- Nový úkol se přidává tlačítkem **+ Přidat úkol** (na telefonu kulaté **+** vpravo dole).
- Klepnutím na úkol se otevře okno, kde jde úkol **upravit** (název, popis, pro koho, termín, fotka) nebo **smazat**.
- K úkolu jde přidat **fotku** (zmenší se na max. 1280 px a uloží do databáze, v seznamu je malý náhled).
- Úkol má **název**, nepovinný **krátký popis** (max. 200 znaků) a nepovinný **termín**.
- Při přidání se vždy vybírá, **pro koho** úkol je (Verču / Mílu / Oba).
- Úkoly s nejbližším termínem jsou nahoře. Termín do 2 dnů je žlutý, po termínu červený.
- Odškrtnuté úkoly se přesunou do sbalené sekce **Hotovo** v daném sloupci a zůstávají tam.
- Přepínač **Jsem Verča / Míla** si každý nastaví jednou (pamatuje si ho prohlížeč). Podle něj se ukazuje, kdo co přidal a odškrtl.
- Mazání chce dvě klepnutí (Smazat → Opravdu smazat?), ať se nic nesmaže omylem.
- Změny se druhému ukážou hned, bez obnovování stránky.
- Když úkol s termínem není do termínu odškrtnutý, přijde ráno po termínu **e-mail** tomu, čí úkol je (u „Oba“ oběma). Viz níže.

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
3. Za minutu bude stránka na `https://hrebenav.github.io/ukolnicek/`.

### 3. E-mailová upozornění (GitHub Actions)

Každé ráno kolem 6–7 h se spustí [`scripts/upozorneni.py`](scripts/upozorneni.py). Najde úkoly, kterým **včera** vypršel termín
a nejsou odškrtnuté, a pošle e-mail tomu, čí úkol je. Za jeden úkol přijde upozornění jen jednou;
v e-mailu je pro přehled i seznam starších úkolů, které jsou pořád po termínu.

E-mailové adresy a heslo k odesílání **nepatří do repozitáře** (je veřejný). Zadávají se jako tajné proměnné:
**Settings → Secrets and variables → Actions → New repository secret**.

| Secret | Co do něj |
| --- | --- |
| `EMAIL_VERCA` | e-mail Verči |
| `EMAIL_MILA` | e-mail Míly |
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `465` |
| `SMTP_USER` | Gmail adresa, ze které se posílá |
| `SMTP_PASS` | **heslo aplikace** k té Gmail adrese (ne běžné heslo) |

Heslo aplikace pro Gmail: <https://myaccount.google.com/apppasswords> (účet musí mít zapnuté dvoufázové ověření) →
název třeba `ukolnicek` → **Vytvořit** → zkopírovat 16místný kód do `SMTP_PASS`.

**Vyzkoušení:** záložka **Actions → Upozornění na nesplněné úkoly → Run workflow** pošle oběma zkušební e-mail.

Pozor: GitHub automaticky vypne naplánované spouštění, když se v repozitáři 60 dní nic nezmění. Pak stačí v záložce **Actions** kliknout na **Enable workflow**.

## Bezpečnost

Kdo zná odkaz, může seznam číst i upravovat. Stránka je skrytá před vyhledávači (`noindex`), ale odkaz neposílej dál, než je potřeba.
Úkoly jde upravovat i mazat.

## Fotky a úpravy

Pokud tabulka vznikla dřív, spusť jednou v SQL Editoru [`fotky-a-upravy.sql`](fotky-a-upravy.sql) (přidá sloupce na fotky a povolí úpravy).

## Přejmenování Veru → Verča

Pokud tabulka vznikla ještě s „Veru“, spusť jednou v SQL Editoru [`prejmenovani-verca.sql`](prejmenovani-verca.sql).

## Technicky

Čisté HTML/CSS/JS bez sestavování (`index.html`, `app.js`, `styles.css`). Data jsou v tabulce `ukoly` v Supabase,
živé změny přes Supabase Realtime (pro jistotu se seznam obnovuje i každou minutu a při návratu na stránku).
Lokálně stačí spustit `python3 -m http.server` a otevřít <http://localhost:8000>.
