import { createHash, timingSafeEqual } from 'node:crypto';

export default async function access(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const secret = process.env.DAY_MART_PASSWORD;
  if (!secret || secret.length < 20) return res.status(503).json({ ok: false });
  const password = req.body?.password;
  if (typeof password !== 'string' || password.length > 512) return res.status(400).json({ ok: false });
  const digest = value => createHash('sha256').update(value).digest();
  const ok = timingSafeEqual(digest(password), digest(secret));
  return res.status(ok ? 200 : 401).json({ ok });
}
