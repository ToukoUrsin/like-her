// Card subtitle data for each catalog trial: plain comparator words ("dabigatran vs warfarin") and the year it finished.
// Reads likeher/pipeline/comparators.json (hand-written from the registry's arm groups) and likeher/pipeline/ctgov_status.json
// (ClinicalTrials.gov status + arm groups, fetched by trial number). "Finished" is the registry's primary completion date
// (when the main results were complete), else its study completion date; a date in the future is "expected to finish".
//   node likeher/scripts/trial_labels.mjs [--fetch]   (--fetch refreshes ctgov_status.json from ClinicalTrials.gov first)
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const dir = path.join(root, "site/data/trials");
const statusFile = path.join(root, "pipeline/ctgov_status.json");
const comps = JSON.parse(fs.readFileSync(path.join(root, "pipeline/comparators.json"), "utf8")).comparators;
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json"));
if (process.argv.includes("--fetch")) {
  const snap = { fetched_at: new Date().toISOString(), source: "https://clinicaltrials.gov/api/v2/studies/<NCT>?fields=protocolSection.statusModule,protocolSection.armsInterventionsModule.armGroups", studies: {} };
  for (const f of files) {
    const id = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).nct;
    const j = await (await fetch(snap.source.replace("<NCT>", id))).json();
    const s = j.protocolSection?.statusModule || {};
    snap.studies[id] = { completion: s.completionDateStruct || null, primary_completion: s.primaryCompletionDateStruct || null, status: s.overallStatus,
      arms: (j.protocolSection?.armsInterventionsModule?.armGroups || []).map((a) => [a.type, a.label, (a.interventionNames || []).join(" + ")]) };
  }
  fs.writeFileSync(statusFile, JSON.stringify(snap, null, 1));
}
const snap = JSON.parse(fs.readFileSync(statusFile, "utf8"));
const asOf = snap.fetched_at.slice(0, 10);
let n = 0; const missing = [];
for (const f of files) {
  const p = path.join(dir, f); const raw = fs.readFileSync(p, "utf8"); const t = JSON.parse(raw);
  const s = snap.studies[t.nct]; const c = comps[t.nct];
  if (!s || !c) { missing.push(t.nct); continue; }
  const d = s.primary_completion?.date ? s.primary_completion : s.completion;
  if (d?.date) {
    t.finished = { year: +d.date.slice(0, 4), date: d.date, estimated: d.type === "ESTIMATED", future: d.date > asOf, from: s.primary_completion?.date ? "registry primary completion date" : "registry study completion date", as_of: asOf };
  }
  t.comparator_plain = c;
  const ind = (/^\{\n( +)"/.exec(raw) || [, ""])[1].length; // keep the file's own indentation
  const out = JSON.stringify(t, null, ind) + (raw.endsWith("\n") ? "\n" : "");
  if (out !== raw) { fs.writeFileSync(p, out); n++; }
}
console.log(JSON.stringify({ trials: files.length, updated: n, missing, with_finish_year: files.filter((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).finished?.year).length }));
