"""End-to-end checks of the same assets deployed to Pages and served by FastAPI.

Only uses loopback, randomly generated reader credentials and a temporary database.
The screenshots contain fictional works and generated sample readers only.
"""
import base64
import json
from pathlib import Path
import secrets
import shutil
import socket
import sys
from tempfile import TemporaryDirectory
from threading import Thread
from time import monotonic, sleep

import uvicorn
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from src.app.main import create_demo
from src.app.core import config

WEB = ROOT / "src/app/reader/web"
SHOTS = ROOT / "test-screens"
SHOTS.mkdir(exist_ok=True)


def serve(app):
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    url = "http://127.0.0.1:" + str(sock.getsockname()[1]) + "/"
    runner = uvicorn.Server(uvicorn.Config(app, log_level="warning"))
    thread = Thread(target=runner.run, kwargs={"sockets": [sock]}, daemon=True)
    thread.start()
    deadline = monotonic() + 10
    while not runner.started:
        assert monotonic() < deadline and thread.is_alive()
        sleep(.01)
    return url, runner


def shot(page, label, inspect=False):
    page.screenshot(path=SHOTS / (label+".png"), animations="disabled")
    if inspect:
        # Low-resolution previews of public fictional screens only.
        payload = base64.b64encode(page.screenshot(type="jpeg", quality=42, scale="css")).decode()
        print("PREVIEW_"+label+"="+payload, flush=True)


def ready(p, selector="main h1"):
    p.locator(selector).first.wait_for()
    expect(p.locator("main")).not_to_have_attribute("aria-busy", "true")


def visit(p, base, route, selector="main h1"):
    p.goto(base + "#" + route, wait_until="domcontentloaded")
    p.wait_for_function("() => !document.querySelector('main').hasAttribute('aria-busy') && document.title.startsWith(location.hash.slice(1).split('/')[0] === 'Home' ? 'Plotline' : location.hash.startsWith('#Title') ? '' : location.hash.slice(1).split('/')[0])")
    ready(p, selector)
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), "page overflow " + route


def button(p, text):
    return p.get_by_role("button", name=text, exact=True).first


def action(p, act):
    return p.locator(f'[data-act="{act}"]').first


def rate(p, scope, score):
    button(p, scope).click()
    p.locator(f'button[aria-label="{score} stars"]').first.click()
    expect(p.locator('.rating .plain').first).to_contain_text(str(score))


def join(p, base, name):
    visit(p, base, "Home")
    button(p, "Sign in").click()
    button(p, "Create account").click()
    p.locator('dialog [name="handle"]').fill(name)
    p.locator('dialog [name="email"]').fill(name+"@example.invalid")
    password = secrets.token_urlsafe(20)
    p.locator('dialog [name="password"]').fill(password)
    button(p, "Create account").click()
    expect(action(p, "account")).to_contain_text(name)
    action(p, "account").click()
    button(p, "Sign out").click()
    button(p, "Sign in").click()
    p.locator('dialog [name="email"]').fill(name+"@example.invalid")
    p.locator('dialog [name="password"]').fill(password)
    p.locator('dialog button.primary').click()
    expect(action(p, "account")).to_contain_text(name)


def core(p, base, server):
    if server:
        join(p, base, "NoirReader")
    else:
        visit(p, base, "Home")
        shot(p, "home", True)
        expect(p.locator(".spotlight h1")).to_have_text("Night Courier")
        action(p, "feature").click()
        expect(p.locator(".spotlight h1")).not_to_have_text("Night Courier")
        button(p, "Next feature").click()
        expect(p.locator(".spotlight h1")).to_have_text("Night Courier")
    p.locator('.spotlight a.btn').click()
    ready(p, ".ratingStrip")
    rate(p, "Story", 4.5)
    rate(p, "Artwork", 3.5)
    p.reload()
    ready(p, ".ratingStrip")
    expect(p.locator('.rating .plain').first).to_contain_text("4.5")
    button(p, "Artwork").click()
    expect(p.locator('.rating .plain').first).to_contain_text("3.5")
    action(p, "save").click()
    expect(p.locator(".detailHero")).to_contain_text("Saved")
    if not server:
        shot(p, "title")
    p.get_by_role("link", name="Episodes", exact=True).click()
    p.locator('button[data-act=episodeRate][aria-label="4 stars"]').click()
    expect(p.locator('.rating [data-act="episodeRate"].plain')).to_contain_text("4.0")
    p.get_by_role("link", name="Forums", exact=True).last.click()
    button(p, "New post").click()
    p.locator('dialog [name=title]').fill("The five missing minutes")
    p.locator('dialog textarea').fill("Is the station clock wrong?")
    button(p, "Post").click()
    expect(p.locator("main h1")).to_have_text("The five missing minutes")
    p.locator('main textarea').fill("The ticket might be from another day.")
    button(p, "Reply").click()
    expect(p.locator('.comment')).to_contain_text("another day")
    p.reload()
    expect(p.locator('.comment')).to_contain_text("another day")
    visit(p, base, "Forums")
    expect(p.locator('table thead th')).to_have_text(["Title", "Author", "▲", "▼", "Views", "Date"])
    assert p.locator(".posts tr td").first.evaluate("el => getComputedStyle(el).borderBottomWidth === '0px'")
    if not server:
        shot(p, "forums")
    visit(p, base, "Research")
    expect(p.locator(".reportTitle")).to_contain_text("Fictional example")
    button(p, "Marketing").click()
    expect(p.locator("#scenarioResult")).to_contain_text("Monthly gross")
    button(p, "Valuation").click()
    expect(p.locator("#valuationResult")).to_contain_text("Illustrative value")
    visit(p, base, "MY")
    expect(p.locator(".hist")).to_be_visible()
    if not server:
        shot(p, "taste")
    print("BROWSER PASS", "FastAPI" if server else "Pages", "ratings, save, episode, thread + reply reload, forum, profile, Research", flush=True)


def mobile(p, base):
    p.set_viewport_size({"width": 390, "height": 844})
    for route, selector in [("Home",".spotlight"),("Title/demo-0",".ratingStrip"),("Discover",".swipeZone"),
                            ("Plots","main h1"),("Forums","table"),("News",".articleRow"),("Trends",".tiles"),
                            ("Research",".reportTitle"),("Calendar",".calGrid"),("MY",".profileHead")]:
        visit(p, base, route, selector)
        if route in ("Home","Discover","Title/demo-0"):
            shot(p, "phone-"+route.split("/")[0], route in ("Home","Discover"))
    visit(p,base,"Discover",".deckItem")
    initial = p.locator(".deckItem").get_attribute("data-key")
    box = p.locator(".swipeZone").bounding_box()
    x, y = box["x"]+box["width"]/2,box["y"]+100
    p.mouse.move(x,y)
    p.mouse.down()
    p.mouse.move(x-100,y,steps=8)
    p.mouse.up()
    expect(p.locator(".deckItem")).not_to_have_attribute("data-key", initial)
    action(p,"undo").click()
    expect(p.locator(".deckItem")).to_have_attribute("data-key", initial)
    print("BROWSER PASS phone routes, overflow, swipe and undo",flush=True)


def main():
    with TemporaryDirectory() as tmp:
        config.ROOT = Path(tmp)
        demo = create_demo()
        assert Path(demo.state.ctx.settings.app_db_url.removeprefix("sqlite:///")).parent.parent == Path(tmp)
        site = FastAPI()
        site.mount("/plotline", StaticFiles(directory=WEB, html=True))
        static, sr = serve(site)
        api, dr = serve(demo)
        urls = [(static + "plotline/", False), (api, True)]
        errors = []
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
            for base, live in urls:
                p = browser.new_page(viewport={"width": 1366, "height": 864})
                p.set_default_timeout(6000)
                p.on("pageerror", lambda e: errors.append(str(e)))
                try:
                    core(p,base,live)
                    if not live:
                        mobile(p,base)
                except Exception as exc:
                    print("BROWSER FAIL", "server" if live else "static",p.url,str(exc)[:700],flush=True)
                    print("Screen", p.locator("body").inner_text()[:550], "Alerts",p.locator("#notice").text_content(),flush=True)
                    errors.append(str(exc)[:700])
                finally:
                    p.close()
            browser.close()
        sr.should_exit=dr.should_exit=True
        demo.state.ctx.engine.dispose()
        assert not errors, errors


if __name__ == "__main__":
    main()
