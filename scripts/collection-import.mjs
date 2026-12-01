#!/usr/bin/env node
// Import a club's collection: its trait sheet (CSV or TSV) into Phiora's database, its pictures into the S3 bucket,
// under one name, so the database and the files always agree.
//   node scripts/collection-import.mjs <key>... [--pull] [--db] [--send]
//     (no flag)  dry run: what the sheet holds, which pictures are here, which are still on Drive, where each goes;
//                writes the list to media/import/<key>.tsv (srcId, id, file, state)
//     --pull     fetches the pictures still missing from Drive (rclone, remote `gdrive`) and makes them 768px WebP
//     --db       writes the records (kind from collection.json, e.g. token) into Phiora's database: the one the
//                server uses with the same settings (DATABASE_URL / PHI_PG_URL, else PHI_STORE and PHI_DATA_DIR);
//                a record already the same is left alone, so a second run writes nothing
//     --send     sends the club's pictures to s3://<bucket>/club/<club id>/ (aws s3 sync; you sign in yourself)
// The collections are data in scripts/collection.json; a record's `file` is its picture's key in the bucket and in
// the local media store (media/phi-media) alike: club/<the club's Phiora id>/BOLDPUPS-00001.webp.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, MEDIA, recordsOf } from './collection.mjs';
import { mustBeSignedIn, send } from './media/s3.mjs';

const args = process.argv.slice(2);
const keys = args.filter((a) => !a.startsWith('--'));
const flag = (f) => args.includes(f);
if (!keys.length) { console.error('usage: node scripts/collection-import.mjs <key>... [--pull] [--db] [--send]'); process.exit(1); }

const driveMap = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/media/drive-map.json'), 'utf8'));
/** A Drive folder's id from its path in drive-map.json's collections ("bold-pups.clubs.BPSC"). */
const folderOf = (where) => where.split('.').reduce((o, k) => o?.[k], driveMap.collections)?.id;
const run = (cmd, a, opts = {}) => spawnSync(cmd, a, { encoding: 'utf8', maxBuffer: 1 << 26, ...opts });

/** The missing pictures from Drive: lists each folder, copies only the renders whose last number is wanted, makes
 *  each one the media store's picture at the record's own key. */
const pull = (key, records) => {
  if (run('rclone', ['listremotes']).stdout?.split(/\r?\n/).includes('gdrive:') !== true) {
    console.error('no rclone remote `gdrive` here: install rclone (winget install Rclone.Rclone), then in your own terminal run\n'
      + '  rclone config create gdrive drive scope=drive.readonly\nand sign in to Google in the browser it opens (read-only access).');
    process.exit(1);
  }
  const shared = driveMap.sharedDrive ? ['--drive-team-drive', driveMap.sharedDrive] : [];
  const pairs = [];
  for (const [where, group] of Object.entries(Object.groupBy(records.filter((x) => !x.record.image && x.drive), (x) => x.drive))) {
    const id = folderOf(where);
    if (!id) { console.error(`no Drive folder ${where} in drive-map.json`); continue; }
    const want = new Map(group.map((x) => [x.record.number, x.record]));
    const names = run('rclone', ['lsf', 'gdrive:', '--drive-root-folder-id', id, ...shared, '--files-only']).stdout.split(/\r?\n/)
      .filter((f) => want.has(Number(f.match(/(\d+)\.[a-z]+$/i)?.[1])));
    const into = path.join(ROOT, 'media/incoming/drive', key);
    fs.mkdirSync(into, { recursive: true });
    const list = path.join(into, '.want');
    fs.writeFileSync(list, names.join('\n') + '\n');
    console.log(`${key}: copying ${names.length} of ${group.length} missing renders from Drive ${where}`);
    run('rclone', ['copy', 'gdrive:', into, '--drive-root-folder-id', id, ...shared, '--files-from', list, '--transfers', '4', '--stats-one-line', '--stats', '30s'], { stdio: 'inherit' });
    for (const f of names) pairs.push([path.join(into, f), path.join(MEDIA, want.get(Number(f.match(/(\d+)\.[a-z]+$/i)[1])).file)].join('\t'));
  }
  if (pairs.length) run('python', [path.join(ROOT, 'scripts/media/webp.py')], { input: pairs.join('\n') + '\n', stdio: ['pipe', 'inherit', 'inherit'] });
};

/** The records into Phiora's database, through its own store (so Postgres, SQLite and the JSON store all work). */
const intoDb = async (spec, records) => {
  const { createPhiora } = await import('../app/phiora-server/src/server.mjs');
  const { server, store } = createPhiora({ env: { ...process.env, PHI_SEED: '0', PHI_QUIET: '1' } });
  let wrote = 0;
  for (const { record } of records) {
    const had = await store.getItem(spec.kind, record.id);
    if (had && JSON.stringify(had.doc) === JSON.stringify(record)) continue;
    await store.saveItem(spec.kind, record.id, record, { origin: 'import', by: 'import' }, { action: had ? 'update' : 'create', fields: ['import'], byHandle: 'import' });
    wrote++;
  }
  console.log(`${spec.key}: ${wrote} of ${records.length} records written to Phiora (${store.kind}); the rest were already the same`);
  server.close();
};

for (const key of keys) {
  if (flag('--pull')) pull(key, recordsOf(key).records);
  const { spec, clubId, files, records } = recordsOf(key);
  const here = records.filter((x) => x.record.image);
  const owed = Object.groupBy(records.filter((x) => !x.record.image), (x) => x.drive ?? 'nowhere');
  const out = path.join(ROOT, 'media/import', key + '.tsv');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, ['srcId\tid\tfile\tstate', ...records.map(({ record: r }) => [r.srcId, r.id, r.file, r.image ? 'here' : 'on Drive'].join('\t'))].join('\n') + '\n');
  console.log(`${key}: ${records.length} ${spec.kind} records from ${files.map((f) => f.split(path.sep).join('/')).join(', ')}; club ${spec.club} is ${clubId} in Phiora`);
  console.log(`  pictures here: ${here.length}, at media/phi-media/club/${clubId}/ (e.g. ${here[0]?.record.file.split('/').pop()})`);
  for (const [where, g] of Object.entries(owed)) console.log(`  still on Drive ${where}: ${g.length} (e.g. ${g[0].record.srcId})`);
  console.log(`  list: ${path.relative(ROOT, out).split(path.sep).join('/')}`);
  if (flag('--db')) await intoDb(spec, records);
  if (flag('--send')) {
    mustBeSignedIn();
    const exts = [...new Set(here.map((x) => path.extname(x.record.file)))];
    if (!send(path.join(MEDIA, 'club', clubId), 'club/' + clubId + '/', exts)) process.exit(1);
    console.log(`${key}: ${here.length} pictures sent to club/${clubId}/`);
  }
  if (!flag('--db') && !flag('--send') && !flag('--pull')) console.log('  dry run; --pull fetches what is on Drive, --db writes the records, --send the pictures');
}
