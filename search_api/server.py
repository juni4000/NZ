#!/usr/bin/env python3
"""
Search API for 1bitclaw.com/bible (whole Bible incl. non-canonical books, ru Synodal + en KJV).

The site itself is static (Cloudflare Pages); only search needs a server.

  GET /search?q=...&lang=ru|en&mode=sem|text&scope=all|ot|nt|dc|<BOOK>[,...]&n=20&offset=0
      scope is "all" or a comma-separated list of groups (ot, nt, dc = non-canonical)
      and/or USFM book codes (GEN,PSA,JHN,TOB ...); the union is searched.
      -> {"results": [{code, c, v, text, relevance?}], "total": N, "mode": ...}
  GET /health -> {"ok": true, "verses": {...}}

sem:  cosine similarity over precomputed embeddings plus a lexical bonus
      (share of the query's word stems found in the verse, weight STEM_WEIGHT).
      Pure embeddings ranked short generic verses ("Я Господь") above the
      obvious hit; on the 20-query check in tests/ the hybrid lifts MRR
      from 0.72 to 0.97. relevance % = score / (1 + STEM_WEIGHT).
text: every word must occur (prefix match, case/ё-insensitive); "a phrase in
      quotes" must occur verbatim. Results in canonical order.

Data files (emb_<lang>.npy, verses_<lang>.json) come from export_embeddings.py.
"""
import json
import os
import re
import threading
from functools import lru_cache
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import numpy as np
from sentence_transformers import SentenceTransformer

HERE = os.path.dirname(os.path.abspath(__file__))
HOST = os.environ.get("BIBLE_HOST", "127.0.0.1")
PORT = int(os.environ.get("BIBLE_PORT", "8811"))
ALLOWED_ORIGINS = set(os.environ.get(
    "BIBLE_ALLOWED_ORIGINS",
    "https://1bitclaw.com,https://www.1bitclaw.com,http://localhost:8000",
).split(","))
MAX_N = 50
MAX_QUERY = 300
MAX_OFFSET = 1000
NT_START, NT_END = "MAT", "REV"  # books after REV are the non-canonical ones
MAX_SCOPE_TOKENS = 100
STEM_LEN = 5
STEM_WEIGHT = 0.4


def norm(s):
    return re.sub(r"[^\w\s]", " ", s.lower().replace("ё", "е")).split()


def stems(s):
    return {w[:STEM_LEN] for w in norm(s) if len(w) > 2}


class Corpus:
    def __init__(self, lang):
        emb = np.load(os.path.join(HERE, f"emb_{lang}.npy"))
        self.emb = emb / np.linalg.norm(emb, axis=1, keepdims=True)
        with open(os.path.join(HERE, f"verses_{lang}.json"), encoding="utf-8") as f:
            self.rows = json.load(f)
        assert len(self.rows) == len(self.emb)
        self.codes = np.array([r[0] for r in self.rows])
        self.order = list(dict.fromkeys(self.codes.tolist()))
        nt, dc = self.order.index(NT_START), self.order.index(NT_END) + 1
        self.groups = {"ot": self.order[:nt], "nt": self.order[nt:dc], "dc": self.order[dc:]}
        self.words = [" " + " ".join(norm(r[3])) + " " for r in self.rows]
        index = {}
        for i, r in enumerate(self.rows):
            for st in stems(r[3]):
                index.setdefault(st, []).append(i)
        self.stem_index = {k: np.array(v, dtype=np.int32) for k, v in index.items()}

    def mask(self, scope):
        """Boolean row mask for a scope string, or None for "search everything"."""
        codes = set()
        for tok in scope.split(",")[:MAX_SCOPE_TOKENS]:
            tok = tok.strip()
            if tok == "all":
                return None
            if tok in self.groups:
                codes.update(self.groups[tok])
            elif tok in self.order:
                codes.add(tok)
        return np.isin(self.codes, list(codes)) if codes else None


print("Loading model and embeddings...", flush=True)
model = SentenceTransformer("paraphrase-multilingual-MiniLM-L12-v2", device="cpu")
model_lock = threading.Lock()
DATA = {lang: Corpus(lang) for lang in ("ru", "en")}
print("Ready: " + ", ".join(f"{k}={len(v.rows)}" for k, v in DATA.items()), flush=True)


@lru_cache(maxsize=2048)
def embed(query):
    with model_lock:
        return model.encode(query).astype(np.float32)


def row(corpus, i, **extra):
    code, c, v, text = corpus.rows[i]
    return {"code": code, "c": c, "v": v, "text": text, **extra}


def search_sem(corpus, query, scope, n, offset):
    q = embed(query)
    score = corpus.emb @ (q / np.linalg.norm(q))
    qs = stems(query)
    if qs:
        bonus = np.zeros(len(score), dtype=np.float32)
        for st in qs:
            ids = corpus.stem_index.get(st)
            if ids is not None:
                bonus[ids] += 1.0
        score = score + STEM_WEIGHT * bonus / len(qs)
    m = corpus.mask(scope)
    if m is not None:
        score = np.where(m, score, -np.inf)
    total = int(np.isfinite(score).sum())
    k = min(offset + n, total)
    if k <= offset:
        return [], total
    top = np.argpartition(-score, k - 1)[:k]
    top = top[np.argsort(-score[top])][offset:]
    return [row(corpus, int(i), relevance=round(min(1.0, max(0.0, float(score[i]) / (1 + STEM_WEIGHT))) * 100, 1))
            for i in top], total


def search_text(corpus, query, scope, n, offset):
    phrases = [" ".join(norm(p)) for p in re.findall(r'"([^"]+)"', query)]
    words = norm(re.sub(r'"[^"]*"', " ", query))
    needles = [" " + p + " " for p in phrases if p] + [" " + w for w in words]
    if not needles:
        return [], 0
    m = corpus.mask(scope)
    hits = [i for i, text in enumerate(corpus.words)
            if (m is None or m[i]) and all(nd in text for nd in needles)]
    return [row(corpus, i) for i in hits[offset:offset + n]], len(hits)


class Handler(BaseHTTPRequestHandler):
    def _send(self, status, body):
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        origin = self.headers.get("Origin")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        url = urlparse(self.path)
        p = {k: v[0] for k, v in parse_qs(url.query).items()}
        if url.path == "/health":
            return self._send(200, {"ok": True, "verses": {k: len(v.rows) for k, v in DATA.items()}})
        if url.path != "/search":
            return self._send(404, {"error": "not found"})

        query = p.get("q", "").strip()[:MAX_QUERY]
        corpus = DATA.get(p.get("lang"), DATA["ru"])
        mode = "text" if p.get("mode") == "text" else "sem"
        scope = p.get("scope", "all")[:600]
        try:
            n = min(max(int(p.get("n", 20)), 1), MAX_N)
            offset = min(max(int(p.get("offset", 0)), 0), MAX_OFFSET)
        except ValueError:
            n, offset = 20, 0
        if not query:
            return self._send(200, {"results": [], "total": 0, "mode": mode})
        fn = search_text if mode == "text" else search_sem
        results, total = fn(corpus, query, scope, n, offset)
        self._send(200, {"results": results, "total": total, "mode": mode})

    def log_message(self, fmt, *args):
        pass  # no query logging


if __name__ == "__main__":
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
