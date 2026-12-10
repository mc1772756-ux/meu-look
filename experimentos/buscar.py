import json, sys, time, urllib.request, urllib.parse, os
UA = {'User-Agent': 'provador-teste/1.0 (pesquisa de prova virtual)'}
def api(params):
    q = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode({**params, 'format': 'json'})
    for i in range(5):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(q, headers=UA), timeout=30))
        except Exception as e:
            print('API ocupada, esperando', 30 * (i + 1), 's', file=sys.stderr); time.sleep(30 * (i + 1))
    return {}
def buscar(termo, n=int(os.environ.get('N', 24))):
    r = api({'action': 'query', 'generator': 'search', 'gsrsearch': f'filetype:bitmap {termo}', 'gsrnamespace': 6,
             'gsrlimit': n, 'prop': 'imageinfo', 'iiprop': 'url|size|extmetadata', 'iiurlwidth': 700})
    out = []
    for p in (r.get('query', {}).get('pages', {}) or {}).values():
        ii = (p.get('imageinfo') or [None])[0]
        if not ii: continue
        lic = ii.get('extmetadata', {}).get('LicenseShortName', {}).get('value', '?')
        if ii['height'] > ii['width'] * 1.1 and ii.get('size', 0) < 8e6:
            # miniatura em tamanho padrão (960px) no upload.wikimedia.org, como pede a política do Wikimedia
            u = ii['url'].split('?')[0]; nome = u.rsplit('/', 1)[1]
            th = u.replace('/commons/', '/commons/thumb/', 1) + f'/960px-{nome}' if ii['width'] > 960 else u
            out.append({'titulo': p['title'], 'thumb': th, 'autor': ii.get('extmetadata', {}).get('Artist', {}).get('value', '?'), 'licenca': lic, 'pagina': ii['descriptionurl']})
    return out
grupo, termos = sys.argv[1], sys.argv[2:]
res = []
for t in termos:
    res += buscar(t); time.sleep(2)
os.makedirs(grupo, exist_ok=True)
vistos = set(); lista = []
for r in res:
    if r['titulo'] in vistos: continue
    vistos.add(r['titulo']); i = len(lista); arq = f'{grupo}/{i:02d}.jpg'
    try:
        dados = urllib.request.urlopen(urllib.request.Request(r['thumb'], headers=UA), timeout=60).read()
        from PIL import Image; import io
        im = Image.open(io.BytesIO(dados)).convert('RGB'); im.thumbnail((1400, 1400)); im.save(arq, quality=92)
        r['arquivo'] = arq; lista.append(r); time.sleep(7)
    except Exception as e:
        print('falhou', r['titulo'], e)
json.dump(lista, open(f'{grupo}.json', 'w'), ensure_ascii=False, indent=1)
print(grupo, len(lista))
