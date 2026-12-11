// Unit cases for the rules the clause audit fixed (likeher/pipeline/clause_fixes.json). Run: node likeher/eval/clause_cases.mjs
// Semantics of the new rule fields (to live in eligibility.js; this file applies them around checkRule when the engine lacks them):
//   rule.when {field:"sex", value}: sex not given -> U; other sex -> N; else the rule as usual.
//   rule.qualifier (string) / rule.allowance: the rule applies only to a subset the page does not ask about: E becomes U.
import fs from "fs"; import path from "path"; import { fileURLToPath } from "url";
const HERE = path.dirname(fileURLToPath(import.meta.url)); const ROOT = path.join(HERE, "..");
const E = await import(path.join(ROOT, "site/eligibility.js"));
const CASES = JSON.parse(fs.readFileSync(path.join(HERE, "clause_cases.json")));
const native = /qualifier/.test(fs.readFileSync(path.join(ROOT, "site/eligibility.js"), "utf8"));
function check(rule, p) {
  if (native) return E.checkRule(rule, p);
  if (rule.when && rule.when.field === "sex") { if (!p.sex) return { id: rule.id, verdict: "U" }; if (String(p.sex).toLowerCase() !== rule.when.value) return { id: rule.id, verdict: "N" }; }
  const r = E.checkRule(rule, p);
  return rule.qualifier && r.verdict === "E" ? { ...r, verdict: "U" } : r;
}
let pass = 0, fail = 0;
for (const c of CASES) {
  const t = JSON.parse(fs.readFileSync(path.join(ROOT, "site/data/trials", c.nct + ".json")));
  const res = t.rules.map((r) => check(r, c.patient));
  const v = res.some((x) => x.verdict === "E") ? "E" : res.some((x) => x.verdict === "U") ? "U" : "N";
  const errs = [];
  if (c.expect.verdict && c.expect.verdict !== v) errs.push("trial " + v + " != " + c.expect.verdict);
  for (const [id, want] of Object.entries(c.expect.rules || {})) { const got = (res.find((x) => x.id === id) || {}).verdict; if (got !== want) errs.push(id + " " + got + " != " + want); }
  for (const id of c.expect.absent || []) if (t.rules.some((r) => r.id === id)) errs.push(id + " still present");
  errs.length ? (fail++, console.log("FAIL", c.name, errs.join("; "))) : (pass++, console.log("ok  ", c.name));
}
console.log(pass + "/" + (pass + fail) + " pass (engine " + (native ? "has qualifier/when" : "lacks qualifier/when: applied by this harness") + ")");
process.exit(fail ? 1 : 0);
