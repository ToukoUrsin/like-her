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
fs.rmSync(path.join(SITE, "fonts"), { recursive: true, force: true });
fs.cpSync(path.join(ROOT, "site/fonts"), path.join(SITE, "fonts"), { recursive: true });
execFileSync(process.execPath, [path.join(ROOT, "likeher/scripts/vocab.mjs")], { stdio: "inherit" });
// The trial ranking for drugs outside the catalog is the pipeline's own pure module, served to the page as is.
fs.copyFileSync(path.join(ROOT, "likeher/pipeline/trial_rank.mjs"), path.join(SITE, "trial-rank.js"));
const out = execFileSync(process.execPath, [path.join(ROOT, "vendor/agentify-website/scripts/build_network.mjs"), path.join(SITE, "like_her.hocon"), "--manifest", path.join(SITE, "agent-manifest.json"), ...process.argv.slice(2)], { encoding: "utf8" });
console.log(out);
