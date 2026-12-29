"""Fictional local development catalog. Isolated from the warehouse."""
from datetime import timedelta

from src.app.core.errors import NotFound

import json
from pathlib import Path

BOOKS = json.loads((Path(__file__).parent / "web" / "catalog.json").read_text(encoding="utf8"))


class SampleMarket:
    def title(self, key):
        for item in BOOKS:
            if item["comic_id"] == key:
                return item
        raise NotFound("Unknown sample title")

    def title_exists(self, key):
        return any(item["comic_id"] == key for item in BOOKS)


def sample_series(i, cutoff, days=30):
    # Deterministic fictional cumulative counters; overlapping windows agree.
    rows = []
    for j in reversed(range(days)):
        day = cutoff - timedelta(days=j)
        t = day.toordinal() - 730000
        views = (17 + i % 13) * t + (t // (6 + i % 5)) * (55 + i * 3)
        rows.append(dict(date=day.isoformat(), views=views, likes=views // (12+i%8),
                         subscribers=views // (30+i%12), comments=views // (110+i%45)))
    return rows
