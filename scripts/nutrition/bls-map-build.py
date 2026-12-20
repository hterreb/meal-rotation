"""Builds scripts/nutrition/bls-map.json from a hand-made 'id code' list (one pair per line).
Usage: python3 -I scripts/nutrition/bls-map-build.py <seed.txt> <slim-cache.json> <catalog.json> <out.json>
Fills the BLS name for review, rejects unknown codes and unknown catalog ids (prepared_stock is allowed)."""
import sys, json
seed, slim, cat, out = sys.argv[1:5]
names = {d['c']: d['n'] for d in json.load(open(slim))}
ids = {c['id'] for c in json.load(open(cat))} | {'prepared_stock'}
m = {}
for line in open(seed):
    if not line.strip():
        continue
    i, code = line.split()
    assert i in ids, f'unknown catalog id {i}'
    assert code in names, f'unknown BLS code {code} for {i}'
    assert i not in m, f'duplicate {i}'
    m[i] = {'ref': code, 'name': names[code]}
json.dump(m, open(out, 'w'), ensure_ascii=False, indent=1)
print(len(m), 'mapped;', len(ids) - 1 - (len(m) - ('prepared_stock' in m)), 'catalog items unmapped')
