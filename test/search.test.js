// Integration tests: need a migrated + seeded database (DATABASE_URL) with π loaded.
// Positions are checked against well-known digits of π.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../server/db.js';
import { findFirst, searchEncoded, digitWindow, chunkStart } from '../server/search.js';
import { encode } from '../server/encode.js';

const pi = (await pool.query("SELECT * FROM constants WHERE slug = 'pi'")).rows[0];
const skip = !pi?.digit_count && 'π digits not loaded (run npm run seed)';
after(() => pool.end());

test('chunkStart', () => {
  assert.equal(chunkStart(1), 1); assert.equal(chunkStart(1000), 1); assert.equal(chunkStart(1001), 1001);
});

test('known positions in π (short strings: first_occurrence lookup)', { skip }, async () => {
  assert.equal(await findFirst(pi, '14159'), 1);         // 3.14159…
  assert.equal(await findFirst(pi, '999999'), 762);      // the Feynman point
  assert.equal(await findFirst(pi, '0'), 32);            // first 0 in π
});

test('known positions in π (long strings: chunk scan)', { skip }, async () => {
  assert.equal(await findFirst(pi, '14159265358979'), 1);
  assert.equal(await findFirst(pi, '9999998'), 762);     // the Feynman point's six 9s, then an 8
});

test('matches that cross a 1,000-digit row boundary are found', { skip }, async () => {
  const { digits } = await digitWindow(pi, 990, 30);       // straddles positions 1000/1001
  assert.equal(await findFirst(pi, digits), 990);
});

test('digit windows start at the requested position', { skip }, async () => {
  assert.equal((await digitWindow(pi, 1, 10)).digits, '1415926535');
  assert.equal((await digitWindow(pi, 762, 6)).digits, '999999');
});

test('a name that is too long returns the longest prefix that is found', { skip }, async () => {
  const r = await searchEncoded(pi, encode('name', 'jameson'));
  assert.equal(r.position, null);
  assert.ok(r.partial && 'jameson'.startsWith(r.partial.label));
  assert.equal(await findFirst(pi, r.partial.digits), r.partial.position);
});

// π in base 26 (a=0 … z=25): d.drsqlolyrtrodnlhnq… (checked against mpmath, see scripts/to-base26.py)
const pl = (await pool.query("SELECT * FROM constants WHERE slug = 'pi-letters'")).rows[0];
const skipL = !pl?.digit_count && 'π letters not loaded (run scripts/to-base26.py, then npm run seed)';

test('π in base 26: known letters and positions', { skip: skipL }, async () => {
  assert.equal((await digitWindow(pl, 1, 18)).digits, 'drsqlolyrtrodnlhnq');
  assert.equal(await findFirst(pl, 'drsq'), 1);                 // 4 letters: first_occurrence lookup
  assert.equal(await findFirst(pl, 'drsqlolyrt'), 1);           // longer: chunk scan
  assert.equal(await findFirst(pl, 'rtro'), 9);
});

test('π in base 26: names are found letter for letter', { skip: skipL }, async () => {
  const r = await searchEncoded(pl, encode('name', 'abby', 26));
  assert.ok(r.position > 0);
  assert.equal((await digitWindow(pl, r.position, 4)).digits, 'abby');
  const { digits } = await digitWindow(pl, 995, 12);            // straddles a row boundary
  assert.equal(await findFirst(pl, digits), 995);
});
