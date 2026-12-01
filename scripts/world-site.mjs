#!/usr/bin/env node
// A world's site from its spec: node scripts/world-site.mjs <key> [<key>...]
//
// app/<key>/site.json holds the whole app as data with placeholders; this fills them and writes
// app/<key>/public/data/<key>.json, the file the one host (app/phi) runs as /<key>/ (or at its own domain).
//   $tokens   every record of the site's club collection (scripts/collection.json): the same records, ids and picture
//             keys (club/<club id>/<file>) that collection-import.mjs writes into Phiora's database and the bucket, a
//             card each; written to public/data/token.json, which the block names as its `source`
//   $teaser   `teaser` tokens with pictures, spread over the collection
//   $hero     the first teaser's picture
//   $stats    the total, the count of each facet value, the traits and how many have a picture online
//   $facets   the facet row: `all`, then each value of the facet field
//   $traits   the trait names, for the grid's filters
//   $cities   the world's cities (Phiegg's world record) as lore sections
//   {n} {club.x} {world.x} in any string: the total and the fields of Phiegg's club and world records
// A picture counts as online where the media store (media/phi-media, the bucket's local twin) has it.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, recordsOf } from './collection.mjs';

const core = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/phiegg/src/data/core.json'), 'utf8'));
// The Bold Cities: each a land type and a world of the club, with its renders in Phiegg's public folder.
const boldCities = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/media/bold-cities.json'), 'utf8')).cities;
const PHIEGG_PUBLIC = path.join(ROOT, 'app/phiegg/public');
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const fmt = (n) => n.toLocaleString('en-US');
const build = (key) => {
  const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'app', key, 'site.json'), 'utf8'));
  // The club and the records come from the site's collection (collection.json), the one place a sheet is described.
  const { spec: set, files, traits, records } = recordsOf(spec.collection);
  const club = core.clubs.find((c) => c.id === set.club);
  const world = core.worlds.find((w) => w.clubId === set.club);
  // By number; `lead: "picture"` puts the tokens whose picture is online first (until every picture is there).
  // A card carries only what the site shows; the record itself (srcId, slug, clubId, file) is the database's.
  const tokens = records.map(({ record: { id, kind, route, number, title, sub, facet, fields, image } }) => ({ id, kind, route, number, title, sub, facet, fields, image }))
    .sort((a, b) => (spec.lead === 'picture' ? Number(!a.image) - Number(!b.image) : 0) || a.number - b.number);

  const pictured = tokens.filter((x) => x.image);
  const step = Math.max(1, Math.floor(pictured.length / spec.teaser));
  const teaser = pictured.filter((_, i) => i % step === 0).slice(0, spec.teaser).map(({ fields, ...x }) => x);
  const facetValues = [...new Set(tokens.map((x) => x.facet).filter(Boolean))];
  const count = (v) => tokens.filter((x) => x.facet === v).length;
  // The commonest first: the order a collection's own counts give, with no ladder written by hand.
  facetValues.sort((a, b) => count(b) - count(a));
  const stats = [
    { label: spec.stat.total, value: fmt(tokens.length) },
    ...facetValues.map((v) => ({ label: v, value: fmt(count(v)), sub: ((100 * count(v)) / tokens.length).toFixed(1) + '%' })),
    { label: spec.stat.traits, value: String(traits.length), sub: traits.join(', ') },
    { label: spec.stat.pictured, value: fmt(pictured.length), progress: pictured.length / tokens.length },
  ];
  // The club's other worlds (its cities): a card each, kind `world`, its renders as the gallery its sheet steps through.
  const worlds = core.worlds.filter((w) => w.clubId === set.club && w.id !== world?.id).map((w) => {
    const bc = boldCities.find((c) => c.name === w.name);
    const dir = 'world/' + slug(w.name) + '/view';
    const views = fs.existsSync(path.join(PHIEGG_PUBLIC, dir)) ? fs.readdirSync(path.join(PHIEGG_PUBLIC, dir)).filter((f) => f.endsWith('-1280.webp')).sort((a, b) => (a.startsWith('three') ? -1 : b.startsWith('three') ? 1 : a.localeCompare(b))) : [];
    const pics = views.map((f) => 'phiegg:' + dir + '/' + f);
    const land = bc?.land ?? w.tags?.find((x) => x !== 'bold city') ?? '';
    return { kind: 'world', id: w.id, route: 'world/' + w.id, title: w.name, sub: land, body: w.description, image: pics[0], gallery: pics,
      facet: land, fields: [[spec.world?.land ?? 'Land', land], ...(bc ? [[spec.world?.number ?? 'Number', bc.n + ' of ' + boldCities.length]] : []),
        ...(w.cities ?? []).map((c, i) => [(spec.world?.district ?? 'District') + ' ' + (i + 1), c.name + ' · ' + c.vibe])] };
  }).filter((w) => w.image);
  const fill = {
    $tokens: 'data/token.json', $teaser: teaser, $hero: teaser[0]?.image, $stats: stats, $facets: [spec.all, ...facetValues], $traits: traits,
    $cities: (world?.cities ?? []).map((c) => ({ title: c.name, body: c.vibe + '.' })),
    $worlds: worlds, $featured: (spec.featured ?? []).map((id) => worlds.find((w) => w.id === id)).filter(Boolean),
  };
  const words = (s) => s.replace(/\{n\}/g, fmt(tokens.length)).replace(/\{(club|world)\.(\w+)\}/g, (_, o, f) => String((o === 'club' ? club : world)?.[f] ?? ''));
  // A card that names a token by its own name (`"$token": "boldpups-1075"`) gets that record's id, address and picture.
  const bySrc = new Map(records.map(({ record }) => [record.srcId, record]));
  const named = ({ $token, ...rest }) => { const r = bySrc.get($token); if (!r) throw new Error(`${key}: no token ${$token}`); return { kind: r.kind, id: r.id, route: r.route, ...rest, ...(r.image ? { image: r.image } : {}) }; };
  const walk = (v) => (typeof v === 'string' ? (v in fill ? fill[v] : words(v)) : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v.$token ? named(v) : v).map(([k, x]) => [k, walk(x)])) : v);
  const app = walk(spec.app);

  const out = path.join(ROOT, 'app', key, 'public/data', key + '.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const tokenFile = path.join(path.dirname(out), 'token.json');
  fs.writeFileSync(out, JSON.stringify(app, null, 1) + '\n');
  fs.writeFileSync(tokenFile, JSON.stringify(tokens) + '\n');
  console.log(`${key}: ${fmt(tokens.length)} tokens from ${files.join(', ')}; ${fmt(pictured.length)} with pictures; facets ${facetValues.map((v) => v + ' ' + count(v)).join(', ')}; app ${(fs.statSync(out).size / 1e3).toFixed(0)} KB, tokens ${(fs.statSync(tokenFile).size / 1e6).toFixed(2)} MB`);
};

const keys = process.argv.slice(2);
if (!keys.length) { console.error('usage: node scripts/world-site.mjs <key> [<key>...]'); process.exit(1); }
keys.forEach(build);
