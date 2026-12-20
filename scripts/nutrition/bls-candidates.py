"""Candidate search for the BLS 4.0 mapping. Usage:
python3 -I scripts/nutrition/bls-candidates.py <bls-data.xlsx> <catalog.json> <aisle|all|id,id> [slim-cache.json]
catalog.json: [{id,en,de,syn,aisle}] (exported from src/domain/catalog.ts). Prints top candidates per item."""
import sys, json, os, re, unicodedata, openpyxl

COLS = ['ENERCC', 'FAT', 'FASAT', 'CHO', 'SUGAR', 'FIBT', 'PROT625', 'NACL']

def load(path, cache):
    if cache and os.path.exists(cache):
        return json.load(open(cache))
    wb = openpyxl.load_workbook(path, read_only=True)
    rows = wb.active.iter_rows(values_only=True)
    head = next(rows)
    idx = {}
    for i, h in enumerate(head):
        if h and ' ' in str(h):
            code = str(h).split(' ')[0]
            if code in COLS and 'Datenherkunft' not in h and 'Referenz' not in h:
                idx[code] = i
    out = [{'c': r[0], 'n': r[1], 'v': [r[idx[k]] for k in COLS]} for r in rows if r[0]]
    if cache:
        json.dump(out, open(cache, 'w'), ensure_ascii=False)
    return out

def norm(s):
    s = unicodedata.normalize('NFKD', s.lower()).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9 ]', ' ', s)

def toks(s):
    return [t for t in norm(s).split() if len(t) > 2]

def main():
    data = load(sys.argv[1], sys.argv[4] if len(sys.argv) > 4 else None)
    cat = json.load(open(sys.argv[2]))
    sel = sys.argv[3]
    if sel != 'all':
        keys = sel.split(',')
        cat = [c for c in cat if c['aisle'] in keys or c['id'] in keys]
    pre = [(d, norm(d['n'])) for d in data]
    for c in cat:
        names = [c['de']] + [s for s in c['syn']]
        scored = []
        for d, nn in pre:
            best = 0
            for nm in names:
                t = toks(nm)
                if not t:
                    continue
                hit = sum(1 for x in t if x in nn)
                s = hit / len(t)
                if norm(nm).strip() and norm(nm).strip() in nn:
                    s += 0.5
                best = max(best, s)
            if best < 0.5:
                continue
            code = d['c']
            bonus = 0
            if re.search(r'\broh\b|getrocknet|abgetropft', nn): bonus += 0.3
            if code[5:6] == '0' or code[5:6] == '1': bonus += 0.15
            bonus -= 0.01 * max(0, len(nn) - 25) / 5
            scored.append((best + bonus, d))
        scored.sort(key=lambda x: -x[0])
        print(f"## {c['id']} | {c['de']} | {c['en']} | syn={';'.join(c['syn'])[:60]}")
        for s, d in scored[:6]:
            v = d['v']
            print(f"   {d['c']} {d['n'][:60]} | kcal={v[0]} f={v[1]} c={v[3]} p={v[6]}")

main()
