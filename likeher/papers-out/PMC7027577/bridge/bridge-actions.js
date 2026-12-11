// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC7027577",
    "title": "Bone‐Forming and Antiresorptive Effects of Romosozumab in Postmenopausal Women With Osteoporosis: Bone Histomorphometry and Microcomputed Tomography Analysis After 2 and 12 Months of Treatment",
    "year": "2019",
    "licence": "cc by-nc-nd",
    "kind": null,
    "doi": "10.1002/jbmr.3735"
  },
  "text_sha256": "b293623c568a3ff13a6c34d466e12338afdaab988a2c8a5d29b873aa2b3ba6d4",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": []
};
export function registerActions(actions) {
  // get_eligibility_rules, get_age_result, list_trials: answered from the inlined rules.json, no model, no further request.
  registerRulesActions(actions, new URL("../", import.meta.url).href, "bridge", ["*"], RULES);
  actions.register(findPassagesAction(new URL("../", import.meta.url).href, "bridge", ["*"]));
}
