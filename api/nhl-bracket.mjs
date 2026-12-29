/**
 * Vercel serverless: proxies the official `api-web.nhle.com` JSON so the browser
 * is not blocked by CORS in production. Query: `year` (e.g. 2027 for 2026-27).
 */
export default async function handler(req, res) {
  const y = String(req.query?.year ?? new Date().getFullYear())
  if (!/^\d{4}$/.test(y)) {
    res.status(400).json({ error: 'year must be four digits' })
    return
  }
  const u = `https://api-web.nhle.com/v1/playoff-bracket/${y}`
  const r = await fetch(u, { headers: { Accept: 'application/json' } })
  const text = await r.text()
  const ct = r.headers.get('content-type') || 'application/json; charset=utf-8'
  res.setHeader('Content-Type', ct)
  res.status(r.status).send(text)
}
