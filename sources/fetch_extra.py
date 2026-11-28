#!/usr/bin/env python3
"""
Download the "extra" books (pseudepigrapha, apostolic fathers, more deuterocanon)
and write them in the VPL format of russyn_vpl.txt ("TOB 1:1 text...").

Sources (all public domain; see README):
  RU  ru.wikisource.org: 4 Макк., Молитва Манассии, Сусанна, Вил и дракон, Молитва Азарии (Дан. 3:24-90)
      (Синодальный перевод); Книга Еноха и
      Книга Юбилеев (А. В. Смирнов, 1888/1895); Дидахи (М. С. Соловьёв, 1886);
      Послание Варнавы
  EN  ebible.org eng-web (WEB, British Edition): 3 Macc., 4 Macc., Psalm 151
      en.wikisource.org: The Book of Enoch (R. H. Charles, 1917)
      earlychristianwritings.com: Barnabas, 1-2 Clement, Hermas, Didache (J. B. Lightfoot)
      newadvent.org: Irenaeus, Against Heresies I.29 (Roberts-Rambaut, ANF 1885)
  The KJV Apocrypha (Susanna, Bel, Song of the Three, Rest of Esther, Prayer of Manasseh)
  are already in eng-kjv_vpl.txt.

Raw downloads are cached in extra_raw/ so the conversion can be re-run offline:
    python3 fetch_extra.py --offline
Output: russyn_x_vpl.txt, eng_x_vpl.txt
"""
import html
import json
import os
import re
import subprocess
import sys
import time
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "extra_raw")
UA = "bible-source-fetch/1.0"

RU_PAGES = {
    "4MA": "Четвёртая книга Маккавейская",
    "MAN": "Молитва Манассии, царя Иудейского/Синодальный перевод (СО)",
    "ENO": "Книга Еноха",
    "DID": "Дидахи (М. С. Соловьёв)",
    "BRN": "Послание Варнавы",
    "DAN": "Книга пророка Даниила",  # chapters 13-14 (Susanna, Bel) and 3:24-90 (Azariah, the three young men)
}
JUB_RU = ["Книга Юбилеев (Смирнов)/Книги " + r for r in ("I—X", "XI—XX", "XXI—XXX", "XXXI—XL", "XLI—L")]
ENO_EN = [f"The Book of Enoch (Charles)/Chapter {i:02d}" for i in range(1, 109)]
ECW = {
    "BRN": "barnabas-lightfoot", "1CL": "1clement-lightfoot", "2CL": "2clement-lightfoot",
    "HER": "shepherd-lightfoot", "DID": "didache-lightfoot",
}


def curl(args, binary=False):
    return subprocess.run(["curl", "-sfL", "-m", "120", "-A", UA, *args], check=True, capture_output=True).stdout


def wikisource(lang, titles):
    """{title: wikitext} for up to 25 titles in one API request (retries on rate limit)."""
    for attempt in range(6):
        try:
            out = curl(["-G", f"https://{lang}.wikisource.org/w/api.php",
                        "--data-urlencode", "action=query", "--data-urlencode", "prop=revisions",
                        "--data-urlencode", "rvprop=content", "--data-urlencode", "rvslots=main",
                        "--data-urlencode", "format=json", "--data-urlencode", "redirects=1",
                        "--data-urlencode", "titles=" + "|".join(titles)])
            pages = json.loads(out)["query"]["pages"].values()
            got = {p["title"]: p["revisions"][0]["slots"]["main"]["*"] for p in pages if "revisions" in p}
            norm = {}
            for p in json.loads(out)["query"].get("normalized", []) + json.loads(out)["query"].get("redirects", []):
                norm[p["from"]] = p["to"]
            res = {}
            for t in titles:
                k = norm.get(norm.get(t, t), norm.get(t, t))
                if k in got:
                    res[t] = got[k]
            return res
        except Exception:
            time.sleep(30 * (attempt + 1))
    raise SystemExit("wikisource: giving up on " + titles[0])


def cached(name, producer, offline):
    path = os.path.join(RAW, name)
    if not os.path.exists(path) or os.path.getsize(path) == 0:
        if offline:
            raise SystemExit(f"--offline: {name} is not cached")
        data = producer()
        with open(path, "wb") as f:
            f.write(data if isinstance(data, bytes) else data.encode("utf-8"))
        time.sleep(8)  # be polite to the Wikimedia API
    with open(path, "rb") as f:
        raw = f.read()
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:  # older pages on earlychristianwritings.com
        return raw.decode("cp1252", "replace")


def ws_cached(lang, titles, offline, chunk=20):
    """Fetch titles in chunks, caching one file per title."""
    out = {}
    todo = []
    for t in titles:
        path = os.path.join(RAW, f"{lang}_{re.sub(r'[^0-9A-Za-zА-Яа-яЁё]+', '_', t)}.wiki")
        if os.path.exists(path) and os.path.getsize(path):
            out[t] = open(path, encoding="utf-8").read()
        else:
            todo.append((t, path))
    if todo and offline:
        raise SystemExit(f"--offline: {todo[0][0]} is not cached")
    for i in range(0, len(todo), chunk):
        part = todo[i:i + chunk]
        got = wikisource(lang, [t for t, _ in part])
        for t, path in part:
            if t not in got:
                raise SystemExit(f"{lang}.wikisource: no page {t!r}")
            with open(path, "w", encoding="utf-8") as f:
                f.write(got[t])
            out[t] = got[t]
        time.sleep(8)
    return out


# ── wikitext cleaning ─────────────────────────────────────────────────────────

def strip_templates(s):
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
    s = re.sub(r"<ref[^>]*/>", "", s)
    s = re.sub(r"<ref[^>]*>.*?</ref>", "", s, flags=re.S)
    s = re.sub(r"<(?:sup|sub)[^>]*>.*?</(?:sup|sub)>", "", s, flags=re.S)
    s = re.sub(r"<[^>]+>", "", s)
    s = strip_templates(s)
    s = re.sub(r"\[\[(?:Категория|Category|[a-z]{2}):[^\]]*\]\]", "", s)
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"\[https?://\S+(?:\s+([^\]]*))?\]", r"\1", s)
    s = s.replace("'''", "").replace("''", "").replace("&nbsp;", " ")
    s = html.unescape(s)
    s = re.sub(r"^=+.*?=+\s*$", "", s, flags=re.M)
    s = re.sub(r"\s+", " ", s).strip()
    return re.sub(r"\s+([,.;:!?)»])", r"\1", s)  # a removed footnote leaves a gap before the punctuation


def body_of(wikitext):
    """Drop the {{Отексте ...}} header template."""
    return re.sub(r"^\s*\{\{Отексте.*?\n\}\}\s*", "", wikitext, count=1, flags=re.S)


# ── RU parsers ────────────────────────────────────────────────────────────────

def parse_ru_maccabees4(wt):
    rows, ch = [], 0
    for line in body_of(wt).split("\n"):
        m = re.match(r"=+\s*Глава\s+(\d+)", line)
        if m:
            ch = int(m[1]); continue
        m = re.match(r"(\d+)\.\s+(.*)", line)
        if m and ch:
            rows.append((ch, int(m[1]), clean(m[2])))
    return rows


def parse_ru_manasseh(wt):
    # verses are lettered [а]..[м]; number them 1..n
    parts = re.split(r"\{\{стих\|глава=\d+\|стих=\[[^\]]*\]\}\}", wt)
    return [(1, i, clean(p)) for i, p in enumerate((p for p in parts[1:] if clean(p)), start=1)]


def parse_ru_daniel(wt):
    """{{стих|глава=C|стих=V}} verses; returns {code: rows} for Susanna (13), Bel (14), Azariah (3:24-90)."""
    toks = re.split(r"\{\{стих\|глава=(\d+)\|стих=(\d+)\}\}", re.split(r"\n==\s*Примечания", wt)[0])
    out = {"SUS": [], "BEL": [], "S3Y": []}
    for i in range(1, len(toks), 3):
        c, v, text = int(toks[i]), int(toks[i + 1]), clean(re.split(r"\n==", toks[i + 2])[0])
        if c == 13:
            out["SUS"].append((1, v, text))
        elif c == 14:
            out["BEL"].append((1, v, text))
        elif c == 3 and 24 <= v <= 90:
            out["S3Y"].append((1, v - 23, text))
    return out


def parse_ru_enoch(wt):
    """Smirnov (1888). Sections 1-12 carry {{глава|N|..}} (chapter N, first verse inline) and {{стих|N|V}};
    sections 13-20 (astronomical book ... exhortation) have one block per section with plain "V. text" lines.
    Those sections become chapters 60-67, so every chapter starts at verse 1."""
    body = re.split(r"\n==\s*Примечания\s*==", body_of(wt))[0]
    head, _, tail = body.partition("\n== Тринадцатый отдел ==")
    toks = re.split(r"(\{\{глава\|\d+\|(?:[^{}]|\{\{[^{}]*\}\})*\}\}|\{\{стих\|\d+\|\d+\}\})", head)
    rows, cur = [], None
    for tk in toks:
        m = re.match(r"\{\{глава\|(\d+)\|", tk)
        if m:
            cur = [int(m[1]), 1, ""]; rows.append(cur); continue
        m = re.match(r"\{\{стих\|(\d+)\|(\d+)\}\}", tk)
        if m:
            cur = [int(m[1]), int(m[2]), ""]; rows.append(cur); continue
        if cur is not None:
            cur[2] += " " + re.split(r"\n==", tk)[0]  # a section heading ends the last verse
    out = [(c, v, clean(t)) for c, v, t in rows if clean(t)]
    last = max(c for c, _, _ in out)
    sections = re.split(r"\n==\s*\w+\s+отдел\s*==", "\n== Тринадцатый отдел ==" + tail)
    for i, sec in enumerate(sections[1:] if sections[0].strip() == "" else sections, start=1):
        sec = re.sub(r"\{\{глава\|\d+\}\}", "", sec)
        cur = None
        for line in sec.split("\n"):
            m = re.match(r"\s*(\d+)\.\s+(.*)", line)
            if m:
                cur = [last + i, int(m[1]), m[2]]; out.append(cur)
            elif cur is not None and line.strip():
                cur[2] += " " + line
        for r in out:
            if isinstance(r, list):
                r[2] = clean(r[2])
    return [tuple(r) for r in out if r[2]]


def by_sentence(rows):
    """Re-split paragraph 'verses' into sentences (the Russian Didache/Barnabas have no verse numbers)."""
    out, per = [], {}
    for c, _v, text in rows:
        for t in sentences(text):
            per[c] = per.get(c, 0) + 1
            out.append((c, per[c], t))
    return out


def parse_ru_paragraphs(wt, chap_re):
    """Chapters headed '== N ==' / '== Глава N =='; every paragraph is one verse (the text carries no verse numbers)."""
    rows, ch, v = [], 0, 0
    text = re.sub(r"</?div[^>]*>", "", body_of(wt))
    text = re.split(r"\n==\s*Примечания\s*==", text)[0]
    for block in re.split(r"\n\s*\n", text):
        block = block.strip()
        m = re.match(chap_re, block)
        if m:
            ch, v = int(m[1]), 0
            block = block[m.end():].strip()
        text = clean(block)
        if ch and text and not text.startswith("[["):
            v += 1
            rows.append((ch, v, text))
    return rows


def sentences(text):
    """Split prose into sentences; they serve as 'verses' where the translation has no verse numbers."""
    parts = re.split(r"(?<=[.!?…])[»”\"]?\s+(?=[А-ЯЁA-Z«„\"(—])", text)
    out = []
    for p in parts:
        p = p.strip()
        if out and len(p) < 25:  # do not leave scraps behind ("Но он сказал: «Да!»")
            out[-1] += " " + p
        elif p:
            out.append(p)
    return out


def parse_ru_jubilees(pages):
    """Smirnov's translation has chapters ('== I. ==') but no verse numbers: a sentence = a verse."""
    rows, ch = [], 0
    for wt in pages:
        for block in re.split(r"\n(?==)", body_of(wt)):
            m = re.match(r"==\s*([IVXLTH]+)\.?\s*==", block)  # the scan has OCR slips ("XXVTII", "XLVIH")
            if not m:
                continue
            ch += 1
            text = clean(block[m.end():])
            rows += [(ch, i, t) for i, t in enumerate(sentences(text), start=1)]
    return rows


def roman(s):
    vals = {"I": 1, "V": 5, "X": 10, "L": 50}
    n = 0
    for a, b in zip(s, s[1:] + " "):
        n += -vals[a] if vals.get(b, 0) > vals[a] else vals[a]
    return n


# ── EN parsers ────────────────────────────────────────────────────────────────

def vpl_from_web(text, mapping):
    """Pick books out of the ebible VPL file; mapping = {file code: our code}."""
    rows = []
    for line in text.splitlines():
        m = re.match(r"(\S+) (\d+):(\d+) (.*)", line)
        if m and m[1] in mapping:
            rows.append((mapping[m[1]], int(m[2]), int(m[3]), m[4]))
    return rows


def clean_en(s):
    s = re.sub(r"<ref[^>]*/>", "", s)
    s = re.sub(r"<ref[^>]*>.*?</ref>", "", s, flags=re.S)
    s = re.sub(r"<[^>]+>", "", s)
    s = strip_templates(s)
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    s = s.replace("'''", "").replace("''", "")
    s = re.sub(r"[⌈⌉†‡]", "", s)
    return html.unescape(s)


def ethiopic_cell(m):
    """Some chapters are printed as tables 'Ethiopic || Greek/Latin'; keep the Ethiopic column only."""
    out = []
    two_columns = bool(re.search(r"(?m)^!", m.group(0)))  # tables without a header are just layout
    for row in re.split(r"\n\|-", m.group(0)):
        row = row.strip()
        if row.startswith("|") and not row.startswith(("|}", "{|")):
            cells = row[1:].replace("\n|}", "").split("||")
            out.append(cells[0].strip() if two_columns else " ".join(c.strip() for c in cells))
    return "\n".join(out) + "\n"


def parse_enoch_en(pages):
    """Charles (1917) on en.wikisource: one page per chapter, verses numbered inline ("2. And he ...").
    Poetry lines are joined; the critical marks (corrections, daggers) are dropped."""
    rows = []
    for ch, wt in enumerate(pages, start=1):
        text = re.sub(r"^\{\{header.*?\n\}\}", "", wt, count=1, flags=re.S)
        text = re.sub(r"(?m)^=+.*=+\s*$", "", text)  # section headings
        text = re.sub(r"(?m)^\s*CHAPTER [IVXLC]+\.?\s*$", "", text)
        text = re.sub(r"\{\|.*?\n\|\}", ethiopic_cell, text, flags=re.S)
        text = clean_en(text)
        pos, n, starts = 0, 1, []
        while True:
            m = re.compile(rf"(?:^|(?<=\s)){n}\.\s").search(text, pos)
            if not m:
                break
            starts.append((n, m.start(), m.end()))
            pos, n = m.end(), n + 1
        if not starts:
            raise SystemExit(f"Enoch {ch}: no verses found")
        if starts[0][1] > 0 and text[:starts[0][1]].strip():
            raise SystemExit(f"Enoch {ch}: text before verse 1: {text[:starts[0][1]][:60]!r}")
        for k, (n, _s, e) in enumerate(starts):
            end = starts[k + 1][1] if k + 1 < len(starts) else len(text)
            rows.append((ch, n, re.sub(r"\s+", " ", text[e:end]).strip()))
    return rows


def parse_irenaeus(page):
    """New Advent's copy of Roberts-Rambaut (ANF, 1885): Against Heresies I.29; a sentence = a verse."""
    i = page.find('id="springfield2"')
    body = page[i:].split("About this page")[0]
    body = re.sub(r"<script.*?</script>", "", body, flags=re.S)
    body = html.unescape(re.sub(r"<[^>]+>", "", body))
    body = body.split("Doctrines of various other Gnostic sects")[1]
    body = body.split("\n", 1)[1]  # rest of the summary line
    body = re.sub(r"\s+", " ", body).strip()
    body = re.sub(r"(?:^|(?<=\s))[1-4]\.\s+", "", body)  # section numbers 1.-4.
    body = re.sub(r"\s*(?:Exodus|Isaiah) [\d:\-]+(?:; Isaiah [\d:\-]+)?", "", body)  # cross-reference links
    return [(1, n, t) for n, t in enumerate(sentences(body), start=1)]


def ecw_text(page):
    page = re.sub(r"<script.*?</script>|<style.*?</style>", "", page, flags=re.S)
    page = html.unescape(re.sub(r"<[^>]+>", "\n", page))
    page = re.sub(r"[ \t\r\xa0]+", " ", page)
    page = re.split(r"\n\s*Gospels\s*\n\s*Matthew\s*\n", page)[0]  # the site menu follows the text
    return re.split(r"\s*Go\s+to\s+the\s+Chronological\s+List", page)[0]  # and a footer


def parse_ecw(code, page):
    """Lightfoot's translation on earlychristianwritings.com: verse labels "C:V" (Hermas: "N[M]:V" with the
    continuous chapter number M). A label counts only when it is the next verse or the first verse of a
    following chapter, so references inside the text ("Ps 2:7") are not mistaken for verses."""
    t = ecw_text(page)
    label = re.compile(r"(?:(?<=\s)|^)(?:(?:Barnabas|1Clem|2Clem)\s+)?(\d+)(?:\[(\d+)\])?:(\d+)(?=\s|$)", re.M)
    rows, last = [], None
    marks = []
    for m in label.finditer(t):
        c, v = int(m[2] or m[1]), int(m[3])
        ok = (v == 1 and last is None) or (last and ((c == last[0] and v == last[1] + 1) or (last[0] < c <= last[0] + 3 and v == 1)))
        if ok:
            marks.append((c, v, m.start(), m.end()))
            last = (c, v)
    for k, (c, v, _s, e) in enumerate(marks):
        end = marks[k + 1][2] if k + 1 < len(marks) else len(t)
        body = t[e:end]
        body = re.sub(r"(?m)^\s*(?:Vision|Mandate|Parable|Similitude|Parables Which He Spake With Me)[^\n]*$", "", body)
        body = re.sub(r"[{}]", "", body)
        rows.append((c, v, re.sub(r"\s+", " ", body).strip()))
    return rows


CYR2LAT = str.maketrans("асекорхуАВСЕНКМОРТХ", "acekopxyABCEHKMOPTX")


def fix_ru(text):
    """The transcriptions have stray braces, 'сuе' for 'сие', and Latin glosses typed with Cyrillic
    look-alikes ("реrfесt." = "perfect.", "LХХ" = "LXX"): turn such words into plain Latin."""
    text = re.sub(r"[{}]", "", text).replace("сuе", "сие")

    def word(m):
        w = m.group(0)
        if re.search("[A-Za-z]", w) and re.search("[А-Яа-яЁё]", w) and re.search("[A-Za-z]", re.sub("[acekopxyABCEHKMOPTX]", "", w)):
            return w.translate(CYR2LAT)
        return w
    return re.sub(r"[A-Za-zА-Яа-яЁё]+", word, text)


def sequential(code, rows):
    """The loader needs every chapter to run 1..n. Where a source skips or repeats a verse number
    (typos in the transcriptions), verses of that chapter are renumbered in order."""
    out, by_ch = [], {}
    for c, v, t in rows:
        by_ch.setdefault(c, []).append((v, t))
    for c, vs in by_ch.items():
        if [v for v, _ in vs] != list(range(1, len(vs) + 1)):
            print(f"  {code} {c}: стихи перенумерованы подряд (в источнике {[v for v, _ in vs][:12]}…)")
        out += [(c, i, t) for i, (_, t) in enumerate(vs, start=1)]
    return out


def read_tsv3(name):
    """chapter<TAB>verse<TAB>text"""
    rows = []
    with open(os.path.join(HERE, name), encoding="utf-8") as f:
        for line in f:
            if line.strip():
                c, v, t = line.rstrip("\n").split("\t", 2)
                rows.append((int(c), int(v), t.strip()))
    return rows


def read_tsv(name):
    """Hand-prepared single-chapter text: 'verse<TAB>text' per line (Secret Supper: see README)."""
    rows = []
    with open(os.path.join(HERE, name), encoding="utf-8") as f:
        for line in f:
            if line.strip():
                v, t = line.rstrip("\n").split("\t", 1)
                rows.append((1, int(v), t.strip()))
    return rows


# ── main ──────────────────────────────────────────────────────────────────────

def main():
    offline = "--offline" in sys.argv
    os.makedirs(RAW, exist_ok=True)

    # RU
    ru_rows = []
    pages = ws_cached("ru", list(RU_PAGES.values()), offline)
    ru = {code: pages[title] for code, title in RU_PAGES.items()}
    jub = ws_cached("ru", JUB_RU, offline)
    parsed = {
        "4MA": parse_ru_maccabees4(ru["4MA"]),
        "MAN": parse_ru_manasseh(ru["MAN"]),
        "ENO": parse_ru_enoch(ru["ENO"]),
        "JUB": parse_ru_jubilees([jub[t] for t in JUB_RU]),
        "DID": by_sentence(parse_ru_paragraphs(ru["DID"], r"==\s*Глава\s+(\d+)\s*==")),
        "BRN": by_sentence(parse_ru_paragraphs(ru["BRN"], r"==\s*(\d+)\s*==")),
        **parse_ru_daniel(ru["DAN"]),
    }
    parsed["RIT"] = read_tsv3("cathar_ritual_ru.tsv")  # my translation, see README
    parsed["VIS"] = read_tsv3("vision_isaiah_ru.tsv")  # my translation of Charles (1919)
    parsed["SSJ"] = read_tsv("secret_supper_ru.tsv")
    parsed["SSR"] = read_tsv("secret_supper_ru_diff.tsv")  # same text, ⟦divergences from James⟧
    for code, rows in parsed.items():
        rows = sequential("RU " + code, [(c, v, fix_ru(t)) for c, v, t in rows])
        print(f"RU {code}: {len({c for c, _, _ in rows})} глав, {len(rows)} стихов")
        ru_rows += [f"{code} {c}:{v} {t}" for c, v, t in rows]
    with open(os.path.join(HERE, "russyn_x_vpl.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(ru_rows) + "\n")

    # EN
    en_rows = []
    web = cached("eng-web_vpl.txt", lambda: zipfile.ZipFile(__import__("io").BytesIO(
        curl(["https://ebible.org/Scriptures/eng-web_vpl.zip"]))).read("eng-web_vpl.txt"), offline)
    for code, c, v, t in vpl_from_web(web, {"3MA": "3MA", "4MA": "4MA", "PSX": "PS2"}):
        en_rows.append(f"{code} {c}:{v} {t}")
    eno = ws_cached("en", ENO_EN, offline)
    for c, v, t in parse_enoch_en([eno[t] for t in ENO_EN]):
        en_rows.append(f"ENO {c}:{v} {t}")
    for code, name in ECW.items():
        page = cached(f"ecw_{name}.html", lambda n=name: curl([f"https://www.earlychristianwritings.com/text/{n}.html"]), offline)
        rows = parse_ecw(code, page)
        if code == "HER":
            # the page lacks a few chapters of the continuous numbering (14, 64, 91, 93, 98); chapters are
            # renumbered in order so that none is empty
            ids = sorted({c for c, _, _ in rows})
            rows = [(ids.index(c) + 1, v, t) for c, v, t in rows]
        for c, v, t in rows:
            en_rows.append(f"{code} {c}:{v} {t}")
    ire = cached("newadvent_irenaeus_ah_1_29.html", lambda: curl(["https://www.newadvent.org/fathers/0103129.htm"]), offline)
    for c, v, t in parse_irenaeus(ire):
        en_rows.append(f"IRE {c}:{v} {t}")
    for c, v, t in read_tsv3("cathar_ritual_en.tsv"):
        en_rows.append(f"RIT {c}:{v} {t}")
    for c, v, t in read_tsv3("vision_isaiah_en.tsv"):
        en_rows.append(f"VIS {c}:{v} {t}")
    for c, v, t in read_tsv("secret_supper_en.tsv"):
        en_rows.append(f"SSJ {c}:{v} {t}")
    with open(os.path.join(HERE, "eng_x_vpl.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(en_rows) + "\n")
    from collections import Counter
    print("EN:", dict(Counter(l.split(" ", 1)[0] for l in en_rows)))


if __name__ == "__main__":
    main()
