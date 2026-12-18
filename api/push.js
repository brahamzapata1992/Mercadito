import { redis, gate } from "./_lib.js";
import { vapid, subId, allSubs, saveSub, dropSub } from "./_push.js";

export default async function handler(req, res) {
  if (!gate(req, res)) return;
  try {
    if (req.method === "GET") return res.json({ key: (await vapid()).publicKey });
    if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
    const b = req.body || {};
    if (b.action === "subscribe") {
      const sub = b.sub;
      if (!sub || typeof sub.endpoint !== "string" || !sub.keys) return res.status(400).json({ error: "Suscripción inválida." });
      const id = subId(sub.endpoint);
      const old = (await allSubs()).find((s) => s.id === id);
      await saveSub(id, { sub, name: String(b.name || "").slice(0, 30), unread: old ? old.unread : 0 });
      return res.json({ ok: true });
    }
    const id = subId(b.endpoint || "");
    if (b.action === "unsubscribe") { await dropSub(id); return res.json({ ok: true }); }
    if (b.action === "seen") {
      const s = (await allSubs()).find((x) => x.id === id);
      if (s && s.unread) await saveSub(id, { ...s, unread: 0 });
      return res.json({ ok: true });
    }
    return res.status(400).json({ error: "Acción desconocida." });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "No se pudo guardar el aviso. Intenta otra vez." });
  }
}
