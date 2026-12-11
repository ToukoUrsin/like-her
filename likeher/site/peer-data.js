// Public reads about the trials: no patient data goes in or comes out. Used by the page and, through the action bridge,
// by other sites' agents (list_pivotal_trials, get_eligibility_rules, get_age_result, verify_quote).
import { quoteIn } from "./eligibility.js";

const BASE = new URL("./", import.meta.url).href;
const cache = new Map();

/** data/ is the full catalog; seed/ is the hand-made four-trial seed used until data/ exists. */
async function get(rel) {
  if (!cache.has(rel)) cache.set(rel, (async () => {
    for (const dir of ["data/", "seed/"]) {
      try { const r = await fetch(BASE + dir + rel); if (r.ok) return { json: await r.json(), from: dir }; } catch { /* next */ }
    }
    return null;
  })());
  return cache.get(rel);
}

export async function loadCatalog() { return (await get("drugs.json"))?.json || []; }
export async function loadTrial(nct) {
  if (!/^NCT\d{8}$/.test(String(nct || ""))) return null;
  const got = await get("trials/" + nct + ".json");
  return got ? { ...got.json, _from: got.from } : null;
}
// "Eliquis 5 mg", "apixiban", "ELIQUIS®" all find apixaban: case, marks and doses are dropped, then exact, prefix, then one or two typos.
export function cleanDrugName(name) {
  return String(name || "").toLowerCase().replace(/[®™]/g, "").replace(/\b\d+(\.\d+)?\s*(mg|mcg|µg|g|ml|iu|units?)\b.*$/, "").replace(/\b(tablets?|capsules?|injection|pen)\b/g, "").replace(/[^a-z0-9\- ]/g, " ").replace(/\s+/g, " ").trim();
}
function editDistance(a, b) {
  const m = a.length, n = b.length; if (Math.abs(m - n) > 2) return 3;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[n];
}
export function findDrug(catalog, name) {
  const q = cleanDrugName(name);
  if (!q) return null;
  const names = (d) => [d.drug, ...(d.aliases || [])].map((x) => x.toLowerCase());
  return catalog.find((d) => names(d).includes(q))
    || (q.length >= 4 ? catalog.find((d) => names(d).some((a) => a.startsWith(q))) : null)
    || (q.length >= 5 ? catalog.find((d) => names(d).some((a) => editDistance(a, q) <= (q.length >= 8 ? 2 : 1))) : null) || null;
}

const publicRule = (r) => ({ id: r.id, dim: r.dim, kind: r.kind, field: r.field, op: r.op, value: r.value, unit: r.unit || "", quote: r.quote, source: r.source, source_url: r.source_url, verified: r.verified === true });

export async function listPivotalTrials({ drug }) {
  const cat = await loadCatalog();
  const d = findDrug(cat, drug);
  if (!d) return { ok: false, drug, reason: "Not in this site's catalog. Catalog drugs: " + cat.map((x) => x.drug).join(", ") + "." };
  const trials = [];
  for (const nct of d.trials) {
    const t = await loadTrial(nct); if (!t) continue;
    trials.push({ nct, acronym: t.acronym, title: t.title, condition: t.condition, comparator: t.comparator, enrollment: t.enrollment, completed: t.completed,
      registry_url: t.registry_url, registry_text_abridged: !!t.abridged, rules_from_registry: t.rules.filter((r) => r.source === "registry").length,
      rules_from_paper: t.rules.filter((r) => r.source === "paper").length, paper: t.paper ? { pmcid: t.paper.pmcid, title: t.paper.title, licence: t.paper.licence } : null,
      has_age_result: !!t.age_result?.verified });
  }
  return { ok: true, drug: d.drug, class: d.class, condition: d.condition, trials };
}

export async function getEligibilityRules({ nct }) {
  const t = await loadTrial(nct);
  if (!t) return { ok: false, nct, reason: "No such trial in this site's catalog." };
  return { ok: true, nct, acronym: t.acronym, registry_url: t.registry_url, registry_text_abridged: !!t.abridged, rules: t.rules.map(publicRule),
    note: "Each quote is checked word for word by code against its source; verified:false rules are not used. Fields: age, crcl, egfr, creatinine, sex, meds, conditions." };
}

export async function getAgeResult({ nct }) {
  const t = await loadTrial(nct);
  if (!t) return { ok: false, nct, reason: "No such trial in this site's catalog." };
  const bands = t.age_baseline?.bands || [];
  if (t.age_result?.verified) return { ok: true, nct, acronym: t.acronym, found: true, quote: t.age_result.quote, pmcid: t.age_result.pmcid, source_url: t.age_result.source_url, baseline_age_bands: bands };
  return { ok: true, nct, acronym: t.acronym, found: false, note: "No open paper reports this for people 75+.", baseline_age_bands: bands };
}

const ftCache = new Map();
async function europePmcText(pmcid) {
  if (!ftCache.has(pmcid)) ftCache.set(pmcid, fetch("https://www.ebi.ac.uk/europepmc/webservices/rest/" + pmcid + "/fullTextXML")
    .then((r) => (r.ok ? r.text() : "")).then((x) => x.replace(/<[^>]+>/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")).catch(() => ""));
  return ftCache.get(pmcid);
}

/** source: an NCT id (checks the registry text) or a PMCID (checks Europe PMC's open full text). */
export async function verifyQuote({ source, quote }) {
  const s = String(source || "").trim().toUpperCase();
  if (/^NCT\d{8}$/.test(s)) {
    const t = await loadTrial(s);
    let text = t?.eligibility_text || "";
    if (!text) {
      try { const r = await fetch("https://clinicaltrials.gov/api/v2/studies/" + s + "?fields=EligibilityModule"); const j = await r.json(); text = j.protocolSection?.eligibilityModule?.eligibilityCriteria || ""; } catch { /* none */ }
    }
    if (!text) return { ok: false, source: s, reason: "Could not read this trial's registry text." };
    return { ok: true, source: s, found: quoteIn(quote, text), against: "ClinicalTrials.gov eligibility text" };
  }
  if (/^PMC\d+$/.test(s)) {
    const text = await europePmcText(s);
    if (!text) return { ok: false, source: s, reason: "Europe PMC has no open full text for this paper." };
    return { ok: true, source: s, found: quoteIn(quote, text), against: "Europe PMC open full text" };
  }
  return { ok: false, source, reason: "Give an NCT id (registry) or a PMCID (open paper)." };
}

const str = (d, max = 80) => ({ type: "string", minLength: 1, maxLength: max, description: d });
export const READS = [
  { name: "list_pivotal_trials", description: "List the pivotal trials of one drug in this site's catalog (for example apixaban, Eliquis), with how many eligibility rules were read from the registry and from the trial's own open paper. Public data only; changes nothing.",
    inputSchema: { type: "object", additionalProperties: false, required: ["drug"], properties: { drug: str("Drug name, generic or brand.") } }, execute: listPivotalTrials },
  { name: "get_eligibility_rules", description: "The eligibility rules of one trial (age, kidney, anticoagulant, antiplatelet, bleeding, liver), each with its quote, its source (registry or paper) and whether code found the quote word for word. Public data only.",
    inputSchema: { type: "object", additionalProperties: false, required: ["nct"], properties: { nct: { type: "string", minLength: 11, maxLength: 11, description: "ClinicalTrials.gov id, e.g. NCT00412984." } } }, execute: getEligibilityRules },
  { name: "get_age_result", description: "What one trial's open paper reports, word for word, for people 75 or 80 and older, or a note that no open paper reports it; plus the registry's baseline age bands. Public data only.",
    inputSchema: { type: "object", additionalProperties: false, required: ["nct"], properties: { nct: { type: "string", minLength: 11, maxLength: 11, description: "ClinicalTrials.gov id." } } }, execute: getAgeResult },
  { name: "verify_quote", description: "Check that a quote appears word for word (spaces, dashes and case normalised) in a trial's ClinicalTrials.gov eligibility text (source = NCT id) or in a paper's Europe PMC open full text (source = PMCID).",
    inputSchema: { type: "object", additionalProperties: false, required: ["source", "quote"], properties: { source: str("NCT id or PMCID.", 20), quote: str("The exact words to find.", 2000) } }, execute: verifyQuote },
];
