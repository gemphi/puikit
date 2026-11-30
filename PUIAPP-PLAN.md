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
