# Phipad: user flows, as tested

Every step below was run in a headless browser against this machine's Phiora on Postgres (4 December 2026), with the
pictures read after each run. Phipad is on invitation (phi-kit `gate.json`): a visitor sees its welcome and nothing
else, and a person who is let in sees the site.

## 1. A visitor

| # | Step | What they see |
|---|---|---|
| 1 | Open phipad.com (here `phipad.localhost`) | The welcome home: the accelerator, its figures, the twelve weeks, the launches and their reviews, tracks, clubs, news and the FAQ (`public/data/welcome.json`). |
| 2 | Press anything | The way in: sign in, or ask to join. |

## 2. Apply, leave, come back, send

The one application, `public/data/apply.json`, used by Phipad's and Phisum's Apply pages.

| # | Step | What happens |
|---|---|---|
| 1 | Sign in (a person who is in) | The site, with Apply under Join. |
| 2 | Open Apply | A clean page: the form alone, its four steps as tabs (Team, World, Video, Review), Step 1 of 4. |
| 3 | Fill Team: name, track (a list), who is on the team, NEAR account | Next comes on once the required fields are filled. The Team tab shows what was written. |
| 4 | Next, then write part of World, then leave (Teams) | What was written is kept as a draft, theirs alone, on this device and in Phiora, a moment after the typing stops. |
| 5 | Come back to Apply | "Picked up where you left off", with the time, and the form opens at World with everything filled. |
| 6 | Open Apply on Phisum instead | The same draft: the application is one form with one draft (`id: phipad.apply`), on either site. |
| 7 | Finish World (how far along, a link), Next, Video (a link, agree to the terms), Next | Review lists every answer. |
| 8 | Send the application | "Application sent". The draft is gone. |
| 9 | Open You | Applications lists it: name, track, stage `applied`, the day. The same list is on Phisum's You. |
| 10 | Open Apply again | A fresh form, with no "picked up" line. |

**Start over:** the "Start over" button beside the "picked up" line clears the draft and opens a fresh form.

## 3. Teams, tracks and launches (signed in)

| # | Step | What they see |
|---|---|---|
| 1 | Teams | Every application in Phiora, in lanes by stage: Applied, In review, In the cohort, Demo Day, Alumni. A card opens the team's own page. |
| 2 | Programme, then Tracks | The eight tracks from Phiora. |
| 3 | Programme, then Launches | The launches on a stage, and the agent's and the mentor's scores in a table (records made by `phiora-server/scripts/old-js.mjs`). |
