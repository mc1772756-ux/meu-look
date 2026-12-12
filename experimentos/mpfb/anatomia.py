"""Relevo anatômico (ossos e músculos de superfície) como shape key na malha base do MPFB2."""
import math
from mathutils import Vector

def _g(u):  # gaussiana
    return math.exp(-u*u)
def _s(x,a,b):  # smoothstep
    t=min(1,max(0,(x-a)/(b-a))); return t*t*(3-2*t)

def centro_junta(h, nome, coords):
    g=h.vertex_groups.get('joint-'+nome)
    if g is None: return None
    pts=[]
    for v in h.data.vertices:
        for gr in v.groups:
            if gr.group==g.index and gr.weight>0.5: pts.append(coords[v.index]); break
    if not pts: return None
    return sum(pts,Vector())/len(pts)

def aplicar(h, forca=1.0, nome='anatomia'):
    import bpy
    me=h.data
    kb=me.shape_keys.key_blocks
    co=[Vector(v.co) for v in me.vertices]
    for b in list(kb)[1:]:
        if b.mute or b.value==0: continue
        for i in range(len(co)): co[i]+=(b.data[i].co-kb[0].data[i].co)*b.value
    # normais: recalcula a partir dos triângulos com a forma atual
    nor=[Vector() for _ in co]
    for pl in me.polygons:
        vs=pl.vertices
        a,b2,c=co[vs[0]],co[vs[1]],co[vs[2]]
        nn=(b2-a).cross(c-a)
        for vi in vs: nor[vi]+=nn
    nor=[(v.normalized() if v.length>0 else Vector((0,-1,0))) for v in nor]
    gi=h.vertex_groups['body'].index
    corpo=[i for i,v in enumerate(h.data.vertices) if any(g.group==gi for g in v.groups)]
    zs=[co[i].z for i in corpo]; zmin,zmax=min(zs),max(zs); H=zmax-zmin; k=H/1.65
    J=lambda n: centro_junta(h,n,co)
    d=[Vector() for _ in co]
    FRENTE=Vector((0,-1,0)); COSTAS=Vector((0,1,0))
    def add(i,amp,w): d[i]+=nor[i]*(amp*w*forca*k)
    for s,lado in ((1,'l'),(-1,'r')):
        sh,el,ha=J(f'{lado}-shoulder'),J(f'{lado}-elbow'),J(f'{lado}-hand')
        ul,kn,an=J(f'{lado}-upper-leg'),J(f'{lado}-knee'),J(f'{lado}-ankle')
        cl=J(f'{lado}-clavicle'); ne=J('neck')
        if None in (sh,el,ha,ul,kn,an): continue
        # sentido: junta 'l' fica em x>0? usa o sinal real
        sx=1 if sh.x>0 else -1
        for i in corpo:
            p=co[i]; n=nor[i]
            if (p.x*sx)<-0.02 and abs(p.x)>0.0: continue  # só o lado deste membro/tronco
            # ---- braço: eixo ombro->cotovelo
            ax=el-sh; L=ax.length; u=ax/L; t=(p-sh).dot(u)/L
            if 0<t<1.05 and (p-(sh+u*(t*L))).length<0.09:
                out=Vector((sx,0,0))
                add(i,0.0065,_g((t-0.45)/0.22)*_s(n.dot(FRENTE),0.25,0.75))          # bíceps
                add(i,0.0070,_g((t-0.50)/0.25)*_s(n.dot(COSTAS),0.25,0.75))          # tríceps
                add(i,0.0060,_g((t-0.15)/0.16)*_s(n.dot(out),0.2,0.7))               # deltoide
                add(i,-0.0035,_g((t-0.42)/0.30)*_g(((p-(sh+u*(t*L))).dot(out)-0.0)/0.02)*_s(n.dot(out),0.5,0.9)*0.0)  # reservado
            # ---- antebraço: cotovelo->mão
            ax2=ha-el; L2=ax2.length; u2=ax2/L2; t2=(p-el).dot(u2)/L2
            if -0.1<t2<1.0 and (p-(el+u2*(t2*L2))).length<0.07:
                add(i,-0.0075,_g((t2-0.05)/0.10)*_s(n.dot(FRENTE),0.3,0.8))          # fossa cubital
                add(i,0.0055,_g((t2-0.22)/0.16)*_s(n.dot(Vector((sx,0,0))),0.1,0.6)) # braquiorradial
                add(i,0.0045,_g((t2-0.28)/0.20)*_s(n.dot(FRENTE),0.3,0.8))           # flexores
                add(i,0.0050,_g((t2-0.0)/0.07)*_s(n.dot(COSTAS),0.4,0.9))            # olécrano
            # ---- coxa: quadril->joelho
            ax3=kn-ul; L3=ax3.length; u3=ax3/L3; t3=(p-ul).dot(u3)/L3
            r3=(p-(ul+u3*(t3*L3))).length
            if 0.05<t3<1.05 and r3<0.14:
                add(i,0.0075,_g((t3-0.45)/0.25)*_s(n.dot(FRENTE+Vector((sx,0,0))*0.8),0.3,0.8))   # vasto lateral/reto
                add(i,0.0085,_g((t3-0.86)/0.10)*_s(n.dot(FRENTE+Vector((-sx,0,0))*0.9),0.3,0.8))  # vasto medial (gota)
                add(i,0.0050,_g((t3-0.5)/0.28)*_s(n.dot(COSTAS),0.3,0.8))                         # isquiotibiais
                add(i,0.0040,_g((t3-1.02)/0.05)*_s(n.dot(FRENTE),0.5,0.9))                        # patela
            # ---- perna: joelho->tornozelo
            ax4=an-kn; L4=ax4.length; u4=ax4/L4; t4=(p-kn).dot(u4)/L4
            r4=(p-(kn+u4*(t4*L4))).length
            if -0.05<t4<1.05 and r4<0.1:
                add(i,0.0120,_g((t4-0.22)/0.15)*_s(n.dot(COSTAS+Vector((-sx,0,0))*0.9),0.25,0.75))  # gastrocnêmio medial
                add(i,0.0095,_g((t4-0.22)/0.15)*_s(n.dot(COSTAS+Vector((sx,0,0))*0.9),0.25,0.75))   # gastrocnêmio lateral
                add(i,0.0030,_g((t4-0.45)/0.30)*_s(n.dot(FRENTE),0.55,0.95))                        # crista da tíbia
                add(i,0.0065,_g((t4-1.0)/0.06)*_s(n.dot(Vector((-sx,0,0))),0.3,0.8))                # maléolo medial
                add(i,0.0055,_g((t4-1.02)/0.06)*_s(n.dot(Vector((sx,0,0))),0.3,0.8))                # maléolo lateral
            # ---- tronco
            if abs(p.x)<0.24:
                zf=(p.z-zmin)/H
                if n.dot(FRENTE)>0.3:
                    f=_s(n.dot(FRENTE),0.3,0.8)
                    # clavículas
                    if cl is not None and ne is not None:
                        a=Vector((0,ne.y,ne.z-0.02)); b=sh
                        ab=b-a; tt=max(0,min(1,(p-a).dot(ab)/ab.length_squared)); q=a+ab*tt
                        add(i,0.0045,_g((p-q).length/0.012)*f)
                        add(i,-0.0035,_g((p-(q+Vector((0,0,0.03)))).length/0.016)*f)  # fossa supraclavicular
                    # abdômen: reto abdominal (2 colunas, 3 interseções), linha alba
                    if 0.55<zf<0.68:
                        cx=abs(p.x)
                        col=_g((cx-0.045)/0.030)
                        inter=0
                        for zz in (0.585,0.615,0.645): inter+=_g((zf-zz)/0.006)
                        add(i,0.0030,col*(1-0.8*min(1,inter))*_g((zf-0.62)/0.07)*f)
                        add(i,-0.0030,_g(cx/0.006)*_g((zf-0.62)/0.08)*f)
                    # crista ilíaca / EIAS
                    add(i,0.0035,_g((abs(p.x)-0.115)/0.025)*_g((zf-0.535)/0.020)*f)
                    # costelas laterais (leve)
                    if 0.62<zf<0.72 and abs(p.x)>0.10:
                        add(i,0.0015,(0.5+0.5*math.cos((zf)*2*math.pi/0.022))*_g((zf-0.67)/0.05)*_s(abs(n.x),0.5,0.9))
                if n.dot(COSTAS)>0.3:
                    f=_s(n.dot(COSTAS),0.3,0.8)
                    add(i,-0.0035,_g(p.x/0.008)*_g((zf-0.68)/0.20)*f)                               # sulco da coluna
                    add(i,0.0045,_g((abs(p.x)-0.09)/0.03)*_g((zf-0.76)/0.025)*f)                    # espinha da escápula
                    add(i,0.0050,_g((abs(p.x)-0.07)/0.05)*_g((zf-0.66)/0.07)*f)                     # eretores/dorsal
                    add(i,0.0045,_g((abs(p.x)-0.07)/0.03)*_g((zf-0.535)/0.014)*f)                    # covinhas/sacro
    key=h.shape_key_add(name=nome,from_mix=False)
    base=h.data.shape_keys.key_blocks[0]
    for i in range(len(co)):
        key.data[i].co=base.data[i].co+d[i]
    key.value=1.0
    return key
