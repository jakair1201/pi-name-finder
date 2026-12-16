// Finding a digit string in a constant.
//
// Decimal constants:  1–6 digits  → one lookup in first_occurrence (all 1,000,000 six-digit strings are precomputed)
// Base-26 constants:  1–4 letters → one lookup (all 456,976 four-letter strings are precomputed)
// Anything longer (up to 64)      → scan digit_chunks in order and stop at the first chunk containing it
//
// Positions are 1-based: position 1 is the first digit (or letter) after the point.
import { pool } from './db.js';

export const CHUNK = 1000;     // new digits per digit_chunks row
export const OVERLAP = 63;     // extra digits repeated from the next row, so matches never straddle rows
const BATCH = 2_000_000;       // digits checked per query while scanning

// Length of the strings precomputed in first_occurrence: 10^6 decimal patterns, 26^4 letter patterns
export const lookupLen = constant => (constant.radix === 26 ? 4 : 6);

// start_pos of the row that contains `pos`
export const chunkStart = pos => 1 + Math.floor((Math.max(1, pos) - 1) / CHUNK) * CHUNK;

// First position of `digits` at or after the row containing `fromPos`; null if not loaded.
export async function findFirst(constant, digits, fromPos = 1, db = pool) {
  if (digits.length <= lookupLen(constant)) {
    const { rows } = await db.query(
      `SELECT min(position) AS position FROM first_occurrence
        WHERE constant_id = $1 AND pattern LIKE $2`,
      [constant.id, digits + '%']);
    return rows[0].position;
  }
  // Scan in batches so every query is a short index range that stops at the first hit.
  for (let lo = chunkStart(fromPos); lo <= constant.digit_count; lo += BATCH) {
    const { rows } = await db.query(
      `SELECT start_pos + strpos(digits, $2) - 1 AS position
         FROM digit_chunks
        WHERE constant_id = $1 AND start_pos >= $3 AND start_pos < $4
          AND strpos(digits, $2) > 0
        ORDER BY start_pos
        LIMIT 1`,
      [constant.id, digits, lo, lo + BATCH]);
    if (rows.length) return rows[0].position;
  }
  return null;
}

// Full search with fallbacks. Returns { position, partial: {label, digits, position} | null }.
export async function searchEncoded(constant, enc, db = pool) {
  if (enc.chain) {
    // Prefix ladder (names, digits): a string can only appear if its prefix does, and
    // never earlier than its prefix's first appearance. So climb from short to long,
    // starting each scan where the previous match was, and stop at the first miss.
    // Total work ≈ one scan up to the final match.
    const ladder = [...enc.chain, { label: null, digits: enc.digits }];
    let pos = 1, best = null;
    // everything up to lookupLen is a cheap lookup: jump straight to the longest of those
    const startAt = Math.max(0, ladder.findLastIndex(s => s.digits.length <= lookupLen(constant)));
    for (let i = startAt; i < ladder.length; i++) {
      const p = await findFirst(constant, ladder[i].digits, pos, db);
      if (p == null) {
        if (i === startAt && i > 0) {      // even the cheap one missed: walk down for a partial
          for (let j = i - 1; j >= 0; j--) {
            const q = await findFirst(constant, ladder[j].digits, 1, db);
            if (q != null) return { position: null, partial: { ...ladder[j], position: q } };
          }
        }
        return { position: null, partial: best };
      }
      if (i === ladder.length - 1) return { position: p, partial: null };
      best = { ...ladder[i], position: p };
      pos = p;
    }
  }
  const position = await findFirst(constant, enc.digits, 1, db);
  if (position != null) return { position, partial: null };
  for (const f of enc.fallbacks || []) {
    const p = await findFirst(constant, f.digits, 1, db);
    if (p != null) return { position: null, partial: { ...f, position: p } };
  }
  return { position: null, partial: null };
}

// A window of digits [start, start+len) read from the chunk rows.
export async function digitWindow(constant, start, len, db = pool) {
  start = Math.max(1, Math.floor(start));
  const end = Math.min(constant.digit_count, start + len - 1);
  if (end < start) return { start, digits: '' };
  const { rows } = await db.query(
    `SELECT start_pos, digits FROM digit_chunks
      WHERE constant_id = $1 AND start_pos BETWEEN $2 AND $3 ORDER BY start_pos`,
    [constant.id, chunkStart(start), chunkStart(end)]);
  let s = '';
  rows.forEach((r, i) => { s += i < rows.length - 1 ? r.digits.slice(0, CHUNK) : r.digits; });
  const off = start - (rows[0]?.start_pos ?? start);
  return { start, digits: s.slice(off, off + (end - start + 1)) };
}
