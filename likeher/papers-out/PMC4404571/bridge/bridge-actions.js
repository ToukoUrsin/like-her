// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC4404571",
    "title": "No evidence that frailty modifies the positive impact of antihypertensive treatment in very elderly people: an investigation of the impact of frailty upon treatment effect in the HYpertension in the Very Elderly Trial (HYVET) study, a double-blind, placebo-controlled study of antihypertensives in people with hypertension aged 80 and over",
    "year": "2015",
    "licence": "https://creativecommons.org/licenses/by/4.0/",
    "kind": "secondary",
    "doi": "10.1186/s12916-015-0328-1"
  },
  "text_sha256": "68b06395169878a16a332f070237a4d1513b4472ab2f396ae871dc9193d2680d",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT00122811",
      "acronym": "HYVET",
      "label": "a paper from this trial's data (secondary analysis, 2015)",
      "rules": [],
      "age_result": {
        "quote": "The HYpertension in the Very Elderly Trial (HYVET) was a double-blind, placebo-controlled study of antihypertensives in people with hypertension aged 80 and over, which found that treatment with antihypertensives would lead to a reduction in risk of stroke, cardiovascular events, and total mortality",
        "exact": "The HYpertension in the Very Elderly Trial (HYVET) was a double-blind, placebo-controlled study of antihypertensives in people with hypertension aged 80 and over, which found that treatment with antihypertensives would lead to a reduction in risk of stroke, cardiovascular events, and total mortality",
        "at": {
          "part": "section",
          "section_index": 6,
          "section": "Background",
          "start": 2221,
          "end": 2521
        },
        "note": "whole trial was 80+",
        "label": "a paper from this trial's data (secondary analysis, 2015)",
        "europepmc": {
          "pmcid": "PMC4404571",
          "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4404571/fullTextXML",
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
