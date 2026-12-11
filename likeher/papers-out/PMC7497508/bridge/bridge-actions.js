// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC7497508",
    "title": "Efficacy of teriparatide compared with risedronate on FRAX®-defined major osteoporotic fractures: results of the VERO clinical trial",
    "year": "2020",
    "licence": "https://creativecommons.org/licenses/by-nc/4.0/",
    "kind": "secondary",
    "doi": "10.1007/s00198-020-05463-4"
  },
  "text_sha256": "4404dfc41298af7a0ec1a9638d6a46d2813fdf6e9545353e7856587b95fee6f2",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT01709110",
      "acronym": "VERO",
      "label": "a paper from this trial's data (secondary analysis, 2020)",
      "rules": [
        {
          "id": "NCT01709110-r4",
          "dim": "age",
          "kind": "include",
          "field": "age",
          "op": ">",
          "value": 45,
          "unit": "years",
          "europepmc": {
            "pmcid": "PMC7497508",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC7497508/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "aged > 45 years",
          "exact": "aged > 45 years",
          "at": {
            "part": "section",
            "section_index": 7,
            "section": "Study design and participants",
            "start": 652,
            "end": 667
          }
        },
        {
          "id": "NCT01709110-r5",
          "dim": "kidney",
          "kind": "exclude",
          "field": "crcl",
          "op": "<",
          "value": 30,
          "unit": "mL/min",
          "europepmc": {
            "pmcid": "PMC7497508",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC7497508/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "calculated endogenous creatinine clearance of < 30 mL/min/m2",
          "exact": "calculated endogenous creatinine clearance of < 30 mL/min/m2",
          "at": {
            "part": "section",
            "section_index": 7,
            "section": "Study design and participants",
            "start": 1382,
            "end": 1442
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
