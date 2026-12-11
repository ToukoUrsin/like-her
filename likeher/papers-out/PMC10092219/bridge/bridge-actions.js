// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC10092219",
    "title": "Effects of empagliflozin on cardiovascular and renal outcomes in heart failure with reduced ejection fraction according to age: a secondary analysis of EMPEROR‐Reduced",
    "year": "2022",
    "licence": "cc by-nc",
    "kind": "secondary",
    "doi": "10.1002/ejhf.2707"
  },
  "text_sha256": "3c5ab319653af450d13b449166a4ce3a5c23d7988bc41c684f755c307fff0e69",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT03057977",
      "acronym": "EMPEROR-Reduced",
      "label": "a paper from this trial's data (secondary analysis, 2022)",
      "rules": [],
      "age_result": {
        "quote": "Compared with placebo, empagliflozin reduced the primary endpoint consistently across the three age groups (hazard ratio 0.71 [95% confidence interval 0.57–0.89] for <65 years, 0.72 [0.57–0.93] for 65–74 years, 0.86 [0.67–1.10] for ≥75 years, interaction p‐trend test = 0.24).",
        "exact": "Compared with placebo, empagliflozin reduced the primary endpoint consistently across the three age groups (hazard ratio 0.71 [95% confidence interval 0.57–0.89] for <65 years, 0.72 [0.57–0.93] for 65–74 years, 0.86 [0.67–1.10] for ≥75 years, interaction p‐trend test = 0.24).",
        "at": {
          "part": "abstract",
          "section_index": null,
          "section": null,
          "start": 960,
          "end": 1236
        },
        "note": null,
        "label": "a paper from this trial's data (secondary analysis, 2022)",
        "europepmc": {
          "pmcid": "PMC10092219",
          "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC10092219/fullTextXML",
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
