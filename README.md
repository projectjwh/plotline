# Plotline

Discover comics and web novels, rate stories and artwork separately, and discuss each title. Reader features are free. The Research tab provides a public fictional example and two server-controlled business plans.

## Run a private demo

Install Python 3.11 or 3.12 and run this command from the repository root.

```sh
python start_plotline.py
```

Open [Plotline on this computer](http://127.0.0.1:8000). The first run installs the app dependencies into `.venv/plotline-reader`. The service binds to loopback. The demo includes nine fictional works, original art, twelve sample readers, discussions and a release calendar. The community is seeded once, and the fictional calendar moves with the UTC date. Use a test email and a unique test password. Sign in again after a server restart. The local account database persists in `data/reader-demo.db`.

Start on Home. Select any of the six titles, explore rankings by format or platform, then try the calendar and recent-title drawers. In Plots, filter the directory by format, theme, language and platform. Trends groups titles by theme, language or platform. The discussion filters use UTC calendar days. Hidden gems have 3–50 eligible story votes and a weighted score of at least 3.5.

1. Create an account, for example `jun_reader`. In Discover, filter by Korean and Sci-fi to find Night Courier. Select Artwork and use half stars. Switch back to Story to rate the work independently. Swipe left to skip, right to save, or use the buttons. Undo is available for 5.5 seconds.
2. Open MY to compare the two rating histories. The weighted personal score adds five prior ratings of 3.5. The recommendation order considers theme, format, language and platform in that order. Passes and saves never become votes. Discover reserves the fifth position for an eligible hidden gem when available.
3. Open a title, add a public review, set an optional reaction or start a discussion. Open another browser session to reply as another reader. Board moderators can edit guidelines and remove posts. Create reading lists from a title and copy a public list link. Localhost links work only on that machine.
4. Try an episode score, a spoiler thread, a fan guide and an adaptation wish. Check Audience for public ratings, History for recent activity and Credits for known editions. MY groups lists, follow activity and replies. The menu editor lets you reorder or hide tabs.
5. Explore Research and change the conversion assumptions in Marketing. The sample uses invented numbers. To test the gates, run either command in a second terminal for your own demo handle, then refresh.

```sh
python start_plotline.py --demo-plan jun_reader tasting
python start_plotline.py --demo-plan jun_reader full
```

Use `reader` to remove both grants. This helper only opens the demo database.

## Run with a built warehouse

Install `requirements-reader.txt` into a separate environment. Use an existing Plotline DuckDB warehouse with `fact_title` and `fact_title_daily`. Start with a copy of the app database. The app creates missing application tables, including `reader_items`, `reader_rules` and `episode_votes`, on startup. It opens the warehouse read-only. No refresh job is scheduled here.

```sh
python -m uvicorn src.app.main:create_product --factory --host 127.0.0.1 --port 8000
```

Use `PLOTLINE_APP_DB_URL`, `PLOTLINE_WAREHOUSE_PATH`, `PLOTLINE_ENV=prod`, a random private `PLOTLINE_JWT_SECRET` and a separate private `PLOTLINE_IP_SALT` for an installation. PostgreSQL additionally requires `psycopg[binary]`. See [settings](src/app/core/config.py). The original `create_app` factory, data API and generated explorer have independent access policies. Keep them private and separate from the reader origin. Only `create_product` exposes the reader site with the restricted route set. No hosting configuration changes are included.

In this release an administrator grants or revokes `tasting` or `full` using the existing [admin endpoints](src/app/admin/router.py) after confirming payment externally. No automatic billing, email verification or password recovery is connected. Existing ownership verification is separate from research access. Never expose development credentials or the demo service publicly.

### Research and data boundaries

- Tasting uses the UTC calendar date one year earlier, with February 29 mapped to February 28 when necessary. Missing cutoff snapshots return 404. Successful opens reserve one of five daily distinct work slots, including across browser sessions. Titles are drawn from the historical records in the archive picker. Reports use the last capture of each day and assume UTC collection timestamps. Late corrections to stored history cannot be reconstructed without ingestion versions.
- Full provides the latest available counters and a window of up to 365 days. A tracking list holds 100 active works. Removing a work frees a slot. The list is hidden without the grant. A tracking entry opens its report on demand. Community alerts show replies on demand. No background jobs or push notifications run. The existing revenue model only emits a valuation band when the operator supplies multiples.
- One listing ID is one work by default. Add only confirmed aliases in [entitlements.yaml](config/policy/entitlements.yaml) for shared quotas and tracking. Ratings and reactions stay scoped to the listing. Missing warehouse languages remain unspecified. News combines newly observed listings with [curated entries](config/policy/editorial.yaml). The warehouse edition starts with an empty editorial file. Add only confirmed release dates and coverage. Episode numbers require fact_episode with comic_id and episode_no. The demo uses synthetic episodes.
- The report library keeps up to six recent reports in browser memory. It clears on logout, a plan or account change, a date rollover detected on refresh, or a full page reload. Compare uses independent scales and Marketing models conversion from net subscriber changes. These calculations do not establish campaign attribution.
- Reactions are explicit, optional and reversible. A separately submitted reaction can survive removal of a forum post. Aggregates require ten accounts. Research receives no hidden posts, drafts or individual reactions. Reader sessions use a per-tab bearer token. Navigation preferences, recent titles and one draft per board (up to ten boards) last for the browser tab. Drafts and history are scoped by handle. Avoid shared browser tabs.
- Before public release, validate the integration tests, browser layout, data permissions, account recovery, subscription lifecycle and production infrastructure.

## Tests

```sh
python start_plotline.py --test
node tests/reader-ui.cjs
```

The Python tests exercise the real FastAPI application, SQLite and a temporary DuckDB warehouse. The Node smoke test uses a simulated DOM and API responses. It checks navigation, escaping, rating scope, gestures, undo, drawers and research expiry.
