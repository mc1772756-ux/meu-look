import os, sys
from PIL import Image, ImageDraw
base='/tmp/ml/dados/fotos'; out='/tmp/ml/dados/folhas'; os.makedirs(out, exist_ok=True)
for cls in sorted(os.listdir(base)):
    fs=sorted(os.listdir(os.path.join(base,cls)))
    W=7; T=180; im=Image.new('RGB',(W*T,((len(fs)+W-1)//W)*T),'white'); d=ImageDraw.Draw(im)
    for i,f in enumerate(fs):
        a=Image.open(os.path.join(base,cls,f)).convert('RGB'); a.thumbnail((T-4,T-16))
        x,y=(i%W)*T,(i//W)*T; im.paste(a,(x+2,y+14)); d.text((x+3,y+1),f[:11],fill='red')
    im.save(os.path.join(out,cls+'.jpg'),quality=80)
