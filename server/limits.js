// Light protection for a public homelab: per-IP rate limit on searches, and at most
// two long digit scans running at once so one visitor can't tie up the database.

const hits = new Map();   // ip -> timestamps in the last minute

export function rateLimit(perMinute) {
  return (req, res, next) => {
    const now = Date.now(), ip = req.ip;
    const list = (hits.get(ip) || []).filter(t => now - t < 60_000);
    if (list.length >= perMinute) return res.status(429).json({ error: 'Too many searches. Wait a minute and try again.' });
    list.push(now); hits.set(ip, list);
    if (hits.size > 10_000) hits.clear();
    next();
  };
}

const MAX_RUNNING = 2;
let running = 0;
const waiting = [];

export async function oneAtATime(fn) {
  if (running >= MAX_RUNNING) await new Promise(r => waiting.push(r));
  running++;
  try { return await fn(); }
  finally { running--; waiting.shift()?.(); }
}
