#!/usr/bin/env python3
"""Additions to the trial files, run after build_catalog.py (and before agent_rules.py). No model is called here.
- trial.group / trial.group_label: "older_adults" / "made for older adults" when the registry's minimum age is 65 or more, or
  its title says the trial is for elderly / older people (trial.older_adults.why says which). drugs.json: drug.trials_older,
  drug.indication_key (from the drug's condition).
- trial.indication {key, label} and trial.main_inclusion {plain, quote, source, source_url, verified} from cache/inclusion.json
  (inclusion.py); the quote must be found word for word in the registry text, else main_inclusion is null.
  inclusion_overrides.json: hand entries (ELDERCARE-AF's paper sentence), still verified by code.
- rule.plain from plain_overrides.json (found by audit_plain.mjs): a plain line that says only what the quote says.
- A time-limited rule whose quote stops before its time window: the quote is extended to the end of its criterion line in the
  same source text (registry or protocol) when that line names the window; rule.quote_extended = true.
- trial.counts {enrolled, analysed}: the two denominators, labelled, when the registry's enrollment and the posted baseline differ.
"""
import json, os, re, sys, glob, html, unicodedata
HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, "../site/data")
def J(p): return json.load(open(os.path.join(HERE, p)))
def unesc(t): return re.sub(r"\\([<>\[\]^*_~#|])", r"\1", t or "")
def norm(s):
    s = unicodedata.normalize("NFKC", html.unescape(unesc(s or "")))
    for a in "\u2010\u2011\u2012\u2013\u2014\u2212": s = s.replace(a, "-")
    s = s.replace("\u201c", '"').replace("\u201d", '"').replace("\u2018", "'").replace("\u2019", "'").replace("\u00ad", "")
    return re.sub(r"\s+", " ", s).strip()
def strings(o):
    if isinstance(o, str): yield o
    elif isinstance(o, dict):
        for v in o.values(): yield from strings(v)
    elif isinstance(o, list):
        for v in o: yield from strings(v)
def paper_text(pmc):
    f = os.path.join(HERE, "../papers-out", pmc, "text.json")
    return " \n ".join(norm(s) for s in strings(json.load(open(f)))) if os.path.exists(f) else ""
KEY_OF_CONDITION = {"Atrial fibrillation (stroke prevention)": "af", "Heart failure": "hf", "Kidney disease": "ckd", "Type 2 diabetes": "t2d",
    "Cholesterol and heart disease": "ascvd", "High blood pressure": "hypertension", "Osteoporosis": "osteoporosis", "Dementia (Alzheimer's)": "alzheimers",
    "Heart attack and stents": "acs", "Heart disease prevention": "ascvd", "Overactive bladder": "oab", "Vaccines": "vaccine", "Thyroid": "hypothyroid"}
OLD = re.compile(r"\b(elderly|older (adults|patients|people|subjects|participants|women|men|persons)|aged (6[5-9]|[78]\d) (years )?(and|or) (older|over)|very old|octogenarian)", re.I)
inc = {}
if os.path.exists(os.path.join(HERE, "cache/inclusion.json")):
    for v in J("cache/inclusion.json").values():
        if not v.get("parsed"):   # a reply with a stray comma or cut short: read the string fields it does have
            v["parsed"] = {k: m.group(1) for k in ("indication", "indication_label", "main_inclusion_quote", "main_inclusion_plain")
                           for m in [re.search(r'"%s":\s*"((?:[^"\\]|\\.)*)"' % k, v.get("raw") or "")] if m} or None
        if v.get("parsed"): inc[v["nct"]] = v
INC_OVR = {o["nct"]: o for o in J("inclusion_overrides.json")["items"]}
PLAIN = {}
for o in J("plain_overrides.json")["items"]:
    if o.get("plain"): PLAIN.setdefault(o["nct"], []).append(o)
PROT = J("cache/prot_sections_spike.json")
WIN = re.compile(r"\b(\d+|one|two|three|four|six|twelve)\s*(day|week|month|year)s?\b", re.I)
stats = {"older_adults": 0, "indication": 0, "main_inclusion": 0, "main_inclusion_dropped": 0, "plain": 0, "quote_extended": 0, "counts": 0}
changed_plain = []
for tf in sorted(glob.glob(os.path.join(DATA, "trials/*.json"))):
    t = json.load(open(tf)); nct = t["nct"]
    for k in ("group", "group_label", "older_adults", "indication", "main_inclusion", "counts"): t.pop(k, None)
    # older adults
    mn = t["registry_ages"].get("min") or ""; m = re.match(r"(\d+) Years?", mn); mnum = int(m.group(1)) if m else 0
    why = None
    if mnum >= 65: why = "the registry's minimum age is %d" % mnum
    else:
        mt = OLD.search((t.get("title") or "") + " | " + (t.get("official_title") or ""))
        if mt: why = "its registry title says it is for %s people" % ("elderly" if "elderly" in mt.group(0).lower() else "older")
    if why:
        t["group"] = "older_adults"; t["group_label"] = "made for older adults"; t["older_adults"] = {"why": why, "min_age": mnum or None}; stats["older_adults"] += 1
    # indication + main inclusion
    reg = norm(t.get("eligibility_text"))
    o = INC_OVR.get(nct); e = (inc.get(nct) or {}).get("parsed") or {}
    if e.get("indication") or o:
        t["indication"] = {"key": (o or {}).get("indication") or e.get("indication"), "label": (o or {}).get("indication_label") or e.get("indication_label"), "source": "registry record, read by claude-sonnet-5-5 (cache/inclusion.json)" if not o else "hand (inclusion_overrides.json)"}
        stats["indication"] += 1
    mi = None
    if o and o.get("quote"):
        src = paper_text(o["pmcid"]) if o.get("pmcid") else reg
        if norm(o["quote"]) in src:
            mi = {"plain": o["plain"], "quote": o["quote"], "source": "paper" if o.get("pmcid") else "registry", "pmcid": o.get("pmcid"),
                  "source_url": "https://pmc.ncbi.nlm.nih.gov/articles/%s/" % o["pmcid"] if o.get("pmcid") else t["registry_url"],
                  "agent_url": "https://ask-the-source-papers.netlify.app/lh/%s/" % o["pmcid"] if o.get("pmcid") and paper_text(o["pmcid"]) else None,
                  "verified": True, "checks": o.get("checks") or [], "note": o.get("note")}
    elif e.get("main_inclusion_quote"):
        if norm(e["main_inclusion_quote"]) in reg:
            mi = {"plain": e.get("main_inclusion_plain"), "quote": e["main_inclusion_quote"], "source": "registry", "source_url": t["registry_url"], "verified": True}
        else: stats["main_inclusion_dropped"] += 1; print("INCLUSION QUOTE NOT FOUND", nct, e["main_inclusion_quote"][:80], file=sys.stderr)
    if mi: t["main_inclusion"] = mi; stats["main_inclusion"] += 1
    # plain overrides + window extension
    for r in t["rules"]:
        r.pop("plain", None)
        for p in PLAIN.get(nct, []):
            if r["quote"].startswith(p["quote"]) and r["field"] == p["field"]:
                r["plain"] = p["plain"]; stats["plain"] += 1; changed_plain.append((nct, t["acronym"], r["id"], r["quote"][:60], p["plain"]))
        wd = r.get("within_days")
        if wd and r.get("verified") and r["source"] in ("registry", "protocol") and not WIN.search(r["quote"]):
            src = t.get("eligibility_text") if r["source"] == "registry" else (PROT.get(nct) or {}).get("text", "")
            src = src or ""
            mq = re.search(r"\s+".join(re.escape(w) for w in r["quote"].split()), src)   # whitespace may differ (protocol PDF text)
            if mq:
                i = mq.start(); j = src.find("\n", mq.end()); j = len(src) if j < 0 else j
                if not WIN.search(src[mq.end():j]):   # PDF lines wrap: take up to the end of the sentence or bullet instead
                    k = re.search(r"[.;]\s|\n\s*[-*•\d]", src[mq.end():mq.end() + 400]); j = mq.end() + (k.start() + 1 if k else 0)
                ext = re.sub(r"\s+", " ", src[i:j]).rstrip() if r["source"] == "protocol" else src[i:j].rstrip()
                if WIN.search(ext[len(r["quote"]):]) and len(ext) <= 500:
                    r["quote_short"] = r["quote"]; r["quote"] = ext; r["quote_extended"] = True; stats["quote_extended"] += 1
    # denominators
    ab = t.get("age_baseline") or {}
    if t.get("enrollment") and ab.get("of") and t["enrollment"] != ab["of"]:
        t["counts"] = {"enrolled": {"n": t["enrollment"], "label": "people enrolled (the registry's enrollment count)"},
                       "analysed": {"n": ab["of"], "label": "people in the registry's posted baseline table, the group the age figures count"},
                       "note": "Two different counts: the age shares on this card are out of %s, not %s." % (format(ab["of"], ","), format(t["enrollment"], ","))}
        ab["of_label"] = "people in the posted baseline table"; stats["counts"] += 1
    json.dump(t, open(tf, "w"), indent=1, ensure_ascii=False)
trials = {os.path.basename(f)[:-5]: json.load(open(f)) for f in glob.glob(os.path.join(DATA, "trials/*.json"))}
drugs = json.load(open(os.path.join(DATA, "drugs.json")))
for d in drugs:
    d["indication_key"] = KEY_OF_CONDITION.get(d["condition"])
    d["trials_older"] = [n for n in d["trials"] if trials[n].get("group") == "older_adults"]
json.dump(drugs, open(os.path.join(DATA, "drugs.json"), "w"), indent=1, ensure_ascii=False)
cs = json.load(open(os.path.join(DATA, "catalog_stats.json")))
cs.update({"older_adult_trials": stats["older_adults"], "trials_with_indication": stats["indication"], "trials_with_main_inclusion": stats["main_inclusion"],
           "rules_with_plain_override": stats["plain"], "quotes_extended_to_window": stats["quote_extended"], "trials_with_two_counts": stats["counts"],
           "drugs_with_older_adult_trial": sum(1 for d in drugs if d["trials_older"])})
open(os.path.join(DATA, "catalog_stats.json"), "w").write(json.dumps(cs, indent=1) + "\n")
print(json.dumps(stats))
for c in changed_plain: print("PLAIN", *c)
