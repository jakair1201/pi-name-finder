-- π, e and √2 written in base 26, with the letters a..z as the digits (a=0 … z=25).
-- Names are searched in these directly, letter for letter, with no encoding.

-- radix: 10 for the usual decimal digits, 26 for the letter versions.
-- family: groups the two versions of a constant ('pi' and 'pi-letters' are both family 'pi').
ALTER TABLE constants ADD COLUMN radix INT NOT NULL DEFAULT 10 CHECK (radix IN (10, 26));
ALTER TABLE constants ADD COLUMN family TEXT;
UPDATE constants SET family = slug;
ALTER TABLE constants ALTER COLUMN family SET NOT NULL;

-- integer_part is written in base 26 too: 3 = d, 2 = c, 1 = b
INSERT INTO constants (slug, name, symbol, integer_part, radix, family) VALUES
  ('pi-letters',    'Pi in base 26',                 'π',  'd', 26, 'pi'),
  ('e-letters',     'Euler''s number in base 26',    'e',  'c', 26, 'e'),
  ('sqrt2-letters', 'Square root of two in base 26', '√2', 'b', 26, 'sqrt2');

-- Patterns and search strings can now be letters as well as digits.
-- first_occurrence holds every 6-digit string (decimal) or every 4-letter string (base 26).
ALTER TABLE first_occurrence DROP CONSTRAINT first_occurrence_pattern_check;
ALTER TABLE first_occurrence ADD CONSTRAINT first_occurrence_pattern_check
  CHECK (pattern ~ '^([0-9]{6}|[a-z]{4})$');
ALTER TABLE searches DROP CONSTRAINT searches_digit_string_check;
ALTER TABLE searches ADD CONSTRAINT searches_digit_string_check
  CHECK (digit_string ~ '^([0-9]{1,64}|[a-z]{1,64})$');
