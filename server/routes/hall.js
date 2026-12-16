import { Router } from 'express';
import { pool } from '../db.js';
import { constantBySlug, lettersOf } from '../constants.js';

const router = Router();

// GET /api/hall?constant=pi → every name found in that constant, luckiest first:
// longest names first (each extra letter is 26× rarer), then earliest position.
// Names are searched in the base-26 (letters) version when it's loaded, so that's the one ranked.
router.get('/', async (req, res) => {
  const asked = await constantBySlug(String(req.query.constant || 'pi'));
  if (!asked) return res.status(400).json({ error: 'Unknown constant.' });
  const constant = (await lettersOf(asked.family)) || (await constantBySlug(asked.family));
  const { rows } = await pool.query(
    `SELECT id, name, digits, position, letters, times_searched FROM (
       SELECT DISTINCT ON (digit_string)
              id, input_text AS name, digit_string AS digits, position,
              length(digit_string) / $2 AS letters,
              count(*) OVER (PARTITION BY digit_string) AS times_searched
         FROM searches
        WHERE constant_id = $1 AND mode = 'name' AND position IS NOT NULL
        ORDER BY digit_string, id
     ) names
     ORDER BY letters DESC, position
     LIMIT 200`,
    [constant.id, constant.radix === 26 ? 1 : 2]);
  res.json({ constant: constant.slug, radix: constant.radix, names: rows });
});

export default router;
