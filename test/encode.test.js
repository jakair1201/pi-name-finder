import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encode, encodeName, encodeBirthday, encodeDigits, InputError } from '../server/encode.js';

test('names: a=01 … z=26', () => {
  assert.equal(encodeName('james').digits, '1001130519');
  assert.equal(encodeName('abby').digits, '01020225');
  assert.equal(encodeName('z').digits, '26');
});

test('names ignore case, spaces, punctuation and accents', () => {
  assert.equal(encodeName('  Mary-Jane ').digits, encodeName('maryjane').digits);
  assert.equal(encodeName('José').digits, encodeName('jose').digits);
  assert.equal(encodeName('  Mary   Jane ').input, 'Mary Jane');
});

test('name fallbacks are prefixes on letter boundaries, shortest first', () => {
  assert.deepEqual(encodeName('jame').chain.map(c => c.label), ['j', 'ja', 'jam']);
  assert.deepEqual(encodeName('jame').chain.map(c => c.digits), ['10', '1001', '100113']);
});

test('names must have letters and a sane length', () => {
  assert.throws(() => encodeName('1234'), InputError);
  assert.throws(() => encodeName(''), InputError);
  assert.throws(() => encodeName('a'.repeat(33)), InputError);
});

test('birthdays become MMDDYYYY with MMDDYY and MMDD fallbacks', () => {
  const b = encodeBirthday('1999-12-31');
  assert.equal(b.digits, '12311999');
  assert.equal(b.input, '12/31/1999');
  assert.deepEqual(b.fallbacks.map(f => f.digits), ['123199', '1231']);
});

test('impossible dates are rejected', () => {
  assert.throws(() => encodeBirthday('2023-02-30'), InputError);
  assert.throws(() => encodeBirthday('31/12/1999'), InputError);
  assert.doesNotThrow(() => encodeBirthday('2024-02-29'));   // leap day
});

test('digits mode strips separators and enforces 64 digits', () => {
  assert.equal(encodeDigits('314 159-26').digits, '31415926');
  assert.throws(() => encodeDigits('12a'), InputError);
  assert.throws(() => encodeDigits('1'.repeat(65)), InputError);
});

test('unknown mode', () => assert.throws(() => encode('emoji', 'x'), InputError));

test('names in base 26 are the letters themselves', () => {
  const n = encodeName('James', 26);
  assert.equal(n.digits, 'james');
  assert.deepEqual(n.units.map(u => u.digits), ['j', 'a', 'm', 'e', 's']);
  assert.deepEqual(n.chain.map(c => c.digits), ['j', 'ja', 'jam', 'jame']);
  assert.equal(encode('name', 'José', 26).digits, 'jose');
});

test('only names can be searched in the base-26 constants', () => {
  assert.throws(() => encode('birthday', '1999-12-31', 26), InputError);
  assert.throws(() => encode('digits', '1234', 26), InputError);
});
