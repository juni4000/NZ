#!/usr/bin/env python3
"""Dump verse embeddings from chroma_db into numpy files for server.py."""
import json
import os

import chromadb
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.dirname(os.path.abspath(__file__))

client = chromadb.PersistentClient(path=os.path.join(ROOT, "chroma_db"))
for name, lang in [("new_testament", "ru"), ("new_testament_en", "en")]:
    r = client.get_collection(name).get(include=["embeddings", "documents", "metadatas"])
    np.save(os.path.join(OUT, f"emb_{lang}.npy"), np.asarray(r["embeddings"], dtype=np.float32))
    verses = [
        {"reference": m["reference"], "book": m["book"], "chapter": m["chapter"], "verse": m["verse"], "text": d}
        for m, d in zip(r["metadatas"], r["documents"])
    ]
    with open(os.path.join(OUT, f"verses_{lang}.json"), "w", encoding="utf-8") as f:
        json.dump(verses, f, ensure_ascii=False)
    print(lang, len(verses))
