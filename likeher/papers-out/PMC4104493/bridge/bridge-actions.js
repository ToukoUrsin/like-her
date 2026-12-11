// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC4104493",
    "title": "Efficacy and safety of apixaban compared with warfarin according to age for stroke prevention in atrial fibrillation: observations from the ARISTOTLE trial",
    "year": "2014",
    "licence": "http://creativecommons.org/licenses/by-nc/3.0/",
    "kind": "secondary",
    "doi": "10.1093/eurheartj/ehu046"
  },
  "text_sha256": "a285f619e7b093b3488b783e34dd3fa3d28dbf53b1169649e3ea9ee90c84c678",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT00412984",
      "acronym": "ARISTOTLE",
      "label": "a paper from this trial's data (secondary analysis, 2014)",
      "rules": [],
      "age_result": {
        "quote": "Results were also consistent for the 13% of patients ≥80 years.",
        "exact": "Results were also consistent for the 13% of patients ≥80 years.",
        "at": {
          "part": "abstract",
          "section_index": null,
          "section": null,
          "start": 1099,
          "end": 1162
        },
        "note": null,
        "label": "a paper from this trial's data (secondary analysis, 2014)",
        "europepmc": {
          "pmcid": "PMC4104493",
          "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4104493/fullTextXML",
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
