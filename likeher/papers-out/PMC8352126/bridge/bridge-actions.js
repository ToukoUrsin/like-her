// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC8352126",
    "title": "Prospective Evaluation of Malignancy in 17,708 Patients Randomized to Ezetimibe Versus Placebo",
    "year": "2020",
    "licence": "cc by-nc-nd",
    "kind": "secondary",
    "doi": "10.1016/j.jaccao.2020.07.008"
  },
  "text_sha256": "46124859e3b581dfce5d446385a9bcd5f98dce757d76f69ca6ba7cc820e0fd62",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT00202878",
      "acronym": "IMPROVE-IT",
      "label": "a paper from this trial's data (secondary analysis, 2020)",
      "rules": [
        {
          "id": "NCT00202878-r2",
          "dim": "age",
          "kind": "include",
          "field": "age",
          "op": ">=",
          "value": 50,
          "unit": "years",
          "europepmc": {
            "pmcid": "PMC8352126",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC8352126/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "age ≥50 years",
          "exact": "age ≥50 years",
          "at": {
            "part": "section",
            "section_index": 6,
            "section": "Study population",
            "start": 490,
            "end": 503
          }
        },
        {
          "id": "NCT00202878-r3",
          "dim": "kidney",
          "kind": "exclude",
          "field": "crcl",
          "op": "<",
          "value": 30,
          "unit": "mL/min",
          "europepmc": {
            "pmcid": "PMC8352126",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC8352126/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "creatinine clearance <30 ml/min",
          "exact": "creatinine clearance <30 ml/min",
          "at": {
            "part": "section",
            "section_index": 6,
            "section": "Study population",
            "start": 1418,
            "end": 1449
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
