// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC11252526",
    "title": "Effect of Qualifying Atherosclerotic Cardiovascular Disease Diagnosis Proximity on Cardiovascular Risk and Benefit of Empagliflozin in the EMPA-REG OUTCOME Trial",
    "year": "2024",
    "licence": "https://creativecommons.org/licenses/by/4.0/",
    "kind": "secondary",
    "doi": "10.1016/j.cjco.2024.01.013"
  },
  "text_sha256": "978a0c5b88adbb7c43571f8ca5de015a41f2c8b0abc781d860cdf7b358111bbc",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT01131676",
      "acronym": "EMPA-REG OUTCOME",
      "label": "a paper from this trial's data (secondary analysis, 2024)",
      "rules": [
        {
          "id": "NCT01131676-r5",
          "dim": "kidney",
          "kind": "include",
          "field": "egfr",
          "op": ">=",
          "value": 30,
          "unit": "mL/min/1.73m2",
          "europepmc": {
            "pmcid": "PMC11252526",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC11252526/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "an estimated glomerular filtration rate (eGFR) according to the Modification of Diet in Renal Disease formula of ≥ 30 mL/min per 1.73 m2",
          "exact": "an estimated glomerular filtration rate (eGFR) according to the Modification of Diet in Renal Disease formula of ≥ 30 mL/min per 1.73 m2",
          "at": {
            "part": "section",
            "section_index": 7,
            "section": "Participants",
            "start": 380,
            "end": 516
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
