// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { findPassagesAction } from "../../lib/paper-actions.js";
import { registerRulesActions } from "../../lib/rules-actions.js";
// This folder's rules.json, inlined at build time (same bytes as the published file).
const RULES = {
  "protocol": "like-her-paper-rules/v1",
  "paper": {
    "pmcid": "PMC6492390",
    "title": "Safety and tolerability of donepezil 23 mg with or without intermediate dose titration in patients with Alzheimer’s disease taking donepezil 10 mg: a multicenter, randomized, open-label, parallel-design, three-arm, prospective trial",
    "year": "2019",
    "licence": "https://creativecommons.org/licenses/by/4.0/",
    "kind": null,
    "doi": "10.1186/s13195-019-0492-1"
  },
  "text_sha256": "729fbf94f56be44db6f81022320e3740cd876b579b389b54f6a8b9d6e2be5b53",
  "offsets": "UTF-16 code units into text.json: part abstract = .abstract; part section = .sections[section_index].sentences joined with one space; part title = .title",
  "answered_by": "this file (rules.json), fixed at build time; no AI model is asked",
  "trials": []
};
export function registerActions(actions) {
  // get_eligibility_rules, get_age_result, list_trials: answered from the inlined rules.json, no model, no further request.
  registerRulesActions(actions, new URL("../", import.meta.url).href, "bridge", ["*"], RULES);
  actions.register(findPassagesAction(new URL("../", import.meta.url).href, "bridge", ["*"]));
}
