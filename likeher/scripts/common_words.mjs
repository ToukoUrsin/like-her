// Builds likeher/site/data/common-words.json: common English words the chat filter lets out as they are, so a question keeps
// its meaning ("over 75", "what happened to them"). Names, places and numbers are still removed; health words are offered
// only as tap-to-include chips (chat-filter.js HEALTH_WORDS wins over this list).
// Source: SCOWL (Spell Checker Oriented Word Lists) 2020.12.07 by Kevin Atkinson, http://wordlist.aspell.net/, size 10 and 20
// (the most common words) of english-words, american-words, british-words and english-contractions. SCOWL's size-10 and
// size-20 lists hold lower-case words only (proper names are in other files). Words that SCOWL also lists as proper names
// (english-proper-names.50, e.g. "rose", "bill") are kept in "names" so the filter removes them when written with a capital.
// Licence: SCOWL's own (permission to use, copy, modify, distribute and sell, with its copyright notice), copied whole into
// data/common-words.LICENSE.txt.
// Usage: node likeher/scripts/common_words.mjs SCOWL_DIR   (the unpacked scowl-2020.12.07 release: SCOWL_DIR/final, SCOWL_DIR/Copyright)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dir = process.argv[2];
if (!dir || !existsSync(join(dir, "final"))) { console.error("usage: node likeher/scripts/common_words.mjs SCOWL_DIR"); process.exit(2); }
const read = (f) => (existsSync(join(dir, "final", f)) ? new TextDecoder("latin1").decode(readFileSync(join(dir, "final", f))).split(/\r?\n/).filter(Boolean) : []);
const files = ["english-words.10", "english-words.20", "american-words.10", "american-words.20", "british-words.10", "british-words.20", "english-contractions.10"];
const words = [...new Set(files.flatMap(read).filter((w) => /^[a-z][a-z'-]*$/.test(w)))].sort();
const set = new Set(words);
const names = [...new Set(read("english-proper-names.50").map((w) => w.toLowerCase()).filter((w) => set.has(w)))].sort();
const out = {
  about: "Common English words the chat filter lets out as they are. Health words, medicine names, numbers and words written with a capital that look like names are still removed (see chat-filter.js).",
  source: "SCOWL 2020.12.07 (Spell Checker Oriented Word Lists), Kevin Atkinson, http://wordlist.aspell.net/ : sizes 10 and 20 of " + files.join(", ") + "; names = english-proper-names.50 words that are also common words.",
  licence: "Copyright 2000-2018 by Kevin Atkinson. Permission to use, copy, modify, distribute and sell these word lists, the associated scripts, the output created from the scripts, and its documentation for any purpose is hereby granted without fee, provided that the above copyright notice appears in all copies and that both that copyright notice and this permission notice appear in supporting documentation. Full notice: data/common-words.LICENSE.txt.",
  count: words.length, names_count: names.length, words, names,
};
writeFileSync(join(here, "../site/data/common-words.json"), JSON.stringify(out));
writeFileSync(join(here, "../site/data/common-words.LICENSE.txt"), "SCOWL (http://wordlist.aspell.net/), release 2020.12.07: its Copyright file, unchanged.\n\n" + readFileSync(join(dir, "Copyright"), "latin1"));
console.log("common-words.json: " + words.length + " words, " + names.length + " also names");
