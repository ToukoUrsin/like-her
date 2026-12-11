#!/usr/bin/env python3
"""Pin every paper-sourced rule and age result to its paper agent site's own text (no model).
For each paper agent site in likeher/papers-out/<PMCID>/ that a catalog quote comes from, write
likeher/pipeline/agent_rules/<PMCID>.json (the kit copies it to the site as rules.json; the site's deterministic bridge reads
get_eligibility_rules / get_age_result / list_trials answer from it) and add to the trial files:
  rule.at / age_result.at = {part, section_index, section, start, end}: where the quote is in that site's text.json
  paper.text_sha256 / papers[].text_sha256 / age_result.text_sha256 = SHA-256 of the text.json bytes (the pin)
Offsets are UTF-16 code units (JavaScript String.prototype.slice) into the part's text:
  part "abstract": text.json .abstract; part "section": text.json .sections[section_index].sentences joined with one space;
  part "title": text.json .title.
"exact" in rules.json is that slice; it equals the catalog quote after typographic normalisation (NFKC, dash and quote
variants, whitespace), which check_quotes.py --pinned re-checks. Run after build_catalog.py (and enrich.py).
"""
import json, os, re, sys, glob, hashlib, unicodedata
HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, "../site/data"); PAPERS = os.path.join(HERE, "../papers-out")
OUTD = os.path.join(HERE, "agent_rules")
DASH = "\u2010\u2011\u2012\u2013\u2014\u2212"
def nchar(c):
    c = unicodedata.normalize("NFKC", c)
    for a in DASH: c = c.replace(a, "-")
    return c.replace("\u201c", '"').replace("\u201d", '"').replace("\u2018", "'").replace("\u2019", "'").replace("\u00ad", "")
def norm(s):
    s = "".join(nchar(c) for c in (s or ""))
    return re.sub(r"\s+", " ", s).strip()
def normmap(t):
    """normalised text + for each normalised char the index of the source char it came from"""
    out = []; idx = []; sp = False
    for i, c in enumerate(t):
        n = nchar(c)
        for ch in n:
            if ch.isspace():
                if sp or not out: continue
                out.append(" "); idx.append(i); sp = True
            else:
                out.append(ch); idx.append(i); sp = False
    return "".join(out), idx
def u16(s, i): return len(s[:i].encode("utf-16-le")) // 2
def parts(tx):
    yield ("title", None, None, tx.get("title") or "")
    yield ("abstract", None, None, tx.get("abstract") or "")
    for i, s in enumerate(tx.get("sections") or []): yield ("section", i, s.get("name"), " ".join(s.get("sentences") or []))
def locate(tx, quote):
    q = norm(quote)
    if len(q) < 3: return None
    for part, si, sname, text in parts(tx):
        n, idx = normmap(text); k = n.find(q)
        if k < 0: continue
        a = idx[k]; b = idx[k + len(q) - 1] + 1
        return {"part": part, "section_index": si, "section": sname, "start": u16(text, a), "end": u16(text, b)}, text[a:b]
    return None
def ptext(tx, at):
    if at["part"] == "title": return tx.get("title") or ""
    if at["part"] == "abstract": return tx.get("abstract") or ""
    return " ".join(tx["sections"][at["section_index"]]["sentences"])
def slice16(s, a, b): e = s.encode("utf-16-le"); return e[2 * a:2 * b].decode("utf-16-le")

RULE_KEYS = ["id", "dim", "kind", "field", "op", "value", "unit", "within_days", "converted_from", "plain", "qualifier", "allowance", "when", "europepmc"]
if __name__ == "__main__":
    os.makedirs(OUTD, exist_ok=True)
    texts = {}; files = {}; miss = []; n_rules = n_age = 0
    def site(pmc):
        if pmc not in texts:
            f = os.path.join(PAPERS, pmc, "text.json")
            if not os.path.exists(f): texts[pmc] = None
            else:
                raw = open(f, "rb").read(); texts[pmc] = (json.loads(raw), hashlib.sha256(raw).hexdigest())
        return texts[pmc]
    for tf in sorted(glob.glob(os.path.join(DATA, "trials/*.json"))):
        t = json.load(open(tf)); nct = t["nct"]; changed = False
        def entry(pmc, meta):
            tx, sha = site(pmc)
            f = files.setdefault(pmc, {"protocol": "like-her-paper-rules/v1", "paper": {"pmcid": pmc, "title": tx.get("title"), "year": tx.get("year"), "licence": tx.get("license"),
                     "kind": next((p.get("kind") for p in (t.get("papers") or []) + [t.get("paper") or {}] if p.get("pmcid") == pmc), None) or meta.get("paper_kind"), "doi": (tx.get("ids") or {}).get("doi")},
                     "text_sha256": sha, "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
                     "answered_by": "this file (rules.json), fixed at build time; no AI model is asked", "trials": {}})
            return f["trials"].setdefault(nct, {"nct": nct, "acronym": t["acronym"], "label": meta.get("label") or meta.get("source_label"), "rules": [], "age_result": None})
        for r in t["rules"]:
            r.pop("at", None)
            if r.get("source") != "paper" or not r.get("verified") or not r.get("pmcid") or not r.get("agent_url"): continue
            s = site(r["pmcid"])
            if not s: miss.append((nct, r["id"], r["pmcid"], "no site")); continue
            hit = locate(s[0], r["quote"])
            if not hit: miss.append((nct, r["id"], r["pmcid"], r["quote"][:70])); continue
            at, exact = hit; r["at"] = at; changed = True
            e = entry(r["pmcid"], r)
            e["rules"].append(dict({k: r[k] for k in RULE_KEYS if r.get(k) is not None}, quote=r["quote"], exact=exact, at=at)); n_rules += 1
        a = t.get("age_result")
        if a:
            a.pop("at", None); a.pop("text_sha256", None)
            s = site(a["pmcid"]) if a.get("agent_url") else None
            if s:
                hit = locate(s[0], a["quote"])
                if hit:
                    at, exact = hit; a["at"] = at; a["text_sha256"] = s[1]; changed = True
                    e = entry(a["pmcid"], a)
                    e["age_result"] = {"quote": a["quote"], "exact": exact, "at": at, "note": a.get("note"), "label": a.get("label"), **({"europepmc": a["europepmc"]} if a.get("europepmc") else {})}; n_age += 1
                else: miss.append((nct, "age_result", a["pmcid"], a["quote"][:70]))
        for p in [t.get("paper")] + (t.get("papers") or []):
            if p and p.get("pmcid") and p.get("agent_url") and site(p["pmcid"]): p["text_sha256"] = site(p["pmcid"])[1]; changed = True
        if changed: json.dump(t, open(tf, "w"), indent=1, ensure_ascii=False)
    # every paper agent site answers the reads; a paper that states nothing for any catalog trial answers found:false
    for d in sorted(os.listdir(PAPERS)):
        if re.match(r"^PMC\d+$", d) and d not in files and site(d):
            tx, sha = site(d)
            files[d] = {"protocol": "like-her-paper-rules/v1", "paper": {"pmcid": d, "title": tx.get("title"), "year": tx.get("year"), "licence": tx.get("license"), "kind": None, "doi": (tx.get("ids") or {}).get("doi")},
                        "text_sha256": sha, "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
                        "answered_by": "this file (rules.json), fixed at build time; no AI model is asked", "trials": {}}
    for old in glob.glob(os.path.join(OUTD, "*.json")): os.remove(old)
    for pmc, f in files.items():
        f["trials"] = sorted(f["trials"].values(), key=lambda x: x["nct"])
        tx, sha = site(pmc)
        for tr in f["trials"]:   # self-check: every slice is the exact text and normalises to the quote
            for x in tr["rules"] + ([tr["age_result"]] if tr["age_result"] else []):
                sl = slice16(ptext(tx, x["at"]), x["at"]["start"], x["at"]["end"])
                assert sl == x["exact"] and norm(sl) == norm(x["quote"]), (pmc, x["quote"])
        json.dump(f, open(os.path.join(OUTD, pmc + ".json"), "w"), indent=1, ensure_ascii=False)
    print(json.dumps({"paper_sites_with_rules": len(files), "rules_pinned": n_rules, "age_results_pinned": n_age, "not_located": len(miss)}))
    for m in miss: print("NOT LOCATED", *m)
