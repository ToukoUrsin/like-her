#!/usr/bin/env python3
"""Write europepmc_result.json (from epmc_verify.py) into the trial files:
  rule.europepmc / age_result.europepmc / main_inclusion.europepmc = {pmcid, url, verified, how, checked_at}
  paper.europepmc_url / papers[].europepmc_url = the REST fullTextXML URL.
A quote whose paper Europe PMC did not return keeps verified:false with how saying so (our own verification is unchanged).
Run before agent_rules.py, which copies rule.europepmc into each paper site's rules.json."""
import json, os, glob, sys
HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, "../../site/data/trials")
res = json.load(open(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "europepmc_result.json")))
by = {(q["nct"], q["id"], q["quote"]): q for q in res["quotes"]}
URL = "https://www.ebi.ac.uk/europepmc/webservices/rest/%s/fullTextXML"
n = v = 0
for tf in sorted(glob.glob(os.path.join(DATA, "*.json"))):
    t = json.load(open(tf)); ch = False
    def put(obj, key):
        global n, v
        q = by.get((t["nct"], key, obj.get("quote")))
        if not q: return False
        obj["europepmc"] = {"pmcid": q["pmcid"], "url": URL % q["pmcid"], "verified": q["europepmc_verified"], "how": q["how"], "checked_at": res["checked_at"]}
        n += 1; v += bool(q["europepmc_verified"]); return True
    for r in t["rules"]:
        r.pop("europepmc", None); ch = put(r, r["id"]) or ch
    for k in ("age_result", "main_inclusion"):
        if t.get(k): t[k].pop("europepmc", None); ch = put(t[k], k) or ch
    for p in [t.get("paper")] + (t.get("papers") or []):
        if p and p.get("pmcid") and p["pmcid"] in res["papers"]: p["europepmc_url"] = URL % p["pmcid"]; ch = True
    if ch: json.dump(t, open(tf, "w"), indent=1, ensure_ascii=False)
print(json.dumps({"quotes_merged": n, "europepmc_verified": v, "papers_fetched": sum(1 for m in res["papers"].values() if m["bytes"]), "papers": len(res["papers"]), "checked_at": res["checked_at"]}))
