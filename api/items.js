import { randomUUID } from "node:crypto";
import { KEY, redis, gate } from "./_lib.js";
import { notifyAdded } from "./_push.js";

export default async function handler(req, res) {
  if (!gate(req, res)) return;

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
      await notifyAdded(item).catch((e) => console.error("push", e));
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
