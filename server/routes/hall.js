import { Router } from 'express';
import { pool } from '../db.js';
import { constantBySlug } from '../constants.js';

const router = Router();

// GET /api/hall?constant=pi → every name found in that constant, earliest position first
router.get('/', async (req, res) => {
  const constant = await constantBySlug(String(req.query.constant || 'pi'));
  if (!constant) return res.status(400).json({ error: 'Unknown constant.' });
  const { rows } = await pool.query(
    `SELECT id, name, digits, position, letters, times_searched FROM (
       SELECT DISTINCT ON (digit_string)
              id, input_text AS name, digit_string AS digits, position,
              length(digit_string) / 2 AS letters,
              count(*) OVER (PARTITION BY digit_string) AS times_searched
         FROM searches
        WHERE constant_id = $1 AND mode = 'name' AND position IS NOT NULL
        ORDER BY digit_string, id
     ) names
     ORDER BY position, letters DESC
     LIMIT 200`,
    [constant.id]);
  res.json({ constant: constant.slug, names: rows });
});

export default router;
