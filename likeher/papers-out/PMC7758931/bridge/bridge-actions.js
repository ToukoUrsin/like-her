// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC7758931",
    "title": "Clinical outcomes in patients with atrial fibrillation and frailty: insights from the ENGAGE AF-TIMI 48 trial",
    "year": "2020",
    "licence": "cc by",
    "kind": "secondary",
    "doi": "10.1186/s12916-020-01870-w"
  },
  "text_sha256": "8a4969791facb57292f86084aab6161ee0d367d0eb8cdee9d1318cd1ccbb2de6",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT00781391",
      "acronym": "ENGAGE AF-TIMI 48",
      "label": "a paper from this trial's data (secondary analysis, 2020)",
      "rules": [
        {
          "id": "NCT00781391-r3",
          "dim": "anticoagulant",
          "kind": "exclude",
          "field": "conditions",
          "op": "has",
          "value": "other_anticoag_indication",
          "europepmc": {
            "pmcid": "PMC7758931",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC7758931/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "other indications for anticoagulation therapy",
          "exact": "other indications for anticoagulation therapy",
          "at": {
            "part": "section",
            "section_index": 9,
            "section": "Participants",
            "start": 711,
            "end": 756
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
