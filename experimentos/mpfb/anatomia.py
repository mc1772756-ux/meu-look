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

    # ---------------- pescoço em camadas: laringe, traqueia, esternocleidomastoideo, trapézio, vértebra C7 ----------------
    ne=J('neck'); he=J('head')
    if ne is not None and he is not None:
        zn=ne.z; zh=he.z
        z0=zn-0.055               # fúrcula esternal
        def seg(p,a,b):
            ab=b-a; t=max(0,min(1,(p-a).dot(ab)/ab.length_squared)); return (p-(a+ab*t)).length,t
        GP=2.2
        pesc=[]
        def addn(i,amp,w):
            add(i,amp*GP,w*_s(zn+0.055-co[i].z,0,0.014))   # some antes do queixo
            if i not in pesc: pesc.append(i)
        yf=ne.y-0.060             # frente do pescoço (aprox.)
        for i in corpo:
            p=co[i]; n=nor[i]
            if p.z<z0-0.03 or p.z>zh-0.03 or abs(p.x)>0.19: continue
            zf2=p.z
            fr=_s(n.dot(FRENTE),0.2,0.7); bk=_s(n.dot(COSTAS),0.2,0.7)
            ax=abs(p.x)
            if ax<0.075 and p.y<ne.y+0.01 and zf2>z0-0.01:
                addn(i,0.0042,_g(p.x/0.011)*_g((zf2-(zn+0.022))/0.015)*fr)             # cartilagem tireoide (pomo de adão)
                addn(i,0.0018,_g(p.x/0.008)*_g((zf2-(zn+0.003))/0.007)*fr)             # cricoide
                addn(i,0.0020,_g(p.x/0.0085)*_s(zn-zf2,-0.012,0.010)*_s(zf2,z0,z0+0.012)*fr
                    *(0.7+0.3*math.cos((zf2-zn)*2*math.pi/0.0105)))                   # traqueia com anéis
                addn(i,0.0028,_g(p.x/0.026)*_g((zf2-(zn+0.044))/0.007)*fr)             # osso hioide
                addn(i,-0.0045,_g(p.x/0.013)*_g((zf2-(z0+0.004))/0.008)*fr)            # fúrcula esternal
            for lado in (1,-1):
                if p.x*lado<0: continue
                A=Vector((lado*0.058,ne.y+0.022,zn+0.075))      # mastoide
                Bs=Vector((lado*0.014,yf+0.012,z0+0.004))       # manúbrio
                Bc=Vector((lado*0.046,yf+0.018,z0+0.008))       # extremo medial da clavícula
                for B,amp in ((Bs,0.0050),(Bc,0.0036)):
                    dist,t=seg(p,A,B)
                    w=_g(dist/0.0105)*_s(n.dot(Vector((0,-0.6,0))+Vector((lado,0,0))*0.8)+0.2,0.05,0.7)
                    addn(i,amp,w*(0.75+0.25*math.sin(t*math.pi)))
                addn(i,-0.0022,_g((ax-0.033)/0.011)*_g((zf2-(zn+0.01))/0.03)*fr)         # trígono anterior
                Ta=Vector((lado*0.045,ne.y+0.025,zn+0.01)); Tb=Vector((lado*0.15,ne.y+0.01,zn-0.045))
                dist,t=seg(p,Ta,Tb)
                addn(i,0.0030,_g(dist/0.018)*_s(n.z,0.25,0.8))                           # trapézio
                addn(i,0.0030,_g((ax-0.024)/0.011)*_g((zf2-(zn+0.01))/0.05)*bk)          # esplênio/trapézio posterior
            addn(i,-0.0030,_g(p.x/0.007)*_g((zf2-(zn+0.045))/0.025)*bk)                  # sulco nucal
            addn(i,0.0045,_g(p.x/0.014)*_g((zf2-(zn-0.020))/0.014)*bk)                   # C7
        for i in pesc:
            if d[i].length>0.011: d[i]*=0.011/d[i].length   # limite 11 mm: nada de cachecol
    key=h.shape_key_add(name=nome,from_mix=False)
    base=h.data.shape_keys.key_blocks[0]
    for i in range(len(co)):
        key.data[i].co=base.data[i].co+d[i]
    key.value=1.0
    return key
