// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC4889207",
    "title": "Efficacy and Safety of Edoxaban in Elderly Patients With Atrial Fibrillation in the ENGAGE AF–TIMI 48 Trial",
    "year": "2016",
    "licence": "https://creativecommons.org/licenses/by-nc-nd/4.0/",
    "kind": "secondary",
    "doi": "10.1161/jaha.116.003432"
  },
  "text_sha256": "c145214bb6142167f7925088395dad1fc5b0e19db729f09689b1f467dd5eb823",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT00781391",
      "acronym": "ENGAGE AF-TIMI 48",
      "label": "a paper from this trial's data (secondary analysis, 2016)",
      "rules": [
        {
          "id": "NCT00781391-r2",
          "dim": "kidney",
          "kind": "exclude",
          "field": "crcl",
          "op": "<",
          "value": 30,
          "unit": "mL/min",
          "europepmc": {
            "pmcid": "PMC4889207",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4889207/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "an estimated creatinine clearance (CrCl) <30 mL/min",
          "exact": "an estimated creatinine clearance (CrCl) <30 mL/min",
          "at": {
            "part": "section",
            "section_index": 5,
            "section": "Study Design and Study Population",
            "start": 804,
            "end": 855
          }
        },
        {
          "id": "NCT00781391-r4",
          "dim": "antiplatelet",
          "kind": "exclude",
          "field": "meds",
          "op": "has",
          "value": "dual_antiplatelet",
          "europepmc": {
            "pmcid": "PMC4889207",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4889207/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "need for dual antiplatelet therapy",
          "exact": "need for dual antiplatelet therapy",
          "at": {
            "part": "section",
            "section_index": 5,
            "section": "Study Design and Study Population",
            "start": 1181,
            "end": 1215
          }
        },
        {
          "id": "NCT00781391-r5",
          "dim": "other",
          "kind": "exclude",
          "field": "event_qualitative",
          "op": "has",
          "value": "recent_acs",
          "within_days": 30,
          "europepmc": {
            "pmcid": "PMC4889207",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4889207/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "acute coronary syndrome, stroke, or revascularization procedure within 30 days prior to enrollment",
          "exact": "acute coronary syndrome, stroke, or revascularization procedure within 30 days prior to enrollment",
          "at": {
            "part": "section",
            "section_index": 5,
            "section": "Study Design and Study Population",
            "start": 1224,
            "end": 1322
          }
        },
        {
          "id": "NCT00781391-r6",
          "dim": "other",
          "kind": "exclude",
          "field": "conditions",
          "op": "has",
          "value": "recent_stroke",
          "within_days": 30,
          "europepmc": {
            "pmcid": "PMC4889207",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4889207/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "acute coronary syndrome, stroke, or revascularization procedure within 30 days prior to enrollment",
          "exact": "acute coronary syndrome, stroke, or revascularization procedure within 30 days prior to enrollment",
          "at": {
            "part": "section",
            "section_index": 5,
            "section": "Study Design and Study Population",
            "start": 1224,
            "end": 1322
          }
        }
      ],
      "age_result": {
        "quote": "In the elderly (≥75 years), the rates of stroke/systemic embolic event were similar with edoxaban versus warfarin (hazard ratio 0.83 [0.66–1.04]), while major bleeding was significantly reduced with edoxaban (hazard ratio 0.83 [0.70–0.99]).",
        "exact": "In the elderly (≥75 years), the rates of stroke/systemic embolic event were similar with edoxaban versus warfarin (hazard ratio 0.83 [0.66–1.04]), while major bleeding was significantly reduced with edoxaban (hazard ratio 0.83 [0.70–0.99]).",
        "at": {
          "part": "abstract",
          "section_index": null,
          "section": null,
          "start": 982,
          "end": 1222
        },
        "note": null,
        "label": "a paper from this trial's data (secondary analysis, 2016)",
        "europepmc": {
          "pmcid": "PMC4889207",
          "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4889207/fullTextXML",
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
