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
# roupas: morphs por vizinho mais próximo do corpo
from mathutils.kdtree import KDTree
basis=h.data.shape_keys.key_blocks[0]
mix=[Vector(v.co) for v in h.data.vertices]
kd=KDTree(len(mix))
for i,c in enumerate(mix): kd.insert(c,i)
kd.balance()
chaves=[f'{n}-{s}' for n in PARES.values() for s in ('decr','incr')]
for o in list(bpy.data.objects):
    if o.type!='MESH' or o is h: continue
    o.scale=(1,1,1)
    if 'sportsuit' in o.name:
        # a roupa fica 6 mm acima da pele (senão o corpo atravessa o tecido nos morphs)
        o.data.calc_normals() if hasattr(o.data,'calc_normals') else None
        for v in o.data.vertices: v.co=v.co+v.normal*0.006
        o.shape_key_add(name='Basis')
        for ch in chaves:
            kb=h.data.shape_keys.key_blocks.get(ch)
            if kb is None: continue
            sk=o.shape_key_add(name=ch)
            for v in o.data.vertices:
                _,i,_=kd.find(v.co)
                sk.data[v.index].co=v.co+(kb.data[i].co-basis.data[i].co)*1.12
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
    elif 'sportsuit' in n: trocar(o,mat('roupa',cor=(0.35,0.45,0.75),rough=0.8))
bpy.ops.export_scene.gltf(filepath=SAIDA+'/avatar.glb',export_format='GLB',export_morph=True,export_apply=False,
    export_image_format='JPEG',export_yup=True,export_materials='EXPORT')
print('GLB',os.path.getsize(SAIDA+'/avatar.glb')/1e6,'MB')
