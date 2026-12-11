// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC12053352",
    "title": "Benefit–Risk Assessment of Rivaroxaban in Older Patients With Nonvalvular Atrial Fibrillation or Venous Thromboembolism",
    "year": "2025",
    "licence": "https://creativecommons.org/licenses/by-nc/4.0/",
    "kind": "secondary",
    "doi": "10.1007/s40266-025-01192-7"
  },
  "text_sha256": "e739048d8773fd56f2e391f80cbd277a48743dd360ddf045ea722b37820cff11",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT00403767",
      "acronym": "ROCKET AF",
      "label": "a paper from this trial's data (secondary analysis, 2025)",
      "rules": [],
      "age_result": {
        "quote": "In ROCKET-AF, rate differences in the composite NCB outcome (vascular death, stroke, myocardial infarction, fatal bleeding, critical organ bleeding, and non-CNS systemic embolism) favored rivaroxaban overall and by age < 65, 65–75, and > 75 years (−84, −25, −61, and −150 cases per 10,000 patient-years, respectively).",
        "exact": "In ROCKET-AF, rate differences in the composite NCB outcome (vascular death, stroke, myocardial infarction, fatal bleeding, critical organ bleeding, and non-CNS systemic embolism) favored rivaroxaban overall and by age < 65, 65–75, and > 75 years (−84, −25, −61, and −150 cases per 10,000 patient-years, respectively).",
        "at": {
          "part": "abstract",
          "section_index": null,
          "section": null,
          "start": 949,
          "end": 1267
        },
        "note": "benefit-risk analysis of ROCKET AF data by age",
        "label": "a paper from this trial's data (secondary analysis, 2025)",
        "europepmc": {
          "pmcid": "PMC12053352",
          "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC12053352/fullTextXML",
          "verified": true,
          "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
          "checked_at": "2026-12-11T14:08:17Z"
        }
      }
    },
    {
      "nct": "NCT00440193",
      "acronym": "EINSTEIN-DVT",
      "label": "a paper from this trial's data (secondary analysis, 2025)",
      "rules": [],
      "age_result": {
        "quote": "The risk difference increased with age from −4 (−82, 74) events in patients aged < 65 years, to −40 (−170, 89) events in patients aged 65–75 years, and up to −164 (−359, 31) events in patients aged > 75 years.",
        "exact": "The risk difference increased with age from −4 (−82, 74) events in patients aged < 65 years, to −40 (−170, 89) events in patients aged 65–75 years, and up to −164 (−359, 31) events in patients aged > 75 years.",
        "at": {
          "part": "section",
          "section_index": 11,
          "section": "Treatment of VTE",
          "start": 504,
          "end": 713
        },
        "note": "pooled EINSTEIN DVT and EINSTEIN PE, recurrent VTE",
        "label": "a paper from this trial's data (secondary analysis, 2025)",
        "europepmc": {
          "pmcid": "PMC12053352",
          "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC12053352/fullTextXML",
          "verified": true,
          "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
          "checked_at": "2026-12-11T14:08:17Z"
        }
      }
    }
  ]
};
export function registerActions(actions) {
  // get_eligibility_rules, get_age_result, list_trials: answered from the inlined rules.json, no model, no further request.
  registerRulesActions(actions, new URL("../", import.meta.url).href, "bridge", ["*"], RULES);
  actions.register(findPassagesAction(new URL("../", import.meta.url).href, "bridge", ["*"]));
}
