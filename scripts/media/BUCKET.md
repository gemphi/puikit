# World site media: records in git, pictures on S3

The Bold Pups and Epic Pods sites follow one rule:

- **Records are data in git.** A collection's records come from its trait sheet, a CSV/TSV export of the Drive sheet.
  `scripts/world-site.mjs` turns that sheet into one record per token. Each record has the token's number, club,
  traits and the key of its picture. The records are written to `app/<site>/public/data/token.json`.
- **Pictures live on S3 and never in git.** They go to the bucket `phiegg` (account phient, eu-north-1), one folder
  per kind. A record only names its picture's key, for example `pfts/boldpups-12.webp`.

```mermaid
flowchart LR
  sheet["Trait sheet<br/>Drive, exported to<br/>media/incoming/&lt;collection&gt;/*.tsv"] --> build["scripts/world-site.mjs"]
  site["app/&lt;site&gt;/site.json"] --> build
  build --> records["app/&lt;site&gt;/public/data/token.json<br/>records, in git"]
  records --> bucket["scripts/media/bucket.mjs"]
  kind["bucket-kind.tsv<br/>kind to folder"] --> bucket
  pics["Pictures on disk<br/>media/phi-media"] --> bucket
  bucket --> list["bucket-upload.tsv<br/>every file, its key and state"]
  bucket -- "--send" --> s3[("S3 phiegg<br/>pfts/ city/ club/ font/")]
  drive["Drive renders<br/>(pictures not on disk yet)"] -. "to download" .-> s3
```

## Steps

1. Export the trait sheet from Drive into `media/incoming/<collection>/` as TSV. For Bold Pups that is BPWC-1-1000,
   five tabs; for Epic Pods it is FINAL-NFT-NONPIXEL. The folder is git-ignored.
2. `node scripts/world-site.mjs boldpups epicpods` writes the records.
3. `node scripts/media/bucket.mjs` is a dry run. It writes `bucket-upload.tsv`, with one row per picture: site, kind,
   bucket folder, key, state (`on disk` or `to download`), source and size.
4. Sign in to AWS in your own terminal (`aws configure sso`, then set `AWS_PROFILE`), then run
   `node scripts/media/bucket.mjs --send`. It sends only the `on disk` rows and never deletes anything in the bucket.

The kind-to-folder table is `bucket-kind.tsv`. A new kind is a new row there, not a code change. The bucket, the
sites and which kinds of records need a picture are in `bucket.json`.

## What is still to download (dry run, 2026-12-01)

| Site | On disk | To download | Where the missing ones are |
|---|---|---|---|
| Bold Pups | 4,399 of 10,000 (all 2,000 HHOC and 2,399 BPSC) | **5,601**, all BPSC | Drive `FINAL-NFTS/BPSC-NFTS-8000` (`drive-map.json`: `collections.bold-pups.clubs.BPSC`) |
| Epic Pods | 1,021 of 1,024 | **3**: #322, #511, #673 | missing from the imported renders (`collections/bold-ape-epic-club/images`); find them on Drive |

So yes, the Bold Pups pictures need downloading: 5,601 BPSC renders are only on Drive. Until they arrive, their
records still name their keys (`pfts/boldpups-<n>.webp`), and the sites show the pictured tokens first.

`drive-pull.sh` still pulls renders onto the server's `/srv/phi-cdn`, which no longer fits, because the pictures
now live on S3. A pull that turns the Drive PNGs into 768px WebP and puts them at their `pfts/` keys is still to be
built. Only then does each row move from `to download` to `on disk` in the next dry run.
