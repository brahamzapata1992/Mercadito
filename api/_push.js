import { createHash } from "node:crypto";
import webpush from "web-push";
import { redis } from "./_lib.js";

const SUBS = "mercadito:push";
const VAPID = "mercadito:vapid";
const SUBJECT = process.env.VAPID_SUBJECT || "https://mercadito-dusky.vercel.app";

// Las claves de avisos se crean una sola vez y se guardan en la misma base de datos.
let keys;
export async function vapid() {
  if (keys) return keys;
  let raw = await redis("GET", VAPID);
  if (!raw) {
    await redis("SET", VAPID, JSON.stringify(webpush.generateVAPIDKeys()), "NX");
    raw = await redis("GET", VAPID);
  }
  keys = JSON.parse(raw);
  return keys;
}

export const subId = (endpoint) => createHash("sha256").update(String(endpoint)).digest("hex").slice(0, 32);

export async function allSubs() {
  const flat = (await redis("HGETALL", SUBS)) || [];
  const out = [];
  for (let i = 0; i < flat.length; i += 2) {
    try { out.push({ id: flat[i], ...JSON.parse(flat[i + 1]) }); } catch {}
  }
  return out;
}
export const saveSub = (id, rec) => redis("HSET", SUBS, id, JSON.stringify({ sub: rec.sub, name: rec.name, unread: rec.unread || 0 }));
export const dropSub = (id) => redis("HDEL", SUBS, id);

// Avisa a los demás dispositivos (no al que agregó) y les suma uno al numerito del ícono.
export async function notifyAdded(item) {
  const subs = (await allSubs()).filter((s) => (s.name || "").toLowerCase() !== (item.by || "").toLowerCase());
  if (!subs.length) return;
  const k = await vapid();
  const opts = { vapidDetails: { subject: SUBJECT, publicKey: k.publicKey, privateKey: k.privateKey }, TTL: 60 * 60 * 24, urgency: "normal" };
  const title = item.by ? `${item.by} agregó a la lista` : "Nuevo en la lista";
  await Promise.allSettled(subs.map(async (s) => {
    const unread = (s.unread || 0) + 1;
    try {
      await webpush.sendNotification(s.sub, JSON.stringify({ title, body: item.t, badge: unread }), opts);
      await saveSub(s.id, { ...s, unread });
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) await dropSub(s.id);
      else console.error("push falló", e.statusCode || e.message);
    }
  }));
}
