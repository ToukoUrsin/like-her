// Our verdicts on the baseline test, as shipped: the catalog's rules (site/data/trials) x the page's engine (site/eligibility.js).
// The 3 test patients are mapped to the panel's fields exactly as a visitor would enter them. No model is called.
//   node likeher/eval/verdicts.mjs > likeher/eval/out/ours_shipped.json
import fs from "node:fs";
import path from "node:path";
const here = path.dirname(new URL(import.meta.url).pathname);
const site = path.join(here, "..", "site");
const { evaluate } = await import(path.join(site, "eligibility.js"));
const base = (f) => JSON.parse(fs.readFileSync(path.join(here, "baseline", f)));
const pairs = base("pairs.json"), PR = base("profiles.json");

// The panel's fields from a test profile: what a visitor reading that profile would tick.
export function panelPatient(P) {
  const meds = [], conditions = [];
  if (P.oac) meds.push(P.vka ? "warfarin" : "doac");
  if (P.aspirin_mg > 0) meds.push(P.aspirin_mg > 165 ? "aspirin_high" : "aspirin");
  if (P.p2y12) meds.push("p2y12");
  if (P.dapt) meds.push("dual_antiplatelet");
  if (P.oac) conditions.push(/atrial fibrillation/i.test(P.oac_indication || "") ? "af" : "other_anticoag_indication");
  const ev = P.events || {};
  const days = (ks) => { const d = ks.map((k) => ev[k]).filter((x) => x != null); return d.length ? Math.min(...d) : null; };
  const acs = days(["MI", "ACS", "PCI", "stent", "revascularization", "CABG"]), stroke = days(["stroke", "TIA"]);
  if (acs !== null) conditions.push("recent_acs");
  if (stroke !== null) conditions.push("recent_stroke");
  if (P.dialysis) conditions.push("dialysis");
  const pt = { age: P.age, sex: String(P.sex).toLowerCase(), crcl: P.crcl, egfr: P.egfr, creatinine: P.creat_mgdl, meds, conditions };
  if (process.env.NO_DAYS !== "1") { if (acs !== null) pt.acs_days = acs; if (stroke !== null) pt.stroke_days = stroke; }
  return pt;
}

const out = { engine: "likeher/site/eligibility.js", rules: "likeher/site/data/trials", rows: [] };
for (const [, acr, nct] of pairs) {
  const t = JSON.parse(fs.readFileSync(path.join(site, "data", "trials", nct + ".json")));
  for (const pid of ["P1", "P2", "P3"]) {
    const ev = evaluate(t.rules, panelPatient(PR[pid]));
    const reg = evaluate(t.rules.filter((r) => r.source === "registry"), panelPatient(PR[pid]));
    out.rows.push({ nct, trial: acr, p: pid, ours: ev.verdict, ours_regonly: reg.verdict, why: ev.deciding.map((d) => d.verdict + " " + d.dim + ": " + d.quote.slice(0, 100)) });
  }
}
process.stdout.write(JSON.stringify(out, null, 1));
