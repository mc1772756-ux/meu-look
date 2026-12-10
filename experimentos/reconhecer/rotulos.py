"""Gera app/public/modelos/rotulos-siglip.json: um vetor de texto por tipo de peça do app.

O app compara o vetor da foto (modelo de visão, no aparelho) com estes vetores. Os vetores de
texto são calculados aqui, uma vez, para o app não precisar baixar o modelo de texto.

Uso: python3 rotulos.py <pasta com text_model.onnx e tokenizer.json do Marqo/marqo-fashionSigLIP>
"""
import base64, json, os, sys
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

MODELO = 'Marqo/marqo-fashionSigLIP'
REVISAO = 'c56244cc94f92419e8369fa71efdaf403b124ce8'
# grupo, tipo do app → descrições em inglês (o modelo foi treinado em inglês)
TIPOS = [
    ('Parte de cima', 'Camiseta', ['a t-shirt', 'a short sleeve tee shirt']),
    ('Parte de cima', 'Blusa', ["a women's blouse top"]),
    ('Parte de cima', 'Camisa', ['a button-up shirt', 'a collared dress shirt']),
    ('Parte de cima', 'Regata', ['a tank top', 'a sleeveless top', 'a camisole']),
    ('Parte de cima', 'Cropped', ['a crop top']),
    ('Parte de cima', 'Tricô', ['a knit sweater', 'a pullover sweater']),
    ('Parte de cima', 'Body', ['a bodysuit']),
    ('Casacos', 'Jaqueta', ['a jacket', 'a denim jacket', 'a leather jacket']),
    ('Casacos', 'Casaco', ['a long overcoat', 'a wool coat']),
    ('Casacos', 'Blazer', ['a blazer', 'a suit jacket']),
    ('Casacos', 'Cardigã', ['a cardigan']),
    ('Casacos', 'Moletom', ['a hoodie', 'a sweatshirt']),
    ('Casacos', 'Colete', ['a vest', 'a waistcoat']),
    ('Parte de baixo', 'Calça', ['trousers', 'pants', 'chino pants']),
    ('Parte de baixo', 'Jeans', ['jeans', 'denim jeans']),
    ('Parte de baixo', 'Legging', ['leggings', 'yoga pants']),
    ('Parte de baixo', 'Shorts', ['shorts', 'denim shorts']),
    ('Parte de baixo', 'Bermuda', ['bermuda shorts']),
    ('Parte de baixo', 'Saia', ['a skirt', 'a mini skirt', 'a long skirt']),
    ('Peça inteira', 'Vestido', ['a dress', 'a summer dress', 'an evening gown']),
    ('Peça inteira', 'Macacão', ['a jumpsuit']),
    ('Peça inteira', 'Jardineira', ['overalls', 'dungarees']),
    ('Peça inteira', 'Conjunto', ['a matching two-piece outfit set']),
    ('Moda praia', 'Biquíni', ['a bikini', 'a two-piece swimsuit']),
    ('Moda praia', 'Maiô', ['a one-piece swimsuit', 'a swimsuit']),
    ('Moda praia', 'Saída de praia', ['a beach cover-up', 'a kaftan']),
    ('Calçados', 'Tênis', ['sneakers', 'running shoes']),
    ('Calçados', 'Sandália', ['sandals']),
    ('Calçados', 'Salto', ['high heels', 'pumps']),
    ('Calçados', 'Bota', ['boots', 'ankle boots']),
    ('Calçados', 'Sapatilha', ['ballet flats', 'flat shoes']),
    ('Calçados', 'Chinelo', ['flip flops']),
    ('Acessórios', 'Bolsa', ['a handbag', 'a purse', 'a backpack']),
    ('Acessórios', 'Cinto', ['a belt']),
    ('Acessórios', 'Chapéu/Boné', ['a hat', 'a baseball cap']),
    ('Acessórios', 'Óculos', ['sunglasses', 'eyeglasses']),
    ('Acessórios', 'Bijuteria', ['a necklace', 'earrings', 'a bracelet']),
    ('Acessórios', 'Lenço', ['a scarf']),
    ('Acessórios', 'Relógio', ['a wristwatch']),
]
MOLDES = ['a photo of {}', '{}', 'a product photo of {}, clothing']

def vetores(pasta):
    txt = ort.InferenceSession(os.path.join(pasta, 'text_model.onnx'))
    tok = Tokenizer.from_file(os.path.join(pasta, 'tokenizer.json'))
    tok.no_padding(); tok.no_truncation()
    r = []
    for _, _, frases in TIPOS:
        vs = []
        for f in frases:
            for m in MOLDES:
                ids = tok.encode(m.format(f)).ids[:64]
                ids = ids + [1] * (64 - len(ids))  # SigLIP: completa até 64 com </s>
                e = txt.run(None, {'input_ids': np.array([ids], np.int64)})[0][0]
                vs.append(e / np.linalg.norm(e))
        m = np.mean(vs, 0)
        r.append(m / np.linalg.norm(m))
    return np.stack(r).astype(np.float32)

if __name__ == '__main__':
    v = vetores(sys.argv[1])
    saida = os.path.join(os.path.dirname(__file__), '../../app/public/modelos/rotulos-siglip.json')
    os.makedirs(os.path.dirname(saida), exist_ok=True)
    json.dump({'modelo': MODELO, 'revisao': REVISAO, 'dim': int(v.shape[1]),
               'tipos': [{'grupo': g, 'tipo': t} for g, t, _ in TIPOS],
               'vetores': base64.b64encode(v.tobytes()).decode()}, open(saida, 'w'), ensure_ascii=False)
    print(saida, v.shape)
