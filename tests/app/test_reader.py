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
    assert read(2).json()["rows"][-1]["date"] == "2026-09-24"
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
