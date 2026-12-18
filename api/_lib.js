import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "redis";

export const KEY = "mercadito:items";
export const env = process.env;
export const URL_ = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
export const TOKEN = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;

// Vercel puede conectar la base por REST (Upstash) o solo con una URL redis:// (REDIS_URL).
export const TCP_URL = env.REDIS_URL || Object.entries(env).find(([k, v]) => k.endsWith("REDIS_URL") && /^rediss?:/.test(v))?.[1];
let client;
async function tcp(cmd) {
  if (!client) {
    client = (async () => {
      const c = createClient({ url: TCP_URL, socket: { connectTimeout: 5000, reconnectStrategy: false } });
      c.on("error", () => {});
      c.on("end", () => { client = undefined; });
      await c.connect();
      return c;
    })();
    client.catch(() => { client = undefined; });
  }
  return (await client).sendCommand(cmd.map(String));
}

export async function redis(...cmd) {
  if (!URL_ || !TOKEN) return tcp(cmd);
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
export function authorized(req) {
  let given = "";
  try { given = decodeURIComponent(req.headers["x-clave"] || ""); } catch {}
  return timingSafeEqual(hash(given), hash(env.MERCADO_CLAVE));
}


// Respuesta común: avisa si falta configurar algo o si la clave no es.
export function gate(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!env.MERCADO_CLAVE) { res.status(503).json({ error: "Falta poner MERCADO_CLAVE en Vercel y volver a desplegar." }); return false; }
  if (!TCP_URL && (!URL_ || !TOKEN)) { res.status(503).json({ error: "Falta conectar la base de datos (Redis) en Vercel y volver a desplegar." }); return false; }
  if (!authorized(req)) { res.status(401).json({ error: "Esa no es la clave." }); return false; }
  return true;
}
