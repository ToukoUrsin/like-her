// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC10952937",
    "title": "Finerenone cardiovascular and kidney outcomes by age and sex: FIDELITY post hoc analysis of two phase 3, multicentre, double-blind trials",
    "year": "2024",
    "licence": "cc by-nc",
    "kind": "secondary",
    "doi": "10.1136/bmjopen-2023-076444"
  },
  "text_sha256": "56deb23e7be56689d78ef097a703106e5a1a674dc8179cbd417ca5e64a5df210",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT02540993",
      "acronym": "FIDELIO-DKD",
      "label": "a paper from this trial's data (secondary analysis, 2024)",
      "rules": [],
      "age_result": {
        "quote": "In this study, markers of kidney damage (eGFR decline and UACR) were reduced with finerenone in age subgroups; however, no benefit on kidney outcomes was observed in the ≥75 years age group.",
        "exact": "In this study, markers of kidney damage (eGFR decline and UACR) were reduced with finerenone in age subgroups; however, no benefit on kidney outcomes was observed in the ≥75 years age group.",
        "at": {
          "part": "section",
          "section_index": 23,
          "section": "Discussion",
          "start": 4401,
          "end": 4591
        },
        "note": "FIDELITY: pooled analysis of FIDELIO-DKD and FIGARO-DKD",
        "label": "a paper from this trial's data (secondary analysis, 2024)",
        "europepmc": {
          "pmcid": "PMC10952937",
          "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC10952937/fullTextXML",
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
