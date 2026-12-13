"""Gera o avatar MPFB2 com altura e medidas (busto, cintura, quadril) e tom de pele.
Uso: python3 mpfb_gerar.py '{"altura":165,"busto":84,"cintura":78,"quadril":98,"tom":1}' saida_prefixo
"""
import sys, json, math, os
import bpy
from mathutils import Vector
bpy.utils.extension_path_user=lambda pkg, path='', create=False: '/home/user/mpfbhome'+(('/'+path) if path else '')
sys.path.insert(0,'/home/user/makehumancommunity/mpfb2/src')
import mpfb
PREFS={'mpfb_shelf_label':'MPFB'}
mpfb.get_preference=lambda name, default=None: PREFS.get(name, default)
mpfb.set_preference=lambda *a,**k: None
mpfb.register()
from mpfb.services.humanservice import HumanService
from mpfb.services.targetservice import TargetService
from mpfb.services.assetservice import AssetService
from mpfb.entities.objectproperties import HumanObjectProperties

# tons de pele (Fitzpatrick I–VI): cor média alvo, pele base e mistura étnica
TONS=[
 ((247,226,201),'young_caucasian_female',(0.05,0.05,0.9)),
 ((234,201,152),'young_caucasian_female',(0.05,0.1,0.85)),
 ((213,174,116),'young_caucasian_female',(0.1,0.2,0.7)),
 ((186,117,80),'young_african_female',(0.45,0.1,0.45)),
 ((124,78,54),'young_african_female',(0.8,0.05,0.15)),
 ((46,30,21),'young_african_female',(0.95,0.02,0.03)),
]
def hull_perimetro(pts):
    pts=sorted(set(pts))
    if len(pts)<3: return 0
    cr=lambda o,a,b:(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
    lo=[]; 
    for p in pts:
        while len(lo)>=2 and cr(lo[-2],lo[-1],p)<=0: lo.pop()
        lo.append(p)
    up=[]
    for p in reversed(pts):
        while len(up)>=2 and cr(up[-2],up[-1],p)<=0: up.pop()
        up.append(p)
    h=lo[:-1]+up[:-1]
    return sum(math.dist(h[i],h[(i+1)%len(h)]) for i in range(len(h)))

def malha_avaliada(h):
    dg=bpy.context.evaluated_depsgraph_get(); e=h.evaluated_get(dg); me=e.to_mesh()
    gi=h.vertex_groups['body'].index
    v=[h.matrix_world@x.co for x in me.vertices if any(g.group==gi for g in x.groups)]; e.to_mesh_clear(); return v

def ombros_cm(h):
    """Largura ombro a ombro (acrômio a acrômio): distância entre as juntas do ombro + 3 cm de osso/pele."""
    kb=h.data.shape_keys.key_blocks; ev=[Vector(v.co) for v in h.data.vertices]
    for k in list(kb)[1:]:
        if k.value and not k.mute:
            for i in range(len(ev)): ev[i]=ev[i]+(k.data[i].co-kb[0].data[i].co)*k.value
    def c(n):
        g=h.vertex_groups.get(n)
        pts=[ev[v.index] for v in h.data.vertices if g and any(x.group==g.index and x.weight>0.5 for x in v.groups)]
        return sum(pts,Vector())/len(pts) if pts else None
    a,b=c('joint-l-shoulder'),c('joint-r-shoulder')
    if a is None or b is None: return 0
    sc=h.scale[0] if h.scale[0] else 1   # (o corpo é medido em coordenadas do mundo, como as demais)
    # o corpo é medido em coordenadas do mundo (h.scale) como as demais medidas
    return abs(a.x-b.x)*sc*100+3.0

def medidas(h):
    v=malha_avaliada(h)
    # só o corpo (os primeiros vértices da base, sem helpers)
    v=[p for p in v if p.z>0]
    zmin=min(p.z for p in v); zmax=max(p.z for p in v)
    H=zmax-zmin
    def faixa(a,b,xmax,modo):
        r=[]
        n=14
        for i in range(n+1):
            z=zmin+H*(a+(b-a)*i/n)
            pts=[(p.x,p.y) for p in v if abs(p.z-z)<0.006 and abs(p.x)<xmax]
            # fica só com o grupo central em x (tira os braços, que aparecem como grupos separados)
            xs=sorted(set(round(q[0],3) for q in pts))
            if False:
                esq=dir_=0.0
                i0=min(range(len(xs)),key=lambda i:abs(xs[i]))
                a=i0
                while a>0 and xs[a]-xs[a-1]<0.03: a-=1
                b=i0
                while b<len(xs)-1 and xs[b+1]-xs[b]<0.03: b+=1
                pts=[q for q in pts if xs[a]-0.0005<=q[0]<=xs[b]+0.0005]
            if len(pts)>8: r.append(hull_perimetro(pts))
        return (max(r) if modo=='max' else min(r))*100 if r else 0
    return dict(altura=H*100, busto=faixa(.69,.76,.165,'max'), cintura=faixa(.59,.66,.20,'min'), quadril=faixa(.47,.56,.23,'max'), pescoco=faixa(.845,.865,.10,'min'), ombros=ombros_cm(h))

PARES={'busto':'measure-bust-circ','cintura':'measure-waist-circ','quadril':'measure-hips-circ','pescoco':'measure-neck-circ','ombros':'measure-shoulder-dist'}
def set_par(h,nome,w):
    for suf,val in (('decr',max(0,-w)),('incr',max(0,w))):
        n=f'{nome}-{suf}'
        if not TargetService.has_target(h,n):
            TargetService.load_target(h,TargetService.target_full_path(n),weight=0.0,name=n)
        TargetService.set_target_value(h,n,val)
    bpy.context.view_layer.update()

def ajustar(h,alvo):
    w={k:0.0 for k in PARES}
    for rodada in range(5):
        for k,nome in PARES.items():
            if not alvo.get(k): continue
            lo,hi=-1.0,1.0
            for _ in range(9):
                mid=(lo+hi)/2; set_par(h,nome,mid)
                if medidas(h)[k]<alvo[k]: lo=mid
                else: hi=mid
            w[k]=(lo+hi)/2; set_par(h,nome,w[k])
    return w

def tingir(tom, destino):
    """Cria a textura da pele no tom desejado (ganho por canal sobre a textura base)."""
    import numpy as np
    from PIL import Image
    rgb,skin,_=TONS[tom]
    base=AssetService.find_asset_absolute_path(skin+'.mhmat',asset_subdir='skins')
    pasta=os.path.dirname(base)
    png=[f for f in os.listdir(pasta) if f.endswith('diffuse.png')][0]
    im=np.asarray(Image.open(os.path.join(pasta,png)).convert('RGB')).astype(float)
    flat=im.reshape(-1,3); lum=flat.mean(1); med=np.median(flat[(lum>90)&(lum<235)],axis=0)
    if 'caucasian' in skin:
        # a textura clara já é o tom I: os tons II e III só escurecem a partir dela (clarear estoura o rosto)
        ganho=(np.array(rgb)/np.array(TONS[0][0]))**0.9
    else:
        ganho=(np.array(rgb)/med)**0.85
    ganho=np.clip(ganho,0.12,1.0)
    y=im*ganho
    y=np.where(y>205,205+(y-205)*0.25,y)  # joelho suave: não estoura o rosto
    out=np.clip(y,0,255).astype('uint8')
    os.makedirs(destino,exist_ok=True)
    cam=os.path.join(destino,f'pele_tom{tom}.png'); Image.fromarray(out).save(cam)
    return base,cam

def reduzir_roupa(h):
    """Top esportivo curto + short: corta mangas/barra do top e as pernas da legging."""
    import bmesh
    me0=h.data; zs=[v.co.z for v in me0.vertices if any(g.group==h.vertex_groups['body'].index for g in v.groups)]
    zmin,zmax=min(zs),max(zs); H=zmax-zmin
    for m in list(h.modifiers):
        if m.name.startswith('Delete.') and 'sportsuit' in m.name: h.modifiers.remove(m)  # corpo escondido sob a roupa original
    for o in bpy.data.objects:
        if o.type=='MESH' and 'sportsuit' in o.name:
            bm=bmesh.new(); bm.from_mesh(o.data)
            # ilhas (top e legging são partes separadas)
            vistos=set(); ilhas=[]
            for v0 in bm.verts:
                if v0 in vistos: continue
                pilha=[v0]; vistos.add(v0); ilha=[]
                while pilha:
                    v=pilha.pop(); ilha.append(v)
                    for e in v.link_edges:
                        w=e.other_vert(v)
                        if w not in vistos: vistos.add(w); pilha.append(w)
                ilhas.append(ilha)
            def corta(ilha,co,no,fora):
                ilha=[v for v in ilha if v.is_valid]
                geom=ilha+list({e for v in ilha for e in v.link_edges})+list({f for v in ilha for f in v.link_faces})
                bmesh.ops.bisect_plane(bm,geom=geom,plane_co=co,plane_no=no,clear_outer=fora,clear_inner=not fora)
                return [v for v in ilha if v.is_valid]
            for ilha in ilhas:
                if not ilha or not all(v.is_valid for v in ilha): continue
                zm=sum((v.co.z-zmin)/H for v in ilha)/len(ilha)
                if zm>0.55:   # top: vira top curto sem mangas
                    for sinal in (1,-1): ilha=corta(ilha,Vector((sinal*0.165,0,0)),Vector((sinal,0,0)),True)
                    ilha=corta(ilha,Vector((0,0,zmin+0.745*H)),Vector((0,0,1)),True)
                else:         # legging vira short
                    corta(ilha,Vector((0,0,zmin+0.40*H)),Vector((0,0,1)),False)
            bm.to_mesh(o.data); bm.free()


def construir(p, destino):
    for o in list(bpy.data.objects):
        if o.name in ('Cube','Camera','Light'): bpy.data.objects.remove(o)
    tom=p.get('tom',1); rgb,skin,et=TONS[tom]
    h=HumanService.create_human()
    for k,v in dict(gender=0.0,age=0.5,muscle=p.get('musculo',0.5),weight=p.get('peso_macro',0.6),proportions=0.5,african=et[0],asian=et[1],caucasian=et[2]).items():
        HumanObjectProperties.set_value(k,v,entity_reference=h)
    # altura: height macro 0.5 ~ média; ajusta escala depois
    TargetService.reapply_macro_details(h)
    if p.get('altura'):
        k=p['altura']/medidas(h)['altura']; h.scale=(k,k,k)
    f=lambda n,d: AssetService.find_asset_absolute_path(n,asset_subdir=d)
    base,cam=tingir(tom,destino)
    HumanService.set_character_skin(base,h,skin_type='MAKESKIN')
    # troca a textura difusa pela tingida
    for m in h.data.materials:
        for n in m.node_tree.nodes:
            if n.type=='TEX_IMAGE' and n.image and 'diffuse' in n.image.name.lower():
                n.image=bpy.data.images.load(cam)
    for sub,fn,t in [('eyes','low-poly.mhclo','Eyes'),('eyebrows',os.environ.get('SOBRANCELHA','eyebrow007')+'.mhclo','Eyebrows'),('eyelashes','eyelashes01.mhclo','Eyelashes'),('hair',p.get('cabelo','long01')+'.mhclo','Hair'),('clothes','female_sportsuit01.mhclo','Clothes')]:
        HumanService.add_mhclo_asset(f(fn,sub),h,asset_type=t)
    for o in bpy.data.objects:
        pass  # acessórios são filhos do corpo e herdam a escala (escalar de novo duplicava: olhos 4 cm acima das órbitas)
    # rosto mais feminino: queixo e testa menos marcados, olhos maiores, lábios mais cheios, nariz mais fino
    ROSTO={'chin/chin-width-decr':0.6,'chin/chin-prominent-decr':0.5,'chin/chin-height-decr':0.25,'forehead/forehead-nubian-decr':0.8,'head/head-oval':0.5,
        'eyes/l-eye-scale-incr':0.35,'eyes/r-eye-scale-incr':0.35,'eyes/l-eye-height1-incr':0.3,'eyes/r-eye-height1-incr':0.3,'cheek/l-cheek-volume-incr':0.3,'cheek/r-cheek-volume-incr':0.3,
        'mouth/mouth-lowerlip-volume-incr':0.5,'mouth/mouth-upperlip-volume-incr':0.4,'nose/nose-width1-decr':0.4,'nose/nose-width3-decr':0.3,'neck/neck-scale-horiz-decr':0.3}
    for nn,v in p.get('rosto',ROSTO).items():
        n=nn.split('/')[-1]
        if not TargetService.has_target(h,n): TargetService.load_target(h,TargetService.target_full_path(n),weight=0.0,name=n)
        TargetService.set_target_value(h,n,v)
    ajustar(h,{k:p.get(k) for k in PARES})
    # anatomia: relevo muscular localizado (deltoide, bíceps/antebraço, dorsal, peitoral, coxa, panturrilha)
    for nome,v in p.get('musculos',{}).items():
        for lado in ('l','r') if nome.startswith(('upperarm','lowerarm','upperleg','lowerleg','upperarm-shoulder')) else ('',):
            n=(f'{lado}-{nome}-muscle' if lado else f'torso-muscle-{nome}')
            for suf,val in (('decr',max(0,-v)),('incr',max(0,v))):
                nn=f'{n}-{suf}'
                if not TargetService.has_target(h,nn):
                    TargetService.load_target(h,TargetService.target_full_path(nn),weight=0.0,name=nn)
                TargetService.set_target_value(h,nn,val)
    bpy.context.view_layer.update()
    if p.get('anatomia',0)>0:
        sys.path.insert(0,'/home/user/scripts'); import anatomia
        anatomia.aplicar(h,p['anatomia']); bpy.context.view_layer.update()
    HumanService.refit(h)
    if p.get('roupa')=='minima': reduzir_roupa(h)
    return h

p_res=1
def render(prefixo, vistas, cam_dist=5.0, alvoz=0.85, lens=85, res=None, luzk=1.0, mundo=0.9):
    sc=bpy.context.scene
    sc.render.engine='CYCLES'; sc.cycles.samples=64; sc.cycles.device='CPU'
    sc.render.resolution_x=int(520*p_res); sc.render.resolution_y=int(900*p_res)
    if res: sc.render.resolution_x,sc.render.resolution_y=res
    w=bpy.data.worlds.new('w'); w.use_nodes=True
    w.node_tree.nodes['Background'].inputs[0].default_value=(0.93,0.9,0.88,1); w.node_tree.nodes['Background'].inputs[1].default_value=mundo; sc.world=w
    def luz(loc,e):
        l=bpy.data.lights.new('l','AREA'); l.energy=e; l.size=2
        o=bpy.data.objects.new('l',l); bpy.context.collection.objects.link(o); o.location=loc; o.visible_camera=False
        o.rotation_euler=(Vector((0,0,0.9))-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    luz((-2.5,-2.5,2.2),700*luzk); luz((2.5,-2,1.5),250*luzk); luz((0,3,2.5),300*luzk)
    cam=bpy.data.cameras.new('c'); cam.lens=lens; cam.clip_end=100
    co=bpy.data.objects.new('c',cam); bpy.context.collection.objects.link(co); sc.camera=co
    for o in bpy.data.objects:
        if o.type=='MESH':
            m=o.modifiers.new('s','SUBSURF'); m.levels=1; m.render_levels=2
    for vista,loc in vistas:
        co.location=loc; co.rotation_euler=(Vector((0,0,alvoz))-Vector(loc)).to_track_quat('-Z','Y').to_euler()
        sc.render.filepath=f'{prefixo}_{vista}.png'; bpy.ops.render.render(write_still=True)

if __name__=='__main__':
    p=json.loads(sys.argv[-2]); pref=sys.argv[-1]
    globals()['p_res']=p.get('res',1)
    h=construir(p,'/home/user/fotos/tex')
    print('MEDIDAS',medidas(h))
    render(pref,[('frente',(0,-5.0,0.85)),('lado',(5.0,0,0.85)),('costas',(0,5.0,0.85))])
