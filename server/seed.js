// Loads digit files into Postgres with COPY.
//
//   npm run seed                 # loads every file it finds in DIGITS_DIR (default ./data)
//   npm run seed -- pi           # only pi
//
// Expected files, named after each constant's slug:
//   data/pi.txt, data/e.txt, data/sqrt2.txt                  y-cruncher's "Decimal" output, renamed ("3.14159...")
//   data/pi-letters.txt, data/e-letters.txt, ...             the same in base 26, from scripts/to-base26.py ("d.drsql...")
// Everything up to the point is skipped, and any whitespace or line breaks are ignored.
// Files can be hundreds of MB: they are streamed, never loaded into memory whole.
//
// For each constant this fills:
//   digit_chunks      ~1,000-digit rows (+63 digits of overlap)
//   first_occurrence  first position of every 6-digit string (decimal) or 4-letter string (base 26)
//   constants         digit_count, digit_freq, seeded_at
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import copyStreams from 'pg-copy-streams';
import { pool } from './db.js';
import { CHUNK, OVERLAP, lookupLen } from './search.js';

const DIR = process.env.DIGITS_DIR || './data';
const only = process.argv[2];

// Read a digit file and yield its digits after the point, in pieces.
async function* digitsOf(file, radix) {
  const junk = radix === 26 ? /[^a-z]/g : /[^0-9]/g;
  let seenPoint = false;
  for await (const buf of fs.createReadStream(file, { highWaterMark: 1 << 20 })) {
    let s = buf.toString('latin1');
    if (!seenPoint) {
      const dot = s.indexOf('.');
      if (dot < 0) continue;                  // still in the integer part / header
      s = s.slice(dot + 1);
      seenPoint = true;
    }
    s = s.replace(junk, '');
    if (s) yield s;
  }
  if (!seenPoint) throw new Error(`${file}: no point found. Is this a y-cruncher decimal file (or a to-base26.py output)?`);
}

async function seedConstant(client, constant, file) {
  const t0 = Date.now();
  const id = constant.id;
  console.log(`\n${constant.symbol}  ${file}`);
  await client.query('BEGIN');
  await client.query('DELETE FROM digit_chunks WHERE constant_id = $1', [id]);
  await client.query('DELETE FROM first_occurrence WHERE constant_id = $1', [id]);

  const radix = constant.radix ?? 10, L = lookupLen(constant);
  const zero = radix === 26 ? 97 : 48;          // char code of the digit worth 0 ('a' or '0')
  const SPACE = radix ** L;                     // 1,000,000 six-digit or 456,976 four-letter patterns
  const first = new Float64Array(SPACE);        // first[pattern] = first position (0 = not seen)
  const freq = new Array(radix).fill(0);
  let total = 0;

  // ---- digit_chunks: stream rows straight into COPY ----
  async function* rows() {
    let buf = '', start = 1, emitted = 0, win = 0;
    for await (const piece of digitsOf(file, radix)) {
      for (let i = 0; i < piece.length; i++) {          // first_occurrence + frequencies, one pass
        const d = piece.charCodeAt(i) - zero;
        freq[d]++; total++;
        win = (win * radix + d) % SPACE;
        if (total >= L && first[win] === 0) first[win] = total - L + 1;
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
  console.log(`  ${total.toLocaleString()} ${radix === 26 ? 'letters' : 'digits'} → digit_chunks (${((Date.now() - t0) / 1000).toFixed(1)}s)`);

  // ---- first_occurrence ----
  // pattern number → its string: 1415 → "001415" (decimal) or 0 → "aaaa", 9*26^3+… → "jame…" (base 26)
  const patternText = p => radix === 10 ? String(p).padStart(L, '0')
    : [...p.toString(26).padStart(L, '0')].map(c => String.fromCharCode(97 + parseInt(c, 26))).join('');
  let found = 0;
  async function* foRows() {
    let batch = '';
    for (let p = 0; p < SPACE; p++) {
      if (first[p] === 0) continue;
      found++;
      batch += `${id}\t${patternText(p)}\t${first[p]}\n`;
      if (batch.length > 1 << 16) { yield batch; batch = ''; }
    }
    if (batch) yield batch;
  }
  await pipeline(Readable.from(foRows()), client.query(copyStreams.from(
    'COPY first_occurrence (constant_id, pattern, position) FROM STDIN')));
  const what = radix === 26 ? 'four-letter' : 'six-digit';
  console.log(`  ${found.toLocaleString()} of ${SPACE.toLocaleString()} ${what} strings → first_occurrence`);
  if (found < SPACE) console.log(`  (${(SPACE - found).toLocaleString()} haven't appeared yet; more digits would find them)`);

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
  if (!loaded) console.log(`\nNo digit files found in ${DIR}. Expected pi.txt, e.txt, sqrt2.txt and/or pi-letters.txt, ….`);
} catch (err) {
  await client.query('ROLLBACK').catch(() => {});
  console.error(err.message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
