// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC4595742",
    "title": "Efficacy and safety of LCZ696 (sacubitril-valsartan) according to age: insights from PARADIGM-HF",
    "year": "2015",
    "licence": "http://creativecommons.org/licenses/by-nc/4.0/",
    "kind": "secondary",
    "doi": "10.1093/eurheartj/ehv330"
  },
  "text_sha256": "b7906d668af7e61032be5caecd705acf320f6b9dff09c5839a0a7d35ee9f8b93",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT01035255",
      "acronym": "PARADIGM-HF",
      "label": "a paper from this trial's data (secondary analysis, 2015)",
      "rules": [],
      "age_result": {
        "quote": "From a treatment perspective, the most important finding was that the benefit of LCZ696 over enalapril was consistent across the age categories studied, although in the analysis of age as a continuous variable there was some uncertainty about fatal outcomes in the most elderly patients because of the modest number of patients age 85 years or older (n = 121).",
        "exact": "From a treatment perspective, the most important finding was that the benefit of LCZ696 over enalapril was consistent across the age categories studied, although in the analysis of age as a continuous variable there was some uncertainty about fatal outcomes in the most elderly patients because of the modest number of patients age 85 years or older (n = 121).",
        "at": {
          "part": "section",
          "section_index": 20,
          "section": "Discussion",
          "start": 3051,
          "end": 3411
        },
        "note": null,
        "label": "a paper from this trial's data (secondary analysis, 2015)",
        "europepmc": {
          "pmcid": "PMC4595742",
          "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4595742/fullTextXML",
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
