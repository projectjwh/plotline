"""Public charts, edition details and reader activity. No paid warehouse measures."""
from collections import defaultdict
from datetime import timedelta

from src.app.reader.sample import SampleMarket

HEADLINES = [
    ("Why the clock in Night Courier runs five minutes slow", "The station clock and Mira’s ticket disagree. Revisit the opening scene before reading the latest thread."),
    ("Side B opens a listening club", "The creative team invites readers to suggest the next record for the shop window."),
    ("Crown of Ash returns to the forest", "The next arc follows the queen through her first winter without her memories."),
    ("Orbit Nine sets a finale date", "The final transmission will arrive with a double-length episode and a creator note."),
    ("The Sixth Door gets a reading guide", "Our guide traces the archive’s layout without revealing what lies beyond the last door."),
    ("Iron Vow heads to print", "The collected edition includes sketches of all eleven banners."),
    ("August Letters blooms in a new edition", "A flower index accompanies the new collection, with one entry for each delivery."),
    ("Borrowed Hours revisits the first case", "Ken Yu returns to the reflection in the window and the missing witness."),
    ("Tidekeeper adds a map of the drowned islands", "The extra chapter pairs a hand-drawn map with the prince’s navigation notes."),
]


def editorial(ctx, cards, today):
    if isinstance(ctx.market, SampleMarket):
        out = []
        for i, (headline, body) in enumerate(HEADLINES):
            key = f"demo-{i}"
            official = i in (1, 3, 5, 8)
            out.append(dict(key=key, kind="Notice" if official else "Editorial",
                            source=cards[key]["platform"] if official else "Plotline desk",
                            headline=headline, body=body, date=str(today - timedelta(days=i // 2))))
            out.append(dict(key=key, kind="Release", source=cards[key]["platform"],
                            headline="Finale" if i == 3 else f"Episode {43-i}",
                            body="", date=str(today + timedelta(days=i))))
        return out
    return [dict(key=r["key"], kind=r["kind"], source=str(r["source"]), headline=str(r["headline"]),
                 body=str(r.get("body", "")), date=str(r["date"]))
            for r in ctx.reader.editorial if r.get("key") in cards and
            (r["kind"] == "Release" or str(r["date"]) <= str(today))]


def episodes(market, key):
    if isinstance(market, SampleMarket):
        return list(range(42 - market.title(key)["sprite"], 0, -1))
    wh = market.wh
    if "fact_episode" not in wh.tables() or not {"episode_no", "comic_id"} <= wh.columns("fact_episode"):
        return []
    return wh.frame("""SELECT DISTINCT episode_no FROM fact_episode
                       WHERE comic_id=? AND episode_no IS NOT NULL ORDER BY episode_no DESC""",
                    [key])["episode_no"].to_list()


def kind(t):
    name = t["format"].lower()
    if "novel" in name or "fiction" in name:
        return "Novels"
    if any(x in name for x in ("comic", "toon", "manga", "manhwa")):
        return "Comics"
    return "Other"


def signals(ctx, days, today):
    since = str(today - timedelta(days=days - 1))
    with ctx.reader.transaction() as q:
        # Same prior and verified-owner exclusion as the title rating.
        cfg = ctx.policy.app("fan", default={})
        m, w = cfg.get("rating_prior_mean", 7), cfg.get("rating_prior_weight", 20)
        votes = {k: (round((s + w * m) / (n + w) / 2, 2), n) for k, s, n in q(
            "SELECT title_key,sum(score),count(*) FROM ratings WHERE NOT is_owner GROUP BY title_key")}
        activity = dict(q("""SELECT ref,count(*) FROM (
            SELECT b.ref FROM fanboards b JOIN posts p ON p.fanboard_id=b.id
              WHERE b.kind='title' AND p.deleted_at IS NULL AND p.created_at>=?
            UNION ALL
            SELECT b.ref FROM fanboards b JOIN posts p ON p.fanboard_id=b.id JOIN comments c ON c.post_id=p.id
              WHERE b.kind='title' AND p.deleted_at IS NULL AND c.deleted_at IS NULL AND c.created_at>=?
            ) AS activity GROUP BY ref""", since, since))
    return votes, activity


def ranked(cards, votes, activity, order):
    result = []
    for t in cards:
        score, count = votes.get(t["id"], (None, 0))
        posts = activity.get(t["id"], 0)
        if order == "gems" and not (3 <= count <= 50 and score >= 3.5):
            continue
        result.append(dict(t, stars=score, votes=count, posts=posts, group=kind(t)))
    result.sort(key=lambda t: t["title"].casefold())
    if order != "title":
        result.sort(key=lambda t: (t["posts"], t["stars"] or 0, t["votes"]) if order == "posts"
                    else (t["stars"] or 0, t["votes"]), reverse=True)
    return result


def group_rows(rows, field, order):
    groups = defaultdict(list)
    for row in rows:
        groups[row[field]].append(row)
    result = []
    for name, items in groups.items():
        scores = [t["stars"] for t in items if t["stars"] is not None]
        result.append(dict(name=name, size=len(items), items=items[:3],
                           stars=round(sum(scores) / len(scores), 2) if scores else None,
                           posts=sum(t["posts"] for t in items)))
    return sorted(result, key=lambda g: (g["posts" if order == "posts" else "stars"] or 0, g["size"]),
                  reverse=True)


def threads(ctx, mode, uid, limit=30):
    filters, params = "", []
    if mode in ("following", "mine", "replies"):
        if not uid:
            return []
        filters = {"following": " AND b.ref IN (SELECT target_ref FROM follows WHERE user_id=? AND target_type='title')",
                   "mine": " AND p.user_id=?",
                   "replies": " AND p.user_id=? AND c.id IS NOT NULL AND (c.user_id IS NULL OR c.user_id<>?)"}[mode]
        params = [uid, uid] if mode == "replies" else [uid]
    elif mode == "guides":
        filters = " AND substr(p.title,1,7)='[Guide]'"
    elif mode == "popular":
        filters = " AND p.is_concept"
    sort = "count(c.id) DESC," if mode == "most" else ""
    with ctx.reader.transaction() as q:
        result = q(f"""SELECT b.ref,b.name,p.id,p.title,coalesce(u.handle,p.anon_nick),
            p.created_at,count(c.id),max(c.created_at),p.up,p.down,p.views,p.is_notice,p.is_concept,p.user_id
            FROM posts p JOIN fanboards b ON p.fanboard_id=b.id
            LEFT JOIN users u ON p.user_id=u.id
            LEFT JOIN comments c ON c.post_id=p.id AND c.deleted_at IS NULL
            WHERE b.kind='title' AND p.deleted_at IS NULL {filters}
            GROUP BY b.ref,b.name,p.id,p.title,u.handle,p.anon_nick,p.created_at,p.up,p.down,p.views,p.is_notice,p.is_concept,p.user_id
            ORDER BY {sort} coalesce(max(c.created_at),p.created_at) DESC, p.id LIMIT ?""", *params, limit)
        return [dict(key=k, work=name, id=i, title=title, author=dict(name=author, guest=not uid),
                     created_at=str(created), updated=str(last or created), comment_count=n, up=up, down=down, views=views,
                     is_notice=bool(notice), is_concept=bool(concept))
                for k, name, i, title, author, created, n, last, up, down, views, notice, concept, uid in result]


def seed_demo(ctx, day):
    """Add fictional community examples once, only to the dedicated local demo."""
    if not isinstance(ctx.market, SampleMarket):
        raise ValueError("Sample catalog required")
    from datetime import datetime, time
    from secrets import token_urlsafe
    start = datetime.combine(day, time.min)
    prompts = [
        "Did you catch the date on Mira’s ticket?", "Which track belongs on the B side?",
        "What memory would you trade for the forest?", "Was the ninth orbit real?",
        "Is the cat leading us in circles?", "Why did he bring only one banner?",
        "What would you tell your future self?", "Watch the reflection in the window",
        "Which island would you save first?",
    ]
    with ctx.reader.transaction("demo-seed") as q:
        if q("SELECT 1 FROM users WHERE id='demo-fan-0'").fetchone():
            return
        for j in range(12):
            # No shared demo login. The generated secrets are discarded.
            uid = f"demo-fan-{j}"
            secret = ctx.identity.provider.hash_password(token_urlsafe(32))
            q("""INSERT INTO users (id,email,handle,password_hash,is_admin,created_at)
                VALUES (?,?,?,?,FALSE,?)""", uid, f"demo{j}@plotline.invalid", f"Demo Fan {j+1}", secret, start)
        for i, prompt in enumerate(prompts):
            key = f"demo-{i}"
            board = q("SELECT id FROM fanboards WHERE kind='title' AND ref=?", key).fetchone()
            bid = board[0] if board else f"demo-board-{i}"
            if not board:
                q("INSERT INTO fanboards (id,kind,ref,name,created_at) VALUES (?,'title',?,?,?)",
                  bid, key, ctx.market.title(key)["title"], start)
            for j in range(12-i):
                q("""INSERT INTO ratings (user_id,title_key,score,is_owner,created_at,updated_at)
                    VALUES (?,?,?,FALSE,?,?)""", f"demo-fan-{j}", key, 10-(j+i)%(3+i%4), start, start)
            when = start - timedelta(hours=i*6)
            q("""INSERT INTO posts (id,fanboard_id,user_id,voter_key,ip_prefix,ip_hash,title,body,up,down,views,
                is_concept,is_notice,created_at) VALUES (?,?,?,?,'demo','demo',?,?,0,0,0,FALSE,FALSE,?)""",
              f"demo-post-{i}", bid, f"demo-fan-{i}", f"u:demo-fan-{i}", prompt,
              ctx.market.title(key)["synopsis"] + " " + prompt, when)
            for j in range((9-i)%5):
                n = i+j+1
                q("""INSERT INTO comments (id,post_id,user_id,voter_key,ip_prefix,ip_hash,body,up,down,created_at)
                     VALUES (?,?,?,?,'demo','demo',?,0,0,?)""", f"demo-reply-{i}-{j}", f"demo-post-{i}", f"demo-fan-{n}",
                  f"u:demo-fan-{n}", ["I missed this on my first read.", "The cover gave it away for me.",
                  "I want to hear the creator’s take.", "I’m rereading the opening now."][j],
                  when+timedelta(seconds=j+1))
