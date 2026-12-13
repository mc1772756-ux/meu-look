"""Roupa derivada da malha do corpo: corte limpo (interpolado) + casca deslocada pela normal.
Como a roupa nasce dos mesmos vértices do corpo, ela acompanha todo morph e não atravessa a pele."""
import bpy, bmesh
from mathutils import Vector
from mathutils.kdtree import KDTree

def _normais(co, polys):
    n=[Vector() for _ in co]
    for vs in polys:
        a,b,c=co[vs[0]],co[vs[1]],co[vs[2]]
        nn=(b-a).cross(c-a)
        for v in vs: n[v]+=nn
    return [x.normalized() if x.length>0 else Vector((0,-1,0)) for x in n]

def recorta(co, tris, f):
    """Mantém a parte de cada triângulo onde f>=0, interpolando a linha de corte. Devolve (pontos, origem, polígonos);
    origem[i] = (a,b,t): ponto = co[a]*(1-t)+co[b]*t."""
    pts=[]; orig=[]; idx={}
    def vert(a,b):
        if b is None or a==b:
            k=(a,a)
            if k not in idx: idx[k]=len(pts); pts.append(co[a]); orig.append((a,a,0.0))
            return idx[k]
        if a>b: a,b=b,a; swap=True
        else: swap=False
        k=(a,b)
        if k not in idx:
            fa,fb=f[a],f[b]; t=fa/(fa-fb)
            idx[k]=len(pts); pts.append(co[a]*(1-t)+co[b]*t); orig.append((a,b,t))
        return idx[k]
    polys=[]
    for tri in tris:
        poly=[]
        for j in range(3):
            a,b=tri[j],tri[(j+1)%3]
            fa,fb=f[a],f[b]
            if fa>=0: poly.append(vert(a,None))
            if (fa>=0)!=(fb>=0): poly.append(vert(a,b))
        if len(poly)>=3:
            for q in range(1,len(poly)-1): polys.append((poly[0],poly[q],poly[q+1]))
    return pts,orig,polys

def protuberancia(co, tris, nor, iters=4, k=1.5, teto=0.012):
    """Quanto cada vértice sai da superfície suavizada (mamilos, ossos): a roupa ganha folga extra nesses pontos."""
    viz=[set() for _ in co]
    for t in tris:
        for j in range(3): viz[t[j]].update((t[(j+1)%3],t[(j+2)%3]))
    sm=list(co)
    for _ in range(iters):
        sm=[(sum((sm[w] for w in viz[i]),Vector())/len(viz[i]) if viz[i] else sm[i])*0.8+sm[i]*0.2 for i in range(len(co))]
    pr=[max(0.0,(co[i]-sm[i]).dot(nor[i])) for i in range(len(co))]
    for _ in range(2):   # espalha um pouco
        pr=[max(pr[i],max((pr[w] for w in viz[i]),default=0)*0.7) for i in range(len(co))]
    return [min(teto,p*k) for p in pr]

def casca(nome, h, co0, nor0, tris, f, off=0.007, esp=0.0025, mat=None, extra=None):
    """Cria o objeto da roupa. Retorna (objeto, origem) para depois montar os morphs."""
    pts,orig,polys=recorta(co0,tris,f)
    # normal de cada ponto = interpolação das normais do corpo
    nrm=[]
    for (a,b,t) in orig: nrm.append((nor0[a]*(1-t)+nor0[b]*t).normalized())
    n=len(pts)
    ex=[0.0]*n
    if extra:
        for i,(a,b,t) in enumerate(orig): ex[i]=max(extra[a],extra[b]) if 0<t<1 else extra[a]
    ext=[pts[i]+nrm[i]*(off+ex[i]) for i in range(n)]
    interno=[pts[i]+nrm[i]*(off+ex[i]-esp) for i in range(n)]
    verts=ext+interno
    faces=[tuple(p) for p in polys]+[tuple(n+i for i in reversed(p)) for p in polys]
    # borda: arestas usadas por 1 só triângulo
    cont={}
    for p in polys:
        for j in range(3):
            a,b=p[j],p[(j+1)%3]; cont[(a,b)]=cont.get((a,b),0)+1
    for (a,b) in list(cont):
        if (b,a) not in cont:
            faces.append((a,b,n+b,n+a))  # parede da barra (espessura)
    me=bpy.data.meshes.new(nome); me.from_pydata([tuple(v) for v in verts],[],faces); me.update()
    for p in me.polygons: p.use_smooth=True
    ob=bpy.data.objects.new(nome,me); bpy.context.collection.objects.link(ob)
    if mat: me.materials.append(mat)
    return ob,orig+orig,n

def morphs(ob, orig2, corpo, chaves):
    """Shape keys da roupa: desloca cada ponto como o corpo (interpolando entre os 2 vértices de origem)."""
    basis=corpo.data.shape_keys.key_blocks[0]
    ob.shape_key_add(name='Basis')
    for ch in chaves:
        kb=corpo.data.shape_keys.key_blocks.get(ch)
        if kb is None: continue
        sk=ob.shape_key_add(name=ch); sk.value=0.0; sk.slider_min=0.0; sk.slider_max=1.0
        for i,(a,b,t) in enumerate(orig2):
            da=kb.data[a].co-basis.data[a].co; db=kb.data[b].co-basis.data[b].co
            d=da*(1-t)+db*t
            sk.data[i].co=ob.data.vertices[i].co+d*1.05
