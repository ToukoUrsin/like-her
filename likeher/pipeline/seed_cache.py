#!/usr/bin/env python3
# Seed cache/extract.json with the baseline test's extractions (same model, prompt and text), keyed the same way.
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from prompts import SCHEMA, reg_block, paper_block
from extract import key, CACHE
B = sys.argv[1]
ct = json.load(open(B + "/ctgov.json")); pt = json.load(open(B + "/paper_text.json"))
cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
for mode, f in (("registry", "out_ours_reg.json"), ("paper", "out_ours_paper.json")):
    for nct, v in json.load(open(B + "/" + f)).items():
        user = (reg_block(nct, ct[nct]["elig"]) if mode == "registry" else paper_block(pt[nct])) + "\n\n" + SCHEMA
        cache.setdefault(key(user), {"nct": nct, "mode": mode, "raw": v["raw"], "parsed": v["parsed"], "model": v.get("model"), "at": "2026-12-11T05:40:00Z", "secs": v.get("secs"), "seeded_from": "baseline/" + f})
json.dump(cache, open(CACHE, "w"), indent=1, ensure_ascii=False)
print("cache entries", len(cache))
