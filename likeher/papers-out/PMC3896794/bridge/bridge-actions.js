// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC3896794",
    "title": "Rivaroxaban for the treatment of symptomatic deep-vein thrombosis and pulmonary embolism in Chinese patients: a subgroup analysis of the EINSTEIN DVT and PE studies",
    "year": "2013",
    "licence": "cc by",
    "kind": "secondary",
    "doi": "10.1186/1477-9560-11-25"
  },
  "text_sha256": "4f3542fa252579066a4f9a77100a3093aef948aa3bf9acafde4ea85a01e11c6a",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT00440193",
      "acronym": "EINSTEIN-DVT",
      "label": "a paper from this trial's data (secondary analysis, 2013)",
      "rules": [
        {
          "id": "NCT00440193-r3",
          "dim": "kidney",
          "kind": "exclude",
          "field": "crcl",
          "op": "<",
          "value": 30,
          "unit": "mL/min",
          "europepmc": {
            "pmcid": "PMC3896794",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC3896794/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "creatinine clearance (CrCl) <30 mL/min",
          "exact": "creatinine clearance (CrCl) <30 mL/min",
          "at": {
            "part": "section",
            "section_index": 6,
            "section": "Study design",
            "start": 888,
            "end": 926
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
