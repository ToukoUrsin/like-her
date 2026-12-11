// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC3117310",
    "title": "Ticagrelor versus clopidogrel in patients with acute coronary syndromes intended for non-invasive management: substudy from prospective randomised PLATelet inhibition and patient Outcomes (PLATO) trial",
    "year": "2011",
    "licence": "cc by-nc",
    "kind": "secondary",
    "doi": "10.1136/bmj.d3527"
  },
  "text_sha256": "69677ab84366e0a942f64e14134ea36c175e72a78785ea630832b7cc1621dfbd",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT00391872",
      "acronym": "PLATO",
      "label": "a paper from this trial's data (secondary analysis, 2011)",
      "rules": [
        {
          "id": "NCT00391872-r4",
          "dim": "kidney",
          "kind": "exclude",
          "field": "conditions",
          "op": "has",
          "value": "dialysis",
          "europepmc": {
            "pmcid": "PMC3117310",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC3117310/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "need for dialysis",
          "exact": "need for dialysis",
          "at": {
            "part": "section",
            "section_index": 2,
            "section": "Design overview",
            "start": 1241,
            "end": 1258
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
