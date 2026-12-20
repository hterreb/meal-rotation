import sys,openpyxl
wb=openpyxl.load_workbook(sys.argv[1],read_only=True)
for ws in wb:
  if ws.title[:3] in('1.3','1.4','1.5','1.6'):
    for i,r in enumerate(ws.iter_rows(values_only=True)):
      if i<3: print(ws.title,i,[(j,str(c)[:40]) for j,c in enumerate(r) if c is not None])
      else: break
