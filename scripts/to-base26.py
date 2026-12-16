#!/usr/bin/env python3
"""Convert a y-cruncher decimal digit file into the same constant written in base 26.

    python3 scripts/to-base26.py pi.txt pi-letters.txt

Base 26 uses the letters a..z as its digits (a=0, b=1, ... z=25), so the output
is the constant written entirely in letters, e.g. pi = 3.14159... becomes "d.drsqlol...".
A name like "james" can then be searched for directly, with no encoding.

How: the N decimal digits after the point are an integer X = floor(frac * 10^N).
The first M base-26 digits are floor(X * 26^M / 10^N), printed in base 26.
M is chosen a little below N * log(10)/log(26) so the decimal digits we have are
enough to pin down every base-26 digit we print (see GUARD below).

Needs gmpy2 (GMP), whose big-number multiply, divide and base conversion are
fast enough for a billion digits:  sudo apt install python3-gmpy2
Memory: about 2-3x the input file size at peak (input and output are processed in pieces).
"""
import math
import re
import sys
import time

import gmpy2

ALPHABET = 'abcdefghijklmnopqrstuvwxyz'
GMP_26 = '0123456789abcdefghijklmnop'      # how gmpy2 writes base-26 digits
TO_LETTERS = str.maketrans(GMP_26, ALPHABET)

# Output this many fewer base-26 digits than the input could theoretically give.
# The truncated decimal input is off by < 1e-N, which can move the result by
# < 26^-GUARD of the last printed digit: harmless unless the next GUARD letters
# are all 'z' (chance 26^-8, and checked explicitly below anyway).
GUARD = 8


def log(msg, t0=[time.time()]):
    print(f'[{time.time() - t0[0]:7.1f}s] {msg}', flush=True)


LEAF = 1 << 20      # digits handled by one gmpy2 call; bigger pieces are split in half


class Powers(dict):
    """Cache of base**k, so the divide-and-conquer steps don't recompute them."""
    def __init__(self, base):
        super().__init__()
        self.base = gmpy2.mpz(base)

    def __missing__(self, k):
        self[k] = v = self.base ** k
        return v


def read_decimal(f, off, n, p10):
    """The n decimal digits at byte offset off, as one integer (built in halves to save memory)."""
    if n <= LEAF:
        f.seek(off)
        return gmpy2.mpz(f.read(n))
    lo_n = n // 2
    hi = read_decimal(f, off, n - lo_n, p10)
    lo = read_decimal(f, off + n - lo_n, lo_n, p10)
    return hi * p10[lo_n] + lo


def write_base26(out, q, m, p26):
    """Write integer q as exactly m base-26 letters (leading 'a's for leading zeros)."""
    if m <= LEAF:
        out.write(q.digits(26).rjust(m, '0').translate(TO_LETTERS))
        return
    lo_m = m // 2
    hi, lo = gmpy2.f_divmod(q, p26[lo_m])
    del q
    write_base26(out, hi, m - lo_m, p26)
    del hi
    write_base26(out, lo, lo_m, p26)


def convert_file(src, dst):
    """'3.14159...' (decimal file) -> 'd.drsql...' (base 26 in letters)."""
    with open(src, 'rb') as f:
        head = f.read(64).decode('latin-1')
        dot = head.index('.')
        int_part = int(re.sub(r'\D', '', head[:dot]) or '0')
        f.seek(0, 2)
        size = f.tell()
        # y-cruncher files are plain digits after the point; trailing newline/space is ignored
        f.seek(size - 16)
        tail = f.read()
        n = size - (dot + 1) - (len(tail) - len(tail.rstrip()))
        if int_part >= 26:
            raise SystemExit('Integer part must be below 26.')
        m = math.floor(n * math.log(10) / math.log(26)) - GUARD
        if m < 1:
            raise SystemExit('Not enough digits.')
        log(f'{n:,} decimal digits -> {m:,} base-26 digits')
        x = read_decimal(f, dot + 1, n, Powers(10))
    log('parsed')
    num = x * gmpy2.mpz(26) ** m
    del x
    log('multiplied')
    den = gmpy2.mpz(10) ** n
    q, r = gmpy2.f_divmod(num, den)
    del num
    # Would the part of the input we don't have (< 1e-N) push us over the next integer?
    if r + gmpy2.mpz(26) ** m >= den:
        raise SystemExit('Last base-26 digit is uncertain; rerun with a few more input digits.')
    del r, den
    log('divided')
    with open(dst, 'w') as out:
        out.write(ALPHABET[int_part] + '.')
        write_base26(out, q, m, Powers(26))
    log(f'wrote {dst}  ({m:,} letters)')


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    convert_file(*sys.argv[1:])
    with open(sys.argv[2]) as f:
        print('starts', f.read(24) + '...')


if __name__ == '__main__':
    main()
