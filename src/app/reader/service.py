"""Public catalog projection, personal discovery and bounded commercial observations."""
from collections import defaultdict
from datetime import date, timedelta
from statistics import mean, median

from src.app.core.errors import NotFound, Unavailable
from src.app.reader.sample import BOOKS, SampleMarket, sample_series


def archive_date(day):
    try:
        return day.replace(year=day.year - 1)
    except ValueError:
        return day.replace(year=day.year - 1, day=28)


def card(row):
    # A positive allowlist also protects future warehouse additions.
    return dict(id=row["comic_id"], title=row.get("title") or "Untitled",
                publisher=row.get("publisher"), status=row.get("status"), author=row.get("author") or "Unknown creator",
                platform=row.get("platform") or row.get("source") or "Unknown platform",
                format=row.get("content_type") or "Other",
                language=row.get("language") or "Unspecified",
                theme=row.get("genre_en") or row.get("genre") or "Other",
                synopsis=row.get("synopsis") or "", cover=row.get("cover"), sprite=row.get("sprite"),
                artist=row.get("artist"), year=row.get("year"), tags=row.get("tags") or [])


def catalog(market):
    if isinstance(market, SampleMarket):
        return {r["comic_id"]: card(r) for r in BOOKS}

    def build():
        columns = ["comic_id", "title", "author", "platform", "source", "content_type",
                   "language", "genre", "genre_en", "synopsis", "cover", "publisher", "status"]
        frame = market.universe()
        return {r["comic_id"]: card(r) for r in frame.select(
            [c for c in columns if c in frame.columns]).iter_rows(named=True) if r["comic_id"]}
    return market._cached("reader_catalog", build)


def stats(votes):
    stars = [score / 2 for score in votes.values()]
    n = len(stars)
    return dict(count=n, average=round(mean(stars), 2) if n else None,
                median=median(stars) if n else None,
                weighted=round((sum(stars) + 17.5) / (n + 5), 2) if n else None,
                high=round(100 * sum(x >= 4 for x in stars) / n) if n else None,
                top=sorted(votes, key=votes.get, reverse=True)[:5])


def recommend(cards, votes, passed):
    weights = defaultdict(float)
    features = {"theme": 4, "format": 2, "language": 1, "platform": .5}
    for key, score in votes.items():
        if key in cards:
            for feature, weight in features.items():
                value = cards[key][feature]
                if value not in ("Unspecified", "Other", "Unknown platform"):
                    weights[feature, value] += weight * (score / 2 - 3)

    def strength(t):
        return sum(weights[k, t[k]] for k in features)

    skip = set(votes) | set(passed)
    picks = sorted((t for key, t in cards.items() if key not in skip),
                   key=lambda t: (-strength(t), t["title"].casefold()))
    result = []
    for t in picks:
        matches = [t[k] for k in features if weights[k, t[k]] > 0]
        result.append(dict(t, reason="Matches your ratings · " + " / ".join(matches[:2])) if matches else t)
    return result


def observations(market, key, cutoff, since):
    if isinstance(market, SampleMarket):
        t = market.title(key)
        return t["title"], sample_series(t["sprite"], cutoff, (cutoff - since).days + 1)
    wh = market.wh
    have = wh.columns("fact_title_daily")
    if not {"comic_id", "date", "title", "scraped_at", "views"} <= have:
        raise Unavailable("Dated observations with collection times are required")
    metrics = ", ".join(name if name in have else "NULL AS " + name
                        for name in ("views", "likes", "subscribers", "comments"))
    # No joins with the current title dimension for historical lookups.
    rows = wh.frame(f"""
        SELECT title, CAST(date AS VARCHAR) AS date, {metrics}
        FROM fact_title_daily
        WHERE comic_id = ? AND date BETWEEN ? AND ? AND scraped_at < ?
        QUALIFY row_number() OVER (PARTITION BY date ORDER BY scraped_at DESC) = 1
        ORDER BY date
        """, [key, since, cutoff, cutoff + timedelta(days=1)]).to_dicts()
    if not rows:
        raise NotFound("No observations for this period")
    title = rows[-1]["title"]
    for row in rows:
        del row["title"]
    return title, rows


def report(ctx, key, plan, today, days):
    archive = plan == "tasting"
    cutoff = archive_date(today) if archive else today
    if not archive and not isinstance(ctx.market, SampleMarket):
        # Bound each series to its actual latest observation. Never label a stale
        # series as current or silently move the fixed Tasting archive date.
        wh = ctx.market.wh
        if {"comic_id", "date", "scraped_at"} <= wh.columns("fact_title_daily"):
            latest = wh.frame("""
                SELECT CAST(max(date) AS VARCHAR) AS latest FROM fact_title_daily
                WHERE comic_id = ? AND date <= ? AND scraped_at < ?
                """, [key, today, today + timedelta(days=1)])["latest"][0]
            if latest:
                cutoff = date.fromisoformat(latest)
    title, rows = observations(ctx.market, key, cutoff, cutoff - timedelta(days=days - 1))
    if archive and rows[-1]["date"] != cutoff.isoformat():
        raise NotFound("No snapshot on the archive date. No allowance used.")
    result = dict(id=key, title=title, cutoff=cutoff.isoformat(), rows=rows,
                  sample=isinstance(ctx.market, SampleMarket))
    if not archive:
        result["sentiment"] = ctx.reader.reaction_mix(key)
        scores = ctx.fan.repo.scores(key)
        if len(scores) >= 10:
            result["rating_mix"] = dict(high=sum(n >= 8 for n in scores),
                                        middle=sum(5 <= n < 8 for n in scores),
                                        low=sum(n < 5 for n in scores))
        if not result["sample"]:
            result["model"] = ctx.valuation.value(ctx.market.title(key))
    return result
