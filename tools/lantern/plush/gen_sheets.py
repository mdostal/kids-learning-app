"""Paint the plush model sheets for Puff, Sprout, Plum and Pip (PANT-2660, plan: docs/plan/plushie-parity-and-sculpted-hud.md).
usage: gen_sheets.py [id[-variant]...]   (default: all 4 base sheets, then all 8 gear sheets; key: GEMINI_API_KEY,
                                          or PROVIDER=openrouter with OPENROUTER_API_KEY)

Each sheet is prompts/shared.txt + prompts/<id>.txt (+ the gear line for a variant), painted at 2K, 3:2, with the
references attached (never text-only). It lands in art/characters/<id>/model-sheet/<id>[-variant]_plush_sheet.png
with a .meta.json beside it (approved_by stays null until the founder signs it off). Gear sheets attach the new base
sheet first, so paint the base sheets before the gear ones. Then run build_plush_atlases.py."""
import datetime, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
PLUSH = os.path.join(REPO, 'public', 'assets', 'lantern', 'plush')
GEN = os.path.join(HERE, '..', 'places', 'gen.py')
MODEL = os.environ.get('MODEL', 'gemini-nano-banana-3')
CAST = ['puff', 'sprout', 'plum', 'pip']
GEAR = {
    'mittens': 'a pair of chunky knitted mittens on both paws',
    'winter': 'a knitted bobble hat, the scarf, and a pair of chunky knitted mittens on both paws',
}


def sheet_path(cid: str, variant: str | None) -> str:
    name = f'{cid}-{variant}' if variant else cid
    return os.path.join(REPO, 'art', 'characters', cid, 'model-sheet', f'{name}_plush_sheet.png')


def paint(cid: str, variant: str | None) -> None:
    prompt = open(os.path.join(HERE, 'prompts', 'shared.txt')).read() + '\n' + open(os.path.join(HERE, 'prompts', f'{cid}.txt')).read()
    refs = [os.path.join(PLUSH, 'nubbin.webp'), os.path.join(PLUSH, 'lantern.webp'), os.path.join(PLUSH, f'{cid}.webp')]
    if variant:
        base = sheet_path(cid, None)
        if not os.path.exists(base):
            sys.exit(f'paint the {cid} base sheet first: {base}')
        prompt += (f'\nThe same character wearing {GEAR[variant]}, the gear knitted in the same yarn weight as the scarf '
                   'and sitting on the body naturally. Worn gear is part of the plush, never a floating sticker.\n')
        refs = [base, os.path.join(PLUSH, f'nubbin-{variant}.webp'), os.path.join(PLUSH, 'lantern.webp')]
    out = sheet_path(cid, variant)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    prompt_file = out.replace('.png', '.prompt.txt')
    open(prompt_file, 'w').write(prompt)
    subprocess.run([sys.executable, GEN, prompt_file, out, '2K', *refs], env={**os.environ, 'ASPECT': '3:2', 'MODEL': MODEL}, check=True)
    meta = {
        'model': MODEL,
        'provider': os.environ.get('PROVIDER', 'gemini'),
        'prompt': prompt,
        'references': [os.path.relpath(r, REPO) for r in refs],
        'size': '2K',
        'aspect': '3:2',
        'seed': None,
        'date': datetime.date.today().isoformat(),
        'cost': None,
        'ticket': 'PANT-2660',
        'approved_by': None,
    }
    open(out + '.meta.json', 'w').write(json.dumps(meta, indent=2) + '\n')


if __name__ == '__main__':
    jobs = sys.argv[1:] or CAST + [f'{c}-{v}' for c in CAST for v in GEAR]
    for job in jobs:
        cid, _, variant = job.partition('-')
        if cid not in CAST or (variant and variant not in GEAR):
            sys.exit(f'unknown sheet: {job}')
        paint(cid, variant or None)
