// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC1769508",
    "title": "Fracture risk and the use of a diuretic (indapamide sr) ± perindopril: a substudy of the Hypertension in the Very Elderly Trial (HYVET)",
    "year": "2006",
    "licence": "cc by",
    "kind": "secondary",
    "doi": "10.1186/1745-6215-7-33"
  },
  "text_sha256": "c7214a1a3e553480b1a13a3a0ce6dca6758bdd2e90c39177fe80fa71022c6b70",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT00122811",
      "acronym": "HYVET",
      "label": "a paper from this trial's data (secondary analysis, 2006)",
      "rules": [
        {
          "id": "NCT00122811-r4",
          "dim": "age",
          "kind": "include",
          "field": "age",
          "op": ">",
          "value": 80,
          "unit": "years",
          "europepmc": {
            "pmcid": "PMC1769508",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC1769508/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "Patients must be over the age of 80",
          "exact": "Patients must be over the age of 80",
          "at": {
            "part": "section",
            "section_index": 5,
            "section": "Brief overview of the HYVET main trial protocol",
            "start": 162,
            "end": 197
          }
        },
        {
          "id": "NCT00122811-r5",
          "dim": "kidney",
          "kind": "exclude",
          "field": "kidney_qualitative",
          "op": "has",
          "value": "severe",
          "plain": "took only people with no sign of kidney failure (it gives no number)",
          "europepmc": {
            "pmcid": "PMC1769508",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC1769508/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "no evidence of renal failure",
          "exact": "no evidence of renal failure",
          "at": {
            "part": "section",
            "section_index": 5,
            "section": "Brief overview of the HYVET main trial protocol",
            "start": 253,
            "end": 281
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
