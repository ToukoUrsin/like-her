# 30 realistic, varied inputs through the live Like Her page in one headless browser.
# Each input: a drug as a visitor would type it (brands, typos, doses, drugs not in the catalog) and a patient
# (edge kidney values, missing fields, a man, 95 years, on DAPT, recent heart attack, dialysis...).
# Generic honesty checks on every input + expectations where the real criteria decide.
# Run: python3 likeher/test/inputs_test.py [BASE] [OUT.json]
import json, re, sys, time
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "https://hk-cognizant-agenticweb.fly.dev/lh/"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp/inputs-results.json"
HERO = {"age": 82, "sex": "female", "crcl": 27, "egfr": 34, "creatinine": 1.4, "weight": 56, "meds": ["warfarin"], "conditions": ["af"], "acs_days": "", "stroke_days": ""}
def P(**k): d = dict(HERO); d.update(k); return d
BLANK = P(age="", crcl="", egfr="", creatinine="", weight="", meds=[], conditions=[])
CASES = [
 ("Eliquis", P(), {"drug": "apixaban", "verdicts": {"ARISTOTLE": "N"}}),
 ("apixiban", P(), {"drug": "apixaban"}),
 ("Xarelto 20 mg", P(crcl=10, egfr=9), {"drug": "rivaroxaban", "verdicts": {"ROCKET AF": "E"}}),
 ("dabigatran", P(age=70, crcl=95, egfr=90, creatinine=0.7), {"drug": "dabigatran", "verdicts": {"RE-LY": "N"}}),
 ("edoxaban", P(crcl=200, egfr=150, creatinine=0.3), {"drug": "edoxaban"}),
 ("Jardiance", P(crcl=14, egfr=15, meds=[], conditions=[]), {"drug": "empagliflozin", "verdicts": {"EMPA-REG OUTCOME": "E"}}),
 ("empagliflozen", P(meds=[], conditions=[]), {"drug": "empagliflozin"}),
 ("dapagliflozin", P(sex="male", age=70, crcl=60, egfr=55, meds=[], conditions=[]), {"drug": "dapagliflozin", "he": True}),
 ("Ozempic", P(age=95, meds=[], conditions=[]), {"drug": "semaglutide"}),
 ("atorvastatin", BLANK, {"drug": "atorvastatin", "some_U": True}),
 ("Lipitor 40mg tablets", P(meds=[], conditions=[]), {"drug": "atorvastatin"}),
 ("Prolia", P(sex="male", age=80, meds=[], conditions=[]), {"drug": "denosumab", "any_E_line": "took only women", "he": True}),
 ("romosozumab", P(meds=[], conditions=[]), {"drug": "romosozumab"}),
 ("ticagrelor", P(meds=["aspirin", "p2y12", "dual_antiplatelet"], conditions=["recent_acs"], acs_days=20), {}),
 ("rivaroxaban", P(meds=["aspirin", "p2y12", "dual_antiplatelet"], conditions=["af"]), {"drug": "rivaroxaban"}),
 ("apixaban", P(conditions=["af", "recent_acs"], acs_days=10), {"drug": "apixaban"}),
 ("Leqembi", P(age=92, meds=[], conditions=[]), {"drug": "lecanemab", "verdicts": {"Clarity AD": "E"}}),
 ("donanemab", P(age=86, meds=[], conditions=[]), {"drug": "donanemab", "verdicts": {"TRAILBLAZER-ALZ 2": "E"}}),
 ("Shingrix", P(age=85, meds=[], conditions=[]), {}),
 ("Entresto", P(crcl=24, egfr=25, meds=[], conditions=[]), {"drug": "sacubitril/valsartan"}),
 ("tamsulosin", P(sex="male", age=78, meds=[], conditions=[]), {"live": True}),
 ("metformin", P(meds=[], conditions=[]), {"live": True}),
 ("mirabegron", P(meds=[], conditions=[]), {"drug": "mirabegron"}),
 ("paracetamol", P(), {"live_or_none": True}),
 ("xyzzyqq", P(), {"none": True}),
 ("warfarin", P(meds=[], conditions=["af"]), {}),
 ("apixaban", P(conditions=["af", "dialysis"], crcl=8, egfr=6), {"drug": "apixaban", "any_E": True}),
 ("semaglutide", P(crcl=5, egfr=4, creatinine=9), {"drug": "semaglutide"}),
 ("evolocumab", P(conditions=["recent_stroke"], stroke_days=12, meds=["aspirin"]), {}),
 ("Fosamax", P(meds=[], conditions=[]), {}),
]

def set_patient(pg, p):
    pg.evaluate("""(p) => { const f = document.querySelector('#her-form');
      for (const k of ['age', 'crcl', 'egfr', 'creatinine', 'weight', 'acs_days', 'stroke_days']) f.elements[k].value = p[k] ?? '';
      f.elements.sex.value = p.sex; for (const x of document.querySelectorAll('#her-form input[name=meds]')) x.checked = p.meds.includes(x.value);
      for (const x of document.querySelectorAll('#her-form input[name=conditions]')) x.checked = p.conditions.includes(x.value);
      document.querySelector('#her-form').dispatchEvent(new Event('input', {bubbles: true})); }""", p)

def settle(pg, timeout=45):
    end = time.time() + timeout; last = None
    while time.time() < end:
        st = pg.evaluate("""() => ({progress: document.querySelector('#progress').innerText, verdict: document.querySelector('#verdict')?.innerText || '',
          pending: [...document.querySelectorAll('.card')].some(c => /Reading its rules live/.test(c.innerText))})""")
        if not st["pending"] and st["progress"] and not st["progress"].endswith("…") and "Reading" not in st["progress"] and "Asking" not in st["progress"] and "Opening" not in st["progress"]:
            if last == st: return st
            last = st
        time.sleep(0.6)
    return last or st

res = []
with sync_playwright() as pw:
    b = pw.chromium.launch(); pg = b.new_page(viewport={"width": 1280, "height": 900})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE, wait_until="networkidle")
    # The consent card: allow the live reads for this visit (the click test checks that nothing leaves before this).
    pg.wait_for_selector("#consent-card [data-consent=visit]", timeout=20000); pg.click("#consent-card [data-consent=visit]"); time.sleep(5)
    for i, (drug, p, exp) in enumerate(CASES, 1):
        errs.clear(); t0 = time.time()
        set_patient(pg, p)
        pg.fill("#drug", drug); pg.click("#drug-form button[type=submit]")
        time.sleep(0.8)
        # A drug outside the list has its own card (a search by name and a model read): say yes.
        end = time.time() + 3
        while time.time() < end:
            if pg.locator("dialog.calm[open] [data-v=yes]").count(): pg.click("dialog.calm[open] [data-v=yes]"); time.sleep(0.8); break
            time.sleep(0.2)
        st = settle(pg)
        # Trials for the drug's other uses sit in a closed <details>; open it so their text is read too.
        cards = pg.evaluate("""() => { document.querySelectorAll('details#other-group').forEach(d => d.open = true);
           return [...document.querySelectorAll('.card')].map(c => ({acr: c.querySelector('.acr')?.innerText || '', v: c.dataset.v,
           text: c.innerText, group: c.closest('#cards-older') ? 'older' : c.closest('#cards-other') ? 'other' : 'main'})) }""")
        app = pg.evaluate("() => ({drug: window.__LH__.drug, sent: window.__LH__.sent, live: window.__LH__.trials.filter(t => t.live).length, read: window.__LH__.trials.filter(t => t.liveRead).length})")
        fails = []
        if errs: fails.append("page error: " + errs[0][:120])
        if app["sent"]: fails.append("patient details sent: %s" % app["sent"])
        alltext = " ".join(c["text"] for c in cards) + " " + st["progress"] + " " + st["verdict"]
        if re.search(r"\bundefined\b|\bNaN\b|\[object|\bnull\b", alltext): fails.append("broken text")
        if not cards and not exp.get("none") and not exp.get("live_or_none"): fails.append("no trials shown")
        if exp.get("none") and cards: fails.append("expected no trials")
        if exp.get("none") and not re.search(r"no finished phase 3|lists no|Neither our list nor ClinicalTrials.gov has", st["progress"]): fails.append("no clear no-trial message")
        if exp.get("drug") and (app["drug"] or "").lower() != exp["drug"].lower(): fails.append("resolved to %r" % app["drug"])
        for acr, v in (exp.get("verdicts") or {}).items():
            c = next((c for c in cards if c["acr"].split(" · ")[0].strip().upper() == acr.upper()), None)
            if not c: fails.append("no card " + acr)
            elif c["v"] != v: fails.append("%s gave %s, expected %s" % (acr, c["v"], v))
        if exp.get("any_E") and not any(c["v"] == "E" for c in cards): fails.append("expected a Kept out")
        if exp.get("some_U") and not any(c["v"] == "U" for c in cards): fails.append("expected Unclear with missing details")
        if exp.get("any_E_line") and not any(exp["any_E_line"] in c["text"] for c in cards): fails.append("missing line: " + exp["any_E_line"])
        if exp.get("he") and re.search(r"\bShe (is|takes|had|has|does)\b|\b(kept|let) his\b", alltext): fails.append("she-lines for a man")
        if exp.get("live"):
            if app["live"] == 0: fails.append("expected live lookup")
        for c in cards:
            if c["v"] == "U" and "Rules not read" not in c["text"] and not re.search(r"not given|could not|When was it|doctor can tell|not found word for word|gives no number|exact words|not a full check", c["text"]): fails.append("Unclear without a reason: " + c["acr"][:30])
        r = {"n": i, "drug_typed": drug, "patient": {k: v for k, v in p.items() if v not in ("", [])}, "resolved": app["drug"], "live_trials": app["live"], "live_read": app["read"],
             "verdict_line": st["verdict"], "progress": st["progress"], "cards": [{"trial": c["acr"].split("\n")[0], "v": c["v"], "group": c["group"], "first_line": next((l for l in c["text"].split("\n") if re.match(r"(Yes|No|Unclear|Rules not read|Reading)", l)), "")[:220]} for c in cards],
             "secs": round(time.time() - t0, 1), "ok": not fails, "fails": fails}
        res.append(r); print(i, drug, "OK" if r["ok"] else "FAIL " + "; ".join(fails), r["secs"], "s", flush=True)
    b.close()
json.dump(res, open(OUT, "w"), indent=1)
print("passed", sum(r["ok"] for r in res), "of", len(res))
