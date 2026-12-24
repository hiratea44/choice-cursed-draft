// Play log for the site owner (owner.html): when people open the game, which mode they draw, and how they play.
// Anonymous: no names, IP addresses or team data are kept. A device shows up as a short tag that changes every day.
// Each event costs 1 Redis command, reading a day costs 1. Days are Thai time and are deleted after 40 days.
//   POST {ev:"open"|"draw"|"room"|"join", id, mode?, kind?}
//   GET  ?day=YYYY-MM-DD   with header x-owner-key  -> {day, now, rows:["HHMM|tag|ev|mode|kind"]}
import { createHash } from "crypto";
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const OWNER = "50c7c76d98f07c445d81e78c5d0fe67a01f8d74f2679d4e1e2287c1783b39c0a"; // SHA-256 of the owner's random key; the key itself is not in the repo
const PRE = process.env.VERCEL_ENV === "preview" ? "plays:preview:" : "plays:";   // try-outs on a Preview stay out of the real numbers
const TTL = 60 * 60 * 24 * 40, MAX = 20000;
const EV = ["open", "draw", "room", "join"], KIND = ["quick", "jinx", "two", "link"];
const MODES = ["cursed", "calamity", "safari", "mirror", "chaos", "shadow", "box", "gym", "color", "pcbox"];
const sha = s => createHash("sha256").update(s).digest("hex");
const thai = () => new Date(Date.now() + 7 * 3600e3).toISOString();

async function redis(...cmd) {
  const r = await fetch(URL_, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(cmd) });
  if (!r.ok) throw new Error("redis " + r.status);
  return (await r.json()).result;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!URL_ || !TOKEN) return res.status(503).json({ error: "storage not connected" });
  try {
    const t = thai(), today = t.slice(0, 10);
    if (req.method === "GET") {
      if (sha(String(req.headers["x-owner-key"] || "")) !== OWNER) return res.status(403).json({ error: "owner only" });
      const day = /^\d{4}-\d{2}-\d{2}$/.test(req.query.day || "") ? req.query.day : today;
      return res.status(200).json({ day, now: t.slice(0, 16), rows: (await redis("LRANGE", PRE + day, "0", "-1")) || [] });
    }
    if (req.method !== "POST") { res.setHeader("Allow", "GET, POST"); return res.status(405).end(); }
    const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    if (!EV.includes(b.ev) || !/^[a-z0-9]{8,24}$/.test(b.id || "")) return res.status(400).json({ error: "bad event" });
    const mode = MODES.includes(b.mode) ? b.mode : "", kind = KIND.includes(b.kind) ? b.kind : "";
    if (b.ev === "draw" && !mode) return res.status(400).json({ error: "bad mode" });
    const tag = parseInt(sha(today + ":" + b.id).slice(0, 10), 16).toString(36).toUpperCase().padStart(5, "0").slice(-5);
    const n = await redis("RPUSH", PRE + today, [t.slice(11, 13) + t.slice(14, 16), tag, b.ev, mode, kind].join("|"));
    if (n === 1) await redis("EXPIRE", PRE + today, String(TTL));
    if (n > MAX) await redis("LTRIM", PRE + today, String(-MAX), "-1");
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(502).json({ error: "storage error" });
  }
}
