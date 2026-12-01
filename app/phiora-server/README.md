# Phiora server (`app/phiora-server`, port 4300)

The one API and the one database behind every Phiace product system — the contract the client side already speaks
(`app/phi-kit/src/api.ts`). All records live in Phiora's `items` table (md5 ids, slugs, a change log) and every
system reads and writes them through this API; the data files only seed the database.
Storage: **Postgres, in production and on every developer's machine** (set `DATABASE_URL`, or `PHI_PG_URL`; needs
`npm install` for the `pg` driver). Locally `app/docker-compose.dev.yml` runs the production image on `127.0.0.1:5432`,
its password in the git-ignored `app/.env.dev`. JSON files (`PHI_STORE=json`) are for the tests and a run with no
database at hand. Without `DATABASE_URL` and without `PHI_STORE=json`, Phiora stops and says how to start Postgres.

```bash
cd app/phiora-server
docker compose -f ../docker-compose.dev.yml --env-file ../.env.dev up -d   # local Postgres, once
node --env-file=../.env.dev src/server.mjs                                    # http://localhost:4300
node --env-file=../.env.dev src/seed.mjs                                      # load the data files into the database
npm test                       # on the JSON store; PHI_TEST_PG_URL=postgres://… also runs the store, import, records
                               # and seed tests on Postgres, each on a schema of its own (test/pg.mjs)
```

Then run any app against it:

```bash
# PowerShell
$env:VITE_PHI_API="http://localhost:4300"; npm run dev
# bash
VITE_PHI_API=http://localhost:4300 npm run dev
```

## Names

The API uses singular names: `/app/<key>`, `/item/theme`, `/item/<id>/theme`, `/auth/session`, `/auth/session/revoke`, `/auth/demo-user`. The plural spellings of earlier releases (`/apps/`, `/items/`, `/auth/sessions`, `/auth/demo-users`) still answer and map to the singular routes.

## What it does

| Route | |
|---|---|
| `GET /health` | status, priced looks, model provider |
| `GET /app` | the apps in the database: `{ apps: [{ key, name, slug }] }` |
| `GET /app/<key>` | (an app on invitation, the kit's `gate.json` `app`, only to people who have signed in; a `members: true` app only to people who are in; any other app to anyone) an app's menus and pages, composed from its `app`, `menu`, `page` and `block` records (src/apps.mjs); the file `app/<key>/public/data/<key>.json` only seeds them and answers when the database has no such app. Edit a record (`PATCH /tree/item/menu/<id>`) and the app shows it on its next load |
| `GET /me` | every visitor gets a guest user + `phi_sid` HttpOnly cookie |
| `POST /auth/register {handle,name,password,email?}` | an email is optional; when given it gets a confirm link |
| `POST /auth/signin {handle,password}` · `POST /auth/logout` | `handle` may also be the email; 8 wrong tries / 10 min → 429; sign out starts a new guest |
| `POST /auth/email {email}` · `POST /auth/verify {token}` | add or change the email (signed in); confirm it with the token from the link (24 h, once) |
| `POST /auth/forgot {login}` · `POST /auth/reset {token,password}` | always answers `ok` (no account probing); mails a 30-minute link when the account has an email; reset signs out every other browser and signs this one in |
| `POST /auth/password {current,password}` | change password (signed in); other browsers are signed out |
| `GET /auth/session` · `POST /auth/session/revoke {id \| others:true}` | the browsers signed in to this account (browser + OS, created, last seen; never the cookie) — sign one or all others out |
| `GET /me/export` · `POST /auth/delete {password,confirm}` | download everything kept about you (no password hash); delete the account (`confirm` = your handle) — handle and email become free again |
| `GET /auth/demo-user` · `POST /auth/demo {userId}` | demo sign-in as a seeded member, no password (`PHI_DEMO_LOGIN=0` turns it off) |
| `GET/PUT /state/<name>` | per-user documents (follows, cartOffers, votes, rsvp, flags, chats, me, …) |
| `GET /state/wallet\|history\|owned` | read-only — **the server owns money** (`PUT` → 403 `server_owned`) |
| `POST /wallet/swap {amt,from,to}` · `/wallet/spend {coin,amt,what}` · `/wallet/earn {coin,amt,what}` | same rates and 0.3 % fee as `wallet.ts`; overdrafts refused; `earn` capped at 50k USD per user (demo top-up) |
| `POST /shop/buy {lookIds}` | prices come from `app/phiegg/src/data/ls.json` + `stores.json`, never from the client; one USD spend; records `owned`, clears those looks from the cart |
| `POST /shop/offer {lookId,usd}` | at/above floor → paid and owned now; below → pending |
| `POST /shop/sell {lookId}` | sell an owned look back at floor |
| `GET /tree` · `GET /tree?kind=a,b` · `GET /tree/info` | every record of every kind (or only those kinds); the kinds about people, members, profiles and rooms (the kit's `gate.json` `kind`) only to people who have signed in (a visitor gets the rest, and 401 `sign_in` when it asks only for those), plus Phiora's live records (designer themes): `{ at, loadedAt, live, sources: [{ kind, rows, live? }] }`; the counts. Clients build the items model and the relations index with phi-kit (`kinds.ts`, `relations.ts`) |
| `GET /tree?kind=a&where=field:value&limit=N` | the same, narrowed: only the rows whose field is that value (give `where` more than once and all must hold), and only the last N rows of each kind (at most 5000). A client asks for one room's messages (`kind=message&where=room:app/lobby&limit=200`), the requests that name a person, or one record by its `ref`, not for every record |
| `GET /tree/item/<kind>/<id>` | (a kind about people: signed in) one record with where it came from (files or the API), whether it was edited, its owner, whether **you** may change it, and its last 20 changes |
| `POST /tree/item {kind,fields}` | create a record (signed in; you own it). The id is made for you: md5, always; the `slug` comes from the name |
| `PATCH /tree/item/<kind>/<id> {set?,unset?}` · `DELETE …` | change or delete a record: its owner, the person it is or names (founder, owner, creator, author, user, holder), or an editor (`PHI_EDITORS`). Guests never. The id never changes; 32 KB per record; 30 changes a minute per user |
| `GET /tree/change?kind=&id=&n=` | (signed in, or one kind not about people) the change log, newest first: action, fields, who (id and handle), when |
| `POST /chat {app,persona,messages}` | persona reply from a model (30/min per user); canned reply when none is configured |
| `GET /room/<app>/<room>?seen=<stamp>` | a room as the viewer reads it (src/room.mjs): what they may do there, its people's messages (the latest 200), the marks, pins and votes on any message, and who wrote; `{ same }` when nothing changed since that stamp. Only the room's people are answered: a host's (as its rule says, src/rule.mjs), the two of a direct room `dm-<a>.<b>`, or the writer alone in a conversation with someone of the app's files. A guest reads nothing |
| `POST /room/<app>/<room> {ref,text?,image?,reply?,poll?}` · `…/mark {message,icon,on}` · `…/pin {message,on}` · `…/vote {message,pick}` | say something (as the rule lets you write), give or take a mark, pin (as it lets you pin), vote; the same `ref` again is the same message |
| `GET /direct/<app>` · `POST /direct/<app> {with}` | the direct rooms you share with other accounts; the room you share with one |
| `GET /news/<app>` | what is new for you across the app's rooms (src/news.mjs): how many messages came in each since you last read it (reading a room marks it), and those that name you (`@handle`, `@everyone`, `@here`) or answer you, from the last 14 days |
| `GET /host/<app>` · `POST /host/<app> {group,room}` · `GET/PATCH/DELETE /host/<app>/<host>` | the hosts you joined, left or were let into; make one (you own it); a host's rule, people and invites; one change (`join`, `give`, `owner`, `allow`, `can`, `role`, `paused`) by whoever the rule lets (src/host.mjs) |
| `POST /host/<app>/<host>/invite {code?,minutes,uses}` · `DELETE …/invite/<code>` · `GET/POST /invite/<app>/<code>` | make and take back invites (as the rule lets you invite); what an invite opens, and joining by it |
| `GET /bond/<app>` · `PUT /bond/<app>/<id> {to}` · `GET /people/<app>?find=<handle>` or `?id=a,b` | friend requests between accounts, and one step from where two stand (src/bond.mjs); an account by its whole handle, or accounts by id, as others see them (name, handle, status) |
| `GET /call/<app>/<room>?peer=<id>` · `POST /call/<app>/<room> {peer, join?, send?: [{to, signal}]}` | a room's call line (src/call.mjs): an event stream that says who is in the room's call and brings the WebRTC offers, answers and ICE candidates other callers send this page; the post joins, leaves and sends. Phiora carries no sound or picture, only these introductions; a call holds 8; nothing is stored |

Rooms are shared by their people and private to them: their records (kinds `message`, `mark`, `direct`, `hostState`, `invite`, `bond`, `follow`, `seen`; `data/room.json` names them, with the words and bounds of these routes) are never served by a `/tree` read, and the plain record routes refuse them. Apps poll `GET /room/…` every few seconds while a room is open (phi-kit `room.ts`, Phiogy for Windows `kept/room.rs`).

Every money route answers with `{ wallet, history, owned, cartOffers? }`; the client applies that answer (`settle()` in `wallet.ts`).

## Configuration

| Env | Default | |
|---|---|---|
| `PORT` | `4300` | |
| `PHI_DATA_DIR` | `app/phiora-server/.data` | the JSON store's files (`PHI_STORE=json`) + dev `outbox.jsonl` (git-ignored) |
| `PHI_STORE` | `postgres` | `postgres` (needs `DATABASE_URL`) or `json` (tests, no database at hand) |
| `PHI_PUBLIC_URL` | `http://localhost:3101` | where email links land when the request has no allowed Origin (links go to `/?phi_verify=…` / `/?phi_reset=…`) |
| `RESEND_API_KEY` · `PHI_MAIL_FROM` | — | send account email through Resend |
| `PHI_MAIL_WEBHOOK` · `PHI_MAIL_KEY` | — | or POST `{from,to,subject,text}` to your own relay (bearer key) |
| `PHI_ENV` | — | `production` turns off dev links (see below) and warns at start about a missing mail transport, `PHI_ORIGINS` or `PHI_SECURE_COOKIES` |
| `PHI_SESSION_IDLE_DAYS` | `30` | a session unused this long is signed out; unreachable guest data is swept (Postgres) every 6 h |
| `PHI_ORIGINS` | any `http://localhost:*` | comma list of allowed browser origins in production, e.g. `https://phiace.com` |
| `PHI_SECURE_COOKIES` | off | `1` → `SameSite=None; Secure` (HTTPS, API on another site) |
| `PHI_DEMO_LOGIN` | on | `0` disables `/auth/login` |
| `DATABASE_URL` / `PHI_PG_URL` | — | the Postgres connection string; set → Postgres is the store (production) |
| `PHI_ITEMS_DIR` | `app/phiegg/src/data` | the one data folder that seeds the database (a `tree.json` manifest naming where each kind sits in its files) |
| `PHI_SEED` | on | `0`: do not load data files into the items database on start |
| `PHI_EDITORS` | — | ids or handles who may change any record (`*`: anyone signed in), besides each record's owner |
| `PHI_CREATE_KINDS` | all kinds | comma list of kinds anyone signed in may create; other kinds then need an editor (403 `kind_closed`) |
| `PHI_SHOP_DATA` | `app/phiegg/src/data` | where looks are priced from |
| `PHI_MODEL_PROVIDER` | `openai` (or `anthropic` when only `ANTHROPIC_API_KEY` is set) | |
| `PHI_MODEL_URL` | — | OpenAI-compatible base, e.g. `http://localhost:11434/v1` (Ollama) |
| `PHI_MODEL` | `llama3.1` | model name / Anthropic model id |
| `PHI_MODEL_KEY` · `ANTHROPIC_API_KEY` | — | kept on the server only |
| `PHI_CALL_LINE` + `PHI_CALL_KEY` | none | where Phiogy's call line listens (the Rust program, `phiogy --line --port N`, e.g. `http://localhost:4310`) and the word the two share (the line is started with the same `PHI_CALL_KEY`). With both set Phiora keeps no call rooms of its own: it passes every `/call` ask to that line and says who the page belongs to; the ICE servers are then the line's (`PHI_CALL_ICE` given to it). With either unset Phiora's own rooms are used |
| `PHI_CALL_ICE` | none | a JSON list of RTCIceServer (STUN, TURN) the browsers in a call are told to use, e.g. `[{"urls":"stun:stun.example.org:3478"}]`. With none, a call reaches the same machine and the same network |

## Email in development

With no mail transport configured, mails go to `.data/outbox.jsonl` and the console, and — only for requests from this machine
and only when `PHI_ENV` isn't `production` — the API answer carries `devLink`, which the account dialog shows as a button.
Set `RESEND_API_KEY` or `PHI_MAIL_WEBHOOK` (and `PHI_ENV=production`) before real users.

## Storage

`src/store.mjs` has one interface with two backends. Postgres (`src/pgstore.mjs`) keeps users as JSON documents plus
indexed tables for sessions, handles, emails and one-time tokens (stored as SHA-256 hashes, expiring on their own), and
every record in `items` (JSONB); transactions for token use, email moves, seeds and imports. Back up with
`docker compose exec db pg_dump -U phi phiora > backup.sql`. The JSON store (`src/json-store.mjs`) is for tests.

## Deploy

```bash
cd puikit/app && docker build -f phiora-server/Dockerfile -t phiora .
docker run -p 4300:4300 -v phiora-data:/data \
  -e PHI_ORIGINS=https://phiace.com -e PHI_SECURE_COOKIES=1 -e PHI_PUBLIC_URL=https://phiace.com \
  -e RESEND_API_KEY=re_… -e PHI_MAIL_FROM='Phiace <hi@phiace.com>' -e ANTHROPIC_API_KEY=… phiora
```

The image holds only the server and the JSON it reads (`Dockerfile.dockerignore`); the database lives on the `/data` volume.
Put it behind HTTPS (the cookie is `SameSite=None; Secure` with `PHI_SECURE_COOKIES=1`), then build the apps with `VITE_PHI_API=https://api.phiace.com`.

## Not production yet

- A guest who clears cookies before registering starts again with a fresh demo wallet.
- Accounts without an email can't reset their password — prompt users to add one (the Phiegg account dialog does).
- One process owns the database; for several servers move to a shared database (Postgres) behind the same `store.mjs` interface.

## Activity and designer themes

- `POST /activity` `{ events: [{ kind, ref, at?, refKind?, with?, usd?, note? }] }`: 1 to 100 events; unknown kinds are refused. Stored in the user's
  server-owned `activity` document (newest first, 1,000 kept; `PUT /state/activity` is 403). `GET /activity?ref=<id>` reads them back.
- `GET /item/theme`: every designer-supplied theme `{ [lookId]: { kinds, mood, story, by, at } }`, public.
- `PUT /item/<lookId>/theme` `{ kinds, mood?, story? }`: only the look's designer (`specs.provenance.designerId` in the shop data, the house
  founder) or a user listed in `PHI_DESIGNERS` (comma ids, `*` for everyone in dev). Up to 12 kinds of 32 characters.

## Delegation (Phient, Phione)

Phiora vouches for the signed-in user to another service with a short-lived HS256 JWT.

- `POST /auth/delegation` `{ audience: "phient" }`: `{ token, claims, expiresAt, ephemeral }`. Claims: `iss` (phiora), `aud`, `sub` (user id), `name`, `handle`, `email`, `email_verified`, `guest`, `sid` (public session handle), `iat`, `exp`.
- `POST /auth/delegation/verify` `{ token, audience? }`: `{ ok, claims }` or 401 with `malformed`, `signature`, `expired`, `issuer` or `audience`. No session needed, for services.
- `PHI_DELEGATION_SECRET` (16+ characters) is the shared key. Without it a random key is made per process (`ephemeral: true`), so tokens end with a restart and only Phiora can check them. `PHI_DELEGATION_AUDIENCES` (default `phient,phione`), `PHI_DELEGATION_MINUTES` (1 to 60, default 10).
- Phient checks the token in `phiadk/phiapi/delegation.py`: locally with the same secret, or by asking Phiora (`PHIORA_URL`).

## The one database

Three data tables, exactly the KINDS / ITEMS / PROPS shape: `items` is the one records table and `kind` is a
column on it, not a table of its own; the props are the record itself — the `doc` JSONB column — so there is no
item_props join table and `SELECT doc->>'title' FROM items WHERE kind='proposal'` is how props read in SQL.
Relations are props and nothing else: a reference is a field ending `Id`/`Ids` inside `doc`, never a link table.
`item_meta` (one row of counts and the seed fingerprint) and `item_changes` (the audit log) complete the data
side. Every other table — `users`, `sessions`, `handles`, `emails`, `tokens`, `globals` — is the account system
(sign-in, state, wallet), not the data model.

Every record of every kind lives once in the `items` table: `kind, id, slug, ord, doc, origin, edited, deleted,
owner, updated_at, updated_by`. Ids are **md5** (stable: md5 of `kind:originalId` at seed time, md5 of a fresh UUID
for records created through the API), every record has a **slug** — the full name with underscores (`maison_opal`,
`pearl_quay`) — and every reference field (`founderId`, `worldIds`, nested `members[].userId`, …) carries the md5 id
of the record it points at, so the whole graph resolves inside the database. `item_meta` keeps the counts and the
seed fingerprint; `item_changes` keeps every create, edit and delete with who and when. Accounts sign in under the
same md5 ids, so a person owns the records that name them.

**The database is the source; the data files only seed it** (`app/phiegg/src/data` by its `tree.json`). Seeding
replaces only rows that came from the files and were never touched: records created, edited or deleted through the
API stay (a deleted file record stays as a tombstone). Development starts reseed when the files changed; in
production (`PHI_ENV=production`) only an empty database is seeded, and `npm run seed` brings file changes in on
purpose — back up first. 20,768 records in 37 kinds load in about a second on Postgres.

## Deploy (docker compose)

One origin, three services — Postgres (the database), Phiora (the API) and nginx serving every built app, with
`/api` proxied to Phiora so there is no CORS:

```bash
cd puikit/app
node build-all.mjs --dist        # builds every app under /<key>/ with VITE_PHI_API=/api → dist-all/ + nginx.conf
PHI_PG_PASSWORD=… PHI_DELEGATION_SECRET=… docker compose up -d
docker compose exec phiora npm run seed    # first start: put the data into the database
```

Apps at `http://localhost:8080/phiegg/` (and `/phipad/`, `/phidao/`, …); `/` redirects to the first app;
`http://localhost:8080/api/health` is Phiora. Demo sign-in is off in compose (`PHI_DEMO_LOGIN=0`); set
`PHI_EDITORS`, `PHI_CREATE_KINDS`, `PHI_PUBLIC_URL`, mail and cookie settings through the environment
(`docker-compose.yml` passes them through). Postgres data lives in the `pgdata` volume; back it up with
`docker compose exec db pg_dump -U phi phiora`.



## The old apps in the one database

`npm run extract:oldapps` traverses `gemphi/old-apps-js` (the original JS apps): every `config/schema.json` becomes a
kind declaration (fields with their controls: form, values, filterable, searchable) and every mock dataset (TS literals,
article JSONs) becomes records, written to `Claude outputs/old-apps-bundle.json`. `npm run feed:oldapps` (with
DATABASE_URL set) feeds the bundle into Phiora: md5 ids (`md5(kind:srcId)`), slug = the full name with underscores,
origin `oldapps`; the declarations land as records of kind `kindSpec`, so surfaces can render controls from the
database (GET /tree?kind=kindSpec). Kind names: entities keep their Gem/Phi prefix (gemLaunch, phiFeed), everything
else is prefixed by its app (gembarSong, phihubShow), so nothing collides with the Phiegg kinds. The feed writes
direct SQL and no item_changes rows, so the apps' live overlay window is untouched; re-running updates in place.
Record references (userId and friends) keep their source form; each record carries `srcId`.
