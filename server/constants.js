// Small cache of the constants table (6 rows: π, e, √2 in decimal and in base 26) so routes don't re-query it every time.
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

// The base-26 (letters) version of a family, if its letters are loaded. Names are searched there.
export async function lettersOf(family) {
  return (await allConstants()).find(c => c.family === family && c.radix === 26 && c.digit_count > 0) || null;
}

export const publicConstant = c => ({
  slug: c.slug, name: c.name, symbol: c.symbol, integerPart: c.integer_part, digitCount: c.digit_count,
  radix: c.radix, family: c.family,
});
