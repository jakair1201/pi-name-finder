import { Router } from 'express';
import { allConstants, publicConstant } from '../constants.js';

const router = Router();

// GET /api/constants → the three constants and how many digits of each are loaded
router.get('/', async (req, res) => {
  res.json((await allConstants()).map(publicConstant));
});

export default router;
