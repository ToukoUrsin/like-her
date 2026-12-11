// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC7823314",
    "title": "Denosumab Safety and Efficacy Among Participants in the FREEDOM Extension Study With Mild to Moderate Chronic Kidney Disease",
    "year": "2021",
    "licence": "https://creativecommons.org/licenses/by-nc-nd/4.0/",
    "kind": "secondary",
    "doi": "10.1210/clinem/dgaa851"
  },
  "text_sha256": "489774adf3d011b8e5eb584849e06e43c760a2c0d5efbc04bd756132db6d9129",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT00089791",
      "acronym": "FREEDOM",
      "label": "a paper from this trial's data (secondary analysis, 2020)",
      "rules": [
        {
          "id": "NCT00089791-r4",
          "dim": "kidney",
          "kind": "exclude",
          "field": "conditions",
          "op": "has",
          "value": "dialysis",
          "europepmc": {
            "pmcid": "PMC7823314",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC7823314/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "CKD requiring dialysis",
          "exact": "CKD requiring dialysis",
          "at": {
            "part": "section",
            "section_index": 13,
            "section": "Discussion",
            "start": 7440,
            "end": 7462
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
