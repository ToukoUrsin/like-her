# Screenshots of the Like Her page: hero (desktop, phone), the live-sources strip, the older-adult group, the panel at 1366x900.
# Run: python3 likeher/test/shots.py [BASE] [OUT_DIR] [PREFIX]
import json, sys, time
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "https://hk-cognizant-agenticweb.fly.dev/lh/"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
PRE = sys.argv[3] if len(sys.argv) > 3 else "lh"
LIVE = "() => /answered live/.test(document.querySelector('#live-strip')?.textContent || '')"
res = {}
with sync_playwright() as p:
    br = p.chromium.launch()
    pg = br.new_page(viewport={"width": 1366, "height": 900})
    pg.goto(BASE); pg.wait_for_function(LIVE, timeout=30000); time.sleep(0.5)
    pg.screenshot(path=OUT + "/" + PRE + "-hero-desktop.png")
    pg.locator("#live-strip").scroll_into_view_if_needed()
    box = pg.locator("#live-strip").bounding_box(); c1 = pg.locator("#cards .card").first.bounding_box()
    pg.screenshot(path=OUT + "/" + PRE + "-live-sources.png", clip={"x": box["x"] - 8, "y": box["y"] - 8, "width": box["width"] + 16, "height": (c1["y"] + c1["height"]) - box["y"] + 16}, full_page=True)
    pg.evaluate("() => window.scrollTo(0, document.querySelector('#cards').getBoundingClientRect().top + scrollY - 100)"); time.sleep(0.4)
    res["panel_scrolled"] = pg.evaluate("() => { const a = document.querySelector('#her').getBoundingClientRect(), m = document.querySelector('.meter').getBoundingClientRect(); return {top: Math.round(a.top), h: Math.round(a.height), meter_bottom: Math.round(m.bottom), vh: innerHeight}; }")
    pg.screenshot(path=OUT + "/" + PRE + "-panel-1366.png")
    pg.fill("#drug", "edoxaban"); pg.click("#drug-form button[type=submit]"); pg.wait_for_function(LIVE, timeout=30000); time.sleep(0.5)
    og = pg.locator("#older-group")
    res["older_visible"] = og.is_visible()
    res["older_cards"] = pg.eval_on_selector_all("#cards-older .card", "els => els.map(e => [e.id, e.dataset.v, e.querySelector('.sources')?.innerText])")
    if og.is_visible():  # full-page clip, so the sticky header does not cover the group
        pg.evaluate("() => document.querySelectorAll('body > *').forEach(e => { if (/sticky|fixed/.test(getComputedStyle(e).position)) e.style.position = 'static'; })")
        b = og.bounding_box(); y = pg.evaluate("() => scrollY")
        pg.screenshot(path=OUT + "/" + PRE + "-older-adults.png", full_page=True, clip={"x": b["x"] - 8, "y": b["y"] + y - 8, "width": b["width"] + 16, "height": b["height"] + 16})
    ph = br.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    ph.goto(BASE); ph.wait_for_function(LIVE, timeout=30000); time.sleep(0.5)
    ph.screenshot(path=OUT + "/" + PRE + "-hero-phone.png")
    res["phone"] = ph.evaluate("() => ({form_top: Math.round(document.querySelector('#her').getBoundingClientRect().top + scrollY), cards_top: Math.round(document.querySelector('#cards').getBoundingClientRect().top + scrollY), width: document.documentElement.scrollWidth})")
    br.close()
print(json.dumps(res, indent=1))
