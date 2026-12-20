"""Candidate search helper for the USDA mapping (review aid only; writes nothing).

Run: python3 -I scripts/nutrition/usda-search.py <sr_dir> <ff_dir> <catalog-list.txt> [aisle-filter-regex]
catalog-list.txt has lines 'id | English name' (and '## aisle' headers).
Or:  python3 -I scripts/nutrition/usda-search.py <sr_dir> <ff_dir> -q "free text query"
"""
import csv, re, sys, os

def load(d, kind):
    out = {}
    nut = {}
    with open(os.path.join(d, 'food.csv'), newline='', encoding='utf-8') as f:
        for r in csv.DictReader(f):
            if r['data_type'] == kind:
                out[r['fdc_id']] = r['description']
    with open(os.path.join(d, 'food_nutrient.csv'), newline='', encoding='utf-8') as f:
        for r in csv.DictReader(f):
            if r['nutrient_id'] in ('1008', '2047', '2048') and r['fdc_id'] in out:
                if r['nutrient_id'] == '1008' or r['fdc_id'] not in nut:
                    nut[r['fdc_id']] = r['amount']
    return out, nut

def stem(w):
    w = w.lower()
    for s in ('ies', 'es', 's'):
        if w.endswith(s) and len(w) > len(s) + 2:
            return w[:-len(s)] + ('y' if s == 'ies' else '')
    return w

def toks(s):
    return [stem(w) for w in re.findall(r"[a-zA-Z]+", s)]

STOP = {'and', 'or', 'of', 'the', 'a', 'with', 'in', 'fresh', 'whole'}
BAD = {'babyfood', 'restaurant', 'fast', 'school', 'usda', 'commodity', 'cooked', 'prepared', 'frozen', 'canned', 'dehydrated', 'imitation', 'substitute', 'mix', 'sauce', 'soup', 'cereal', 'snack', 'candy', 'juice', 'nectar', 'drink', 'bar'}

def score(name_toks, desc, want_bad):
    d = toks(desc)
    ds = set(d)
    n = [t for t in name_toks if t not in STOP]
    if not n:
        return 0
    hit = sum(1 for t in n if t in ds)
    s = hit / len(n) * 10
    if hit == 0:
        return 0
    if d and d[0] in n:
        s += 3
    if 'raw' in ds:
        s += 2
    s -= 0.15 * len(d)
    for b in BAD:
        if b in ds and b not in n and b not in want_bad:
            s -= 2
    return s

def main():
    sr, srn = load(sys.argv[1], 'sr_legacy_food')
    ff, ffn = load(sys.argv[2], 'foundation_food')
    pool = [('S', k, v, srn.get(k)) for k, v in sr.items()] + [('F', k, v, ffn.get(k)) for k, v in ff.items()]
    queries = []
    if sys.argv[3] == '-q':
        queries = [('q', sys.argv[4])]
    else:
        flt = re.compile(sys.argv[4]) if len(sys.argv) > 4 else None
        sec = ''
        for line in open(sys.argv[3], encoding='utf-8'):
            line = line.strip()
            if line.startswith('##'):
                sec = line[3:]
            elif '|' in line and (not flt or flt.search(sec)):
                i, n = [x.strip() for x in line.split('|', 1)]
                queries.append((i, n))
    for i, n in queries:
        nt = toks(n)
        want = set(nt)
        sc = sorted(((score(nt, d, want), t, k, d, e) for t, k, d, e in pool), reverse=True)[:5]
        print(f'## {i} | {n}')
        for s, t, k, d, e in sc:
            print(f'  {t}{k} {e or "-"}kcal {d[:78]}')

main()
