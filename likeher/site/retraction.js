// Retraction gate for paper rules, run by another team's agent: CiteGuard Desk (citeguard-desk.netlify.app, DevPost
// team "eprogressing"), found in the community list of agentic websites. Its action bridge shares the read audit_doi
// {query: DOI} with any caller origin; it looks the paper up live in OpenAlex and Crossref and answers with
// isRetracted, crossrefRetractionNotice and a verdict (VERIFIED_CLEAN, RETRACTED, CONTAMINATED_2ND_HOP, ...).
// Before a rule quoted from a paper may decide a verdict, the page asks it for that paper's DOI (only the DOI is sent):
//  - retracted: that paper's rules are not used (eligibility.js shows them as not used, naming the notice);
//  - clean: the rule binds as before and the card says who checked it, and how fast;
//  - no answer in RETRACTION_TIMEOUT_MS, or an answer without a verdict: the rule binds as before and the card says
//    the check did not happen. Never a claim of a check that did not happen.
// Kept free of the runtime (live-sources.js calls the bridge) so the unit tests run in a clean checkout.

export const CITEGUARD = { host: "citeguard-desk.netlify.app", base: "https://citeguard-desk.netlify.app/", name: "CiteGuard Desk", action: "audit_doi" };
export const RETRACTION_TIMEOUT_MS = 6000;
export const RETRACTION_BY = "CiteGuard Desk (citeguard-desk.netlify.app), another team's agent, from OpenAlex + Crossref";

/** "https://doi.org/10.1161/X", "doi:10.1161/x" -> "10.1161/x" (DOIs are case-insensitive); "" when it is not a DOI. */
export function cleanDoi(s) {
  const d = String(s || "").trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, "").trim().toLowerCase();
  return /^10\.\d{4,9}\/\S+$/.test(d) ? d : "";
}

/** The DOI this site's catalog has for one paper of a trial (by PMCID), or "". */
export function doiOf(t, pmcid) {
  if (!t || !pmcid) return "";
  for (const p of [t.paper, ...(t.papers || []), t.age_result]) if (p && p.pmcid === pmcid && cleanDoi(p.doi)) return cleanDoi(p.doi);
  for (const r of t.rules || []) if (r.pmcid === pmcid && cleanDoi(r.doi)) return cleanDoi(r.doi);
  return "";
}

/**
 * One audit_doi answer -> what the page does with it.
 * status: "clean" | "retracted" | "no-answer" (error or time limit) | "malformed" (an answer with no verdict in it).
 * Only "retracted" changes a verdict; every other status leaves the rule binding as before.
 */
export function mapAudit(answer, { ms = 0, error = "" } = {}) {
  const base = { by: RETRACTION_BY, ms: Math.max(0, Math.round(Number(ms) || 0)) };
  if (error || answer === undefined || answer === null) return { ...base, status: "no-answer", verdict: "", retracted: false, error: String(error || "no answer") };
  if (typeof answer !== "object" || Array.isArray(answer)) return { ...base, status: "malformed", verdict: "", retracted: false, error: "not an object" };
  const p = answer.paper && typeof answer.paper === "object" ? answer.paper : null;
  if (answer.ok === false || !p) return { ...base, status: "malformed", verdict: "", retracted: false, error: String(answer.reason || answer.error || "no paper in the answer").slice(0, 200) };
  const verdict = typeof p.verdict === "string" ? p.verdict.trim().toUpperCase() : "";
  const retracted = p.isRetracted === true || p.crossrefRetractionNotice === true || /^RETRACTED\b/.test(verdict);
  if (retracted) {
    const upd = (Array.isArray(p.crossrefUpdates) ? p.crossrefUpdates : []).find((u) => u && /retract/i.test(String(u.type || u.label || "")) && cleanDoi(u.doi));
    const notice = upd ? cleanDoi(upd.doi) : cleanDoi(p.retractionNoticeDoi || p.retraction_notice_doi || "");
    return { ...base, status: "retracted", verdict: verdict || "RETRACTED", retracted: true, notice, notice_url: notice ? "https://doi.org/" + notice : "", title: String(p.title || "").slice(0, 300) };
  }
  if (!verdict && p.isRetracted !== false) return { ...base, status: "malformed", verdict: "", retracted: false, error: "no verdict in the answer" };
  return { ...base, status: "clean", verdict: verdict || "NOT_RETRACTED", retracted: false };
}

/** The short line on the card, for one paper's check. */
export function retractionLine(chk) {
  const s = chk?.status;
  if (s === "clean") return "Not retracted: checked by CiteGuard Desk, another team's agent (OpenAlex + Crossref), " + chk.ms + " ms" + (chk.cached ? " (checked earlier in this tab)" : "");
  if (s === "retracted") return "Retracted, per CiteGuard Desk (another team's agent, OpenAlex + Crossref)" + (chk.notice ? ": retraction notice doi:" + chk.notice : "; it named no notice") + ". Its rules are not used.";
  if (s === "no-answer") return "Retraction check: CiteGuard Desk did not answer";
  if (s === "malformed") return "Retraction check: CiteGuard Desk gave no usable answer";
  if (s === "no-doi") return "No DOI on file for this paper, so it was not checked for retraction";
  if (s === "asking") return "Retraction check: asking CiteGuard Desk…";
  return ""; // not asked (saved copies): say nothing, claim nothing
}

/** What the chat agent gets with a deciding rule from a paper: {by, verdict, ms} (plus the notice when retracted). */
export function retractionForChat(chk) {
  if (!chk || !chk.status || chk.status === "not-asked") return null;
  const verdict = chk.status === "clean" || chk.status === "retracted" ? chk.verdict : chk.status === "no-answer" ? "no answer (not checked)" : chk.status === "malformed" ? "no usable answer (not checked)" : chk.status === "no-doi" ? "no DOI on file (not checked)" : "still checking";
  const out = { by: RETRACTION_BY, verdict, ms: chk.ms || 0 };
  if (chk.status === "retracted") { out.notice = chk.notice ? "doi:" + chk.notice : ""; out.rule_used = false; }
  return out;
}
