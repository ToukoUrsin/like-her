// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC3901347",
    "title": "Atorvastatin 10 mg plus ezetimibe versus titration to atorvastatin 40 mg: attainment of European and Canadian guideline lipid targets in high-risk subjects ≥65 years",
    "year": "2014",
    "licence": "cc by",
    "kind": "secondary",
    "doi": "10.1186/1476-511x-13-13"
  },
  "text_sha256": "4d0cc21a5f1ca65e08fc9bc7ffb913f21fbb4c8e53a03c41046463828677827e",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT00418834",
      "acronym": "Ezetimibe with atorvastatin at 65 and older",
      "label": "a paper from this trial's data (secondary analysis, 2014)",
      "rules": [
        {
          "id": "NCT00418834-r2",
          "dim": "kidney",
          "kind": "exclude",
          "field": "creatinine",
          "op": ">=",
          "value": 2,
          "unit": "mg/dL",
          "europepmc": {
            "pmcid": "PMC3901347",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC3901347/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "impaired renal function (creatinine ≥2.0 mg/d or a history of nephrotic range proteinuria)",
          "exact": "impaired renal function (creatinine ≥2.0 mg/d or a history of nephrotic range proteinuria)",
          "at": {
            "part": "section",
            "section_index": 7,
            "section": "Subjects and therapy",
            "start": 1121,
            "end": 1211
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
