// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC10124676",
    "title": "Study design of a phase 4, real-world study (COMPOSUR) to evaluate vibegron in patients with overactive bladder",
    "year": "2023",
    "licence": "https://creativecommons.org/licenses/by/4.0/",
    "kind": null,
    "doi": "10.1186/s12894-023-01240-7"
  },
  "text_sha256": "1345ff70b37475342ca5183f99a1650a0b69ebac835829aa42b3244ef193e2a0",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": []
};
export function registerActions(actions) {
  // get_eligibility_rules, get_age_result, list_trials: answered from the inlined rules.json, no model, no further request.
  registerRulesActions(actions, new URL("../", import.meta.url).href, "bridge", ["*"], RULES);
  actions.register(findPassagesAction(new URL("../", import.meta.url).href, "bridge", ["*"]));
}
