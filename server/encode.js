// Turns what the user typed into a digit string, plus the shorter "fallback"
// strings to try when the full one isn't in the loaded digits.

export const MAX_DIGITS = 64;          // must match the 63-digit chunk overlap (+1)
export const MAX_LETTERS = 32;

export class InputError extends Error {}

// a=01, b=02, ... z=26
export function letterCode(ch) {
  return String(ch.charCodeAt(0) - 96).padStart(2, '0');
}

// radix 10: a=01 … z=26, so "james" → 1001130519 (searched in the decimal digits)
// radix 26: the constant is written in base 26 with a..z as its digits, so "james" is
//           searched as the letters "james" themselves (units show each letter's value, a=0 … z=25)
export function encodeName(raw, radix = 10) {
  const display = String(raw ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const letters = display.normalize('NFD').replace(/[\u0300-\u036f]/g, '')  // é → e
    .toLowerCase().replace(/[^a-z]/g, '');                                 // drop spaces, hyphens, etc.
  if (!letters) throw new InputError('Type a name using the letters a–z.');
  if (letters.length > MAX_LETTERS) throw new InputError(`Names can be up to ${MAX_LETTERS} letters.`);
  const code = radix === 26 ? (ch => ch) : letterCode;
  const units = [...letters].map(ch => ({ label: ch, digits: code(ch) }));
  return {
    mode: 'name', input: display, radix, digits: units.map(u => u.digits).join(''), units,
    // fallbacks are prefixes on letter boundaries, shortest first: "j", "ja", "jam", "jame"
    chain: units.slice(0, -1).map((_, i) => ({
      label: letters.slice(0, i + 1), digits: units.slice(0, i + 1).map(u => u.digits).join(''),
    })),
  };
}

export function encodeBirthday(raw) {
  const m = String(raw ?? '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) throw new InputError('Pick a date.');
  const [, yyyy, mm, dd] = m;
  const date = new Date(Date.UTC(+yyyy, +mm - 1, +dd));
  if (date.getUTCMonth() !== +mm - 1 || date.getUTCDate() !== +dd || +yyyy < 1) throw new InputError('That date doesn\'t exist.');
  const yy = yyyy.slice(2);
  return {
    mode: 'birthday', input: `${mm}/${dd}/${yyyy}`, digits: `${mm}${dd}${yyyy}`,
    units: [{ label: 'month', digits: mm }, { label: 'day', digits: dd }, { label: 'year', digits: yyyy }],
    // not prefixes of each other, so they're tried longest first
    fallbacks: [
      { label: `${mm}/${dd}/${yy}`, digits: `${mm}${dd}${yy}` },
      { label: `${mm}/${dd}`, digits: `${mm}${dd}` },
    ],
  };
}

export function encodeDigits(raw) {
  const digits = String(raw ?? '').replace(/[\s,._-]/g, '');
  if (!/^\d+$/.test(digits)) throw new InputError('Digits mode only takes the numbers 0–9.');
  if (digits.length > MAX_DIGITS) throw new InputError(`Up to ${MAX_DIGITS} digits.`);
  return {
    mode: 'digits', input: digits, digits,
    units: [...digits].map(d => ({ label: d, digits: d })),
    chain: [...digits].slice(0, -1).map((_, i) => ({ label: digits.slice(0, i + 1), digits: digits.slice(0, i + 1) })),
  };
}

// radix: of the constant being searched. Only names can be searched in the base-26 (letters) versions.
export function encode(mode, input, radix = 10) {
  if (mode === 'name') return encodeName(input, radix);
  if (radix !== 10) throw new InputError('Birthdays and numbers are searched in the decimal digits.');
  if (mode === 'birthday') return encodeBirthday(input);
  if (mode === 'digits') return encodeDigits(input);
  throw new InputError('mode must be name, birthday or digits.');
}
