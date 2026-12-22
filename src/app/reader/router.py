from datetime import datetime, timezone
from pathlib import Path
from random import SystemRandom
from typing import Literal

from fastapi import APIRouter, Depends, Query, Response
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field

from src.app.core.errors import Forbidden, Invalid, NotFound, RateLimited
from src.app.deps import get_ctx, signed_in, viewer
from src.app.reader import service
from src.app.reader.sample import SampleMarket

router = APIRouter()
WEB = Path(__file__).parent / "web"


def today():
    return datetime.now(timezone.utc).date()


@router.get("/", include_in_schema=False)
def index():
    return FileResponse(WEB / "index.html")


def reader_state(ctx, v, day):
    if not v.user_id:
        return dict(plan="reader", story={}, cover={}, reaction={}, passed=[], saved=[], opened=[], tracking=[], follows=[])
    state = ctx.reader.state(v.user_id, day.isoformat())
    ratings = ctx.fan.repo.user_ratings(v.user_id)
    state["story"] = {r["title_key"]: r["score"] for r in ratings}
    state["reviews"] = {r["title_key"]: r["review"] for r in ratings if r["review"]}
    state["follows"] = [r["target_ref"] for r in ctx.fan.following(v) if r["target_type"] == "title"]
    return state


@router.get("/reader")
def home(v=Depends(viewer), ctx=Depends(get_ctx)):
    day = today()
    state = reader_state(ctx, v, day)
    cards = service.catalog(ctx.market)
    owned = set(state["story"]) | set(state["cover"]) | set(state["saved"] + state["passed"] + state["follows"] + state["tracking"])
    facets = {k: sorted({t[k] for t in cards.values()}) for k in ("theme", "language", "platform", "format")}
    return dict(**state, stats={s: service.stats(state[s]) for s in ("story", "cover")},
                handle=v.user["handle"] if v.user else None, sample=isinstance(ctx.market, SampleMarket),
                tracked_aliases=[k for k, primary in ctx.reader.aliases.items() if primary in state["tracking"]],
                facets=facets, works=[cards[k] for k in sorted(owned) if k in cards],
                cutoff=service.archive_date(day) if state["plan"] == "tasting" else day)


@router.get("/reader/catalog")
def browse(mode: Literal["catalog", "discover", "random", "recent"] = "catalog",
           scope: Literal["story", "cover"] = "story", q: str = "", theme: str = "", language: str = "",
           platform: str = "", format: str = "", offset: int = Query(0, ge=0),
           limit: int = Query(30, ge=1, le=100), v=Depends(viewer), ctx=Depends(get_ctx)):
    cards = service.catalog(ctx.market)
    if mode in ("discover", "random"):
        state = reader_state(ctx, v, today())
        rows = service.recommend(cards, state[scope], state["passed"])
        if mode == "random":
            SystemRandom().shuffle(rows)
    elif mode == "recent" and not isinstance(ctx.market, SampleMarket):
        rows = [cards[t["comic_id"]] for t in ctx.market.listings(30) if t["comic_id"] in cards]
    else:
        rows = sorted(cards.values(), key=lambda t: (t["title"].casefold(), t["id"]))
    filters = dict(theme=theme, language=language, platform=platform, format=format)
    rows = [t for t in rows if all(not val or t[k] == val for k, val in filters.items())
            and q.casefold() in (t["title"] + " " + t["author"]).casefold()]
    return dict(total=len(rows), items=rows[offset:offset + limit])


@router.get("/reader/title")
def detail(key: str, ctx=Depends(get_ctx)):
    return dict(work=service.card(ctx.market.title(key)), rating=ctx.fan.rating_summary(key),
                reviews=ctx.fan.reviews(key, 20))


class Choice(BaseModel):
    key: str = Field(min_length=1, max_length=255)
    kind: Literal["cover", "reaction", "saved", "passed", "tracking"]
    enabled: bool
    score: int | None = Field(default=None, ge=1, le=10, strict=True)


@router.put("/reader/choice", status_code=204)
def choose(body: Choice, v=Depends(signed_in), ctx=Depends(get_ctx)):
    if body.enabled and not ctx.market.title_exists(body.key):
        raise NotFound("Unknown work")
    if body.kind == "cover" and body.enabled and body.score is None:
        raise Invalid("A cover rating is required")
    if body.kind == "reaction" and body.enabled and body.score not in (1, 2, 3):
        raise Invalid("Choose positive, mixed or negative")
    ctx.reader.change(v.user_id, body.kind, body.key, body.enabled,
                      body.score if body.kind == "cover" else None)
    return Response(status_code=204)


@router.post("/reader/revisit", status_code=204)
def revisit(v=Depends(signed_in), ctx=Depends(get_ctx)):
    ctx.reader.revisit(v.user_id)
    return Response(status_code=204)


class RuleText(BaseModel):
    rules: str = Field(max_length=1000)


@router.get("/reader/rules/{board}")
def rules(board: str, v=Depends(viewer), ctx=Depends(get_ctx)):
    return {"rules": ctx.reader.rules(board), "editable": ctx.community._can_moderate(v, board)}


@router.put("/reader/rules/{board}")
def update_rules(board: str, body: RuleText, v=Depends(signed_in), ctx=Depends(get_ctx)):
    if not ctx.community._can_moderate(v, board):
        raise Forbidden("Board moderator required")
    ctx.community._fanboard(board)
    return {"rules": ctx.reader.rules(board, body.rules.strip())}


@router.get("/reader/research-catalog")
def research_catalog(q: str = Query("", max_length=120), v=Depends(signed_in), ctx=Depends(get_ctx)):
    day = today()
    plan = ctx.reader.state(v.user_id, day.isoformat())["plan"]
    if plan == "reader":
        raise Forbidden("A paid research plan is required")
    if plan == "full" or isinstance(ctx.market, SampleMarket):
        rows = service.catalog(ctx.market).values()
        return [{"id": t["id"], "title": t["title"]} for t in rows
                if q.casefold() in t["title"].casefold()][:25]
    cutoff = service.archive_date(day)
    from datetime import timedelta
    return ctx.market.wh.frame("""
        WITH observed AS (
            SELECT comic_id AS id, title FROM fact_title_daily
            WHERE date = ? AND scraped_at < ? AND title IS NOT NULL
            QUALIFY row_number() OVER (PARTITION BY comic_id ORDER BY scraped_at DESC) = 1
        )
        SELECT id, title FROM observed WHERE contains(lower(title), lower(?))
        ORDER BY title, id LIMIT 25
        """, [cutoff, cutoff + timedelta(days=1), q]).to_dicts()


class RequestReport(BaseModel):
    key: str = Field(min_length=1, max_length=255)
    days: Literal[30, 90, 365] = 30


@router.post("/reader/report")
def open_report(body: RequestReport, v=Depends(signed_in), ctx=Depends(get_ctx)):
    day = today()
    state = ctx.reader.state(v.user_id, day.isoformat())
    plan = state["plan"]
    if plan not in ("tasting", "full"):
        raise Forbidden("A paid research plan is required")
    if plan == "tasting" and len(state["opened"]) >= 5 and ctx.reader.aliases.get(body.key, body.key) not in state["opened"]:
        raise RateLimited("Five works opened today. Your allowance resets at midnight UTC.")
    response = JSONResponse(service.report(ctx, body.key, plan, day, body.days))
    if plan == "tasting":
        ctx.reader.change(v.user_id, "opened", body.key, True, day=day.isoformat())
    return response


def mount(app):
    from fastapi.staticfiles import StaticFiles
    from src.app.reader.repo import ReaderRepo

    app.state.ctx.reader = ReaderRepo(app.state.ctx.engine)
    app.state.ctx.reader.aliases = app.state.ctx.policy.load("entitlements").get("confirmed_listings", {})
    app.description = "Plotline reader community and subscription research"
    app.include_router(router)
    app.mount("/assets", StaticFiles(directory=WEB), name="reader-assets")

    @app.middleware("http")
    async def private_responses(request, call_next):
        response = await call_next(request)
        response.headers["Cache-Control"] = "private, no-store"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Content-Type-Options"] = "nosniff"
        if request.url.path in ("/", "/assets/index.html"):
            response.headers["Content-Security-Policy"] = (
                "default-src 'self'; img-src 'self' https:; style-src 'self' 'unsafe-inline'; "
                "object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
        return response
