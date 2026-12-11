
import json, threading, http.server, functools, statistics, time, sys
from playwright.sync_api import sync_playwright
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=".")
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8765), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
jobs = json.load(open("jobs.json")); out = []
with sync_playwright() as p:
    b = p.chromium.launch()
    for rnd in range(3):
        ctx = b.new_context(); pg = ctx.new_page(); pg.goto("http://127.0.0.1:8765/caller.html"); pg.wait_for_function("window.ready === true")
        for j in jobs:
            try: r = pg.evaluate("j => runOne(j)", j); r["round"] = rnd; r["cold"] = rnd == 0 or True; out.append(r)
            except Exception as e: out.append({**j, "round": rnd, "error": str(e)[:200]})
        ctx.close()
    b.close()
json.dump(out, open("timing.json", "w"), indent=1)
ok = [r for r in out if "error" not in r]
def pct(xs, q): xs = sorted(xs); return round(xs[min(len(xs) - 1, int(q * len(xs)))], 0)
for k in ["connect_ms", "rules_ms", "age_ms", "bridge_total_ms", "verify_ms", "total_ms"]:
    xs = [r[k] for r in ok]; print(k, "p50", pct(xs, .5), "p95", pct(xs, .95), "max", round(max(xs)))
print("calls", len(out), "errors", len(out) - len(ok), "sha_ok", sum(r["sha_ok"] for r in ok), "quotes ok", sum(r["n_ok"] for r in ok), "/", sum(r["n_items"] for r in ok))
for r in out:
    if "error" in r: print("ERR", r["pmcid"], r["nct"], r["error"])
