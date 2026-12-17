// Assemble the Like Her site in likeher/site/: copy the runtime, build the network (with the repo validator's --check).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SITE = path.join(ROOT, "likeher/site");
fs.rmSync(path.join(SITE, "runtime"), { recursive: true, force: true });
fs.cpSync(path.join(ROOT, "vendor/agentify-website/runtime"), path.join(SITE, "runtime"), { recursive: true });
// Like Her's one change to its copy of the runtime: Otari is not offered (the site does not use it).
{
  const ui = path.join(SITE, "runtime/ui.js"); let s = fs.readFileSync(ui, "utf8");
  for (const [a, b] of [
    ["// Changed by agentic-web. See README.md in this folder for what changed.\n", "// Changed by agentic-web. See README.md in this folder for what changed.\n// Like Her's copy: Otari is not offered (this site does not use it); OpenRouter and the other providers stay.\n"],
    ["  const canConnectOtari = OtariConnect.isAvailable();", "  const canConnectOtari = false; // Like Her: no Otari"],
    ["    if (canConnectOtari && provider.name === OtariConnect.NAME) continue;", "    if (provider.name === OtariConnect.NAME || provider.name === OtariConnect.EU_NAME) continue;"],
  ]) { if (!s.includes(a)) throw new Error("runtime patch anchor missing: " + a.slice(0, 60)); s = s.replace(a, b); }
  fs.writeFileSync(ui, s);
}
// Like Her's copy, second change: a spending limit (HTTP 429 insufficient_quota) is not retried as a rate limit and is
// named as what it is.
{
  const llm = path.join(SITE, "runtime/llm.js"); let s = fs.readFileSync(llm, "utf8");
  for (const [a, b] of [
    ["        if (resp.ok || ![429, 502, 503, 504].includes(resp.status) || attempt >= 3) break;\n",
     "        if (resp.ok || ![429, 502, 503, 504].includes(resp.status) || attempt >= 3) break;\n        // Like Her: a spending limit is not a rate limit; waiting does not help, so it is not retried.\n        if (resp.status === 429 && /insufficient_quota|spend_limit/.test(await resp.clone().text().catch(() => \"\"))) break;\n"],
    ["      if (!resp.ok && resp.status === 429) {\n        await resp.text().catch(() => \"\");\n",
     "      if (!resp.ok && resp.status === 429) {\n        const t429 = await resp.text().catch(() => \"\");\n        if (/insufficient_quota|spend_limit/.test(t429)) throw new Error(this.publisherFunded ? \"The site's free model is off for now: its spending limit is reached, so this turn was not counted. The trial cards and live checks need no model. To chat, add your own key in ⚙ AI model settings.\" : \"Your model provider says this key has no quota left (HTTP 429).\");\n"],
  ]) { if (!s.includes(a)) throw new Error("runtime patch anchor missing: " + a.slice(0, 60)); s = s.replace(a, b); }
  fs.writeFileSync(llm, s);
}
fs.rmSync(path.join(SITE, "fonts"), { recursive: true, force: true });
fs.cpSync(path.join(ROOT, "site/fonts"), path.join(SITE, "fonts"), { recursive: true });
execFileSync(process.execPath, [path.join(ROOT, "likeher/scripts/vocab.mjs")], { stdio: "inherit" });
// The trial ranking for drugs outside the catalog is the pipeline's own pure module, served to the page as is.
fs.copyFileSync(path.join(ROOT, "likeher/pipeline/trial_rank.mjs"), path.join(SITE, "trial-rank.js"));
const out = execFileSync(process.execPath, [path.join(ROOT, "vendor/agentify-website/scripts/build_network.mjs"), path.join(SITE, "like_her.hocon"), "--manifest", path.join(SITE, "agent-manifest.json"), ...process.argv.slice(2)], { encoding: "utf8" });
console.log(out);
