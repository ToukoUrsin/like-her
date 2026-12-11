// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC6625590",
    "title": "Quality of Life Impact of an Adjuvanted Recombinant Zoster Vaccine in Adults Aged 50 Years and Older",
    "year": "2018",
    "licence": "cc by-nc",
    "kind": "secondary",
    "doi": "10.1093/gerona/gly150"
  },
  "text_sha256": "a738cd146258522cdf434fde2916f5f00c44bd0414f0e8c54acd1663c5aca1da",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT01165229",
      "acronym": "ZOE-70",
      "label": "a paper from this trial's data (secondary analysis, 2018)",
      "rules": [],
      "age_result": {
        "quote": "The VE in reducing burden of illness was lower in patients aged 80 years and older (ie, 82.2%).",
        "exact": "The VE in reducing burden of illness was lower in patients aged 80 years and older (ie, 82.2%).",
        "at": {
          "part": "section",
          "section_index": 9,
          "section": "Overall VE",
          "start": 145,
          "end": 240
        },
        "note": "pooled ZOE-50 and ZOE-70",
        "label": "a paper from this trial's data (secondary analysis, 2018)",
        "europepmc": {
          "pmcid": "PMC6625590",
          "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC6625590/fullTextXML",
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
