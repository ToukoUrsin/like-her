# Live check of the retraction gate (site/retraction.js, live-sources.js checkRetraction) in one headless Chromium,
# against a local static server of likeher/site (or any BASE): the consent card names citeguard-desk.netlify.app and
# nothing reaches it before the choice; after "Allow for this visit" every paper DOI on the page is checked by
# CiteGuard Desk (another team's agent) through its action bridge, and the cards and request log say so. Then, in a
# fresh tab, the same checkRetraction code path for 3 catalog DOIs and the retracted control (Wakefield 1998), and the
# control's effect on binding (boundRules + evaluate).
# Run: python3 -m http.server 8765 --directory likeher/site & python3 likeher/test/citeguard_live.py http://127.0.0.1:8765/ OUT_DIR
import json, os, sys, time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765/"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp/citeguard"
os.makedirs(OUT, exist_ok=True)
DOIS = ["10.1161/JAHA.120.017155", "10.1056/NEJMoa1603827", "10.1093/eurheartj/ehu305", "10.1016/S0140-6736(97)11096-0"]
res = {"base": BASE, "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
T0 = time.time()
reqs, errors = [], []

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(); page = ctx.new_page()
    page.on("request", lambda r: reqs.append({"t": round(time.time() - T0, 2), "method": r.method, "url": r.url[:200], "post": (r.post_data or "")[:300]}))
    page.on("console", lambda m: errors.append(m.text[:300]) if m.type == "error" else None)
    page.goto(BASE, wait_until="domcontentloaded")
    page.wait_for_selector("#consent-card:not([hidden])", timeout=30000); time.sleep(3)
    res["consent_card"] = page.inner_text("#consent-card")
    page.locator("#consent-card").screenshot(path=OUT + "/consent-card.png")
    res["citeguard_before_choice"] = [r for r in reqs if "citeguard" in r["url"]]
    t0 = time.time(); page.click("#consent-card [data-consent=visit]")
    page.wait_for_function("() => (window.__LH__?.trials || []).length && window.__LH__.trials.every(t => window.__LH_LIVE__(t.nct)?.done)", timeout=90000)
    res["live_done_s"] = round(time.time() - t0, 2)
    res["drug"] = page.evaluate("() => window.__LH__.drug")
    res["retractions"] = page.evaluate("() => Object.fromEntries(window.__LH__.trials.map(t => [t.nct, Object.fromEntries(Object.entries(window.__LH_LIVE__(t.nct).retractions || {}).map(([k, c]) => [k || '(no PMCID)', {status: c.status, verdict: c.verdict || '', doi: c.doi || '', ms: c.ms, notice: c.notice || '', error: c.error || ''}]))]))")
    res["card_marks"] = page.evaluate("() => [...document.querySelectorAll('.card')].map(c => [c.id, [...c.querySelectorAll('.cg, .retracted')].map(e => e.innerText)])")
    page.evaluate("() => document.querySelectorAll('details.prov').forEach(d => d.open = true)")
    res["card_sources"] = page.evaluate("() => [...document.querySelectorAll('.card')].map(c => [c.id, (c.querySelector('.cg-line') || {}).innerText || '', (c.querySelector('details.prov summary') || {}).innerText || ''])")
    res["strip"] = page.inner_text("#live-strip")
    res["log_citeguard"] = page.evaluate("() => window.__LH__.log.filter(x => /citeguard/.test(x.url)).map(x => ({at: x.at, m: x.method, url: x.url, why: x.why || '', consent: x.consent || ''}))")
    res["network_citeguard"] = [r for r in reqs if "citeguard" in r["url"]][:20]
    try: page.locator(".card").first.screenshot(path=OUT + "/card-with-retraction-check.png")
    except Exception as e: res["shot_error"] = str(e)[:200]
    # What the chat agent gets (check_eligibility's per-trial verdicts; drug "" = the trials already on the page).
    res["chat_view"] = page.evaluate("async () => { const m = await import('./app.js'); const r = await Promise.race([m.checkEligibility({ drug: '' }), new Promise((_, no) => setTimeout(() => no(new Error('no answer in 30 s')), 30000))]); return r.trials.map(t => ({ nct: t.nct, verdict: t.verdict_on_card, deciding_rules: t.deciding_rules, retracted_papers: t.retracted_papers || [] })); }")
    print("PAGE PART DONE", flush=True)

    # A fresh tab (no cache): the same code path, called directly, for 3 catalog DOIs and the retracted control.
    ctx2 = b.new_context(); p2 = ctx2.new_page()
    p2.on("console", lambda m: errors.append("tab2: " + m.text[:300]) if m.type == "error" else None)
    p2.goto(BASE, wait_until="domcontentloaded"); p2.wait_for_selector("#consent-card:not([hidden])", timeout=30000)
    res["direct"] = p2.evaluate("""async (dois) => {
      const { Consent } = await import('./consent.js'); Consent.allow(['citeguard-desk.netlify.app'], 'live test: allowed for CiteGuard Desk only');
      const ls = await import('./live-sources.js'); const { cleanDoi } = await import('./retraction.js'); const el = await import('./eligibility.js');
      const log = []; const out = [];
      for (const d of dois) { const c = await ls.checkRetraction(cleanDoi(d), (x) => log.push(x.method + ' ' + x.url + ' · ' + x.why + ' · ' + x.ms + ' ms')); out.push({ doi: d, status: c.status, verdict: c.verdict || '', notice: c.notice || '', ms: c.ms, error: c.error || '' }); }
      const ctl = out[out.length - 1];
      const t = { nct: 'NCT00000000', rules: [{ id: 'x', dim: 'kidney', kind: 'exclude', field: 'crcl', op: '<', value: 30, unit: 'mL/min', quote: 'creatinine clearance <30 mL/min', source: 'paper', pmcid: 'PMC0000001', verified: true }] };
      const live = { papers: [], registry: null, retractions: { PMC0000001: { ...ctl, status: ctl.status, notice: ctl.notice } } };
      const bound = ls.boundRules(t, live); const ev = el.evaluate(bound, { crcl: 27 }); const evBefore = el.evaluate(t.rules, { crcl: 27 });
      return { results: out, log, control_binding: { before: evBefore.verdict, after: ev.verdict, line: ev.deciding[0]?.line || '' } };
    }""", DOIS)
    b.close()
res["console_errors"] = errors[:30]
open(OUT + "/result.json", "w").write(json.dumps(res, indent=1, ensure_ascii=False))
print(json.dumps({k: res[k] for k in ("drug", "live_done_s", "citeguard_before_choice", "retractions", "card_marks", "card_sources", "strip", "log_citeguard", "chat_view", "direct", "console_errors") if k in res}, indent=1, ensure_ascii=False))
print("CONSENT CARD:\n" + res["consent_card"])
