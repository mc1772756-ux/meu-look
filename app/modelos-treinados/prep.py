import json,sys,numpy as np
from PIL import Image
from pycocotools import mask as M
ann,imgdir,out=sys.argv[1:4]
W,H=160,224
d=json.load(open(ann))
cats={c['id']:c['name'] for c in d['categories']}
print([ (i,n) for i,n in cats.items() if 'sleeve' in n or 'neck' in n or 'collar' in n])
up={0,1,2,3,4,5,9,10,11,12}; low={6,7,8}
sleeve={i for i,n in cats.items() if n=='sleeve'}
by={}
for a in d['annotations']: by.setdefault(a['image_id'],[]).append(a)
X=[];Y=[]
import os
for im in d['images']:
    p=f"{imgdir}/{im['file_name']}"
    if not os.path.exists(p): continue
    m=np.zeros((im['height'],im['width']),np.uint8)
    for a in sorted(by.get(im['id'],[]),key=lambda a:-a['area']):
        c=a['category_id']; v=1 if (c in up or c in sleeve) else 2 if c in low else 0
        if not v: continue
        s=a['segmentation']
        if isinstance(s,list): rle=M.merge(M.frPyObjects(s,im['height'],im['width']))
        elif isinstance(s['counts'],list): rle=M.frPyObjects(s,im['height'],im['width'])
        else: rle=s
        m[M.decode(rle)>0]=v
    X.append(np.asarray(Image.open(p).convert('RGB').resize((W,H),Image.BILINEAR)))
    Y.append(np.asarray(Image.fromarray(m).resize((W,H),Image.NEAREST)))
np.savez_compressed(out,X=np.stack(X),Y=np.stack(Y)); print(len(X),np.bincount(np.stack(Y).ravel()))
