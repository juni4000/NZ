#!/usr/bin/env python3
"""
Post-deploy check of the live site: every sitemap URL answers 200 with the
right page, a sample of data files loads, redirects and robots are in place.

  python3 tests/check_live.py [origin]    (default https://1bitclaw.com)
"""
import concurrent.futures as cf
import json
import random
import re
import sys
import time
import urllib.error
import urllib.request

ORIGIN = (sys.argv[1] if len(sys.argv) > 1 else "https://1bitclaw.com").rstrip("/")
failures = []


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


def fetch(url, follow=True):
    opener = urllib.request.build_opener() if follow else urllib.request.build_opener(NoRedirect)
    req = urllib.request.Request(url, headers={"User-Agent": "bible-live-check"})
    for attempt in range(3):  # transient DNS/TLS hiccups under 16 parallel requests
        try:
            with opener.open(req, timeout=30) as r:
                return r.status, r.read().decode("utf-8", "replace"), r.headers
        except urllib.error.HTTPError as e:
            return e.code, "", e.headers
        except (urllib.error.URLError, OSError) as e:
            err = e
            time.sleep(1 + attempt)
    return f"network error: {err}", "", {}


def check(cond, msg):
    if not cond:
        failures.append(msg)


status, body, headers = fetch(ORIGIN + "/bible", follow=False)
check(status in (301, 308) and headers.get("Location", "").endswith("/bible/"), f"/bible -> {status} {headers.get('Location')}")
status, robots, _ = fetch(ORIGIN + "/robots.txt")
check("Sitemap: https://1bitclaw.com/bible/sitemap.xml" in robots, "robots.txt lacks the bible sitemap")
status, sm, _ = fetch(ORIGIN + "/sitemap.xml")
check("https://1bitclaw.com/bible/" in sm, "main sitemap lacks /bible/")

status, xml, _ = fetch(ORIGIN + "/bible/sitemap.xml")
locs = [u.replace("https://1bitclaw.com", ORIGIN) for u in re.findall(r"<loc>([^<]+)</loc>", xml)]
check(len(locs) == 3281, f"bible sitemap: {len(locs)} URLs")


def page_ok(url):
    s, b, _ = fetch(url)
    ok = s == 200 and 'id="app"' in b and ('<html lang="en"' if "/bible/en/" in url else '<html lang="ru"') in b
    if ok and re.search(r"/bible/(en/)?[a-z0-9-]+/\d+/$", url):
        ok = 'class="verse"' in b and 'rel="canonical"' in b
    return url, s, ok


with cf.ThreadPoolExecutor(16) as ex:
    bad = [(u, s) for u, s, ok in ex.map(page_ok, locs) if not ok]
check(not bad, f"{len(bad)} sitemap pages failed, e.g. {bad[:5]}")
print(f"· {len(locs)} sitemap pages checked, {len(bad)} failed")

s, b, _ = fetch(ORIGIN + "/bible/data/books.json")
meta = json.loads(b) if s == 200 else {"books": []}
check(len(meta["books"]) == 96, "books.json")
sample = random.Random(1).sample([(lang, bk["slug"], c) for bk in meta["books"] for lang in ("ru", "en")
                                  for c in range(1, bk["ch"][lang] + 1)], 200)


def data_ok(item):
    lang, slug, c = item
    s, b, _ = fetch(f"{ORIGIN}/bible/data/{lang}/{slug}/{c}.json")
    try:
        return item, s == 200 and len(json.loads(b)["v"]) > 0
    except ValueError:
        return item, False


with cf.ThreadPoolExecutor(16) as ex:
    bad = [i for i, ok in ex.map(data_ok, sample) if not ok]
check(not bad, f"data files failed: {bad[:5]}")
print(f"· {len(sample)} chapter data files checked, {len(bad)} failed")

for path in ("/bible/sw.js", "/bible/manifest.webmanifest", "/bible/static/app.js", "/bible/static/refparse.js", "/bible/static/style.css"):
    s, _, _ = fetch(ORIGIN + path)
    check(s == 200, f"{path}: {s}")

if failures:
    print(f"\nFAILED: {len(failures)}")
    for f in failures:
        print("  -", f)
    sys.exit(1)
print("\nOK")
