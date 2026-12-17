# Mercadito 🛒💗

Lista de mercado compartida. Página estática + una función de Vercel + Upstash Redis.

Para que funcione, en el proyecto de Vercel:
1. Storage → conectar **Upstash for Redis** (plan Free).
2. Settings → Environment Variables → crear `MERCADO_CLAVE` con la clave que van a usar (nunca en el código).
3. Deployments → Redeploy.
