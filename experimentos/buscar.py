import json, sys, time, urllib.request, urllib.parse, os
UA = {'User-Agent': 'provador-teste/1.0 (pesquisa de prova virtual)'}
def api(params):
    q = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode({**params, 'format': 'json'})
    for i in range(5):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(q, headers=UA), timeout=30))
        except Exception as e:
            time.sleep(3 * (i + 1))
    return {}
def buscar(termo, n=24):
    r = api({'action': 'query', 'generator': 'search', 'gsrsearch': f'filetype:bitmap {termo}', 'gsrnamespace': 6,
             'gsrlimit': n, 'prop': 'imageinfo', 'iiprop': 'url|size|extmetadata', 'iiurlwidth': 700})
    out = []
    for p in (r.get('query', {}).get('pages', {}) or {}).values():
        ii = p['imageinfo'][0]; lic = ii.get('extmetadata', {}).get('LicenseShortName', {}).get('value', '?')
        if ii['height'] > ii['width'] * 1.1:
            out.append({'titulo': p['title'], 'thumb': ii['thumburl'], 'licenca': lic, 'pagina': ii['descriptionurl']})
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
        urllib.request.urlretrieve(r['thumb'], arq) if False else open(arq, 'wb').write(urllib.request.urlopen(urllib.request.Request(r['thumb'], headers=UA), timeout=30).read())
        r['arquivo'] = arq; lista.append(r); time.sleep(1.5)
    except Exception as e:
        print('falhou', r['titulo'], e)
json.dump(lista, open(f'{grupo}.json', 'w'), ensure_ascii=False, indent=1)
print(grupo, len(lista))
