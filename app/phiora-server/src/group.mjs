// A group room: a room of its own with its people, never a host, as Phiogy's group conversation makes it. Its people
// read and write it as the two of a direct room do (room.mjs: kind `group`, `GET`/`POST /room/<app>/<room>`, marks,
// pins and votes). Its id begins as data/room.json `group.prefix` says (`gr-`), given by the window that makes it or
// made here. The record (kind `group`) is private like a direct room's: no /tree read serves it. Words and bounds
// are data/room.json (`group`, `word`).
//
//   POST   /group/<app>              { room?, name, member: [<account id>] } → 201 { room, name, member, at }
//                                    the viewer is among the members whether named or not
//   GET    /group/<app>              { group: [{ room, name, member, at }] }  the viewer's groups, latest first
//   PATCH  /group/<app>/<room>       { name?, member? } → { room, name, member, at }   by a member
//   DELETE /group/<app>/<room>/me    → { room, member }   the viewer leaves; the last to leave takes the group with them
import { randomBytes } from 'node:crypto';
import { APP, ROOM_DATA, RoomError, no } from './room.mjs';

const G = ROOM_DATA.group; const MOST = ROOM_DATA.most;
const ROOM = new RegExp(G.room);
/** Whether a room's name is a group's, by how it begins. */
export const isGroupRoom = (room) => room.startsWith(G.prefix);

/** The group rooms of the apps: made, listed, changed and left by their people. */
export function createGroups(rooms, store) {
  const keyOf = (app, room) => app + '/' + room;
  const docOf = async (app, room) => (await store.getItem('group', rooms.idOf('group', keyOf(app, room))))?.doc ?? null;
  /** A group as its people read it. */
  const card = (app, g) => ({ room: g.room.slice(app.length + 1), name: g.name, member: g.member, at: g.at });
  const full = () => { const e = new RoomError(400, 'group_full'); e.message = e.message.replace('{n}', G.most); throw e; };
  /** The people of a group as they may be given: accounts, in the order given, the viewer among them; two at least, so many at most. */
  const membersOf = async (u, list) => {
    const ids = [...new Set([...(Array.isArray(list) ? list.filter((x) => typeof x === 'string') : []), u.id])];
    if (ids.length < G.least) no(400, 'bad_group'); if (ids.length > G.most) full();
    if (!(await Promise.all(ids.map(rooms.personOf))).every(Boolean)) no(400, 'bad_member');
    return ids;
  };
  const nameOf = (s) => { const name = String(s ?? '').trim(); if (!name || name.length > MOST.label) no(400, 'bad_group'); return name; };
  /** The id a group is made with: the window's, or one made here. */
  const roomOf = (s) => { if (s == null || s === '') return G.prefix + randomBytes(6).toString('hex'); if (typeof s !== 'string' || !ROOM.test(s)) no(400, 'bad_group_id'); return s; };
  const inApp = (u, app) => { rooms.guard(u); if (!APP.test(app) || !rooms.places(app)) no(404, 'bad_room'); };
  /** A group one of its people may change: refused to a stranger. */
  const ours = async (u, app, room) => {
    const had = await docOf(app, room); if (!had) no(404, 'no_group');
    if (!had.member.includes(u.id) && !rooms.editor(u)) no(403, 'not_member');
    return had;
  };

  /** Make a group: its people read it from now on. The same id twice is refused. */
  async function make(u, app, body) {
    inApp(u, app); rooms.rate(u);
    const room = roomOf(body.room); const name = nameOf(body.name); const member = await membersOf(u, body.member);
    const key = keyOf(app, room); const id = rooms.idOf('group', key);
    return rooms.lock(id, async () => {
      if (await store.getItem('group', id)) no(409, 'group_taken');
      const doc = { id, app, room: key, ownerId: u.id, name, member, at: Date.now() };
      await rooms.save('group', doc, u, 'create', Object.keys(doc)); rooms.bump(key);
      return card(app, doc);
    });
  }
  /** The groups the viewer is in, the latest first. */
  async function mine(u, app) {
    inApp(u, app);
    const all = (await store.itemsWhere('group', 'app', app)).filter((g) => g.member?.includes(u.id)).sort((a, b) => b.at - a.at);
    return { group: all.map((g) => card(app, g)) };
  }
  /** Rename a group or change who is in it, by one of its people. */
  async function change(u, app, room, body) {
    inApp(u, app); rooms.rate(u);
    return rooms.lock(rooms.idOf('group', keyOf(app, room)), async () => {
      const had = await ours(u, app, room);
      const doc = { ...had, ...(body.name != null ? { name: nameOf(body.name) } : {}), ...(body.member != null ? { member: await membersOf(u, body.member) } : {}) };
      await rooms.save('group', doc, u, 'update', ['name', 'member']); rooms.bump(had.room);
      return card(app, doc);
    });
  }
  /** Leave a group: it is the others' from now on; the last to leave takes it with them. */
  async function leave(u, app, room) {
    inApp(u, app); rooms.rate(u);
    return rooms.lock(rooms.idOf('group', keyOf(app, room)), async () => {
      const had = await ours(u, app, room);
      const doc = { ...had, member: had.member.filter((m) => m !== u.id) };
      if (doc.member.length) await rooms.save('group', doc, u, 'update', ['member']);
      else await store.removeItem('group', had.id, { origin: 'api', owner: had.ownerId, by: u.id }, { action: 'delete', byId: u.id, byHandle: u.handle ?? null });
      rooms.bump(had.room);
      return { room, member: doc.member };
    });
  }
  return { make, mine, change, leave };
}

/** Answer `route` when it is a group's; otherwise leave the response open for the next routes. */
export async function groupRoute(route, { groups, pathname, readBody, req, res, send, u }) {
  const m = pathname.match(/^\/group\/([^/]+)(?:\/([^/]+?)(\/me)?)?$/); if (!m) return;
  const [, app, room, me] = m;
  if (!room && req.method === 'GET') return send(res, 200, await groups.mine(u, app));
  if (!room && req.method === 'POST') return send(res, 201, await groups.make(u, app, (await readBody(req)) || {}));
  if (room && !me && req.method === 'PATCH') return send(res, 200, await groups.change(u, app, room, (await readBody(req)) || {}));
  if (room && me && req.method === 'DELETE') return send(res, 200, await groups.leave(u, app, room));
}
