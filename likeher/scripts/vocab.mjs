// The chat filter's public vocabulary (likeher/site/vocab.json): every trial name in the catalog, plus statistics terms.
// Drug names and generic names come from data/drugs.json on the page itself. Run by build.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../site");
const dir = path.join(SITE, "data/trials");
const trials = new Set();
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json"))) {
  const t = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  if (t.acronym && t.acronym.length >= 2 && t.acronym.length <= 40) trials.add(t.acronym);
}
const out = { note: "Words that may leave the page in a chat message (chat-filter.js). Trial names from data/trials; drug names come from data/drugs.json.", trials: [...trials].sort(), terms: [] };
fs.writeFileSync(path.join(SITE, "vocab.json"), JSON.stringify(out, null, 1) + "\n");
console.log("vocab.json: " + out.trials.length + " trial names");
