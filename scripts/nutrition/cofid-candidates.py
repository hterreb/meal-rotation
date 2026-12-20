# Candidate search. Usage: cofid-candidates.py cofid.xlsx cat.tsv aisle [aisle...]
# For each catalog item of the given aisles, lists CoFID foods whose name contains the item's name/synonym words.
import sys,re,openpyxl
wb=openpyxl.load_workbook(sys.argv[1],read_only=True)
foods=[(r[0],r[1],r[10],r[9]) for r in wb['1.3 Proximates'].iter_rows(min_row=4,values_only=True) if r[0]]
def norm(s): return re.sub(r'[^a-z ]','',s.lower())
for l in open(sys.argv[2]):
    a,i,en,syn=l.rstrip('\n').split('\t')
    if a not in sys.argv[3:]: continue
    keys=[en]+[s for s in syn.split(';') if s][:3]
    seen=[]
    for k in keys:
        words=[w.rstrip('s') for w in norm(k).split() if len(w)>2]
        if not words: continue
        for c,n,f,p in foods:
            nn=norm(n)
            if all(w in nn for w in words) and c not in [x[0] for x in seen]:
                if not re.search(r'cooked|boiled|fried|roast|grilled|baked|stewed|steamed|microwav|braised',n.lower()) or 'raw' in n.lower():
                    seen.append((c,n))
    print(f'## {i} | {en}')
    for c,n in seen[:7]: print('   ',c,n[:70])
