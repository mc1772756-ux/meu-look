"""Exporta o avatar MPFB2 para GLB com morph targets (busto, cintura, quadril) e tabela de calibração."""
import sys, json, os
sys.argv=[sys.argv[0]]+sys.argv[1:]
src=open('/home/user/scripts/mpfb_gerar.py').read().split("if __name__")[0]
exec(src)
import bpy, bmesh
from mathutils import Vector
SAIDA='/home/user/fotos/glb'
os.makedirs(SAIDA,exist_ok=True)
P=dict(altura=165,tom=0,musculo=0.55,peso_macro=0.6,anatomia=1.6,roupa='minima',cabelo='ponytail01',
  musculos={"upperarm":0.5,"lowerarm":0.4,"upperleg":0.4,"lowerleg":0.5,"upperarm-shoulder":0.5,"dorsi":0.4,"pectoral":0.2})
h=construir(P,SAIDA+'/tex')
# cria os pares de medidas (valor 0) e calibra: medida em cm com peso -1, 0, +1
calib={}
for k,nome in PARES.items():
    pts=[]
    for w in (-1,0,1):
        set_par(h,nome,w); pts.append(round(medidas(h)[k],2))
    set_par(h,nome,0)
    calib[k]=pts
print('CALIB',calib)
json.dump({'altura_cm':165,'calibracao':calib},open(SAIDA+'/calibracao.json','w'))
# corpo base: tira os vértices auxiliares (helpers) que o modificador Mask escondia
for m in list(h.modifiers):
    if m.type=='MASK': h.modifiers.remove(m)
bpy.context.view_layer.objects.active=h
for o in bpy.data.objects: o.select_set(False)
h.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='DESELECT')
h.vertex_groups.active_index=h.vertex_groups['body'].index
bpy.ops.object.vertex_group_set_active(group='body')
bpy.ops.object.vertex_group_select()
bpy.ops.mesh.select_all(action='INVERT')
bpy.ops.mesh.delete(type='VERT')
bpy.ops.object.mode_set(mode='OBJECT')
print('VERTICES corpo',len(h.data.vertices))
# roupas: nascem da malha do corpo (corte limpo + casca de 7 mm), então não atravessam a pele em nenhum morph
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0,'/home/user/scripts')
import roupa as R
for o in list(bpy.data.objects):          # descarta o top/legging originais do asset
    if o.type=='MESH' and 'sportsuit' in o.name: bpy.data.objects.remove(o)
me=h.data; kbs=me.shape_keys.key_blocks; basis=kbs[0]
co0=[Vector(v.co) for v in me.vertices]
chaves0=[f'{n}-{s}' for n in PARES.values() for s in ('decr','incr')]
for kb in list(kbs)[1:]:                  # todos os morphs ativos (músculos, anatomia): a roupa parte do corpo como ele aparece
    if kb.mute or kb.value==0 or kb.name in chaves0: continue
    for i in range(len(co0)): co0[i]=co0[i]+(kb.data[i].co-basis.data[i].co)*kb.value
me.calc_loop_triangles()
tris=[tuple(t.vertices) for t in me.loop_triangles]
nor0=R._normais(co0,tris)
zs=[c.z for c in co0]; zmin,zmax=min(zs),max(zs); H=zmax-zmin
Z=lambda fr: zmin+fr*H
def smin(*a): return min(a)
# top: faixa do busto ao peito + alças sobre os ombros
f_top=[]
for c in co0:
    faixa=smin(c.z-Z(0.655), Z(0.775)-c.z, 0.150-abs(c.x))
    alca=smin(0.017-abs(abs(c.x)-0.088), c.z-Z(0.75), Z(0.84)-c.z) if c.z>Z(0.72) else -1
    f_top.append(max(faixa,alca))
f_short=[smin(c.z-Z(0.405), Z(0.548)-c.z, 0.215-abs(c.x)) for c in co0]
extra=R.protuberancia(co0,tris,nor0)
print('PROT max mm',max(extra)*1000)
chaves=[f'{n}-{s}' for n in PARES.values() for s in ('decr','incr')]
m_top=mat('top',cor=(0.35,0.45,0.75),rough=0.8) if False else None
pecas=[]
for nome,f in (('top',f_top),('short',f_short)):
    ob,orig2,n=R.casca(nome,h,co0,nor0,tris,f,off=(0.011 if nome=='top' else 0.007),esp=0.003,extra=extra)
    R.morphs(ob,orig2,h,chaves); pecas.append(ob)
    print('ROUPA',nome,len(ob.data.vertices),'verts')
for o in bpy.data.objects:
    if o.type=='MESH': o.modifiers.clear() if o.type=='MESH' else None
h.scale=(1,1,1)
# materiais simples
from PIL import Image
def img(path,nome,tam=1024):
    im=Image.open(path).convert('RGB').resize((tam,tam)); out=f'{SAIDA}/{nome}.jpg'; im.save(out,quality=88); return bpy.data.images.load(out)
def mat(nome,cor=None,imagem=None,rough=0.6):
    m=bpy.data.materials.new(nome); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value=rough
    if imagem is not None:
        t=m.node_tree.nodes.new('ShaderNodeTexImage'); t.image=imagem
        m.node_tree.links.new(t.outputs['Color'],b.inputs['Base Color'])
    elif cor: b.inputs['Base Color'].default_value=cor+(1,)
    return m
skin=img('/home/user/assets_mh/sys/skins/young_caucasian_female/young_lightskinned_female_diffuse.png','pele')
def trocar(o,m):
    o.data.materials.clear(); o.data.materials.append(m)
trocar(h,mat('pele',imagem=skin,rough=0.55))
for o in bpy.data.objects:
    if o.type!='MESH' or o is h: continue
    n=o.name.lower()
    if 'low-poly' in n: trocar(o,mat('olho',imagem=img('/home/user/assets_mh/sys/eyes/materials/brown_eye.png','olho',256),rough=0.2))
    elif 'eyebrow' in n or 'eyelash' in n: trocar(o,mat('sobrancelha',cor=(0.08,0.05,0.035)))
    elif 'ponytail' in n or 'hair' in n or 'long01' in n: trocar(o,mat('cabelo',cor=(0.25,0.14,0.07),rough=0.45))
    elif n=='top': trocar(o,mat('roupa',cor=(0.35,0.45,0.75),rough=0.8))
    elif n=='short': trocar(o,mat('roupa',cor=(0.28,0.33,0.52),rough=0.8))

import math
for o in bpy.data.objects:
    if o.type=='MESH': o.modifiers.clear()
for o in bpy.data.objects:
    if o.type=='MESH' and o.name in('top','short'): o.show_in_front=False
est=os.environ.get('ESTADO','0')
if est=='1':
    for o in bpy.data.objects:
        if o.type=='MESH' and o.data.shape_keys:
            for k in o.data.shape_keys.key_blocks:
                if k.name in chaves and k.name.endswith('-incr'): k.value=1.0
globals()['p_res']=1
render(os.environ.get('PREF','fotos/r'),[('f',(0,-4.0,0.95)),('l',(4.0,0,0.95)),('c',(0,4.0,0.95))],alvoz=0.95,lens=70,res=(600,900),luzk=0.7,mundo=0.6)
