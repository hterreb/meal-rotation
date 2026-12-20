# Free search of CoFID food names. Usage: cofid-find.py cofid.xlsx regex [regex...]  (case-insensitive, prints code + name)
import sys,re,openpyxl
wb=openpyxl.load_workbook(sys.argv[1],read_only=True)
foods=[(r[0],r[1]) for r in wb['1.3 Proximates'].iter_rows(min_row=4,values_only=True) if r[0]]
for p in sys.argv[2:]:
    print('##',p)
    for c,n in foods:
        if re.search(p,n,re.I): print('  ',c,n[:75])
