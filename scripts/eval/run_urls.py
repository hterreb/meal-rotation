# URL import test (plan 2.4): runs each link through the local Worker's real import and compares
# the imported ingredient lines with the page's own list. Paced for the AI Gateway (30 AI calls per hour for all users together).
import json, sys, time, re, unicodedata, html, difflib, urllib.request
S = sys.argv[1]
cases = json.load(open(f'{S}/urls/urls.json'))
FRAC = {'½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8'}
def norm(t):
    t = unicodedata.normalize('NFKC', html.unescape(t or ''))
    for k, v in FRAC.items(): t = t.replace(k, ' ' + v)
    t = re.sub(r'\s+', ' ', t.lower()).strip(' .,;:-•*▢')
    return t
def best(line, pool):
    return max((difflib.SequenceMatcher(None, norm(line), norm(p)).ratio() for p in pool), default=0)
out = []
for i, c in enumerate(cases):
    t = time.time()
    req = urllib.request.Request('http://localhost:5199/api/import/url', data=json.dumps({'url': c['url'], 'lang': c['lang']}).encode(),
                                 headers={'content-type': 'application/json', 'cf-turnstile-response': 'XXXX.DUMMY.TOKEN.XXXX'})
    try:
        r = json.load(urllib.request.urlopen(req, timeout=120))['recipe']; err = None
    except urllib.error.HTTPError as e:
        r, err = None, f'{e.code} {e.read()[:120]!r}'
    except Exception as e:
        r, err = None, repr(e)[:120]
    secs = round(time.time() - t, 1)
    row = {'i': i, 'url': c['url'], 'lang': c['lang'], 'schema': c['hasSchemaRecipe'], 'secs': secs, 'error': err}
    if r:
        got, exp = r.get('ingredients', []), c['ingredients']
        missing = [e for e in exp if best(e, got) < 0.85]
        extra = [g for g in got if best(g, exp) < 0.85]
        row.update({'title': r.get('title'), 'expected': len(exp), 'got': len(got), 'missing': missing, 'extra': extra,
                    'ok': not missing and not extra, 'imported': got})
    out.append(row)
    print(f"{i:2} {'S' if c['hasSchemaRecipe'] else 'AI'} {c['lang']} {secs:5}s {'OK ' if row.get('ok') else 'ERR' if err else 'EDIT'} {c['url'][:70]} {err or ''}", flush=True)
    json.dump(out, open(f'{S}/urls/results.json', 'w'), ensure_ascii=False, indent=1)
    time.sleep(max(0, 150 - secs))
ok = [r for r in out if r.get('ok')]
print('TOTAL', len(out), 'ok', len(ok), 'rate', round(len(ok) / len(out) * 100), '%')
for k in (True, False):
    sub = [r for r in out if r['schema'] == k]
    print('schema' if k else 'no-schema', len(sub), 'ok', sum(1 for r in sub if r.get('ok')), 'errors', sum(1 for r in sub if r['error']))
