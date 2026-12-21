// OBS overlay feed for Choice: Cursed Draft.
// The game pushes a small snapshot of the current team; the overlay page (/?ov=CODE) polls it.
// Storage: the same Upstash Redis as /api/stats. A feed lives 30 days after its last push.
//   POST {op:"create"}             -> {code, tok}
//   POST {op:"push", c, tok, d}    -> {v}        (3 commands)
//   GET  ?c=CODE&v=N               -> {v, d?}    (1 command when nothing changed, 2 otherwise)
import { randomBytes } from "crypto";
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const TTL = 60 * 60 * 24 * 30;
const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const VW = 13;

async function pipe(cmds) {
  const r = await fetch(URL_ + "/pipeline", { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(cmds) });
  if (!r.ok) throw new Error("redis " + r.status);
  return (await r.json()).map(x => x.result);
}
const rnd = n => Array.from(randomBytes(n), x => ABC[x & 31]).join("");
const clean = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
const K = c => ({ k: `ov:${c}:k`, s: `ov:${c}:s` });
const ver = () => String(Date.now()).padStart(VW, "0").slice(-VW);

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!URL_ || !TOKEN) return res.status(503).json({ error: "storage not connected" });
  try {
    if (req.method === "GET") {
      const k = K(clean(req.query.c));
      const [head] = await pipe([["GETRANGE", k.s, "0", String(VW - 1)]]);
      if (!head) return res.status(404).json({ error: "no feed" });
      if (head === String(req.query.v)) return res.status(200).json({ v: head });
      const [s] = await pipe([["GET", k.s]]);
      if (!s) return res.status(404).json({ error: "no feed" });
      return res.status(200).json({ v: s.slice(0, VW), d: JSON.parse(s.slice(VW)) });
    }
    if (req.method !== "POST") { res.setHeader("Allow", "GET, POST"); return res.status(405).end(); }
    const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    if (b.op === "create") {
      for (let i = 0; i < 5; i++) {
        const c = rnd(6), tok = rnd(20), k = K(c);
        const [ok] = await pipe([["SET", k.k, tok, "NX", "EX", TTL]]);
        if (ok) { await pipe([["SET", k.s, ver() + "null", "EX", TTL]]); return res.status(200).json({ code: c, tok }); }
      }
      return res.status(503).json({ error: "try again" });
    }
    if (b.op === "push") {
      const k = K(clean(b.c));
      const [tok] = await pipe([["GET", k.k]]);
      if (!tok) return res.status(404).json({ error: "no feed" });
      if (b.tok !== tok) return res.status(403).json({ error: "not owner" });
      const v = ver(), body = v + JSON.stringify(b.d ?? null);
      if (body.length > 20000) return res.status(413).json({ error: "too big" });
      await pipe([["SET", k.s, body, "EX", TTL], ["EXPIRE", k.k, TTL]]);
      return res.status(200).json({ v });
    }
    return res.status(400).json({ error: "unknown op" });
  } catch (e) {
    return res.status(502).json({ error: "storage error" });
  }
}
