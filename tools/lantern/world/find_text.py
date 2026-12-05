"""Ask a vision model whether each tile shows writing (letters, numbers, signs with words) or a living animal or person.
usage: find_text.py <tiles dir> <names file> <out.json>"""
import base64, io, json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
KEY = os.environ['GEMINI_API_KEY']
Q = ('This is one tile of a painted storybook map for a children\'s game. Look closely. Does it show any writing: letters, numbers, '
     'words on signs, books, shop fronts or labels, or squiggles meant to look like writing? Does it show any living animal or person? '
     'Answer with JSON only: {"writing": true|false, "writing_where": "...", "animals": true|false, "animals_where": "..."}. '
     'Blank signs, blank book spines and patterns are not writing.')
def ask(path):
    b = io.BytesIO(); Image.open(path).convert('RGB').save(b, 'JPEG', quality=90)
    body = {'contents': [{'parts': [{'inlineData': {'mimeType': 'image/jpeg', 'data': base64.b64encode(b.getvalue()).decode()}}, {'text': Q}]}],
            'generationConfig': {'responseMimeType': 'application/json'}}
    req = urllib.request.Request('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent', data=json.dumps(body).encode(),
                                 headers={'Content-Type': 'application/json', 'x-goog-api-key': KEY})
    try:
        r = json.load(urllib.request.urlopen(req, timeout=120))
        return json.loads(''.join(p.get('text', '') for p in r['candidates'][0]['content']['parts']))
    except Exception as e:
        return {'error': str(e)[:200]}
d, names, out = sys.argv[1], open(sys.argv[2]).read().split(), sys.argv[3]
with ThreadPoolExecutor(8) as ex:
    res = dict(zip(names, ex.map(lambda n: ask(f'{d}/{n}.png'), names)))
json.dump(res, open(out, 'w'), indent=1)
for n, r in res.items():
    if r.get('writing') or r.get('animals') or r.get('error'): print(n, r, flush=True)
print('checked', len(res))
