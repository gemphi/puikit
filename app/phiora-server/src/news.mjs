// What is new for a person across an app's rooms: in each room they may see, how many messages came after they last
// read it, and every message that names them (`@handle`, or `@everyone` and `@here` in a host's room) or answers one
// of theirs (`@everyone` in a host's room or a group's). A room is read when its page or window asks for it (room.mjs tells this module); the mark is a private
// record of kind `seen`, one for each person and app. Only what came in the last days (data/room.json `news`) is
// looked at. Apps ask now and then, so the menu's counts and the inbox hold what others wrote.
//
//   GET /news/<app>   { room: { <room>: n }, item: [{ room, id, by, name, at, text?, why: mention | reply, all? }] }
import { APP, ROOM_DATA, no } from './room.mjs';

export function createNews(rooms, store) {
  const keyOf = (app, u) => rooms.idOf('seen', app + '/' + u.id);
  /** When the person last read each room of an app, by `<app>/<room>`. */
  const seenOf = async (app, u) => (await store.getItem('seen', keyOf(app, u)))?.doc?.room ?? {};

  // A room read up to a message is read up to then; a mark only moves forward.
  rooms.onRead(async (u, r, at) => {
    if (!u || u.guest) return;
    const key = keyOf(r.app, u);
    await rooms.lock(key, async () => {
      const had = (await store.getItem('seen', key))?.doc;
      if ((had?.room?.[r.key] ?? 0) >= at) return;
      await rooms.save('seen', { ...(had ?? { id: key, app: r.app, ownerId: u.id }), room: { ...had?.room, [r.key]: at } }, u, had ? 'update' : 'create', ['room']);
    }).catch(() => {});
  });

  async function news(u, app) {
    rooms.guard(u); if (!APP.test(app) || !rooms.places(app)) no(404, 'bad_room');
    const since = Date.now() - ROOM_DATA.news.days * 24 * 3600 * 1000;
    const all = (await store.itemsWhere('message', 'app', app)).filter((x) => x.at > since && x.ownerId !== u.id);
    const seen = await seenOf(app, u);
    // Which rooms they may see, asked once for each room.
    const may = new Map();
    for (const key of new Set(all.map((x) => x.room))) {
      const r = await rooms.roomOf(app, key.slice(app.length + 1)).catch(() => null);
      may.set(key, !!r && r.kind !== 'own' && rooms.verbsOf(u, r).includes('see') ? r : null);
    }
    const shown = all.filter((x) => may.get(x.room));
    const room = {};
    for (const x of shown) if (x.at > (seen[x.room] ?? 0)) { const id = x.room.slice(app.length + 1); room[id] = (room[id] ?? 0) + 1; }
    const item = shown.filter((x) => x.to?.includes(u.id) || x.re === u.id || (x.all && may.get(x.room).kind !== 'direct'))
      .sort((a, b) => b.at - a.at).slice(0, ROOM_DATA.news.most)
      .map((x) => ({ room: x.room.slice(app.length + 1), id: x.ref, by: x.ownerId, name: x.byName, at: x.at, ...(x.text ? { text: x.text } : {}),
        why: x.to?.includes(u.id) || (x.all && x.re !== u.id) ? 'mention' : 'reply', ...(x.all && !x.to?.includes(u.id) ? { all: true } : {}) }));
    return { room, item };
  }
  return { news };
}

/** Answer `route` when it is what is new; otherwise leave the response open for the next routes. */
export async function newsRoute(route, { news, pathname, req, res, send, u }) {
  const m = req.method === 'GET' && pathname.match(/^\/news\/([^/]+)$/);
  if (m) return send(res, 200, await news.news(u, m[1]));
}
