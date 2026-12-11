// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC9245817",
    "title": "Cardiovascular Events and Long‐Term Risk of Sudden Death Among Stabilized Patients After Acute Coronary Syndrome: Insights From IMPROVE‐IT",
    "year": "2022",
    "licence": "cc by-nc-nd",
    "kind": "secondary",
    "doi": "10.1161/jaha.121.022733"
  },
  "text_sha256": "65909a1c988be06d852b209ce61ee64a5b5ef4ba7c6c9ae3dd8c72322305e71c",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT00202878",
      "acronym": "IMPROVE-IT",
      "label": "a paper from this trial's data (secondary analysis, 2022)",
      "rules": [
        {
          "id": "NCT00202878-r4",
          "dim": "kidney",
          "kind": "exclude",
          "field": "conditions",
          "op": "has",
          "value": "dialysis",
          "europepmc": {
            "pmcid": "PMC9245817",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC9245817/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "receiving dialysis",
          "exact": "receiving dialysis",
          "at": {
            "part": "section",
            "section_index": 8,
            "section": "Data Source",
            "start": 1551,
            "end": 1569
          }
        },
        {
          "id": "NCT00202878-r5",
          "dim": "other",
          "kind": "exclude",
          "field": "event_qualitative",
          "op": "has",
          "value": "recent_stroke",
          "within_days": 1,
          "plain": "kept out some people who had a stroke or a mini-stroke (TIA) (its exact words are below)",
          "europepmc": {
            "pmcid": "PMC9245817",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC9245817/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "stroke or transient ischemic attack",
          "exact": "stroke or transient ischemic attack",
          "at": {
            "part": "section",
            "section_index": 8,
            "section": "Data Source",
            "start": 1272,
            "end": 1307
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
