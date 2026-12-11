// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC10463803",
    "title": "Effect of semaglutide on major adverse cardiovascular events by baseline kidney parameters in participants with type 2 diabetes and at high risk of cardiovascular disease: SUSTAIN 6 and PIONEER 6 post hoc pooled analysis",
    "year": "2023",
    "licence": "cc by",
    "kind": "secondary",
    "doi": "10.1186/s12933-023-01949-7"
  },
  "text_sha256": "fe173eb0359a6e283258f848705d6a0f6a1258e6e267e2d05828c9f32e3da2b6",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT01720446",
      "acronym": "SUSTAIN-6",
      "label": "a paper from this trial's data (secondary analysis, 2023)",
      "rules": [
        {
          "id": "NCT01720446-r5",
          "dim": "kidney",
          "kind": "exclude",
          "field": "conditions",
          "op": "has",
          "value": "dialysis",
          "europepmc": {
            "pmcid": "PMC10463803",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC10463803/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "long-term or intermittent haemodialysis or peritoneal dialysis",
          "exact": "long-term or intermittent haemodialysis or peritoneal dialysis",
          "at": {
            "part": "section",
            "section_index": 7,
            "section": "Trial designs and participants",
            "start": 750,
            "end": 812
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
