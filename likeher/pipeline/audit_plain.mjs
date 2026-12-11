// Audit: does the plain line the page writes for a rule (eligibility.js ruleWords) say anything its quote does not?
// For every rule in likeher/site/data/trials, flag a plain line that names a severity, number, time window or medicine dose
// that is not in the trial's own words. A flagged rule gets rule.plain (likeher/pipeline/plain_overrides.json, written by
// hand to say only what the quote says); the page shows rule.plain instead of the generated line.
//   node likeher/pipeline/audit_plain.mjs [--json]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ruleWords } from "../site/eligibility.js";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.join(HERE, "../site/data/trials");
const norm = (s) => String(s || "").toLowerCase().replace(/[\u2010-\u2014\u2212]/g, "-").replace(/\s+/g, " ");
const WORDNUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, thirty: 30 };
function numsIn(q) {
  const out = new Set((norm(q).match(/\d+(?:\.\d+)?/g) || []).map(Number));
  for (const [w, n] of Object.entries(WORDNUM)) if (new RegExp("\\b" + w + "\\b").test(norm(q))) out.add(n);
  return out;
}
const rows = [];
for (const f of fs.readdirSync(DATA).filter((x) => x.endsWith(".json")).sort()) {
  const t = JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8"));
  for (const r of t.rules) {
    const gen = ruleWords({ ...r, plain: undefined });
    const q = norm(r.quote); const issues = [];
    if (r.field === "kidney_qualitative") {
      if (/severe/.test(gen) && !/severe|end[- ]stage|dialysis|esrd|eskd/.test(q)) issues.push("says severe; quote does not");
      if (/moderate/.test(gen) && !/moderate/.test(q)) issues.push("says moderate or worse; quote does not");
      if (/kidney disease/.test(gen) && !/kidney|renal|nephro/.test(q)) issues.push("says kidney disease; quote names a lab value, not a disease");
    }
    if (["age", "crcl", "egfr", "creatinine"].includes(r.field) && !r.source_field) {
      const ns = numsIn(r.quote); const conv = r.converted_from ? numsIn(r.converted_from) : new Set();
      if (!ns.has(Number(r.value)) && !conv.has(Number(r.value)) && !(r.converted_from)) issues.push("number " + r.value + " not in quote");
    }
    if (r.within_days) {
      const ns = numsIn(r.quote);
      const ok = ns.has(r.within_days) || ns.has(Math.round(r.within_days / 30)) || ns.has(Math.round(r.within_days / 7)) || ns.has(Math.round(r.within_days / 365)) || /month|year|week|day/.test(q) && ns.size;
      if (!ok) issues.push("time window " + r.within_days + " days not in quote");
    }
    if (r.field === "meds" && [].concat(r.value).includes("aspirin_high") && !/\d/.test(q)) issues.push("aspirin dose not in quote");
    if (r.field === "conditions" && [].concat(r.value).includes("dialysis") && !/dialysis|renal replacement/.test(q)) issues.push("says dialysis; quote does not");
    if (issues.length || r.plain) rows.push({ nct: t.nct, trial: t.acronym, id: r.id, field: r.field, value: r.value, quote: r.quote, generated: gen, plain: r.plain || null, issues });
  }
}
if (process.argv.includes("--json")) console.log(JSON.stringify(rows, null, 1));
else {
  for (const x of rows) console.log((x.plain ? "FIXED " : "FLAG  ") + x.trial + " " + x.id + " | " + x.issues.join("; ") + "\n   quote: " + x.quote + "\n   page:  " + x.generated + (x.plain ? "\n   plain: " + x.plain : ""));
  const open = rows.filter((x) => x.issues.length && !x.plain).length;
  console.log("rules flagged " + rows.filter((x) => x.issues.length).length + ", fixed by rule.plain " + rows.filter((x) => x.plain).length + ", open " + open);
  process.exitCode = open ? 1 : 0;
}
