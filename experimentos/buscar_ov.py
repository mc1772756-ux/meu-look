"""Busca fotos livres no Openverse (agrega Wikimedia, Flickr etc.) e baixa a miniatura pelo próprio api.openverse.org.
Uso: python3 buscar_ov.py <grupo> "<termo>" [n]
Gera <grupo>/NN.jpg e <grupo>.json (título, fonte, licença, autor, página)."""
import json, sys, time, os, io, urllib.request, urllib.parse
from PIL import Image

UA = {'User-Agent': 'provador-teste/1.0'}
API = 'https://api.openverse.org/v1/images/'

def pegar(url, tentativas=6):
    for i in range(tentativas):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504): raise
            try: espera = int(e.headers.get('Retry-After'))
            except (TypeError, ValueError): espera = 30 * (i + 1)
            print('limite de requisições, esperando', espera, 's'); time.sleep(min(espera, 180))
    raise RuntimeError('limite de requisições persistente')

grupo, termo = sys.argv[1], sys.argv[2]
n = int(sys.argv[3]) if len(sys.argv) > 3 else 20
q = API + '?' + urllib.parse.urlencode({'q': termo, 'page_size': n, 'license_type': 'all-cc,commercial',
                                         'aspect_ratio': 'tall', 'mature': 'false', 'category': 'photograph',
                                         'source': os.environ.get('OV_FONTE', 'flickr')})
res = json.loads(pegar(q)).get('results', [])
os.makedirs(grupo, exist_ok=True)
lista = []
for r in res:
    arq = f'{grupo}/{len(lista):02d}.jpg'
    try:
        im = Image.open(io.BytesIO(pegar(f"{API}{r['id']}/thumb/?full_size=true"))).convert('RGB')
    except Exception as e:
        print('falhou', r['title'], e); continue
    im.save(arq, quality=92)
    lista.append({'arquivo': arq, 'titulo': r['title'], 'fonte': r['source'], 'autor': r.get('creator'),
                  'licenca': f"{r['license']} {r.get('license_version') or ''}".strip(),
                  'pagina': r.get('foreign_landing_url'), 'tamanho': im.size})
    time.sleep(1)
json.dump(lista, open(f'{grupo}.json', 'w'), ensure_ascii=False, indent=1)
print(grupo, len(lista))
