"""Fictional local development catalog. Isolated from the warehouse."""
from datetime import timedelta

from src.app.core.errors import NotFound

BOOKS = [
    {
        "comic_id": "demo-0",
        "title": "Night Courier",
        "author": "Juno Park",
        "genre": "Sci-fi",
        "language": "Korean",
        "platform": "Page Stack",
        "content_type": "Webtoon",
        "synopsis": "Mira has one delivery left when the city clocks fall five minutes behind. Her destination is a station that closed years ago.",
        "sprite": 0
    },
    {
        "comic_id": "demo-1",
        "title": "Side B",
        "author": "Nao Sato",
        "genre": "Romance",
        "language": "Japanese",
        "platform": "Panel House",
        "content_type": "Comic",
        "synopsis": "Two strangers leave notes inside the sleeves of secondhand records. Neither knows that the other works across the street.",
        "sprite": 1
    },
    {
        "comic_id": "demo-2",
        "title": "Crown of Ash",
        "author": "Min Han",
        "genre": "Fantasy",
        "language": "Korean",
        "platform": "Ink Lane",
        "content_type": "Web novel",
        "synopsis": "Each autumn a queen must give up one memory to save her forest. This year the trees ask for a name.",
        "sprite": 2
    },
    {
        "comic_id": "demo-3",
        "title": "Orbit Nine",
        "author": "Aya Lee",
        "genre": "Sci-fi",
        "language": "English",
        "platform": "Panel House",
        "content_type": "Comic",
        "synopsis": "A station goes silent just before sunrise. Its last message is in an astronaut’s voice, recorded before she was born.",
        "sprite": 3
    },
    {
        "comic_id": "demo-4",
        "title": "The Sixth Door",
        "author": "Remy Lu",
        "genre": "Mystery",
        "language": "English",
        "platform": "Ink Lane",
        "content_type": "Web novel",
        "synopsis": "A black cat leads a runaway archivist to a door that opens onto someone else’s childhood.",
        "sprite": 4
    },
    {
        "comic_id": "demo-5",
        "title": "Iron Vow",
        "author": "Rei Mori",
        "genre": "Fantasy",
        "language": "Japanese",
        "platform": "Panel House",
        "content_type": "Comic",
        "synopsis": "A swordsman crosses the winter pass with eleven banners and a promise to bring one home.",
        "sprite": 5
    },
    {
        "comic_id": "demo-6",
        "title": "August Letters",
        "author": "June Song",
        "genre": "Romance",
        "language": "Korean",
        "platform": "Page Stack",
        "content_type": "Webtoon",
        "synopsis": "For one last summer, two friends run a flower shop that delivers letters to their future selves.",
        "sprite": 6
    },
    {
        "comic_id": "demo-7",
        "title": "Borrowed Hours",
        "author": "Ken Yu",
        "genre": "Mystery",
        "language": "Japanese",
        "platform": "Page Stack",
        "content_type": "Webtoon",
        "synopsis": "Every time it rains, a detective can reclaim a lost hour. Each borrowed hour removes a witness.",
        "sprite": 7
    },
    {
        "comic_id": "demo-8",
        "title": "Tidekeeper",
        "author": "Eden Yu",
        "genre": "Fantasy",
        "language": "English",
        "platform": "Ink Lane",
        "content_type": "Web novel",
        "synopsis": "A prince who can read the stars beneath the sea has to choose which island the next tide will spare.",
        "sprite": 8
    }
]


class SampleMarket:
    def title(self, key):
        for item in BOOKS:
            if item["comic_id"] == key:
                return item
        raise NotFound("Unknown sample title")

    def title_exists(self, key):
        return any(item["comic_id"] == key for item in BOOKS)


def sample_series(i, cutoff):
    levels = [51, 53, 54, 56, 57, 61, 63, 64, 70, 72, 74, 75, 78, 83, 85,
              88, 90, 91, 93, 96, 98, 101, 105, 107, 108, 112, 115, 121, 124, 128]
    rows = []
    for j, level in enumerate(levels):
        day = cutoff - timedelta(days=len(levels) - j - 1)
        views = (level + (day.year - 2000) * 10) * (560 + 40 * i)
        rows.append(dict(date=day.isoformat(), views=views, likes=views // 14,
                         subscribers=views // 38, comments=views // 130))
    return rows
