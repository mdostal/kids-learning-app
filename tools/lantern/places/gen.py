"""Generate one image with Gemini.
usage: gen.py <prompt-file> <out.png> <size 1K|2K> <ref>...  (key: GOOGLE_GENERATIVE_AI_API_KEY)"""
import base64, json, os, sys, urllib.request, mimetypes

MODEL = os.environ.get('MODEL', 'gemini-3-pro-image')
KEY = os.environ.get('GEMINI_API_KEY') or os.environ['GOOGLE_GENERATIVE_AI_API_KEY']
prompt_file, out, size, *refs = sys.argv[1:]
parts = []
for r in refs:
    mt = mimetypes.guess_type(r)[0] or 'image/jpeg'
    parts.append({'inlineData': {'mimeType': mt, 'data': base64.b64encode(open(r, 'rb').read()).decode()}})
parts.append({'text': open(prompt_file).read()})
body = {'contents': [{'parts': parts}],
        'generationConfig': {'responseModalities': ['IMAGE'], 'imageConfig': {'aspectRatio': '3:2', 'imageSize': size}}}
req = urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent',
                             data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'x-goog-api-key': KEY})
try:
    r = json.load(urllib.request.urlopen(req, timeout=300))
except urllib.error.HTTPError as e:
    sys.exit(f'HTTP {e.code}: {e.read()[:500]!r}')
for p in r['candidates'][0]['content']['parts']:
    if 'inlineData' in p:
        open(out, 'wb').write(base64.b64decode(p['inlineData']['data']))
        print('wrote', out)
        break
else:
    sys.exit('no image: ' + json.dumps(r)[:500])
