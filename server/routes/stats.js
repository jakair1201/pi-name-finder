import { Router } from 'express';
import { pool } from '../db.js';
import { allConstants, publicConstant } from '../constants.js';

const router = Router();

// GET /api/stats → aggregate views over the whole search history
router.get('/', async (req, res) => {
  const [totals, popular, longest, recent, misses] = await Promise.all([
    pool.query(`SELECT count(*)::int AS searches,
                       count(DISTINCT lower(input_text)) FILTER (WHERE mode = 'name')::int AS names,
                       count(*) FILTER (WHERE position IS NOT NULL)::int AS found
                  FROM searches`),
    pool.query(`SELECT min(input_text) AS name, count(*)::int AS times
                  FROM searches WHERE mode = 'name'
                 GROUP BY lower(input_text) ORDER BY times DESC, name LIMIT 10`),
    pool.query(`SELECT * FROM (
                  SELECT DISTINCT ON (lower(s.input_text))
                         s.id, s.input_text AS name, s.position, c.symbol, c.radix,
                         length(s.digit_string) / CASE c.radix WHEN 26 THEN 1 ELSE 2 END AS letters
                    FROM searches s JOIN constants c ON c.id = s.constant_id
                   WHERE s.mode = 'name' AND s.position IS NOT NULL
                   ORDER BY lower(s.input_text), s.position) n
                 ORDER BY letters DESC, position LIMIT 10`),
    pool.query(`SELECT s.id, s.input_text AS input, s.mode, s.position, s.partial_match, c.symbol, c.radix, s.created_at
                  FROM searches s JOIN constants c ON c.id = s.constant_id
                 ORDER BY s.id DESC LIMIT 10`),
    pool.query(`SELECT s.id, s.input_text AS input, s.mode, s.partial_match, c.symbol, s.created_at
                  FROM searches s JOIN constants c ON c.id = s.constant_id
                 WHERE s.position IS NULL ORDER BY s.id DESC LIMIT 10`),
  ]);
  const constants = (await allConstants()).map(c => ({ ...publicConstant(c), digitFreq: c.digit_freq }));
  res.json({
    totals: totals.rows[0], popular: popular.rows, longest: longest.rows,
    recent: recent.rows, recentMisses: misses.rows, constants,
  });
});

export default router;
