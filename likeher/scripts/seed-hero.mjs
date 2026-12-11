// Hand-made seed for the hero (four newer blood thinners vs warfarin), used until the data builder's likeher/site/data lands.
// Every rule and result quote is checked word for word by code against its source text; a quote that is not found is kept with verified:false.
// Sources: the baseline test's caches (ClinicalTrials.gov eligibility text, open-access paper paragraphs and full texts), plus live
// ClinicalTrials.gov (enrollment, baseline age) and Europe PMC (paper title, licence).
// Usage: node likeher/scripts/seed-hero.mjs <dir holding the baseline test's caches>
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { quoteIn } from "../site/eligibility.js";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "../site/seed");
const SP = process.argv[2];
if (!SP) { console.error("usage: node likeher/scripts/seed-hero.mjs <dir holding the baseline test's caches>"); process.exit(1); }
const ct = JSON.parse(fs.readFileSync(SP + "/baseline/ctgov.json", "utf8"));
const pt = JSON.parse(fs.readFileSync(SP + "/baseline/paper_text.json", "utf8"));
const LIB = "https://ask-the-source-papers.netlify.app/library/oa_library";

function fullText(pmcid) {
  for (const d of [SP + "/c-harden/fulltext", SP + "/someone-like-me/papers", SP + "/baseline/papers"]) {
    const f = d + "/" + pmcid + ".xml";
    if (fs.existsSync(f)) return fs.readFileSync(f, "utf8").replace(/<[^>]+>/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  }
  return "";
}
function segment(nct, pmcid) {
  const t = pt[nct]?.text || "";
  const parts = t.split(/\[(PMC\d+)\]/);
  let out = "";
  for (let i = 1; i < parts.length; i += 2) if (parts[i] === pmcid) out += parts[i + 1] + "\n";
  return out || fullText(pmcid);
}
function sentenceAround(text, quote) {
  const norm = text.replace(/\s+/g, " ");
  const i = norm.toLowerCase().indexOf(quote.replace(/\\/g, "").replace(/\s+/g, " ").toLowerCase().slice(0, 25));
  if (i < 0) return "";
  const s = Math.max(norm.lastIndexOf(". ", i) + 2, i - 300); const e = norm.indexOf(". ", i + quote.length);
  return norm.slice(s, e < 0 ? i + quote.length + 200 : e + 1).trim();
}
const epmc = async (pmcid) => {
  const r = await fetch("https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&resultType=core&query=PMCID:" + pmcid);
  const j = await r.json(); const x = j.resultList?.result?.[0] || {};
  return { pmcid, doi: x.doi || null, pmid: x.pmid || null, title: x.title || "", journal: x.journalInfo?.journal?.title || "", year: x.pubYear || "", licence: x.license || "" };
};
async function ctgov(nct) {
  const r = await fetch("https://clinicaltrials.gov/api/v2/studies/" + nct);
  const s = await r.json();
  const p = s.protocolSection; const bl = s.resultsSection?.baselineCharacteristicsModule;
  let bands = [];
  let mean = null;
  for (const m of bl?.measures || []) {
    if (!/^age\b/i.test(m.title) || !m.classes) continue;
    if (/continuous/i.test(m.title)) { const v = m.classes[0]?.categories?.[0]?.measurements?.find((x) => x.groupId === bl.groups.at(-1)?.id); if (v) mean = { value: Number(v.value), param: m.paramType, dispersion: m.dispersionType, spread: v.spread ? Number(v.spread) : null }; continue; }
    for (const c of m.classes) for (const cat of c.categories || []) {
      const tot = (cat.measurements || []).find((x) => x.groupId === (bl.groups.at(-1)?.id)) || null;
      if (tot && /\d/.test(tot.value)) bands.push({ label: (cat.title || c.title || "").trim(), n: Number(tot.value), of: Number(bl.denoms?.[0]?.counts?.find((x) => x.groupId === tot.groupId)?.value || 0), measure: m.title });
    }
  }
  return { enrollment: p.designModule?.enrollmentInfo?.count ?? null, completed: p.statusModule?.completionDateStruct?.date || null,
    registry_ages: { min: p.eligibilityModule?.minimumAge || null, max: p.eligibilityModule?.maximumAge || null }, sex: p.eligibilityModule?.sex || null, bands, mean };
}

// The rules, read by hand from the cached texts. Only rules the panel can check are kept; each mapping is literal.
const TRIALS = [
  { nct: "NCT00412984", acronym: "ARISTOTLE", drug: "apixaban", title: "Apixaban for the Prevention of Stroke in Subjects With Atrial Fibrillation",
    rules: [
      ["registry", null, "age", "include", "age", ">=", 18, "years", "Males and females ≥ 18 yrs"],
      ["paper", "PMC7726979", "kidney", "exclude", "crcl", "<", 25, "mL/min", "calculated creatinine clearance <25 mL/min"],
      ["paper", "PMC7726979", "kidney", "exclude", "creatinine", ">", 2.5, "mg/dL", "serum creatinine >2.5 mg/dL"],
      ["paper", "PMC7726979", "anticoagulant", "exclude", "conditions", "has", "other_anticoag_indication", "", "conditions other than AF that required anticoagulation"],
      ["paper", "PMC4104493", "antiplatelet", "exclude", "meds", "has", "dual_antiplatelet", "", "dual antiplatelet therapy with aspirin plus clopidogrel was not allowed at study entry"],
    ],
    age_result: ["PMC4104493", "Results were also consistent for the 13% of patients ≥80 years."] },
  { nct: "NCT00403767", acronym: "ROCKET AF", drug: "rivaroxaban", title: null,
    rules: [
      ["registry", null, "bleeding", "exclude", "conditions", "has", "active_bleeding", "", "Active internal bleeding"],
      ["paper", "PMC4206565", "kidney", "exclude", "crcl", "<", 30, "mL/min", "patients were excluded from the ROCKET AF trial if their estimated creatinine clearance was <30 ml/min"],
    ],
    age_result: ["PMC12053352", "In ROCKET-AF, rate differences in the composite NCB outcome (vascular death, stroke, myocardial infarction, fatal bleeding, critical organ bleeding, and non-CNS systemic embolism) favored rivaroxaban overall and by age < 65, 65–75, and > 75 years (−84, −25, −61, and −150 cases per 10,000 patient-years, respectively)."] },
  { nct: "NCT00262600", acronym: "RE-LY", drug: "dabigatran", title: null,
    rules: [
      ["registry", null, "kidney", "exclude", "crcl", "<=", 30, "mL/min", "Severe renal impairment (estimated creatinine clearance \\<=30 mL/min)"],
      ["registry", null, "liver", "exclude", "conditions", "has", "liver_disease", "", "Active liver disease"],
    ],
    age_result: null },
  { nct: "NCT00781391", acronym: "ENGAGE AF-TIMI 48", drug: "edoxaban", title: null,
    rules: [
      ["registry", null, "age", "include", "age", ">=", 21, "years", "21 years of age or older"],
      ["paper", "PMC4802446", "kidney", "exclude", "crcl", "<", 30, "mL/min", "severe renal dysfunction (creatinine clearance [CrCl] <30 mL/min)"],
      ["paper", "PMC4802446", "antiplatelet", "exclude", "meds", "has", "dual_antiplatelet", "", "receiving or anticipated to receive dual antiplatelet therapy"],
    ],
    age_result: ["PMC4889207", "In the elderly (≥75 years), the rates of stroke/systemic embolic event were similar with edoxaban versus warfarin (hazard ratio 0.83 [0.66–1.04]), while major bleeding was significantly reduced with edoxaban (hazard ratio 0.83 [0.70–0.99])."] },
];

fs.mkdirSync(OUT + "/trials", { recursive: true });
const papers = {};
const report = [];
for (const t of TRIALS) {
  const elig = ct[t.nct].elig.eligibilityCriteria;
  const live = await ctgov(t.nct).catch((e) => ({ error: String(e) }));
  const rules = [];
  let n = 0;
  for (const [source, pmcid, dim, kind, field, op, value, unit, quote] of t.rules) {
    const text = source === "registry" ? elig : segment(t.nct, pmcid) + "\n" + fullText(pmcid);
    const ok = quoteIn(quote, text);
    report.push((ok ? "OK  " : "MISS") + " " + t.acronym + " " + (pmcid || "registry") + " " + quote.slice(0, 60));
    if (pmcid && !papers[pmcid]) papers[pmcid] = await epmc(pmcid);
    rules.push({ id: t.nct + "-" + (++n), dim, kind, field, op, value, unit, quote, source,
      source_url: source === "registry" ? "https://clinicaltrials.gov/study/" + t.nct : "https://europepmc.org/article/PMC/" + pmcid,
      pmcid: pmcid || undefined, context: source === "registry" ? "" : sentenceAround(text, quote), verified: ok });
  }
  let age_result = null;
  if (t.age_result) {
    const [pmcid, quote] = t.age_result;
    const ok = quoteIn(quote, fullText(pmcid));
    report.push((ok ? "OK  " : "MISS") + " " + t.acronym + " age " + pmcid);
    if (!papers[pmcid]) papers[pmcid] = await epmc(pmcid);
    age_result = { quote, pmcid, source_url: "https://europepmc.org/article/PMC/" + pmcid, agent_url: LIB, verified: ok,
      paper_title: papers[pmcid].title, licence: papers[pmcid].licence };
  }
  const main = rules.find((r) => r.pmcid)?.pmcid || null;
  const out = {
    nct: t.nct, acronym: t.acronym, title: t.title || ct[t.nct].title, drugs: [t.drug], comparator: "warfarin", condition: "atrial fibrillation",
    enrollment: live.enrollment ?? null, completed: live.completed ?? null, registry_url: "https://clinicaltrials.gov/study/" + t.nct,
    eligibility_text: elig, registry_ages: live.registry_ages || null, sex: live.sex || null,
    age_baseline: live.bands?.length || live.mean ? { mean: live.mean?.value ?? null, sd: live.mean?.dispersion === "STANDARD_DEVIATION" ? live.mean.spread : null, bands: live.bands, source_url: "https://clinicaltrials.gov/study/" + t.nct + "?tab=results" } : null,
    abridged: elig.length < 1000 || !/creatinine|renal|kidney/i.test(elig),
    rules,
    paper: main ? { pmcid: main, doi: papers[main].doi, title: papers[main].title, licence: papers[main].licence, agent_url: LIB } : null,
    age_result,
    extracted: { model: "hand-read (seed)", at: new Date().toISOString().slice(0, 10) },
  };
  fs.writeFileSync(OUT + "/trials/" + t.nct + ".json", JSON.stringify(out, null, 1));
}
const drugs = TRIALS.map((t) => ({ drug: t.drug, aliases: { apixaban: ["Eliquis"], rivaroxaban: ["Xarelto"], dabigatran: ["Pradaxa"], edoxaban: ["Savaysa", "Lixiana"] }[t.drug], class: "anticoagulant", condition: "atrial fibrillation", trials: [t.nct] }));
fs.writeFileSync(OUT + "/drugs.json", JSON.stringify(drugs, null, 1));
console.log(report.join("\n"));
