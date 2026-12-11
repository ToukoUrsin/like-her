// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC6064581",
    "title": "Semaglutide s.c. Once-Weekly in Type 2 Diabetes: A Population Pharmacokinetic Analysis",
    "year": "2018",
    "licence": "https://creativecommons.org/licenses/by-nc/4.0/",
    "kind": "secondary",
    "doi": "10.1007/s13300-018-0458-5"
  },
  "text_sha256": "5d5b6d3f2b118ba0e1634531f2e8fe9429423b118992b8676264b3043d8dff4b",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT01720446",
      "acronym": "SUSTAIN-6",
      "label": "a paper from this trial's data (secondary analysis, 2018)",
      "rules": [
        {
          "id": "NCT01720446-r4",
          "dim": "age",
          "kind": "include",
          "field": "age",
          "op": ">=",
          "value": 18,
          "unit": "years",
          "europepmc": {
            "pmcid": "PMC6064581",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC6064581/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "an age ≥ 18 years",
          "exact": "an age ≥ 18 years",
          "at": {
            "part": "section",
            "section_index": 8,
            "section": "Data Sources for the Population Pharmacokinetic Model of Semaglutide",
            "start": 383,
            "end": 400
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
