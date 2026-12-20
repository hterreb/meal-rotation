# Extracts CoFID 2021 values for the catalog into src/domain/nutrition-data/cofid.json.
# Run:  python3 -I scripts/nutrition/cofid.py scripts/nutrition/sources/cofid/cofid.xlsx scripts/nutrition/cofid-map.json src/domain/nutrition-data/cofid.json
# v = per 100 g edible portion: [kcal, fat, saturates, carbohydrate, sugars, fibre, protein, salt] (g; salt = sodium mg * 2.5 / 1000).
# CoFID markers: 'Tr' (trace) = 0; 'N', blank or other text = missing (null). Fibre: AOAC if given, else NSP.
import sys,json,re,openpyxl
xlsx,mp,out=sys.argv[1:4]
wb=openpyxl.load_workbook(xlsx,read_only=True)
def num(c):
    if c is None: return None
    if isinstance(c,(int,float)): return float(c)
    s=str(c).strip().strip('[]()')
    if s=='Tr': return 0.0
    try: return float(s)
    except ValueError: return None
def rnd(x): return None if x is None else round(x,2)
prox={r[0]:r for r in wb['1.3 Proximates'].iter_rows(min_row=4,values_only=True) if r[0]}
inorg={r[0]:r for r in wb['1.4 Inorganics'].iter_rows(min_row=4,values_only=True) if r[0]}
mapping=json.load(open(mp,encoding='utf8'))
items={};odd=[]
for k,e in mapping.items():
    p=prox[e['ref']]; i=inorg.get(e['ref'])
    kcal,prot,fat,cho=num(p[12]),num(p[9]),num(p[10]),num(p[11])
    sat,sug=num(p[27]),num(p[16])
    fib=num(p[25]); fib=num(p[24]) if fib is None else fib
    na=num(i[7]) if i else None
    salt=None if na is None else na*2.5/1000
    items[k]={'ref':e['ref'],'v':[rnd(x) for x in (kcal,fat,sat,cho,sug,fib,prot,salt)]}
    if None not in (kcal,fat,cho,prot):
        est=9*fat+3.75*cho+4*prot+2*(fib or 0)
        if abs(kcal-est)>20 and abs(kcal-est)>0.25*max(kcal,est): odd.append((k,e['ref'],e['name'],kcal,round(est)))
    else: odd.append((k,e['ref'],e['name'],'missing core value',None))
data={'source':{'name':'CoFID 2021 (McCance and Widdowson)','version':'2021',
 'url':'https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid',
 'licence':'Open Government Licence v3.0',
 'attribution':'Contains public sector information licensed under the Open Government Licence v3.0. Source: McCance and Widdowson\'s Composition of Foods Integrated Dataset (CoFID) 2021, \u00a9 Crown copyright.'},
 'items':items}
json.dump(data,open(out,'w',encoding='utf8'),ensure_ascii=False,separators=(',',':'))
print('wrote',len(items),'items to',out)
print('SANITY outliers (kcal vs 9f+3.75c+4p+2fibre):')
for o in odd: print(' ',*o)
nulls={}
for k,v in items.items():
    for n,x in zip('kcal fat sat carb sugar fibre prot salt'.split(),v['v']):
        if x is None: nulls.setdefault(n,[]).append(k)
print('NULLS:',{n:len(l) for n,l in nulls.items()})
