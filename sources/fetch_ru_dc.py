#!/usr/bin/env python3
"""
Download the Synodal "неканонические" books from ru.wikisource.org (public domain,
1876 text) and write them in the same VPL format as russyn_vpl.txt:
    TOB 1:1 text...
Raw wikitext is kept in ru_dc_raw/ so the conversion can be re-run offline
(python3 fetch_ru_dc.py --offline).
"""
import json
import os
import re
import sys
import subprocess
import time

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "ru_dc_raw")
# code -> wikisource page
PAGES = {
    "1ES": "Вторая книга Ездры",
    "TOB": "Книга Товита",
    "JDT": "Книга Иудифи",
    "WIS": "Книга Премудрости Соломона",
    "SIR": "Книга Премудрости Иисуса, сына Сирахова",
    "LJE": "Послание Иеремии",
    "BAR": "Книга пророка Варуха",
    "1MA": "Первая книга Маккавейская",
    "2MA": "Вторая книга Маккавейская",
    "3MA": "Третья книга Маккавейская",
    "4ES": "Третья книга Ездры",
}


def fetch(title):
    # curl rather than urllib: python.org builds on macOS ship without CA certificates
    out = subprocess.run(
        ["curl", "-sfL", "-m", "60", "-A", "bible-source-fetch/1.0", "-G", "https://ru.wikisource.org/w/api.php",
         "--data-urlencode", "action=query", "--data-urlencode", "prop=revisions",
         "--data-urlencode", "rvprop=content", "--data-urlencode", "rvslots=main",
         "--data-urlencode", "titles=" + title, "--data-urlencode", "format=json",
         "--data-urlencode", "redirects=1"],
        check=True, capture_output=True).stdout
    page = next(iter(json.loads(out)["query"]["pages"].values()))
    return page["revisions"][0]["slots"]["main"]["*"]


def strip_templates(s):
    """Remove {{...}} (possibly nested) except nothing is kept: parallels, links, markers."""
    out, depth, i = [], 0, 0
    while i < len(s):
        if s.startswith("{{", i):
            depth += 1; i += 2
        elif s.startswith("}}", i) and depth:
            depth -= 1; i += 2
        else:
            if depth == 0:
                out.append(s[i])
            i += 1
    return "".join(out)


def clean(s):
    s = re.sub(r"<ref[^>]*>.*?</ref>", "", s, flags=re.S)
    s = re.sub(r"<[^>]+>", "", s)
    s = strip_templates(s)
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    s = s.replace("'''", "").replace("''", "")
    s = re.sub(r"^=+.*?=+\s*$", "", s, flags=re.M)
    s = s.replace("&nbsp;", " ")
    s = re.sub(r"\s*Категория:.*$", "", s, flags=re.S)  # category / interwiki links after the last verse
    return re.sub(r"\s+", " ", s).strip()


def parse(code, wikitext):
    parts = re.split(r"\{\{стих\|глава=(\d+)\|стих=(\d+)\}\}", wikitext)
    rows = []
    for i in range(1, len(parts), 3):
        c, v, body = int(parts[i]), int(parts[i + 1]), parts[i + 2]
        # a heading of the next chapter belongs to no verse
        body = re.split(r"\n=+\s*Глава", body)[0]
        text = clean(body)
        rows.append((c, v, text))
    return rows


def main():
    offline = "--offline" in sys.argv
    os.makedirs(RAW, exist_ok=True)
    lines = []
    for code, title in PAGES.items():
        path = os.path.join(RAW, code + ".wiki")
        if not os.path.exists(path) or (not offline) or os.path.getsize(path) == 0:
            text = fetch(title)  # only create the file once the download worked
            with open(path, "w", encoding="utf-8") as f:
                f.write(text)
            time.sleep(2)  # be polite to the Wikimedia API
        with open(path, encoding="utf-8") as f:
            rows = parse(code, f.read())
        chapters = {}
        for c, v, t in rows:
            chapters.setdefault(c, []).append(v)
        print(f"{code} {title}: {len(chapters)} глав, {len(rows)} стихов")
        lines += [f"{code} {c}:{v} {t}" for c, v, t in rows]
    with open(os.path.join(HERE, "russyn_dc_vpl.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")


if __name__ == "__main__":
    main()
