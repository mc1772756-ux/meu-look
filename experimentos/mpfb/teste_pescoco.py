import sys,json
src=open('/home/user/scripts/mpfb_gerar.py').read().split("if __name__")[0]
exec(src)
an=float(sys.argv[-2]); pref=sys.argv[-1]
P=dict(altura=165,tom=1,musculo=0.55,peso_macro=0.6,anatomia=an,roupa='minima',cabelo='ponytail01',
  musculos={"upperarm":0.5,"lowerarm":0.4,"upperleg":0.4,"lowerleg":0.5,"upperarm-shoulder":0.5,"dorsi":0.4,"pectoral":0.2})
h=construir(P,'/home/user/fotos/tex')
argila=bpy.data.materials.new('argila'); argila.use_nodes=True
argila.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(0.8,0.62,0.52,1)
argila.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=0.6
h.data.materials.clear(); h.data.materials.append(argila)
for o in bpy.data.objects:
    if o.type=='MESH' and o is not h and not ('low-poly' in o.name.lower()): o.hide_render=True
ch=h.data.shape_keys.key_blocks.get('anatomia')
if ch:
    ds=[(ch.data[i].co-h.data.shape_keys.key_blocks[0].data[i].co).length for i,v in enumerate(h.data.vertices) if 1.36<v.co.z<1.47 and abs(v.co.x)<0.1]
    print('DESLOC pescoco max/medio mm',max(ds)*1000,sum(ds)/len(ds)*1000,len(ds))
render(pref,[('pf',(0,-1.0,1.42)),('p3',(0.7,-0.7,1.42)),('pl',(1.0,0,1.42))],alvoz=1.42,lens=70,res=(700,700),luzk=0.5,mundo=0.08)
