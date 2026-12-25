// CHOICE Cup: small online tournaments (4 or 8 players, single elimination) for Choice: Cursed Draft.
// One event is one JSON value in the same Upstash Redis as the rooms: "cup:CODE" = 13-digit version + JSON, kept 30 days after the last change.
// A poll that finds nothing new costs 1 command, a change 2 (read, then compare-and-set so two people can't overwrite each other).
//   POST {op:"create", ...info}          -> {code, ref}      ref = the organiser's key; whoever holds it is a referee
//   GET  ?c=CODE&v=N                     -> {v, now, d?}     header x-cup-tok (player) and/or x-cup-ref (referee) add what only they may see
//   POST {op, c, tok|ref, ...}           -> {v, now, d, ...}
// Players: join, me, quit, room, draft, gid, rep   Referee: info, kick, here, start, restart, redraft, ok, set, unset, del
// No contact details are collected: a player is a display name, an avatar number and a clip-consent choice.
import { randomBytes } from "crypto";
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const PRE = process.env.VERCEL_ENV === "preview" ? "cup:preview:" : "cup:";
const TTL = String(60 * 60 * 24 * 30), ROOM_TTL = "7200", VW = 13, SPARE = 2;
const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const rnd = n => Array.from(randomBytes(n), b => ABC[b % 32]).join("");
const CAS = "if string.sub(redis.call('GET',KEYS[1]) or '',1,13)==ARGV[1] then redis.call('SET',KEYS[1],ARGV[2],'EX',ARGV[3]) return 1 else return 0 end";

async function pipe(cmds) {
  const r = await fetch(URL_ + "/pipeline", { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(cmds) });
  if (!r.ok) throw new Error("redis " + r.status + " " + (await r.text()).slice(0, 200));
  return (await r.json()).map(x => { if (x.error) throw new Error("redis: " + x.error); return x.result; });
}
class Bad extends Error { constructor(m, s = 400) { super(m); this.status = s; } }
const text = (s, n) => Array.from(String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, " ").trim()).slice(0, n).join("");
const code = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const CLIP = ["yes", "blur", "no"];
const info = (b, o = {}) => ({
  name: text(b.name, 40) || o.name || "CHOICE Cup", when: text(b.when, 60), prize: text(b.prize, 80), contact: text(b.contact, 200),
  cap: [4, 8].includes(b.cap) ? b.cap : o.cap || 8, bo: [1, 3].includes(b.bo) ? b.bo : o.bo || 3, fmt: ["single", "double"].includes(b.fmt) ? b.fmt : o.fmt || "single" });
// How many games win a match.
const need = d => d.info.bo === 3 ? 2 : 1;
const goodScore = (d, a, b) => int(a, 0, 2) && int(b, 0, 2) && Math.max(a, b) === need(d) && Math.min(a, b) < need(d);
const newMatch = (r, i, a, b) => ({ r, i, a, b, sa: null, sb: null, w: null });

// Put a match's winner into the next round; a match that has started there can't be changed underneath.
function advance(d, k) {
  const m = d.ms[k], up = d.ms.find(x => x.r === m.r + 1 && x.i === m.i >> 1);
  if (!up) { d.phase = m.w ? "done" : "live"; d.champ = m.w || null; return; }
  up[m.i % 2 ? "b" : "a"] = m.w;
}
const upStarted = (d, m) => { const up = d.ms.find(x => x.r === m.r + 1 && x.i === m.i >> 1); return !!up && !!(up.room || up.draft || up.w); };
function win(d, k, a, b) { const m = d.ms[k]; m.sa = a; m.sb = b; m.w = a > b ? m.a : m.b; m.rep = null; m.end = Date.now(); advance(d, k); }

function start(d) {
  const ps = d.ps.filter(p => p.here).slice(0, d.info.cap);
  if (ps.length < 2) throw new Bad("need 2 players");
  for (let i = ps.length - 1; i > 0; i--) { const j = randomBytes(4).readUInt32BE() % (i + 1); [ps[i], ps[j]] = [ps[j], ps[i]]; }
  let size = 2; while (size < ps.length) size *= 2;
  d.ms = []; d.champ = null; d.phase = "live"; d.size = size;
  for (let r = 0, n = size / 2; n >= 1; r++, n /= 2) for (let i = 0; i < n; i++) d.ms.push(newMatch(r, i, null, null));
  // Everyone gets an A or B seat in round one; with an odd number, the last seats stay empty and those players go through.
  for (let i = 0; i < size / 2; i++) { d.ms[i].a = ps[i].id; d.ms[i].b = ps[size / 2 + i] ? ps[size / 2 + i].id : null; }
  if (size > 2) for (let i = 0; i < size / 2; i++) if (!d.ms[i].b) { d.ms[i].w = d.ms[i].a; d.ms[i].bye = true; advance(d, i); }
}

// What a draft looked like, checked field by field: it came from a player's device.
const teamOk = t => Array.isArray(t) && t.length === 6 && t.every(x => x === null || int(x, 0, 17)) ? t : null;
function draft(b) {
  if (!b || typeof b !== "object") throw new Bad("bad draft");
  const side = s => {
    if (!s || !teamOk(s.t) || s.t.includes(null)) throw new Bad("bad draft");
    const six = (v, f) => Array.from({ length: 6 }, (_, i) => f(Array.isArray(v) ? v[i] : null));
    return { t: s.t, ko: six(s.ko, x => x ? 1 : 0), it: six(s.it, x => x ? text(x, 40) : null), mono: int(s.mono, 0, 17) ? s.mono : null };
  };
  const play = x => x && typeof x === "object" ? { c: /^[a-z]{1,12}$/.test(x.c || "") ? x.c : "pass", r: /^[a-z]{1,10}$/.test(x.r || "") ? x.r : "" } : { c: "pass", r: "" };
  return { at: Date.now(), ko: int(b.ko, 0, 17) ? b.ko : null, A: side(b.A), B: side(b.B),
    first: b.first && teamOk(b.first.A) && teamOk(b.first.B) ? { A: b.first.A, B: b.first.B } : null,
    cmds: (Array.isArray(b.cmds) ? b.cmds : []).slice(0, 3).map(c => ({ A: play(c && c.A), B: play(c && c.B), tA: teamOk(c && c.tA), tB: teamOk(c && c.tB) })) };
}

// The public picture: no keys. A player also gets their own id, and the seat key of a room they play in.
function view(d, tok, ref) {
  const me = tok ? d.ps.find(p => p.tok === tok) : null, isRef = !!ref && ref === d.ref;
  const o = { info: d.info, phase: d.phase, size: d.size || null, champ: d.champ || null, made: d.made,
    ps: d.ps.map(p => ({ id: p.id, n: p.n, av: p.av, clip: p.clip, here: !!p.here })),
    ms: d.ms.map(m => { const { room, rep, gid, ...x } = m; const seat = me && (m.a === me.id ? "a" : m.b === me.id ? "b" : null);
      return { ...x, room: room ? { c: room.c, in: room.in || "" } : null, rep: rep || null, gid: (seat || isRef) && gid ? gid : null }; }) };
  if (me) o.me = me.id; if (isRef) o.ref = true;
  return o;
}

const REF = ["info", "kick", "here", "start", "restart", "redraft", "ok", "set", "unset", "del"];
async function act(d, b) {
  const isRef = !!b.ref && b.ref === d.ref, me = b.tok ? d.ps.find(p => p.tok === b.tok) : null;
  if (REF.includes(b.op) && !isRef) throw new Bad("referee only", 403);
  if (["me", "quit", "room", "draft", "gid", "rep"].includes(b.op) && !me) throw new Bad("players only", 403);
  const k = b.m, m = int(k, 0, d.ms.length - 1) ? d.ms[k] : null;
  if (["room", "draft", "gid", "rep", "redraft", "ok", "set", "unset"].includes(b.op) && !m) throw new Bad("no match", 404);
  const seat = m && me ? (m.a === me.id ? "a" : m.b === me.id ? "b" : null) : null;
  if (["room", "draft", "gid", "rep"].includes(b.op)) {
    if (!seat) throw new Bad("not your match", 403);
    if (!m.a || !m.b) throw new Bad("no opponent yet", 409);
    if (m.w) throw new Bad("match over", 409);
  }
  switch (b.op) {
    case "join": {
      if (me) throw new Bad("already in", 409);
      if (d.phase !== "signup") throw new Bad("closed", 409);
      if (d.ps.length >= d.info.cap + SPARE) throw new Bad("full", 409);
      const n = text(b.name, 20); if (!n) throw new Bad("name");
      if (d.ps.some(p => p.n.toLowerCase() === n.toLowerCase())) throw new Bad("name taken", 409);
      const tok = rnd(20); d.pn = (d.pn || 0) + 1;
      d.ps.push({ id: "p" + d.pn, n, av: int(b.av, 0, 40) ? b.av : 0, clip: CLIP.includes(b.clip) ? b.clip : "no", here: false, tok });
      return { tok };
    }
    case "me":
      if (b.clip !== undefined) { if (!CLIP.includes(b.clip)) throw new Bad("clip"); me.clip = b.clip; }
      if (b.here !== undefined && d.phase === "signup") me.here = !!b.here;
      return {};
    case "quit": if (d.phase !== "signup") throw new Bad("already started", 409); d.ps = d.ps.filter(p => p !== me); return {};
    case "info": if (d.phase !== "signup") { b.cap = d.info.cap; b.bo = d.info.bo; b.fmt = d.info.fmt; } d.info = info(b, d.info); return {};
    case "kick": if (d.phase !== "signup") throw new Bad("already started", 409); d.ps = d.ps.filter(p => p.id !== b.p); return {};
    case "here": { const p = d.ps.find(x => x.id === b.p); if (!p) throw new Bad("no player", 404); p.here = !!b.on; return {}; }
    case "start": if (d.phase !== "signup") throw new Bad("already started", 409); start(d); return {};
    case "restart": d.phase = "signup"; d.ms = []; d.champ = null; d.size = null; return {};
    // The link room for a draft: made on the server with both seats already taken, so only these two players can sit down.
    case "room": {
      if (m.draft) throw new Bad("draft done", 409);
      let live = null; if (m.room) [live] = await pipe([["EXPIRE", `rm:${m.room.c}:m`, ROOM_TTL]]);
      if (!live) {
        const h = rnd(16), g = rnd(16); let c = null;
        for (let i = 0; i < 5 && !c; i++) { const t = rnd(4), [ok] = await pipe([["SET", `rm:${t}:m`, JSON.stringify({ host: h, guest: g }), "NX", "EX", ROOM_TTL], ["SET", `rm:${t}:s`, String(Date.now()).padStart(VW, "0") + "null", "EX", ROOM_TTL]]); if (ok) c = t; }
        if (!c) throw new Bad("try again", 503);
        m.room = { c, h, g, in: "" };
      }
      if (!m.room.in.includes(seat)) m.room.in += seat;
      return { room: { c: m.room.c, role: seat === "a" ? "host" : "guest", tok: seat === "a" ? m.room.h : m.room.g } };
    }
    case "draft": if (seat !== "a") throw new Bad("host only", 403); if (m.draft) return {}; m.draft = draft(b.d); m.ok = ""; return {};
    case "gid": m.gid = text(b.id, 16).replace(/[^A-Za-z0-9 -]/g, ""); return {};
    // A score counts once the other player sends the same one, or a referee confirms it.
    case "rep": {
      if (!m.draft) throw new Bad("draft first", 409);
      if (!goodScore(d, b.a, b.b)) throw new Bad("score");
      if (m.rep && m.rep.by !== seat && m.rep.a === b.a && m.rep.b === b.b) win(d, k, b.a, b.b); else m.rep = { by: seat, a: b.a, b: b.b };
      return {};
    }
    case "redraft": if (m.w) throw new Bad("match over", 409); for (const x of ["room", "draft", "ok", "gid", "rep"]) delete m[x]; return {};
    case "ok": { if (!m.draft || !["a", "b"].includes(b.s)) throw new Bad("draft first", 409); const s = (m.ok || "").replace(b.s, ""); m.ok = b.on ? s + b.s : s; return {}; }
    case "set": if (!m.a || !m.b) throw new Bad("no opponent yet", 409); if (!goodScore(d, b.a, b.b)) throw new Bad("score");
      if (m.w && upStarted(d, m)) throw new Bad("next match started", 409); win(d, k, b.a, b.b); return {};
    case "unset": if (m.bye || !m.w) throw new Bad("nothing to undo", 409); if (upStarted(d, m)) throw new Bad("next match started", 409);
      m.sa = m.sb = m.w = null; delete m.end; advance(d, k); return {};
  }
  throw new Bad("bad op");
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!URL_ || !TOKEN) return res.status(503).json({ error: "storage not connected" });
  try {
    if (req.method === "GET") {
      if (req.query.check && process.env.VERCEL_ENV === "preview") {   // temporary: run a whole tiny event against the real store
        const run = async (body, hdr = {}) => { let out; await handler({ method: body ? "POST" : "GET", headers: hdr, query: body ? {} : { c: run.c }, body }, { setHeader() {}, status(s) { this.s = s; return this; }, json(o) { out = { s: this.s, ...o }; }, end() {} }); return out; };
        const e = await run({ op: "create", cap: 4 }), c = run.c = e.code, js = await Promise.all([0, 1, 2, 3].map(i => run({ op: "join", c, name: "t" + i })));
        for (const j of js) await run({ op: "me", c, tok: j.tok, here: true });
        const st = await run({ op: "start", c, ref: e.ref }), m = st.d.ms[0], A = js.find(j => j.d.me === m.a), B = js.find(j => j.d.me === m.b);
        const r = await Promise.all([run({ op: "room", c, tok: A.tok, m: 0 }), run({ op: "room", c, tok: B.tok, m: 0 })]), t = [0, 1, 2, 3, 4, 5];
        const dr = await run({ op: "draft", c, tok: A.tok, m: 0, d: { ko: 1, A: { t }, B: { t } } }), s1 = await run({ op: "rep", c, tok: A.tok, m: 0, a: 2, b: 0 }), s2 = await run({ op: "rep", c, tok: B.tok, m: 0, a: 2, b: 0 }), g = await run(null), x = await run({ op: "del", c, ref: e.ref }), g2 = await run(null);
        return res.status(200).json({ create: e.s, joins: js.map(j => j.s), players: st.d.ps.length, start: st.s, sameRoom: r[0].room.c === r[1].room.c, roles: r.map(q => q.room.role), draft: dr.s, one: s1.d.ms[0].w, both: s2.d.ms[0].w === m.a, next: g.d.ms[2], del: x, after: g2.s });
      }
      const c = code(req.query.c); if (!c) throw new Bad("no code", 404);
      const key = PRE + c, [head] = await pipe([["GETRANGE", key, "0", String(VW - 1)]]);
      if (!head) throw new Bad("no cup", 404);
      if (head === String(req.query.v)) return res.status(200).json({ v: head, now: Date.now() });
      const [s] = await pipe([["GET", key]]); if (!s) throw new Bad("no cup", 404);
      return res.status(200).json({ v: s.slice(0, VW), now: Date.now(), d: view(JSON.parse(s.slice(VW)), String(req.headers["x-cup-tok"] || ""), String(req.headers["x-cup-ref"] || "")) });
    }
    if (req.method !== "POST") { res.setHeader("Allow", "GET, POST"); return res.status(405).end(); }
    const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    if (b.op === "create") {
      const ref = rnd(24), d = { info: info(b), phase: "signup", ref, ps: [], ms: [], made: Date.now() };
      for (let i = 0; i < 5; i++) {
        const c = rnd(5), [ok] = await pipe([["SET", PRE + c, String(Date.now()).padStart(VW, "0") + JSON.stringify(d), "NX", "EX", TTL]]);
        if (ok) return res.status(200).json({ code: c, ref });
      }
      throw new Bad("try again", 503);
    }
    const c = code(b.c), key = PRE + c; if (!c) throw new Bad("no code", 404);
    let made = null;   // a room made on the first try is kept if the save has to be repeated
    for (let i = 0; i < 14; i++) {
      const [s] = await pipe([["GET", key]]); if (!s) throw new Bad("no cup", 404);
      const v0 = s.slice(0, VW), d = JSON.parse(s.slice(VW));
      if (b.op === "del") { if (!b.ref || b.ref !== d.ref) throw new Bad("referee only", 403); await pipe([["DEL", key]]); return res.status(200).json({ gone: true }); }
      if (made && d.ms[b.m] && !d.ms[b.m].room && !d.ms[b.m].draft) d.ms[b.m].room = { ...made };
      const extra = await act(d, b);
      if (b.op === "room") made = { ...d.ms[b.m].room, in: "" };
      const v1 = String(Math.max(Date.now(), +v0 + 1)).padStart(VW, "0"), body = v1 + JSON.stringify(d);
      if (body.length > 200000) throw new Bad("too big", 413);
      const [ok] = await pipe([["EVAL", CAS, "1", key, v0, body, TTL]]);
      if (ok) return res.status(200).json({ v: v1, now: Date.now(), d: view(d, extra.tok || String(b.tok || ""), String(b.ref || "")), ...extra });
      await new Promise(r => setTimeout(r, 20 + Math.random() * (60 + 40 * i)));
    }
    throw new Bad("busy, try again", 503);
  } catch (e) {
    return res.status(e.status || 502).json({ error: e.status ? e.message : "storage error", dbg: process.env.VERCEL_ENV === "preview" ? String(e.stack).slice(0, 400) : undefined });
  }
}
