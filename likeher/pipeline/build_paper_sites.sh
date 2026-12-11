#!/bin/sh
# Build a paper agent site (kit/agentify-paper.mjs) for every CC-licensed paper the catalog uses, then run the spec's
# validator (build_network.mjs --check) on every generated network. Run from anywhere; heavy, so run it with nice:
#   cd <repo> && nice sh likeher/pipeline/build_paper_sites.sh
# Sites are rebuilt in place. A paper whose text.json is already there keeps it byte for byte (--reuse-text), so its
# pinned SHA-256 does not move; new papers are fetched from Europe PMC. Each site gets rules.json from
# likeher/pipeline/agent_rules/<PMCID>.json (written by agent_rules.py) and the deterministic reads get_eligibility_rules,
# get_age_result and list_trials (no model, callerOrigins "*"). FRESH=1 starts from an empty folder.
set -e
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
OUT=likeher/papers-out
BASE="${PAPER_BASE:-https://ask-the-source-papers.netlify.app/lh/}"
IDS=$(node -e 'const fs=require("fs");const a=JSON.parse(fs.readFileSync("likeher/pipeline/cache/agent_papers.json","utf8"));const b=fs.existsSync("likeher/papers-out")?fs.readdirSync("likeher/papers-out").filter(d=>/^PMC\d+$/.test(d)):[];console.log([...new Set([...a,...b])].sort().join(" "))')
[ "${FRESH:-0}" = 1 ] && rm -rf "$OUT"
node kit/agentify-paper.mjs $IDS --out "$OUT" --url "$BASE" --reuse-text --rules likeher/pipeline/agent_rules > likeher/pipeline/cache/kit.log 2>&1 || true
grep -E "^(ok|skip|fail)" likeher/pipeline/cache/kit.log | cut -d' ' -f1 | sort | uniq -c || true
grep -E "^(skip|fail)" likeher/pipeline/cache/kit.log || true
FAIL=0; N=0
for d in "$OUT"/PMC* "$OUT"/library "$OUT"/library3; do
  for v in "$d" "$d/v3"; do
    H=$(ls "$v"/*.hocon 2>/dev/null | head -1); [ -n "$H" ] || continue
    N=$((N+1))
    if ! node vendor/agentify-website/scripts/build_network.mjs "$H" --manifest "$v/agent-manifest.json" --runtime "$ROOT/$OUT/runtime" --check > /tmp/check.out 2>&1; then
      FAIL=$((FAIL+1)); echo "CHECK FAIL $v"; grep -v WARNING /tmp/check.out | tail -3
    fi
  done
done
echo "validator: $N networks checked, $FAIL failed" | tee likeher/pipeline/cache/validator.log
du -sh "$OUT"
