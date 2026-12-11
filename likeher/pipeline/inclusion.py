#!/usr/bin/env python3
"""Per trial: the condition it enrolled (indication key from a fixed list) and its main inclusion requirement in plain words,
with the registry's own words for it. Claude (claude-sonnet-5-5, temperature 0) reads only the public registry record, never a
patient; cached by prompt hash in cache/inclusion.json. enrich.py verifies every quote word for word against the registry text
(an unverified quote is dropped) and writes trial.indication / trial.main_inclusion.
Run: ANTHROPIC_BASE_URL=https://api.anthropic.com ANTHROPIC_API_KEY=... python3 inclusion.py   (cached answers need no key)
"""
import json, os, sys, time, hashlib, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from extract import js
MODEL = "claude-sonnet-5-5"; CACHE = os.path.join(HERE, "cache/inclusion.json")
KEYS = {"af": "atrial fibrillation", "vte": "a blood clot in a leg or lung (DVT/PE)", "hf": "heart failure", "t2d": "type 2 diabetes",
        "ckd": "chronic kidney disease", "ascvd": "heart or artery disease, or high risk of it (cholesterol trials)", "acs": "a recent heart attack or unstable angina",
        "hypertension": "high blood pressure", "osteoporosis": "osteoporosis", "alzheimers": "early Alzheimer's disease or dementia", "oab": "overactive bladder",
        "obesity": "overweight or obesity", "hypothyroid": "an underactive thyroid", "vaccine": "healthy older adults (vaccine)", "other": "something else"}
SYSTEM = "You read clinical trial registry records and answer with JSON only. Copy quotes character for character from the record; never paraphrase inside a quote."
def prompt(rec):
    ps = rec["protocolSection"]; el = ps.get("eligibilityModule", {})
    return ("Trial %s: %s\nConditions: %s\nMinimum age: %s\n\nEligibility criteria (registry):\n%s\n\n" % (ps["identificationModule"]["nctId"], ps["identificationModule"].get("officialTitle") or ps["identificationModule"].get("briefTitle"),
            ", ".join(ps.get("conditionsModule", {}).get("conditions", [])), el.get("minimumAge"), el.get("eligibilityCriteria", ""))
            + "Answer with one JSON object:\n{\"indication\": one key from %s (the condition every participant had to have; vaccine for healthy-volunteer vaccine trials),\n" % json.dumps(KEYS)
            + " \"indication_label\": the condition in plain words, at most 8 words (e.g. \"atrial fibrillation\", \"type 2 diabetes\", \"a clot in a leg vein (DVT)\"),\n"
            + " \"main_inclusion_quote\": the shortest passage of the INCLUSION criteria above that states the condition people had to have, copied exactly (null if the inclusion criteria do not state one),\n"
            + " \"main_inclusion_plain\": that requirement in plain words a 75-year-old understands, about the trial in the third person, starting \"took only people\" (e.g. \"took only people with type 2 diabetes\"), at most 25 words, saying nothing the quote does not say (null if no quote)}")
def call(user):
    base = os.environ["ANTHROPIC_BASE_URL"].rstrip("/"); k = os.environ["ANTHROPIC_API_KEY"]
    body = json.dumps({"model": MODEL, "max_tokens": 800, "temperature": 0, "system": SYSTEM, "messages": [{"role": "user", "content": user}]}).encode()
    req = urllib.request.Request(base + "/v1/messages", data=body, headers={"content-type": "application/json", "x-api-key": k, "anthropic-version": "2023-06-01"})
    for a in range(3):
        try:
            r = json.load(urllib.request.urlopen(req, timeout=180)); return "".join(b.get("text", "") for b in r["content"] if b.get("type") == "text"), r.get("model")
        except Exception as e: print("ERR", str(e)[:200], file=sys.stderr); time.sleep(6)
    return "", None
if __name__ == "__main__":
    cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
    live = set()
    for nct in json.load(open(os.path.join(HERE, "catalog_in.json")))["trials"]:
        user = prompt(json.load(open(os.path.join(HERE, "cache/ctgov/%s.json" % nct))))
        k = hashlib.sha256((MODEL + SYSTEM + user).encode()).hexdigest()[:24]; live.add(k)
        if k in cache: continue
        out, model = call(user)
        cache[k] = {"nct": nct, "parsed": js(out), "raw": out, "model": model, "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
        json.dump(cache, open(CACHE, "w"), indent=1, ensure_ascii=False)
        print(nct, (cache[k]["parsed"] or {}).get("indication"), flush=True)
    cache = {k: v for k, v in cache.items() if k in live}   # drop answers to an older prompt
    json.dump(cache, open(CACHE, "w"), indent=1, ensure_ascii=False)
