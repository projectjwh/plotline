"""Exercise the real product factory against the test DuckDB and SQLite stores."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import pytest
from fastapi.testclient import TestClient

from src.app.core.errors import RateLimited
from src.app.main import create_product
from src.app.reader import router, service
from tests.app.conftest import TITLES, make_admin, register


@pytest.fixture
def product(settings, monkeypatch):
    monkeypatch.setattr(router, "today", lambda: date(2027, 9, 23))
    with TestClient(create_product(settings)) as client:
        yield client


def grant(client, admin, user, plan, remove=False):
    url = "/admin/grants" + ("/remove" if remove else "")
    assert client.post(url, headers=admin, json={"user_id": user["id"], "plan": plan}).status_code == 204


def test_community_and_artwork(product):
    c = product
    assert "Plotline" in c.get("/").text
    assert c.get("/assets/covers.webp").content.startswith(b"RIFF")
    assert c.get("/assets/app.js").status_code == 200
    key = TITLES[0][0]
    for path in ("/titles", "/premium/screener", "/market/indices", "/market/overview", "/genres"):
        assert c.get(path).status_code == 404
    work = c.get("/reader/title", params={"key": key}).json()["work"]
    assert not {"views", "est_usd", "likes", "subscribers", "plotscore"} & work.keys()
    assert c.post("/reader/report", json={"key": key}).status_code == 401
    _, h = register(c, "reader")
    assert c.post("/reader/report", headers=h, json={"key": key, "plan": "full"}).status_code == 403
    assert c.put("/reader/choice", headers=h, json=dict(key=key, kind="cover", score=7, enabled=True)).status_code == 204
    assert c.get("/reader", headers=h).json()["story"] == {}
    assert c.put("/ratings/" + key, headers=h, json={"score": 9, "review": "Lovely!"}).status_code == 200
    state = c.get("/reader", headers=h).json()
    assert state["stats"]["story"]["median"] == 4.5
    assert state["stats"]["cover"]["average"] == 3.5
    assert key not in {t["id"] for t in c.get("/reader/catalog?mode=discover", headers=h).json()["items"]}
    _, second = register(c, "second")
    assert c.get("/reader", headers=second).json()["story"] == {}
    board = c.get("/fanboards/by/title/" + key).json()["id"]
    url = "/reader/rules/" + board
    assert c.put(url, headers=h, json={"rules": "No spoilers"}).status_code == 403
    _, admin = make_admin(c)
    assert c.put(url, headers=admin, json={"rules": "No spoilers"}).status_code == 200
    assert c.get(url).json()["rules"] == "No spoilers"
    post = c.post("/fanboards/" + board + "/posts", headers=h, json={"title": "Opening", "body": "Thoughts?"})
    path = "/posts/" + post.json()["id"]
    assert c.post(path + "/comments", headers=second, json={"body": "Great pacing"}).status_code == 201
    assert c.get(path).json()["comments"][0]["body"] == "Great pacing"
    feed = c.get("/reader/feed").json()[0]
    assert (feed["views"], feed["up"], feed["down"]) == (1, 0, 0)
    assert c.get("/reader/feed?mode=replies", headers=h).json()[0]["comment_count"] == 1
    assert c.get("/reader/feed?mode=mine", headers=second).json() == []
    assert c.post(path + "/delete", headers=h).is_success
    assert c.get("/reader/feed").json() == []


def test_archive_and_upgrade(product, monkeypatch):
    c = product
    _, admin = make_admin(c)
    u, h = register(c, "buyer")
    grant(c, admin, u, "tasting")
    assert service.archive_date(date(2024, 2, 29)) == date(2023, 2, 28)

    def read(i):
        return c.post("/reader/report", headers=h, json={"key": TITLES[i][0]})

    assert read(11).status_code == 404  # first observed the following day
    assert c.get("/reader", headers=h).json()["opened"] == []
    for i in (0, 1, 2, 3, 4, 0):
        r = read(i)
        assert r.status_code == 200, r.text
        assert "no-store" in r.headers["cache-control"]
        body = r.json()
        assert "model" not in body and "rating_mix" not in body and "sentiment" not in body
        assert body["rows"][-1]["date"] == "2026-09-23"
        if i == 0:
            assert len(body["rows"]) == 4 and body["rows"][-1]["views"] == 12001000
    assert read(5).status_code == 429
    monkeypatch.setattr(router, "today", lambda: date(2027, 9, 24))
    assert read(5).status_code == 200
    grant(c, admin, u, "full")
    full = read(2)
    assert full.status_code == 200, full.text
    assert full.json()["cutoff"] == full.json()["rows"][-1]["date"] == "2026-09-24"
    repo = c.app.state.ctx.reader
    uid = u["id"]
    for i in range(100):
        repo.change(uid, "tracking", str(i), True)
    repo.change(uid, "tracking", "0", True)
    with pytest.raises(RateLimited):
        repo.change(uid, "tracking", "one more", True)
    repo.change(uid, "tracking", "0", False)
    repo.change(uid, "tracking", "one more", True)
    grant(c, admin, u, "full", remove=True)
    assert not c.get("/reader", headers=h).json()["tracking"]
    grant(c, admin, u, "tasting", remove=True)
    assert read(2).status_code == 403


def test_parallel_receipts(product):
    _, admin = make_admin(product)
    u, _ = register(product, "parallel")
    grant(product, admin, u, "tasting")
    repo = product.app.state.ctx.reader
    repo.aliases = {"edition": "original"}
    uid, day = u["id"], "2027-09-23"

    def attempt(key):
        try:
            repo.change(uid, "opened", key, True, day=day)
            return 1
        except RateLimited:
            return 0

    assert attempt("edition") == attempt("original") == 1
    with ThreadPoolExecutor(6) as pool:
        assert sum(pool.map(attempt, map(str, range(15)))) == 4
    assert len(repo.state(uid, day)["opened"]) == 5


def test_public_rankings_and_reactions(product):
    c = product
    for asset in ("portal.js", "portal.css"):
        assert c.get("/assets/" + asset).status_code == 200
    key = TITLES[0][0]
    _, h = register(c, "rater")
    assert c.put("/ratings/" + key, headers=h, json={"score": 10}).status_code == 200
    result = c.get("/reader/charts?medium=Comics&days=7").json()
    assert result["items"][0]["id"] == key
    assert result["items"][0]["votes"] == 1
    assert all(row["group"] == "Comics" for row in result["items"])
    assert not {"views", "likes", "est_usd", "subscribers", "momentum_pct"} & result["items"][0].keys()
    assert c.get("/reader/charts?days=8").status_code == 422
    assert c.get("/reader/charts?order=gems").json()["total"] == 0
    assert c.get("/reader/title", params={"key": key}).json()["episodes"] == []
    body = dict(key=key, kind="reaction", enabled=True, score=3)
    assert c.put("/reader/choice", headers=h, json=body).status_code == 204
    assert c.get("/reader", headers=h).json()["reaction"][key] == 3
    assert c.app.state.ctx.reader.reaction_mix(key) is None
    assert c.put("/reader/choice", headers=h, json=dict(body, enabled=False)).status_code == 204
    assert c.get("/reader", headers=h).json()["reaction"] == {}


def test_demo_portal(product):
    from src.app.reader import portal
    from src.app.reader.sample import SampleMarket
    c = product
    ctx = c.app.state.ctx
    ctx.market = SampleMarket()
    for _ in range(2):
        portal.seed_demo(ctx, router.today())
    assert len(c.get("/reader/feed").json()) == 27
    assert len(c.get("/reader/updates").json()) == 47
    assert c.get("/reader/charts?medium=Novels").json()["total"] == 12
    _, h = register(c, "episode_reader")
    rating = dict(key="demo-0", episode=42, score=9)
    assert c.put("/reader/episode", json=rating).status_code == 401
    assert c.put("/reader/episode", headers=h, json=rating).status_code == 204
    endpoint = "/reader/title?key=demo-0"
    assert c.get(endpoint).json()["scores"]["42"] == {"stars": 4.5, "votes": 1, "own": None}
    assert c.get(endpoint, headers=h).json()["scores"]["42"]["own"] == 9
    assert c.put("/reader/episode", headers=h, json=dict(rating, episode=999)).status_code == 404
    assert c.put("/reader/episode", headers=h, json=dict(rating, score=None)).status_code == 204
    assert c.get(endpoint).json()["scores"] == {}


def test_profiles_lists_and_messages(product):
    c = product
    a, ah = register(c, "violet")
    b, bh = register(c, "solar")
    _, ch = register(c, "nova")
    key = TITLES[0][0]
    assert c.get("/reader/library").status_code == 401
    assert c.put("/ratings/" + key, headers=ah, json={"score": 8}).is_success
    assert c.put("/reader/choice", headers=ah, json=dict(kind="cover", key=key, score=6, enabled=True)).is_success
    assert "story" not in c.get("/reader/people/violet", headers=bh).json()
    prefs = {"bio": "Moon reader", "share": True, "progress": {key: "Reading"}, "minutes": {key: 25}}
    assert c.put("/reader/preferences", json=prefs, headers=ah).json() == {"revision": 1}
    assert c.put("/reader/preferences", json=prefs, headers=ah).status_code == 409
    profile = c.get("/reader/people/violet", headers=bh).json()
    assert profile["story"][key] == 8 and profile["cover"][key] == 6
    assert not {"minutes", "progress", "email"} & profile.keys()
    assert c.get("/reader/library", headers=ah).json()["preferences"]["minutes"][key] == 25
    assert c.get("/reader/title", params={"key": key}).json()["artwork"]["mean"] == 6
    lid = c.post("/lists", headers=ah, json={"name": "Favorites", "public": False}).json()["id"]
    assert c.post(f"/lists/{lid}/items", json=dict(title_key=key), headers=ah).is_success
    assert c.get("/reader/collections").json() == []
    assert c.get("/reader/library", headers=ah).json()["lists"][0]["items"] == [key]
    assert c.delete("/reader/collections/" + lid, headers=bh).status_code == 404
    assert c.put("/reader/collections/" + lid, headers=ah, json=dict(name="Shelf", public=True, items=[key])).is_success
    assert c.get("/reader/collections").json()[0]["name"] == "Shelf"
    assert c.put("/reader/people/solar", json=dict(enabled=True), headers=ah).is_success
    send = lambda: c.post("/reader/messages/solar", json=dict(body="What did you think?"), headers=ah)
    assert send().status_code == 403
    assert c.put("/reader/people/violet", json=dict(enabled=True), headers=bh).is_success
    assert send().status_code == 201
    assert c.get("/reader/messages", headers=ch).json() == []
    assert c.get("/reader/library", headers=bh).json()["unread"] == 1
    assert c.post("/reader/messages/violet/seen", headers=bh).is_success
    assert c.get("/reader/library", headers=bh).json()["unread"] == 0
    assert c.put("/reader/preferences", headers=bh, json={"chat": False}).is_success
    assert send().status_code == 403


def test_access_requests_and_board_permissions(product):
    c = product
    _, admin = make_admin(c)
    user, h = register(c, "moderator")
    _, other = register(c, "staffer")
    assert c.post("/reader/requests", headers=h, json=dict(plan="full", purpose="Marketing")).is_success
    assert c.get("/reader/requests", headers=h).status_code == 403
    assert c.get("/reader/requests", headers=admin).json()[0]["user_id"] == user["id"]
    assert c.get("/reader", headers=h).json()["plan"] == "reader"
    boards = [c.get("/fanboards/by/title/" + t[0]).json()["id"] for t in TITLES[:2]]
    for board in boards:
        assert c.put(f"/reader/boards/{board}/moderators", headers=admin, json=dict(handle="moderator", enabled=True)).is_success
    board = boards[0]
    post = c.post(f"/fanboards/{board}/posts", headers=other, json=dict(title="Question", body="Spoiler")).json()
    r = dict(target_type="post", target_id=post["id"], reason="Spoiler")
    assert c.post("/reports", headers=h, json=r).status_code == 202
    path = f"/reader/boards/{board}/reports"
    assert c.get(path, headers=other).status_code == 403
    assert c.get(path, headers=h).json()[0]["post"] == post["id"]
    assert c.post(f"/reader/boards/{boards[1]}/reports", headers=h, json=dict(r, action="remove")).status_code == 404
    assert c.post(path, headers=h, json=dict(r, action="remove")).is_success
    assert c.get("/posts/" + post["id"]).status_code == 404
