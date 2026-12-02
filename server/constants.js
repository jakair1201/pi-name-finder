// Small cache of the constants table (3 rows) so routes don't re-query it every time.
import { pool } from './db.js';

let cache = null, loadedAt = 0;

export async function allConstants() {
  if (!cache || Date.now() - loadedAt > 10_000) {
    cache = (await pool.query('SELECT * FROM constants ORDER BY id')).rows;
    loadedAt = Date.now();
  }
  return cache;
}

export async function constantBySlug(slug) {
  return (await allConstants()).find(c => c.slug === slug) || null;
}

export const publicConstant = c => ({
  slug: c.slug, name: c.name, symbol: c.symbol, integerPart: c.integer_part, digitCount: c.digit_count,
});
