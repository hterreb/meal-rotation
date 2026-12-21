# Picture import (plan 2.5) and pantry scan (plan 2.6) tests against the local Worker's real AI.
# Usage: run_images.py <eval dir> pictures|pantry. Images are downsized like the client (long edge 1600, JPEG 85).
import json, sys, time, re, unicodedata, html, difflib, urllib.request, subprocess, os, uuid
S, mode = sys.argv[1], sys.argv[2]
PACE = int(sys.argv[3]) if len(sys.argv) > 3 else 150  # seconds between AI calls: the AI Gateway allows 30 calls per hour for all users together
TAG = sys.argv[4] if len(sys.argv) > 4 else ''  # results{TAG}.json, keeps earlier runs
cases = json.load(open(f'{S}/{mode}/{mode}.json'))
os.makedirs(f'{S}/resized/{mode}', exist_ok=True)
def norm(t):
    t = unicodedata.normalize('NFKC', html.unescape(t or ''))
    return re.sub(r'\s+', ' ', t.lower()).strip(' .,;:-•*')
def heading(line):  # same rule as ingredientHeading() in src/domain/ingredients.ts: the app keeps these as groups, not lines
    t = (line or '').strip()
    return 2 <= len(t) <= 40 and t.endswith(':') and not re.search(r'\d', t) and ':' not in t[:-1].strip()
def best(line, pool):
    return max((difflib.SequenceMatcher(None, norm(line), norm(p)).ratio() for p in pool), default=0)
def post(path, file, lang):
    b = uuid.uuid4().hex
    body = (f'--{b}\r\nContent-Disposition: form-data; name="lang"\r\n\r\n{lang}\r\n--{b}\r\n'
            f'Content-Disposition: form-data; name="images"; filename="p.jpg"\r\nContent-Type: image/jpeg\r\n\r\n').encode() + open(file, 'rb').read() + f'\r\n--{b}--\r\n'.encode()
    req = urllib.request.Request('http://localhost:5199' + path, data=body, headers={'content-type': f'multipart/form-data; boundary={b}', 'cf-turnstile-response': 'XXXX.DUMMY.TOKEN.XXXX'})
    return json.load(urllib.request.urlopen(req, timeout=180))
out = []
for i, c in enumerate(cases):
    src = f'{S}/{mode}/files/' + c['file'].removeprefix('files/')
    dst = f'{S}/resized/{mode}/' + os.path.splitext(os.path.basename(c['file']))[0] + '.jpg'
    subprocess.run(['sips', '-Z', '1600', '-s', 'format', 'jpeg', '-s', 'formatOptions', '85', src, '--out', dst], capture_output=True)
    t = time.time(); err = None; r = None
    for attempt in (1, 2):  # one retry after 2 minutes on ai_busy (AI Gateway rate limit)
        try:
            r = post('/api/import/picture' if mode == 'pictures' else '/api/scan', dst, c.get('lang', 'en')); err = None; break
        except urllib.error.HTTPError as e: err = f'{e.code} {e.read()[:120]!r}'
        except Exception as e: err = repr(e)[:120]
        if 'ai_busy' not in err: break
        time.sleep(120); t = time.time()
    secs = round(time.time() - t, 1)
    row = {'i': i, 'file': c['file'], 'kind': c['kind'], 'lang': c.get('lang'), 'secs': secs, 'error': err}
    if r and mode == 'pictures':
        got, exp = [g for g in r['recipe'].get('ingredients', []) if not heading(g)], c['ingredients']
        missing = [e for e in exp if best(e, got) < 0.8]; extra = [g for g in got if best(g, exp) < 0.8]
        row.update({'title': r['recipe'].get('title'), 'expTitle': c['title'], 'expected': len(exp), 'got': len(got),
                    'missing': missing, 'extra': extra, 'ok': not missing and not extra, 'lowConfidence': r.get('lowConfidence'), 'imported': got})
    if r and mode == 'pantry':
        pre = [f['itemId'] for f in r['finds'] if f['confidence'] >= 0.75]
        sure, maybe = set(c['sure']), set(c['sure']) | set(c['maybe'])
        row.update({'pre': pre, 'uncertain': [f['itemId'] for f in r['finds'] if f['confidence'] < 0.75],
                    'hitSure': sum(p in sure for p in pre), 'hitAny': sum(p in maybe for p in pre), 'sure': len(sure), 'finds': r['finds']})
    out.append(row)
    tag = ('OK ' if row.get('ok') else 'EDIT') if mode == 'pictures' else f"pre {len(row.get('pre', []))} hit {row.get('hitAny', 0)}"
    print(f"{i:2} {c['kind'][:5]} {secs:5}s {'ERR ' + err if err else tag} {c['file']}", flush=True)
    json.dump(out, open(f'{S}/{mode}/results{TAG}.json', 'w'), ensure_ascii=False, indent=1)
    time.sleep(max(0, PACE - secs))
done = [r for r in out if not r['error']]
if mode == 'pictures':
    print('TOTAL', len(out), 'errors', len(out) - len(done), 'ok', sum(1 for r in done if r['ok']), 'rate', round(sum(1 for r in done if r['ok']) / max(1, len(done)) * 100), '%')
    for k in ('printed', 'handwritten', 'screenshot'):
        sub = [r for r in done if r['kind'] == k]; print(k, len(sub), 'ok', sum(1 for r in sub if r['ok']))
else:
    pre = sum(len(r['pre']) for r in done)
    times = sorted(r['secs'] for r in done)
    print('TOTAL', len(out), 'errors', len(out) - len(done), 'preselected', pre,
          'precision sure', round(sum(r['hitSure'] for r in done) / max(1, pre) * 100), '%',
          'precision sure+maybe', round(sum(r['hitAny'] for r in done) / max(1, pre) * 100), '%',
          'recall of sure', round(sum(r['hitSure'] for r in done) / max(1, sum(r['sure'] for r in done)) * 100), '%',
          'median secs', times[len(times) // 2] if times else None)
