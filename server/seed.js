// Loads digit files into Postgres with COPY.
//
//   npm run seed                 # loads every file it finds in DIGITS_DIR (default ./data)
//   npm run seed -- pi           # only pi
//
// Expected files (y-cruncher's "Decimal" output, renamed): data/pi.txt, data/e.txt, data/sqrt2.txt
// Each holds e.g. "3.14159..." — everything up to the decimal point is skipped, and any
// whitespace or line breaks are ignored. Files can be hundreds of MB: they are streamed,
// never loaded into memory whole.
//
// For each constant this fills:
//   digit_chunks      ~1,000-digit rows (+63 digits of overlap)
//   first_occurrence  first position of all 1,000,000 six-digit strings
//   constants         digit_count, digit_freq, seeded_at
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import copyStreams from 'pg-copy-streams';
import { pool } from './db.js';
import { CHUNK, OVERLAP } from './search.js';

const DIR = process.env.DIGITS_DIR || './data';
const only = process.argv[2];

// Read a digit file and yield its digits after the decimal point, in pieces.
async function* digitsOf(file) {
  let seenPoint = false;
  for await (const buf of fs.createReadStream(file, { highWaterMark: 1 << 20 })) {
    let s = buf.toString('latin1');
    if (!seenPoint) {
      const dot = s.indexOf('.');
      if (dot < 0) continue;                  // still in the integer part / header
      s = s.slice(dot + 1);
      seenPoint = true;
    }
    s = s.replace(/[^0-9]/g, '');
    if (s) yield s;
  }
  if (!seenPoint) throw new Error(`${file}: no decimal point found. Is this a y-cruncher decimal file?`);
}

async function seedConstant(client, constant, file) {
  const t0 = Date.now();
  const id = constant.id;
  console.log(`\n${constant.symbol}  ${file}`);
  await client.query('BEGIN');
  await client.query('DELETE FROM digit_chunks WHERE constant_id = $1', [id]);
  await client.query('DELETE FROM first_occurrence WHERE constant_id = $1', [id]);

  const first = new Float64Array(1_000_000);  // first[pattern] = first position (0 = not seen)
  const freq = new Array(10).fill(0);
  let total = 0;

  // ---- digit_chunks: stream rows straight into COPY ----
  async function* rows() {
    let buf = '', start = 1, emitted = 0, win = 0;
    for await (const piece of digitsOf(file)) {
      for (let i = 0; i < piece.length; i++) {          // first_occurrence + frequencies, one pass
        const d = piece.charCodeAt(i) - 48;
        freq[d]++; total++;
        win = (win * 10 + d) % 1_000_000;
        if (total >= 6 && first[win] === 0) first[win] = total - 5;
      }
      buf += piece;
      while (buf.length >= CHUNK + OVERLAP) {
        yield `${id}\t${start}\t${buf.slice(0, CHUNK + OVERLAP)}\n`;
        buf = buf.slice(CHUNK); start += CHUNK; emitted++;
        if (emitted % 20000 === 0) process.stdout.write(`  ${(start - 1).toLocaleString()} digits\r`);
      }
    }
    // the tail: only if it holds digits the previous row's overlap didn't already cover
    if (buf.length > OVERLAP || emitted === 0) yield `${id}\t${start}\t${buf}\n`;
  }
  await pipeline(Readable.from(rows()), client.query(copyStreams.from(
    'COPY digit_chunks (constant_id, start_pos, digits) FROM STDIN')));
  console.log(`  ${total.toLocaleString()} digits → digit_chunks (${((Date.now() - t0) / 1000).toFixed(1)}s)`);

  // ---- first_occurrence ----
  let found = 0;
  async function* foRows() {
    let batch = '';
    for (let p = 0; p < 1_000_000; p++) {
      if (first[p] === 0) continue;
      found++;
      batch += `${id}\t${String(p).padStart(6, '0')}\t${first[p]}\n`;
      if (batch.length > 1 << 16) { yield batch; batch = ''; }
    }
    if (batch) yield batch;
  }
  await pipeline(Readable.from(foRows()), client.query(copyStreams.from(
    'COPY first_occurrence (constant_id, pattern, position) FROM STDIN')));
  console.log(`  ${found.toLocaleString()} of 1,000,000 six-digit strings → first_occurrence`);
  if (found < 1_000_000) console.log(`  (${(1_000_000 - found).toLocaleString()} haven't appeared yet; more digits would find them)`);

  await client.query('UPDATE constants SET digit_count = $2, digit_freq = $3, seeded_at = now() WHERE id = $1',
    [id, total, freq]);
  await client.query('COMMIT');
  await client.query(`ANALYZE digit_chunks; ANALYZE first_occurrence;`);
  console.log(`  done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

const client = await pool.connect();
try {
  const { rows: constants } = await client.query('SELECT * FROM constants ORDER BY id');
  let loaded = 0;
  for (const c of constants) {
    if (only && c.slug !== only) continue;
    const file = path.join(DIR, `${c.slug}.txt`);
    if (!fs.existsSync(file)) { console.log(`skip ${c.symbol}: ${file} not found`); continue; }
    await seedConstant(client, c, file);
    loaded++;
  }
  if (!loaded) console.log(`\nNo digit files found in ${DIR}. Expected pi.txt, e.txt and/or sqrt2.txt.`);
} catch (err) {
  await client.query('ROLLBACK').catch(() => {});
  console.error(err.message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
