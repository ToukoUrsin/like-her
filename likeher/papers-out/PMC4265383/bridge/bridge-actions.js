// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC4265383",
    "title": "Clinical characteristics and outcomes with rivaroxaban vs. warfarin in patients with non-valvular atrial fibrillation but underlying native mitral and aortic valve disease participating in the ROCKET AF trial",
    "year": "2014",
    "licence": "cc by-nc",
    "kind": "secondary",
    "doi": "10.1093/eurheartj/ehu305"
  },
  "text_sha256": "74fcf2ac90cb92c41b36e1cfa161420d9693c03e58872f9b8809d13561e5a490",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT00403767",
      "acronym": "ROCKET AF",
      "label": "a paper from this trial's data (secondary analysis, 2014)",
      "rules": [
        {
          "id": "NCT00403767-r2",
          "dim": "kidney",
          "kind": "exclude",
          "field": "crcl",
          "op": "<",
          "value": 30,
          "unit": "mL/min",
          "europepmc": {
            "pmcid": "PMC4265383",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4265383/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "severe renal insufficiency (creatinine clearance <30 mL/min)",
          "exact": "severe renal insufficiency (creatinine clearance <30 mL/min)",
          "at": {
            "part": "section",
            "section_index": 6,
            "section": "Definitions and endpoints",
            "start": 961,
            "end": 1021
          }
        },
        {
          "id": "NCT00403767-r3",
          "dim": "antiplatelet",
          "kind": "exclude",
          "field": "meds",
          "op": "has",
          "value": [
            "p2y12",
            "dual_antiplatelet"
          ],
          "plain": "took no one on blood-thinning or platelet drugs other than aspirin",
          "europepmc": {
            "pmcid": "PMC4265383",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4265383/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "concurrent antithrombotic drugs other than aspirin (≤100 mg/day as monotherapy was allowed)",
          "exact": "concurrent antithrombotic drugs other than aspirin (≤100 mg/day as monotherapy was allowed)",
          "at": {
            "part": "section",
            "section_index": 6,
            "section": "Definitions and endpoints",
            "start": 1155,
            "end": 1246
          }
        },
        {
          "id": "NCT00403767-r4",
          "dim": "antiplatelet",
          "kind": "exclude",
          "field": "meds",
          "op": "has",
          "value": "aspirin",
          "plain": "allowed aspirin up to 100 mg a day as the only platelet drug; her dose was not entered",
          "qualifier": "above 100 mg a day",
          "allowance": true,
          "europepmc": {
            "pmcid": "PMC4265383",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4265383/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "concurrent antithrombotic drugs other than aspirin (≤100 mg/day as monotherapy was allowed)",
          "exact": "concurrent antithrombotic drugs other than aspirin (≤100 mg/day as monotherapy was allowed)",
          "at": {
            "part": "section",
            "section_index": 6,
            "section": "Definitions and endpoints",
            "start": 1155,
            "end": 1246
          }
        },
        {
          "id": "NCT00403767-r5",
          "dim": "antiplatelet",
          "kind": "exclude",
          "field": "meds",
          "op": "has",
          "value": "aspirin_high",
          "plain": "allowed aspirin only up to 100 mg a day",
          "europepmc": {
            "pmcid": "PMC4265383",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4265383/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "concurrent antithrombotic drugs other than aspirin (≤100 mg/day as monotherapy was allowed)",
          "exact": "concurrent antithrombotic drugs other than aspirin (≤100 mg/day as monotherapy was allowed)",
          "at": {
            "part": "section",
            "section_index": 6,
            "section": "Definitions and endpoints",
            "start": 1155,
            "end": 1246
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
