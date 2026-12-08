"""Originality and content check for a painted place. usage: check.py <image>..."""
import base64, io, json, os, sys, urllib.request

from PIL import Image
KEY = os.environ.get('GEMINI_API_KEY') or os.environ['GOOGLE_GENERATIVE_AI_API_KEY']
Q = ("This is a painted background for an original children's learning game. Look closely and answer honestly. "
     "1) Does it copy or closely resemble any existing film, TV show, game, book illustration, brand or famous character "
     "(for example a specific animated studio's room, a known toy line, a franchise mascot or logo)? Name it if so. "
     "2) Does it show any writing: letters, numbers, words, labels, or squiggles meant to look like writing? Where? "
     "3) Does it show any people, or animals other than toys? "
     'Answer with JSON only: {"resembles": true|false, "resembles_what": "...", "writing": true|false, "writing_where": "...", '
     '"people_or_live_animals": true|false, "where": "..."}. Blank signs, blank pages and patterns are not writing.')
def ask(path):
    b = io.BytesIO(); Image.open(path).convert('RGB').resize((1180, 820)).save(b, 'JPEG', quality=90)
    body = {'contents': [{'parts': [{'inlineData': {'mimeType': 'image/jpeg', 'data': base64.b64encode(b.getvalue()).decode()}}, {'text': Q}]}],
            'generationConfig': {'responseMimeType': 'application/json'}}
    req = urllib.request.Request('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent', data=json.dumps(body).encode(),
                                 headers={'Content-Type': 'application/json', 'x-goog-api-key': KEY})
    r = json.load(urllib.request.urlopen(req, timeout=120))
    return json.loads(''.join(p.get('text', '') for p in r['candidates'][0]['content']['parts']))
for p in sys.argv[1:]:
    print(os.path.basename(p), json.dumps(ask(p)))
