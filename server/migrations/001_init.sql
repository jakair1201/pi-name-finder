-- Pi Name Finder schema

-- The three constants. digit_count and digit_freq are filled in by the seed script.
CREATE TABLE constants (
  id          SERIAL PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,          -- 'pi', 'e', 'sqrt2' (used in URLs and the API)
  name        TEXT NOT NULL,                 -- 'Pi'
  symbol      TEXT NOT NULL,                 -- 'π'
  integer_part TEXT NOT NULL,                -- '3' (shown before the decimal point)
  digit_count BIGINT NOT NULL DEFAULT 0,     -- digits after the decimal point that are loaded
  digit_freq  BIGINT[],                      -- how many 0s, 1s, ... 9s (for the stats chart)
  seeded_at   TIMESTAMPTZ                    -- when digits were last loaded (older cached misses are ignored)
);

-- The digits themselves, in ~1,000-digit rows. Each row also carries the first
-- 63 digits of the next row, so any match of up to 64 digits sits wholly inside
-- one row. start_pos is 1-based: position 1 is the first digit after the decimal point.
CREATE TABLE digit_chunks (
  constant_id INT    NOT NULL REFERENCES constants(id) ON DELETE CASCADE,
  start_pos   BIGINT NOT NULL,
  digits      TEXT   NOT NULL,
  PRIMARY KEY (constant_id, start_pos)       -- B-tree: lets an ordered scan stop at the first match
);

-- First position of every 6-digit string. A search of 1-6 digits is one index
-- lookup: the first occurrence of "1415" is the smallest position among patterns
-- starting with "1415". COLLATE "C" lets the B-tree answer that prefix (LIKE '1415%') query.
CREATE TABLE first_occurrence (
  constant_id INT    NOT NULL REFERENCES constants(id) ON DELETE CASCADE,
  pattern     TEXT   COLLATE "C" NOT NULL CHECK (pattern ~ '^[0-9]{6}$'),
  position    BIGINT NOT NULL,
  PRIMARY KEY (constant_id, pattern)
);

-- Every search anyone has made. Powers result pages, the Hall of Names, stats,
-- and acts as a cache (a repeated search is answered from here).
CREATE TABLE searches (
  id               SERIAL PRIMARY KEY,
  constant_id      INT    NOT NULL REFERENCES constants(id),
  input_text       TEXT   NOT NULL,
  mode             TEXT   NOT NULL CHECK (mode IN ('name', 'birthday', 'digits')),
  digit_string     TEXT   NOT NULL CHECK (digit_string ~ '^[0-9]{1,64}$'),
  position         BIGINT,                   -- NULL = full string not found in the loaded digits
  partial_match    TEXT,                     -- longest part that WAS found, e.g. 'jame'
  partial_digits   TEXT,
  partial_position BIGINT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX searches_cache_idx  ON searches (constant_id, mode, digit_string);
CREATE INDEX searches_recent_idx ON searches (created_at DESC);

INSERT INTO constants (slug, name, symbol, integer_part) VALUES
  ('pi',    'Pi',                 'π',  '3'),
  ('e',     'Euler''s number',    'e',  '2'),
  ('sqrt2', 'Square root of two', '√2', '1');
