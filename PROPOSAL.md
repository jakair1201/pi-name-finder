# PROPOSAL: Pi Name Finder

**CS 2610 Final Project · Jameson Irwin (solo) · Submission: Hosted**
**Code:** github.com/jakair1201/pi-name-finder

## Project Overview
Pi Name Finder searches the digits of π, e and √2 for your name, your birthday or any number. Names are encoded as digits (a=01 … z=26, so "james" → `1001130519`). The app finds the first position where that string appears, shows the surrounding digits, and saves every search to a public "Hall of Names." A string of n digits typically first appears around position 10ⁿ, so short names are found and long ones usually aren't. The app handles this with partial matches ("'jame' first shows up at digit 95,559,278") and a short explainer.

The app is a new feature on my existing self-hosted personal website ("The Workshop"), which runs on my Proxmox homelab. It's a separate app linked from the site's Projects carousel and Playground. **All project code is new.** The existing site only hosts it.

## Features
**Core (built)**
- Search in three modes (name, birthday, any number) across π (1,000,000,000 digits), e and √2 (100,000,000 digits each)
- Partial match: the longest prefix found when the full string isn't. Birthdays fall back from MMDDYYYY to MMDDYY to MMDD
- Result page with a shareable link, a highlighted window of the surrounding digits, and "Try in e / √2" buttons
- Hall of Names: found names ranked by earliest position, filterable by constant
- Stats page: totals, longest names found, recent searches and misses, digit-frequency chart
- "The Math" page explaining the odds
- Live encoding preview and odds estimate as you type

**Stretch**
- Deep search: compute 20–30B digits of π once, scan for chosen names, and store only the matches plus a digit window in a `deep_finds` table
- User accounts (bcrypt + sessions) with saved finds
- Side-by-side comparison of one search across all three constants

## Target Audience
Visitors to my portfolio site (including employers) and anyone curious about math. They use it to find their name or birthday in π, share the result, and see how they rank in the Hall of Names.

## Team
Solo: Jameson Irwin does all design, front end, back end, database and deployment.

## Technical Requirements
**Stack:** React 18 SPA (Vite + React Router 6, no full-page reloads) → Express 5 JSON API → PostgreSQL 17. Express only returns JSON. Caddy serves the built React files at `/pi` and proxies `/pi/api/*` to Express. Everything runs in Docker Compose on a Debian VM on my homelab and is public through Tailscale Funnel. **No substitutions.**

**React views:** Search (`/`), Result (`/find/:id`), Hall of Names (`/hall`), Stats (`/stats`), The Math (`/math`)

**Express endpoints:**
- `GET /api/constants`
- `POST /api/search`
- `GET /api/searches/:id`
- `GET /api/digits?constant=&start=&len=` (≤1,000 digits)
- `GET /api/hall?constant=`
- `GET /api/stats`
- `GET /api/health`

**Tables:**
- `constants` (id, slug, name, symbol, integer_part, digit_count, digit_freq, seeded_at)
- `digit_chunks` (constant_id → constants, start_pos, digits): 1,000 digits per row, overlapping by 63 so matches never split across rows. The primary key `(constant_id, start_pos)` lets an ordered `strpos` scan stop at the first match.
- `first_occurrence` (constant_id → constants, pattern `COLLATE "C"`, position): all 1M six-digit strings, precomputed. Searches of ≤6 digits are a single lookup, and the collation lets a B-tree answer prefix queries.
- `searches` (id, constant_id → constants, input_text, mode, digit_string, position, partial_match, partial_digits, partial_position, created_at)

**Meaningful database use:** The whole app is the database. The digits live only in Postgres (about 1.2 billion stored). Every search is either a single indexed lookup or an ordered substring scan that stops at the first match. A repeated search reuses the earlier result if the digits haven't been reseeded since. The Hall of Names and Stats pages are aggregate queries over the `searches` history. Migrations (`npm run migrate`) create the schema. A seed script streams the y-cruncher digit files into Postgres with `COPY` (1B digits of π loaded in about 33 s).

## AI Use
- **Tools:** Claude Code (agentic) and Claude chat
- **Handed off:** project scaffolding, React components and styling, Express routes, the seed/loader script, and Docker/Caddy config
- **Done by me:** schema and search design, generating and verifying digits, deployment, and reviewing every file before committing
- **Verification:**
  - y-cruncher verifies its own output; positions spot-checked against published digits (e.g., `14159` at position 1)
  - 14 unit tests (`node:test`) for the encoder and search
  - Benchmarked queries with `EXPLAIN ANALYZE` (index scan on `digit_chunks_pkey`)
  - Read and be able to explain all generated code
- **Learned:** React Router, query planning and indexes, bulk loading with `COPY`, running Node and Postgres in Docker, reverse proxying with Caddy
- **Risks and open questions:**
  - A full miss scans every digit: about 0.17 s at 100M, roughly 10× that at 1B. Limited to 2 concurrent scans and 30 searches/min per IP, and misses are cached
  - Most names longer than 4–5 letters won't be found in 1B digits (e.g., "james" is 10 digits, so it typically first appears around position 10¹⁰), hence partial matches and the deep-search stretch goal
  - Homelab uptime during grading: the VM starts at boot and all containers restart automatically
