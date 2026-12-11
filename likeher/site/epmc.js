// Europe PMC's own copy of an open paper (EMBL-EBI, publisher-independent of this site and of the paper sites):
// its open full text by PMCID, as plain text for word-for-word checks. No key; only the paper number is sent.
// The page asks through this site's relay (/lh/epmc/<PMCID>, deploy/default.conf.template): Europe PMC is often slow and
// its error answers carry no CORS header. The relay passes the PMCID on and keeps Europe PMC's answer for a day.
export const EPMC_HOST = "www.ebi.ac.uk";
export const epmcUrl = (pmcid) => "https://www.ebi.ac.uk/europepmc/webservices/rest/" + pmcid + "/fullTextXML";
export const epmcRelay = (pmcid, base) => new URL("epmc/" + pmcid, base).href;
const INLINE = "sup|sub|italic|bold|i|b|sc|underline|xref|ext-link|named-content|inline-formula|monospace|styled-content";
const ENT = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'", nbsp: " " };
/** JATS XML -> text: inline tags dropped in place (so "mL/min<sup>-1</sup>" stays one word), other tags become spaces. */
export function epmcPlain(xml) {
  return String(xml || "")
    .replace(new RegExp("</?(?:" + INLINE + ")\\b[^>]*>", "g"), "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d))
    .replace(/&(lt|gt|amp|quot|apos|nbsp);/g, (m, k) => ENT[k]);
}
