#!/usr/bin/env python3
# Open full text that states each trial's eligibility (the "hop"): PMC open-access papers on the trial's own data,
# found from the trial's ClinicalTrials.gov references plus a PMC search. Reuses spike results for trials already done.
# Writes cache/papers/<PMCID>.xml and cache/paper_text_new.json (same shape as the spike's paper_text.json).
import json, os, re, sys, time, html, urllib.request, urllib.parse
HERE = os.path.dirname(os.path.abspath(__file__))
UA = {"User-Agent": "likeher-catalog/0.1 (public data read)"}
NC = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/"
os.makedirs(os.path.join(HERE, "cache/papers"), exist_ok=True)
def get(url, raw=False, tries=3):
    for t in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                b = r.read(); return b.decode("utf-8", "replace") if raw else json.loads(b)
        except Exception as e:
            print("ERR", url[:120], e, file=sys.stderr); time.sleep(3 * (t + 1))
    return None
def paras(xml):
    xml = re.sub(r"<ref-list.*?</ref-list>", " ", xml, flags=re.S)
    xml = re.sub(r"<xref[^>]*>(.*?)</xref>", r"\1", xml, flags=re.S)
    out = []
    for m in re.finditer(r"<(p|list-item|td)[^>]*>(.*?)</\1>", xml, flags=re.S):
        t = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", m.group(2)))).strip()
        if t: out.append(t)
    return out
CRIT = re.compile(r"exclusion criteria|were excluded if|patients were excluded|participants were excluded|key exclusion|major exclusion|ineligib|were not eligible|reasons for exclusion|excluded from the (\w+ )?(trial|study) if|exclusion criteria included|were excluded\b|inclusion criteria|were eligible|eligible if", re.I)
ANAL = re.compile(r"excluded from (the|this|our) analys|were excluded from analys|this analysis|current analysis|we excluded|post hoc|secondary analysis", re.I)
KEY = re.compile(r"renal|kidney|eGFR|GFR|creatinine|CrCl|dialysis|anticoag|warfarin|vitamin K|VKA|antiplatelet|aspirin|clopidogrel|P2Y12|myocardial infarction|acute coronary|revascular|PCI|stent|years? of age|aged|\bage\b|bleed|liver|hepatic", re.I)
cat = json.load(open(os.path.join(HERE, "catalog_in.json")))
have = json.load(open(sys.argv[1])) if len(sys.argv) > 1 else {}
todo = [n for n in cat["trials"] if n not in have]
# CRAWL_ONLY="NCT1 NCT2": crawl just these and merge into the existing cache/paper_text_new.json (others kept as they are)
ONLY = os.environ.get("CRAWL_ONLY", "").split()
prev = {}
if ONLY:
    todo = [n for n in todo if n in ONLY]
    pf = os.path.join(HERE, "cache/paper_text_new.json")
    prev = json.load(open(pf)) if os.path.exists(pf) else {}
acrs = {n: re.split(r"[ (]", a)[0] for n, a in cat["trials"].items()}
out = {}
for nct in todo:
    acr = acrs[nct]; s = json.load(open(os.path.join(HERE, "cache/ctgov/%s.json" % nct)))
    refs = s["protocolSection"].get("referencesModule", {}).get("references", [])
    pmids = [r["pmid"] for r in refs if r.get("pmid")]
    pmc = []
    if pmids:
        q = get("https://pmc.ncbi.nlm.nih.gov/tools/idconv/api/v1/articles/?" + urllib.parse.urlencode({"ids": ",".join(pmids[:150]), "format": "json", "tool": "likeher-catalog", "email": "noreply@example.org"}))
        time.sleep(0.4)
        recs = {str(r.get("pmid")): r["pmcid"] for r in (q or {}).get("records", []) if r.get("pmcid")}
        pmc += [recs[x] for x in dict.fromkeys(str(p) for p in pmids[:150]) if x in recs]   # registry reference order, not response order
    good_acr = len(acr) >= 4 and not acr.lower().startswith(("donepezil", "memantine", "fim12"))
    term = ('(%s[all]%s) AND (design[ti] OR rationale[ti] OR baseline[ti] OR protocol[ti] OR trial[ti]) AND "open access"[filter]' % (nct, (' OR "%s"[tiab]' % acr) if good_acr else ""))
    sr = (get(NC + "esearch.fcgi?" + urllib.parse.urlencode({"db": "pmc", "term": term, "retmode": "json", "retmax": 10, "sort": "relevance"})) or {}).get("esearchresult", {})
    time.sleep(0.4)
    pmc += sorted(("PMC" + i for i in sr.get("idlist", [])), key=lambda p: int(p[3:]))   # search hits by PMCID, not relevance rank
    are = re.compile(re.escape(acr).replace("\\-", "[- ]?"), re.I) if good_acr else None
    rows = []
    for ci, p in enumerate(dict.fromkeys(pmc)):
        fn = os.path.join(HERE, "cache/papers/%s.xml" % p)
        if not os.path.exists(fn):
            xml = get(NC + "efetch.fcgi?db=pmc&id=" + p[3:], raw=True, tries=2) or ""
            time.sleep(0.4)
            if "<body" not in xml:
                x2 = get("https://www.ebi.ac.uk/europepmc/webservices/rest/%s/fullTextXML" % p, raw=True, tries=1) or ""
                if "<body" in x2: xml = x2
            open(fn, "w").write(xml)
        xml = open(fn).read()
        if "<body" not in xml: continue
        tm = re.search(r"<article-title[^>]*>(.*?)</article-title>", xml, re.S)
        title = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", tm.group(1)))) if tm else ""
        ab = re.search(r"<abstract.*?</abstract>", xml, re.S); head = title + " " + (re.sub(r"<[^>]+>", " ", ab.group(0)) if ab else "")
        if not ((are and are.search(head) and not ONLY) or nct in xml): continue   # CRAWL_ONLY (older-adult trials): the paper must name the NCT id
        for pi, t in enumerate(paras(xml)):
            if not (60 < len(t) < 4000) or not CRIT.search(t) or ANAL.search(t): continue
            others = sum(1 for o, a2 in acrs.items() if o != nct and len(a2) >= 4 and re.search(r"\b" + re.escape(a2) + r"\b", t))
            if others: continue
            sc = len(KEY.findall(t)) + (3 if re.search(r"exclusion|excluded", t, re.I) else 0)
            if sc: rows.append((-sc, ci, pi, p, t))
    rows.sort(key=lambda r: r[:3]); used = []; keep = []; tot = 0   # score desc, then candidate rank, then paragraph order
    for _, ci, pi, p, t in rows:
        if p in used or tot + len(t) > 4500: continue
        used.append(p); keep.append("[%s] %s" % (p, t)); tot += len(t)
        if len(keep) >= 3: break
    if keep:
        out[nct] = {"kind": "open-access paper(s) on the trial's own data, methods paragraphs", "source": ", ".join(sorted(used)), "text": "\n\n".join(keep), "pmcids": sorted(used)}
    print(nct, acr, "candidates", len(set(pmc)), "->", out.get(nct, {}).get("source", "NO PAPER TEXT"), flush=True)
if ONLY: prev = {k: v for k, v in prev.items() if k not in ONLY}; prev.update(out); out = prev
json.dump(out, open(os.path.join(HERE, "cache/paper_text_new.json"), "w"), indent=1, ensure_ascii=False)
