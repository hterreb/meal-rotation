"""Free-text search in BLS 4.0 names. Usage: python3 -I scripts/nutrition/bls-find.py <slim-cache.json> <regex> [<regex>...]
Prints code, name, kcal, fat, carb, protein of every entry matching all regexes (case-insensitive)."""
import sys, json, re
data = json.load(open(sys.argv[1]))
pats = [re.compile(p, re.I) for p in sys.argv[2:]]
for d in data:
    if all(p.search(d['n']) for p in pats):
        v = d['v']
        print(f"{d['c']} {d['n'][:70]} | {v[0]} f={v[1]} c={v[3]} p={v[6]}")
