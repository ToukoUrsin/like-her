#!/usr/bin/env python3
"""Check every paper quote in the catalog against Europe PMC's own copy of the paper, not the PMC XML the catalog was built from.
  python3 epmc_verify.py --collect      # in this folder: write quotes.json from likeher/site/data/trials (paper rules, age results,
                                        # main inclusion requirements quoted from a paper)
  drun python3 epmc_verify.py           # fetch https://www.ebi.ac.uk/europepmc/webservices/rest/<PMCID>/fullTextXML for each paper
                                        # (5 tries with backoff; xml/ keeps what was fetched), check each quote -> europepmc_result.json
Then python3 merge_europepmc.py writes the result into the trial files.
"""
import json, re, html, unicodedata, urllib.request, time, os, sys, hashlib, datetime, glob
HERE = os.path.dirname(os.path.abspath(__file__))
if "--collect" in sys.argv:
    Q = []
    for tf in sorted(glob.glob(os.path.join(HERE, "../../site/data/trials/*.json"))):
        t = json.load(open(tf))
        for r in t["rules"]:
            if r.get("source") == "paper" and r.get("pmcid") and r.get("verified"):
                Q.append({"nct": t["nct"], "id": r["id"], "pmcid": r["pmcid"], "quote": r["quote"]})
        a = t.get("age_result")
        if a and a.get("pmcid") and a.get("quote"): Q.append({"nct": t["nct"], "id": "age_result", "pmcid": a["pmcid"], "quote": a["quote"]})
        m = t.get("main_inclusion")
        if m and m.get("source") == "paper" and m.get("pmcid") and m.get("quote"): Q.append({"nct": t["nct"], "id": "main_inclusion", "pmcid": m["pmcid"], "quote": m["quote"]})
    json.dump(Q, open(os.path.join(HERE, "quotes.json"), "w"), indent=1, ensure_ascii=False)
    print("quotes", len(Q), "papers", len({q["pmcid"] for q in Q})); sys.exit(0)
Q = json.load(open("quotes.json")); os.makedirs("xml", exist_ok=True)
INLINE = "italic|bold|sup|sub|sc|underline|xref|ext-link|uri|monospace|named-content|styled-content|inline-formula|email|abbrev"
def n(s):
    s = unicodedata.normalize("NFKC", html.unescape(s))
    for a in "\u2010\u2011\u2012\u2013\u2014\u2212": s = s.replace(a, "-")
    s = s.replace("\u201c", '"').replace("\u201d", '"').replace("\u2018", "'").replace("\u2019", "'").replace("\u00ad", "")
    return re.sub(r"\s+", " ", s).strip().lower()
def texts(x):
    x = re.sub(r"<ref-list.*?</ref-list>", " ", x, flags=re.S)
    a = re.sub(r"</?(?:" + INLINE + r")\b[^>]*>", "", x); a = re.sub(r"<[^>]+>", " ", a)
    b = re.sub(r"<[^>]+>", " ", x)
    return n(a), n(b)
res = []; meta = {}
for pm in sorted({q["pmcid"] for q in Q}):
    url = "https://www.ebi.ac.uk/europepmc/webservices/rest/%s/fullTextXML" % pm; t0 = time.time()
    raw = b""; st = None
    if os.path.exists("xml/%s.xml" % pm) and os.path.getsize("xml/%s.xml" % pm) > 1000:
        raw = open("xml/%s.xml" % pm, "rb").read(); st = "200 (fetched earlier in this check)"
    for attempt in range(5):
      if raw: break
      try:
        raw = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "likeher-check/0.1"}), timeout=60).read()
        open("xml/%s.xml" % pm, "wb").write(raw); st = 200
      except Exception as e:
        raw = b""; st = str(e); time.sleep(4 * (attempt + 1))
    meta[pm] = {"url": url, "status": st, "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest() if raw else None, "ms": int((time.time() - t0) * 1000)}
    time.sleep(0.2)
for q in Q:
    pm = q["pmcid"]; m = meta[pm]; ok = False; how = None
    if m["bytes"]:
        a, b = texts(open("xml/%s.xml" % pm, encoding="utf-8").read()); nq = n(q["quote"])
        if nq in a: ok, how = True, "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)"
        elif nq in b: ok, how = True, "found in Europe PMC fullTextXML (every tag replaced by a space, then the same normalisation)"
    res.append({**q, "europepmc_verified": ok, "how": how if ok else ("not found in Europe PMC's copy" if m["bytes"] else "Europe PMC did not return the full text: %s" % m["status"])})
json.dump({"checked_at": datetime.datetime.utcnow().isoformat(timespec="seconds") + "Z", "host": os.uname().nodename, "papers": meta, "quotes": res}, open("europepmc_result.json", "w"), indent=1, ensure_ascii=False)
print("papers", len(meta), "fetched", sum(1 for m in meta.values() if m["bytes"]), "quotes", len(res), "verified", sum(r["europepmc_verified"] for r in res))
for r in res:
    if not r["europepmc_verified"]: print("MISS", r["nct"], r["id"], r["pmcid"], r["how"], r["quote"][:90])
