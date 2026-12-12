"""Generate one image with Gemini.
usage: gen.py <prompt-file> <out.png> <size 1K|2K> <ref>...  (key: GOOGLE_GENERATIVE_AI_API_KEY)
ASPECT (default 3:2) sets the shape. With PROVIDER=openrouter the same model is reached through
OpenRouter (key: OPENROUTER_API_KEY), for machines where the Gemini key is refused."""
import base64, json, os, sys, urllib.request, mimetypes

MODEL = os.environ.get('MODEL', 'gemini-3-pro-image')
ASPECT = os.environ.get('ASPECT', '3:2')
OPENROUTER = os.environ.get('PROVIDER') == 'openrouter'
prompt_file, out, size, *refs = sys.argv[1:]
images = []
for r in refs:
    mt = mimetypes.guess_type(r)[0] or 'image/jpeg'
    images.append((mt, base64.b64encode(open(r, 'rb').read()).decode()))
text = open(prompt_file).read()

if OPENROUTER:
    content = [{'type': 'image_url', 'image_url': {'url': f'data:{mt};base64,{b64}'}} for mt, b64 in images]
    content.append({'type': 'text', 'text': text})
    body = {'model': f'google/{MODEL}', 'messages': [{'role': 'user', 'content': content}],
            'modalities': ['image', 'text'], 'image_config': {'aspect_ratio': ASPECT, 'image_size': size}}
    req = urllib.request.Request('https://openrouter.ai/api/v1/chat/completions', data=json.dumps(body).encode(),
                                 headers={'Content-Type': 'application/json', 'Authorization': f'Bearer {os.environ["OPENROUTER_API_KEY"]}'})
else:
    KEY = os.environ.get('GEMINI_API_KEY') or os.environ['GOOGLE_GENERATIVE_AI_API_KEY']
    parts = [{'inlineData': {'mimeType': mt, 'data': b64}} for mt, b64 in images]
    parts.append({'text': text})
    body = {'contents': [{'parts': parts}],
            'generationConfig': {'responseModalities': ['IMAGE'], 'imageConfig': {'aspectRatio': ASPECT, 'imageSize': size}}}
    req = urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent',
                                 data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'x-goog-api-key': KEY})
try:
    r = json.load(urllib.request.urlopen(req, timeout=300))
except urllib.error.HTTPError as e:
    sys.exit(f'HTTP {e.code}: {e.read()[:500]!r}')

if OPENROUTER:
    found = [i['image_url']['url'].split(',', 1)[1] for i in r['choices'][0]['message'].get('images') or []]
else:
    found = [p['inlineData']['data'] for p in r['candidates'][0]['content']['parts'] if 'inlineData' in p]
if not found:
    sys.exit('no image: ' + json.dumps(r)[:500])
open(out, 'wb').write(base64.b64decode(found[0]))
print('wrote', out)
