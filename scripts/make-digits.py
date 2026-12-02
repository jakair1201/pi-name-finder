#!/usr/bin/env python3
"""
Generate digit files for local development and testing (pip install gmpy2).
Real data for the hosted app comes from y-cruncher; this writes the same format
("3.14159...") so the seed loader treats both the same way.

    python3 scripts/make-digits.py 10000000      # 10M digits each -> data/pi.txt, e.txt, sqrt2.txt
"""
import sys, time, os, gmpy2

n = int(sys.argv[1]) if len(sys.argv) > 1 else 1_000_000
out = os.path.join(os.path.dirname(__file__), '..', 'data')
os.makedirs(out, exist_ok=True)
gmpy2.get_context().precision = int(n * 3.3219280948873626) + 128   # bits for n decimal digits + guard

for name, make in [('pi', gmpy2.const_pi), ('e', lambda: gmpy2.exp(1)), ('sqrt2', lambda: gmpy2.sqrt(2))]:
    t = time.time()
    x = make()
    whole = int(gmpy2.floor(x))
    frac = x - whole
    digits = gmpy2.mpz(gmpy2.floor(frac * gmpy2.mpz(10) ** (n + 10)))   # 10 guard digits
    s = digits.digits(10).zfill(n + 10)[:n]
    with open(os.path.join(out, f'{name}.txt'), 'w') as f:
        f.write(f'{whole}.{s}')
    print(f'{name}: {n:,} digits in {time.time() - t:.1f}s  ({whole}.{s[:20]}...)')
