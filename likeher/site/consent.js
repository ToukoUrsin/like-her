// Consent for contact with third-party origins (spec §3.2). By default nothing on the core path contacts another
// origin: the page shows its saved copies and a card naming each origin and why. Only "Allow for this visit" relaxes
// that default (an explicit choice, kept in sessionStorage, so it ends with this tab). "Ask me each time" allows one
// check at a time. "Use saved copies" contacts no one. CiteGuard Desk (another team's agent) is on the same card: it
// gets only each paper's DOI, to check the paper was not retracted. Every other contact (the glossary peer and the community list,
// the lookup of drugs not in our list, the chat's AI model) asks on its own card.
export const CORE = [
  { host: "clinicaltrials.gov", purpose: "read this trial's eligibility criteria by trial number" },
  { host: "ask-the-source-papers.netlify.app", purpose: "ask each paper's agent site for its rules by trial number" },
  { host: "www.ebi.ac.uk", purpose: "check each quote against the publisher-independent copy (Europe PMC), by paper number" },
  // Another entrant's agent (retraction.js), through its shared action bridge: only each paper's DOI goes to it.
  { host: "citeguard-desk.netlify.app", purpose: "another team's agent: checks each paper was not retracted, by its DOI (only the DOI is sent)" },
];
export const CORE_HOSTS = CORE.map((c) => c.host);
const KEY = "lh-consent";
const grants = new Map(); // host -> the consent it was contacted under

export const Consent = {
  /** "visit" (allowed for this visit), "saved" (use saved copies), or null (ask). */
  mode() { try { const v = sessionStorage.getItem(KEY); return v === "visit" || v === "saved" ? v : null; } catch { return null; } },
  setMode(m) { try { if (m) sessionStorage.setItem(KEY, m); else sessionStorage.removeItem(KEY); } catch {} },
  allow(hosts, label) { for (const h of hosts) grants.set(h, label); },
  revoke(hosts) { for (const h of hosts) grants.delete(h); },
  label(host) { return grants.get(host) || ""; },
  allowed(host) { return grants.has(host); },
};
export const MODE_LABEL = { visit: "allowed for this visit (your choice)", once: "allowed for this check (you are asked each time)" };
