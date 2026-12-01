// A club collection's records from its trait sheet, in the shape Phiora's database keeps them. One builder, so the
// database, the picture names on S3 and the site all agree. Used by collection-import.mjs (database and S3) and
// world-site.mjs (the site's stats and cards). What to read is data: scripts/collection.json.
//
// A record: { id, srcId, slug, kind, route, collection, clubId, number, title, sub, facet, fields, file, image? }
//   id      Phiora's id, md5 of `<kind>:<srcId>`, the same as every seeded record (tree.mjs normalizeSources)
//   srcId   `<collection>-<n>`, the token's own name
//   file    the picture's key, `club/<the club's Phiora id>/<file>` (BOLDPUPS-00001.webp), in S3 and in the local
//           media store alike
//   image   `cdn:<file>`, present once the picture is in the local media store
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { md5, slugify } from '../app/phiora-server/src/tree.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MEDIA = path.join(ROOT, 'media/phi-media');
const all = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/collection.json'), 'utf8')).collection;

/** The entry of collection.json named `key`. */
export const collectionOf = (key) => {
  const spec = all.find((c) => c.key === key);
  if (!spec) throw new Error(`no collection ${key} in scripts/collection.json (there are: ${all.map((c) => c.key).join(', ')})`);
  return spec;
};

/** A sheet: one CSV or TSV file, or a folder of them (one header, the first file's names). */
export const readSheet = (where) => {
  const at = path.join(ROOT, where);
  const files = fs.statSync(at).isDirectory() ? fs.readdirSync(at).filter((f) => /\.(tsv|csv)$/i.test(f)).sort().map((f) => path.join(at, f)) : [at];
  const cells = (line, file) => (file.toLowerCase().endsWith('.csv') ? csvCells(line) : line.split('\t')).map((v) => v.trim());
  let head;
  const rows = [];
  for (const file of files) {
    const [first, ...lines] = fs.readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
    head ??= cells(first, file);
    for (const l of lines) rows.push(Object.fromEntries(cells(l, file).map((v, i) => [head[i], v])));
  }
  return { head, rows, files: files.map((f) => path.relative(ROOT, f)) };
};

/** One CSV line's cells: commas outside quotes split, "" inside quotes is a quote. */
const csvCells = (line) => {
  const out = [];
  let cell = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted && c === '"' && line[i + 1] === '"') { cell += '"'; i++; }
    else if (c === '"') quoted = !quoted;
    else if (c === ',' && !quoted) { out.push(cell); cell = ''; }
    else cell += c;
  }
  return [...out, cell];
};

/** The value of a per-row rule ({ all } or { by, <value>: ... }) for a row. */
const ruleOf = (rule, row) => (rule?.by ? rule[row[rule.by]] : rule?.all);

/**
 * The collection's records, by number, each with where its finished picture is now (`source`, or null) and the
 * key it has in the bucket. The picture is linked into the local media store under that key (a hard link, no copy).
 */
export const recordsOf = (key) => {
  const spec = collectionOf(key);
  const { head, rows, files } = readSheet(spec.sheet);
  const name = (h) => spec.field?.[h] ?? h;
  const clubId = md5('club:' + spec.club);
  const out = rows.filter((r) => /^\d+$/.test(r[spec.number] ?? '')).map((r) => {
    const n = String(Number(r[spec.number]));
    const n5 = n.padStart(5, '0');
    const fields = head.filter((h) => !spec.drop.includes(h) && r[h]).map((h) => [name(h), spec.correct?.[r[h]] ?? r[h]]);
    const fact = (f) => fields.find(([k]) => k === name(f) || k === f)?.[1];
    const srcId = key + '-' + n;
    const id = md5(spec.kind + ':' + srcId);
    const title = spec.title.replace('{n}', n);
    const file = 'club/' + clubId + '/' + spec.file.replace('{n5}', n5).replace('{n}', n);
    const from = ruleOf(spec.picture, r)?.replace('{n5}', n5).replace('{n}', n);
    const source = from && fs.existsSync(path.join(MEDIA, from)) ? path.join(MEDIA, from) : null;
    const here = path.join(MEDIA, file);
    if (source && !fs.existsSync(here)) { fs.mkdirSync(path.dirname(here), { recursive: true }); fs.linkSync(source, here); }
    const record = { id, srcId, slug: slugify(title), kind: spec.kind, route: spec.kind + '/' + id, collection: key, clubId, number: Number(n),
      title, sub: fact(spec.sub), facet: fact(spec.facet), fields, file, ...(fs.existsSync(here) ? { image: 'cdn:' + file } : {}) };
    return { record, row: r, drive: ruleOf(spec.drive, r) ?? null };
  }).sort((a, b) => a.record.number - b.record.number);
  return { spec, clubId, files, traits: head.filter((h) => !spec.drop.includes(h)).map(name), records: out };
};
