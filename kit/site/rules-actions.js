// Deterministic read actions of a paper agent site: the eligibility rules and the age result that a trial's own paper
// states, answered from rules.json in the paper's folder. No model: the same question always gets the same answer.
// Each quote carries its place in the paper's own text.json (section, start, end in UTF-16 code units, as JavaScript's
// String.prototype.slice counts) and rules.json names text.json's SHA-256, so a caller can fetch text.json, hash it,
// and check every quote word for word without trusting this site.
// The rules travel inside this site's own action module (the build inlines rules.json into bridge-actions.js and
// site-actions.js), so a caller's get_eligibility_rules is answered by the action bridge with no further request for the
// rules; rules.json stays published for anyone who wants the file. Only text.json is fetched, by the caller, to hash it.
const files = new Map();
async function load(folderUrl, inline) {
  if (inline && typeof inline === "object") return inline;
  if (!files.has(folderUrl)) {
    files.set(folderUrl, fetch(new URL("rules.json", folderUrl)).then(async (r) => {
      if (!r.ok) throw new Error("This paper's rules file could not be read (" + r.status + ").");
      return r.json();
    }));
  }
  try { return await files.get(folderUrl); } catch (e) { files.delete(folderUrl); throw e; }
}

const key = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
function pick(file, trial) {
  const k = key(trial);
  return (file.trials || []).find((t) => key(t.nct) === k || (t.acronym && key(t.acronym) === k) || (t.aliases || []).some((a) => key(a) === k)) || null;
}
function head(file, folderUrl) {
  return { paper: file.paper, text: { url: new URL("text.json", folderUrl).href, sha256: file.text_sha256, offsets: file.offsets }, answered_by: file.answered_by,
    ...(file.independent_copy ? { independent_copy: file.independent_copy } : {}) };
}
const TRIAL = { type: "string", minLength: 3, maxLength: 60, description: "The trial: its ClinicalTrials.gov number (NCT followed by 8 digits) or its acronym." };
const INPUT = { type: "object", properties: { trial: TRIAL }, required: ["trial"], additionalProperties: false };

/** get_eligibility_rules {trial}: the rules this paper states for the trial, each with its quote and place in text.json. */
export function eligibilityRulesAction(folderUrl, availability, callerOrigins, inline) {
  return {
    name: "get_eligibility_rules",
    description: "The eligibility rules this paper states for a trial (who the trial took and kept out), each with the paper's own words and their exact place in text.json. Answered from a fixed file, no AI model. Changes nothing.",
    effect: "read",
    availability,
    ...(callerOrigins ? { callerOrigins } : {}),
    inputSchema: INPUT,
    execute: async ({ trial }) => {
      const file = await load(folderUrl, inline); const t = pick(file, trial);
      if (!t) return { ...head(file, folderUrl), found: false, trial: { asked: trial }, rules: [], trials_here: (file.trials || []).map((x) => x.nct), note: "This paper states no eligibility rules for that trial." };
      return { ...head(file, folderUrl), found: true, trial: { nct: t.nct, acronym: t.acronym }, rules: t.rules || [], note: (t.rules || []).length ? null : "This paper states no eligibility rules for this trial." };
    },
  };
}

/** get_age_result {trial}: the paper's own sentence on what the trial found for older people (75+/80+), if it has one. */
export function ageResultAction(folderUrl, availability, callerOrigins, inline) {
  return {
    name: "get_age_result",
    description: "What this paper reports a trial found for older people (75 or 80 and over), as one sentence in the paper's own words with its exact place in text.json, or null when it reports none. Answered from a fixed file, no AI model. Changes nothing.",
    effect: "read",
    availability,
    ...(callerOrigins ? { callerOrigins } : {}),
    inputSchema: INPUT,
    execute: async ({ trial }) => {
      const file = await load(folderUrl, inline); const t = pick(file, trial);
      return { ...head(file, folderUrl), found: !!t, trial: t ? { nct: t.nct, acronym: t.acronym } : { asked: trial }, age_result: (t && t.age_result) || null };
    },
  };
}

/** list_trials {}: which trials this paper answers for. */
export function listTrialsAction(folderUrl, availability, callerOrigins, inline) {
  return {
    name: "list_trials",
    description: "The trials this paper states rules or an age result for. Answered from a fixed file, no AI model. Changes nothing.",
    effect: "read",
    availability,
    ...(callerOrigins ? { callerOrigins } : {}),
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: async () => {
      const file = await load(folderUrl, inline);
      return { ...head(file, folderUrl), trials: (file.trials || []).map((t) => ({ nct: t.nct, acronym: t.acronym, rules: (t.rules || []).length, age_result: !!t.age_result })) };
    },
  };
}

export function registerRulesActions(actions, folderUrl, availability, callerOrigins, inline) {
  actions.register(eligibilityRulesAction(folderUrl, availability, callerOrigins, inline));
  actions.register(ageResultAction(folderUrl, availability, callerOrigins, inline));
  actions.register(listTrialsAction(folderUrl, availability, callerOrigins, inline));
}
