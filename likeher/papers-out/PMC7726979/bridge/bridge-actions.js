// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC7726979",
    "title": "Association of Different Estimates of Renal Function With Cardiovascular Mortality and Bleeding in Atrial Fibrillation",
    "year": "2020",
    "licence": "https://creativecommons.org/licenses/by-nc/4.0/",
    "kind": "secondary",
    "doi": "10.1161/jaha.120.017155"
  },
  "text_sha256": "e3d41c12f097dffef1dc4e7186601baccd5f5c262b4e066ef657b69c4b4a44b1",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT00412984",
      "acronym": "ARISTOTLE",
      "label": "a paper from this trial's data (secondary analysis, 2020)",
      "rules": [
        {
          "id": "NCT00412984-r2",
          "dim": "kidney",
          "kind": "exclude",
          "field": "creatinine",
          "op": ">",
          "value": 2.5,
          "unit": "mg/dL",
          "europepmc": {
            "pmcid": "PMC7726979",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC7726979/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "severe renal insufficiency (serum creatinine >2.5 mg/dL [221 μmol/L] or calculated creatinine clearance <25 mL/min by Cockroft-Gault)",
          "exact": "severe renal insufficiency (serum creatinine >2.5 mg/dL [221 µmol/L] or calculated creatinine clearance <25 mL/min by Cockroft‐Gault)",
          "at": {
            "part": "section",
            "section_index": 7,
            "section": "Patient Population",
            "start": 1060,
            "end": 1193
          }
        },
        {
          "id": "NCT00412984-r3",
          "dim": "kidney",
          "kind": "exclude",
          "field": "crcl",
          "op": "<",
          "value": 25,
          "unit": "mL/min",
          "europepmc": {
            "pmcid": "PMC7726979",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC7726979/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "severe renal insufficiency (serum creatinine >2.5 mg/dL [221 μmol/L] or calculated creatinine clearance <25 mL/min by Cockroft-Gault)",
          "exact": "severe renal insufficiency (serum creatinine >2.5 mg/dL [221 µmol/L] or calculated creatinine clearance <25 mL/min by Cockroft‐Gault)",
          "at": {
            "part": "section",
            "section_index": 7,
            "section": "Patient Population",
            "start": 1060,
            "end": 1193
          }
        },
        {
          "id": "NCT00412984-r4",
          "dim": "anticoagulant",
          "kind": "exclude",
          "field": "conditions",
          "op": "has",
          "value": "other_anticoag_indication",
          "europepmc": {
            "pmcid": "PMC7726979",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC7726979/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "conditions other than AF that required anticoagulation such as prosthetic heart valve",
          "exact": "conditions other than AF that required anticoagulation such as prosthetic heart valve",
          "at": {
            "part": "section",
            "section_index": 7,
            "section": "Patient Population",
            "start": 887,
            "end": 972
          }
        },
        {
          "id": "NCT00412984-r5",
          "dim": "antiplatelet",
          "kind": "exclude",
          "field": "meds",
          "op": "has",
          "value": "aspirin_high",
          "europepmc": {
            "pmcid": "PMC7726979",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC7726979/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "need for aspirin >165 mg/d or both aspirin and clopidogrel",
          "exact": "need for aspirin >165 mg/d or both aspirin and clopidogrel",
          "at": {
            "part": "section",
            "section_index": 7,
            "section": "Patient Population",
            "start": 996,
            "end": 1054
          }
        },
        {
          "id": "NCT00412984-r6",
          "dim": "antiplatelet",
          "kind": "exclude",
          "field": "meds",
          "op": "has",
          "value": "dual_antiplatelet",
          "europepmc": {
            "pmcid": "PMC7726979",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC7726979/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "need for aspirin >165 mg/d or both aspirin and clopidogrel",
          "exact": "need for aspirin >165 mg/d or both aspirin and clopidogrel",
          "at": {
            "part": "section",
            "section_index": 7,
            "section": "Patient Population",
            "start": 996,
            "end": 1054
          }
        },
        {
          "id": "NCT00412984-r7",
          "dim": "other",
          "kind": "exclude",
          "field": "conditions",
          "op": "has",
          "value": "recent_stroke",
          "within_days": 7,
          "plain": "took no one with a stroke in the last 7 days",
          "europepmc": {
            "pmcid": "PMC7726979",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC7726979/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "stroke within 7 days",
          "exact": "stroke within 7 days",
          "at": {
            "part": "section",
            "section_index": 7,
            "section": "Patient Population",
            "start": 974,
            "end": 994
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
