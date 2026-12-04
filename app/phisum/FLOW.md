# Phisum: user flows, as tested

Every step below was run in a headless browser against this machine's Phiora on Postgres (4 December 2026), with the
pictures read after each run. Phisum is on invitation (phi-kit `gate.json`): a visitor sees its welcome and nothing
else, and a person who is let in sees the site.

## 1. A visitor

| # | Step | What they see |
|---|---|---|
| 1 | Open phisum.com (here `phisum.localhost`) | The welcome home: the fund, its figures (projects, tracks, clubs counted live), how it works, the stages, the projects, launches, tracks, clubs, news, the FAQ and the terms note (`public/data/welcome.json`). |
| 2 | Press anything | The way in: sign in, or ask to join. |

## 2. A member starts a form, leaves, comes back

Every step form in the kit keeps a draft (`phi-kit/src/blocks/Form.tsx`), so this holds for Phisum's own forms
(Make: create a pool, open a round, open a nest, add a zone or an area; Back: back a round, stake a pool) as for the
application.

| # | Step | What happens |
|---|---|---|
| 1 | Sign in (a person who is in) | The site: Fund, Token, Make, Back, Join. |
| 2 | Make, then Open a round; write the round's name | The draft is kept a moment after the typing stops. |
| 3 | Leave (Pools), come back to Open a round | "Picked up where you left off", with the time, and the name is still there. |
| 4 | Start over | The line goes and the form is fresh. |

## 3. Apply

| # | Step | What happens |
|---|---|---|
| 1 | Join, then Apply | The one application (Phipad's `public/data/apply.json`): Team, World, Video and Review as tabs, on a clean page. |
| 2 | Begin on Phipad, finish here, or the other way round | One draft for both sites. Sent, it shows under Your applications on You, here and on Phipad (flow 2 of `app/phipad/FLOW.md`, tested across both sites). |

## 4. The fund's records (signed in)

| # | Step | What they see |
|---|---|---|
| 1 | Fund, then Projects | Sixteen projects (the house's apps) on a stage and in a grid, with stage and score. |
| 2 | Fund, then Launches | Four launches and the reviews table. |
| 3 | Fund, then Teams, Tracks, Pools or Nests | Phiora's records. A card opens its own page. |
