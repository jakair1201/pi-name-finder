// Tiny fetch wrapper. Every request goes to /pi/api/... and comes back as JSON.
const BASE = import.meta.env.BASE_URL + 'api';

export async function api(path, options = {}) {
  const res = await fetch(BASE + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const fmt = n => Number(n).toLocaleString('en-US');

// Mirrors the server's name encoding so the search box can preview it live.
//   radix 26 (π written in letters): each letter is itself one digit; shown with its value a=0 … z=25
//   radix 10 (classic):              a=01 … z=26
export function previewName(text, radix = 10) {
  const letters = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  return [...letters].map(ch => radix === 26
    ? { label: ch, digits: ch, value: ch.charCodeAt(0) - 97 }
    : { label: ch, digits: String(ch.charCodeAt(0) - 96).padStart(2, '0') });
}

// Chance a string of n symbols shows up somewhere in the first N digits of a base-`radix` constant
export const chance = (n, N, radix = 10) => 1 - Math.exp(-N / radix ** n);

// Typical first position of an n-symbol string, as a readable number (switches to powers past 10^15)
export const typicalAt = (n, radix = 10) => radix ** n < 1e15 ? fmt(radix ** n) : `${radix}^${n}`;

// "digit" or "letter": what one position is called in this constant
export const unitName = c => (c?.radix === 26 ? 'letter' : 'digit');
// 1200000000 -> "1.2 Billion" (for big stat cards)
export const fmtShort = n => Number(n) < 1e6 ? fmt(n)
  : new Intl.NumberFormat('en-US', { notation: 'compact', compactDisplay: 'long', maximumFractionDigits: 1 })
      .format(Number(n)).replace(/\b[a-z]/g, c => c.toUpperCase());
