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

// a=01 … z=26, mirrored from the server so the search box can preview the encoding live
export function previewName(text) {
  const letters = text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  return [...letters].map(ch => ({ label: ch, digits: String(ch.charCodeAt(0) - 96).padStart(2, '0') }));
}
