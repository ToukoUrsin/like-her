// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC12332864",
    "title": "Abaloparatide effects on BMD in acetabular regions corresponding to DeLee and Charnley zones in women with postmenopausal osteoporosis",
    "year": "2025",
    "licence": "https://creativecommons.org/licenses/by/4.0/",
    "kind": "secondary",
    "doi": "10.1016/j.bonr.2025.101858"
  },
  "text_sha256": "8038b4873e69c1bb34d5a31c3f10edc017683e595f7ec57318cfff6b4285cf38",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT01343004",
      "acronym": "ACTIVE",
      "label": "a paper from this trial's data (secondary analysis, 2025)",
      "rules": [
        {
          "id": "NCT01343004-r4",
          "dim": "age",
          "kind": "include",
          "field": "age",
          "op": ">=",
          "value": 49,
          "unit": "years",
          "europepmc": {
            "pmcid": "PMC12332864",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC12332864/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "aged 49 to 86 years",
          "exact": "aged 49 to 86 years",
          "at": {
            "part": "section",
            "section_index": 7,
            "section": "Study design",
            "start": 232,
            "end": 251
          }
        },
        {
          "id": "NCT01343004-r5",
          "dim": "age",
          "kind": "include",
          "field": "age",
          "op": "<=",
          "value": 86,
          "unit": "years",
          "europepmc": {
            "pmcid": "PMC12332864",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC12332864/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "aged 49 to 86 years",
          "exact": "aged 49 to 86 years",
          "at": {
            "part": "section",
            "section_index": 7,
            "section": "Study design",
            "start": 232,
            "end": 251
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
