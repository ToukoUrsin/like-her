# Cold and warm timings of the live core path, measured from fresh browsers.
# Cold = a new browser profile (empty HTTP cache, no open connections); warm = the same tab reloaded (HTTP cache and the
# visit's consent kept, so warm times run from the reload, cold times from the consent click).
# For each load: consent "visit" is clicked, then the page's own request log (window.__LH__.log) gives every
# ClinicalTrials.gov read and paper-site bridge read with its time; "all live" is consent click to the strip
# saying every trial answered live; Europe PMC is consent click to each paper's check showing (live answer,
# relay copy, or the saved check at 6 s), with how it ended.
# Run: python3 likeher/eval/page_timing.py [BASE_URL] [LOADS] [OUT_JSON]
import json, re, sys, time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://hk-cognizant-agenticweb.fly.dev/lh/"
LOADS = int(sys.argv[2]) if len(sys.argv) > 2 else 20
OUT = sys.argv[3] if len(sys.argv) > 3 else "page_timing.json"

def pct(xs, p):
    xs = sorted(x for x in xs if x is not None)
    if not xs: return None
    k = (len(xs) - 1) * p / 100; f = int(k); c = min(f + 1, len(xs) - 1)
    return round(xs[f] + (xs[c] - xs[f]) * (k - f))

def one(page, t_nav):
    # Cold: the consent card is answered ("Allow for this visit") and timing starts at the click.
    # Warm (same tab, reloaded): the visit's consent is kept, so the reads start on load and timing starts at the reload.
    t0 = t_nav; end = time.time() + 15
    while time.time() < end:
        if page.locator("button[data-consent=visit]").count() and page.locator("button[data-consent=visit]").first.is_visible():
            t0 = time.time(); page.click("button[data-consent=visit]"); break
        if page.evaluate("() => /answered live/.test(document.querySelector('#live-strip')?.textContent || '') || Object.keys(window.__LH__?.epmc || {}).length > 0"): break
        time.sleep(0.03)
    all_live = None; epmc_shown = {}; end = time.time() + 25  # Europe PMC answers later than this are counted as "waited" (the saved check is on screen from 6 s)
    while time.time() < end:
        st = page.evaluate("() => ({strip: document.querySelector('#live-strip')?.innerText || '', e: Object.fromEntries(Object.entries(window.__LH__?.epmc || {}).map(([k, v]) => [k, v.status]))})")
        m = re.search(r"(\d+) of (\d+) trials answered live", st["strip"])
        if all_live is None and m and m.group(1) == m.group(2): all_live = round((time.time() - t0) * 1000)
        for k, v in st["e"].items():
            if v != "asking" and k not in epmc_shown: epmc_shown[k] = round((time.time() - t0) * 1000)
        if all_live is not None and st["e"] and all(v not in ("asking", "waited") for v in st["e"].values()): break
        time.sleep(0.05)
    reads = page.evaluate("() => window.__LH__.trials.map(t => window.__LH_LIVE__(t.nct) || {})")
    ep = page.evaluate("() => Object.fromEntries(Object.entries(window.__LH__?.epmc || {}).map(([k, v]) => [k, {status: v.status, via: v.via, ms: v.ms, error: v.error || null}]))")
    ct = [(s.get("registry") or {}).get("ms") for s in reads if (s.get("registry") or {}).get("status") == "live"]
    paper = [p.get("ms") for s in reads for p in (s.get("papers") or []) if p.get("status") == "live"]
    reused = sum(1 for s in reads for p in (s.get("papers") or []) if p.get("reused"))
    return {"all_live_ms": all_live, "paper_bridge_reused": reused, "ctgov_ms": ct, "paper_ms": paper, "epmc_shown_ms": epmc_shown, "epmc": ep}

def summary(runs):
    f = lambda key: [x for r in runs for x in r[key]]
    shown = [x for r in runs for x in r["epmc_shown_ms"].values()]
    ends = {}
    for r in runs:
        for v in r["epmc"].values():
            k = v["status"] + ("/" + v["via"] if v["via"] else ""); ends[k] = ends.get(k, 0) + 1
    live_ms = [v["ms"] for r in runs for v in r["epmc"].values() if v["status"] in ("live", "kept")]
    return {"loads": len(runs),
            "ctgov_ms": {"n": len(f("ctgov_ms")), "p50": pct(f("ctgov_ms"), 50), "p95": pct(f("ctgov_ms"), 95)},
            "paper_site_ms": {"n": len(f("paper_ms")), "p50": pct(f("paper_ms"), 50), "p95": pct(f("paper_ms"), 95)},
            "all_trials_live_ms": {"n": len([r for r in runs if r["all_live_ms"] is not None]), "p50": pct([r["all_live_ms"] for r in runs], 50), "p95": pct([r["all_live_ms"] for r in runs], 95)},
            "epmc_visible_ms": {"n": len(shown), "p50": pct(shown, 50), "p95": pct(shown, 95), "max": max(shown) if shown else None},
            "epmc_answer_ms": {"n": len(live_ms), "p50": pct(live_ms, 50), "p95": pct(live_ms, 95)},
            "epmc_ended": ends}

cold, warm = [], []
with sync_playwright() as p:
    for i in range(LOADS):
        b = p.chromium.launch(); ctx = b.new_context(); page = ctx.new_page()
        t = time.time(); page.goto(BASE, wait_until="domcontentloaded"); cold.append(one(page, t))
        t = time.time(); page.reload(wait_until="domcontentloaded"); warm.append(one(page, t))
        b.close()
        print(i + 1, "cold", cold[-1]["all_live_ms"], "warm", warm[-1]["all_live_ms"], flush=True)
res = {"base": BASE, "measured_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "where": sys.platform,
       "cold": summary(cold), "warm": summary(warm), "runs": {"cold": cold, "warm": warm}}
json.dump(res, open(OUT, "w"), indent=1)
print(json.dumps({"cold": res["cold"], "warm": res["warm"]}, indent=1))
