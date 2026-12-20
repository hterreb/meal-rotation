"""BLS 4.0 extractor: reads bls-map.json and the BLS data table, writes src/domain/nutrition-data/bls.json.

Run (Node-free, no packages besides openpyxl):
  python3 -I scripts/nutrition/bls.py \
    scripts/nutrition/sources/bls/x/BLS_4_0_2025_DE/BLS_4_0_Daten_2025_DE.xlsx \
    scripts/nutrition/bls-map.json src/domain/nutrition-data/bls.json

Every number comes from the table. v = per 100 g edible portion:
[kcal, fat, saturates, carbohydrate (available), sugars, fibre, protein, salt] in g except kcal.
Source columns: ENERCC, FAT, FASAT, CHO, SUGAR, FIBT, PROT625, NACL (all given directly; salt NACL is in g).
BLS marks values below detection ("<LOD", "<LOQ") and traces ("TR") as text: all are stored as 0.
"-" (no value) is null. Rounded to 2 decimals."""
import sys, json, re, openpyxl

COLS = [('ENERCC', 'kcal'), ('FAT', 'g'), ('FASAT', 'g'), ('CHO', 'g'), ('SUGAR', 'g'),
        ('FIBT', 'g'), ('PROT625', 'g'), ('NACL', 'g')]
ZERO_TEXT = {'TR', '<LOD', '<LOQ', '<LOD or <LOQ'}

SOURCE = {
    'name': 'Bundeslebensmittelschlüssel (BLS)',
    'version': '4.0',
    'url': 'https://www.blsdb.de/',
    'licence': 'CC BY 4.0',
    'attribution': 'Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0 — '
                   'Deutsche Nährstoffdatenbank. Karlsruhe. DOI: 10.25826/Data20251217-134202-0. '
                   'Licence: CC BY 4.0 (Creative Commons Attribution 4.0 International).',
}


def num(x):
    if isinstance(x, (int, float)):
        return round(float(x), 2)
    if isinstance(x, str) and x.strip() in ZERO_TEXT:
        return 0.0
    return None


def main():
    data_path, map_path, out_path = sys.argv[1:4]
    mapping = json.load(open(map_path, encoding='utf-8'))
    wb = openpyxl.load_workbook(data_path, read_only=True)
    rows = wb.active.iter_rows(values_only=True)
    head = next(rows)
    idx = {}
    for i, h in enumerate(head):
        m = re.match(r'^(\w+) .*\[(\w+)/100g\]$', str(h or ''))
        if m and m.group(1) in dict(COLS):
            idx[m.group(1)] = i
            want = dict(COLS)[m.group(1)]
            assert m.group(2) == want, f'unit of {m.group(1)} is {m.group(2)}, expected {want}'
    missing = [c for c, _ in COLS if c not in idx]
    assert not missing, f'columns not found: {missing}'

    table = {r[0]: r for r in rows if r[0]}
    items = {}
    for cid, e in mapping.items():
        code = e['ref']
        assert code in table, f'{cid}: BLS code {code} not in table'
        r = table[code]
        assert r[1] == e['name'], f'{cid}: name changed for {code}: {r[1]!r} vs {e["name"]!r}'
        items[cid] = {'ref': code, 'v': [num(r[idx[c]]) for c, _ in COLS]}

    out = {'source': SOURCE, 'items': items}
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')

    # Sanity check: kcal vs 9*fat + 4*carb + 4*protein + 2*fibre.
    out_n = 0
    nulls = 0
    for cid, it in items.items():
        k, fat, _, ch, _, fib, pr, _ = it['v']
        if None in it['v']:
            nulls += 1
        if None in (k, fat, ch, pr):
            print(f'NULL  {cid} {it["ref"]} {it["v"]}')
            continue
        est = 9 * fat + 4 * ch + 4 * pr + 2 * (fib or 0)
        if abs(k - est) > 20 and abs(k - est) > 0.25 * max(k, est):
            out_n += 1
            print(f'OUTLIER {cid} {it["ref"]} {mapping[cid]["name"]}: kcal={k} estimate={est:.0f} v={it["v"]}')
    print(f'{len(items)} items written to {out_path}; {nulls} with at least one null; {out_n} outliers')


main()
