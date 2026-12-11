// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC11074069",
    "title": "Effects of Dapagliflozin in Chronic Kidney Disease Across the Spectrum of Age and by Sex",
    "year": "2023",
    "licence": "https://creativecommons.org/licenses/by/4.0/",
    "kind": "secondary",
    "doi": "10.1007/s11606-023-08397-9"
  },
  "text_sha256": "17ccfeec1818b42ef5126418c0c8b26084ff27cbaefc1d0dad26ddb8541e9377",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT03036150",
      "acronym": "DAPA-CKD",
      "label": "a paper from this trial's data (secondary analysis, 2023)",
      "rules": [],
      "age_result": {
        "quote": "Absolute risk of kidney composite endpoint was highest in patients < 50 years (10.7 and 6.2 per 100 patient-years in the placebo and dapagliflozin groups, respectively) and lowest in patients ≥ 80 years (3.0 and 1.2 per 100 patient-years in the placebo and dapagliflozin groups, respectively).",
        "exact": "Absolute risk of kidney composite endpoint was highest in patients < 50 years (10.7 and 6.2 per 100 patient-years in the placebo and dapagliflozin groups, respectively) and lowest in patients ≥ 80 years (3.0 and 1.2 per 100 patient-years in the placebo and dapagliflozin groups, respectively).",
        "at": {
          "part": "abstract",
          "section_index": null,
          "section": null,
          "start": 1313,
          "end": 1606
        },
        "note": null,
        "label": "a paper from this trial's data (secondary analysis, 2023)",
        "europepmc": {
          "pmcid": "PMC11074069",
          "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC11074069/fullTextXML",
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
