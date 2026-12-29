"""Reader-owned library, profiles, mutual messages and access requests."""
import json
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Query, Response
from pydantic import BaseModel, Field

from src.app.admin.router import admin
from src.app.core.db import new_id, now
from src.app.core.errors import Forbidden, Invalid, NotFound, RateLimited, Conflict
from src.app.deps import get_ctx, signed_in, viewer
from src.app.reader import service

router = APIRouter(prefix="/reader", tags=["Reader library"])


def install(repo):
    with repo.transaction() as q:
        q("""CREATE TABLE IF NOT EXISTS reader_profile (
           account VARCHAR(32) PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
           preferences TEXT NOT NULL, revision INTEGER NOT NULL)""")
        q("""CREATE TABLE IF NOT EXISTS reader_people (
           account VARCHAR(32) REFERENCES users(id) ON DELETE CASCADE,
           person VARCHAR(32) REFERENCES users(id) ON DELETE CASCADE,
           PRIMARY KEY(account, person))""")
        q("""CREATE TABLE IF NOT EXISTS reader_messages (
           id VARCHAR(32) PRIMARY KEY,
           sender VARCHAR(32) REFERENCES users(id) ON DELETE CASCADE,
           recipient VARCHAR(32) REFERENCES users(id) ON DELETE CASCADE,
           sent_at TIMESTAMP NOT NULL, body TEXT NOT NULL, seen BOOLEAN NOT NULL)""")
        q("CREATE INDEX IF NOT EXISTS reader_inbox ON reader_messages (recipient, sent_at)")
        q("CREATE INDEX IF NOT EXISTS reader_outbox ON reader_messages (sender, sent_at)")
        q("""CREATE TABLE IF NOT EXISTS reader_requests (
           account VARCHAR(32) PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
           plan VARCHAR(12) NOT NULL, purpose VARCHAR(32) NOT NULL, requested_at TIMESTAMP NOT NULL)""")


class Preferences(BaseModel):
    bio: str = Field(default="", max_length=200)
    share: bool = False
    chat: bool = True
    themes: list[str] = Field(default_factory=list, max_length=40)
    excluded: list[str] = Field(default_factory=list, max_length=40)
    recent: list[str] = Field(default_factory=list, max_length=60)
    menu: list[str] = Field(default_factory=list, max_length=12)
    progress: dict[str, Literal["Reading", "Completed", "Paused"]] = Field(default_factory=dict)
    minutes: dict[str, int] = Field(default_factory=dict)
    bookmarks: list[str] = Field(default_factory=list, max_length=3000)
    alerts: list[str] = Field(default_factory=list, max_length=3000)
    seen: list[str] = Field(default_factory=list, max_length=1000)
    dates: dict[str, str] = Field(default_factory=dict)
    groups: list[str] = Field(default_factory=list, max_length=200)
    draft: dict[str, str] = Field(default_factory=dict)
    thresholds: dict[str, int] = Field(default_factory=dict)
    activity: list[dict[str, str]] = Field(default_factory=list, max_length=300)
    revision: int = Field(default=0, ge=0)


def preferences(q, account):
    row = q("SELECT preferences,revision FROM reader_profile WHERE account=?", account).fetchone()
    return dict(json.loads(row[0]), revision=row[1]) if row else Preferences().model_dump()


@router.put("/preferences")
def save_preferences(body: Preferences, v=Depends(signed_in), ctx=Depends(get_ctx)):
    data = body.model_dump(exclude={"revision"})
    serialized = json.dumps(data, ensure_ascii=False)
    if len(serialized.encode()) > 262144 or any(n < 0 or n > 1000000 for n in body.minutes.values()):
        raise Invalid("Remove some activity before saving")
    with ctx.reader.transaction(v.user_id) as q:
        if preferences(q, v.user_id)["revision"] != body.revision:
            raise Conflict("Another tab changed this library. Refresh to load its edits.")
        q("""INSERT INTO reader_profile (account,preferences,revision) VALUES (?,?,?)
          ON CONFLICT(account) DO UPDATE SET preferences=excluded.preferences, revision=excluded.revision""",
          v.user_id, serialized, body.revision + 1)
    return {"revision": body.revision + 1}


def collections(q, account, public=False):
    clause = "WHERE l.public" if public else "WHERE l.user_id=?"
    rows = q(f"""SELECT l.id, l.name, l.public, u.handle, i.title_key, i.note
                FROM lists l JOIN users u ON u.id=l.user_id LEFT JOIN list_items i ON l.id=i.list_id
                {clause} ORDER BY l.created_at DESC, l.id, i.pos LIMIT 3000""",
             *([] if public else [account]))
    groups = {}
    for lid, name, visible, owner, key, note in rows:
        group = groups.setdefault(lid, dict(id=lid, name=name, public=bool(visible), owner=owner, items=[], notes={}))
        if key:
            group["items"].append(key)
            if note:
                group["notes"][key] = note
    return list(groups.values())


@router.get("/collections")
def public_collections(ctx=Depends(get_ctx)):
    with ctx.reader.transaction() as q:
        return collections(q, None, True)


class EditList(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    public: bool
    items: list[str] | None = None


@router.put("/collections/{lid}")
def edit_collection(lid: str, body: EditList, v=Depends(signed_in), ctx=Depends(get_ctx)):
    if not body.name.strip():
        raise Invalid("Choose a collection name")
    with ctx.reader.transaction(v.user_id) as q:
        if not q("SELECT 1 FROM lists WHERE id=? AND user_id=?", lid, v.user_id).fetchone():
            raise NotFound("Collection not found")
        q("UPDATE lists SET name=?,public=? WHERE id=?", body.name.strip(), body.public, lid)
        if body.items is not None:
            existing = {r[0] for r in q("SELECT title_key FROM list_items WHERE list_id=?", lid)}
            if existing != set(body.items) or len(existing) != len(body.items):
                raise Conflict("Collection changed. Refresh before sorting.")
            for index, key in enumerate(body.items):
                q("UPDATE list_items SET pos=? WHERE list_id=? AND title_key=?", index, lid, key)
    return Response(status_code=204)


@router.delete("/collections/{lid}")
def delete_collection(lid: str, v=Depends(signed_in), ctx=Depends(get_ctx)):
    with ctx.reader.transaction(v.user_id) as q:
        if not q("SELECT 1 FROM lists WHERE id=? AND user_id=?", lid, v.user_id).fetchone():
            raise NotFound("Collection not found")
        q("DELETE FROM list_items WHERE list_id=?", lid)
        q("DELETE FROM lists WHERE id=?", lid)
    return Response(status_code=204)


@router.get("/library")
def library(v=Depends(signed_in), ctx=Depends(get_ctx)):
    uid = v.user_id
    with ctx.reader.transaction() as q:
        data = dict(preferences=preferences(q, uid), lists=collections(q, uid),
                    people=[h for h, in q("""SELECT u.handle FROM reader_people p JOIN users u ON p.person=u.id
                        WHERE p.account=? ORDER BY u.handle""", uid)],
                    followers=[h for h, in q("""SELECT u.handle FROM reader_people p JOIN users u ON p.account=u.id
                        WHERE p.person=? ORDER BY u.handle""", uid)],
                    authors=[h for h, in q("SELECT target_ref FROM follows WHERE user_id=? AND target_type='author'", uid)],
                    wishes=[dict(key=k, medium=m) for k, m in q("SELECT title_key,medium FROM wishlist_votes WHERE user_id=?", uid)],
                    episodes=[dict(key=k, episode=e, score=s) for k, e, s in q(
                        "SELECT work,episode,score FROM episode_votes WHERE account=?", uid)],
                    unread=q("SELECT count(*) FROM reader_messages WHERE recipient=? AND NOT seen", uid).fetchone()[0],
                    requested=[dict(plan=p, purpose=t) for p, t in q(
                        "SELECT plan,purpose FROM reader_requests WHERE account=?", uid)],
                    isAdmin=v.is_admin)
        return data


@router.get("/people")
def find_people(q: str = Query(min_length=2, max_length=30), ctx=Depends(get_ctx)):
    with ctx.reader.transaction() as query:
        # Literal prefix matching. Handles only, never email addresses.
        return [r[0] for r in query("""SELECT handle FROM users
                   WHERE lower(substr(handle,1,?))=lower(?) ORDER BY handle LIMIT 10""", len(q), q)]


@router.get("/people/{handle}")
def profile(handle: str, v=Depends(viewer), ctx=Depends(get_ctx)):
    uid = ctx.identity.by_handle(handle)["id"]
    public = ctx.fan.profile(uid, v)
    with ctx.reader.transaction() as q:
        prefs = preferences(q, uid)
        public.update(bio=prefs.get("bio", ""), followers=q(
            "SELECT count(*) FROM reader_people WHERE person=?", uid).fetchone()[0])
        if prefs.get("share") or uid == v.user_id:
            public["story"] = dict(q("""SELECT title_key,score FROM ratings
                WHERE user_id=? AND NOT is_owner ORDER BY updated_at DESC LIMIT 500""", uid))
            public["cover"] = dict(q("""SELECT work,score FROM reader_items
                WHERE account=? AND kind='cover' LIMIT 500""", uid))
    if "story" in public:
        cards = service.catalog(ctx.market)
        public["works"] = [cards[k] for k in dict.fromkeys([*public["story"], *public["cover"]]) if k in cards]
    return public


class LinkBody(BaseModel):
    enabled: bool


@router.put("/people/{handle}")
def follow_reader(handle: str, body: LinkBody, v=Depends(signed_in), ctx=Depends(get_ctx)):
    target = ctx.identity.by_handle(handle)["id"]
    if target == v.user_id:
        raise Invalid("Choose another reader")
    with ctx.reader.transaction(v.user_id) as q:
        if body.enabled:
            q("INSERT INTO reader_people (account,person) VALUES (?,?) ON CONFLICT DO NOTHING", v.user_id, target)
        else:
            q("DELETE FROM reader_people WHERE account=? AND person=?", v.user_id, target)
    return Response(status_code=204)


class Message(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


@router.post("/messages/{handle}", status_code=201)
def send_message(handle: str, body: Message, v=Depends(signed_in), ctx=Depends(get_ctx)):
    target = ctx.identity.by_handle(handle)["id"]
    if not body.body.strip():
        raise Invalid("Write a message")
    uid = v.user_id
    with ctx.reader.transaction(uid) as q:
        if target == uid or not all(
            q("SELECT 1 FROM reader_people WHERE account=? AND person=?", a, b).fetchone()
            and preferences(q, a).get("chat", True)
            for a, b in ((uid, target), (target, uid))
        ):
            raise Forbidden("Only mutual followers with chat enabled can exchange messages")
        if q("SELECT count(*) FROM reader_messages WHERE sender=? AND sent_at>=?",
             uid, now() - timedelta(minutes=1)).fetchone()[0] >= 20:
            raise RateLimited("Try again in a minute")
        mid = new_id()
        q("INSERT INTO reader_messages (id,sender,recipient,sent_at,body,seen) VALUES (?,?,?,?,?,FALSE)",
          mid, uid, target, now(), body.body.strip())
    return {"id": mid}


@router.get("/messages")
def inbox(v=Depends(signed_in), ctx=Depends(get_ctx)):
    uid = v.user_id
    with ctx.reader.transaction() as q:
        return [dict(id=i, sender=s, recipient=r, date=str(d), body=b, seen=bool(seen))
                for i, s, r, d, b, seen in q("""SELECT m.id, s.handle, r.handle, m.sent_at, m.body, m.seen
                    FROM reader_messages m JOIN users s ON m.sender=s.id JOIN users r ON m.recipient=r.id
                    WHERE m.sender=? OR m.recipient=? ORDER BY m.sent_at DESC LIMIT 200""", uid, uid)]


@router.post("/messages/{handle}/seen")
def read_messages(handle: str, v=Depends(signed_in), ctx=Depends(get_ctx)):
    target = ctx.identity.by_handle(handle)["id"]
    with ctx.reader.transaction(v.user_id) as q:
        q("UPDATE reader_messages SET seen=TRUE WHERE sender=? AND recipient=?", target, v.user_id)
    return Response(status_code=204)


class PlanRequest(BaseModel):
    plan: Literal["tasting", "full"]
    purpose: Literal["Marketing", "Publishing", "Investment", "Research", "Regulation"]


@router.post("/requests")
def request_access(body: PlanRequest, v=Depends(signed_in), ctx=Depends(get_ctx)):
    with ctx.reader.transaction(v.user_id) as q:
        q("""INSERT INTO reader_requests(account,plan,purpose,requested_at) VALUES (?,?,?,?)
             ON CONFLICT(account) DO UPDATE SET plan=excluded.plan,purpose=excluded.purpose,
             requested_at=excluded.requested_at""", v.user_id, body.plan, body.purpose, now())
    return {"plan": body.plan, "purpose": body.purpose}


@router.get("/requests")
def access_requests(v=Depends(admin), ctx=Depends(get_ctx)):
    with ctx.reader.transaction() as q:
        return [dict(user_id=uid, handle=h, plan=p, purpose=t, date=str(d))
                for uid, h, p, t, d in q("""SELECT a.account,u.handle,a.plan,a.purpose,a.requested_at
                    FROM reader_requests a JOIN users u ON a.account=u.id ORDER BY a.requested_at""")]


@router.delete("/requests/{uid}")
def close_request(uid: str, v=Depends(admin), ctx=Depends(get_ctx)):
    with ctx.reader.transaction(uid) as q:
        q("DELETE FROM reader_requests WHERE account=?", uid)
    return Response(status_code=204)


class Moderator(BaseModel):
    handle: str = Field(min_length=1, max_length=32)
    enabled: bool


@router.put("/boards/{board}/moderators")
def moderators(board: str, body: Moderator, v=Depends(admin), ctx=Depends(get_ctx)):
    target = ctx.identity.by_handle(body.handle)["id"]
    if body.enabled:
        ctx.community.add_moderator(v, board, target)
    else:
        with ctx.reader.transaction(v.user_id) as q:
            q("DELETE FROM fanboard_mods WHERE fanboard_id=? AND user_id=?", board, target)
    return Response(status_code=204)


def queue(q, board):
    # Filter by board before projecting content. No account or network identifiers.
    return [dict(target_type=kind, target_id=i, reports=n, excerpt=snippet[:180], post=pid)
            for kind, i, n, snippet, pid in q("""
        SELECT r.target_type, r.target_id, count(*), coalesce(c.body,p.title), p.id
        FROM reports r LEFT JOIN comments c ON r.target_type='comment' AND r.target_id=c.id
        JOIN posts p ON (r.target_type='post' AND r.target_id=p.id) OR c.post_id=p.id
        WHERE p.fanboard_id=? AND r.status='open' AND p.deleted_at IS NULL AND c.deleted_at IS NULL
        GROUP BY r.target_type,r.target_id,c.body,p.title,p.id LIMIT 100""", board)]


@router.get("/boards/{board}/reports")
def board_reports(board: str, v=Depends(signed_in), ctx=Depends(get_ctx)):
    if not ctx.community._can_moderate(v, board):
        raise Forbidden("Board moderator required")
    with ctx.reader.transaction() as q:
        return queue(q, board)


class Resolve(BaseModel):
    target_type: Literal["post", "comment"]
    target_id: str
    action: Literal["remove", "dismiss"]


@router.post("/boards/{board}/reports")
def resolve(board: str, body: Resolve, v=Depends(signed_in), ctx=Depends(get_ctx)):
    if not ctx.community._can_moderate(v, board):
        raise Forbidden("Board moderator required")
    with ctx.reader.transaction(v.user_id) as q:
        if not any(r["target_type"] == body.target_type and r["target_id"] == body.target_id for r in queue(q, board)):
            raise NotFound("Open report not found")
        if body.action == "remove":
            table = "posts" if body.target_type == "post" else "comments"
            q(f"UPDATE {table} SET deleted_at=? WHERE id=?", now(), body.target_id)
        q("""UPDATE reports SET status=?, resolved_by=?, resolved_at=? WHERE target_type=? AND target_id=? AND status='open'""",
          "actioned" if body.action == "remove" else "dismissed", v.user_id, now(), body.target_type, body.target_id)
    return Response(status_code=204)
