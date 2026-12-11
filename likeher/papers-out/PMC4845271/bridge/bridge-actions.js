// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC4845271",
    "title": "Apixaban Reduces Hospitalizations in Patients With Venous Thromboembolism: An Analysis of the Apixaban for the Initial Management of Pulmonary Embolism and Deep‐Vein Thrombosis as First‐Line Therapy (AMPLIFY) Trial",
    "year": "2015",
    "licence": "https://creativecommons.org/licenses/by-nc/4.0/",
    "kind": "secondary",
    "doi": "10.1161/jaha.115.002340"
  },
  "text_sha256": "c9fb01411563220088057415eb1ae4b3b40e54da5b448e187cf9398e7bb6b356",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT00643201",
      "acronym": "AMPLIFY",
      "label": "a paper from this trial's data (secondary analysis, 2015)",
      "rules": [
        {
          "id": "NCT00643201-r3",
          "dim": "kidney",
          "kind": "exclude",
          "field": "creatinine",
          "op": ">",
          "value": 2.5,
          "unit": "mg/dL",
          "europepmc": {
            "pmcid": "PMC4845271",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4845271/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "serum creatinine >2.5 mg/dL",
          "exact": "serum creatinine >2.5 mg/dL",
          "at": {
            "part": "section",
            "section_index": 5,
            "section": "Study Population",
            "start": 1016,
            "end": 1043
          }
        },
        {
          "id": "NCT00643201-r5",
          "dim": "anticoagulant",
          "kind": "exclude",
          "field": "meds",
          "op": "has",
          "value": [
            "warfarin",
            "doac"
          ],
          "europepmc": {
            "pmcid": "PMC4845271",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4845271/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "an indication other than VTE for which long-term anticoagulation was planned",
          "exact": "an indication other than VTE for which long‐term anticoagulation was planned",
          "at": {
            "part": "section",
            "section_index": 5,
            "section": "Study Population",
            "start": 761,
            "end": 837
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
