"""Account-scoped choices, report receipts and tracking. SQLite and PostgreSQL."""
from contextlib import contextmanager

from src.app.core.errors import Forbidden, RateLimited


class ReaderRepo:
    def __init__(self, engine):
        self.engine = engine
        self.aliases = {}
        self.sqlite = engine.dialect.name == "sqlite"
        with self.transaction() as query:
            query("""CREATE TABLE IF NOT EXISTS reader_items (
                account VARCHAR(32) REFERENCES users(id) ON DELETE CASCADE,
                kind VARCHAR(16) NOT NULL, stamp VARCHAR(10) NOT NULL,
                work VARCHAR(255) NOT NULL, score INTEGER,
                PRIMARY KEY(account,kind,stamp,work))""")
            query("""CREATE TABLE IF NOT EXISTS reader_rules (
                board VARCHAR(32) PRIMARY KEY, rules TEXT NOT NULL)""")

            query("""CREATE TABLE IF NOT EXISTS episode_votes (
                account VARCHAR(32) REFERENCES users(id) ON DELETE CASCADE,
                work VARCHAR(255) NOT NULL, episode INTEGER NOT NULL, score INTEGER NOT NULL,
                PRIMARY KEY(account,work,episode))""")

    @contextmanager
    def transaction(self, account=None):
        db = self.engine.raw_connection()
        try:
            cur = db.cursor()

            def query(sql, *args):
                cur.execute(sql if self.sqlite else sql.replace("?", "%s"), args)
                return cur

            if account:
                if self.sqlite:
                    query("BEGIN IMMEDIATE")
                else:
                    query("SELECT id FROM users WHERE id=? FOR UPDATE", account)
            yield query
            db.commit()
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()

    @staticmethod
    def _plan(q, uid):
        plans = {r[0] for r in q("SELECT plan FROM plan_grants WHERE user_id=? AND status='active'", uid)}
        return "full" if "full" in plans else "tasting" if "tasting" in plans else "reader"

    def state(self, uid, day):
        with self.transaction() as q:
            plan = self._plan(q, uid)
            data = dict(plan=plan, cover={}, reaction={}, saved=[], passed=[], opened=[], tracking=[])
            rows = q("SELECT kind,work,score FROM reader_items WHERE account=? AND stamp IN ('',?)", uid, day)
            for kind, work, score in rows:
                if kind in ("cover", "reaction"):
                    if score is not None:
                        data[kind][work] = score
                elif kind in ("tracking", "opened"):
                    if (kind == "tracking" and plan == "full") or (kind == "opened" and plan == "tasting"):
                        data[kind].append(work)
                else:
                    data[kind].append(work)
            return data

    def change(self, uid, kind, work, enabled, score=None, day=""):
        # Recheck the grant inside the same serialized transaction as the count and insert.
        with self.transaction(uid) as q:
            if kind in ("tracking", "opened"):
                work = self.aliases.get(work, work)
                required = "full" if kind == "tracking" else "tasting"
                if self._plan(q, uid) != required:
                    raise Forbidden("Your plan changed. Reload before continuing.")
            key = uid, kind, day, work
            q("DELETE FROM reader_items WHERE account=? AND kind=? AND stamp=? AND work=?", *key)
            if not enabled:
                return
            if kind in ("tracking", "opened"):
                limit = 100 if kind == "tracking" else 5
                count = q("SELECT count(*) FROM reader_items WHERE account=? AND kind=? AND stamp=?",
                          uid, kind, day).fetchone()[0]
                if count >= limit:
                    raise RateLimited("Tracking is full. Remove a work first." if kind == "tracking"
                                      else "Five works opened today. Your allowance resets at midnight UTC.")
            q("INSERT INTO reader_items(account,kind,stamp,work,score) VALUES (?,?,?,?,?)", *key, score)

    def revisit(self, uid):
        with self.transaction(uid) as q:
            q("DELETE FROM reader_items WHERE account=? AND kind='passed'", uid)

    def rules(self, board, text=None):
        with self.transaction() as q:
            if text is not None:
                q("INSERT INTO reader_rules (board,rules) VALUES (?,?) "
                  "ON CONFLICT (board) DO UPDATE SET rules=excluded.rules", board, text)
            row = q("SELECT rules FROM reader_rules WHERE board=?", board).fetchone()
            return row[0] if row else ""

    def reaction_mix(self, key):
        with self.transaction() as q:
            counts = dict(q("SELECT score,count(*) FROM reader_items "
                            "WHERE kind='reaction' AND work=? AND score IN (1,2,3) GROUP BY score", key))
            if sum(counts.values()) >= 10:
                return {"positive": counts.get(3, 0), "mixed": counts.get(2, 0),
                        "negative": counts.get(1, 0)}

    def episode_scores(self, key, uid):
        with self.transaction() as q:
            return {str(number): dict(stars=round(float(avg)/2, 2), votes=n, own=own)
                    for number, avg, n, own in q("""SELECT episode,avg(score),count(*),
                    max(CASE WHEN account=? THEN score END) FROM episode_votes
                    WHERE work=? GROUP BY episode""", uid, key)}

    def episode_vote(self, uid, key, episode, score):
        with self.transaction(uid) as q:
            q("DELETE FROM episode_votes WHERE account=? AND work=? AND episode=?", uid, key, episode)
            if score is not None:
                q("INSERT INTO episode_votes (account,work,episode,score) VALUES (?,?,?,?)",
                  uid, key, episode, score)
