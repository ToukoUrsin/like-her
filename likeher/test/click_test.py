# Click-test of the live Like Her page in one headless browser: hero, recorded run, catalog drugs (timed),
# live hop to a paper agent (consent card), Endpoint Primer explain_term, agent chat turn (relay route),
# questions sheet behind the confirmation card, chat with no model set up (nothing sent, nothing counted, text kept). Logs every outbound request the page makes and scans each
# URL and body for her details.  Run: python3 likeher/test/click_test.py [BASE_URL] [OUT_DIR] [steps]
import os
import json, re, sys, time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://hk-cognizant-agenticweb.fly.dev/lh/"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
SHOT_PREFIX = os.environ.get("LH_SHOT_PREFIX", "lh-")  # screenshot file names: <prefix>consent-card.png, ...
STEPS = (sys.argv[3] if len(sys.argv) > 3 else "consent,hero,live,run,speed,oocat,validate,reload,hop,primer,sheet,nokey,filter,chat,panel,phone,pronoun,freetry").split(",")
LIVE_LOADS = 3  # fresh page loads for the live core path timings
CHAT_TEXT = "My husband Pekka is 77, had a small stroke 10 days ago at Meilahti hospital and takes baby aspirin 81mg. Would the dabigatran trial have taken him?"
FILTER_CASES = [  # [message, must not leave, must leave]
    [CHAT_TEXT, ["Pekka", "Meilahti", "77", "10", "81", "aspirin", "stroke", "husband", "hospital"], ["dabigatran"]],
    ["Would rivaroxaban trials have included her?", [], ["rivaroxaban"]],
    ["takes amiodarone and had a GI bleed", ["amiodarone", "GI", "bleed"], []],
    ["My dad is 79 with an eGFR of 40, he's on clopidogrel since a stent two months ago. Check rivaroxaban for him.", ["79", "40", "eGFR", "clopidogrel", "stent", "two", "dad"], ["rivaroxaban"]],
]
SHOTS = OUT  # screenshots go next to the result file
def third_party(url):
    h = re.sub(r"^https?://([^/]+).*", r"\1", url); b = re.sub(r"^https?://([^/]+).*", r"\1", BASE)
    return url.startswith("http") and h != b
HER = {"age": 82, "crcl": 27, "egfr": 34, "creatinine": 1.4, "weight": 56}
res = {"base": BASE, "steps": {}, "console_errors": []}
reqs = []

def scan(text):
    t = text or ""
    hits = []
    for k, v in HER.items():
        lab = {"age": "age|aged|years? old|-year", "crcl": "crcl|clearance|kidney", "egfr": "egfr|gfr", "creatinine": "creatinine", "weight": "weight|kg"}[k]
        if re.search("(" + lab + ")[^0-9]{0,24}" + re.escape(str(v)) + "(?![0-9])", t, re.I): hits.append(k)
    if re.search(r'"patient"\s*:\s*\{', t): hits.append("private record")
    return hits

def on_request(r):
    body = r.post_data or ""
    reqs.append({"t": round(time.time() - T0, 2), "method": r.method, "url": r.url[:300], "type": r.resource_type, "bytes": len(body),
                 "patient_fields": scan(r.url) + scan(body), "body_head": body[:400] if r.method == "POST" else "", "body_full": body if r.method == "POST" and "chat/completions" in r.url else ""})

def wait_text(page, sel, pattern, timeout=30):
    end = time.time() + timeout
    while time.time() < end:
        try:
            t = page.locator(sel).first.inner_text(timeout=1000)
            if re.search(pattern, t): return t
        except Exception: pass
        time.sleep(0.2)
    return None

def allow_consent(page, timeout=30):
    try:
        b = page.locator(".ns-consent .ns-consent-actions button[data-d=allow]").last
        b.wait_for(timeout=timeout * 1000)
        card = page.locator(".ns-consent").last.inner_text()
        b.click(); return card
    except Exception as e:
        return "NO CONSENT CARD: " + str(e)[:200]

with sync_playwright() as p:
    br = p.chromium.launch()
    ctx = br.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    page.on("request", on_request)
    res["http_errors"] = []
    page.on("response", lambda r: r.status >= 400 and res["http_errors"].append([r.status, r.url[:200]]))
    page.on("console", lambda m: m.type == "error" and res["console_errors"].append(m.text[:300]))
    page.on("pageerror", lambda e: res["console_errors"].append("pageerror: " + str(e)[:300]))
    T0 = time.time()
    if "consent" in STEPS:
        # Spec 3.2: before the visitor chooses, the page contacts no third-party origin and shows saved copies.
        cp = ctx.new_page(); n0 = len(reqs); cp.on("request", on_request)
        cp.goto(BASE, wait_until="domcontentloaded"); cp.wait_for_selector("#consent-card:not([hidden])", timeout=20000); time.sleep(4)
        before = [r_["url"] for r_ in reqs[n0:] if third_party(r_["url"])]
        card = cp.inner_text("#consent-card"); strip_saved = cp.inner_text("#live-strip"); cards_saved = cp.eval_on_selector_all(".card", "els => els.map(e => [e.id, e.dataset.v])")
        cp.locator("#consent-card").screenshot(path=SHOTS + "/" + SHOT_PREFIX + "consent-card.png")
        cp.screenshot(path=SHOTS + "/" + SHOT_PREFIX + "consent-page.png")
        t0 = time.time(); cp.click("#consent-card [data-consent=visit]")
        cp.wait_for_function("() => /answered live/.test(document.querySelector('#live-strip')?.textContent || '')", timeout=30000); live_s = time.time() - t0
        # The strip and the cards count the same Europe PMC states: checked 6 s after the choice (when saved copies show) and at the end.
        AGREE_JS = """() => { const s = document.querySelector('#live-strip').textContent; const n = (re) => +((s.match(re) || [])[1] || 0);
            const lines = [...document.querySelectorAll('.card')].map(c => (c.querySelector('.sources .epmc-line')?.textContent || '')).filter(l => /Europe PMC/.test(l));
            const has = (re) => lines.some(l => re.test(l));
            const r = {strip: (s.match(/Europe PMC[^·]*/) || [''])[0], card_lines: lines,
                       strip_live: n(/(\\d+) checked live/), strip_saved: n(/(\\d+) shown from its copy/), strip_asking: n(/(\\d+) being asked/), strip_failed: n(/(\\d+) with no live answer/)};
            r.agree = (r.strip_asking > 0) === has(/checking \\d+ paper quote|being asked/) && (r.strip_saved > 0) === has(/re-checking live/i) && (r.strip_live > 0) === has(/checked live/) && (r.strip_failed > 0) === has(/no live answer/);
            return r; }"""
        time.sleep(max(0, 6 - (time.time() - t0))); agree_6s = cp.evaluate(AGREE_JS)
        # Europe PMC settles when nothing is still being asked or re-checked (the page gives up after 60 s).
        try: cp.wait_for_function("() => !/checking|being asked|re-checking/.test(document.querySelector('#live-strip').textContent)", timeout=75000)
        except Exception: pass
        epmc_s = time.time() - t0
        per_card = cp.evaluate("() => [...document.querySelectorAll('.card')].map(c => ({id: c.id, v: c.dataset.v, epmc_ticks: c.querySelectorAll('.ck.epmc').length, epmc_other: [...c.querySelectorAll('.epmc:not(.ck)')].map(x => x.textContent), line: (c.querySelector('.sources .epmc-line')?.textContent || '')}))")
        cp.locator("#live-strip").screenshot(path=SHOTS + "/" + SHOT_PREFIX + "live-strip.png")
        tick = cp.locator(".card .ck.epmc").first
        if tick.count(): tick.locator("xpath=ancestor::li[contains(@class,'card')]").screenshot(path=SHOTS + "/" + SHOT_PREFIX + "epmc-tick.png")
        log = cp.evaluate("() => window.__LH__.log.filter(x => /^https?:/.test(x.url) && !x.url.startsWith(location.origin)).map(x => ({m: x.method, url: x.url.slice(0, 90), consent: x.consent || ''}))")
        res["steps"]["consent"] = {"third_party_before_choice": before, "card": card, "strip_saved": strip_saved, "cards_saved": cards_saved, "live_after_allow_s": round(live_s, 2), "epmc_done_s": round(epmc_s, 2),
            "strip_live": cp.inner_text("#live-strip"), "per_card": per_card, "log_third_party": log, "log_without_consent": [x for x in log if not x["consent"]],
            "session_mode": cp.evaluate("() => sessionStorage.getItem('lh-consent')"), "strip_vs_cards_6s": agree_6s, "strip_vs_cards_end": cp.evaluate(AGREE_JS)}
        cp.close()
    page.goto(BASE, wait_until="domcontentloaded")
    page.wait_for_selector("#consent-card [data-consent=visit]", timeout=20000); page.click("#consent-card [data-consent=visit]")
    if "hero" in STEPS:
        page.wait_for_selector(".card", timeout=15000); first = time.time() - T0
        done = wait_text(page, "#progress", r"trials? for", 30); full = time.time() - T0
        res["steps"]["hero"] = {"first_card_s": round(first, 2), "full_s": round(full, 2), "progress": done,
            "verdicts": page.eval_on_selector_all(".card", "els => els.map(e => [e.id, e.dataset.v])"),
            "run_tag": page.inner_text("#run-tag"), "runs": page.eval_on_selector_all("[data-run]", "els => els.map(e => e.innerText)"),
            "counter": page.inner_text("#sent")}
    if "live" in STEPS:
        # The live core path: each hero trial's rules read live from ClinicalTrials.gov and its paper's site (bridge read).
        loads, reads = [], []
        for k in range(LIVE_LOADS):
            lp = ctx.new_page(); lp.on("request", on_request)
            t0 = time.time(); lp.goto(BASE + ("" if k == 0 else "?l=%d" % k), wait_until="domcontentloaded")
            lp.wait_for_selector("#consent-card [data-consent=once]", timeout=20000); t0 = time.time(); lp.click("#consent-card [data-consent=once]")
            lp.wait_for_function("() => /answered live/.test(document.querySelector('#live-strip')?.textContent || '')", timeout=30000)
            states = lp.evaluate("() => window.__LH__.trials.map(t => ({ nct: t.nct, name: t.acronym, v: document.querySelector('#c-' + t.nct)?.dataset.v, s: window.__LH_LIVE__(t.nct) }))")
            card = []
            for st in states:
                s = st["s"] or {}
                reg = s.get("registry") or {}
                paps = [p for p in (s.get("papers") or []) if p.get("status") != "none"]
                reads.append({"kind": "registry", "ms": reg.get("ms"), "live": reg.get("status") == "live"})
                for p_ in paps: reads.append({"kind": "paper", "host": p_.get("host"), "ms": p_.get("ms"), "live": p_.get("status") == "live", "action": p_.get("action"), "sha_ok": (p_.get("sha") or {}).get("ok"), "missing": p_.get("missing")})
                card.append({"trial": st["name"], "verdict": st["v"], "registry": [reg.get("status"), reg.get("ms")], "papers": [[p_.get("pmcid"), p_.get("status"), p_.get("ms"), p_.get("action"), (p_.get("sha") or {}).get("ok")] for p_ in paps],
                             "all_live": reg.get("status") == "live" and all(p_.get("status") == "live" for p_ in paps)})
            loads.append({"load": k, "s": round(time.time() - t0, 2), "strip": lp.inner_text("#live-strip"), "cards": card, "verdict": lp.inner_text("#verdict").split("\n")[0]})
            lp.close()
        def pct(v, q):
            v = sorted(v); return v[min(len(v) - 1, int(round(q * (len(v) - 1))))] if v else None
        ms = lambda kind: [r_["ms"] for r_ in reads if r_["kind"] == kind and r_["live"]]
        res["steps"]["live"] = {"loads": loads, "reads": len(reads), "answered_live_pct": round(100 * sum(r_["live"] for r_ in reads) / max(1, len(reads)), 1),
            "hero_cards_all_live": all(c["all_live"] for l in loads for c in l["cards"]),
            "registry_ms_p50_p95": [pct(ms("registry"), .5), pct(ms("registry"), .95)], "paper_ms_p50_p95": [pct(ms("paper"), .5), pct(ms("paper"), .95)],
            "all_ms_p50_p95": [pct(ms("registry") + ms("paper"), .5), pct(ms("registry") + ms("paper"), .95)],
            "paper_actions": sorted(set(r_.get("action") or "" for r_ in reads if r_["kind"] == "paper")), "sha_verified": sum(1 for r_ in reads if r_.get("sha_ok")),
            "model_requests_during_live": [r_["url"] for r_ in reqs if re.search(r"/llm|chat/completions|read-rules", r_["url"])]}
    if "run" in STEPS:
        out = []
        for i in range(1, 6):
            page.evaluate("() => document.querySelector('#progress').textContent = ''")
            t0 = time.time(); page.click("[data-run='%d']" % i)
            page.wait_for_function("() => !document.querySelector('#progress').textContent.startsWith('Opening') && /recorded run/.test(document.querySelector('#progress').textContent)", timeout=30000)
            out.append({"run": i, "s": round(time.time() - t0, 2), "tag": page.inner_text("#run-tag"), "progress": page.inner_text("#progress"),
                        "verdicts": page.eval_on_selector_all(".card", "els => els.map(e => [e.id, e.dataset.v])"), "label": page.locator(".card .rec").count()})
        res["steps"]["runs"] = out
        open_dialog = page.evaluate("() => document.querySelector('dialog.calm[open]')?.innerText || ''")
        if open_dialog: res["steps"]["runs_open_dialog"] = open_dialog[:400]; print("OPEN DIALOG:", open_dialog[:400], file=sys.stderr)
        page.click("[data-run='0']"); wait_text(page, "#progress", r"recorded run", 30)
    if "speed" in STEPS:
        out = []
        for d in ["apixaban", "dapagliflozin", "rosuvastatin", "denosumab", "lecanemab", "tamsulosin"]:
            page.evaluate("() => { document.querySelector('#progress').textContent = ''; document.querySelector('#cards').innerHTML = ''; }")
            page.fill("#drug", d); t0 = time.time(); page.press("#drug", "Enter")
            first = None; full = None; end = time.time() + 30
            while time.time() < end:
                if page.locator("dialog.calm[open]").count():
                    pr = "lookup card: " + page.inner_text("dialog.calm[open] h2") if page.locator("dialog.calm[open] h2").count() else "lookup card"
                    page.click("dialog.calm[open] [data-v=no]"); full = time.time() - t0; break
                n = page.locator(".card").count(); pr = page.inner_text("#progress")
                if n and first is None: first = time.time() - t0
                if re.search(r"trials? for |Found \d+ trials live|lists no|did not answer", pr): full = time.time() - t0; break
                time.sleep(0.05)
            out.append({"drug": d, "first_card_s": round(first or -1, 2), "full_s": round(full or -1, 2), "cards": page.locator(".card").count(), "progress": pr if pr.startswith("lookup card") else page.inner_text("#progress")})
        res["steps"]["speed"] = out
        page.click("[data-run='0']"); wait_text(page, "#progress", r"recorded run", 30)
    if "oocat" in STEPS:
        out = []
        for d in ["sotagliflozin", "mavacamten", "tafamidis", "asdfqwer"]:
            page.fill("#drug", d); page.press("#drug", "Enter")
            card = ""
            try: page.wait_for_selector("dialog.calm", timeout=8000); card = page.inner_text("dialog.calm")[:600]; page.click("dialog.calm [data-v=yes]")
            except Exception as e: card = "NO CARD: " + str(e)[:100]
            wait_text(page, "#progress", r"trials? for |lists no|did not answer|Neither", 120)
            o = {"drug": d, "card": card, "progress": page.inner_text("#progress"), "strip": page.inner_text("#live-strip") if page.locator("#live-strip").is_visible() else "(hidden)",
                 "cards": page.eval_on_selector_all(".card", "els => els.map(e => [e.querySelector('.acr')?.textContent, e.dataset.v, (e.querySelector('.answer')?.textContent || '').slice(0, 220)])")}
            o["not_kept_out_cards"] = [c for c in o["cards"] if c[1] == "N"]
            # One illness at a time (buttons for the others), and registry exclusion lists under 5 items flagged.
            o["illness_buttons"] = page.eval_on_selector_all("#ind-pick [data-ind]", "els => els.map(e => [e.textContent, e.getAttribute('aria-pressed')])")
            o["short_list_flags"] = page.eval_on_selector_all(".card", "els => els.map(e => [e.querySelector('.acr')?.textContent, (e.querySelector('.short-list')?.textContent || '').slice(0, 60)]).filter(x => x[1])")
            o["card_trials"] = page.eval_on_selector_all(".card", "els => els.map(e => e.querySelector('.acr')?.textContent)")
            if d == "sotagliflozin":
                page.locator(".card").first.scroll_into_view_if_needed(); page.locator(".card").first.screenshot(path=SHOTS + "/" + SHOT_PREFIX + "oocat-partial.png")
                page.screenshot(path=SHOTS + "/" + SHOT_PREFIX + "oocat-page.png", full_page=False)
            out.append(o)
        res["steps"]["oocat"] = out
        page.click("[data-run='0']"); wait_text(page, "#progress", r"recorded run", 30)
    if "validate" in STEPS:
        out = {}
        for name, val in [["age", "5"], ["crcl", "-3"], ["egfr", "500"], ["stroke_days", "-2"]]:
            if name == "stroke_days": page.check("input[value=recent_stroke]")
            page.fill("input[name=%s]" % name, val); time.sleep(0.3)
            out[name] = {"value": val, "msg": page.inner_text("#err-" + name) if page.locator("#err-" + name).count() else "", "summary": page.inner_text("#verdict")[:200]}
        page.click("[data-run='0']")
        try: page.wait_for_selector("dialog.calm", timeout=3000); page.click("dialog.calm [data-v=extra]")
        except Exception: pass
        wait_text(page, "#progress", r"recorded run", 30)
        out["after_reset_msgs"] = page.eval_on_selector_all("small.err:not([hidden])", "els => els.map(e => e.textContent)")
        res["steps"]["validate"] = out
    if "reload" in STEPS:
        page.fill("input[name=age]", "79"); time.sleep(0.3)
        page.reload(wait_until="domcontentloaded"); page.wait_for_selector(".card", timeout=20000); time.sleep(1)
        res["steps"]["reload"] = {"age_after_reload": page.input_value("input[name=age]"), "kept_note": page.inner_text("#kept-note") if page.locator("#kept-note").is_visible() else "", "run_tag": page.inner_text("#run-tag"),
                                  "consent_card_hidden": page.evaluate("() => document.querySelector('#consent-card').hidden"), "lede": page.inner_text("#lede")[:200]}
        page.click("[data-forget]"); time.sleep(0.5)
        res["steps"]["reload"]["after_clear_age"] = page.input_value("input[name=age]")
        wait_text(page, "#live-strip", r"answered live", 30)
    if "hop" in STEPS:
        # No key: the page offers the free try first (one live paper check), then the consent card names the paper agent.
        out = {}
        for nct in ["NCT00781391", "NCT00412984"]:
            if not page.locator("#c-%s [data-live-paper]" % nct).count(): out[nct] = {"button": False}; continue
            before = page.eval_on_selector("#c-" + nct, "e => e.dataset.v")
            t0 = time.time(); page.click("#c-%s [data-live-paper]" % nct)
            choice = ""
            try:
                page.wait_for_selector("dialog.calm", timeout=4000); choice = page.inner_text("dialog.calm")[:300]
                page.click("dialog.calm button[data-v=yes]")
            except Exception: pass
            card = allow_consent(page, 40)
            during = []
            end = time.time() + 150; st = None
            while time.time() < end:
                during.append(page.eval_on_selector("#c-" + nct, "e => e.dataset.v"))
                t = page.inner_text("#c-%s .hop" % nct) if page.locator("#c-%s .hop" % nct).count() else ""
                if re.search(r"live, in|did not|nothing changes|free try", t): st = t; break
                time.sleep(0.3)
            out[nct] = {"model_choice": choice, "consent_card": card, "hop_line": st, "s": round(time.time() - t0, 2), "verdict_before": before, "verdicts_during": sorted(set(during)),
                        "papersLive": page.evaluate("n => window.__LH__.papersLive[n] || null", nct)}
        res["steps"]["hop"] = out
    if "primer" in STEPS:
        page.keyboard.press("Escape")
        b = page.locator("[data-term]").first
        if b.count():
            t0 = time.time(); b.click(); cards = []
            for _ in range(2):
                try: page.wait_for_selector("dialog.calm", timeout=15000); cards.append(page.inner_text("dialog.calm")[:600]); page.click("dialog.calm [data-v=yes]"); time.sleep(0.5)
                except Exception as e: cards.append("NO CARD: " + str(e)[:100])
            card = cards
            try: page.wait_for_function("() => document.querySelector('#term-dlg').open && !/Looking/.test(document.querySelector('#term-h').textContent)", timeout=60000)
            except Exception as e: res["steps"]["primer_debug"] = {"err": str(e)[:200], "status": page.inner_text("#agent-status"), "msgs": page.eval_on_selector_all(".ns-msg", "els => els.map(e => e.innerText.slice(0, 300))")[-5:], "dlg": page.evaluate("() => document.querySelector('#term-dlg').open"), "h": page.inner_text("#term-h")}
            res["steps"]["primer"] = {"consent_card": card, "s": round(time.time() - t0, 2), "title": page.inner_text("#term-h"), "body": page.inner_text("#term-body")[:1500],
                                      "raw": page.evaluate("() => window.__LH__.lastTerm || null")}
            page.keyboard.press("Escape")
        else: res["steps"]["primer"] = {"error": "no term badge on page"}
    if "sheet" in STEPS:
        # Drawing the sheet sends nothing: no confirmation. Emailing it (her details leave the page) asks on a calm card.
        page.click("#make-sheet")
        page.wait_for_selector("#sheet:not([hidden])", timeout=10000)
        dlg_on_make = page.locator("dialog[open]").count()
        page.click("[data-email]")
        email_card = ""
        try:
            page.wait_for_selector("dialog.calm", timeout=5000); email_card = page.inner_text("dialog.calm")[:500]
            page.click("dialog.calm button[data-v=no]")
        except Exception as e: email_card = "NO CARD: " + str(e)[:100]
        res["steps"]["sheet"] = {"dialogs_when_made": dlg_on_make, "email_card": email_card, "email_card_has_json": bool(re.search(r"[{}\[\]]", email_card)), "sheet_head": page.inner_text("#sheet")[:900]}
        page.click("[data-close-sheet]")
    if "nokey" in STEPS:
        # A fresh visitor with no key who has not turned on the free try: Send shows how to send, sends nothing,
        # counts nothing and keeps the text in the box.
        ctx2 = br.new_context(viewport={"width": 1366, "height": 900}); p2 = ctx2.new_page()
        n0 = len(reqs); p2.on("request", on_request)
        p2.goto(BASE, wait_until="domcontentloaded"); p2.click("[data-open-agent]"); p2.wait_for_selector("#ns-input", timeout=30000)
        wait_text(p2, "#agent-status", r"key|try", 30)
        p2.fill("#ns-input", CHAT_TEXT); p2.press("#ns-input", "Enter")
        card = ""
        try: p2.wait_for_selector("dialog.calm", timeout=10000); card = p2.inner_text("dialog.calm"); p2.click("dialog.calm [data-v=no]")
        except Exception as e: card = "NO CARD: " + str(e)[:200]
        time.sleep(2)
        res["steps"]["nokey"] = {"card": card, "text_kept": p2.input_value("#ns-input") == CHAT_TEXT, "chat_messages_counter": p2.inner_text("#chat-n"),
                                 "removed_shown": not p2.evaluate("() => document.querySelector('#redacted').hidden"),
                                 "model_posts": [r_["url"] for r_ in reqs[n0:] if r_["method"] == "POST" and re.search(r"/chat/completions|/llm", r_["url"])]}
        ctx2.close()
    if "filter" in STEPS:
        out = []
        for msg, bad, good in FILTER_CASES:
            r_ = page.evaluate("m => window.__LH_FILTER__(m)", msg); txt = r_["text"]
            leaked = [w for w in bad if re.search(r"(?<![A-Za-z0-9])" + re.escape(w) + r"(?![A-Za-z0-9])", txt, re.I)]
            lost = [w for w in good if not re.search(r"(?<![A-Za-z0-9])" + re.escape(w) + r"(?![A-Za-z0-9])", txt, re.I)]
            out.append({"in": msg, "out": txt, "leaked": leaked, "lost": lost, "ok": not leaked and not lost})
        res["steps"]["filter"] = {"cases": out, "pass": sum(1 for o in out if o["ok"]), "of": len(out)}
    if "chat" in STEPS:
        if not page.evaluate("() => document.body.classList.contains('agent-open')"): page.click("[data-open-agent]")
        page.wait_for_selector("#ns-input", timeout=30000)
        wait_text(page, "#agent-status", r"Ready|key|try", 30)
        res["steps"]["chat_before"] = {"status": page.inner_text("#agent-status"), "keys_box": page.inner_text("#agent-keys") if page.locator("#agent-keys").is_visible() else ""}
        if page.locator("#agent [data-free-try]").is_visible(): page.click("#agent [data-free-try]"); time.sleep(1)
        t0 = time.time()
        page.fill("#ns-input", CHAT_TEXT)
        page.press("#ns-input", "Enter")
        # Nothing leaves before the send card: it shows the exact text, and only "Yes, go ahead" sends it.
        page.wait_for_selector("dialog.calm", timeout=10000)
        send_card = page.inner_text("dialog.calm")
        chips = page.eval_on_selector_all("dialog.calm [data-chip]", "els => els.map(e => e.getAttribute('data-chip'))")
        chip_tap = {}
        if "aspirin" in chips:  # tapping a chip puts the word back into the exact text; tapping again removes it
            page.click("dialog.calm [data-chip=aspirin]"); chip_tap["on"] = "aspirin" in page.inner_text("dialog.calm").split("Removed")[0].lower() or bool(re.search(r"aspirin", page.inner_text("dialog.calm"), re.I))
            page.click("dialog.calm [data-chip=aspirin]"); chip_tap["off_pressed"] = page.get_attribute("dialog.calm [data-chip=aspirin]", "aria-pressed")
        posts_before_send = sum(1 for r in reqs if r["method"] == "POST" and re.search(r"/chat/completions|/llm", r["url"]))
        page.screenshot(path=SHOTS + "/" + SHOT_PREFIX + "chat-send-card.png")
        page.locator("dialog.calm").screenshot(path=SHOTS + "/" + SHOT_PREFIX + "chat-send-card-only.png")
        page.click("dialog.calm [data-v=yes]")
        cards = []
        end = time.time() + 120
        while time.time() < end:
            if page.locator(".ns-consent .ns-consent-actions button[data-d=allow]").count(): cards.append(allow_consent(page, 5))
            # Questions asked in the chat panel (live check of a catalog drug, model choice): answer the first button.
            ask = page.locator("#agent .lh-ask:not([data-done]) button[data-ask=visit]:not([disabled])")
            if ask.count(): cards.append("chat-ask: " + ask.first.locator("xpath=ancestor::div[contains(@class,'lh-ask')]").inner_text()[:200]); ask.first.click()
            bots = page.eval_on_selector_all(".ns-msg.bot", "els => els.map(e => e.innerText)")
            if bots and not page.locator(".ns-inputbar[data-turn-active=true]").count() and time.time() - t0 > 5: break
            time.sleep(0.5)
        res["steps"]["chat"] = {"s": round(time.time() - t0, 2), "consents": cards, "messages": page.eval_on_selector_all(".ns-msg", "els => els.map(e => e.className + ': ' + e.innerText.slice(0, 400))")[-8:],
                                "cards": page.eval_on_selector_all(".card", "els => els.map(e => [e.id, e.dataset.v])"), "progress": page.inner_text("#progress"), "status_after": page.inner_text("#agent-status"), "redacted": page.inner_text("#redacted"),
                                "send_card": send_card, "send_chips": chips, "chip_tap": chip_tap, "model_posts_before_send": posts_before_send, "chat_messages_counter": page.inner_text("#chat-n"), "panel_counter": page.inner_text("#sent"),
                                "verdicts_held": page.eval_on_selector_all(".card", "els => els.filter(e => e.dataset.v === 'H').length"), "hero_verdict": page.inner_text("#verdict"),
                                "asked_drug_on_page": page.evaluate("() => window.__LH__.drug"), "run_tag_after": page.inner_text("#run-tag"),
                                "turn_timing": page.evaluate("() => window.__LH__.turns || null")}
        replies = page.eval_on_selector_all("#agent .ns-msg.bot:not(.ns-turn-status):not(.lh-ask):not(.lh-note)", "els => els.map(e => e.innerText.trim())")[1:]
        res["steps"]["chat"]["replies"] = replies
        res["steps"]["chat"]["duplicate_replies"] = sum(1 for i in range(1, len(replies)) if replies[i] and replies[i] == replies[i - 1])
        page.set_viewport_size({"width": 1366, "height": 768}); page.screenshot(path=SHOTS + "/" + SHOT_PREFIX + "panel-1366.png")
        # Held verdicts end with the visitor's own choice of a recorded run (and say His details for a man).
        held_text = page.inner_text("#cards")[:600]
        page.click("[data-run='0']")
        try: page.wait_for_selector("dialog.calm", timeout=3000); page.click("dialog.calm [data-v=extra]")
        except Exception: pass
        wait_text(page, "#progress", r"recorded run", 30)
        res["steps"]["chat"]["held_text"] = held_text
        res["steps"]["chat"]["held_after_run"] = page.eval_on_selector_all(".card", "els => els.filter(e => e.dataset.v === 'H').length")
    if "freetry" in STEPS:
        # Three fresh browser profiles: the free try starts at 3 chat turns, stays at 3 while the send card is open, drops to 2
        # only once the message is sent (one message = one turn), and the tab's counters survive a reload.
        runs = []
        for i in range(3):
            fc = br.new_context(viewport={"width": 1366, "height": 900}); fp = fc.new_page(); fp.on("request", on_request)
            fp.goto(BASE, wait_until="domcontentloaded"); fp.wait_for_selector("#consent-card [data-consent=visit]", timeout=20000)
            fp.click("#consent-card [data-consent=visit]"); time.sleep(2)
            fp.click("[data-open-agent]"); fp.wait_for_selector("#ns-input", timeout=30000); time.sleep(1)
            o = {"status_fresh": fp.inner_text("#agent-status"), "chat_n_fresh": fp.inner_text("#chat-n")}
            fp.fill("#ns-input", "Check apixaban for her."); fp.press("#ns-input", "Enter"); ts = time.time()
            o["status_cards"] = []
            first = None; end = time.time() + 120
            while time.time() < end:
                if fp.locator("dialog.calm[open]").count():
                    o["status_cards"].append(fp.inner_text("#agent-status")); fp.click("dialog.calm[open] [data-v=yes]"); continue
                ask = fp.locator("#agent .lh-ask:not([data-done]) button.primary:not([disabled])")
                if ask.count(): ask.first.click(); continue
                if first is None and fp.locator("#agent .lh-stream").count() and fp.inner_text("#agent .lh-stream").strip(): first = round(time.time() - ts, 2)
                if not fp.locator(".ns-inputbar[data-turn-active=true]").count() and time.time() - ts > 3 and fp.locator("#agent .ns-msg.bot.ns-rich, #agent .ns-msg.bot:not(.ns-turn-status):not(.lh-ask):not(.lh-stream)").count() > 1: break
                time.sleep(0.2)
            o["seconds_send_to_answer"] = round(time.time() - ts, 2); o["seconds_to_first_streamed_text"] = first
            o["turn"] = fp.evaluate("() => (window.__LH__.turns || []).slice(-1)[0] || null")
            o["replies"] = fp.eval_on_selector_all("#agent .ns-msg.bot:not(.ns-turn-status):not(.lh-ask):not(.lh-note)", "els => els.map(e => e.innerText.trim())")[1:]
            o["duplicate_replies"] = sum(1 for k in range(1, len(o["replies"])) if o["replies"][k] and o["replies"][k] == o["replies"][k - 1])
            o["reply_names_verdicts"] = bool(o["replies"]) and bool(re.search(r"kept (her|him|someone)? ?out|not kept out|unclear|let (her|him) in", o["replies"][-1], re.I))
            o["reply_says_cannot_see"] = bool(o["replies"]) and bool(re.search(r"without seeing|can't (tell|see)|cannot (tell|see)", o["replies"][-1], re.I))
            o["status_after"] = fp.inner_text("#agent-status"); o["stored"] = fp.evaluate("() => localStorage.getItem('lh-free-try')"); o["chat_n_after"] = fp.inner_text("#chat-n")
            o["log_n"] = fp.evaluate("() => window.__LH__.log.length")
            fp.reload(wait_until="domcontentloaded"); time.sleep(4)
            o["chat_n_after_reload"] = fp.inner_text("#chat-n"); o["log_n_after_reload"] = fp.evaluate("() => window.__LH__.log.length")
            o["since"] = fp.inner_text("[data-since]") if fp.locator("[data-since]").count() else ""
            if i == 0:
                fp.click("[data-open-agent]"); time.sleep(1); o["status_reload"] = fp.inner_text("#agent-status")
            o["ok"] = bool(re.search(r"3 chat turns left", o["status_fresh"])) and all(re.search(r"3 chat turns left", s) for s in o["status_cards"]) and bool(re.search(r"2 chat turns left", o["status_after"])) and o["chat_n_after"] == "1" and o["chat_n_after_reload"] == "1"
            if i == 0: fp.screenshot(path=SHOTS + "/" + SHOT_PREFIX + "chat-turn.png")
            runs.append(o); fc.close()
        res["steps"]["freetry"] = runs
    if "phone" in STEPS:
        pc_ = br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True); pp = pc_.new_page()
        pp.goto(BASE, wait_until="domcontentloaded"); time.sleep(5)
        pp.evaluate("() => document.querySelector('#her-form')?.scrollIntoView({block: 'start'})"); time.sleep(0.5)
        j = pp.evaluate("() => { const j = document.querySelector('#jump'), f = document.querySelector('#her-form'); return {shown: !!j && !j.hidden, text: j ? j.innerText : '', above_form: !!(j && f && j.getBoundingClientRect().bottom <= f.getBoundingClientRect().top + 1)}; }")
        pp.evaluate("() => { const j = document.querySelector('#jump'); if (j) window.scrollTo(0, j.getBoundingClientRect().top + window.scrollY - 120); }"); time.sleep(0.3)
        pp.screenshot(path=SHOTS + "/" + SHOT_PREFIX + "phone-390.png")
        # No sideways scrolling at 390 px; on each card the verdict comes before the sources box.
        j["layout"] = pp.evaluate("() => ({scroll_width: document.documentElement.scrollWidth, client_width: document.documentElement.clientWidth, page_height: document.documentElement.scrollHeight, cards: [...document.querySelectorAll('.card')].map(c => { const a = c.querySelector('.answer'), s = c.querySelector('details.prov'); return {id: c.id, verdict_first: !!a && (!s || !!(a.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING)), sources_closed: !s || !s.open, height: Math.round(c.getBoundingClientRect().height)}; })})")
        c0 = pp.locator(".card").first
        if c0.count(): c0.scroll_into_view_if_needed(); c0.screenshot(path=SHOTS + "/" + SHOT_PREFIX + "phone-390-card.png")
        res["steps"]["phone"] = j; pc_.close()
    if "pronoun" in STEPS:
        # Sex = Man: no sentence that names both words is rewritten into nonsense ("him or him"), and the panel says His details.
        page.select_option("select[name=sex]", "male") if page.locator("select[name=sex]").count() else page.check("input[name=sex][value=male]")
        time.sleep(0.6); txt = page.evaluate("() => document.body.innerText")
        bad = sorted(set(m.group(0) for m in re.finditer(r"\b(him or him|he or he|his or his|he/he|him/him|his/his|she or she|her or her)\b", txt, re.I)))
        res["steps"]["pronoun"] = {"bad": bad, "panel_note": page.inner_text(".panel-note")[:400], "panel_head": page.inner_text("#her-h")}
        page.select_option("select[name=sex]", "female") if page.locator("select[name=sex]").count() else page.check("input[name=sex][value=female]")
    if "panel" in STEPS:
        # 1366x900: every input in the details panel can be scrolled into view and is not covered by anything.
        page.set_viewport_size({"width": 1366, "height": 900}); page.evaluate("() => document.querySelector('#her-form')?.scrollIntoView({block: 'start'})"); time.sleep(0.5)
        res["steps"]["panel"] = page.evaluate("""() => { const p = document.querySelector('.panel'); const out = []; for (const i of p.querySelectorAll('input[type=number], input[type=text], select')) { if (!i.offsetParent || i.closest('details:not([open])')) continue; i.scrollIntoView({block: 'nearest'}); const b = i.getBoundingClientRect(); const t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); out.push({name: i.name, covered: !(t === i || i.contains(t))}); } return out; }""")
        page.evaluate("() => document.querySelector('[name=egfr]')?.scrollIntoView({block: 'nearest'})"); time.sleep(0.3)
        page.screenshot(path=SHOTS + "/" + SHOT_PREFIX + "panel-1366x900.png")
    res["page_counter"] = page.inner_text("#sent")
    res["page_log"] = page.evaluate("() => ({sent: window.__LH__.sent, n: window.__LH__.log.length, model: window.__LH__.log.filter(x => x.toModel)})")
    br.close()

res["requests"] = len(reqs)
res["requests_with_patient_fields"] = [r for r in reqs if r["patient_fields"]]
# What the visitor typed into the chat must not reach a model: no 79, 40, eGFR, clopidogrel, stent or "months ago" in any model request's user messages.
leak = []
for r in reqs:
    if r["method"] == "POST" and re.search(r"/chat/completions|/llm", r["url"]):
        try: msgs = json.loads(r.get("body_full") or "{}").get("messages", [])
        except Exception: msgs = []
        for m in msgs:
            if m.get("role") == "user" and re.search(r"\bPekka\b|Meilahti|\b77\b|\b10\b|\b81|aspirin|stroke|husband|hospital", str(m.get("content")), re.I): leak.append({"url": r["url"], "content": str(m.get("content"))[:200]})
res["chat_text_leaks"] = leak
res["model_posts"] = sum(1 for r in reqs if r["method"] == "POST" and re.search(r"/chat/completions", r["url"]))
res["hosts"] = sorted(set(re.sub(r"^https?://([^/]+).*", r"\1", r["url"]) for r in reqs))
json.dump({"summary": res, "requests": reqs}, open(OUT + "/lh-click-test.json", "w"), indent=1)
print(json.dumps(res, indent=1)[:12000])
