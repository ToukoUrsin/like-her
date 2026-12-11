// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC8189985",
    "title": "Efficacy, Safety, and Exposure of Apixaban in Patients with High Body Weight or Obesity and Venous Thromboembolism: Insights from AMPLIFY",
    "year": "2021",
    "licence": "cc by-nc",
    "kind": "secondary",
    "doi": "10.1007/s12325-021-01716-8"
  },
  "text_sha256": "56af13032355bd3f3ce5f9d9c5704d4b035d8be7f6cb2bf6d96e0002e82a44a4",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT00643201",
      "acronym": "AMPLIFY",
      "label": "a paper from this trial's data (secondary analysis, 2021)",
      "rules": [
        {
          "id": "NCT00643201-r6",
          "dim": "antiplatelet",
          "kind": "exclude",
          "field": "meds",
          "op": "has",
          "value": "dual_antiplatelet",
          "europepmc": {
            "pmcid": "PMC8189985",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC8189985/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "dual antiplatelet therapy",
          "exact": "dual antiplatelet therapy",
          "at": {
            "part": "section",
            "section_index": 8,
            "section": "Study Design and Population",
            "start": 899,
            "end": 924
          }
        },
        {
          "id": "NCT00643201-r7",
          "dim": "antiplatelet",
          "kind": "exclude",
          "field": "meds",
          "op": "has",
          "value": "aspirin_high",
          "europepmc": {
            "pmcid": "PMC8189985",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC8189985/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "treatment with aspirin at a dosage of more than 165 mg daily",
          "exact": "treatment with aspirin at a dosage of more than 165 mg daily",
          "at": {
            "part": "section",
            "section_index": 8,
            "section": "Study Design and Population",
            "start": 926,
            "end": 986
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
