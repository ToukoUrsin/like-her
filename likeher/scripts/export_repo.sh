#!/bin/sh
# Builds the public Like Her repository as a clean tree with one commit (no history) from a commit of this repo.
# It contains likeher/, the agentify-paper kit (kit/ and the shared/ modules it uses), the vendored agentic-web browser runtime with its Apache 2.0
# licence (vendor/agentify-website/), the fonts the page uses (site/fonts/, SIL OFL), Like Her's nginx files (deploy/,
# Dockerfile), the MIT LICENSE and likeher/README.md as the root README. Nothing is pushed.
#   sh likeher/scripts/export_repo.sh OUT_DIR [REF]      (REF defaults to HEAD; uncommitted changes are not exported)
set -eu
[ $# -ge 1 ] || { echo "usage: sh likeher/scripts/export_repo.sh OUT_DIR [REF]" >&2; exit 2; }
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
OUT=$1
REF=${2:-HEAD}
case "$OUT" in ""|/) echo "refusing OUT_DIR '$OUT'" >&2; exit 2;; esac
rm -rf "$OUT"
mkdir -p "$OUT"
cd "$ROOT"
SHA=$(git rev-parse --short "$REF")
git archive --format=tar "$REF" likeher kit shared vendor/agentify-website site/fonts deploy/nginx.conf deploy/njs LICENSE | tar -x -C "$OUT"
cd "$OUT"
# Like Her's own server files go where the README and the code comments point (deploy/, Dockerfile at the root).
mv likeher/deploy/default.conf.template deploy/default.conf.template
mv likeher/deploy/Dockerfile Dockerfile
rmdir likeher/deploy
cp likeher/README.md README.md
find . -name __pycache__ -type d -prune -exec rm -rf {} +
find . -name '*.pyc' -delete
cat > .gitignore <<'EOF'
node_modules/
__pycache__/
likeher/site/runtime/
likeher/site/fonts/
likeher/site/epmc-saved/
likeher/pipeline/cache/ctgov/
likeher/pipeline/cache/papers/
.env
EOF
cat > .dockerignore <<'EOF'
.git
node_modules
likeher/papers-out
likeher/pipeline/cache
EOF
git init -q -b main
git add -A
GIT_AUTHOR_NAME="Touko Ursin" GIT_AUTHOR_EMAIL="125314120+ToukoUrsin@users.noreply.github.com" \
GIT_COMMITTER_NAME="Touko Ursin" GIT_COMMITTER_EMAIL="125314120+ToukoUrsin@users.noreply.github.com" \
git -c commit.gpgsign=false commit -q -m "Like Her

Was anyone like her in the trial? Each pivotal trial of a drug, checked against an older
person's details in her browser, in the trial's own words.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
echo "exported $SHA -> $OUT: $(git ls-files | wc -l) files, $(du -sh --exclude=.git . | cut -f1) (with .git $(du -sh . | cut -f1))"
