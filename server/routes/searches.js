import { Router } from 'express';
import { pool } from '../db.js';
import { encode, InputError } from '../encode.js';
import { searchEncoded } from '../search.js';
import { constantBySlug, lettersOf, publicConstant } from '../constants.js';
import { rateLimit, oneAtATime } from '../limits.js';

const router = Router();

// Shape a searches row (+ its constant) for the client
export function searchJson(row, constant) {
  return {
    id: row.id,
    constant: publicConstant(constant),
    mode: row.mode,
    input: row.input_text,
    digits: row.digit_string,
    position: row.position,
    found: row.position != null,
    partial: row.partial_match ? { label: row.partial_match, digits: row.partial_digits, position: row.partial_position } : null,
    createdAt: row.created_at,
  };
}

// POST /api/search  { mode: 'name'|'birthday'|'digits', input: '...', constant: 'pi'|'e'|'sqrt2' }
// Names go to the base-26 (letters) version of the constant when it's loaded; everything else
// searches the decimal digits.
router.post('/search', rateLimit(30), async (req, res) => {
  const { mode, input, constant: slug = 'pi' } = req.body || {};
  let constant = await constantBySlug(slug);
  if (!constant) return res.status(400).json({ error: `Unknown constant "${slug}".` });
  if (mode === 'name') constant = (await lettersOf(constant.family)) || (await constantBySlug(constant.family));
  else if (constant.radix !== 10) constant = await constantBySlug(constant.family);
  if (!constant.digit_count) return res.status(503).json({ error: `No digits of ${constant.symbol} are loaded yet.` });

  let enc;
  try { enc = encode(mode, input, constant.radix); }
  catch (e) { if (e instanceof InputError) return res.status(400).json({ error: e.message }); throw e; }

  // Same search since the digits were last loaded? Reuse its answer instead of scanning again.
  const cached = (await pool.query(
    `SELECT s.position, s.partial_match, s.partial_digits, s.partial_position
       FROM searches s JOIN constants c ON c.id = s.constant_id
      WHERE s.constant_id = $1 AND s.mode = $2 AND s.digit_string = $3 AND s.created_at >= c.seeded_at
      ORDER BY s.id DESC LIMIT 1`,
    [constant.id, enc.mode, enc.digits])).rows[0];

  let result, fromCache = false;
  if (cached) {
    fromCache = true;
    result = {
      position: cached.position,
      partial: cached.partial_match ? { label: cached.partial_match, digits: cached.partial_digits, position: cached.partial_position } : null,
    };
  } else {
    result = await oneAtATime(() => searchEncoded(constant, enc));
  }

  const { rows } = await pool.query(
    `INSERT INTO searches (constant_id, input_text, mode, digit_string, position, partial_match, partial_digits, partial_position)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [constant.id, enc.input, enc.mode, enc.digits, result.position,
     result.partial?.label ?? null, result.partial?.digits ?? null, result.partial?.position ?? null]);

  res.status(201).json({ ...searchJson(rows[0], constant), units: enc.units, cached: fromCache });
});

// GET /api/searches/:id → one saved search (for the shareable result page)
router.get('/searches/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Bad search id.' });
  const row = (await pool.query('SELECT * FROM searches WHERE id = $1', [id])).rows[0];
  if (!row) return res.status(404).json({ error: 'No search with that id.' });
  const constant = (await pool.query('SELECT * FROM constants WHERE id = $1', [row.constant_id])).rows[0];
  const units = (() => { try { return (row.mode === 'birthday'
      ? encode('birthday', row.input_text.replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, '$3-$1-$2'))
      : encode(row.mode, row.input_text, constant.radix)).units; } catch { return null; } })();
  res.json({ ...searchJson(row, constant), units });
});

export default router;
