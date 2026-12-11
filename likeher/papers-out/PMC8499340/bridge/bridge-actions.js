// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC8499340",
    "title": "Glycemic efficacy and safety of the SGLT2 inhibitor ertugliflozin in patients with type 2 diabetes and stage 3 chronic kidney disease: an analysis from the VERTIS CV randomized trial",
    "year": "2021",
    "licence": "https://creativecommons.org/licenses/by-nc/4.0/",
    "kind": "secondary",
    "doi": "10.1136/bmjdrc-2021-002484"
  },
  "text_sha256": "8ee53a6925b7a59eb62af3f136a8e463dad81fdc2dfb2c2705ac8a204da5fcd6",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT01986881",
      "acronym": "VERTIS CV",
      "label": "a paper from this trial's data (secondary analysis, 2021)",
      "rules": [
        {
          "id": "NCT01986881-r4",
          "dim": "kidney",
          "kind": "exclude",
          "field": "egfr",
          "op": "<",
          "value": 30,
          "unit": "mL/min/1.73m2",
          "europepmc": {
            "pmcid": "PMC8499340",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC8499340/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "eGFR <30 mL/min/1.73 m2",
          "exact": "eGFR <30 mL/min/1.73 m2",
          "at": {
            "part": "section",
            "section_index": 10,
            "section": "Patient population",
            "start": 372,
            "end": 395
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
