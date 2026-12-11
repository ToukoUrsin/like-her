// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC9008564",
    "title": "Effect of 15-mg Edoxaban on Clinical Outcomes in 3 Age Strata in Older Patients With Atrial Fibrillation",
    "year": "2022",
    "licence": "https://creativecommons.org/licenses/by-nc-nd/4.0/",
    "kind": "secondary",
    "doi": "10.1001/jamacardio.2022.0480"
  },
  "text_sha256": "d9066e6d8a3027bd755199019d7c87d8d2707f68bdccae1ae548302362f64255",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT02801669",
      "acronym": "ELDERCARE-AF",
      "label": "a paper from this trial's data (secondary analysis, 2022)",
      "rules": [],
      "age_result": {
        "quote": "15-mg edoxaban reduced the incidence of stroke or systemic embolism compared with placebo consistently across the 3 age strata",
        "exact": "15-mg edoxaban reduced the incidence of stroke or systemic embolism compared with placebo consistently across the 3 age strata",
        "at": {
          "part": "section",
          "section_index": 13,
          "section": "Discussion",
          "start": 223,
          "end": 349
        },
        "note": "whole trial was 80+",
        "label": "a paper from this trial's data (secondary analysis, 2022)",
        "europepmc": {
          "pmcid": "PMC9008564",
          "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC9008564/fullTextXML",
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
