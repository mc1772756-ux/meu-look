import numpy as np, json, bpy
from mathutils import Vector
R='/home/user/charmorph-db/characters/reom/'
def carregar():
    bpy.ops.wm.open_mainfile(filepath=R+'char.blend')
    ob=bpy.data.objects['cm_reom']
    for o in list(bpy.data.objects):
        if o is not ob: bpy.data.objects.remove(o)
    return ob
def delta(n,base):
    p=R+'morphs/L2/'+n
    try: return np.load(p+'.npy')
    except Exception:
        z=np.load(p+'.npz'); d=np.zeros_like(base); d[z['idx']]=z['delta']; return d
def hull_per(pts):
    pts=sorted(set(map(tuple,np.round(pts,5)))); 
    if len(pts)<3: return 0
    cr=lambda o,a,b:(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
    def half(ps):
        h=[]
        for p in ps:
            while len(h)>=2 and cr(h[-2],h[-1],p)<=0: h.pop()
            h.append(p)
        return h
    lo=half(pts); up=half(pts[::-1]); h=lo[:-1]+up[:-1]
    return sum(np.hypot(h[i][0]-h[(i+1)%len(h)][0],h[i][1]-h[(i+1)%len(h)][1]) for i in range(len(h)))
def fatia(pos,tris,z,xmax=9):
    pts=[]
    for a,b,c in tris:
        for u,v in ((a,b),(b,c),(c,a)):
            za,zb=pos[u,2]-z,pos[v,2]-z
            if (za>0)==(zb>0) or za==zb: continue
            t=za/(za-zb); p=pos[u]+(pos[v]-pos[u])*t
            if abs(p[0])<=xmax: pts.append((p[0],p[1]))
    return pts
