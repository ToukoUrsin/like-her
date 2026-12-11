// The kit's JATS reader (shared/jats.js) only finds a body written exactly "<body>". Many publishers write
// "<body id=...>", and then a paper agent's text.json holds the abstract only (ARISTOTLE's PMC7726979 lost the methods
// paragraph with its exclusion rules). shared/ also builds the submitted site, which must stay byte-identical, so this
// fixes the Like Her paper agents after the kit: re-read the same cached PMC XML with the body tag normalised, rewrite
// text.json when that gives more text, and update the sha256 in index.json.
// Run after build_paper_sites.sh: node likeher/pipeline/fix_agent_text.mjs
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { paperText } from "../../shared/jats.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "../papers-out");
const XML = path.join(HERE, "cache/papers");
const index = JSON.parse(fs.readFileSync(path.join(OUT, "index.json"), "utf8"));
const size = (p) => (p.sections || []).reduce((n, s) => n + s.sentences.join(" ").length, 0);
let fixed = 0;
for (const id of fs.readdirSync(OUT).filter((d) => /^PMC\d+$/.test(d))) {
  const tf = path.join(OUT, id, "text.json"); const xf = path.join(XML, id + ".xml");
  if (!fs.existsSync(tf) || !fs.existsSync(xf)) continue;
  const xml = fs.readFileSync(xf, "utf8");
  if (!/<body\s[^>]*>/.test(xml)) continue;
  const old = JSON.parse(fs.readFileSync(tf, "utf8"));
  const now = paperText(xml.replace(/<body\s[^>]*>/, "<body>"));
  if (size(now) <= size(old)) continue;
  const next = { ...old, sections: now.sections, textKind: "full", fixed: "body read by likeher/pipeline/fix_agent_text.mjs" };
  fs.writeFileSync(tf, JSON.stringify(next, null, 2));
  if (index.papers?.[id]) index.papers[id].sha256 = crypto.createHash("sha256").update(fs.readFileSync(tf)).digest("hex");
  console.log(id, "sections", old.sections.length, "->", next.sections.length, "chars", size(old), "->", size(next));
  fixed++;
}
fs.writeFileSync(path.join(OUT, "index.json"), JSON.stringify(index, null, 2));
console.log("fixed", fixed);
