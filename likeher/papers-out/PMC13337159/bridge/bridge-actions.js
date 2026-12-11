// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC13337159",
    "title": "Inclisiran in Patients with CKD",
    "year": "2026",
    "licence": "cc by",
    "kind": "secondary",
    "doi": "10.1681/asn.0000001006"
  },
  "text_sha256": "acae56262118189638385f9c750897755b22abcf80b3773ceba42df67ee5ab80",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT03399370",
      "acronym": "ORION-10",
      "label": "a paper from this trial's data (secondary analysis, 2026)",
      "rules": [
        {
          "id": "NCT03399370-r3",
          "dim": "kidney",
          "kind": "exclude",
          "field": "conditions",
          "op": "has",
          "value": "dialysis",
          "europepmc": {
            "pmcid": "PMC13337159",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC13337159/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "the protocol was later amended to remove the eGFR criterion and to instead require no current or planned dialysis or kidney transplantation",
          "exact": "the protocol was later amended to remove the eGFR criterion and to instead require no current or planned dialysis or kidney transplantation",
          "at": {
            "part": "section",
            "section_index": 7,
            "section": "Study Design and Participants",
            "start": 1215,
            "end": 1354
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
