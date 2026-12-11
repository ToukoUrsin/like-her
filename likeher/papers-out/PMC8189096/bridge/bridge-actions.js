// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC8189096",
    "title": "The adjuvanted recombinant zoster vaccine is efficacious and safe in Asian adults ≥ 50 years of age: a sub-cohort analysis of the ZOE-50 and ZOE-70 randomized trials",
    "year": "2021",
    "licence": "cc by",
    "kind": "secondary",
    "doi": "10.1080/21645515.2020.1859321"
  },
  "text_sha256": "f9169787e5837b02ba39dab0c6579099328be92b1288de4f733f07e6b23f02d9",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT01165229",
      "acronym": "ZOE-70",
      "label": "a paper from this trial's data (secondary analysis, 2021)",
      "rules": [
        {
          "id": "NCT01165229-r2",
          "dim": "age",
          "kind": "include",
          "field": "age",
          "op": ">=",
          "value": 50,
          "unit": "years",
          "europepmc": {
            "pmcid": "PMC8189096",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC8189096/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "Adults aged ≥50 years",
          "exact": "Adults aged ≥50 years",
          "at": {
            "part": "section",
            "section_index": 2,
            "section": "Study design and participants",
            "start": 415,
            "end": 436
          }
        }
      ],
      "age_result": null
    }
  ]
};
export function registerActions(actions) {
  // get_eligibility_rules, get_age_result, list_trials: answered from the inlined rules.json, no model, no further request.
  registerRulesActions(actions, new URL("../", import.meta.url).href, "bridge", ["*"], RULES);
  actions.register(findPassagesAction(new URL("../", import.meta.url).href, "bridge", ["*"]));
}
