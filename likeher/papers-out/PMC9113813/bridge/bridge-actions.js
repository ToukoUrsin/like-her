// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC9113813",
    "title": "No Effect of Levothyroxine on Hemoglobin in Older Adults With Subclinical Hypothyroidism: Pooled Results From 2 Randomized Controlled Trials",
    "year": "2022",
    "licence": "cc by-nc-nd",
    "kind": null,
    "doi": "10.1210/clinem/dgac106"
  },
  "text_sha256": "80a5e6fe9a8369be3d654f595c646c63c777edc90558be936726f9c319f23ff2",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": []
};
export function registerActions(actions) {
  // get_eligibility_rules, get_age_result, list_trials: answered from the inlined rules.json, no model, no further request.
  registerRulesActions(actions, new URL("../", import.meta.url).href, "bridge", ["*"], RULES);
  actions.register(findPassagesAction(new URL("../", import.meta.url).href, "bridge", ["*"]));
}
