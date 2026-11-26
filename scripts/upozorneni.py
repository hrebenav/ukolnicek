"""Ranní e-mailová upozornění na úkoly, které nebyly splněny do termínu.

Spouští se každé ráno přes GitHub Actions (.github/workflows/upozorneni.yml).
Upozornění přijde den po termínu, jen jednou za úkol. Úkol „Oba“ dostanou oba.
V e-mailu jsou pro přehled i starší úkoly, které jsou pořád po termínu.

Potřebné proměnné prostředí (GitHub → Settings → Secrets and variables → Actions):
  EMAIL_VERCA, EMAIL_MILA            – kam posílat
  SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS  – odkud posílat (např. Gmail + heslo aplikace)
Nepovinné:
  SMTP_FROM   – adresa odesílatele (jinak SMTP_USER)
  TEST=1      – pošle zkušební e-mail oběma, i když nic nevypršelo
"""

import datetime as dt
import html
import json
import os
import re
import smtplib
import ssl
import sys
import urllib.parse
import urllib.request
from email.message import EmailMessage
from pathlib import Path
from zoneinfo import ZoneInfo

ADRESA_STRANKY = "https://hrebenav.github.io/ukolnicek/"
LIDE = {"Verča": "EMAIL_VERCA", "Míla": "EMAIL_MILA"}
OSLOVENI = {"Verča": "Verčo", "Míla": "Mílo"}


def supabase_udaje():
    cfg = (Path(__file__).resolve().parent.parent / "config.js").read_text(encoding="utf-8")
    url = re.search(r'SUPABASE_URL\s*=\s*"([^"]*)"', cfg).group(1)
    key = re.search(r'SUPABASE_ANON_KEY\s*=\s*"([^"]*)"', cfg).group(1)
    if not url or not key:
        sys.exit("config.js nemá vyplněné údaje k Supabase.")
    return url, key


def nesplnene_po_terminu(dnes):
    url, key = supabase_udaje()
    dotaz = urllib.parse.urlencode(
        {"select": "nazev,popis,pro,termin", "hotovo_at": "is.null", "termin": f"lt.{dnes.isoformat()}", "order": "termin.asc"}
    )
    req = urllib.request.Request(f"{url}/rest/v1/ukoly?{dotaz}", headers={"apikey": key, "Authorization": f"Bearer {key}"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def datum(s):
    d = dt.date.fromisoformat(s)
    return f"{d.day}. {d.month}."


def sestav_email(jmeno, nove, starsi, test):
    if nove:
        predmet = f"Úkolníček: nesplněný úkol – {nove[0]['nazev']}" if len(nove) == 1 else f"Úkolníček: {len(nove)} {'nesplněné úkoly' if len(nove) < 5 else 'nesplněných úkolů'}"
    else:
        predmet = "Úkolníček: zkušební upozornění"

    def polozka_txt(u):
        komu = " (společný)" if u["pro"] == "Oba" else ""
        popis = f"\n    {u['popis']}" if u.get("popis") else ""
        return f"  • {u['nazev']}{komu} – termín {datum(u['termin'])}{popis}"

    def polozka_html(u):
        komu = ' <span style="color:#3d8a6b">(společný)</span>' if u["pro"] == "Oba" else ""
        popis = f'<div style="color:#736c82;font-size:14px">{html.escape(u["popis"])}</div>' if u.get("popis") else ""
        return (
            f'<li style="margin:0 0 10px"><b>{html.escape(u["nazev"])}</b>{komu}'
            f' <span style="color:#c2401f;font-weight:700">termín {datum(u["termin"])}</span>{popis}</li>'
        )

    osloveni = OSLOVENI.get(jmeno, jmeno)
    txt = [f"Ahoj {osloveni},", ""]
    htm = [f"<p>Ahoj {html.escape(osloveni)},</p>"]
    if test and not nove:
        txt += ["tohle je jen zkušební e-mail. Upozornění na nesplněné úkoly fungují.", ""]
        htm += ["<p>tohle je jen zkušební e-mail. Upozornění na nesplněné úkoly fungují.</p>"]
    if nove:
        txt += ["včera vypršel termín a úkol ještě není odškrtnutý:" if len(nove) == 1 else "včera vypršel termín u těchto úkolů a ještě nejsou odškrtnuté:"]
        txt += [polozka_txt(u) for u in nove] + [""]
        htm += ["<p>včera vypršel termín a úkol ještě není odškrtnutý:</p>" if len(nove) == 1 else "<p>včera vypršel termín u těchto úkolů a ještě nejsou odškrtnuté:</p>"]
        htm += ['<ul style="padding-left:20px">' + "".join(polozka_html(u) for u in nove) + "</ul>"]
    if starsi:
        txt += ["Pořád po termínu je i:"] + [polozka_txt(u) for u in starsi] + [""]
        htm += ["<p>Pořád po termínu je i:</p>", '<ul style="padding-left:20px">' + "".join(polozka_html(u) for u in starsi) + "</ul>"]
    txt += [f"Seznam úkolů: {ADRESA_STRANKY}", "", "Když je úkol hotový, stačí ho na stránce odškrtnout. Když termín už neplatí, smaž ho a přidej znovu s novým datem."]
    htm += [
        f'<p><a href="{ADRESA_STRANKY}" style="display:inline-block;background:#5b4b8a;color:#fff;padding:9px 18px;border-radius:999px;text-decoration:none;font-weight:700">Otevřít seznam úkolů</a></p>',
        '<p style="color:#736c82;font-size:13px">Když je úkol hotový, stačí ho na stránce odškrtnout. Když termín už neplatí, smaž ho a přidej znovu s novým datem.</p>',
    ]
    telo_html = '<div style="font-family:Nunito,Segoe UI,Arial,sans-serif;font-size:15px;color:#2a2536;max-width:560px">' + "".join(htm) + "</div>"
    return predmet, "\n".join(txt), telo_html


def main():
    test = os.environ.get("TEST") == "1"
    dnes = dt.datetime.now(ZoneInfo("Europe/Prague")).date()
    vcera = dnes - dt.timedelta(days=1)
    ukoly = nesplnene_po_terminu(dnes)

    zpravy = []
    for jmeno, promenna in LIDE.items():
        adresa = "".join(os.environ.get(promenna, "").split())
        if not adresa:
            print(f"Chybí {promenna}, {jmeno} upozornění nedostane.")
            continue
        moje = [u for u in ukoly if u["pro"] in (jmeno, "Oba")]
        nove = [u for u in moje if u["termin"] == vcera.isoformat()]
        starsi = [u for u in moje if u["termin"] != vcera.isoformat()]
        if not nove and not test:
            print(f"{jmeno}: nic nového po termínu.")
            continue
        zpravy.append((jmeno, adresa, *sestav_email(jmeno, nove, starsi, test)))

    if not zpravy:
        return

    host = "".join(os.environ["SMTP_HOST"].split()).lower()
    if "gmail" in host or "googlemail" in host:  # „gmail“, „gmail.com“, adresa @gmail.com apod.
        host = "smtp.gmail.com"
    elif not host.startswith("smtp."):
        print("Pozor: SMTP_HOST obvykle začíná „smtp.“ (u Gmailu smtp.gmail.com).")
    port = int((os.environ.get("SMTP_PORT") or "465").strip())
    # Heslo aplikace od Googlu se kopíruje s mezerami (často nezlomitelnými) – ty pryč
    user = "".join(os.environ["SMTP_USER"].split())
    heslo = "".join(os.environ["SMTP_PASS"].replace("\u00a0", " ").split())
    odesilatel = "".join((os.environ.get("SMTP_FROM") or user).split())
    ctx = ssl.create_default_context()
    smtp = smtplib.SMTP_SSL(host, port, context=ctx, timeout=30) if port == 465 else smtplib.SMTP(host, port, timeout=30)
    with smtp:
        if port != 465:
            smtp.starttls(context=ctx)
        print(f"Přihlašuji se k {host}:{port} jako {user.split('@')[0][:2]}…@{user.split('@')[-1]}, heslo má {len(heslo)} znaků"
              f"{' (jen písmena – vypadá jako heslo aplikace)' if heslo.isalpha() and len(heslo) == 16 else ''}.")
        try:
            smtp.login(user, heslo)
        except smtplib.SMTPAuthenticationError as e:
            sys.exit(f"E-mailový server odmítl jméno nebo heslo: {e.smtp_code} {e.smtp_error.decode(errors='replace')}")
        except smtplib.SMTPServerDisconnected:
            sys.exit("E-mailový server při přihlašování ukončil spojení. Zkontroluj SMTP_HOST, SMTP_USER a SMTP_PASS (u Gmailu musí být heslo aplikace).")
        for jmeno, adresa, predmet, txt, htm in zpravy:
            msg = EmailMessage()
            msg["Subject"] = predmet
            msg["From"] = f"Úkolníček <{odesilatel}>"
            msg["To"] = adresa
            msg.set_content(txt)
            msg.add_alternative(htm, subtype="html")
            smtp.send_message(msg)
            print(f"{jmeno}: odesláno ({predmet}).")


if __name__ == "__main__":
    main()
