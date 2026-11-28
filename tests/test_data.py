#!/usr/bin/env python3
"""
Data + link integrity of a built site.

  python3 tests/test_data.py [built_dir]     (default ../1bitclaw/deploy/bible)

Checks the source texts against the published versification specs, that every
cross-reference / verse-map target exists, and that every internal link,
hreflang alternate and sitemap URL in the built site resolves to a file.
"""
import json
import os
import re
import sys
from html.parser import HTMLParser

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import bible_data as D  # noqa: E402
from books import BOOKS, BY_CODE, EN_MISSING, RU_MISSING  # noqa: E402

OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "..", "..", "1bitclaw", "deploy", "bible"))
failures = []


def check(cond, msg):
    if not cond:
        failures.append(msg)
    return cond


def section(title):
    print(f"· {title}", flush=True)


# ── source texts ─────────────────────────────────────────────────────────────
section("source texts vs versification specs")
EXPECTED_TOTAL = {"ru": 31169, "en": 31102}  # the 66 canonical books
# Non-canonical books: {code: chapters}. Counted from the sources. Some exist in one language only
# (books.EN_MISSING / RU_MISSING); KJV prints the Letter of Jeremiah as Baruch 6 (spec: BAR 6:1-73 = LJE 1:1-73).
# Where a Russian text has no verse numbers (Jubilees, Didache, Barnabas) a sentence is a verse.
EXPECTED_DC_TOTAL = {"ru": 10009, "en": 9491}
EXPECTED_DC_CHAPTERS = {
    "ru": {"1ES": 9, "TOB": 14, "JDT": 16, "WIS": 19, "SIR": 51, "BAR": 5, "LJE": 1, "1MA": 16, "2MA": 15, "3MA": 7, "4ES": 16,
           "S3Y": 1, "SUS": 1, "BEL": 1, "MAN": 1, "4MA": 18, "ENO": 67, "JUB": 50, "VIS": 6, "SSJ": 1, "SSR": 1, "RIT": 6, "DID": 16, "BRN": 21},
    "en": {"1ES": 9, "TOB": 14, "JDT": 16, "WIS": 19, "SIR": 51, "BAR": 6, "1MA": 16, "2MA": 15, "3MA": 7, "4ES": 16,
           "ESG": 7, "S3Y": 1, "SUS": 1, "BEL": 1, "MAN": 1, "PS2": 1, "4MA": 18, "ENO": 108, "VIS": 6, "SSJ": 1, "RIT": 6, "DID": 16, "BRN": 21,
           "1CL": 65, "2CL": 20, "HER": 99, "IRE": 1},
}
# Chapters where the text legitimately differs from the spec's max verse:
# Synodal prints LXX additions as numbered verses (Josh 24:34-36, Prov 4:28-29,
# 13:26); KJV has 14 verses in 3 John and 17 in Rev 12 (modern editions 15/18).
KNOWN = {"ru": {("JOS", 24), ("PRO", 4), ("PRO", 13)}, "en": {("3JN", 1), ("REV", 12)}}
for lang in D.LANGS:
    text = D.load_text(lang)
    with open(os.path.join(D.SRC, f"vrs_{D.VRS[lang]}.json"), encoding="utf-8") as f:
        spec = json.load(f)["maxVerses"]
    total = sum(len(ch) for c, b in text.items() if not BY_CODE[c]["dc"] for ch in b)
    dc_total = sum(len(ch) for c, b in text.items() if BY_CODE[c]["dc"] for ch in b)
    check(total == EXPECTED_TOTAL[lang], f"{lang}: {total} verses, expected {EXPECTED_TOTAL[lang]}")
    check(dc_total == EXPECTED_DC_TOTAL[lang], f"{lang}: {dc_total} non-canonical verses, expected {EXPECTED_DC_TOTAL[lang]}")
    check({c: len(b) for c, b in text.items() if BY_CODE[c]["dc"]} == EXPECTED_DC_CHAPTERS[lang], f"{lang}: non-canonical chapter counts differ")
    for b in BOOKS:
        if b["code"] not in text:
            check(b["code"] in (EN_MISSING if lang == "en" else RU_MISSING), f"{lang}: {b['code']} missing")
            continue
        chs = text[b["code"]]
        in_spec = not b["dc"]
        if in_spec:
            check(len(chs) == len(spec[b["code"]]), f"{lang} {b['code']}: {len(chs)} chapters vs spec {len(spec[b['code']])}")
        for ci, ch in enumerate(chs, start=1):
            if in_spec and (b["code"], ci) not in KNOWN[lang] and ci <= len(spec[b["code"]]):
                check(len(ch) == int(spec[b["code"]][ci - 1]),
                      f"{lang} {b['code']} {ci}: {len(ch)} verses vs spec {spec[b['code']][ci - 1]}")
            for vi, v in enumerate(ch, start=1):
                ref = f"{lang} {b['code']} {ci}:{vi}"
                check(v.strip(), f"{ref}: empty")
                check(not re.search(r"[<>{}`¶\\|]", v), f"{ref}: stray markup {v[:60]!r}")
                if lang == "ru":
                    if b["dc"]:  # editorial Latin glosses ("perfect.", "LXX") are real; look-alike mixes are not
                        check(not re.search(r"\b(?=\w*[A-Za-z])(?=\w*[А-Яа-яЁё])\w+", v), f"{ref}: mixed Latin/Cyrillic word {v[:60]!r}")
                    else:
                        check(not re.search(r"[A-Za-z]", v), f"{ref}: Latin letters in Russian text {v[:60]!r}")
                else:
                    check(not re.search(r"[А-Яа-яЁё]", v), f"{ref}: Cyrillic in English text {v[:60]!r}")
                # glued words like "каксамого" (the old thiagobodruk text had these)
                check(not re.search(r"[а-яё]{25,}", v, re.I), f"{ref}: suspiciously long word {v[:60]!r}")
                check(not re.search(r"[а-яё][,;:!?][а-яё]", v, re.I), f"{ref}: missing space after punctuation {v[:60]!r}")
    print(f"  {lang}: {total} verses + {dc_total} non-canonical")

# ── versification mapping ────────────────────────────────────────────────────
section("verse mapping ru <-> en")
for src, dst in (("ru", "en"), ("en", "ru")):
    text = D.load_text(src)
    n = missing = roundtrip_bad = dc_n = dc_mapped = 0
    for b in BOOKS:
        if b["code"] not in text:
            continue
        for ci, ch in enumerate(text[b["code"]], start=1):
            for vi in range(1, len(ch) + 1):
                m = D.map_ref(b["code"], ci, vi, src, dst)
                if b["dc"]:  # numbering differs a lot (Sirach); counted apart, only checked for validity
                    dc_n += 1
                    dc_mapped += m is not None
                    if m is not None:
                        check(D.verse_exists(dst, *m), f"map {src} {b['code']} {ci}:{vi} -> {m} does not exist")
                    continue
                n += 1
                if m is None:
                    missing += 1
                    continue
                check(D.verse_exists(dst, *m), f"map {src} {b['code']} {ci}:{vi} -> {m} does not exist")
                back = D.map_ref(*m, dst, src)
                if back != (b["code"], ci, vi):
                    roundtrip_bad += 1
    # merged/split verses (psalm titles, Rom 14/16 ...) make a few round trips lossy
    check(missing < 30, f"{src}->{dst}: {missing} verses without a counterpart")
    check(roundtrip_bad < 400, f"{src}->{dst}: {roundtrip_bad} verses don't round-trip")
    print(f"  {src}->{dst}: {n} verses, {missing} without counterpart, {roundtrip_bad} lossy round trips;"
          f" non-canonical: {dc_mapped}/{dc_n} mapped")

for (code, c, v, src), want in {
    ("PSA", 22, 1, "ru"): ("PSA", 23, 1), ("PSA", 9, 22, "ru"): ("PSA", 10, 1),
    ("ROM", 14, 24, "ru"): ("ROM", 16, 25), ("JON", 2, 1, "ru"): ("JON", 1, 17),
    ("PSA", 23, 1, "en"): ("PSA", 22, 1), ("MAT", 5, 44, "en"): ("MAT", 5, 44),
    ("1KI", 1, 1, "en"): ("1KI", 1, 1),
    ("LJE", 1, 2, "ru"): ("BAR", 6, 2), ("BAR", 6, 2, "en"): ("LJE", 1, 2),
    ("1MA", 1, 1, "ru"): ("1MA", 1, 1), ("TOB", 3, 1, "en"): ("TOB", 3, 1),
}.items():
    got = D.map_ref(code, c, v, src, "en" if src == "ru" else "ru")
    check(got == want, f"map {src} {code} {c}:{v}: got {got}, want {want}")

# ── built site ───────────────────────────────────────────────────────────────
section(f"built site {OUT}")
if not check(os.path.isfile(os.path.join(OUT, "data", "books.json")), "books.json missing — build first"):
    print("\n".join(failures))
    sys.exit(1)
with open(os.path.join(OUT, "data", "books.json"), encoding="utf-8") as f:
    meta = json.load(f)
check(len(meta["books"]) == 96, "books.json: not 96 books")
check(meta["order"]["ru"][66:] == [b["code"] for b in BOOKS[66:] if b["code"] not in RU_MISSING], "ru order: non-canonical books should come last")
check(not set(meta["order"]["en"]) & EN_MISSING and not set(meta["order"]["ru"]) & RU_MISSING, "order: has books the translation lacks")
check(meta["order"]["ru"].index("JAS") == meta["order"]["ru"].index("ACT") + 1, "ru order: James should follow Acts")
by_slug = {b["slug"]: b for b in meta["books"]}


def chapter_json(lang, code, c):
    p = os.path.join(OUT, "data", lang, BY_CODE[code]["slug"], f"{c}.json")
    if not os.path.isfile(p):
        return None
    with open(p, encoding="utf-8") as f:
        return json.load(f)


xref_count = 0
for lang in D.LANGS:
    other = "en" if lang == "ru" else "ru"
    for b in meta["books"]:
        for c in range(1, b["ch"][lang] + 1):
            ch = chapter_json(lang, b["code"], c)
            if not check(ch is not None, f"missing data/{lang}/{b['slug']}/{c}.json"):
                continue
            check(ch["v"] == D.load_text(lang)[b["code"]][c - 1], f"{lang} {b['code']} {c}: verses differ from source")
            for v, refs in ch["x"].items():
                for code, rc, v1, v2 in refs:
                    xref_count += 1
                    target = chapter_json(lang, code, rc)
                    check(target is not None and 1 <= v1 <= v2 <= len(target["v"]),
                          f"xref {lang} {b['code']} {c}:{v} -> {code} {rc}:{v1}-{v2} does not exist")
            for v, m in ch["m"].items():
                if m is not None:
                    target = chapter_json(other, m[0], m[1])
                    check(target is not None and 1 <= m[2] <= len(target["v"]),
                          f"vmap {lang} {b['code']} {c}:{v} -> {m} does not exist")
print(f"  {xref_count} cross-references resolved")


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hrefs, self.alts, self.ids = [], [], set()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            self.ids.add(a["id"])
        if tag == "a" and a.get("href"):
            self.hrefs.append(a["href"])
        if tag == "link" and a.get("rel") in ("alternate", "canonical"):
            self.alts.append(a["href"])


def resolve(url):
    """/bible/... or https://1bitclaw.com/bible/... -> file path inside OUT, or None for other hosts."""
    url = re.sub(r"^https://1bitclaw\.com", "", url).split("#")[0].split("?")[0]
    if not url.startswith("/bible/"):
        return None
    p = os.path.join(OUT, url[len("/bible/"):])
    return os.path.join(p, "index.html") if url.endswith("/") else p


pages = 0
for dirpath, _, files in os.walk(OUT):
    for fn in files:
        if not fn.endswith(".html"):
            continue
        pages += 1
        path = os.path.join(dirpath, fn)
        with open(path, encoding="utf-8") as f:
            parser = Links()
            parser.feed(f.read())
        rel = os.path.relpath(path, OUT)
        for href in parser.hrefs + parser.alts:
            if href.startswith("#"):
                check(href[1:] in parser.ids, f"{rel}: anchor {href} not on page")
                continue
            target = resolve(href)
            if target is not None:
                check(os.path.isfile(target), f"{rel}: broken link {href}")
print(f"  {pages} HTML pages link-checked")

with open(os.path.join(OUT, "sitemap.xml"), encoding="utf-8") as f:
    locs = re.findall(r"<loc>([^<]+)</loc>", f.read())
check(len(locs) == 2 + sum(b["ch"]["ru"] + b["ch"]["en"] for b in meta["books"]), f"sitemap has {len(locs)} URLs")
for loc in locs:
    check(os.path.isfile(resolve(loc) or ""), f"sitemap URL has no page: {loc}")
print(f"  {len(locs)} sitemap URLs resolve")

for fn in ("sw.js", "manifest.webmanifest", "static/app.js", "static/refparse.js", "static/style.css", "static/icon.svg"):
    check(os.path.isfile(os.path.join(OUT, fn)), f"missing {fn}")
with open(os.path.join(OUT, "sw.js"), encoding="utf-8") as f:
    check("__BUILD__" not in f.read(), "sw.js: build id not substituted")

if failures:
    print(f"\nFAILED: {len(failures)} problem(s)")
    for msg in failures[:60]:
        print("  -", msg)
    sys.exit(1)
print("\nOK")
