#!/usr/bin/env python3
"""
Build the static site for 1bitclaw.com/bible (whole Bible incl. non-canonical books, ru Synodal + en KJV).

Output (default ../1bitclaw/deploy/bible):
  index.html, en/index.html                    home pages
  <slug>/<c>/index.html, en/<slug>/<c>/...     one pre-rendered page per chapter
  data/books.json                              book metadata, order, aliases
  data/<lang>/<slug>/<c>.json                  {v: verses, x: cross-refs, m: verse map to the other language}
  static/*, sw.js, manifest.webmanifest, sitemap.xml

  python3 build_static.py [out_dir] [--search-url URL]
"""
import argparse
import datetime
import hashlib
import html
import json
import os
import re
import shutil

import bible_data as D
from books import BOOKS, BY_CODE, EN_ORDER, RU_ORDER

ROOT = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(ROOT, "web")
ORIGIN = "https://1bitclaw.com"
BASE = "/bible/"
XREF_MAX = 15
ORDER = {"ru": RU_ORDER, "en": EN_ORDER}
OTHER = {"ru": "en", "en": "ru"}

UI = {
    "ru": {"site": "Библия", "site_full": "Библия — Синодальный перевод", "other_short": "EN",
           "chapter": "Глава", "psalm": "Псалом", "prev": "← Предыдущая", "next": "Следующая →",
           "ot": "Ветхий Завет", "nt": "Новый Завет", "dc": "Неканонические книги и апокрифы", "translation": "Синодальный перевод",
           "home_desc": "Библия онлайн: Синодальный перевод и King James Version, поиск по смыслу и точному тексту, "
                        "перекрёстные ссылки, параллельное чтение, закладки, работа офлайн."},
    "en": {"site": "Bible", "site_full": "Bible — King James Version", "other_short": "RU",
           "chapter": "Chapter", "psalm": "Psalm", "prev": "← Previous", "next": "Next →",
           "ot": "Old Testament", "nt": "New Testament", "dc": "Apocrypha & non-canonical", "translation": "King James Version",
           "home_desc": "Read the Bible online: King James Version and Russian Synodal, search by meaning or exact words, "
                        "cross-references, parallel reading, bookmarks, offline."},
}


def name(code, lang, short=False):
    b = BY_CODE[code]
    return b[("ru" if lang == "ru" else "en") + ("_short" if short else "")]


def prefix(lang):
    return BASE + ("en/" if lang == "en" else "")


def chapter_path(lang, code, c):
    return f"{prefix(lang)}{BY_CODE[code]['slug']}/{c}/"


def fmt_verse(text):
    s = re.sub(r"\[([^\]]+)\]", r"<i>\1</i>", html.escape(text, quote=False))
    return s.replace("⟦", '<span class="diff">').replace("⟧", "</span>") \
        .replace("⟪", '<span class="add">').replace("⟫", "</span>") \
        .replace("⟮", '<span class="note">').replace("⟯", "</span>")  # SSR: divergences red, James-only text green


def write(path, content, binary=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb" if binary else "w", **({} if binary else {"encoding": "utf-8"})) as f:
        f.write(content)


def dump(path, obj):
    write(path, json.dumps(obj, ensure_ascii=False, separators=(",", ":")))


def build_id():
    h = hashlib.sha256()
    for d in (WEB, D.SRC):
        for fn in sorted(os.listdir(d)):
            if os.path.isdir(os.path.join(d, fn)):
                continue  # sources/ru_dc_raw: raw downloads, russyn_dc_vpl.txt is derived from them
            with open(os.path.join(d, fn), "rb") as f:
                h.update(fn.encode() + f.read())
    for fn in ("build_static.py", "bible_data.py", "books.py"):
        with open(os.path.join(ROOT, fn), "rb") as f:
            h.update(f.read())
    return h.hexdigest()[:10]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out", nargs="?", default=os.path.join(ROOT, "..", "1bitclaw", "deploy", "bible"))
    ap.add_argument("--search-url", default="https://api.1bitclaw.com/bible/search")
    args = ap.parse_args()
    out = os.path.abspath(args.out)

    if os.path.isdir(out):
        if os.listdir(out) and not os.path.isfile(os.path.join(out, "data", "books.json")) \
                and not os.path.isfile(os.path.join(out, "data", "ru", "books.json")):
            raise SystemExit(f"{out} exists and is not a previous build; refusing to delete it")
        shutil.rmtree(out)

    build = build_id()
    text = {lang: D.load_text(lang) for lang in D.LANGS}
    with open(os.path.join(WEB, "index.html"), encoding="utf-8") as f:
        template = f.read()

    def page(lang, title, desc, canonical, alternates, content):
        cfg = {"searchUrl": args.search_url, "build": build, "lang": lang}
        alt = "\n".join(f'    <link rel="alternate" hreflang="{hl}" href="{ORIGIN}{href}">' for hl, href in alternates)
        repl = {
            "lang": lang, "title": html.escape(title), "description": html.escape(desc),
            "canonical": ORIGIN + canonical, "alternates": alt, "content": content, "build": build,
            "config": json.dumps(cfg, ensure_ascii=False), "home": prefix(lang),
            "site": UI[lang]["site"], "other_lang_short": UI[lang]["other_short"],
        }
        return re.sub(r"\{\{(\w+)\}\}", lambda m: repl[m.group(1)], template)

    # books.json
    dump(os.path.join(out, "data", "books.json"), {
        "build": build,
        "order": ORDER,
        "books": [{**{k: b[k] for k in ("code", "slug", "nt", "grp", "en", "en_short", "ru", "ru_short", "aliases")},
                   "ch": {lang: len(text[lang].get(b["code"], ())) for lang in D.LANGS}} for b in BOOKS],
    })

    urls = []
    files = 0
    for lang in D.LANGS:
        other = OTHER[lang]
        ui = UI[lang]
        order = ORDER[lang]
        for bi, code in enumerate(order):
            chapters = text[lang][code]
            for ci, verses in enumerate(chapters, start=1):
                xrefs, vmap = {}, {}
                for vi in range(1, len(verses) + 1):
                    x = D.xrefs_for(lang, code, ci, vi)[:XREF_MAX]
                    if x:
                        xrefs[vi] = x
                    m = D.map_ref(code, ci, vi, lang, other)
                    if m != (code, ci, vi):
                        vmap[vi] = list(m) if m else None
                dump(os.path.join(out, "data", lang, BY_CODE[code]["slug"], f"{ci}.json"),
                     {"v": verses, "x": xrefs, "m": vmap})

                # pre-rendered page (crawlers, no-JS, first paint)
                path = chapter_path(lang, code, ci)
                m1 = vmap[1] if 1 in vmap else [code, ci, 1]  # same chapter in the other translation
                other_path = chapter_path(other, m1[0], m1[1]) if m1 else None
                alts = [(lang, path)] + ([(other, other_path)] if other_path else [])
                ru_path = path if lang == "ru" else other_path
                if ru_path:
                    alts.append(("x-default", ru_path))
                label = f"{ui['psalm'] if code == 'PSA' else ui['chapter']} {ci}"
                title = f"{ui['psalm'] if code == 'PSA' else name(code, lang)} {ci} — {ui['site_full']}"
                desc = " ".join(re.sub(r"[\[\]]", "", v) for v in verses[:3])
                desc = desc[:157].rsplit(" ", 1)[0] + "…" if len(desc) > 160 else desc
                prev = (code, ci - 1) if ci > 1 else (order[bi - 1], len(text[lang][order[bi - 1]])) if bi > 0 else None
                nxt = (code, ci + 1) if ci < len(chapters) else (order[bi + 1], 1) if bi < len(order) - 1 else None
                nav = '<nav class="chapter-nav">' + (
                    f'<a class="btn" href="{chapter_path(lang, *prev)}" rel="prev">{ui["prev"]}</a>' if prev else "<span></span>") + (
                    f'<a class="btn" href="{chapter_path(lang, *nxt)}" rel="next">{ui["next"]}</a>' if nxt else "<span></span>") + "</nav>"
                body = "".join(
                    f'<div class="verse" id="v{vi}" data-v="{vi}"><div class="vt"><a class="vn" href="#v{vi}">{vi}</a> {fmt_verse(v)}</div></div>'
                    for vi, v in enumerate(verses, start=1))
                content = (f'<header class="chapter-head"><a class="crumb" href="{prefix(lang)}">{ui["site"]}</a>'
                           f'<h1>{html.escape(name(code, lang))}</h1><div class="chapter-pick"><span>{label}</span>'
                           f'<span class="muted">{ui["translation"]}</span></div></header>'
                           f'{nav}<article class="chapter" lang="{lang}">{body}</article>{nav}')
                write(os.path.join(out, path[len(BASE):], "index.html"),
                      page(lang, title, desc, path, alts, content))
                urls.append(path)
                files += 1

        # home page
        def grid(codes):
            return "".join(
                f'<div class="book" data-code="{c}"><a class="book-name" href="{chapter_path(lang, c, 1)}">{html.escape(name(c, lang))}</a>'
                f'<span class="book-ch">{len(text[lang][c])}</span></div>' for c in codes)
        content = "".join(
            f'<section class="testament"><h2>{ui[g]}</h2><div class="books">{grid([c for c in order if BY_CODE[c]["grp"] == g])}</div></section>'
            for g in ("ot", "nt", "dc"))
        alts = [("ru", prefix("ru")), ("en", prefix("en")), ("x-default", prefix("ru"))]
        write(os.path.join(out, prefix(lang)[len(BASE):], "index.html"),
              page(lang, ui["site_full"], ui["home_desc"], prefix(lang), alts, content))
        urls.insert(0, prefix(lang))

    # static assets
    os.makedirs(os.path.join(out, "static"), exist_ok=True)
    for fn in ("app.js", "refparse.js", "style.css", "icon.svg"):
        shutil.copy(os.path.join(WEB, fn), os.path.join(out, "static", fn))
    with open(os.path.join(WEB, "sw.js"), encoding="utf-8") as f:
        write(os.path.join(out, "sw.js"), f.read().replace("__BUILD__", build))
    dump(os.path.join(out, "manifest.webmanifest"), {
        "name": "Библия / Bible", "short_name": "Библия", "start_url": BASE, "scope": BASE,
        "display": "standalone", "background_color": "#f7f6f2", "theme_color": "#4f46e5",
        "icons": [{"src": "static/icon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any maskable"}],
    })
    today = datetime.date.today().isoformat()
    write(os.path.join(out, "sitemap.xml"),
          '<?xml version="1.0" encoding="UTF-8"?>\n'
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
          + "\n".join(f"  <url><loc>{ORIGIN}{u}</loc><lastmod>{today}</lastmod></url>" for u in urls)
          + "\n</urlset>\n")

    print(f"Built {out}: build {build}, {files} chapter pages, {len(urls)} sitemap URLs, search -> {args.search_url}")


if __name__ == "__main__":
    main()
