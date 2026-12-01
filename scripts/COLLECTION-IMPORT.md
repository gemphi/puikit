# Club collection import: records in the database, pictures on S3

A club's collection (Bold Pups, Epic Pods, or the next one) arrives as a trait sheet: a CSV or TSV export of its
Drive sheet, one row per token, plus the renders. Importing it does two things under one name:

- **Records go into Phiora's database.** Each sheet row becomes one record of kind `token`, with Phiora's id (md5 of
  `token:<collection>-<n>`), its number, title, club and traits. The content lives in the database, not in git.
- **Pictures go to the S3 bucket `phiegg`** at `club/<the club's Phiora id>/<COLLECTION>-<n5>.webp`. Each record
  carries that key in `file`, so the database and the bucket always agree. The local media store
  (`media/phi-media`) keeps the same key.

```mermaid
flowchart LR
  sheet["Trait sheet (CSV/TSV)<br/>media/incoming/..."] --> imp["scripts/collection-import.mjs"]
  spec["scripts/collection.json<br/>one entry per collection"] --> imp
  drive["Drive renders"] -- "--pull (rclone, 768px WebP)" --> store["media/phi-media/club/&lt;club id&gt;/"]
  store --> imp
  imp -- "--db" --> db[("Phiora database<br/>kind token")]
  imp -- "--send" --> s3[("S3 phiegg<br/>club/&lt;club id&gt;/BOLDPUPS-00001.webp")]
  db -. "same id and file" .- s3
```

## Steps

1. Export the trait sheet into `media/incoming/<folder>/` (git-ignored) as CSV or TSV.
2. Add the collection to `scripts/collection.json`: its club, sheet, number column, title, file name, column renames
   and where its pictures are. Code never changes for a new collection.
3. `node scripts/collection-import.mjs <key>` is a dry run. It says how many records the sheet holds, which pictures
   are here and which are still on Drive, and writes the list to `media/import/<key>.tsv`.
4. `--pull` fetches the pictures still on Drive. It needs rclone with a read-only Google Drive remote named
   `gdrive`, which you set up once in your own terminal:
   `winget install Rclone.Rclone`, then `rclone config create gdrive drive scope=drive.readonly`.
5. `--db` writes the records into the Phiora database that the environment names. That is `DATABASE_URL` for
   Postgres, or else the local store in `app/phiora-server/.data`. A record that is already the same is not
   written again.
6. `--send` sends the club's pictures to S3. Sign in to AWS in your own terminal first: `aws configure sso`, then
   set `AWS_PROFILE`. It only adds and replaces files, never deletes.

The flags combine: `node scripts/collection-import.mjs boldpups --pull --db --send`.

## Where things stand (dry run, 2026-12-01)

| Collection | Club, Phiora id | Records | Pictures here | Still on Drive |
|---|---|---|---|---|
| boldpups | c_bp, `0ed278dd95ae0494e29075e82f6daddd` | 10,000 | 4,399 | **5,601** BPSC (`bold-pups.clubs.BPSC` in drive-map.json) |
| epicpods | c_epac, `0d31802fa8cb9bd59fe78d72069b4c20` | 1,024 | 1,021 | **3**: #322, #511, #673 (`epac.images`) |

So yes, the Bold Pups pictures need downloading: 5,601 BPSC renders are only on Drive. `--pull` fetches them once
rclone is set up.

## The sites read their tokens from Phiora

The Bold Pups and Epic Pods collection grids pull their tokens live from Phiora. The pull in `site.json` is
`{ kind: "token", where: { collection }, all: true, lead: "image" }`. It pages through `GET /tree/rows` 500 rows at a
time, with the pictured tokens first. No token file is in git any more.

`scripts/world-site.mjs` still builds each site's page document (counts, teaser and team cards) from the same
records, so those ids and picture keys match the database.

**Order on a server:** run `--db` against that server's database before the site change reaches it. Until then, a
site's collection grid is empty.

`--db` writes through the store's `importItems`, in one transaction for the whole collection, on Postgres, SQLite
and the JSON store alike. New records are added, changed ones replaced, and the same ones left alone. The counts are
made once, and the change log gets one entry for the import (id: the collection's key). A record an editor deleted
stays deleted: imported records leave a tombstone, as seeded ones do. On this machine both collections (11,024
records) load into SQLite in under a minute, down from 17 minutes one record at a time. A second run writes nothing.

The sites' own media (city renders, club group pictures, the world fonts) go through `scripts/media/bucket.mjs`.
Both scripts send through `scripts/media/s3.mjs`.
