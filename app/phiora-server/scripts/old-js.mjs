// Records from the old JS apps into Phiora, through its API, as old-js.json says: the old files stay the source and
// Phiora holds the records (no record lists in git). Each row is created, or edited when it is already there.
//   node scripts/old-js.mjs                 against http://localhost:4300, signed in with the first demo account
//   PHIORA=https://phiegg.com/api PHI_COOKIE='phi_sid=...' node scripts/old-js.mjs   (an editor's session)
//   node scripts/old-js.mjs --dry           print the records, send nothing
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const here = new URL('.', import.meta.url);
const plan = JSON.parse(readFileSync(new URL('old-js.json', here), 'utf8'));
const ts = createRequire(import.meta.url)('typescript');
const api = (process.env.PHIORA || 'http://localhost:4300').replace(/\/$/, '');
const dry = process.argv.includes('--dry');

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const named = (s) => plan.name[s] ?? s;
/** Old text in the house's words now. */
const worded = (v) => (typeof v === 'string' ? Object.entries(plan.word ?? {}).reduce((t, [a, b]) => t.split(a).join(b), v) : v);

/** A TypeScript module's exports, its imports stubbed (types and helpers only are imported by the data files). */
const exportsOf = (file) => {
  const js = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const mod = { exports: {} };
  vm.runInNewContext(js, { module: mod, exports: mod.exports, require: () => new Proxy({}, { get: () => () => null }) });
  return mod.exports;
};
/** A top-level `const NAME = [...];` of a view file, read as a literal (views hold JSX the data does not need). */
const constOf = (file, name) => {
  const src = readFileSync(file, 'utf8');
  const at = src.indexOf('const ' + name + ' = ['); if (at < 0) throw new Error(name + ' not in ' + file);
  const end = src.indexOf('];', at);
  const lit = src.slice(src.indexOf('[', at), end + 1).replace(/ as const/g, '');
  return vm.runInNewContext('(' + lit + ')');
};
const rowsOf = (s) => (s.const ? constOf(join(plan.root, s.file), s.const) : exportsOf(join(plan.root, s.file))[s.export]);

/** One source's rows as records: kept fields, renamed, worded, named as the house names them now, pictured. */
const recordsOf = (s) => {
  const extra = s.merge ? new Map(rowsOf(s.merge).map((r) => [named(r[s.merge.by]), r])) : new Map();
  return rowsOf(s).map((r) => {
    const name = named(r[s.id]); const id = slug(name);
    const fields = {};
    for (const k of s.keep) {
      if (r[k] === undefined) continue;
      const v = k === 'name' ? name : s.value?.[k]?.[r[k]] ?? r[k];
      fields[s.as?.[k] ?? k] = worded(v);
    }
    const m = extra.get(name); if (m) for (const k of s.merge.keep) if (m[k] !== undefined && m[k] !== 0) fields[k] = m[k];
    if (s.image?.[id]) fields.image = s.image[id];
    return { kind: s.kind, id, fields };
  });
};

/** A session: the cookie given, or the first demo account's (this machine's Phiora only). */
const session = async () => {
  if (process.env.PHI_COOKIE) return process.env.PHI_COOKIE;
  const users = await (await fetch(api + '/auth/demo-user')).json();
  const r = await fetch(api + '/auth/demo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ userId: users[0].id }) });
  if (!r.ok) throw new Error('demo sign-in refused: ' + r.status);
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
};

const records = plan.source.flatMap(recordsOf);
if (dry) { console.log(JSON.stringify(records, null, 2)); process.exit(0); }
const cookie = await session();
const send = (method, path, body) => fetch(api + path, { method, headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) });
// What Phiora holds already, by kind and name: those are edited, the rest created, so a second run changes nothing new.
const held = new Map();
for (const kind of new Set(records.map((r) => r.kind))) {
  const got = await (await fetch(api + '/tree/rows?kind=' + kind + '&n=1000', { headers: { cookie } })).json();
  for (const row of got.rows ?? []) if (!held.has(kind + ':' + row.name)) held.set(kind + ':' + row.name, row.id);
}
for (const r of records) {
  const id = held.get(r.kind + ':' + r.fields.name);
  const res = id ? await send('PATCH', '/tree/item/' + r.kind + '/' + id, { fields: r.fields }) : await send('POST', '/tree/item', r);
  console.log(r.kind.padEnd(8), r.id.padEnd(18), id ? 'edit' : 'new', res.status, res.ok ? '' : (await res.text()).slice(0, 120));
  await new Promise((ok) => setTimeout(ok, 2100)); // Phiora takes 30 changes a minute from one person
}
