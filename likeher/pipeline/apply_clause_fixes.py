#!/usr/bin/env python3
"""Apply clause_fixes.json (from clause_audit.py + hand review) to the trial files. Run after enrich.py, before agent_rules.py.
- rules: quote -> the whole clause (old quote kept as quote_short), field changes (qualifier / allowance / when / plain ...)
- flagged registry rules not listed: quote -> the whole list item clause (top-level ';' part of the bullet), when it is at most
  auto_registry_max_len characters and the rule is not in "keep"
- remove: rules moved to the trial's removed_rules with the reason; add: new rules
Every new quote must be found word for word (normalised) in its source, or the script stops. Idempotent.
Writes cache/clause_fixes_applied.json (the change list)."""
import json, os, re, sys, glob, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, "../site/data")
sys.path.insert(0, HERE)
from check_quotes_lib import norm, unesc, paper_units, PROT
FX = json.load(open(os.path.join(HERE, "clause_fixes.json")))
AUD = {r["id"]: r for r in json.load(open(os.path.join(HERE, "cache/clause_audit.json")))}
KINDS = json.load(open(os.path.join(HERE, "paper_kinds.json")))
BASE = "https://ask-the-source-papers.netlify.app/lh/"

def ensure_xml(pmc):
    x = os.path.join(HERE, "cache/papers/%s.xml" % pmc)
    if not os.path.exists(x):
        open(x, "wb").write(urllib.request.urlopen(urllib.request.Request("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=" + pmc[3:], headers={"User-Agent": "likeher-check/0.1"}), timeout=60).read())

def in_source(t, r, q):
    q = norm(q)
    if r["source"] == "registry": return q in norm(t["eligibility_text"])
    if r["source"] == "protocol": return q in norm(PROT[t["nct"]]["text"])
    pmc = r.get("pmcid") or (r.get("source_url") or "").rstrip("/").split("/")[-1]
    ensure_xml(pmc)
    return any(q in u for u in paper_units(pmc))

def top_split(s):
    out = []; d = 0; cur = ""
    for ch in s:
        d += ch in "(["; d -= ch in ")]"
        if ch == ";" and d <= 0: out.append(cur); cur = ""
        else: cur += ch
    out.append(cur); return [o.strip() for o in out if o.strip()]

def registry_clause(text, quote):
    q = norm(quote).lower()
    for line in (text or "").split("\n"):
        if q in norm(line).lower():
            body = re.sub(r"^\s*(?:[*\-\u2022]|\d+[.)]|\[\d+\])\s*", "", line).strip()
            body = re.sub(r"^\\?-\s+", "", body)
            for s in top_split(body):
                if q in norm(s).lower(): return unesc(s).strip().rstrip(";").strip()
    return None

changes = []
for f in sorted(glob.glob(os.path.join(DATA, "trials/*.json"))):
    t = json.load(open(f)); nct = t["nct"]; changed = False
    for r in t["rules"]:
        rid = r["id"]; fx = FX["rules"].get(rid)
        if fx is None and rid not in FX["keep"] and r["source"] == "registry" and not r.get("source_field") and (AUD.get(rid) or {}).get("flag"):
            whole = registry_clause(t["eligibility_text"], r.get("quote_short") or r["quote"])
            if whole and norm(whole) != norm(r["quote"]) and len(whole) <= FX["auto_registry_max_len"]:
                fx = {"quote": whole, "why": "whole list item clause (auto)"}
        if not fx: continue
        before = {k: r.get(k) for k in ("quote", "field", "op", "value", "within_days", "qualifier", "allowance", "when", "plain")}
        if "quote" in fx and norm(fx["quote"]) != norm(r["quote"]):
            if not in_source(t, r, fx["quote"]): sys.exit("NOT IN SOURCE %s: %s" % (rid, fx["quote"]))
            r.setdefault("quote_short", r["quote"]); r["quote"] = fx["quote"]; r["quote_whole_clause"] = True
            r.pop("at", None)
        for k, v in (fx.get("set") or {}).items():
            if v is None: r.pop(k, None)
            else: r[k] = v
        if r.get("field") != "conditions" and "within_days" not in (fx.get("set") or {}) and r.get("field") not in ("event_qualitative",): pass
        if r.get("field") == "conditions" and (fx.get("set") or {}).get("value") and "within_days" not in fx["set"]: r.pop("within_days", None)
        r["clause_fix"] = fx["why"]
        after = {k: r.get(k) for k in before}
        if after != before: changes.append({"id": rid, "nct": nct, "acronym": t.get("acronym"), "why": fx["why"], "before": before, "after": after}); changed = True
    for rid, why in FX["remove"].items():
        if rid.split("-")[0] != nct: continue
        keep = [r for r in t["rules"] if r["id"] != rid]
        if len(keep) != len(t["rules"]):
            gone = [r for r in t["rules"] if r["id"] == rid][0]; gone["removed_because"] = why
            t.setdefault("removed_rules", []).append(gone); t["rules"] = keep; changed = True
            changes.append({"id": rid, "nct": nct, "acronym": t.get("acronym"), "why": why, "removed": True, "before": {"quote": gone["quote"], "field": gone["field"], "op": gone.get("op"), "value": gone.get("value")}})
    for a in FX["add"]:
        if a["id"].split("-")[0] != nct or any(r["id"] == a["id"] for r in t["rules"]): continue
        r = {k: v for k, v in a.items() if k not in ("after", "why", "paper_kind")}
        r["verified"] = True; r["clause_fix"] = a["why"]; r["added_by_clause_audit"] = True
        if r["source"] == "paper":
            pmc = r["pmcid"]; r["source_url"] = "https://pmc.ncbi.nlm.nih.gov/articles/%s/" % pmc
            if os.path.exists(os.path.join(HERE, "../papers-out", pmc, "text.json")): r["agent_url"] = BASE + pmc + "/"
            r.setdefault("source_label", (t.get("paper") or {}).get("label") if pmc == (t.get("paper") or {}).get("pmcid") else None)
            if not any(p.get("pmcid") == pmc for p in t.get("papers") or []):
                t.setdefault("papers", []).append({"pmcid": pmc, "kind": a.get("paper_kind") or (KINDS.get(pmc) or {}).get("kind", "secondary"), "label": r["source_label"], "url": r["source_url"], "agent_url": r.get("agent_url"), "open_licence": True})
        if not in_source(t, r, r["quote"]): sys.exit("NOT IN SOURCE %s: %s" % (a["id"], r["quote"]))
        i = next((k for k, x in enumerate(t["rules"]) if x["id"] == a["after"]), len(t["rules"]) - 1)
        t["rules"].insert(i + 1, r); changed = True
        changes.append({"id": a["id"], "nct": nct, "acronym": t.get("acronym"), "why": a["why"], "added": True, "after": {k: r.get(k) for k in ("quote", "field", "op", "value", "within_days", "qualifier", "when", "plain")}})
    if changed: open(f, "w").write(json.dumps(t, indent=1, ensure_ascii=False))
json.dump(changes, open(os.path.join(HERE, "cache/clause_fixes_applied.json"), "w"), indent=1, ensure_ascii=False)
print("changes:", len(changes))
for c in changes: print(c["id"], c.get("acronym"), "REMOVED" if c.get("removed") else "ADDED" if c.get("added") else "", "|", c["why"])
