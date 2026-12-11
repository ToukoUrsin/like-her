// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC12728728",
    "title": "Semaglutide and Hospitalizations in Patients With Obesity and Established Cardiovascular Disease",
    "year": "2025",
    "licence": "https://creativecommons.org/licenses/by-nc-nd/4.0/",
    "kind": "secondary",
    "doi": "10.1001/jamacardio.2025.4824"
  },
  "text_sha256": "384ca892ea4872289ad61d8e75fe65a98f4b8cc345b32e5c376959bd92453c92",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT03574597",
      "acronym": "SELECT",
      "label": "a paper from this trial's data (secondary analysis, 2025)",
      "rules": [
        {
          "id": "NCT03574597-r5",
          "dim": "kidney",
          "kind": "exclude",
          "field": "kidney_qualitative",
          "op": "has",
          "value": "severe",
          "europepmc": {
            "pmcid": "PMC12728728",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC12728728/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "presence of end-stage kidney disease",
          "exact": "presence of end-stage kidney disease",
          "at": {
            "part": "section",
            "section_index": 4,
            "section": "Study Design and Participants",
            "start": 871,
            "end": 907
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
