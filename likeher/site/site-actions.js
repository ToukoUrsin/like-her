// The page's actions, offered to the Like Her agent as website_* tools. Each wraps a function the page itself uses.
import { findTrials, openTrialPaper, checkEligibility, explainTerm, makeDoctorSheet, emailDoctorSheet } from "./app.js";

const nct = { type: "string", minLength: 11, maxLength: 11, description: "ClinicalTrials.gov id, e.g. NCT00781391." };
export function registerActions(actions) {
  actions.register({ name: "find_trials", effect: "read", availability: "local-only",
    description: "Show the pivotal trials of one drug on the page (catalog first, else a live ClinicalTrials.gov search by drug name only). Replaces the trials on the page. Returns each trial's id, name, size, needs_paper (its registry text lacks a kidney, blood-thinner or age rule), paper_agent_available (its paper can be asked live), which paper that is, and whether a result for people 75+ is published, plus compared_with (the plain comparator) and a note saying whether the rules were read live. The page has already placed a verdict on every card when it returns, so check_eligibility is not needed after it. Per trial it also returns verdict_on_card (Kept out, Not kept out or Unclear, computed by page code from her private details) and deciding_rules (the trial's own words for the rule behind it). A deciding rule quoted from a paper can carry retraction_check {by, verdict, ms}: CiteGuard Desk (citeguard-desk.netlify.app, another team's agent) checked that paper's DOI against OpenAlex and Crossref; verdict RETRACTED means the rule is not used (retracted_papers names the notice), and \"no answer\" means no check happened. Never returns her details.",
    inputSchema: { type: "object", additionalProperties: false, required: ["drug"], properties: { drug: { type: "string", minLength: 2, maxLength: 60, description: "Drug name, generic or brand." } } },
    execute: findTrials });
  actions.register({ name: "open_trial_paper", effect: "read", availability: "local-only",
    description: "Ask the agent of the paper a trial's rule was quoted from, live, whether it states that rule (after a consent card naming the paper agent's site). Code checks its answer word for word; the card keeps its verdict while it answers. Only for trials with paper_agent_available. Sends only a question about the trial's rule, never her details. Returns retraction_check {by, verdict, ms} when CiteGuard Desk (another team's agent) checked that paper for retraction during the live check.",
    inputSchema: { type: "object", additionalProperties: false, required: ["nct"], properties: { nct } }, execute: openTrialPaper });
  actions.register({ name: "check_eligibility", effect: "read", availability: "local-only",
    description: "Page code applies each trial's rules to her private details (sly_data, which you never see) and shows the verdicts on the page. Returns \"done\", how many trials it checked, and each card's verdict with the trial's words for the deciding rule (never her details). Only needed when the visitor changed the details after the trials were shown.",
    inputSchema: { type: "object", additionalProperties: false, required: ["drug"], properties: { drug: { type: "string", minLength: 2, maxLength: 60, description: "The drug whose trials are on the page." } } },
    execute: checkEligibility });
  actions.register({ name: "explain_term", effect: "read", availability: "local-only",
    description: "Ask Endpoint Primer (endpoint-primer.pages.dev, another team's site) to explain a trial statistics term in plain words, after a consent card. Term ids: subgroup_analysis, hazard_ratio, confidence_interval, relative_risk, absolute_risk, number_needed_to_treat, noninferiority.",
    inputSchema: { type: "object", additionalProperties: false, required: ["term"], properties: { term: { type: "string", minLength: 3, maxLength: 40, description: "Term id." } } },
    execute: explainTerm });
  // Drawing the sheet on the page sends nothing and can be closed again, so it is a plain write (no confirmation).
  actions.register({ name: "make_doctor_sheet", effect: "write", availability: "local-only",
    description: "Draw the one-page 'Questions for her doctor' sheet on the page from the checked quotes and her private details, to print, save as PDF or copy. Nothing is sent. Needs at least one trial on the page.",
    inputSchema: { type: "object", additionalProperties: false, properties: {} }, execute: makeDoctorSheet });
  // Her details leave the page (into the visitor's own email app), so the visitor confirms first, on a plain card.
  actions.register({ name: "email_doctor_sheet", effect: "irreversible", availability: "local-only",
    description: "Open the visitor's own email app with the questions sheet as a new message (to no one yet). The visitor confirms first; nothing is sent until they press Send in their email app.",
    inputSchema: { type: "object", additionalProperties: false, properties: {} }, execute: () => emailDoctorSheet({ confirmed: true }) });
}
