"""Confere o caminho do app (rotulos-siglip.json + redução por média de caixa para 224 px) nas fotos de teste."""
import base64, json, os, sys
import numpy as np
import onnxruntime as ort
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from avaliar import SINONIMOS

rot = json.load(open(os.path.join(os.path.dirname(__file__), '../../app/public/modelos/rotulos-siglip.json')))
V = np.frombuffer(base64.b64decode(rot['vetores']), np.float32).reshape(len(rot['tipos']), rot['dim'])
tipos = [t['tipo'] for t in rot['tipos']]; grupo = {t['tipo']: t['grupo'] for t in rot['tipos']}
grupo['Calçado'] = 'Calçados'
vis = ort.InferenceSession(sys.argv[1])
am = json.load(open(sys.argv[2]))
ok = okG = 0; por = {}
for a in am:
    ac = a['aceitos'] + [s for c in a['aceitos'] for s in SINONIMOS.get(c, [])]
    img = Image.open(a['arquivo']).convert('RGB').resize((224, 224), Image.BOX)
    x = ((np.asarray(img, np.float32) / 255 - 0.5) / 0.5).transpose(2, 0, 1)[None]
    e = vis.run(None, {'pixel_values': x})[0][0]; e /= np.linalg.norm(e)
    p = tipos[int(np.argmax(V @ e))]
    ok += p in ac; okG += grupo[p] == grupo[ac[0]]
    c = por.setdefault(a['conjunto'], [0, 0, 0]); c[0] += p in ac; c[1] += grupo[p] == grupo[ac[0]]; c[2] += 1
n = len(am)
print(f'tipo {ok/n:.0%}  gaveta {okG/n:.0%}  n={n}', {k: f'tipo {a/c:.0%} gaveta {b/c:.0%}' for k, (a, b, c) in por.items()})
