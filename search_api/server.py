#!/usr/bin/env python3
"""
Semantic search API for 1bitclaw.com/bible.

Static frontend lives on Cloudflare Pages; only /search needs a model, so this
is the whole backend: brute-force squared-L2 over precomputed verse embeddings
(same metric Chroma used, so rankings match the old app.py). Relevance % is
cosine similarity: app.py's (1 - L2²) was always <= 0 on these unnormalized
vectors, so it showed 0% for every hit.

  GET /search?q=...&lang=ru|en&n=20  -> {"results": [...]}
  GET /health                        -> {"ok": true, ...}

Data files (emb_<lang>.npy, verses_<lang>.json) come from export_embeddings.py.
"""
import json
import os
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

print("Loading model and embeddings...", flush=True)
model = SentenceTransformer("paraphrase-multilingual-MiniLM-L12-v2", device="cpu")
model_lock = threading.Lock()

DATA = {}
for lang in ("ru", "en"):
    emb = np.load(os.path.join(HERE, f"emb_{lang}.npy"))
    with open(os.path.join(HERE, f"verses_{lang}.json"), encoding="utf-8") as f:
        verses = json.load(f)
    DATA[lang] = (emb, (emb * emb).sum(axis=1), verses)
print("Ready: " + ", ".join(f"{k}={len(v[2])}" for k, v in DATA.items()), flush=True)


@lru_cache(maxsize=2048)
def embed(query):
    with model_lock:
        return model.encode(query).astype(np.float32)


def search(query, lang, n):
    emb, sq_norms, verses = DATA[lang]
    q = embed(query)
    dist = sq_norms - 2.0 * (emb @ q) + float(q @ q)  # squared L2, as Chroma
    top = np.argpartition(dist, n)[:n]
    top = top[np.argsort(dist[top])]
    cos = (emb[top] @ q) / np.sqrt(sq_norms[top] * float(q @ q))
    return [
        {**verses[i], "relevance": round(max(0.0, float(c)) * 100, 1), "language": lang}
        for i, c in zip(top, cos)
    ]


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
        params = parse_qs(url.query)
        if url.path == "/health":
            return self._send(200, {"ok": True, "verses": {k: len(v[2]) for k, v in DATA.items()}})
        if url.path != "/search":
            return self._send(404, {"error": "not found"})

        query = (params.get("q") or [""])[0].strip()[:MAX_QUERY]
        lang = (params.get("lang") or ["ru"])[0]
        if lang not in DATA:
            lang = "ru"
        try:
            n = min(max(int((params.get("n") or ["20"])[0]), 1), MAX_N)
        except ValueError:
            n = 20
        if not query:
            return self._send(200, {"results": []})
        self._send(200, {"results": search(query, lang, n)})

    def log_message(self, fmt, *args):
        pass  # no query logging


if __name__ == "__main__":
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
