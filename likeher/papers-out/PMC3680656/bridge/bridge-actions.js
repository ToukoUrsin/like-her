// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC3680656",
    "title": "The Safety, Tolerability, and Efficacy of Once-Daily Memantine (28 mg): A Multinational, Randomized, Double-Blind, Placebo-Controlled Trial in Patients with Moderate-to-Severe Alzheimer’s Disease Taking Cholinesterase Inhibitors",
    "year": "2013",
    "licence": "cc by-nc",
    "kind": "primary",
    "doi": "10.1007/s40263-013-0077-7"
  },
  "text_sha256": "be118943cce0ee6b307e554daeaa48c36189de7815ec86516ada665e79ce5bf8",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": [
    {
      "nct": "NCT00322153",
      "acronym": "Memantine ER study",
      "label": "the trial's main results paper (2013)",
      "rules": [
        {
          "id": "NCT00322153-r4",
          "dim": "kidney",
          "kind": "exclude",
          "field": "kidney_qualitative",
          "op": "has",
          "value": "moderate",
          "plain": "kept out people with clinically significant, active kidney disease (or other organ disease); it gives no number",
          "europepmc": {
            "pmcid": "PMC3680656",
            "url": "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC3680656/fullTextXML",
            "verified": true,
            "how": "found in Europe PMC fullTextXML (tags removed, entities decoded, NFKC, dash/quote variants, whitespace, case)",
            "checked_at": "2026-12-11T14:08:17Z"
          },
          "quote": "clinically significant and active pulmonary, gastrointestinal, renal, hepatic, endocrine, or cardiovascular system disease or cancer",
          "exact": "clinically significant and active pulmonary, gastrointestinal, renal, hepatic, endocrine, or cardiovascular system disease or cancer",
          "at": {
            "part": "section",
            "section_index": 6,
            "section": "Participants",
            "start": 1085,
            "end": 1217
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
