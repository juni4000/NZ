#!/usr/bin/env python3
"""
Build the static site for 1bitclaw.com/bible.

Pre-renders what app.py served dynamically (/books, /chapter/<book>/<n>) into
JSON files, copies the frontend, and points search at the Hetzner API.

  python3 build_static.py [out_dir] [--search-url URL] [--base /bible/]
"""
import argparse
import json
import os
import shutil

ROOT = os.path.dirname(os.path.abspath(__file__))

ap = argparse.ArgumentParser()
ap.add_argument("out", nargs="?", default=os.path.join(ROOT, "..", "1bitclaw", "deploy", "bible"))
ap.add_argument("--search-url", default="https://api.1bitclaw.com/bible/search")
ap.add_argument("--base", default="/bible/")
args = ap.parse_args()
out = os.path.abspath(args.out)


def load(name):
    with open(os.path.join(ROOT, name), encoding="utf-8") as f:
        return json.load(f)


def dump(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


def slug(name):
    return name.replace(" ", "_")  # must match bookSlug() in app.js


if os.path.isdir(out):
    if os.listdir(out) and not os.path.isfile(os.path.join(out, "data", "ru", "books.json")):
        raise SystemExit(f"{out} exists and is not a previous build; refusing to delete it")
    shutil.rmtree(out)

cross_references = load("nt_cross_references.json")
files = 0
for lang, src in (("ru", "new_testament.json"), ("en", "new_testament_en.json")):
    nt = load(src)
    dump(os.path.join(out, "data", lang, "books.json"), {"books": [
        {"name": b["name"], "name_ru": b.get("name_ru", b["name"]), "chapters": len(b["chapters"])}
        for b in nt
    ]})
    for b in nt:
        for ci, chapter in enumerate(b["chapters"], start=1):
            dump(os.path.join(out, "data", lang, slug(b["name"]), f"{ci}.json"), {
                "book": b["name"],
                "book_ru": b.get("name_ru", b["name"]),
                "chapter": ci,
                "verses": [
                    {"verse": vi, "text": text, "cross_refs": cross_references.get(f"{b['name']}:{ci}:{vi}", [])}
                    for vi, text in enumerate(chapter, start=1)
                ],
                "total_chapters": len(b["chapters"]),
                "language": lang,
            })
            files += 1

shutil.copytree(os.path.join(ROOT, "static"), os.path.join(out, "static"))

with open(os.path.join(ROOT, "templates", "index.html"), encoding="utf-8") as f:
    html = f.read()
html = html.replace("<head>", f'<head>\n    <base href="{args.base}">', 1)
html = html.replace(
    '<script src="static/js/app.js"></script>',
    f'<script>window.BIBLE_SEARCH_URL = {json.dumps(args.search_url)};</script>\n'
    '    <script src="static/js/app.js"></script>',
    1,
)
with open(os.path.join(out, "index.html"), "w", encoding="utf-8") as f:
    f.write(html)

print(f"Built {out}: {files} chapter files, search -> {args.search_url}")
