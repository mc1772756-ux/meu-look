"""Compara modelos de reconhecimento de peças nas fotos reais baixadas."""
import json, os, sys, time
import numpy as np
from PIL import Image
import onnxruntime as ort
from tokenizers import Tokenizer

M = '/tmp/ml/modelos'
FOTOS = '/tmp/ml/dados/fotos'
meta = json.load(open('/tmp/ml/dados/meta.json'))
excluir = set(json.load(open('/tmp/ml/dados/excluir.json'))) if os.path.exists('/tmp/ml/dados/excluir.json') else set()

GRUPO = {
    'Camiseta': 'Parte de cima', 'Camisa': 'Parte de cima', 'Regata': 'Parte de cima',
    'Moletom': 'Casacos', 'Jaqueta': 'Casacos', 'Blazer': 'Casacos',
    'Calça': 'Parte de baixo', 'Jeans': 'Parte de baixo', 'Shorts': 'Parte de baixo', 'Saia': 'Parte de baixo',
    'Vestido': 'Peça inteira', 'Biquíni': 'Moda praia', 'Maiô': 'Moda praia',
    'Tênis': 'Calçados', 'Sandália': 'Calçados', 'Bota': 'Calçados', 'Salto': 'Calçados',
    'Bolsa': 'Acessórios', 'Chapéu/Boné': 'Acessórios', 'Óculos': 'Acessórios',
    'Tricô': 'Parte de cima', 'Sapatilha': 'Calçados', 'Legging': 'Parte de baixo', 'Calçado': 'Calçados',
}
# descrições em inglês (os modelos foram treinados em inglês)
PROMPTS = {
    'Camiseta': ['a t-shirt', 'a short sleeve tee shirt'],
    'Camisa': ['a button-up shirt', 'a collared dress shirt', 'a blouse'],
    'Regata': ['a tank top', 'a sleeveless top', 'a camisole'],
    'Moletom': ['a hoodie', 'a sweatshirt'],
    'Jaqueta': ['a jacket', 'a coat', 'a denim jacket', 'a leather jacket'],
    'Blazer': ['a blazer', 'a suit jacket'],
    'Calça': ['trousers', 'pants', 'chino pants'],
    'Jeans': ['jeans', 'denim jeans'],
    'Shorts': ['shorts', 'denim shorts'],
    'Saia': ['a skirt', 'a mini skirt', 'a long skirt'],
    'Vestido': ['a dress', 'a summer dress', 'an evening gown'],
    'Biquíni': ['a bikini', 'a two-piece swimsuit'],
    'Maiô': ['a one-piece swimsuit', 'a swimsuit'],
    'Tênis': ['sneakers', 'running shoes'],
    'Sandália': ['sandals', 'flip flops'],
    'Bota': ['boots', 'ankle boots'],
    'Salto': ['high heels', 'pumps', 'high heeled sandals', 'stiletto heels'],
    'Bolsa': ['a handbag', 'a purse', 'a backpack'],
    'Chapéu/Boné': ['a hat', 'a baseball cap'],
    'Óculos': ['sunglasses', 'eyeglasses'],
    'Tricô': ['a knit sweater', 'a pullover sweater'],
    'Sapatilha': ['ballet flats', 'flat shoes', 'loafers'],
    'Legging': ['leggings', 'yoga pants'],
}
EXTRAS = {
    'Blusa': ['a women\'s blouse top'], 'Cropped': ['a crop top'], 'Body': ['a bodysuit'],
    'Casaco': ['a long overcoat', 'a wool coat'], 'Cardigã': ['a cardigan'], 'Colete': ['a vest', 'a waistcoat'],
    'Bermuda': ['bermuda shorts'], 'Macacão': ['a jumpsuit'], 'Jardineira': ['overalls', 'dungarees'],
    'Saída de praia': ['a beach cover-up', 'a kaftan'], 'Chinelo': ['flip flops'], 'Cinto': ['a belt'],
    'Bijuteria': ['a necklace', 'earrings', 'a bracelet'], 'Lenço': ['a scarf'], 'Relógio': ['a wristwatch'],
}
GRUPO.update({'Blusa': 'Parte de cima', 'Cropped': 'Parte de cima', 'Body': 'Parte de cima', 'Casaco': 'Casacos',
    'Cardigã': 'Casacos', 'Colete': 'Casacos', 'Bermuda': 'Parte de baixo', 'Macacão': 'Peça inteira',
    'Jardineira': 'Peça inteira', 'Saída de praia': 'Moda praia', 'Chinelo': 'Calçados', 'Cinto': 'Acessórios',
    'Bijuteria': 'Acessórios', 'Lenço': 'Acessórios', 'Relógio': 'Acessórios'})
if os.environ.get('TODOS'):
    PROMPTS.update(EXTRAS); PROMPTS['Sandália'] = ['sandals']; PROMPTS['Camisa'] = ['a button-up shirt', 'a collared dress shirt']
TEMPLATES = ['a photo of {}', '{}', 'a product photo of {}, clothing']
CLASSES = list(PROMPTS)

# rótulos do ImageNet → classes do app (o resto conta como "outro")
IMAGENET = {
    'jersey': 'Camiseta', 'sweatshirt': 'Moletom', 'trench coat': 'Jaqueta', 'fur coat': 'Jaqueta',
    'lab coat': 'Jaqueta', 'suit': 'Blazer', 'jean': 'Jeans', 'swimming trunks': 'Shorts',
    'miniskirt': 'Saia', 'overskirt': 'Saia', 'hoopskirt': 'Saia', 'gown': 'Vestido',
    'bikini': 'Biquíni', 'brassiere': 'Biquíni', 'maillot': 'Maiô', 'tank suit': 'Maiô',
    'running shoe': 'Tênis', 'sandal': 'Sandália', 'cowboy boot': 'Bota', 'clog': 'Salto', 'Loafer': 'Salto',
    'purse': 'Bolsa', 'mailbag': 'Bolsa', 'backpack': 'Bolsa', 'wallet': 'Bolsa',
    'cowboy hat': 'Chapéu/Boné', 'sombrero': 'Chapéu/Boné', 'bonnet': 'Chapéu/Boné',
    'sunglasses': 'Óculos', 'sunglass': 'Óculos', 'cardigan': 'Tricô', 'poncho': 'Jaqueta',
}

SINONIMOS = {'Camisa': ['Blusa'], 'Sandália': ['Chinelo'], 'Jaqueta': ['Casaco'], 'Tricô': ['Cardigã'], 'Shorts': ['Bermuda'],
             'Camiseta': ['Cropped'] }
def fotos():
    am = json.load(open('/tmp/ml/dados/amostras.json'))
    if os.environ.get('TODOS'):
        for a in am:
            a['aceitos'] = a['aceitos'] + [s for c in a['aceitos'] for s in SINONIMOS.get(c, [])]
    return am

def prep(img, cfg):
    img = img.convert('RGB')
    if 'shortest_edge' in cfg['size']:
        s = cfg['size']['shortest_edge']; w, h = img.size; k = s / min(w, h)
        img = img.resize((max(s, round(w * k)), max(s, round(h * k))), Image.BICUBIC)
        c = cfg['crop_size']['height']; w, h = img.size
        l, t = (w - c) // 2, (h - c) // 2
        img = img.crop((l, t, l + c, t + c))
    else:
        img = img.resize((cfg['size']['width'], cfg['size']['height']), Image.BICUBIC)
    a = np.asarray(img, dtype=np.float32) / 255.0
    if cfg.get('do_normalize'):
        a = (a - np.array(cfg['image_mean'], np.float32)) / np.array(cfg['image_std'], np.float32)
    return a.transpose(2, 0, 1)[None]

class Clip:
    def __init__(self, pasta, ctx):
        pasta, _, vf = pasta.partition(':')
        vf = vf or 'vision_model_quantized'
        d = os.path.join(M, pasta)
        self.nome = pasta + ':' + vf
        self.cfg = json.load(open(os.path.join(d, 'preprocessor_config.json')))
        self.vis = ort.InferenceSession(os.path.join(d, vf + '.onnx'))
        self.fp16 = self.vis.get_inputs()[0].type == 'tensor(float16)'
        tf = 'text_model.onnx' if os.path.exists(os.path.join(d, 'text_model.onnx')) else 'text_model_quantized.onnx'
        txt = ort.InferenceSession(os.path.join(d, tf))
        tok = Tokenizer.from_file(os.path.join(d, 'tokenizer.json'))
        tok.no_padding(); tok.no_truncation()
        siglip = 'SigLIP' in pasta
        L = 64 if siglip else 77
        emb = []
        for c in CLASSES:
            vs = []
            for p in PROMPTS[c]:
                for t in TEMPLATES:
                    ids = tok.encode(t.format(p)).ids[:L]
                    pad = 1 if siglip else 0
                    ids = ids + [pad] * (L - len(ids))
                    e = txt.run(None, {'input_ids': np.array([ids], np.int64)})[0][0]
                    vs.append(e / np.linalg.norm(e))
            m = np.mean(vs, 0); emb.append(m / np.linalg.norm(m))
        self.txt = np.stack(emb)
        self.tamanho = os.path.getsize(os.path.join(d, vf + '.onnx'))

    def __call__(self, img):
        x = prep(img, self.cfg)
        if self.fp16: x = x.astype(np.float16)
        e = self.vis.run(None, {'pixel_values': x})[0][0].astype(np.float32)
        e = e / np.linalg.norm(e)
        return self.txt @ e

class EffNet:
    def __init__(self, arq):
        import mediapipe as mp
        from mediapipe.tasks.python import vision, BaseOptions
        self.mp = mp
        self.nome = arq
        self.c = vision.ImageClassifier.create_from_options(vision.ImageClassifierOptions(
            base_options=BaseOptions(model_asset_path=os.path.join(M, arq)), max_results=1000))
        self.tamanho = os.path.getsize(os.path.join(M, arq))

    def __call__(self, img):
        a = np.ascontiguousarray(np.asarray(img.convert('RGB')))
        r = self.c.classify(self.mp.Image(image_format=self.mp.ImageFormat.SRGB, data=a))
        s = np.zeros(len(CLASSES)) - 1
        for cat in r.classifications[0].categories:
            c = IMAGENET.get(cat.category_name)
            if c: s[CLASSES.index(c)] = max(s[CLASSES.index(c)], 0) + cat.score
        return s

def avaliar(mod, lista):
    tempos = []; erros = []; preds = []
    por = {}
    for a in lista:
        cls, ac, p = a['classe'], a['aceitos'], a['arquivo']
        img = Image.open(p)
        t0 = time.perf_counter(); s = mod(img); tempos.append(time.perf_counter() - t0)
        ordem = np.argsort(-s); pred = CLASSES[ordem[0]]
        ok = pred in ac; okG = GRUPO[pred] == GRUPO[ac[0]]; ok3 = any(CLASSES[i] in ac for i in ordem[:3])
        e = sorted(np.exp(s * 100 - (s * 100).max()))[::-1]
        preds.append({'arquivo': p, 'conjunto': a['conjunto'], 'classe': cls, 'pred': pred, 'ok': ok, 'okG': okG, 'ok3': ok3,
                      'margem': float(s[ordem[0]] - s[ordem[1]])})
        k = (a['conjunto'], cls); por.setdefault(k, [0, 0]); por[k][1] += 1; por[k][0] += ok
        if not ok: erros.append((p, cls, pred))
    n = len(lista)
    def taxa(chave, conj=None):
        v = [x[chave] for x in preds if conj is None or x['conjunto'] == conj]; return sum(v) / len(v)
    r = {'modelo': mod.nome, 'n': n, 'ms': 1000 * float(np.median(tempos[1:])), 'MB': mod.tamanho / 1e6, 'preds': preds}
    for conj in [None, 'produtos', 'vestidas', 'caseiras']:
        r[conj or 'todas'] = {k: taxa(k, conj) for k in ('ok', 'okG', 'ok3')}
    r['por_classe'] = {f'{a}/{b}': f'{x}/{y}' for (a, b), (x, y) in sorted(por.items())}
    return r

if __name__ == '__main__':
    lista = fotos()
    print('fotos:', len(lista), flush=True)
    quais = sys.argv[1:] or ['effnet_lite0.tflite', 'effnet_lite2.tflite', 'Xenova_mobileclip_s0',
                             'Marqo_marqo-fashionCLIP', 'Marqo_marqo-fashionSigLIP', 'Xenova_clip-vit-base-patch32']
    res = []
    for q in quais:
        mod = EffNet(q) if q.endswith('.tflite') else Clip(q, None)
        r = avaliar(mod, lista); res.append(r)
        lin = '  '.join(f"{c}: tipo {r[c]['ok']:.0%} gaveta {r[c]['okG']:.0%} top3 {r[c]['ok3']:.0%}" for c in ['todas', 'produtos', 'vestidas', 'caseiras'])
        print(f"{r['modelo']:30s} {r['ms']:.0f} ms {r['MB']:.0f} MB | {lin}", flush=True)
    json.dump(res, open('/tmp/ml/dados/resultados_' + str(len(quais)) + '_' + quais[0].replace('/', '_').replace(':', '_') + '.json', 'w'), ensure_ascii=False, indent=1)
