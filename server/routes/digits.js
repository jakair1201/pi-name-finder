import { Router } from 'express';
import { constantBySlug } from '../constants.js';
import { digitWindow } from '../search.js';

const router = Router();

// GET /api/digits?constant=pi&start=1&len=100 → a window of digits (max 1,000)
router.get('/', async (req, res) => {
  const constant = await constantBySlug(String(req.query.constant || 'pi'));
  if (!constant) return res.status(400).json({ error: 'Unknown constant.' });
  const start = Number(req.query.start ?? 1), len = Number(req.query.len ?? 100);
  if (!Number.isInteger(start) || start < 1) return res.status(400).json({ error: 'start must be a whole number ≥ 1.' });
  if (!Number.isInteger(len) || len < 1 || len > 1000) return res.status(400).json({ error: 'len must be 1–1000.' });
  const win = await digitWindow(constant, start, len);
  res.json({ constant: constant.slug, start: win.start, digits: win.digits, digitCount: constant.digit_count });
});

export default router;
