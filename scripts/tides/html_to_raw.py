#!/usr/bin/env python3
"""
Transcrit la page « Tides » de l'office de tourisme de Saint-Malo (HTML enregistré
en local) vers le format brut attendu par generate.py : une ligne "MONTH=NN" puis
une ligne de tableau par jour.

Pourquoi : recopier douze tables à la main est la seule étape du rituel annuel où
une faute de frappe peut passer. Ce script ne calcule rien et n'invente rien : il
recopie les cellules de la page, dans l'ordre, telles qu'elles sont publiées.

Usage (en local, jamais depuis Vercel) :
  curl -sL -A "Mozilla/5.0" -o /tmp/tides.html \
    https://www.saint-malo-tourisme.co.uk/pack-your-bags/practical-information/tides/
  python3 scripts/tides/html_to_raw.py /tmp/tides.html 2027 > scripts/tides/tides-2027-raw.txt
  python3 scripts/tides/generate.py 2027

⚠️ La page publie douze mois glissants à partir du mois courant : fin décembre N,
elle va de décembre N à novembre N+1. Décembre N+1 n'apparaît qu'en janvier N+1 :
relancer alors les trois commandes ci-dessus pour compléter l'année.

Contrôles : le jour de la semaine affiché doit être celui de la date (sinon la
table n'est pas celle de l'année demandée), les jours de chaque mois doivent se
suivre sans trou à partir du 1er, et chaque mois publié doit être complet.
"""
import calendar
import html
import re
import sys
from datetime import date

if len(sys.argv) != 3:
    sys.exit("usage: html_to_raw.py <page.html> <ANNÉE>")
SRC, YEAR = sys.argv[1], int(sys.argv[2])
WEEKDAYS = ["Mon.", "Tue.", "Wed.", "Thu.", "Fri.", "Sat.", "Sun."]

page = open(SRC, encoding="utf-8").read()
ROW = re.compile(r'<tr data-day="(\d{4})-(\d{2})-(\d{2})">(.*?)</tr>', re.S)
CELL = re.compile(r"<td[^>]*>(.*?)</td>", re.S)


def cell_text(fragment: str) -> str:
    """'06:30<br/><span…>&#11015;</span>3.66m</span>' → '06:30  ⬇3.66m'."""
    text = re.sub(r"<br\s*/?>", "  ", fragment)
    text = re.sub(r"<[^>]+>", "", text)
    return html.unescape(text).strip()


months: dict[int, list[list[str]]] = {}
errors: list[str] = []
for y, m, d, body in ROW.findall(page):
    if int(y) != YEAR:
        continue
    month, day = int(m), int(d)
    cells = [cell_text(c) for c in CELL.findall(body)]
    if len(cells) != 6:
        errors.append(f"{y}-{m}-{d}: {len(cells)} cellules, attendu 6")
        continue
    expected = f"{WEEKDAYS[date(YEAR, month, day).weekday()]} {day:02d}"
    if cells[0] != expected:
        errors.append(f"{y}-{m}-{d}: libellé {cells[0]!r}, attendu {expected!r}")
    rows = months.setdefault(month, [])
    if len(rows) != day - 1:
        errors.append(f"{y}-{m}-{d}: jour hors séquence (ligne {len(rows) + 1} du mois)")
    rows.append(cells)

if not months:
    errors.append(f"aucune ligne pour {YEAR} dans {SRC}")
for month, rows in months.items():
    expected_days = calendar.monthrange(YEAR, month)[1]
    if len(rows) != expected_days:
        errors.append(f"{YEAR}-{month:02d}: {len(rows)} jours, attendu {expected_days}")
if months and sorted(months) != list(range(min(months), max(months) + 1)):
    errors.append(f"mois non contigus : {sorted(months)}")

if errors:
    print(f"!!! {len(errors)} anomalies, rien n'est écrit :", file=sys.stderr)
    for e in errors[:40]:
        print("  ", e, file=sys.stderr)
    sys.exit(1)

out = []
for month in sorted(months):
    rows = months[month]
    widths = [max(len(r[i]) for r in rows) for i in range(6)]
    out.append(f"MONTH={month:02d}")
    for r in rows:
        out.append("| " + " | ".join(c.ljust(w) for c, w in zip(r, widths)) + " |")
print("\n".join(out))
print(
    f"{YEAR}: mois {min(months):02d}..{max(months):02d}, "
    f"{sum(len(r) for r in months.values())} jours",
    file=sys.stderr,
)
