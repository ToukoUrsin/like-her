#!/usr/bin/env python3
# Assemble likeher/site/data/ from the caches: registry fields, extracted rules (quotes verified by code), the paper hop,
# age bands from the posted baseline, and the verbatim 75+/80+ result sentence where an open paper has one.
# Fail closed: a rule whose quote is not found in its source text is kept with verified:false (the engine gives U).
import json, os, re, sys, html, hashlib, unicodedata
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from prompts import SCHEMA, reg_block, paper_block, unesc
from extract import key, MODEL
OUT = os.environ.get("LIKEHER_OUT") or os.path.join(HERE, "../site/data")   # LIKEHER_OUT=/tmp/x: build elsewhere
PAPER_BASE = os.environ.get("PAPER_BASE", "https://ask-the-source-papers.netlify.app/lh/")
def J(p): return json.load(open(os.path.join(HERE, p)))
cat = J("catalog_in.json"); cache = J("cache/extract.json")
PT = J("cache/paper_text_spike.json"); PT.update(J("cache/paper_text_new.json"))
PROT = J("cache/prot_sections_spike.json")
QUAR = {(q["nct"], q["quote"]) for q in J("quarantine.json")}
PK = {k: v for k, v in J("paper_kinds.json").items() if not k.startswith("_")}
OVR = {(o["nct"], o["quote"]): o for o in J("rule_overrides.json")}
def pkind(pmc): return (PK.get(pmc) or {}).get("kind", "secondary")
KIND_RANK = {"primary": 3, "design": 2, "protocol": 2, "secondary": 1}
def plabel(kind, year):
    y = (", %s" % year) if year else ""
    return {"primary": "the trial's main results paper" + ("" if not year else " (%s)" % year),
            "design": "the trial's published design paper" + ("" if not year else " (%s)" % year),
            "protocol": "the trial's protocol (posted on ClinicalTrials.gov)",
            "secondary": "a paper from this trial's data (secondary analysis%s)" % y}.get(kind, "a paper from this trial's data (secondary analysis%s)" % y)
OPEN = re.compile(r"creativecommons\.org|\bcc[ -]?(by|0)\b|public domain", re.I)

def norm(s):
    # Typographic normalisation only (no case folding): NFKC, markdown/HTML escapes, dash and quote variants, whitespace.
    s = unicodedata.normalize("NFKC", html.unescape(unesc(s or "")))
    for a in "\u2010\u2011\u2012\u2013\u2014\u2212": s = s.replace(a, "-")
    s = s.replace("\u201c", '"').replace("\u201d", '"').replace("\u2018", "'").replace("\u2019", "'").replace("\u00ad", "")
    return re.sub(r"\s+", " ", s).strip()
def found(q, src): q = norm(q); return bool(q) and len(q) >= 3 and q in src

_paper = {}
def paper(pmc):
    if pmc in _paper: return _paper[pmc]
    f = os.path.join(HERE, "cache/papers/%s.xml" % pmc)
    x = open(f).read() if os.path.exists(f) else ""
    body = re.sub(r"<ref-list.*?</ref-list>", " ", x, flags=re.S)
    body = re.sub(r"<xref[^>]*>(.*?)</xref>", r"\1", body, flags=re.S)
    parts = [re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", m.group(2)))).strip() for m in re.finditer(r"<(p|list-item|td|title|article-title)[^>]*>(.*?)</\1>", body, flags=re.S)]
    flat = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", body)))
    m = re.search(r'<license[^>]*xlink:href="([^"]+)"', x) or re.search(r'(https?://creativecommons\.org/[^\s"<]+)', x)
    lic = m.group(1) if m else ""
    if not lic:
        lp = re.search(r"<license.*?</license>", x, re.S); lic = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", lp.group(0))).strip()[:300] if lp else ""
    tm = re.search(r"<article-title[^>]*>(.*?)</article-title>", x, re.S)
    dm = re.search(r'<article-id pub-id-type="doi">([^<]+)<', x)
    ys = [int(y) for y in re.findall(r"<pub-date[^>]*>.*?<year>(\d{4})</year>", x, re.S)]
    _paper[pmc] = {"text": norm("\n".join(parts)) + " \n " + norm(flat), "licence": lic, "open": bool(OPEN.search(lic)),
                   "title": re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", tm.group(1)))).strip() if tm else "", "doi": dm.group(1) if dm else None, "year": min(ys) if ys else None}
    return _paper[pmc]

def extracted(nct, mode, user):
    e = cache.get(key(user))
    return (e or {}).get("parsed") or {}, e

OPS = {"<", "<=", ">", ">="}
ABRIDGED = re.compile(r"other protocol|protocol[- ]defined|may apply|not intended to contain all|additional (inclusion|exclusion) criteria", re.I)
ACS_EV = {"MI", "ACS", "unstable_angina", "PCI", "CABG", "revascularization"}
def is_af(ti): ti = (ti or "").lower(); return "atrial fibrillation" in ti or bool(re.search(r"\baf\b|nvaf", ti))
def map_rule(r):
    """Baseline-extractor rule -> list of catalog rules in the site's field vocabulary."""
    d = r.get("dim"); k = "include" if r.get("kind") == "require" else "exclude"; q = r.get("quote") or ""
    op = r.get("op"); v = r.get("value")
    base = {"quote": q}
    if d == "age":
        if op in OPS and v is not None: return [dict(base, dim="age", kind=k, field="age", op=op, value=v, unit="years")]
        return []
    if d == "sex":
        if r.get("only") in ("MALE", "FEMALE"): return [dict(base, dim="other", kind="include", field="sex", op="has", value=r["only"].lower(), unit=None)]
        return []
    if d == "kidney":
        m = r.get("measure")
        if m in ("eGFR", "CrCl") and op in OPS and v is not None:
            return [dict(base, dim="kidney", kind=k, field=m.lower(), op=op, value=v, unit="mL/min/1.73m2" if m == "eGFR" else "mL/min")]
        if m == "creatinine_mg_dl" and op in OPS and v is not None: return [dict(base, dim="kidney", kind=k, field="creatinine", op=op, value=v, unit="mg/dL")]
        if m == "creatinine_umol_l" and op in OPS and v is not None:
            return [dict(base, dim="kidney", kind=k, field="creatinine", op=op, value=round(float(v) / 88.4, 2), unit="mg/dL", converted_from="%s umol/L" % v)]
        if m == "dialysis": return [dict(base, dim="kidney", kind="exclude", field="conditions", op="has", value="dialysis", unit=None)] if k == "exclude" else []
        return [dict(base, dim="kidney", kind="exclude", field="kidney_qualitative", op="has", value=r.get("severity") or "any", unit=None)]
    if d == "anticoagulant":
        s = r.get("scope")
        if s == "any_oral_anticoagulant": return [dict(base, dim="anticoagulant", kind="exclude", field="meds", op="has", value=["warfarin", "doac"], unit=None)]
        if s == "anticoagulation_for_other_indication":
            if is_af(r.get("trial_indication")): return [dict(base, dim="anticoagulant", kind="exclude", field="conditions", op="has", value="other_anticoag_indication", unit=None)]
            return [dict(base, dim="anticoagulant", kind="exclude", field="meds", op="has", value=["warfarin", "doac"], unit=None)]
        return [dict(base, dim="anticoagulant", kind="exclude", field="anticoag_qualitative", op="has", value="any", unit=None)]
    if d == "antiplatelet":
        s = r.get("scope")
        if s == "dual_antiplatelet": return [dict(base, dim="antiplatelet", kind="exclude", field="meds", op="has", value="dual_antiplatelet", unit=None)]
        if s == "p2y12_inhibitor": return [dict(base, dim="antiplatelet", kind="exclude", field="meds", op="has", value=["p2y12", "dual_antiplatelet"], unit=None)]
        if s == "any_antiplatelet": return [dict(base, dim="antiplatelet", kind="exclude", field="meds", op="has", value=["aspirin", "aspirin_high", "p2y12", "dual_antiplatelet"], unit=None)]
        if s == "aspirin_above_mg" and r.get("mg") is not None and float(r["mg"]) >= 165:
            return [dict(base, dim="antiplatelet", kind="exclude", field="meds", op="has", value="aspirin_high", unit=None)]
        return [dict(base, dim="antiplatelet", kind="exclude", field="antiplatelet_qualitative", op="has", value="any", unit=None)]
    if d == "recent_cv_event":
        ev = set(r.get("events") or []); wd = r.get("within_days"); out = []
        if ev & ACS_EV:
            out.append(dict(base, dim="other", kind="exclude", field="conditions" if (wd is not None and wd >= 365) else "event_qualitative", op="has", value="recent_acs", unit=None, within_days=wd))
        if ev & {"stroke", "TIA"}:
            out.append(dict(base, dim="other", kind="exclude", field="conditions" if (wd is not None and wd >= 30) else "event_qualitative", op="has", value="recent_stroke", unit=None, within_days=wd))
        return out
    return []

def age_baseline(s):
    bl = (s.get("resultsSection") or {}).get("baselineCharacteristicsModule") or {}
    groups = bl.get("groups") or []
    if not groups: return None
    tot = next((g["id"] for g in groups if (g.get("title") or "").strip().lower() == "total"), groups[-1]["id"])
    def cnt(denoms):
        for d in denoms or []:
            if (d.get("units") or "").lower() == "participants":
                for c in d.get("counts", []):
                    if c.get("groupId") == tot: return int(float(c["value"]))
        return None
    allN = cnt(bl.get("denoms")); mean = sd = None; bands = []
    for m in bl.get("measures") or []:
        t = (m.get("title") or "")
        if not re.match(r"\s*age\b", t, re.I): continue
        unit = (m.get("unitOfMeasure") or "").lower()
        mden = cnt(m.get("denoms")) or allN
        if m.get("paramType") == "MEAN" and mean is None:
            for c in m.get("classes", []):
                for cat_ in c.get("categories", []):
                    for x in cat_.get("measurements", []):
                        if x.get("groupId") == tot:
                            try: mean = float(x["value"]); sd = float(x["spread"]) if x.get("spread") and m.get("dispersionType") == "STANDARD_DEVIATION" else None
                            except Exception: pass
        elif m.get("paramType") in ("COUNT_OF_PARTICIPANTS", "NUMBER") and "participant" in unit:
            for c in m.get("classes", []):
                cden = cnt(c.get("denoms")) or mden
                for cat_ in c.get("categories", []):
                    lab = " ".join(x for x in [c.get("title"), cat_.get("title")] if x).strip()
                    if not re.search(r"\d", lab): continue
                    for x in cat_.get("measurements", []):
                        if x.get("groupId") == tot:
                            try: bands.append({"label": lab, "n": int(float(x["value"])), "of": cden, "measure": t})
                            except Exception: pass
    if mean is None and not bands: return None
    return {"mean": mean, "sd": sd, "bands": bands, "of": allN, "source": "ClinicalTrials.gov posted baseline characteristics (Total group)"}

agein = {}
for a in J("age_results_in.json"): agein.setdefault(a["nct"], []).append(a)
os.makedirs(os.path.join(OUT, "trials"), exist_ok=True)
stats = {"trials": 0, "rules": 0, "verified": 0, "unverified": 0, "quarantined": 0, "hops": 0, "hop_with_rules": 0, "age_results": 0, "age_bands": 0, "papers_open": set(), "papers_all": set()}
agent_papers = {}
stats.update(hop_quotes_in_agent_text=0, hop_quotes_agent_checked=0)
def strings(o):
    if isinstance(o, str): yield o
    elif isinstance(o, dict):
        for v in o.values(): yield from strings(v)
    elif isinstance(o, list):
        for v in o: yield from strings(v)
def agent_text(pmc):
    f = os.path.join(HERE, "../papers-out", pmc, "text.json")
    return " \n ".join(norm(s) for s in strings(json.load(open(f)))) if os.path.exists(f) else None
def agent(pmc): agent_papers[pmc] = True; return PAPER_BASE + pmc + "/"
for nct, acr in cat["trials"].items():
    s = json.load(open(os.path.join(HERE, "cache/ctgov/%s.json" % nct))); ps = s["protocolSection"]
    el = ps.get("eligibilityModule", {}); crit = unesc(el.get("eligibilityCriteria")); regsrc = norm(crit)
    ident = ps["identificationModule"]; st = ps.get("statusModule", {}); des = ps.get("designModule", {})
    arms = ps.get("armsInterventionsModule", {})
    comps = [a.get("label") for a in arms.get("armGroups", []) if a.get("type") in ("PLACEBO_COMPARATOR", "ACTIVE_COMPARATOR", "SHAM_COMPARATOR")]
    rules = []; dims_reg = set()
    def add(rr, source, url, verified_in, extra=None):
        o = OVR.get((nct, rr.get("quote") or ""))
        mapped = [dict(x, quote=rr["quote"], mapped_by="hand (likeher/pipeline/rule_overrides.json)") for x in o["rules"]] if o else map_rule(rr)
        for mr in mapped:
            q = mr["quote"]
            if (nct, q) in QUAR: stats["quarantined"] += 1; continue
            ok, where = verified_in(q)
            mr.update(source=where[0] if ok else source, source_url=where[1] if ok else url, verified=bool(ok))
            if extra: mr.update(extra)
            rules.append(mr)
    # registry structured ages / sex (the registry's own field values)
    for fld, op in (("minimumAge", ">="), ("maximumAge", "<=")):
        v = el.get(fld)
        if v and re.match(r"^\d+ Years?$", v):
            rules.append({"dim": "age", "kind": "include", "field": "age", "op": op, "value": int(v.split()[0]), "unit": "years", "quote": v, "source": "registry", "source_field": fld, "source_url": "https://clinicaltrials.gov/study/" + nct, "verified": True})
    if el.get("sex") in ("MALE", "FEMALE"):
        rules.append({"dim": "other", "kind": "include", "field": "sex", "op": "has", "value": el["sex"].lower(), "unit": None, "quote": el["sex"], "source": "registry", "source_field": "sex", "source_url": "https://clinicaltrials.gov/study/" + nct, "verified": True})
    reg, ereg = extracted(nct, "registry", reg_block(nct, el) + "\n\n" + SCHEMA)
    for r in reg.get("rules") or []:
        if re.search(r"(minimumAge|maximumAge|sex)=", r.get("quote") or ""): continue
        dims_reg.add(r.get("dim"))
        add(r, "registry", "https://clinicaltrials.gov/study/" + nct, lambda q: (found(q, regsrc), ("registry", "https://clinicaltrials.gov/study/" + nct)))
    age_any = bool(el.get("minimumAge") or el.get("maximumAge")) or "age" in dims_reg
    abridged = bool(ABRIDGED.search(crit)) or len(crit) < 800
    hop_needed = abridged or "kidney" not in dims_reg or "anticoagulant" not in dims_reg or not age_any
    hop = {"needed": hop_needed, "done": False, "source": None, "rules_added": 0}
    paper_field = None; epap = None; gaps = set()
    if hop_needed and nct in PT:
        p = PT[nct]; pr, epap = extracted(nct, "paper", paper_block(p) + "\n\n" + SCHEMA)
        hop["done"] = epap is not None; hop["source"] = p["source"]; hop["kind"] = "protocol" if p["kind"].startswith("protocol") else "paper"
        if epap is not None: stats["hops"] += 1
        def where(q, p=p):
            # papers about another study (paper_kinds.json) never verify a quote for this trial
            for pmc in p["pmcids"]:
                if pkind(pmc) != "other_study" and found(q, paper(pmc)["text"]): return True, ("paper", "https://pmc.ncbi.nlm.nih.gov/articles/%s/" % pmc)
            if p["kind"].startswith("protocol") and nct in PROT and found(q, norm(PROT[nct]["text"])): return True, ("protocol", p["source"])
            return False, None
        n0 = len(rules)
        for r in pr.get("rules") or []:
            add(r, "protocol" if p["kind"].startswith("protocol") else "paper", p["source"] if p["kind"].startswith("protocol") else None, where)
        hop["rules_added"] = sum(1 for r in rules if r["source"] in ("paper", "protocol"))
        # the paper card: the paper most of the verified hop quotes came from. Ties (never set/dict order, which
        # PYTHONHASHSEED reshuffles per run): more verified quotes on the dims that made the hop needed (registry text
        # lacks kidney / anticoagulant / any age limit), then the newest paper (highest PMCID number).
        ver = [r for r in rules if r["source"] == "paper" and r["verified"]]
        gaps = {d for d, miss in (("kidney", "kidney" not in dims_reg), ("anticoagulant", "anticoagulant" not in dims_reg), ("age", not age_any)) if miss}
        # The card paper is the one paper the hop goes to, so it must hold the rule the hop asks for. Rank each
        # candidate paper by how many verified hop quotes on the gap dims it contains word for word (not just the ones
        # first credited to it), then all verified hop quotes it contains, then what it is (primary > design >
        # secondary), then an open licence (it gets an agent), then the highest PMCID. Every rule found in the card paper
        # is then credited to it, so the hop asks the same paper the quote is shown from.
        cands = sorted(pm for pm in p["pmcids"] if pkind(pm) != "other_study")
        def card_rank(pm):
            tx = paper(pm)["text"]
            return (sum(r["dim"] in gaps and found(r["quote"], tx) for r in ver), sum(found(r["quote"], tx) for r in ver),
                    KIND_RANK.get(pkind(pm), 1), paper(pm)["open"], sum(r["source_url"].endswith("/%s/" % pm) for r in ver), int(pm[3:]))
        if ver:
            pmc = max(cands, key=card_rank); pp = paper(pmc); best = "https://pmc.ncbi.nlm.nih.gov/articles/%s/" % pmc
            for r in rules:
                if r["source"] == "paper" and r["verified"] and found(r["quote"], pp["text"]): r["source_url"] = best
            stats["papers_all"].add(pmc)
            k_ = pkind(pmc)
            paper_field = {"kind": k_, "label": plabel(k_, pp["year"]), "year": pp["year"], "source_type": "paper", "pmcid": pmc, "doi": pp["doi"], "title": pp["title"], "licence": pp["licence"] or None, "open_licence": pp["open"], "url": best, "agent_url": agent(pmc) if pp["open"] else None}
            if pp["open"]: stats["papers_open"].add(pmc)
        elif any(r["source"] == "protocol" and r["verified"] for r in rules):
            paper_field = {"kind": "protocol", "label": plabel("protocol", None), "year": None, "source_type": "protocol", "pmcid": None, "doi": None, "title": "Trial protocol posted on ClinicalTrials.gov (%s)" % p["source"].rsplit("/", 1)[-1], "licence": None, "open_licence": False, "url": p["source"], "agent_url": None}
    # drop a rule that repeats an earlier one (same field/op/value/kind): registry text first, then registry fields, then the hop
    rules.sort(key=lambda r: 0 if (r["source"] == "registry" and "source_field" not in r) else 1 if r["source"] == "registry" else 2)
    seen = set(); ded = []
    for r in rules:
        sig = (r["field"], r["op"], json.dumps(r["value"]), r["kind"])
        if sig in seen: continue
        seen.add(sig); ded.append(r)
    rules = ded
    if hop["done"]: hop["rules_added"] = sum(1 for r in rules if r["source"] in ("paper", "protocol"))
    for i, r in enumerate(rules): r["id"] = "%s-r%d" % (nct, i + 1)
    if hop["done"] and hop["rules_added"]: stats["hop_with_rules"] += 1
    # can the trial's paper agent site (built by build_paper_sites.sh) return each hop quote from its own text.json?
    if paper_field and paper_field.get("agent_url"):
        at = agent_text(paper_field["pmcid"])
        if at is not None:
            for r in rules:
                if r["source"] == "paper" and r["source_url"] == paper_field["url"]:
                    r["in_agent_text"] = norm(r["quote"]) in at
                    stats["hop_quotes_in_agent_text"] += r["in_agent_text"]; stats["hop_quotes_agent_checked"] += 1
    # Every paper/protocol rule names what its source is; the card names the one rule the live hop asks for
    papers = {}
    for r in rules:
        if r["source"] == "paper" and r.get("source_url"):
            pm = r["source_url"].rstrip("/").split("/")[-1]; pp = paper(pm)
            r["pmcid"] = pm; r["source_label"] = plabel(pkind(pm), pp["year"]); r["agent_url"] = agent(pm) if pp["open"] else None
            if r["agent_url"] and r.get("in_agent_text") is None:
                at = agent_text(pm)
                if at is not None: r["in_agent_text"] = norm(r["quote"]) in at
            papers.setdefault(pm, {"pmcid": pm, "doi": pp["doi"], "kind": pkind(pm), "label": r["source_label"], "year": pp["year"], "title": pp["title"], "licence": pp["licence"] or None,
                                   "open_licence": pp["open"], "url": "https://pmc.ncbi.nlm.nih.gov/articles/%s/" % pm, "agent_url": r["agent_url"]})
        elif r["source"] == "protocol": r["source_label"] = plabel("protocol", None)
    if paper_field and paper_field.get("pmcid"):
        mine = [r for r in rules if r["source"] == "paper" and r.get("pmcid") == paper_field["pmcid"] and r["verified"]]
        dim_o = {"kidney": 0, "anticoagulant": 1, "age": 2, "antiplatelet": 3}; fld_o = {"crcl": 0, "egfr": 1, "creatinine": 2}
        mine.sort(key=lambda r: (r["dim"] not in gaps, not r.get("in_agent_text", True), dim_o.get(r["dim"], 9), fld_o.get(r["field"], 5)))
        paper_field["hop_rule"] = mine[0]["id"] if mine else None
        paper_field["hop_dim"] = mine[0]["dim"] if mine else None
    age_res = None
    for a in agein.get(nct, []):
        pp = paper(a["pmcid"])
        if found(a["quote"], pp["text"]):
            age_res = {"quote": a["quote"], "pmcid": a["pmcid"], "url": "https://pmc.ncbi.nlm.nih.gov/articles/%s/" % a["pmcid"], "title": pp["title"], "licence": pp["licence"], "agent_url": agent(a["pmcid"]) if pp["open"] else None, "verified": True, "note": a.get("note"), "kind": "own_trial_data", "paper_kind": pkind(a["pmcid"]), "label": plabel(pkind(a["pmcid"]), pp["year"]), "year": pp["year"]}
            stats["age_results"] += 1
            if pp["open"]: stats["papers_open"].add(a["pmcid"])
            break
        else: print("AGE QUOTE NOT FOUND", nct, a["pmcid"], a["quote"][:60], file=sys.stderr)
    ab = age_baseline(s)
    if ab and ab["bands"]: stats["age_bands"] += 1
    model = (ereg or {}).get("model") or MODEL
    ats = [x.get("at") for x in (ereg, epap) if x]
    rec = {"nct": nct, "acronym": acr, "title": ident.get("briefTitle"), "official_title": ident.get("officialTitle"),
           "drugs": [d["drug"] for d in cat["drugs"] if nct in d["trials"]], "comparator": ", ".join(c for c in comps if c) or None,
           "condition": ", ".join(ps.get("conditionsModule", {}).get("conditions", [])), "enrollment": des.get("enrollmentInfo", {}).get("count"),
           "phase": des.get("phases"), "status": st.get("overallStatus"), "completed": (st.get("completionDateStruct") or {}).get("date"),
           "sponsor": ps.get("sponsorCollaboratorsModule", {}).get("leadSponsor", {}).get("name"),
           "registry_url": "https://clinicaltrials.gov/study/" + nct, "eligibility_text": crit,
           "registry_ages": {"min": el.get("minimumAge"), "max": el.get("maximumAge")}, "sex": el.get("sex"),
           "age_baseline": ab, "abridged": abridged, "hop": hop, "rules": rules, "paper": paper_field, "papers": sorted(papers.values(), key=lambda x: x["pmcid"] != (paper_field or {}).get("pmcid")), "age_result": age_res,
           "extracted": {"model": model, "at": max(ats) if ats else None, "patient_data_sent": 0}}
    json.dump(rec, open(os.path.join(OUT, "trials/%s.json" % nct), "w"), indent=1, ensure_ascii=False)
    stats["trials"] += 1; stats["rules"] += len(rules); stats["verified"] += sum(r["verified"] for r in rules); stats["unverified"] += sum(not r["verified"] for r in rules)
drugs = [{"drug": d["drug"], "aliases": d["aliases"], "class": d["class"], "condition": d["condition"], "trials": d["trials"]} for d in cat["drugs"]]
json.dump(drugs, open(os.path.join(OUT, "drugs.json"), "w"), indent=1, ensure_ascii=False)
json.dump(sorted(agent_papers), open(os.path.join(HERE, "cache/agent_papers.json"), "w"))
stats["hop_papers"] = len(stats.pop("papers_all")); stats.pop("papers_open"); stats["paper_agent_sites"] = len(agent_papers)
stats["drugs"] = len(drugs); stats["conditions"] = len({d["condition"] for d in drugs})
open(os.path.join(OUT, "catalog_stats.json"), "w").write(json.dumps(stats, indent=1) + "\n")
print(json.dumps(stats))
