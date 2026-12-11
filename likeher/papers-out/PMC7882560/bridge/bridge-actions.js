// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC7882560",
    "title": "Efficacy and Safety of Once-Daily Vibegron for Treatment of Overactive Bladder in Patients Aged ≥65 and ≥75 Years: Subpopulation Analysis from the EMPOWUR Randomized, International, Phase III Study",
    "year": "2021",
    "licence": "cc by-nc",
    "kind": "secondary",
    "doi": "10.1007/s40266-020-00829-z"
  },
  "text_sha256": "1445714c4ff3e39bfc3f0941bac863f0ba0e30be202b7578094faaeb1b0fa8ef",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT03492281",
      "acronym": "EMPOWUR",
      "label": "a paper from this trial's data (secondary analysis, 2021)",
      "rules": [],
      "age_result": {
        "quote": "Statistically significant benefits with vibegron versus placebo were seen in patients aged ≥ 65 and ≥ 75 years in the coprimary endpoints of change in frequency of micturition and UUI episodes and in the key secondary endpoint of urgency episodes.",
        "exact": "Statistically significant benefits with vibegron versus placebo were seen in patients aged ≥ 65 and ≥ 75 years in the coprimary endpoints of change in frequency of micturition and UUI episodes and in the key secondary endpoint of urgency episodes.",
        "at": {
          "part": "section",
          "section_index": 14,
          "section": "Discussion",
          "start": 149,
          "end": 396
        },
        "note": null,
        "label": "a paper from this trial's data (secondary analysis, 2021)",
        "europepmc": {
          "pmcid": "PMC7882560",
          "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC7882560/fullTextXML",
          "verified": true,
          "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
          "checked_at": "2026-12-11T14:08:17Z"
        }
      }
    }
  ]
};
export function registerActions(actions) {
  // get_eligibility_rules, get_age_result, list_trials: answered from the inlined rules.json, no model, no further request.
  registerRulesActions(actions, new URL("../", import.meta.url).href, "bridge", ["*"], RULES);
  actions.register(findPassagesAction(new URL("../", import.meta.url).href, "bridge", ["*"]));
}
