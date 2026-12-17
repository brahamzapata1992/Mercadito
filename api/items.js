import { createHash, randomUUID, timingSafeEqual } from "node:crypto";

const KEY = "mercadito:items";
const env = process.env;
const URL_ = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
const TOKEN = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;

async function redis(...cmd) {
  const r = await fetch(URL_, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
  });
  const data = await r.json();
  if (!r.ok || data.error) throw new Error(data.error || `Redis ${r.status}`);
  return data.result;
}

const hash = (s) => createHash("sha256").update(String(s)).digest();
function authorized(req) {
  let given = "";
  try { given = decodeURIComponent(req.headers["x-clave"] || ""); } catch {}
  return timingSafeEqual(hash(given), hash(env.MERCADO_CLAVE));
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!env.MERCADO_CLAVE) return res.status(503).json({ error: "Falta poner MERCADO_CLAVE en Vercel y volver a desplegar." });
  if (!URL_ || !TOKEN) return res.status(503).json({ error: "Falta conectar la base de datos (Upstash) en Vercel y volver a desplegar." });
  if (!authorized(req)) return res.status(401).json({ error: "Esa no es la clave." });

  try {
    const b = req.body || {};
    if (req.method === "GET") {
      const flat = (await redis("HGETALL", KEY)) || [];
      const items = [];
      for (let i = 1; i < flat.length; i += 2) items.push(JSON.parse(flat[i]));
      return res.json({ items });
    }
    if (req.method === "POST") {
      const t = String(b.t || "").trim().slice(0, 100);
      if (!t) return res.status(400).json({ error: "Escribe qué falta." });
      const item = { id: randomUUID(), t, cat: String(b.cat || "").slice(0, 60), by: String(b.by || "").slice(0, 30), done: false, at: Date.now() };
      await redis("HSET", KEY, item.id, JSON.stringify(item));
      return res.json({ item });
    }
    if (req.method === "PATCH") {
      const raw = await redis("HGET", KEY, String(b.id));
      if (raw) await redis("HSET", KEY, String(b.id), JSON.stringify({ ...JSON.parse(raw), done: !!b.done }));
      return res.json({ ok: true });
    }
    if (req.method === "DELETE") {
      const ids = Array.isArray(b.ids) ? b.ids.map(String) : [];
      if (ids.length) await redis("HDEL", KEY, ...ids);
      return res.json({ ok: true });
    }
    return res.status(405).json({ error: "Método no permitido" });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "No se pudo hablar con la base de datos. Intenta otra vez." });
  }
}
