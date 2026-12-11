// The live core path. On every drug check, each trial's rules are read live, in parallel, with a time limit:
//  - registry: ClinicalTrials.gov API v2 (CORS-open), by trial id; every registry rule's quote is found again, word for
//    word, in the text it returns (age and sex rules in its structured fields);
//  - paper: the trial paper's own agentic site, on another origin, through its action bridge (the spec runtime's
//    hidden frame; the paper site lists the read for any caller origin, callerOrigins "*"). The read is deterministic:
//    no AI model, no tokens. It is asked by trial id only. Its rule quotes are checked word for word here, and the
//    paper text's SHA-256 it reports is compared with the one pinned in this site's catalog. (Both are this project's,
//    so the page also checks each paper quote against Europe PMC's own copy: app.js checkEpmc.)
// Nothing here runs without the visitor's consent for the origin (consent.js, spec §3.2).
// eligibility.js then binds the verdict from the rules confirmed live. A source that does not answer in time falls
// back to the saved copy in the catalog, and the card says so. Nothing about her is in any of these requests.
import { ActionBridgeClient } from "./runtime/action-transport.js";
import { quoteIn } from "./eligibility.js";
import { Consent } from "./consent.js";

export const TIMEOUT_MS = 6000;
const RULE_ACTION = "get_eligibility_rules"; // the paper sites' deterministic read (falls back to find_passages)
const cache = new Map(); // per trial, per page load: the reads ask by trial id, so her edits never need a new read

const pmcOf = (r) => r?.pmcid || (String(r?.source_url || "").match(/PMC\d+/) || [""])[0];
const withTimeout = (p, ms, onTimeout) => new Promise((resolve, reject) => {
  const t = setTimeout(() => { onTimeout?.(); reject(new Error("no answer in " + (ms / 1000) + " s")); }, ms);
  p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
});

/** Every rule source of a trial: the registry, plus one paper site per paper that has an agent. */
export function sourcesOf(t) {
  const papers = new Map();
  for (const r of t.rules || []) {
    if (r.source !== "paper") continue;
    const id = pmcOf(r); const agent = r.agent_url || [t.paper, ...(t.papers || [])].find((p) => p?.pmcid === id)?.agent_url || "";
    if (!papers.has(id)) papers.set(id, { pmcid: id, agent: agent, rules: [] });
    papers.get(id).rules.push(r);
  }
  return { papers: [...papers.values()], protocol: (t.rules || []).filter((r) => r.source === "protocol") };
}

/** The SHA-256 this site's catalog pinned for a paper's text (set by the data build), if any. */
function pinnedSha(t, pmcid) {
  for (const p of [t.paper, ...(t.papers || []), t.age_result]) if (p && p.pmcid === pmcid && (p.text_sha256 || p.sha256)) return p.text_sha256 || p.sha256;
  for (const r of t.rules || []) if (pmcOf(r) === pmcid && r.text_sha256) return r.text_sha256;
  return "";
}

async function readRegistry(t, log) {
  const url = "https://clinicaltrials.gov/api/v2/studies/" + t.nct + "?fields=EligibilityModule";
  const t0 = performance.now(); const ctl = new AbortController();
  const out = { kind: "registry", host: "clinicaltrials.gov", label: "ClinicalTrials.gov", status: "saved", ms: 0, confirmed: [], missing: [] };
  if (!Consent.allowed("clinicaltrials.gov")) { out.error = "no consent"; return out; }
  try {
    const j = await withTimeout(fetch(url, { signal: ctl.signal }).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }), TIMEOUT_MS, () => ctl.abort());
    const em = j.protocolSection?.eligibilityModule || {}; const text = em.eligibilityCriteria || "";
    out.ms = Math.round(performance.now() - t0);
    for (const r of (t.rules || []).filter((x) => x.source === "registry")) {
      const f = r.source_field;
      const ok = f === "minimumAge" || f === "maximumAge" || f === "sex" ? String(em[f] || "").toUpperCase() === String(r.quote || "").toUpperCase() : quoteIn(r.quote, text);
      (ok ? out.confirmed : out.missing).push(r.id);
    }
    out.status = "live";
  } catch (e) { out.ms = Math.round(performance.now() - t0); out.error = e.message; }
  log?.({ method: "GET", url, why: "registry rules, by trial id", ms: out.ms, ok: out.status === "live" });
  return out;
}

// The paper sites' host serves each bridge page at its lower-case, extension-less path (it answers the .html path
// with a 301 to it), so the frame asks for that path directly: one round trip less on a cold read.
export function bridgeUrl(base) {
  const u = new URL(base.replace(/\/?$/, "/"));
  return /\.netlify\.app$/.test(u.host) ? u.origin + u.pathname.toLowerCase() + "bridge/action-bridge" : u.href + "bridge/action-bridge.html";
}
// One connected bridge per paper site for the whole page: a second read of the same site (another drug that cites the
// paper, Back, a fresh check) reuses the open frame instead of loading it again.
const bridges = new Map();
function bridgeFor(bridge, host) {
  if (!bridges.has(bridge)) {
    const c = new ActionBridgeClient(bridge, host);
    const p = c.connect().then(() => c.request("catalog")).then((cat) => ({ c, cat }));
    p.catch(() => { c.dispose(); bridges.delete(bridge); });
    bridges.set(bridge, p);
  }
  return bridges.get(bridge);
}
/** Start loading the bridge frames of these trials' paper sites now, in parallel (after consent only). */
export function warmBridges(trials) {
  for (const t of trials) for (const src of sourcesOf(t).papers) {
    if (!src.agent) continue; const base = src.agent.replace(/\/?$/, "/");
    if (Consent.allowed(new URL(base).host)) bridgeFor(bridgeUrl(base), new URL(base).host + new URL(base).pathname.replace(/\/$/, "")).catch(() => {});
  }
}

async function readPaper(t, src, log) {
  const base = src.agent.replace(/\/?$/, "/");
  const bridge = bridgeUrl(base);
  const host = new URL(base).host + new URL(base).pathname.replace(/\/$/, "");
  const out = { kind: "paper", pmcid: src.pmcid, host, agent: base, status: "saved", ms: 0, confirmed: [], missing: [], rules: null, sha: { pinned: pinnedSha(t, src.pmcid), got: "", ok: false }, action: "" };
  if (!Consent.allowed(new URL(base).host)) { out.error = "no consent"; return out; }
  const consent = Consent.label(new URL(base).host);
  const t0 = performance.now(); let c = null; out.reused = bridges.has(bridge);
  try {
    await withTimeout((async () => {
      const b = await bridgeFor(bridge, host); c = b.c; const cat = b.cat;
      const read = cat.find((a) => a.name === RULE_ACTION && a.effect === "read");
      if (read) {
        const key = (read.inputSchema?.required || Object.keys(read.inputSchema?.properties || {}))[0] || "trial";
        out.action = RULE_ACTION + " {" + key + ": " + t.nct + "}";
        const v = await c.request("execute", { name: RULE_ACTION, args: { [key]: t.nct }, requestId: crypto.randomUUID() });
        const got = Array.isArray(v?.rules) ? v.rules : [];
        out.sha.got = v?.text?.sha256 || v?.text_sha256 || "";
        // The site reports the SHA-256 of the paper text its rules were read from; it must be the one pinned in this
        // site's catalog. (The page does not fetch that text: Europe PMC's own copy is the independent check.)
        out.sha.ok = !!out.sha.pinned && out.sha.got === out.sha.pinned;
        for (const r of src.rules) {
          const m = got.find((g) => quoteIn(r.quote, g.quote || "") || quoteIn(r.quote, g.exact || ""));
          (m ? out.confirmed : out.missing).push(r.id);
        }
        out.answered = got.length;
      } else {
        // Older paper sites: the deterministic passage search, asked with each rule's own words (public text only).
        out.action = "find_passages";
        for (const r of src.rules) {
          const v = await c.request("execute", { name: "find_passages", args: { query: String(r.quote).slice(0, 300) }, requestId: crypto.randomUUID() });
          const said = (v?.passages || []).map((p) => p.text).join("\n");
          (quoteIn(r.quote, said) ? out.confirmed : out.missing).push(r.id);
        }
      }
    })(), TIMEOUT_MS);
    out.status = "live";
  } catch (e) { out.error = e.message; bridges.get(bridge)?.then((b) => b.c.dispose(), () => {}); bridges.delete(bridge); }
  finally { out.ms = Math.round(performance.now() - t0); }
  log?.({ method: "BRIDGE", url: bridge, why: "paper site read " + (out.action || RULE_ACTION) + ", by trial id, through its action bridge; no AI model", ms: out.ms, ok: out.status === "live", consent });
  return out;
}

/** Read every source of a trial live, in parallel. Resolves {registry, papers[], protocol[]}; calls onPart as each answers. */
export function readTrialLive(t, { log, onPart, fresh = false } = {}) {
  if (!fresh && cache.has(t.nct)) return cache.get(t.nct);
  const s = sourcesOf(t);
  const res = { nct: t.nct, registry: null, papers: s.papers.map((p) => ({ kind: "paper", pmcid: p.pmcid, host: p.agent ? new URL(p.agent).host : "", status: p.agent ? "asking" : "none", confirmed: [], missing: [] })), protocol: s.protocol, done: false };
  const p = (async () => {
    const reg = readRegistry(t, log).then((r) => { res.registry = r; onPart?.(res); });
    const paps = s.papers.map((src, i) => src.agent ? readPaper(t, src, log).then((r) => { res.papers[i] = r; onPart?.(res); }) : Promise.resolve());
    await Promise.all([reg, ...paps]);
    res.done = true; return res;
  })();
  cache.set(t.nct, p); p.res = res;
  p.then((r) => { if (r.registry?.error === "no consent") cache.delete(t.nct); });
  return p;
}
export const liveState = (nct) => cache.get(nct)?.res || null;

/** The rules eligibility.js binds: a rule whose source answered live counts only if its quote was found again;
 *  a rule whose source did not answer (or has no agent site) is the saved copy, marked so. */
export function boundRules(t, live) {
  if (!live) return (t.rules || []).map((r) => ({ ...r, from: "saved" }));
  const byPaper = new Map(live.papers.map((p) => [p.pmcid, p]));
  return (t.rules || []).map((r) => {
    let src = null;
    if (r.source === "registry") src = live.registry;
    else if (r.source === "paper") src = byPaper.get(pmcOf(r));
    if (!src || src.status !== "live") return { ...r, from: src && src.status === "asking" ? "pending" : "saved" }; // pending: the saved copy until it answers
    const ok = src.confirmed.includes(r.id);
    return { ...r, from: "live", verified: r.verified === true && ok, live_missing: !ok };
  });
}
