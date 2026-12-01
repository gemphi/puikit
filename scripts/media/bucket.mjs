#!/usr/bin/env node
// The world sites' media into the S3 bucket, one folder per kind:  node scripts/media/bucket.mjs [--stage | --send]
//
//   (no flag)  dry run: lists every file, its kind, its key and its state in bucket-upload.tsv (`on disk`, or `to
//              download` for a record whose picture is not here yet) and prints what goes where. See BUCKET.md
//   --stage    also lays the files out under media/bucket as hard links named by their keys (no copies on disk)
//   --send     also sends that tree with `aws s3 sync`, one run per file type so each has its Content-Type; it only
//              adds and replaces, never deletes in the bucket. Sign in first in your own terminal (aws configure sso,
//              then set AWS_PROFILE, or aws configure); the script holds no keys.
//
// Everything it knows is data: bucket.json (the bucket, the sites, where each reference lives on disk) and
// bucket-kind.tsv (kind, bucket folder, a pattern on the reference, the rest of the key). A new kind is a new row
// there; S3 makes the folder when the first file lands in it. A reference no row fits stops the run, so nothing
// is left out without saying.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HERE = path.join(ROOT, 'scripts/media');
const conf = JSON.parse(fs.readFileSync(path.join(HERE, 'bucket.json'), 'utf8'));
const [head, ...lines] = fs.readFileSync(path.join(HERE, 'bucket-kind.tsv'), 'utf8').split(/\r?\n/).filter((l) => l.trim());
const cols = head.split('\t');
const kinds = lines.map((l) => Object.fromEntries(l.split('\t').map((v, i) => [cols[i], v.trim()])));
const mode = process.argv[2] ?? '';

/** Every `scheme:path` string in a site's built data, with the sites that name it. */
const refs = new Map();
const name = (ref, site) => refs.set(ref, (refs.get(ref) ?? new Set()).add(site));
const schemes = new RegExp('^(' + Object.keys(conf.scheme).join('|') + '):');
// A record of a kind in `want` with no picture yet still names the one it should have (its key, from its route),
// so the list shows it as one to download.
const walk = (v, site) => {
  if (typeof v === 'string') return schemes.test(v) && name(v, site);
  if (v?.kind in conf.want && v.route && !v.image) name(conf.want[v.kind].replace('{route}', v.route), site);
  if (v && typeof v === 'object') Object.values(v).forEach((x) => walk(x, site));
};
for (const site of conf.site) {
  const dir = path.join(ROOT, 'app', site, 'public/data');
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) walk(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), site);
}
/** A reference's file on disk. */
const disk = (ref) => {
  const [scheme, ...rest] = ref.split(':');
  return path.join(ROOT, conf.scheme[scheme], rest.join(':'));
};
// Folders sent whole: every file under them, named by no site.
for (const ref of conf.whole) {
  const at = disk(ref);
  for (const f of fs.readdirSync(at, { recursive: true })) {
    if (fs.statSync(path.join(at, f)).isFile()) name(ref + '/' + f.split(path.sep).join('/'), '*');
  }
}

// Every file the sites name, with its state: `on disk` (sent by --send) or `to download` (named, not here yet).
const rows = [];
const unmapped = [];
for (const [ref, sites] of [...refs].sort(([a], [b]) => a.localeCompare(b))) {
  const kind = kinds.find((k) => new RegExp(k.from).test(ref));
  if (!kind) { unmapped.push(ref); continue; }
  const file = disk(ref);
  const here = fs.existsSync(file);
  const key = kind.folder + '/' + ref.replace(new RegExp(kind.from), kind.to);
  rows.push({ site: [...sites].sort().join(','), kind: kind.kind, folder: kind.folder, key, state: here ? 'on disk' : 'to download',
    source: here ? path.relative(ROOT, file).split(path.sep).join('/') : '', bytes: here ? fs.statSync(file).size : 0 });
}
if (unmapped.length) {
  console.error(`${unmapped.length} references fit no row of bucket-kind.tsv; add a row for their kind:\n  ` + unmapped.slice(0, 20).join('\n  '));
  process.exit(1);
}
const keys = new Set();
const twice = rows.filter((r) => keys.size === keys.add(r.key).size);
if (twice.length) { console.error('two files would land on one key: ' + twice.map((r) => r.key).join(', ')); process.exit(1); }

const out = ['site\tkind\tfolder\tkey\tstate\tsource\tbytes', ...rows.map((r) => [r.site, r.kind, r.folder, r.key, r.state, r.source, r.bytes].join('\t'))].join('\n') + '\n';
fs.writeFileSync(path.join(ROOT, conf.list), out);

const mb = (n) => (n / 1e6).toFixed(1) + ' MB';
const ready = rows.filter((r) => r.state === 'on disk');
const by = Object.groupBy(ready, (r) => r.folder + '/ (' + r.kind + ')');
console.log(`${ready.length} files on disk, ${mb(ready.reduce((s, r) => s + r.bytes, 0))}, into ${conf.bucket}:`);
for (const [f, rs] of Object.entries(by)) console.log(`  ${f.padEnd(18)} ${String(rs.length).padStart(5)} files  ${mb(rs.reduce((s, r) => s + r.bytes, 0)).padStart(9)}`);
const owed = Object.groupBy(rows.filter((r) => r.state === 'to download'), (r) => r.site + ' -> ' + r.folder + '/');
for (const [f, rs] of Object.entries(owed)) console.log(`  to download: ${f} ${rs.length} (first ${rs[0].key})`);
console.log(`list: ${conf.list}`);

const stage = path.join(ROOT, conf.stage);
const target = 's3://' + conf.bucket + '/';
const sync = (ext) => ['s3', 'sync', stage, target, '--region', conf.region, '--exclude', '*', '--include', '*' + ext, '--content-type', conf.type[ext], '--only-show-errors'];
const exts = [...new Set(ready.map((r) => path.extname(r.key)))];
const untyped = exts.filter((e) => !conf.type[e]);
if (untyped.length) { console.error('no Content-Type in bucket.json for ' + untyped.join(', ')); process.exit(1); }

if (!mode) {
  console.log('dry run; to send, sign in to AWS in your own terminal, then: node scripts/media/bucket.mjs --send\nit would run:');
  for (const e of exts) console.log('  aws ' + sync(e).join(' '));
  process.exit(0);
}

// The stage: each file at its key, as a hard link (a copy only where the stage is on another drive).
const want = new Set(ready.map((r) => path.join(stage, r.key)));
for (const r of ready) {
  const to = path.join(stage, r.key);
  const from = path.join(ROOT, r.source);
  if (fs.existsSync(to) && fs.statSync(to).ino === fs.statSync(from).ino) continue;
  fs.rmSync(to, { force: true });
  fs.mkdirSync(path.dirname(to), { recursive: true });
  try { fs.linkSync(from, to); } catch { fs.copyFileSync(from, to); }
}
// Files a past run staged that are no longer on the list leave the stage, so a sync never sends them.
if (fs.existsSync(stage)) {
  for (const f of fs.readdirSync(stage, { recursive: true })) {
    const at = path.join(stage, f);
    if (fs.statSync(at).isFile() && !want.has(at)) fs.rmSync(at);
  }
}
console.log(`staged ${ready.length} files under ${conf.stage}`);
if (mode === '--stage') process.exit(0);

const aws = (args) => spawnSync('aws', args, { stdio: 'inherit' }).status;
if (aws(['sts', 'get-caller-identity', '--region', conf.region]) !== 0) {
  console.error('not signed in to AWS: run `aws configure sso` (or `aws sso login --profile <name>`) in your own terminal, set AWS_PROFILE, then run this again');
  process.exit(1);
}
for (const e of exts) {
  console.log('sending ' + e);
  if (aws(sync(e)) !== 0) process.exit(1);
}
console.log(`sent: ${ready.length} files in ${Object.keys(by).length} folders of ${conf.bucket}`);
