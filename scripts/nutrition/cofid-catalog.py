# Parses src/domain/catalog.ts rows: prints "aisle<TAB>id<TAB>english name<TAB>synonyms". Usage: catalog.ts path
import re,sys
aisle=None
for l in open(sys.argv[1],encoding='utf8'):
    m=re.search(r"section\('(\w+)'",l)
    if m: aisle=m.group(1)
    m=re.match(r"\s+'([a-z0-9_]+)\|([^|']*)\|([^|']*)(?:\|([^|']*))?",l)
    if m: print(aisle,m.group(1),m.group(2),(m.group(4) or '')[:60],sep='\t')
