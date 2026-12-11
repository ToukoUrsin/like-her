#!/usr/bin/env python3
# Rule extraction with Claude (claude-sonnet-5-5, temperature 0), sequential, cached by prompt hash.
# The model sees only public trial text (registry criteria, or the paper/protocol paragraphs), never a patient.
# Run: ANTHROPIC_BASE_URL=https://api.anthropic.com ANTHROPIC_API_KEY=... python3 extract.py
import json, os, re, sys, time, hashlib, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from prompts import SYSTEM, SCHEMA, reg_block, paper_block
MODEL = "claude-sonnet-5-5"
CACHE = os.path.join(HERE, "cache/extract.json")
def key(user): return hashlib.sha256((MODEL + "\n" + SYSTEM + "\n" + user).encode()).hexdigest()[:24]
def js(t):
    dec = json.JSONDecoder(); best = None
    for m in re.finditer(r"(?:^|\n)\s*(\{)", t or ""):
        try: best = dec.raw_decode(t, m.start(1))[0]
        except Exception: pass
    return best
def call(user):
    base = os.environ["ANTHROPIC_BASE_URL"].rstrip("/"); k = os.environ["ANTHROPIC_API_KEY"]
    body = json.dumps({"model": MODEL, "max_tokens": 4000, "temperature": 0, "system": SYSTEM, "messages": [{"role": "user", "content": user}]}).encode()
    req = urllib.request.Request(base + "/v1/messages", data=body, headers={"content-type": "application/json", "x-api-key": k, "anthropic-version": "2023-06-01"})
    for a in range(3):
        try:
            r = json.load(urllib.request.urlopen(req, timeout=300)); return "".join(b.get("text", "") for b in r["content"] if b.get("type") == "text"), r.get("model")
        except Exception as e:
            print("ERR", type(e).__name__, str(e)[:200], file=sys.stderr); time.sleep(8)
    return "", None
def jobs():
    cat = json.load(open(os.path.join(HERE, "catalog_in.json")))
    pt = json.load(open(os.path.join(HERE, "cache/paper_text_spike.json"))); pt.update(json.load(open(os.path.join(HERE, "cache/paper_text_new.json"))))
    for nct in cat["trials"]:
        s = json.load(open(os.path.join(HERE, "cache/ctgov/%s.json" % nct)))
        yield nct, "registry", reg_block(nct, s["protocolSection"].get("eligibilityModule", {})) + "\n\n" + SCHEMA
        if nct in pt: yield nct, "paper", paper_block(pt[nct]) + "\n\n" + SCHEMA
if __name__ == "__main__":
    cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
    n = 0
    for nct, mode, user in jobs():
        k = key(user)
        if k in cache: continue
        if "--dry" in sys.argv: print("TODO", nct, mode); n += 1; continue
        t0 = time.time(); out, model = call(user)
        cache[k] = {"nct": nct, "mode": mode, "raw": out, "parsed": js(out), "model": model, "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "secs": round(time.time() - t0, 1)}
        json.dump(cache, open(CACHE, "w"), indent=1, ensure_ascii=False); n += 1
        print(nct, mode, "ok" if cache[k]["parsed"] else "PARSE_FAIL", cache[k]["secs"], model, flush=True)
    print("calls/todo this run:", n)
