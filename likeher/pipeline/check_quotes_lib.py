# Shared text helpers for the pipeline's audits (same normalisation as check_quotes.py).
import json, os, re, html, unicodedata
HERE = os.path.dirname(os.path.abspath(__file__)); PAPERS = os.path.join(HERE, "../papers-out")
def unesc(t): return re.sub(r"\\([<>\[\]^*_~#|])", r"\1", t or "")
def norm(s):
    s = unicodedata.normalize("NFKC", html.unescape(unesc(s or "")))
    for a in "\u2010\u2011\u2012\u2013\u2014\u2212": s = s.replace(a, "-")
    s = s.replace("\u201c", '"').replace("\u201d", '"').replace("\u2018", "'").replace("\u2019", "'").replace("\u00ad", "")
    return re.sub(r"\s+", " ", s).strip()
PROT = json.load(open(os.path.join(HERE, "cache/prot_sections_spike.json")))
_u = {}
def paper_units(pmc):
    """paragraphs / list items of the cached PMC XML, then sentences of each (a quote may cross a sentence: whole paragraph too)"""
    if pmc in _u: return _u[pmc]
    x = os.path.join(HERE, "cache/papers/%s.xml" % pmc); out = []
    if os.path.exists(x):
        body = re.sub(r"<ref-list.*?</ref-list>", " ", open(x).read(), flags=re.S); body = re.sub(r"<xref[^>]*>(.*?)</xref>", r"\1", body, flags=re.S)
        paras = [html.unescape(re.sub(r"<[^>]+>", "", m.group(2))) for m in re.finditer(r"<(p|list-item|td)[^>]*>(.*?)</\1>", body, flags=re.S)]
        for p in paras:
            p = norm(p)
            out += re.split(r"(?<=[a-z0-9\)%])\. (?=[A-Z])", p)
        out += [norm(p) for p in paras]
    _u[pmc] = out; return out
