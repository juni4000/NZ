"""
Shared data layer: source texts, versification mapping, cross-references.

Each translation keeps its own native numbering:
  ru  - Russian Synodal (ebible.org russyn), "rsc" versification (LXX psalms,
        superscriptions numbered as verse 1, Rom 14:24-26 = KJV Rom 16:25-27 ...);
        the non-canonical books come from ru.wikisource (russyn_dc_vpl.txt, russyn_x_vpl.txt)
  en  - King James Version (ebible.org eng-kjv, incl. Apocrypha), "eng" versification;
        a few extra books from other public-domain sources (eng_x_vpl.txt, see sources/fetch_extra.py)

Both map to the "org" (original) versification via the Copenhagen Alliance
standard mappings; ru <-> en goes through org. OpenBible cross-references are
in KJV numbering and get mapped to ru numbering for the Russian text.
"""
import json
import os
import re
from functools import lru_cache

from books import BOOKS, BY_CODE, BY_OSIS, EN_MISSING, RU_MISSING

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "sources")
LANGS = ("ru", "en")
VRS = {"ru": "rsc", "en": "eng"}

# ebible VPL uses a few legacy codes
_VPL_ALIAS = {"PRA": "S3Y", "PRM": "MAN", "SOL": "SNG", "EZE": "EZK", "JOE": "JOL", "NAH": "NAM", "MAR": "MRK", "JOH": "JHN",
              "PHI": "PHP", "JAM": "JAS", "1JO": "1JN", "2JO": "2JN", "3JO": "3JN"}
_VPL_FILES = {"ru": ["russyn_vpl.txt", "russyn_dc_vpl.txt", "russyn_x_vpl.txt"],
              "en": ["eng-kjv_vpl.txt", "eng_x_vpl.txt"]}


# The ebible Synodal text has ~25 Latin look-alikes inside Russian words
# ("лицoм", "Cтефана", "B осуждение"); they break exact-word search.
_HOMOGLYPHS = str.maketrans("acekopxyABCEHKMOPTX", "асекорхуАВСЕНКМОРТХ")


def clean_text(s, lang):
    s = s.replace("¶", " ")
    if lang == "ru":
        # Latin look-alikes inside Cyrillic words (or standing alone); whole Latin words are real glosses
        s = re.sub(r"[A-Za-zА-Яа-яЁё]+", lambda m: m[0].translate(_HOMOGLYPHS)
                   if len(m[0]) == 1 or re.search("[А-Яа-яЁё]", m[0]) else m[0], s)
    return re.sub(r"\s+", " ", s).strip()


def _renumber_esg(chapters):
    """KJV prints the additions to Esther as chapters 10:4-16:24 of a book that begins at 10:4.
    Chapters 10-16 become 1-7 and 10:4-13 become 1:1-10, so every chapter starts at verse 1."""
    out = {c - 9: dict(vs) for c, vs in chapters.items()}
    out[1] = {v - 3: t for v, t in out[1].items()}
    return out


@lru_cache(maxsize=None)
def load_text(lang):
    """{code: [[verse1, verse2, ...] per chapter]} in the translation's own numbering."""
    raw = {}
    for fn in _VPL_FILES[lang]:
        with open(os.path.join(SRC, fn), encoding="utf-8") as f:
            for line in f:
                m = re.match(r"(\S+) (\d+):(\d+) (.*)", line.rstrip("\n"))
                if not m:
                    continue
                code = _VPL_ALIAS.get(m[1], m[1])
                if code in BY_CODE:
                    raw.setdefault(code, {}).setdefault(int(m[2]), {})[int(m[3])] = clean_text(m[4], lang)
    out = {}
    for b in BOOKS:
        chapters = raw.get(b["code"])
        if chapters is None:
            # only books a translation does not have at all may be absent
            assert b["code"] in (EN_MISSING if lang == "en" else RU_MISSING), f"{lang}: {b['code']} missing in sources"
            continue
        assert b["code"] not in (EN_MISSING if lang == "en" else RU_MISSING), f"{lang}: {b['code']} is listed as missing but has text"
        if b["code"] == "ESG":
            chapters = _renumber_esg(chapters)
        out[b["code"]] = [
            [chapters[c][v] for v in range(1, max(chapters[c]) + 1)]
            for c in range(1, max(chapters) + 1)
        ]
    return out


def verse_exists(lang, code, c, v):
    chs = load_text(lang).get(code)
    return bool(chs) and 1 <= c <= len(chs) and 1 <= v <= len(chs[c - 1])


# ── versification ─────────────────────────────────────────────────────────────

def _parse_range(s):
    m = re.fullmatch(r"([1-4A-Z]{3}) (\d+):(\d+)(?:-(\d+))?", s)
    if not m:
        return None  # lettered sub-verses (Greek Esther etc.) - not in our canon
    code, c, v1 = m[1], int(m[2]), int(m[3])
    v2 = int(m[4]) if m[4] else v1
    return [(code, c, v) for v in range(v1, v2 + 1)]


@lru_cache(maxsize=None)
def _to_org(vrs):
    with open(os.path.join(SRC, f"vrs_{vrs}.json"), encoding="utf-8") as f:
        mapped = json.load(f)["mappedVerses"]
    out = {}
    for k, v in mapped.items():
        a, b = _parse_range(k), _parse_range(v)
        if a and b and len(a) == len(b):
            out.update(zip(a, b))
    return out


@lru_cache(maxsize=None)
def _from_org(vrs):
    inv = {}
    for k, v in _to_org(vrs).items():
        inv.setdefault(v, k)
    return inv


def map_ref(code, c, v, src, dst):
    """Map a verse from one language's numbering to the other's.

    Returns (code, c, v) that exists in dst, or None for verses dst lacks.
    Verse 0 (a psalm superscription the target prints unnumbered) folds into 1.
    """
    if src == dst:
        return (code, c, v)
    key = (code, c, v)
    org = _to_org(VRS[src]).get(key)
    back = _from_org(VRS[dst]).get(org or key)
    explicit = org is not None or back is not None
    tgt = back or org or key
    if tgt[2] == 0:
        tgt = (tgt[0], tgt[1], 1)
    if not verse_exists(dst, *tgt):
        return None
    # Non-canonical books have no numbering spec: the same number is trusted only
    # when the chapter has the same number of verses in both translations
    # (Sirach and a few others are numbered differently).
    if not explicit and BY_CODE[code]["dc"]:
        if len(load_text(src)[code][c - 1]) != len(load_text(dst)[tgt[0]][tgt[1] - 1]):
            return None
    return tgt


# ── cross-references ──────────────────────────────────────────────────────────

def _parse_osis(ref):
    m = re.fullmatch(r"([1-3]?[A-Za-z]+)\.(\d+)\.(\d+)", ref)
    if not m or m[1] not in BY_OSIS:
        return None
    return BY_OSIS[m[1]]["code"], int(m[2]), int(m[3])


@lru_cache(maxsize=None)
def load_xrefs():
    """{(code, c, v) in KJV numbering: [(votes, (code,c,v_start), (code,c,v_end)), ...]} sorted by votes."""
    out = {}
    with open(os.path.join(SRC, "openbible_cross_references.txt"), encoding="utf-8") as f:
        next(f)
        for line in f:
            frm, to, votes = line.rstrip("\n").split("\t")[:3]
            votes = int(votes)
            if votes <= 0:
                continue  # down-voted suggestions
            a = _parse_osis(frm)
            parts = to.split("-")
            s = _parse_osis(parts[0])
            e = _parse_osis(parts[1]) if len(parts) > 1 else s
            if not (a and s and e):
                continue
            out.setdefault(a, []).append((votes, s, e))
    for v in out.values():
        v.sort(key=lambda x: -x[0])
    return out


def xrefs_for(lang, code, c, v):
    """Cross-references of a verse (given in `lang` numbering), as [code, c, v1, v2] in `lang` numbering."""
    kjv = map_ref(code, c, v, lang, "en")
    if not kjv:
        return []
    out, seen = [], set()
    for _votes, s, e in load_xrefs().get(kjv, []):
        s2 = map_ref(*s, "en", lang)
        if not s2:
            continue
        e2 = map_ref(*e, "en", lang) if e != s else s2
        # keep a range only when it stays inside one chapter after mapping
        v2 = e2[2] if e2 and e2[:2] == s2[:2] and e2[2] >= s2[2] else s2[2]
        item = (s2[0], s2[1], s2[2], v2)
        if item not in seen:
            seen.add(item)
            out.append(list(item))
    return out
