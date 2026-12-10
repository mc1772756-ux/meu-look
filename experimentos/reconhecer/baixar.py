"""Baixa fotos reais de peças do Openverse (miniaturas via api.openverse.org) por classe."""
import json, os, sys, time, urllib.parse, urllib.request

CLASSES = {
    'Camiseta': ['t-shirt hanger', 't-shirt flat lay', 'tshirt'],
    'Camisa': ['button shirt hanger', 'dress shirt', 'blouse shirt'],
    'Regata': ['tank top', 'sleeveless top'],
    'Moletom': ['hoodie', 'sweatshirt'],
    'Jaqueta': ['jacket', 'denim jacket', 'leather jacket'],
    'Blazer': ['blazer'],
    'Calça': ['trousers', 'pants clothing'],
    'Jeans': ['jeans', 'denim jeans'],
    'Shorts': ['shorts clothing', 'denim shorts'],
    'Saia': ['skirt', 'miniskirt'],
    'Vestido': ['dress hanger', 'summer dress', 'dress clothing'],
    'Biquíni': ['bikini swimsuit product'],
    'Maiô': ['one-piece swimsuit'],
    'Tênis': ['sneakers', 'running shoes'],
    'Sandália': ['sandals'],
    'Bota': ['boots', 'ankle boots'],
    'Salto': ['high heels shoes', 'pumps shoes'],
    'Bolsa': ['handbag', 'purse bag'],
    'Chapéu/Boné': ['hat', 'baseball cap'],
    'Óculos': ['sunglasses'],
}
POR_CLASSE = int(sys.argv[1]) if len(sys.argv) > 1 else 14
dest = '/tmp/ml/dados/fotos'
os.makedirs(dest, exist_ok=True)
meta = json.load(open('/tmp/ml/dados/meta.json')) if os.path.exists('/tmp/ml/dados/meta.json') else {}

def get(url):
    for t in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'meu-look-testes/1.0'})
            return urllib.request.urlopen(req, timeout=30).read()
        except Exception as e:
            print('  erro', e, file=sys.stderr); time.sleep(3 * (t + 1))
    return None

for cls, qs in CLASSES.items():
    feitos = [k for k, v in meta.items() if v['classe'] == cls]
    if len(feitos) >= POR_CLASSE: continue
    for q in qs:
        if len(feitos) >= POR_CLASSE: break
        r = get('https://api.openverse.org/v1/images/?' + urllib.parse.urlencode({'q': q, 'page_size': 20, 'mature': 'false'}))
        if not r: continue
        for it in json.loads(r)['results']:
            if len(feitos) >= POR_CLASSE: break
            if it['id'] in meta: continue
            b = get(f"https://api.openverse.org/v1/images/{it['id']}/thumb/?full_size=true")
            if not b or len(b) < 5000: continue
            nome = f"{len(feitos):02d}_{it['id'][:8]}.jpg"
            pasta = os.path.join(dest, cls.replace('/', '-'))
            os.makedirs(pasta, exist_ok=True)
            open(os.path.join(pasta, nome), 'wb').write(b)
            meta[it['id']] = {'classe': cls, 'arquivo': f"{cls.replace('/', '-')}/{nome}", 'titulo': it['title'],
                              'licenca': it['license'], 'autor': it.get('creator'), 'fonte': it.get('foreign_landing_url')}
            feitos.append(it['id'])
            time.sleep(0.3)
        json.dump(meta, open('/tmp/ml/dados/meta.json', 'w'), ensure_ascii=False, indent=1)
    print(cls, len(feitos), flush=True)
