"""Monta o painel pessoa · roupa · resultado a partir de um testes.json.
Uso: python3 painel.py testes.json painel.jpg
testes.json: [{"id": "t01", "pessoa": "p01", "roupa": "v01", "saida": "r01", "nota": "texto curto"}, ...]
As imagens são lidas de VTO_DIR (<pessoa>.png, <roupa>.png, <saida>_final.png)."""
import json, sys, os
from PIL import Image, ImageDraw

D = os.environ.get('VTO_DIR', '/tmp/vto').rstrip('/') + '/'
testes = json.load(open(sys.argv[1])); saida = sys.argv[2]
W, H, TOPO = 300, 400, 46
fol = Image.new('RGB', (3 * W, len(testes) * (H + TOPO)), 'white'); d = ImageDraw.Draw(fol)
for i, t in enumerate(testes):
    y = i * (H + TOPO)
    d.text((6, y + 4), f"{t['id']}  {t.get('nota', '')}"[:150], fill='black')
    for j, arq in enumerate((t['pessoa'] + '.png', t['roupa'] + '.png', t['saida'] + '_final.png')):
        try:
            im = Image.open(D + arq).convert('RGB'); im.thumbnail((W - 6, H - 6))
            fol.paste(im, (j * W + 3, y + TOPO))
        except OSError:  # inclui arquivo ausente e imagem corrompida
            d.text((j * W + 10, y + TOPO + 10), 'sem imagem (falhou)', fill='red')
fol.save(saida, quality=88)
print(saida, fol.size)
