// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC5870815",
    "title": "Rationale, design, and baseline characteristics of the CArdiovascular safety and Renal Microvascular outcomE study with LINAgliptin (CARMELINA®): a randomized, double-blind, placebo-controlled clinical trial in patients with type 2 diabetes and high cardio-renal risk",
    "year": "2018",
    "licence": "https://creativecommons.org/licenses/by/4.0/",
    "kind": null,
    "doi": "10.1186/s12933-018-0682-3"
  },
  "text_sha256": "a6b718274c65d234ddb87556f3bda194a00c8425eef0c989efa38144390e08d1",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": []
};
export function registerActions(actions) {
  // get_eligibility_rules, get_age_result, list_trials: answered from the inlined rules.json, no model, no further request.
  registerRulesActions(actions, new URL("../", import.meta.url).href, "bridge", ["*"], RULES);
  actions.register(findPassagesAction(new URL("../", import.meta.url).href, "bridge", ["*"]));
}
