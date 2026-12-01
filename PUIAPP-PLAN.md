# One kit, one app: the plan

Code lives in two places only. Every app is data.

| Place | What it holds | What it never holds |
|---|---|---|
| `src/` (the kit) | every visual part: components, tokens, themes, providers, layout | anything about one app |
| `puiapp/` (the one app) | the runtime (load a config, the address, the one sign-in, the shell frame) and the page types that turn data into pages (hero, cards, news, prose, grid, room...), built only from kit components | components of its own that are not page types; anything about one app |
| `app/<key>/` (an app) | data only: `public/data/<key>.json` (the app), `welcome.json` (what visitors see), its other data files; media by key | code: no `src/`, no `main.tsx`, no vite config |

## Every app the same way

- **Signed in or not:** a visitor (not signed in, or not let in) sees the app's welcome; a member sees the app. One sign-in for all apps. Decided in `puiapp`, nowhere else.
- **Home, welcome and static pages** (about, download, news, policies, docs) are views of blocks with layout props, the same page types in every app. No app draws a page of its own.
- **Fixes and themes** land once, in `src` or `puiapp`, and every app has them.

## What two apps are for

Both were built in the old JavaScript ADK (`D:/Dowloads/Workspace/gemrepo/gemphi/phiadk/old-phiadk-js/app/`,
`.../app-backups/`, `.../agents/`); their pages and tables there are the reference.

| App | What it is | Its parts (old ADK tables and pages) | Today in puikit |
|---|---|---|---|
| **Phione** | Phi One: one account for every app, as Apple One is for Apple's. The one sign-in lives here (the old `PhiOne` agent: authenticate, sign out, profile, one identity across apps). Its welcome: every app, in one plan. | account and wallet, subscription (the bundle), family (people who share it), storage, bill, receipt | a code app: the Phient platform console (identity, agents, ontology, governance, access approvals); the one sign-in sits on Phiogy (`sign.json`) |
| **Phihub** | the cloud and the code home: our GitHub, with the cloud and the store in it | repo (code, packages, papers, models), pool and service (cloud compute, health), app, agent and skill (the store), category, tier, activity, dashboard | a host shell with one data file (`phihub.json`) |

Phione's identity pages stay with it; its agent, ontology and governance pages are the Phient platform's and move with
Phient. The one sign-in moves from Phiogy to Phione (`sign.json` `home`, Phione's registry `domain`).

## Today and the target

| Today | Target |
|---|---|
| `app/phi` (the host, 2 files) and `app/phi-kit/src` (108 files: runtime, blocks, modules, drawings) | one folder, `puiapp/`: the runtime in `puiapp/src`, the page types in `puiapp/src/page` |
| alias `@phi-kit` | `@puiapp` |
| 11 host shells, each a `main.tsx` mounting phi-kit: phiace, phiano, phiapp, phiber, phidao, phient, phihub, phinux, phiret, phisum, phiegg-v1 | gone; their data stays in `app/<key>/public/data`, served by `puiapp` |
| code apps: chanel, phione, phlick, uaia, phidao, phiegg-v1, phiegg | each one's features become page types in `puiapp` or components in `src`, then the app is data only |
| UI pieces in phi-kit that are not page types (drawn screens, settings cards, tiles) | `src/components`, one set |

## Phases, each its own branch and PR

```mermaid
flowchart LR
  A[1 puiapp folder] --> B[2 host shells to data]
  B --> C[3 components to src]
  C --> D[4 code apps, one PR each]
  D --> E[5 rules checked in CI]
```

1. **puiapp folder:** `app/phi` + `app/phi-kit` become `puiapp/`; `@phi-kit` becomes `@puiapp` in every importer; dev, build and deploy scripts follow. Nothing changes on screen.
2. **Host shells to data:** the 11 shells lose their `main.tsx` and config; the registry and the build serve them from `puiapp`.
3. **Components to `src`:** what in `puiapp` is not a page type moves to `src/components`.
4. **Code apps, one PR each,** smallest first: phidao, phiegg-v1, uaia, phione (as Phi One: account, plan, family,
   storage, bills, and the one sign-in), phlick, chanel, then Phiegg (the largest, and in daily work). Phihub gets its
   pages (repos, cloud, store) as data in phase 2.
5. **Rules in CI:** a check fails a PR when an `app/<key>` holds code, or when `puiapp` draws something the kit should.

Other sessions edit these folders; each phase is built on its own branch without switching the shared checkout, and lands when the folders it moves have no uncommitted work.

## Phase 1, step by step

The layer already has its name (`docs/STRUCTURE.md`: "puiapp ... No folder is called puiapp. The layer is
`app/phi-kit`"); phase 1 gives it its folder. Nothing changes on screen, and nothing changes on the server.

**Where it is built.** A new branch, `puiapp-folder`, from `origin/main` (which now holds ui-core-defaults, PR #14).
It is built in a copy of the branch outside the shared checkout and committed without switching anyone's working
folder. The checkout, the dev servers running from `app/phi`, and the live site are untouched until the PR is merged.

**The moves.**

| From | To |
|---|---|
| `app/phi/` (index.html, package.json, package-lock.json, tsconfig.json, vite.config.ts, src/main.tsx, src/vite-env.d.ts) | `puiapp/` |
| `app/phi-kit/src/` (108 files) | `puiapp/src/` (beside `main.tsx`) |
| `app/phi-kit/dev/mock-phiora.mjs`, `README.md` | `puiapp/dev/`, merged into `puiapp/README.md` |

**The names.** `@phi-kit` becomes `@puiapp` everywhere it is written: about 184 files, almost all one alias line in an
app's `tsconfig.json` and `vite.config.ts` plus its imports (Phiegg 51, Phiegg v1 20, Phione 10, Phidao 9, Phiogy 8,
Phiapp 8, the host shells 5 each). Paths inside `puiapp/vite.config.ts` and `tsconfig.json` move one level
(`../../src` becomes `../src`, `..` for the apps' folders becomes `../app`).

**The scripts and docs.** `app/dev-all.mjs` and `app/build-all.mjs` (they read the registry and start or build the one
app), `app/fill-content.mjs`, `scripts/check-app-markup.mjs`, `.gitignore` (the mock's state file), `src/tokens/_phi-fonts.scss`
(a comment), `deploy/caddy/Caddyfile` (comments only: the server's routes name no folder), and the docs that name the
paths: `docs/STRUCTURE.md`, `app/DEPLOY.md`, `app/DOMAINS.md`, `app/README.md`, `app/RUNNING-LOCALLY.md`.

**Checks before the PR.** In the copy: the one app type-checks; every app that imports it type-checks (Phiegg,
Phiegg v1, Phione, Phidao, Phiapp and the host shells); the kit's tests pass; the one app builds for two keys
(Phiogy and Phiegg's world) and each build opens in a browser and looks as it does now, dark and light.

**After the merge.** Dev servers started from `app/phi` are restarted from `puiapp/` (`app/dev-all.mjs` does it).
Sessions with uncommitted edits in `app/phi-kit` or in an app's imports carry them over to the new paths when they
commit (git follows the renames; the alias line is the only text to change). The server changes only when the
deployment pipeline builds from `puiapp/`; nothing is sent by hand.

## Phase 3, the list

`puiapp/src` was sorted by what each file imports: 83 of its 95 code files import the app's own code (its data,
registry, sign-in, rooms, words) and stay; of the 12 that import nothing of the app, these four are general parts
and move to the kit, every importer following (`puiapp` and Phiegg import them from the kit):

| Part | From | To |
|---|---|---|
| `ListView` (a list of any records: layouts, facets, sorts) | `puiapp/src/ListView.tsx` | `src/components/display/ListView` |
| `Loading`, the page bar (`startMoving`, `stopMoving`) | `puiapp/src/loading.tsx` | `src/components/feedback/PageLoading` |
| `useMic`, `useLevel` (the microphone and its level) | `puiapp/src/mic.ts` | `src/hooks/useMic.ts` |
| the reading faces (`FONTS`, `applyFont`, ...) | `puiapp/src/fonts.ts` | `src/providers/fonts.ts` |

The other eight stay as what they are: runtime (`api.ts`, the entry files), app data and rules (`kinds.ts`,
`pricing.ts`, `presets.ts`, `md5.ts`). Parts that import the app only for an address or a word (a picture key, a label)
are a later step: they move once the kit takes those as props.
