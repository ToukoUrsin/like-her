// Which ClinicalTrials.gov trials to show for a drug that is not in the catalog: the pivotal phase 3 trials first.
// Pure functions, no network. The page (or a test) fetches SEARCH_URL(drug) and passes json.studies to rankTrials().
// Drops extension / long-term safety / open-label extension / rollover / continuation / follow-up studies (they re-enrol
// people from an earlier trial, so their entry rules say nothing about who the drug was tested on), and trials still
// recruiting. Ranks controlled (placebo or active comparator), randomized, results posted; then enrolment.
export const SEARCH_FIELDS = "NCTId,BriefTitle,OfficialTitle,Acronym,EnrollmentCount,OverallStatus,Phase,DesignAllocation,HasResults,CompletionDate,PrimaryCompletionDate,ArmGroupType,ArmGroupInterventionName,InterventionName,EligibilityCriteria,MinimumAge,MaximumAge,Sex";
export function SEARCH_URL(drug) {
  return "https://clinicaltrials.gov/api/v2/studies?query.intr=" + encodeURIComponent(drug) +
    "&filter.advanced=" + encodeURIComponent("AREA[Phase]PHASE3") +
    "&filter.overallStatus=" + encodeURIComponent("COMPLETED|TERMINATED|ACTIVE_NOT_RECRUITING") +
    "&pageSize=50&fields=" + encodeURIComponent(SEARCH_FIELDS);
}
export const NOT_PIVOTAL = /\b(extension|extended treatment|long[- ]term (safety|follow[- ]?up|treatment)|open[- ]label (extension|continuation)|roll[- ]?over|continuation|follow[- ]?up study|OLE)\b/i;
const POPULATION_SUBSET = /\b(adolescents?|child(ren)?|p(a)?ediatric|japanese|japan|chinese|china|korean|taiwan(ese)?|indian)\b/i;
export function describe(s) {
  const p = s.protocolSection || {}; const id = p.identificationModule || {}; const st = p.statusModule || {}; const d = p.designModule || {};
  const arms = ((p.armsInterventionsModule || {}).armGroups || []).map((a) => a.type);
  return {
    nct: id.nctId, acronym: id.acronym || null, title: id.briefTitle || "", official_title: id.officialTitle || "",
    status: st.overallStatus, phases: d.phases || [], allocation: (d.designInfo || {}).allocation || null,
    enrollment: (d.enrollmentInfo || {}).count || 0, has_results: !!s.hasResults,
    controlled: arms.some((t) => t === "PLACEBO_COMPARATOR" || t === "ACTIVE_COMPARATOR"),
  };
}
export function why_dropped(t) {
  if (NOT_PIVOTAL.test(t.title) || NOT_PIVOTAL.test(t.official_title)) return "extension or long-term follow-up study";
  if (!["COMPLETED", "TERMINATED", "ACTIVE_NOT_RECRUITING"].includes(t.status)) return "still recruiting or not started";
  return null;
}
export function score(t) {
  return (t.controlled ? 4 : 0) + (t.allocation === "RANDOMIZED" ? 2 : 0) + (t.has_results ? 2 : 0) +
    (t.status === "ACTIVE_NOT_RECRUITING" ? -1 : 0) +  // a trial stopped early (TERMINATED) can still be the pivotal one
    (POPULATION_SUBSET.test(t.title + " " + t.official_title) ? -2 : 0) + (t.phases.includes("PHASE3") ? 1 : 0);
}
/** studies (CT.gov v2 "studies" array) -> {kept: [...ranked, best first], dropped: [{nct, title, why}]} */
export function rankTrials(studies) {
  const all = (studies || []).map((s) => ({ ...describe(s), study: s }));
  const dropped = []; const kept = [];
  for (const t of all) { const w = why_dropped(t); w ? dropped.push({ nct: t.nct, title: t.title, why: w }) : kept.push({ ...t, score: score(t) }); }
  kept.sort((a, b) => b.score - a.score || b.enrollment - a.enrollment);
  return { kept, dropped };
}
