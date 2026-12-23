"""AI links for the nutrition accuracy test: sends the lines the device could not link to the local Worker's /api/link,
the same call the app makes at save: one call per recipe with that recipe's lines (a call with ~100 lines links far
fewer of them, so a bigger batch would not test the app). Reads <dir>/nutrition/unmatched.json (written by nutrition.eval.ts), writes
<dir>/nutrition/links.json ("lang|text" -> {itemId, confidence}). Lines already in links.json are not sent again.
Usage: python3 -I scripts/eval/link_nutrition.py ~/meal-chaser-eval [seconds between calls, default 60]
Needs the dev server on port 5199, or PORT=<port> (see README.md)."""
import json, os, sys, time, urllib.error, urllib.request

d = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/meal-chaser-eval')
pace = int(sys.argv[2]) if len(sys.argv) > 2 else 60
todo = json.load(open(os.path.join(d, 'nutrition/unmatched.json')))
path = os.path.join(d, 'nutrition/links.json')
links = json.load(open(path)) if os.path.exists(path) else {}
BATCH = 100  # LIMITS.linkLines in src/api/contract.ts
PORT = int(os.environ.get('PORT', '5199'))


def post(lines, lang):
    req = urllib.request.Request(f'http://localhost:{PORT}/api/link', data=json.dumps({'lines': lines, 'lang': lang}).encode(),
                                 headers={'content-type': 'application/json', 'cf-turnstile-response': 'XXXX.DUMMY.TOKEN.XXXX'})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.load(r)['links']


recipes = {}
for t in todo:
    if f"{t['lang']}|{t['text']}" not in links:
        recipes.setdefault(t['recipe'], (t['lang'], []))[1].append(t['text'])
first = True
for recipe, (lang, texts) in recipes.items():
    batch = [{'id': str(j), 'text': t} for j, t in enumerate(texts[:BATCH])]
    if not first:
        time.sleep(pace)
    first = False
    got = None
    for attempt in (1, 2, 3):
        try:
            got = post(batch, lang)
            break
        except urllib.error.HTTPError as e:
            print(recipe, 'HTTP', e.code, e.read()[:200])
            if attempt < 3:
                time.sleep(120)
    if got is None:
        print(recipe, 'skipped after 3 tries; run again later')
        continue
    for b in batch:
        hit = next((g for g in got if g['id'] == b['id']), None)
        links[f"{lang}|{b['text']}"] = {'itemId': hit and hit['itemId'], 'confidence': hit['confidence'] if hit else 0}
    json.dump(links, open(path, 'w'), indent=1, ensure_ascii=False)
    print(recipe.split('/')[-1][:50], len(batch), 'lines,', sum(1 for g in got if g['itemId']), 'linked')
print('links.json:', len(links), 'lines')
