// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC4580720",
    "title": "Direct Oral Anticoagulants for the Prevention of Stroke in Patients with Nonvalvular Atrial Fibrillation: Understanding Differences and Similarities",
    "year": "2015",
    "licence": "https://creativecommons.org/licenses/by-nc/4.0/",
    "kind": "review",
    "doi": "10.1007/s40265-015-0452-4"
  },
  "text_sha256": "7b5fd3065892fd279064dd0a33d7371f519e9356e2049c0ea5e44b2ac07a6571",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT00403767",
      "acronym": "ROCKET AF",
      "label": "a review of the four trials (Drugs, 2015), not a ROCKET AF paper",
      "rules": [
        {
          "id": "NCT00403767-r7",
          "dim": "event",
          "kind": "exclude",
          "field": "conditions",
          "op": "has",
          "value": "recent_stroke",
          "within_days": 14,
          "plain": "took no one with a stroke in the last 14 days",
          "europepmc": {
            "pmcid": "PMC4580720",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4580720/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "Patients were ineligible if they had experienced a recent stroke (within 14 days in RE-LY or ROCKET AF; 7 days in ARISTOTLE; 30 days in ENGAGE AF)",
          "exact": "Patients were ineligible if they had experienced a recent stroke (within 14 days in RE-LY or ROCKET AF; 7 days in ARISTOTLE; 30 days in ENGAGE AF)",
          "at": {
            "part": "section",
            "section_index": 4,
            "section": "Study Design",
            "start": 3054,
            "end": 3200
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
