# Pi Name Finder

**CS 2610 Final Project · Jameson Irwin (solo) · Submission: Hosted**

Find your name, your birthday or any number in the digits of π, e and √2. Names are searched letter for letter in each constant written in **base 26** (a=0 … z=25, so π = `d.drsqlolyrtrodnlhnq…`); birthdays and numbers are searched in the ordinary decimal digits. The app finds the first position where the string appears, and when the whole string isn't in the loaded digits, it shows the longest part that is. Every search is saved, which powers a public Hall of Names and a Stats page.

Loaded: 1,000,000,000 decimal digits of π (706,727,084 base-26 letters), plus 100,000,000 digits each of e and √2 (70,672,701 letters each).

- **Live:** https://web.tail592aae.ts.net/pi/
- **Code:** https://github.com/jakair1201/pi-name-finder
- **Stack:** React SPA (Vite + React Router) → Express JSON API → PostgreSQL, in Docker Compose on a Proxmox homelab VM, behind Caddy.

---

## Running it locally

Requirements: Node 20+ and PostgreSQL 14+.

```bash
npm install
cp .env.example .env              # set DATABASE_URL to your local Postgres
npm run migrate                   # create the schema
pip install gmpy2                 # only needed for the dev digit generator
python3 scripts/make-digits.py 10000000   # 10M digits of π, e, √2 → data/ (~30 s)
for c in pi e sqrt2; do python3 scripts/to-base26.py data/$c.txt data/$c-letters.txt; done   # same in base 26
npm run seed                      # bulk-load them all with COPY
npm run server-dev                # Express API on :3001
npm run client-dev                # React app on http://localhost:5173/pi/
npm test                          # unit + integration tests
```

Vite forwards `/pi/api/*` to Express with `/pi` removed, the same thing Caddy does in production.

## How it works

### Names are searched in π written in base 26
π doesn't have to be written in base 10. In base 26 each digit after the point counts 26ths, and the 26 possible
digits can be written as the letters a=0, b=1 … z=25, so π = `d.drsqlolyrtrodnlhnq…`. A name is then just a string of
base-26 digits and is searched for letter for letter, with no encoding. `scripts/to-base26.py` converts y-cruncher's
decimal output with GMP (N decimal digits → N·log₂₆10 ≈ 0.707·N letters); it's checked against an independent mpmath
computation. Base 26 is the most efficient way to spell with digits: a 5-letter name first appears around letter
26⁵ ≈ 12M, where the old a=01…z=26 encoding needed 10 decimal digits (~10¹⁰).

The letter versions are their own rows in `constants` (`pi-letters`, `e-letters`, `sqrt2-letters`, `radix = 26`,
same `family` as the decimal one). Name searches go to them when they're loaded and fall back to the old encoding
when they aren't.

### Encoding (`server/encode.js`)
| Mode | Example | Searched for | Fallbacks if not found |
|---|---|---|---|
| Name | "Abby" | `abby` in base 26 (or `01020225` in decimal) | prefixes by letter: "a", "ab", "abb" |
| Birthday | Dec 31 1999 | `12311999` | `123199`, then `1231` |
| Any number | 867-5309 | `8675309` | prefixes by digit |

### Data model (`server/migrations/001_init.sql`)
- **`constants`**: π, e, √2, plus how many digits are loaded, their digit frequencies (for the stats chart) and when they were loaded.
- **`digit_chunks`** `(constant_id, start_pos, digits)`: the digits in 1,000-digit rows. Each row also repeats the first 63 digits of the next one, so any match of up to 64 digits fits wholly inside one row. Primary key `(constant_id, start_pos)`.
- **`first_occurrence`** `(constant_id, pattern, position)`: the first position of every one of the 1,000,000 six-digit strings. `pattern` uses `COLLATE "C"` so the B-tree can answer prefix queries (`LIKE '1415%'`).
- **`searches`**: every search ever made (input, mode, digit string, position, partial match, time).

### Search (`server/search.js`)
- **1–6 digits:** one index lookup. The first occurrence of `1415` is `min(position)` over the six-digit patterns that start with `1415`.
- **7–64 digits:** an ordered scan that stops at the first match:
  ```sql
  SELECT start_pos + strpos(digits, $2) - 1 AS position
    FROM digit_chunks
   WHERE constant_id = $1 AND start_pos >= $3 AND start_pos < $4
     AND strpos(digits, $2) > 0
   ORDER BY start_pos LIMIT 1;
  ```
  It runs in 2-million-digit batches. `EXPLAIN ANALYZE` shows an index scan on `digit_chunks_pkey` that stops at the first row containing the string.
- **Prefix ladder:** a string can't appear before its own prefix does, so names are searched short to long ("jam" → "jame" → "james"). Each step starts scanning where the previous match was, so a whole search costs about one scan, and the first miss gives the partial match for free.
- **Cache:** a repeated search since the digits were last loaded is answered from `searches` without scanning.

### Benchmarks (100,000,000 digits of π, Postgres 16, 2 vCPU)
| Search | Result | Time |
|---|---|---|
| bob (6 digits) | found at 243,693 | 2 ms |
| abby (8) | found at 2,987,921 | 3 ms |
| emma (8) | found at 19,560,114 | 29 ms |
| jame (8) | found at 95,559,278 | 152 ms |
| james (10) | miss → "jame" at 95,559,278 | 169 ms |
| christopher (22) | miss → "chris" at 89,137,977 | 173 ms |
| 12/31/1999 (8) | found at 61,795,651 | 109 ms |

Storage for 100M digits of π: about 125 MB of `digit_chunks` and 107 MB of `first_occurrence` (table + index).

### API (`server/routes/`)
| Method | Path | Returns |
|---|---|---|
| GET | `/api/constants` | the three constants and digit counts |
| POST | `/api/search` | `{ mode, input, constant }` → the saved search (201) |
| GET | `/api/searches/:id` | one saved search (result page) |
| GET | `/api/digits?constant=&start=&len=` | a window of up to 1,000 digits |
| GET | `/api/hall?constant=` | found names, earliest first |
| GET | `/api/stats` | totals, popular/longest names, recent searches and misses, digit frequencies |

Errors come back as `{ "error": "…" }` with 400/404/429/500. Searches are rate-limited per IP (30/min), and at most two long scans run at once.

### Views (`client/src/pages/`)
Search (`/`) · Result (`/find/:id`) · Hall of Names (`/hall`) · Stats (`/stats`) · The Math (`/math`)

---

## Deploying to the homelab

The app runs next to the existing website on the `web` VM. Caddy serves the React build at `/pi` and proxies `/pi/api/*` to Express.

### 1. Generate the digits (TRIGKEY)
Download y-cruncher (<https://www.numberworld.org/y-cruncher/>), run it, choose **Custom Compute**, pick the constant (Pi, e, Sqrt(2)), set the decimal digits (e.g. 100,000,000), and turn hex output off. 100M digits takes a minute or two. Rename the outputs to `pi.txt`, `e.txt` and `sqrt2.txt`.
Then make the base-26 versions (needs `sudo apt install python3-gmpy2`; about 2–3× the input file size in RAM):
```bash
for c in pi e sqrt2; do python3 scripts/to-base26.py $c.txt $c-letters.txt; done
```

### 2. Copy everything to `web`
From the Mac (after `npm install`):
```bash
npm run build      # React → client/dist
rsync -av --exclude node_modules --exclude data --exclude .env ~/school/personalProjects/pi-name-finder/ web:~/site/pi-name-finder/
rsync -av pi.txt e.txt sqrt2.txt *-letters.txt web:~/site/pi-data/
```

### 3. Wire it into `~/site`
- Add the two services from `deploy/compose.pi.yaml` to `~/site/compose.yaml`, add `pi_db:` under `volumes:`, and add `- ./pi-name-finder/client/dist:/srv-pi:ro` to the caddy service's volumes.
- Paste `deploy/Caddyfile.snippet` into `~/site/Caddyfile`, inside the `:80 { … }` block, above the final `handle {`.
- Add a strong password to `~/site/.env`: `PI_DB_PASSWORD=…` (e.g. `openssl rand -hex 16`).

### 4. Start and load
```bash
cd ~/site
docker compose up -d --build                     # migrations run automatically when pi-api starts
docker compose exec pi-api node server/seed.js   # load the digits (re-run after adding more)
docker compose up -d --force-recreate caddy      # pick up the new Caddyfile
```
Open `https://<funnel-host>.ts.net/pi/`.

**Updating later:** run `npm run build` and the rsync on the Mac, then `docker compose up -d --build pi-api` on `web`. Changes to the React app only need the rsync.

**RAM:** Postgres + Node add roughly 300–500 MB. Raise the `web` VM to 3–4 GB.

---

## AI use
Built with Claude (agentic). I designed the schema and search approach; Claude scaffolded the project, wrote the React components, Express routes, seed loader and deployment config, and I reviewed every file. Verification:
- 711 random searches cross-checked against a plain text search of the digit files, including matches that span chunk boundaries
- known positions of π: `14159` at 1, the Feynman point `999999` at 762, the first `0` at 32
- `npm test` (encoder unit tests + database integration tests)
- `EXPLAIN ANALYZE` on both query types and the benchmark table above
- the production build tested behind Caddy with the exact routing config used on the server
