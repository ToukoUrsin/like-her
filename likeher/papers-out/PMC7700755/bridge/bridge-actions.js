// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC7700755",
    "title": "Time-to-treatment initiation of colchicine and cardiovascular outcomes after myocardial infarction in the Colchicine Cardiovascular Outcomes Trial (COLCOT)",
    "year": "2020",
    "licence": "https://creativecommons.org/licenses/by-nc/4.0/",
    "kind": null,
    "doi": "10.1093/eurheartj/ehaa659"
  },
  "text_sha256": "225d71ba36c256d795ef05a362d6a2a2b81bb320802cdc5bf47d5fc22502143d",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": []
};
export function registerActions(actions) {
  // get_eligibility_rules, get_age_result, list_trials: answered from the inlined rules.json, no model, no further request.
  registerRulesActions(actions, new URL("../", import.meta.url).href, "bridge", ["*"], RULES);
  actions.register(findPassagesAction(new URL("../", import.meta.url).href, "bridge", ["*"]));
}
