import json, sys
from PIL import Image, ImageDraw
g = sys.argv[1]; L = json.load(open(g + '.json')); c = 8; w, h = 160, 240
f = Image.new('RGB', (c * w, ((len(L) + c - 1) // c) * h), 'white'); d = ImageDraw.Draw(f)
for i, r in enumerate(L):
    try: im = Image.open(r['arquivo']).convert('RGB'); im.thumbnail((w - 4, h - 20))
    except Exception: continue
    f.paste(im, ((i % c) * w + 2, (i // c) * h + 18)); d.text(((i % c) * w + 4, (i // c) * h + 2), str(i), fill='red')
f.save(g + '_folha.jpg')
