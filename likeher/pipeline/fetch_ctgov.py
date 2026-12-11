#!/usr/bin/env python3
# Fetch each catalog trial's full ClinicalTrials.gov API v2 record (protocol + results) into cache/ctgov/.
import json, os, sys, time, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__))
UA = {"User-Agent": "likeher-catalog/0.1 (public data read)"}
os.makedirs(os.path.join(HERE, "cache/ctgov"), exist_ok=True)
ids = list(json.load(open(os.path.join(HERE, "catalog_in.json")))["trials"])
for n in ids:
    f = os.path.join(HERE, "cache/ctgov/%s.json" % n)
    if os.path.exists(f) and "--force" not in sys.argv: continue
    for t in range(3):
        try:
            r = urllib.request.urlopen(urllib.request.Request("https://clinicaltrials.gov/api/v2/studies/%s?format=json" % n, headers=UA), timeout=60).read()
            json.loads(r); open(f, "wb").write(r); break
        except Exception as e:
            print("ERR", n, e, file=sys.stderr); time.sleep(3 * (t + 1))
    time.sleep(0.3)
for n in ids:
    f = os.path.join(HERE, "cache/ctgov/%s.json" % n)
    if not os.path.exists(f): print(n, "MISSING"); continue
    s = json.load(open(f)); ps = s["protocolSection"]
    print(n, ps["identificationModule"].get("acronym"), "|", ps["statusModule"].get("overallStatus"), ps.get("designModule", {}).get("phases"), "results" if s.get("hasResults") else "NO-RESULTS", "|", ps["identificationModule"].get("briefTitle", "")[:70])
