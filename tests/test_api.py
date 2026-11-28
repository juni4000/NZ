#!/usr/bin/env python3
"""
Search API checks, against a local server or production.

  python3 tests/test_api.py [base]   (default http://localhost:8811; prod: https://api.1bitclaw.com/bible)
"""
import json
import sys
import time
import urllib.parse
import urllib.request

DC_CODES = {"1ES", "TOB", "JDT", "WIS", "SIR", "BAR", "LJE", "1MA", "2MA", "3MA", "4ES", "ESG", "S3Y", "SUS", "BEL", "MAN", "PS2",
            "4MA", "ENO", "JUB", "VIS", "SSJ", "RIT", "DID", "BRN", "1CL", "2CL", "HER", "IRE"}  # everything after Revelation
BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8811").rstrip("/")
ORIGIN = "https://1bitclaw.com"
failures = []


def check(cond, msg):
    if not cond:
        failures.append(msg)


def get(path, **params):
    url = f"{BASE}{path}?{urllib.parse.urlencode(params)}" if params else BASE + path
    req = urllib.request.Request(url, headers={"Origin": ORIGIN})
    t = time.time()
    with urllib.request.urlopen(req, timeout=30) as r:
        body = json.loads(r.read())
        return body, r.headers, time.time() - t


NT_CODES = {"MAT", "MRK", "LUK", "JHN", "ACT", "ROM", "1CO", "2CO", "GAL", "EPH", "PHP", "COL", "1TH", "2TH", "1TI", "2TI", "TIT", "PHM", "HEB", "JAS", "1PE", "2PE", "1JN", "2JN", "3JN", "JUD", "REV"}


def refs(res):
    return [(r["code"], r["c"], r["v"]) for r in res["results"]]


# health
h, _, _ = get("/health")
check(h.get("ok") and h["verses"] == {"ru": 31169 + 9970, "en": 31102 + 9491}, f"health: {h}")

# semantic: the expected verse must be in the top 3
GOLDEN = [
    ("Господь Пастырь мой", "ru", {("PSA", 22, 1)}),
    ("любовь к ближнему", "ru", {("MAT", 22, 39), ("LEV", 19, 18), ("GAL", 5, 14), ("MRK", 12, 31), ("ROM", 13, 9), ("MAT", 19, 19), ("JAS", 2, 8), ("ROM", 13, 10)}),
    ("так возлюбил Бог мир", "ru", {("JHN", 3, 16)}),
    ("вера без дел мертва", "ru", {("JAS", 2, 17), ("JAS", 2, 20), ("JAS", 2, 26)}),
    ("в начале сотворил Бог небо и землю", "ru", {("GEN", 1, 1)}),
    ("молитва за врагов", "ru", {("MAT", 5, 44), ("LUK", 6, 28), ("LUK", 6, 27)}),
    ("не судите да не судимы будете", "ru", {("MAT", 7, 1), ("LUK", 6, 37)}),
    ("блаженны кроткие", "ru", {("MAT", 5, 5)}),
    ("я есмь путь и истина и жизнь", "ru", {("JHN", 14, 6)}),
    ("страх Господень начало мудрости", "ru", {("PRO", 9, 10), ("PRO", 1, 7), ("PSA", 110, 10)}),
    ("the Lord is my shepherd", "en", {("PSA", 23, 1)}),
    ("love your neighbour", "en", {("MAT", 22, 39), ("LEV", 19, 18), ("GAL", 5, 14), ("MRK", 12, 31), ("ROM", 13, 9), ("MAT", 19, 19), ("JAS", 2, 8)}),
    ("faith without works is dead", "en", {("JAS", 2, 17), ("JAS", 2, 20), ("JAS", 2, 26)}),
    ("God so loved the world", "en", {("JHN", 3, 16)}),
    ("blessed are the meek", "en", {("MAT", 5, 5)}),
    ("ask and it shall be given", "en", {("MAT", 7, 7), ("LUK", 11, 9)}),
]
slow = 0
for q, lang, want in GOLDEN:
    res, _, dt = get("/search", q=q, lang=lang, n=3)
    slow = max(slow, dt)
    check(want & set(refs(res)), f"sem {lang} {q!r}: top3 {refs(res)}")
    check(all(0 <= r["relevance"] <= 100 for r in res["results"]), f"sem {q!r}: relevance out of range")
print(f"· semantic golden set: {len(GOLDEN)} queries, slowest {slow:.2f}s")

# exact text
res, _, _ = get("/search", q="хлеб наш насущный", mode="text")
# the Didache (8:2, Solovyov) has the same line
check(refs(res) == [("MAT", 6, 11), ("LUK", 11, 3), ("DID", 8, 2)], f"text 'хлеб наш насущный': {refs(res)}")
res, _, _ = get("/search", q='"in the beginning was the Word"', mode="text", lang="en")
# the Cathar Ritual (RIT 1:20) opens with the Prologue of John
check(refs(res) == [("JHN", 1, 1), ("RIT", 1, 20)], f"text phrase en: {refs(res)}")
res, _, _ = get("/search", q="лицом", mode="text")  # was broken by Latin 'o' in the source
check(res["total"] >= 77, f"text 'лицом' found only {res['total']}")  # 77 by regex over the source
res, _, _ = get("/search", q="щщзз", mode="text")
check(res["total"] == 0, "text: nonsense word should find nothing")
res, _, _ = get("/search", q="Елкан", mode="text")  # words match by prefix: Елкана, Елканы ...
check(res["total"] >= 20, f"text prefix 'Елкан': {res['total']}")
res, _, _ = get("/search", q="ЕВАНГЕЛИЕ", mode="text", scope="ot")
check(res["total"] == 0, f"text: 'Евангелие' in OT should be 0, got {res['total']}")
res, _, _ = get("/search", q="евангелие", mode="text", scope="nt")
check(res["total"] == 19 and all(r["code"] not in ("GEN", "PSA") for r in res["results"]), f"text nt 'евангелие': {res['total']}")
res, _, _ = get("/search", q="евангели", mode="text", scope="nt")
check(res["total"] == 27, f"text nt prefix 'евангели': {res['total']}")
print("· exact text: ok" if not failures else "· exact text: see failures")

# scopes
res, _, _ = get("/search", q="love", lang="en", mode="text", scope="1JN", n=50)
check(res["total"] == 26 and {r["code"] for r in res["results"]} == {"1JN"}, f"scope 1JN: {res['total']}")
res, _, _ = get("/search", q="пастырь", scope="ot", n=20)
check(all(r["code"] not in ("JHN", "MAT", "HEB", "1PE") for r in res["results"]), "scope ot leaked NT verses")
res, _, _ = get("/search", q="пастырь", scope="nt", n=20)
check(all(r["code"] in {"MAT", "MRK", "LUK", "JHN", "ACT", "ROM", "1CO", "2CO", "GAL", "EPH", "PHP", "COL", "1TH", "2TH", "1TI", "2TI", "TIT", "PHM", "HEB", "JAS", "1PE", "2PE", "1JN", "2JN", "3JN", "JUD", "REV"} for r in res["results"]), "scope nt leaked OT verses")

# pagination: pages don't overlap and continue the ranking
p1, _, _ = get("/search", q="милость", n=20)
p2, _, _ = get("/search", q="милость", n=20, offset=20)
check(len(p1["results"]) == 20 and len(p2["results"]) == 20, "sem pagination sizes")
check(not set(refs(p1)) & set(refs(p2)), "sem pagination overlap")
t1, _, _ = get("/search", q="Иисус", mode="text", n=50)
t2, _, _ = get("/search", q="Иисус", mode="text", n=50, offset=50)
check(t1["total"] == t2["total"] and not set(refs(t1)) & set(refs(t2)), "text pagination")
# multi-value scopes: groups and books, comma separated
res, _, _ = get("/search", q="Господь", mode="text", scope="PSA,TOB", n=50)
check(res["total"] > 50 and {r["code"] for r in res["results"]} <= {"PSA", "TOB"}, f"scope PSA,TOB: {res['total']}")
res, _, _ = get("/search", q="Господь", mode="text", scope="PSA", n=50)
res2, _, _ = get("/search", q="Господь", mode="text", scope="TOB", n=50)
res3, _, _ = get("/search", q="Господь", mode="text", scope="PSA,TOB", n=50)
check(res3["total"] == res["total"] + res2["total"], "scope union is not the sum of the parts")
res, _, _ = get("/search", q="Господь", mode="text", scope="dc", n=50)
check(res["total"] > 0 and {r["code"] for r in res["results"]} <= DC_CODES, "scope dc")
res, _, _ = get("/search", q="Господь", mode="text", scope="nt,TOB", n=50)
check(res["total"] > 0 and {r["code"] for r in res["results"]} <= {"TOB"} | NT_CODES, "scope nt,TOB")
res_all, _, _ = get("/search", q="Господь", mode="text", scope="all")
res_bad, _, _ = get("/search", q="Господь", mode="text", scope="XXX,YYY")
check(res_all["total"] == res_bad["total"], "unknown scope tokens should mean everything")
res, _, _ = get("/search", q="Сирахов", mode="text", scope="ot,nt", n=5)
check(all(r["code"] != "SIR" for r in res["results"]), "ot,nt leaked non-canonical verses")
res, _, _ = get("/search", q="mercy", lang="en", mode="sem", scope="dc", n=10)
check(res["results"] and all(r["code"] in DC_CODES for r in res["results"]), "en sem scope dc")
res, _, _ = get("/search", q="Товит", mode="text", n=5)
check(any(r["code"] == "TOB" for r in res["results"]), "Tobit text is searchable")
print("· scopes & pagination: done")

# robustness
for params in ({"q": ""}, {"q": "x" * 5000}, {"q": "test", "n": "abc"}, {"q": "test", "offset": "-5"},
               {"q": "test", "n": "100000"}, {"q": "test", "lang": "de"}, {"q": "test", "scope": "XXX"},
               {"q": "<script>alert(1)</script>", "mode": "text"}, {"q": '"""', "mode": "text"}):
    try:
        res, _, _ = get("/search", **params)
        check(isinstance(res.get("results"), list) and len(res["results"]) <= 50, f"robustness {params}: bad body")
    except Exception as e:  # noqa: BLE001
        check(False, f"robustness {params}: {e}")

# CORS
_, headers, _ = get("/search", q="test")
check(headers.get("Access-Control-Allow-Origin") == ORIGIN, f"CORS: {headers.get('Access-Control-Allow-Origin')}")
req = urllib.request.Request(f"{BASE}/search?q=test", headers={"Origin": "https://evil.example"})
with urllib.request.urlopen(req, timeout=30) as r:
    check(r.headers.get("Access-Control-Allow-Origin") is None, "CORS: foreign origin allowed")
print("· robustness & CORS: done")

if failures:
    print(f"\nFAILED: {len(failures)}")
    for f in failures:
        print("  -", f)
    sys.exit(1)
print("\nOK")
