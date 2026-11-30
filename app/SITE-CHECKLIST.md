# Site checklist

Every site on the one app (phiegg.com, phiogy.com, phipad.com, phisum.com, boldpups.xyz, epicpods.xyz) passes every
row before it is called done. The rules come from the user's standing instructions (memory: site-is-data,
records-take-the-sidebar, kind-name-is-every-path, one-app-many-configs, mosaic-grid-rules, data-only).

## A. The address is the data

| # | Check |
|---|---|
| A1 | The domain picks the site. phipad.com/ opens Phipad at its root: no `/phipad/` prefix and no redirect. A domain table in the data maps each host to its site. |
| A2 | Addresses are paths, not hashes: `/team`, `/club/<slug>`, `/token/<id>`. |
| A3 | A record's address is its kind and id or slug: `/<kind>/<id>`. That one kind name is also the data file `data/<kind>.json`, the Phiora kind and the media key. |
| A4 | Every address works when opened directly, reloaded or shared. The server sends every path to the app. |
| A5 | Links between sites go to the other site's domain: Phiegg's "phipad" pill opens phipad.com. |

## B. One source for each thing

| # | Check |
|---|---|
| B1 | A kind's rows live in one place: Phiora, seeded from one file. Phiegg's Phipad page and phipad.com show the same tracks, applications and clubs. |
| B2 | A site holds its menu, its paths and its words, and nothing else. Records are pulled by kind, never pasted into the site file. |
| B3 | No per-site code. A missing feature is built in the kit for every site. |

## C. Sections and items work as on Phiegg and Phiogy

| # | Check |
|---|---|
| C1 | Every card opens its own page. A drawer is only for the relations of the item being shown. |
| C2 | A record's page has its tabs (Info, then its relations from the data), at least five where the data has them. |
| C3 | Every section is a gradient card. Its heading is one word with an icon and at most one action. |
| C4 | Cards are picture-first, three across, with finished pictures only. A row has at least 8 cards. Test data has 8 to 64 rows per relation. |
| C5 | Every menu entry, tab, button and link goes somewhere real. Nothing ends on "Nothing here yet". |
| C6 | Search, the account, the wallet and settings are the shared shell's, the same on every site. |

## D. Look and words

| # | Check |
|---|---|
| D1 | Phifing 4 Light, no uppercase, no added tracking. The site's logo name is all lowercase or all uppercase. |
| D2 | Every colour comes from the theme. Dark mode is checked: the ground is never lighter than the content. |
| D3 | The words are neutral: no promised returns and no advice. Terms are the user's. |

## E. Proof

| # | Check |
|---|---|
| E1 | Each site is opened at 1440x900 and at the pane size, light and dark, and every page and one record of every kind is screenshotted. |
| E2 | The browser console shows no errors, and the typecheck is clean. |
| E3 | `FLOW.md` lists the tested steps of each site. |

## Where phisum.com and phipad.com stand (27 November, commit ae6919cd)

| Row | Phisum | Phipad | What is wrong |
|---|---|---|---|
| A1 | fails | fails | The host reads the app from the first path segment (`currentAppKey`); there is no domain table. The DNS note plans a redirect to `/phipad/`. |
| A2, A3 | fails | fails | Hash routes (`#/teams`). Teams have no kind, so they are not records. |
| B1 | - | fails | Phipad's 62 teams are copied into its site file. Phiegg keeps its own copy in `phiegg/src/data/phipad.json` (kinds `track`, `application`). |
| B2 | fails | fails | Records are written inline in the site files. |
| C1, C2 | fails | fails | Cards open a side panel, not their own page, and have no tabs. |
| C3, C4 | fails | partial | Headings are phrases ("What a team gets"). Phisum's cards have no pictures. |
| C5 | partial | passes | Phipal's links to Phisum pages that no longer exist. |
| D1-D3 | passes | passes | |
| E1-E3 | partial | partial | Screenshots only at the pane size, light mode. No FLOW.md. |

### Step 1 done (27 November, later): the address is the data, in the kit

`phi-kit/src/address.ts` owns the address for every site. The site comes from the path's first segment when that
names a config app (`/phiogy/`, and `/phisum/` on localhost), else from the host: the app's `domain` in registry.json,
or `<key>.localhost` on this machine. Places are paths (`/teams`, `/token/boldpups-17`), followed in the page, walked
by back and forward, and opened directly. Old `#/` links become paths. Links to another site go to that site's host.
There is no `#/` left in the kit or the app data.

Checked in the browser on the dev host (:3125). The typecheck is clean.

| Address | Result |
|---|---|
| `phipad.localhost:3125/` | Phipad at the root. Links are `/apply`, `/teams`, `/cohorts`. A click moves without a reload, back returns, and `/apply` opens directly. |
| `phisum.localhost:3125/#/token` | Becomes `/token`. "Apply on Phipad" links to `phipad.localhost:3125/`. |
| `localhost:3125/phiogy/` | Phiogy as before. A conversation is `/phiogy/kairo`, and reloading it opens it. |
| `boldpups.localhost:3125/collection` | A card opens `/token/boldpups-17`, and reloading it opens that token's sheet. |

Rows A1, A2 and A4 now pass in the app. On the server they need the host build's `index.html` for every path that is
not a file (note to the DNS session). Rows A3, A5, B and C are the next steps.

### Step 2 (30 November): one fund site, one source, enough content

Phisum and Phipad are filled from their content banks by `fill-content.mjs`, the house way to fill a config app:
`content/phisum.json` (rewritten for the fund) and `content/phipad.json` (new). Each site holds its pages and words; its
records are pulled from Phiora.

| Row | Now |
|---|---|
| A5 | Phiegg's "phipad" pill links to Phipad's own site (`appUrl('phipad')`, phipad.com on a public host). Any app links an app that has a domain at that domain. |
| B1, B2 | Teams are Phiora's 64 `application` records, by stage (`pull.lane`, a new kit field). Tracks are Phiora's 8 `track` records. Phisum and Phipad read the same ones. The 62 copied teams are gone from Phipad's file. |
| C1 | Pulled cards (teams, tracks, pools, nests, clubs, quests, events) open their record's page. The home's own cards lead to their pages. |
| C3 | Headings are one word: Support, Steps, Cohort, Teams, Tracks, Pools, Nests, Token, Figures, Events. |
| C5 | Phisum: 21 pages (Fund, Token, Make, Back, Join). Phipad: 13 pages. Phipal's links into Phisum all land. |

Checked by host (`phisum.localhost`, `phipad.localhost`) against a private Phiora that allowed those origins (on this
machine, start Phiora with `PHI_ORIGINS` listing them). All 32 menu pages draw, none empty, in dark and
light, and a team opens on its own page from its address. On the server, `PHI_ORIGINS` must list phisum.com and
phipad.com, unless the sites reach Phiora at their own `/api/`.

**Before these pages show on the server:** Phiora seeds an app's pages only into an empty database in production
(`seedItems` with `onlyMissing`), so the server keeps serving the old Phisum and Phipad pages until it is re-seeded
once (`npm run seed -- --force` in `phiora-server`, which keeps every record made through the app).
