#!/usr/bin/env python3
# Re-verify every quote in likeher/site/data against its source text. Exit 1 on any miss.
#   registry quotes: the trial file's eligibility_text (or, for source_field rules, the registry field value);
#                    with --live, against a fresh ClinicalTrials.gov API v2 record instead
#   paper quotes / age results: the paper agent site's own text (likeher/papers-out/<PMCID>/text.json) when built,
#                    else the cached PMC full text (pipeline/cache/papers/<PMCID>.xml)
#   protocol quotes: the protocol criteria section (pipeline/cache/prot_sections_spike.json)
# Rules stored with verified:false are not counted as misses (the engine already shows them as Unclear), but are listed.
import json, os, re, sys, glob, html, hashlib, unicodedata, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, "../site/data"); PAPERS = os.path.join(HERE, "../papers-out")
LIVE = "--live" in sys.argv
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
_t = {}
def paper_text(pmc):
    if pmc in _t: return _t[pmc]
    f = os.path.join(PAPERS, pmc, "text.json"); parts = []
    if os.path.exists(f): parts += list(strings(json.load(open(f))))
    x = os.path.join(HERE, "cache/papers/%s.xml" % pmc)
    if not os.path.exists(x):  # fresh clone: fetch the PMC full text (NCBI efetch) once
        os.makedirs(os.path.dirname(x), exist_ok=True)
        try: open(x, "wb").write(urllib.request.urlopen(urllib.request.Request("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=" + pmc[3:], headers={"User-Agent": "likeher-check/0.1"}), timeout=60).read())
        except Exception as e: print("fetch failed", pmc, e, file=sys.stderr)
    if os.path.exists(x):
        body = re.sub(r"<ref-list.*?</ref-list>", " ", open(x).read(), flags=re.S); body = re.sub(r"<xref[^>]*>(.*?)</xref>", r"\1", body, flags=re.S)
        parts += [html.unescape(re.sub(r"<[^>]+>", "", m.group(2))) for m in re.finditer(r"<(p|list-item|td|title|article-title)[^>]*>(.*?)</\1>", body, flags=re.S)]
        parts.append(html.unescape(re.sub(r"<[^>]+>", " ", body)))
    _t[pmc] = " \n ".join(norm(p) for p in parts); return _t[pmc]
PROT = json.load(open(os.path.join(HERE, "cache/prot_sections_spike.json")))
def live(nct):
    r = urllib.request.urlopen(urllib.request.Request("https://clinicaltrials.gov/api/v2/studies/%s?format=json" % nct, headers={"User-Agent": "likeher-check/0.1"}), timeout=60)
    return json.load(r)["protocolSection"]["eligibilityModule"]
miss = []; ok = 0; unver = []; nq = 0; npin = [0, 0]
for f in sorted(glob.glob(os.path.join(DATA, "trials/*.json"))):
    t = json.load(open(f)); nct = t["nct"]
    el = live(nct) if LIVE else {"eligibilityCriteria": t["eligibility_text"], "minimumAge": t["registry_ages"]["min"], "maximumAge": t["registry_ages"]["max"], "sex": t["sex"]}
    reg = norm(el.get("eligibilityCriteria"))
    for r in t["rules"]:
        if not r.get("verified"): unver.append((nct, r["id"], r["quote"])); continue
        nq += 1; q = norm(r["quote"])
        if r["source"] == "registry":
            good = (str(el.get(r["source_field"])) == r["quote"]) if r.get("source_field") else (q in reg)
        elif r["source"] == "paper":
            good = q in paper_text(r["source_url"].rstrip("/").split("/")[-1])
        elif r["source"] == "protocol":
            good = nct in PROT and q in norm(PROT[nct]["text"])
        else: good = False
        if good: ok += 1
        else: miss.append((nct, r["id"], r["source"], r["quote"]))
    mi = t.get("main_inclusion")
    if mi and mi.get("verified"):
        nq += 1
        good = norm(mi["quote"]) in (reg if mi["source"] == "registry" else paper_text(mi["pmcid"]))
        ok += good
        if not good: miss.append((nct, "main_inclusion", mi["source"], mi["quote"]))
        for c in mi.get("checks") or []:
            nq += 1; g2 = norm(c["quote"]) in norm(mi["quote"]); ok += g2
            if not g2: miss.append((nct, "main_inclusion.check", mi["source"], c["quote"]))
    # pinned: every rule / age result with "at" is checked at its offsets in the paper agent site's text.json, whose
    # SHA-256 must equal the pin stored in the trial file (what a caller of get_eligibility_rules checks)
    pins = {p["pmcid"]: p.get("text_sha256") for p in (t.get("papers") or []) + [t.get("paper") or {}] if p.get("pmcid")}
    for x, pm, pin in [(r, r.get("pmcid"), pins.get(r.get("pmcid"))) for r in t["rules"] if r.get("at")] + ([(t["age_result"], t["age_result"]["pmcid"], t["age_result"].get("text_sha256"))] if (t.get("age_result") or {}).get("at") else []):
        npin[0] += 1
        f = os.path.join(PAPERS, pm, "text.json"); raw = open(f, "rb").read() if os.path.exists(f) else b""
        tx = json.loads(raw) if raw else {}; at = x["at"]
        part = tx.get("title", "") if at["part"] == "title" else tx.get("abstract", "") if at["part"] == "abstract" else " ".join(tx["sections"][at["section_index"]]["sentences"]) if raw else ""
        sl = part.encode("utf-16-le")[2 * at["start"]:2 * at["end"]].decode("utf-16-le", "replace")
        if hashlib.sha256(raw).hexdigest() == pin and norm(sl) == norm(x["quote"]): npin[1] += 1
        else: miss.append((nct, "pinned", pm, x["quote"]))
    a = t.get("age_result")
    if a:
        nq += 1
        if norm(a["quote"]) in paper_text(a["pmcid"]): ok += 1
        else: miss.append((nct, "age_result", a["pmcid"], a["quote"]))
print("quotes checked: %d, verified: %d, missed: %d (stored unverified, shown as Unclear: %d); pinned to a paper site's text.json SHA-256 + offsets: %d/%d" % (nq, ok, len([m for m in miss if m[1] != "pinned"]), len(unver), npin[1], npin[0]))
for m in miss: print("MISS", *m)
for u in unver: print("stored-unverified", *u)
sys.exit(1 if miss else 0)
