// Recorded runs: realistic older patients x catalog drugs, run through the same code the page runs
// (peer-data catalog files + eligibility.js). Writes likeher/site/data/runs.json; nothing in it is typed by hand
// except each run's inputs (patient, drug, why her doctor offers it). The page replays a run and checks that its
// live verdicts still match the recorded ones.
// Run: node likeher/scripts/record-runs.mjs
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { evaluate } from "../site/eligibility.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "site/data");
const drugs = JSON.parse(fs.readFileSync(path.join(DATA, "drugs.json"), "utf8"));
const trial = (nct) => JSON.parse(fs.readFileSync(path.join(DATA, "trials", nct + ".json"), "utf8"));

// Inputs only. Patient values are typical for the condition at this age; none is a real person.
const RUNS = [
  { id: "blood-thinners", title: "Four newer blood thinners vs warfarin", condition: "atrial fibrillation", offer: "one of the newer blood thinners",
    trials: ["NCT00412984", "NCT00403767", "NCT00262600", "NCT00781391"], label: "the four newer blood thinners",
    patient: { age: 82, sex: "female", crcl: 27, egfr: 34, creatinine: 1.4, weight: 56, meds: ["warfarin"], conditions: ["af"] },
    lede: "She is 82 and takes warfarin for atrial fibrillation. Her doctor offers one of the newer blood thinners. Four large trials tested them. Would they have let her in, and what did they find for people her age?" },
  { id: "heart-failure-sglt2", title: "Empagliflozin for heart failure, weak kidneys", condition: "heart failure", drug: "empagliflozin",
    patient: { age: 79, sex: "female", crcl: 26, egfr: 24, creatinine: 1.8, weight: 62, meds: ["aspirin"], conditions: [] } },
  { id: "cholesterol-after-heart-attack", title: "Ezetimibe after a heart attack", condition: "high cholesterol", extra: "She had a heart attack four months ago.", drug: "ezetimibe",
    patient: { age: 78, sex: "female", crcl: 29, egfr: 33, creatinine: 1.5, weight: 60, meds: ["aspirin", "p2y12", "dual_antiplatelet"], conditions: ["recent_acs"], acs_days: 120 } },
  { id: "osteoporosis", title: "Romosozumab for osteoporosis", condition: "osteoporosis after a hip fracture", drug: "romosozumab",
    patient: { age: 81, sex: "female", crcl: 28, egfr: 33, creatinine: 1.3, weight: 52, meds: [], conditions: [] } },
  { id: "dementia", title: "Donanemab for early Alzheimer's", condition: "early Alzheimer's disease", drug: "donanemab",
    patient: { age: 86, sex: "female", crcl: 38, egfr: 55, creatinine: 0.9, weight: 58, meds: ["doac"], conditions: ["af"] } },
  { id: "diabetes-glp1", title: "Semaglutide for type 2 diabetes", condition: "type 2 diabetes", drug: "semaglutide",
    patient: { age: 77, sex: "female", crcl: 35, egfr: 38, creatinine: 1.3, weight: 70, meds: ["aspirin"], conditions: [] } },
];

const WORDS = { warfarin: "warfarin", doac: "a newer blood thinner", aspirin: "aspirin", p2y12: "clopidogrel", dual_antiplatelet: null, aspirin_high: "high-dose aspirin" };
function lede(run, d) {
  const p = run.patient; const meds = p.meds.map((m) => WORDS[m]).filter(Boolean);
  return "She is " + p.age + " and has " + run.condition + "." + (run.extra ? " " + run.extra : "") + " Her kidney value (" + (p.crcl != null ? "creatinine clearance" : "eGFR") + ") is " + (p.crcl ?? p.egfr) +
    (meds.length ? "; she takes " + meds.join(" and ") : "") + ". Her doctor offers " + d.drug + ". " +
    (d.trials.length === 1 ? "One large trial tested it." : d.trials.length + " large trials tested it.") + " Would " + (d.trials.length === 1 ? "it" : "they") + " have let her in, and what did " + (d.trials.length === 1 ? "it" : "they") + " find for people her age?";
}

const hash = crypto.createHash("sha256");
for (const f of ["drugs.json", ...fs.readdirSync(path.join(DATA, "trials")).sort().map((f) => "trials/" + f)]) hash.update(fs.readFileSync(path.join(DATA, f)));
const out = { produced_by: "likeher/scripts/record-runs.mjs: data/ catalog + eligibility.js (the page's own rule engine)", catalog_sha256: hash.digest("hex"), at: new Date().toISOString(), runs: [] };
for (const run of RUNS) {
  const d = run.drug ? drugs.find((x) => x.drug === run.drug) : null;
  if (run.drug && !d) throw new Error("not in catalog: " + run.drug);
  const ncts = run.trials || d.trials;
  const results = ncts.map((nct) => {
    const t = trial(nct);
    const reg = evaluate(t.rules.filter((r) => r.source === "registry"), run.patient);
    const ev = evaluate(t.rules, run.patient); const k = ev.deciding[0];
    return { nct, acronym: t.acronym, registry_verdict: reg.verdict, verdict: ev.verdict, flipped_by_hop: reg.verdict !== ev.verdict, line: k?.line || "", quote: k?.quote || "", source: k?.source || "", has_age_result: !!t.age_result?.verified };
  });
  out.runs.push({ id: run.id, title: run.title, condition: run.condition, drug: run.drug || null, label: run.label || d.drug, trials: ncts, patient: run.patient, lede: run.lede || lede(run, d), results });
}
fs.writeFileSync(path.join(DATA, "runs.json"), JSON.stringify(out, null, 1) + "\n");
for (const r of out.runs) console.log(r.id.padEnd(32), r.results.map((x) => x.acronym + " " + x.registry_verdict + (x.flipped_by_hop ? ">" + x.verdict : "")).join(" | "));
