#!/usr/bin/env python3
"""Deploy likeher/papers-out as folder lh/ of the Netlify site ask-the-source-papers, keeping every other file exactly as live.
Digest deploy: list the published deploy's files (path + sha1), replace/add only lh/* from papers-out, POST the digest,
upload the files Netlify asks for. Files live under lh/ that papers-out no longer has are kept too (nothing is removed).
Token: the logged-in netlify CLI's config (never printed).   python3 likeher/pipeline/deploy_papers.py [--dry]
"""
import json, os, sys, hashlib, urllib.request, urllib.parse, time
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HERE, "../papers-out"); SITE = "ask-the-source-papers"
cfg = json.load(open(os.path.expanduser("~/.config/netlify/config.json")))
API = "https://api.netlify.com/api/v1"
def owns(tok):
    try:
        req = urllib.request.Request(API + "/sites?name=" + SITE + "&per_page=100", headers={"Authorization": "Bearer " + tok, "User-Agent": "likeher-deploy/0.1"})
        return any(s["name"] == SITE for s in json.load(urllib.request.urlopen(req, timeout=60)))
    except Exception: return False
TOKEN = next(u["auth"]["token"] for u in [cfg["users"][cfg["userId"]]] + list(cfg["users"].values()) if owns(u["auth"]["token"]))
def call(method, path, body=None, ctype="application/json"):
    data = body if isinstance(body, (bytes, type(None))) else json.dumps(body).encode()
    req = urllib.request.Request(API + path, data=data, method=method, headers={"Authorization": "Bearer " + TOKEN, "Content-Type": ctype, "User-Agent": "likeher-deploy/0.1"})
    for t in range(4):
        try:
            with urllib.request.urlopen(req, timeout=120) as r: b = r.read(); return json.loads(b) if b else None
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503) and t < 3: time.sleep(3 * (t + 1)); continue
            raise
site = next(s for s in call("GET", "/sites?name=" + SITE + "&per_page=100") if s["name"] == SITE)
live = {f["path"]: f["sha"] for f in call("GET", "/sites/%s/files" % site["id"])}   # the published deploy's files
local = {}
for root, _, names in os.walk(SRC):
    for n in names:
        p = os.path.join(root, n); rel = "/lh/" + os.path.relpath(p, SRC).replace(os.sep, "/")
        local[rel] = (hashlib.sha1(open(p, "rb").read()).hexdigest(), p)
# Netlify lists paths lower-cased (it serves them case-insensitively), so compare lower-cased paths
mine = {k.lower() for k in local}
files = {k: s for k, s in live.items() if k.lower() not in mine}
changed = [k for k, (s, _) in local.items() if live.get(k.lower()) != s]
for k, (s, _) in local.items(): files[k] = s
print("live files %d, local lh/ files %d, new or changed %d, kept untouched %d" % (len(live), len(local), len(changed), len(files) - len(local)))
if "--dry" in sys.argv: print("\n".join(sorted(changed)[:40])); sys.exit(0)
d = call("POST", "/sites/%s/deploys" % site["id"], {"files": files, "draft": False})
need = set(d.get("required") or []); by_sha = {}
for k, (s, p) in local.items(): by_sha.setdefault(s, (k, p))
up = 0
for s in need:
    k, p = by_sha[s]
    call("PUT", "/deploys/%s/files%s" % (d["id"], urllib.parse.quote(k)), open(p, "rb").read(), "application/octet-stream"); up += 1
for _ in range(60):
    st = call("GET", "/deploys/" + d["id"])
    if st["state"] in ("ready", "error"): break
    time.sleep(2)
print("deploy", d["id"], st["state"], "uploaded", up)
