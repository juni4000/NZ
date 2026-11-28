#!/usr/bin/env python3
"""
Embed every verse of both translations for server.py.

Writes emb_<lang>.npy (float32, one row per verse) and verses_<lang>.json
([[code, chapter, verse, text], ...] in the same row order). Takes a few
minutes per language on a laptop.
"""
import json
import os
import re
import sys

import numpy as np
from sentence_transformers import SentenceTransformer

OUT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(OUT))
import bible_data as D  # noqa: E402
from books import BOOKS  # noqa: E402

MODEL = "paraphrase-multilingual-MiniLM-L12-v2"


def plain(text):
    return re.sub(r"[\[\]⟦⟧⟪⟫⟮⟯]", "", text)  # KJV marks supplied words with [ ]; ⟦ ⟧ = SSR divergences


if __name__ == "__main__":
    langs = sys.argv[1:] or list(D.LANGS)
    model = SentenceTransformer(MODEL)
    for lang in langs:
        text = D.load_text(lang)
        rows = [[b["code"], ci, vi, plain(t)]
                for b in BOOKS if b["code"] in text and b["code"] != "SSR"  # SSR duplicates SSJ with markup;
                # a translation may lack a book (EN: 3 Maccabees)
                for ci, ch in enumerate(text[b["code"]], start=1)
                for vi, t in enumerate(ch, start=1)]
        emb = model.encode([r[3] for r in rows], batch_size=128, show_progress_bar=True,
                           convert_to_numpy=True).astype(np.float32)
        np.save(os.path.join(OUT, f"emb_{lang}.npy"), emb)
        with open(os.path.join(OUT, f"verses_{lang}.json"), "w", encoding="utf-8") as f:
            json.dump(rows, f, ensure_ascii=False, separators=(",", ":"))
        print(lang, emb.shape, flush=True)
