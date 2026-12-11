// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC4238810",
    "title": "Femoral and Vertebral Strength Improvements in Postmenopausal Women With Osteoporosis Treated With Denosumab",
    "year": "2013",
    "licence": "cc by-nc-nd",
    "kind": null,
    "doi": "10.1002/jbmr.2024"
  },
  "text_sha256": "3d1e05bf623e9774dc8bf0ffb2225c0f9cbf0adce21c8864d23d2dbbdbeaca1d",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": []
};
export function registerActions(actions) {
  // get_eligibility_rules, get_age_result, list_trials: answered from the inlined rules.json, no model, no further request.
  registerRulesActions(actions, new URL("../", import.meta.url).href, "bridge", ["*"], RULES);
  actions.register(findPassagesAction(new URL("../", import.meta.url).href, "bridge", ["*"]));
}
