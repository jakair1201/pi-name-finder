// The Express app: a JSON API only. It never renders pages; the React build is
// served separately (by Vite in development, by Caddy in production).
import express from 'express';
import constants from './routes/constants.js';
import searches from './routes/searches.js';
import digits from './routes/digits.js';
import hall from './routes/hall.js';
import stats from './routes/stats.js';

export const app = express();
app.set('trust proxy', 'loopback, uniquelocal');   // real client IPs from Caddy's X-Forwarded-For
app.use(express.json({ limit: '4kb' }));

app.use('/api/constants', constants);
app.use('/api', searches);                 // POST /api/search, GET /api/searches/:id
app.use('/api/digits', digits);
app.use('/api/hall', hall);
app.use('/api/stats', stats);
app.get('/api/health', (req, res) => res.json({ ok: true }));

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

// Errors (Express 5 forwards rejected promises from async handlers here automatically)
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Body must be JSON.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});
