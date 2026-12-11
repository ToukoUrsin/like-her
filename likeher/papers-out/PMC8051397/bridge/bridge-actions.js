// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC8051397",
    "title": "Investigating the Lowest Threshold of Vascular Benefits from LDL Cholesterol Lowering with a PCSK9 mAb Inhibitor (Alirocumab) in Patients with Stable Cardiovascular Disease (INTENSITY-HIGH): protocol and study rationale for a randomised, open label, parallel group, mechanistic study",
    "year": "2021",
    "licence": "https://creativecommons.org/licenses/by-nc/4.0/",
    "kind": null,
    "doi": "10.1136/bmjopen-2020-037457"
  },
  "text_sha256": "5021a1c371e2b0a5683544776ac417242bbe20a9d39cfe25bf3c66e88458628b",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": []
};
export function registerActions(actions) {
  // get_eligibility_rules, get_age_result, list_trials: answered from the inlined rules.json, no model, no further request.
  registerRulesActions(actions, new URL("../", import.meta.url).href, "bridge", ["*"], RULES);
  actions.register(findPassagesAction(new URL("../", import.meta.url).href, "bridge", ["*"]));
}
