"""Extrai amostras rotuladas: KAGL (fotos de produto) e Fashionpedia (peças vestidas, recortes)."""
import io, json, os, random
import pyarrow.parquet as pq
from PIL import Image
random.seed(7)
H='/tmp/ml/dados/hf'; OUT='/tmp/ml/dados'
amostras=[]
def salvar(img, conj, cls, nome, aceitos=None):
    p=os.path.join(OUT,conj,cls.replace('/','-')); os.makedirs(p,exist_ok=True)
    img=img.convert('RGB'); img.thumbnail((640,640)); f=os.path.join(p,nome+'.jpg'); img.save(f,quality=88)
    amostras.append({'conjunto':conj,'classe':cls,'aceitos':aceitos or [cls],'arquivo':f})
K={'Tshirts':'Camiseta','Shirts':'Camisa','Jeans':'Jeans','Trousers':'Calça','Shorts':'Shorts','Skirts':'Saia',
   'Dresses':'Vestido','Sweatshirts':'Moletom','Jackets':'Jaqueta','Sweaters':'Tricô','Casual Shoes':'Tênis',
   'Sports Shoes':'Tênis','Heels':'Salto','Flip Flops':'Sandália','Sandals':'Sandália','Handbags':'Bolsa',
   'Caps':'Chapéu/Boné','Flats':'Sapatilha','Track Pants':'Calça'}
t=pq.read_table(f'{H}/kagl0.parquet',columns=['category3','item_ID'])
por={}
for i,(c,iid) in enumerate(zip(t.column('category3').to_pylist(),t.column('item_ID').to_pylist())):
    if c in K: por.setdefault(K[c],[]).append(i)
esc={i:(cls,) for cls,ix in por.items() for i in random.sample(ix,min(12,len(ix)))}
img=pq.read_table(f'{H}/kagl0.parquet',columns=['image']).column('image')
for i,(cls,) in esc.items():
    salvar(Image.open(io.BytesIO(img[i].as_py()['bytes'])),'produtos',cls,f'k{i}')
# Fashionpedia: recortes das peças grandes em fotos de pessoas
F={0:('Camisa',['Camisa']),1:('Camiseta',['Camiseta','Moletom','Regata']),2:('Tricô',['Tricô','Moletom']),4:('Jaqueta',['Jaqueta','Blazer']),
   9:('Jaqueta',['Jaqueta','Blazer']),6:('Calça',['Calça','Jeans','Legging']),7:('Shorts',['Shorts']),8:('Saia',['Saia']),10:('Vestido',['Vestido']),
   13:('Óculos',['Óculos']),14:('Chapéu/Boné',['Chapéu/Boné']),24:('Bolsa',['Bolsa']),23:('Calçado',['Tênis','Sandália','Bota','Salto','Sapatilha'])}
t=pq.read_table(f'{H}/fpval.parquet',columns=['objects','width','height'])
cand={}
for i,(o,w,h) in enumerate(zip(t.column('objects').to_pylist(),t.column('width').to_pylist(),t.column('height').to_pylist())):
    for c,b,a in zip(o['category'],o['bbox'],o['area']):
        if c not in F: continue
        bw,bh=b[2]-b[0],b[3]-b[1]
        mn=60 if c in (13,23) else 150
        if min(bw,bh)<mn: continue
        cand.setdefault(c,[]).append((i,b))
img=pq.read_table(f'{H}/fpval.parquet',columns=['image']).column('image')
n={}
for c,lst in cand.items():
    for i,b in random.sample(lst,min(12 if c not in (4,9) else 6,len(lst))):
        cls,ac=F[c]; im=Image.open(io.BytesIO(img[i].as_py()['bytes']))
        pad=0.08; bw,bh=b[2]-b[0],b[3]-b[1]
        cr=im.crop((max(0,b[0]-pad*bw),max(0,b[1]-pad*bh),min(im.width,b[2]+pad*bw),min(im.height,b[3]+pad*bh)))
        salvar(cr,'vestidas',cls,f'f{i}_{c}_{int(b[0])}',ac)
json.dump(amostras,open(f'{OUT}/amostras_hf.json','w'),ensure_ascii=False,indent=0)
import collections; print(collections.Counter((a['conjunto'],a['classe']) for a in amostras))
