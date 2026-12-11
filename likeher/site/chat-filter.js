// What may leave the page in a chat message: an allowlist, not a blocklist. Only words from a public vocabulary go out
// (catalog drug names and generic names, trial names and ids, statistics terms, plain question words, and common English
// words from SCOWL's most-common lists, data/common-words.json); every other word becomes "[removed]". Health words,
// medicine names and numbers are removed unless the visitor taps them on the send card; names and places (words not on
// the lists, or written with a capital inside a sentence) are always removed. A catalog drug the message asks about stays; a drug named as one she takes is removed.
// Pure code (no DOM, no network), unit-tested in likeher/test/eligibility.test.mjs.

// Plain words that say what is being asked, never who it is about.
export const INTENT_WORDS = (
  "a an the and or but of for to in on at with by from about as into than then if so " +
  "is are was were be been being am has have had having do does did done would could should can will may might must shall " +
  "what which who whom whose why how when where whether " +
  "i me my we us our you your she he her him his they them their it its this that these those someone somebody anyone person people " +
  "not no yes any all some more less only also too very still just there here " +
  "trial trials study studies tested test testing let letting allowed allow accept accepted took take taken takes taking " +
  "include included includes including inclusion exclude excluded excludes excluding exclusion kept keep out in eligible eligibility " +
  "rule rules criteria criterion check checking compare comparing explain explaining mean means meaning tell show find look list " +
  "paper papers result results found drug drugs medicine medicines pill pills switch switching offer offered offers instead same other " +
  "older age ages registry newer blood thinner thinners please thanks thank hi hello ok okay " +
  "plus since ago day days week weeks month months year years now"
).split(" ");
// Statistics words a visitor may ask the glossary peer about.
export const GLOSSARY_TERMS = ["subgroup analysis", "subgroup", "hazard ratio", "confidence interval", "relative risk", "absolute risk",
  "number needed to treat", "noninferiority", "non-inferiority", "p-value", "p value", "endpoint", "primary endpoint", "placebo", "randomized", "randomised", "phase 3", "phase three"];
// "takes X", "on X", "given X": a drug named here is one she takes (her data), not the drug being asked about.
const TAKES = /\b(?:takes?|taking|took|on|uses?|using|prescribed|given|started|stopped|stopping|plus|baby|low[- ]dose|daily|her|his|their|my)\s+(?:\w+\s+){0,1}$/i;

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Health-condition words the send card may offer (tap to include); like medicine names, removed unless tapped.
export const CONDITION_WORDS = ("stroke strokes tia mini-stroke bleed bleeding bleeds haemorrhage hemorrhage kidney kidneys renal dialysis liver heart failure " +
  "fibrillation af afib clot clots dvt embolism diabetes dementia alzheimer's alzheimers cancer anaemia anemia fall falls fracture osteoporosis stent bypass angina " +
  "attack infarction mi hypertension pressure ulcer " +
  // Health words that are also common English words: removed unless tapped, like the words above.
  "addict addicted alcohol alcoholic allergic allergy anxious attacks blind blood bone bones brain breath breathing broken cough cramp cramps deaf depressed " +
  "depression diagnosis diagnosed disabled disability disease diseases drunk dying dead death ear ears eye eyes faint fainted fallen fell fever headache hip hips " +
  "hospital clinic hurt hurts ill illness infected infection injured injury knee knees leg legs lung lungs mental nerve nerves nervous numb operation organ pain " +
  "painful pains poison poisoning pregnancy pregnant pulse rash recovery sick sickness skin smoker smoking sore stomach suicide surgery symptom symptoms throat " +
  "vein veins virus vomit vomiting weak weakness weight wound memory fat obese overweight joint joints chest colon cure cured").split(" ");
// Number words count as numbers: removed unless tapped.
const NUM_WORDS = new Set("one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand dozen half once twice".split(" "));
// Family words say who the message is about: removed (not offered), like names.
const FAMILY = new Set("husband wife partner dad father mum mom mother grandma grandpa granny grandmother grandfather nan gran aunt uncle son daughter brother sister neighbour neighbor friend".split(" "));
const NUM = /^\d+(?:[.,]\d+)?(?:mg|mcg|ml|kg|%)?$/i;
/** What kind of word was removed: "medicine" and "condition" (offered as tap-to-include chips), "number" (shown; included
 *  only if the visitor taps it), "other" (names, places and every other word: never offered). */
export function removedKind(word, vocab = {}) {
  const w = String(word || "").toLowerCase();
  if (NUM.test(w) || NUM_WORDS.has(w)) return "number";
  if ((vocab.medicines || []).includes(w) || (vocab.drugs || []).some((d) => String(d).toLowerCase() === w)) return "medicine";
  if (CONDITION_WORDS.includes(w)) return "condition";
  return "other";
}

/** vocab: {drugs: [names and aliases], trials: [acronyms], terms?: [extra public terms], medicines?: [generic names],
 *  common?: [common English words] (data/common-words.json words), names?: [common words that are also names],
 *  include?: [words or numbers the visitor tapped to include]}. Returns {text, removed: [words], removed_kinds: [{word, kind}],
 *  included: [words let out by a tap], kept_drugs: [..]}. Only a medicine name, a condition word or a number can be included. */
export function filterChat(input, vocab = {}) {
  const text = String(input || "");
  const drugs = [...new Set((vocab.drugs || []).filter((x) => x && x.length >= 3).map((x) => x.toLowerCase()))];
  const phrases = [...new Set([...(vocab.trials || []), ...GLOSSARY_TERMS, ...(vocab.terms || [])].filter((x) => x && x.length >= 2))];
  // Spans that may go out as they are: trial ids, trial names (some contain numbers: "ENGAGE AF-TIMI 48"), glossary terms, drug names.
  const keep = []; // [start, end, kind]
  const mark = (re, kind) => { for (const m of text.matchAll(re)) { const s = m.index, e = s + m[0].length; if (!keep.some(([a, b]) => s < b && e > a)) keep.push([s, e, kind, m[0]]); } };
  mark(/\b(?:NCT\d{8}|PMC\d{4,9})\b/gi, "id");
  const byLen = (a, b) => b.length - a.length;
  if (phrases.length) mark(new RegExp("(?<![A-Za-z0-9])(?:" + phrases.sort(byLen).map(esc).join("|") + ")(?![A-Za-z0-9])", "gi"), "phrase");
  if (drugs.length) mark(new RegExp("(?<![A-Za-z0-9])(?:" + drugs.sort(byLen).map(esc).join("|") + ")(?![A-Za-z0-9])", "gi"), "drug");
  keep.sort((a, b) => a[0] - b[0]);
  const removed = [], keptDrugs = [], included = [];
  const inc = new Set((vocab.include || []).map((x) => String(x).toLowerCase()));
  const canInclude = (w) => inc.has(w.toLowerCase()) && removedKind(w, vocab) !== "other";
  let out = "", i = 0;
  const intent = new Set(INTENT_WORDS);
  const common = vocab.common instanceof Set ? vocab.common : new Set(vocab.common || []);
  const names = vocab.names instanceof Set ? vocab.names : new Set(vocab.names || []);
  // A common word passes unless it is a health word, a medicine, a number or a family word, or it is written with a
  // capital where a name would be: inside a sentence, or at its start when SCOWL also lists it as a name ("Rose", "Bill").
  const isCommon = (core, at) => {
    const w = core.toLowerCase().replace(/’/g, "'");
    if (!common.has(w) || removedKind(w, vocab) !== "other" || FAMILY.has(w)) return false;
    if (/^[A-Z]/.test(core)) { const before = text.slice(0, at).trimEnd(); const start = !before || /[.!?:;"“(]$/.test(before); if (!start || names.has(w)) return false; }
    return true;
  };
  const plain = (seg, base) => seg.replace(/[A-Za-z0-9\u00C0-\uFFFF][A-Za-z0-9\u00C0-\uFFFF'’.,-]*/g, (w, off) => {
    const core = w.replace(/[.,'’-]+$/, ""), tail = w.slice(core.length);
    if (intent.has(core.toLowerCase())) return w;
    if (canInclude(core)) { included.push(core); return w; }
    if (isCommon(core, base + off)) return w;
    removed.push(core); return "\u0000" + tail;
  });
  for (const [s, e, kind, m] of keep) {
    out += plain(text.slice(i, s), i);
    if (kind === "drug" && TAKES.test(text.slice(Math.max(0, s - 40), s))) { if (canInclude(m)) { included.push(m); out += m; } else { removed.push(m); out += "\u0000"; } }
    else { out += m; if (kind === "drug") keptDrugs.push(m); }
    i = e;
  }
  out += plain(text.slice(i), i);
  // Runs of removed words (with only spaces or joining punctuation between) become one marker.
  out = out.replace(/\u0000(?:[\s,/&+-]*\u0000)*/g, "[removed]").replace(/[ \t]+/g, " ").trim();
  return { text: out, removed, removed_kinds: removed.map((w) => ({ word: w, kind: removedKind(w, vocab) })), included, kept_drugs: keptDrugs };
}
