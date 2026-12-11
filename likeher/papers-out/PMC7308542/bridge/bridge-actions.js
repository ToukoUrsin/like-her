// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC7308542",
    "title": "Effect of alirocumab on cardiovascular outcomes after acute coronary syndromes according to age: an ODYSSEY OUTCOMES trial analysis",
    "year": "2019",
    "licence": "cc by-nc",
    "kind": "secondary",
    "doi": "10.1093/eurheartj/ehz809"
  },
  "text_sha256": "5be22731ece29229f4e5bbe1cd8858475dcf577381b0a58ebcdd34f8305aaa02",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT01663402",
      "acronym": "ODYSSEY OUTCOMES",
      "label": "a paper from this trial's data (secondary analysis, 2019)",
      "rules": [],
      "age_result": {
        "quote": "consistent for MACE when dichotomizing at age 75 years (HR 0.85, 0.64–1.13 in ≥75 vs. 0.85, 0.78–0.93 in <75, Pinteraction = 0.19).",
        "exact": "consistent for MACE when dichotomizing at age 75 years (HR 0.85, 0.64–1.13 in ≥75 vs. 0.85, 0.78–0.93 in <75, Pinteraction = 0.19).",
        "at": {
          "part": "abstract",
          "section_index": null,
          "section": null,
          "start": 917,
          "end": 1048
        },
        "note": null,
        "label": "a paper from this trial's data (secondary analysis, 2019)",
        "europepmc": {
          "pmcid": "PMC7308542",
          "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC7308542/fullTextXML",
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
