#!/usr/bin/env python3
"""Clause audit: is each rule's quote the whole clause it comes from?
For every rule (not registry structured fields), find the quote in its source text, take the clause unit around it
(registry/protocol: the bullet line; paper: the <p>/<list-item> sentence), split that unit at top-level ';' and report what
the quote leaves out of its sub-unit. A rule is flagged when the left-out text carries an alternative or a condition:
or / and / unless / except / other than / allowed / permitted / if / a second time window / a dose. Hand review decides.
Writes cache/clause_audit.json and prints the flagged rules.
"""
import json, os, re, sys, glob, html
HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, "../site/data")
sys.path.insert(0, HERE)
from check_quotes_lib import norm, paper_units, PROT
KEY = re.compile(r"\b(or|and|unless|except|other than|allowed|permitted|if|within|prior|previous|last|days?|weeks?|months?|years?|mg|dose|excluding|including|but|without|>|<|≤|≥)\b|[<>≤≥]", re.I)

def subunits(unit):
    out = []; depth = 0; cur = ""
    for ch in unit:
        depth += ch in "([" ; depth -= ch in ")]"
        if ch == ";" and depth <= 0: out.append(cur); cur = ""
        else: cur += ch
    out.append(cur); return [o for o in out if o.strip()]

def find_unit(units, q):
    for u in units:
        nu = norm(u)
        if q.lower() in nu.lower():
            for s in subunits(nu):
                if q.lower() in s.lower(): return nu, s
            return nu, nu  # quote spans ';'
    return None, None

def registry_units(text):
    lines = [l for l in re.split(r"\n+", text or "") if l.strip()]
    return lines

rows = []
for f in sorted(glob.glob(os.path.join(DATA, "trials/*.json"))):
    t = json.load(open(f)); nct = t["nct"]
    for r in t["rules"]:
        if r.get("source_field"): continue
        q = norm(r["quote"])
        if r["source"] == "registry": units = registry_units(t["eligibility_text"])
        elif r["source"] == "protocol": units = registry_units(PROT.get(nct, {}).get("text", ""))
        else: units = paper_units(r.get("pmcid") or (r.get("source_url") or "").rstrip("/").split("/")[-1])
        unit, sub = find_unit(units, q)
        row = {"nct": nct, "acronym": t.get("acronym"), "id": r["id"], "source": r["source"], "kind": r["kind"], "field": r["field"], "op": r.get("op"), "value": r.get("value"), "within_days": r.get("within_days"), "quote": r["quote"], "found": unit is not None}
        if unit is not None:
            ql = sub.lower().find(q.lower())
            before = sub[:ql].strip(" ,:-*•\t") if ql >= 0 else ""
            after = sub[ql + len(q):].strip(" .,:-*•\t") if ql >= 0 else ""
            row.update(sub=sub.strip(), before=before, after=after)
            left = (before + " " + after).strip()
            row["flag"] = bool(left and KEY.search(left))
        rows.append(row)
json.dump(rows, open(os.path.join(HERE, "cache/clause_audit.json"), "w"), indent=1, ensure_ascii=False)
fl = [r for r in rows if r.get("flag")]
print("rules audited: %d, located: %d, flagged: %d" % (len(rows), sum(r["found"] for r in rows), len(fl)))
for r in rows:
    if not r["found"]: print("NOTFOUND", r["nct"], r["id"], r["quote"][:80])
