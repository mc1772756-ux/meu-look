"""Exporta o avatar Reom (CharMorph-db, CC-BY: malha ComplexAce, morphs e texturas Hope) para GLB com morphs de medida.

Uso: python3 exportar_reom.py   (precisa de bpy, numpy, pillow e do clone de github.com/Upliner/CharMorph-db em CHARMORPH_DB)
Gera SAIDA/avatar.glb (corpo + olhos + boca + roupa íntima) e SAIDA/calibracao.json.
Os morphs 'measure-*' têm os mesmos nomes do avatar anterior para o app não mudar.
"""
import os, sys, json
import numpy as np, bpy
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
R = os.environ.get('CHARMORPH_DB', '/home/user/charmorph-db') + '/characters/reom/'
SAIDA = os.environ.get('SAIDA', '/home/user/fotos/reom'); os.makedirs(SAIDA, exist_ok=True)
ALTURA = 1.65
bpy.ops.wm.open_mainfile(filepath=R + 'char.blend')
ob = bpy.data.objects['cm_reom']
for o in list(bpy.data.objects):
    if o is not ob: bpy.data.objects.remove(o)
me = ob.data

# --- córnea: a malha tem a córnea (material 0) na frente da íris e ela cobria os olhos; tira esses triângulos (os vértices ficam, os morphs não mudam)
import bmesh
_co = np.array([list(v.co) for v in me.vertices])
_iv = sorted({v for q in me.polygons if q.material_index == 1 for v in q.vertices})
_rem = []
for lado in (1, -1):
    _s = [i for i in _iv if _co[i, 0] * lado > 0]; _c = _co[_s].mean(0); _r = np.hypot(_co[_s, 0] - _c[0], _co[_s, 2] - _c[2]).max() + 0.002
    for q in me.polygons:
        if q.material_index == 0:
            m = _co[list(q.vertices)].mean(0)
            if m[0] * lado > 0 and np.hypot(m[0] - _c[0], m[2] - _c[2]) <= _r and m[1] < _c[1] - 0.0005: _rem.append(q.index)
_bm = bmesh.new(); _bm.from_mesh(me); _bm.faces.ensure_lookup_table()
bmesh.ops.delete(_bm, geom=[_bm.faces[i] for i in _rem], context='FACES_ONLY'); _bm.to_mesh(me); _bm.free()
print('cornea removida:', len(_rem), 'faces')

def delta(n, ref):
    p = R + 'morphs/L2/' + n
    if os.path.exists(p + '.npy'): return np.load(p + '.npy')
    z = np.load(p + '.npz'); d = np.zeros_like(ref); d[z['idx']] = z['delta']; return d

base = np.load(R + 'morphs/L1/Default.npy')
pos0 = base + delta('Body_FemaleNew', base) * 1.0
# escala até 1,65 m (a frente do Reom já é -y no Blender, que vira +z no glTF)
H0 = pos0[:, 2].max() - pos0[:, 2].min(); S = ALTURA / H0
def norm(p):
    return p * S
pos = norm(pos0); pos[:, 2] -= pos[:, 2].min()
def ndelta(d):  # deslocamentos seguem a mesma escala e giro
    return d * S
H = pos[:, 2].max()
FR = dict(busto=0.745, cintura=0.66, quadril=0.51)  # fração da altura (medido na malha)

def gauss(z, zc, s): return np.exp(-0.5 * ((z - zc) / s) ** 2)
def radial(zc, sig, kx, ky, xlim=0.17, fade=0.06):
    """Deslocamento: escala em x (largura) e y (profundidade) em torno do eixo do tronco, janela gaussiana em z."""
    z = pos[:, 2]; g = gauss(z, zc, sig)
    wx = np.clip(1 - (np.abs(pos[:, 0]) - xlim) / fade, 0, 1)
    m = (np.abs(z - zc) < 0.02) & (np.abs(pos[:, 0]) < xlim)
    cy = pos[m, 1].mean() if m.any() else 0
    d = np.zeros_like(pos)
    w = g * wx
    d[:, 0] = pos[:, 0] * kx * w
    d[:, 1] = (pos[:, 1] - cy) * ky * w
    return d
MORPH = {}
def par(nome, incr, decr):
    MORPH[f'measure-{nome}-incr'] = incr; MORPH[f'measure-{nome}-decr'] = decr
par('waist-circ', radial(FR['cintura'] * H, 0.045 * H, 0.32, 0.05, 0.14, 0.05), radial(FR['cintura'] * H, 0.045 * H, -0.18, -0.04, 0.14, 0.05))
par('hips-circ', radial(FR['quadril'] * H, 0.065 * H, 0.24, 0.04, 0.2, 0.05), radial(FR['quadril'] * H, 0.065 * H, -0.18, -0.04, 0.2, 0.05))
bu = ndelta(delta('Chest_Breast Size', base))
par('bust-circ', bu * 1.0 + radial(FR['busto'] * H, 0.04 * H, 0.10, 0.07, 0.14, 0.04), -bu * 1.0 + radial(FR['busto'] * H, 0.04 * H, -0.22, -0.12, 0.14, 0.04))
nk = ndelta(delta('Neck_Girth', base)); par('neck-circ', nk * 1.0, -nk * 1.0)
sh = ndelta(delta('Shoulders_ShoulderWidth', base)); par('shoulder-dist', sh * 1.0, -sh * 1.0)

# --- UV: 4 telas de pele (rosto, tronco, braços, pernas) viram um atlas 2×2
TILE = int(os.environ.get('TILE', '1024'))
SLOT = {3: (0, 1), 4: (1, 1), 5: (0, 0), 6: (1, 0)}   # índice do material -> (coluna, linha) no atlas
uvl = me.uv_layers.active.data
for p in me.polygons:
    if p.material_index in SLOT:
        cx, cy = SLOT[p.material_index]
        for l in p.loop_indices:
            u, v = uvl[l].uv; uvl[l].uv = ((u + cx) / 2, (v + cy) / 2)
from PIL import Image
T = R + 'textures/4K/'
atlas = Image.new('RGB', (TILE * 2, TILE * 2))
for nome, (cx, cy) in {'Face': (0, 1), 'Torso': (1, 1), 'Arms': (0, 0), 'Legs': (1, 0)}.items():
    im = Image.open(T + f'LightSkin_{nome}_BaseColor.jpg').convert('RGB').resize((TILE, TILE), Image.LANCZOS)
    atlas.paste(im, (cx * TILE, (1 - cy) * TILE))      # v=1 é o topo da imagem
atlas.save(SAIDA + '/pele.jpg', quality=88)
iris = Image.open(T + 'Iris_BaseColor_Edit.jpg').convert('RGB').resize((256, 256))
from PIL import ImageDraw, ImageEnhance
iris = ImageEnhance.Brightness(iris).enhance(0.7)
ImageDraw.Draw(iris).ellipse([128 - 33, 128 - 33, 128 + 33, 128 + 33], fill=(4, 3, 3))   # a textura tem a pupila vazada (branca): pinta de preto
iris.save(SAIDA + '/iris.jpg', quality=90)

def mat(nome, cor=None, img=None, rough=0.6):
    m = bpy.data.materials.new(nome); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    if img:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(img)
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    elif cor: b.inputs['Base Color'].default_value = cor + (1,)
    return m
mats = [mat('pele', img=SAIDA + '/pele.jpg', rough=0.55), mat('olho', cor=(0.9, 0.88, 0.85), rough=0.15), mat('iris', img=SAIDA + '/iris.jpg', rough=0.2),
        mat('pupila', cor=(0.01, 0.01, 0.01), rough=0.1), mat('boca', cor=(0.5, 0.2, 0.2), rough=0.5), mat('dentes', cor=(0.85, 0.82, 0.76), rough=0.4)]
destino = {0: 1, 1: 2, 2: 3, 3: 0, 4: 0, 5: 0, 6: 0, 7: 4, 8: 4, 9: 4, 10: 5}
novo_idx = [destino[p.material_index] for p in me.polygons]
me.materials.clear()                      # limpar zera os índices: reatribui depois de criar os espaços
for m in mats: me.materials.append(m)
for p, k in zip(me.polygons, novo_idx): p.material_index = k

# --- posições e shape keys
for v, q in zip(me.vertices, pos): v.co = Vector(q)
ob.shape_key_add(name='Basis')
for nome, d in MORPH.items():
    sk = ob.shape_key_add(name=nome); sk.slider_min = 0.0; sk.slider_max = 1.0
    for i, q in enumerate(pos + d): sk.data[i].co = Vector(q)
for p in me.polygons: p.use_smooth = True
ob.name = 'corpo'
np.save(SAIDA + '/pos.npy', pos)
json.dump({'altura': ALTURA, 'fr': FR}, open(SAIDA + '/info.json', 'w'))

# --- cabelo e sobrancelha: malhas do MPFB (CC0), ajustadas à cabeça do Reom por caixa da cabeça
MPFB_GLB = os.environ.get('MPFB_GLB', '/home/user/fotos/avatar-mpfb.glb')
def cabeca(P, topo, cx=None):
    m = P[:, 2] > topo - 0.21 * (topo)  # ~ 20 cm de cima
    return P[m]
antes = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=MPFB_GLB)
novos = [o for o in bpy.data.objects if o not in antes and o.type == 'MESH']
def pegar(o):
    M = np.array(o.matrix_world); V = np.array([list(v.co) + [1] for v in o.data.vertices]); return (V @ M.T)[:, :3]
corpo_m = [o for o in novos if o.data.materials and o.data.materials[0].name.startswith('pele')][0]
Pm = pegar(corpo_m)
def caixa_cabeca(P):
    top = P[:, 2].max(); h = P[(P[:, 2] > top - 0.10) & (np.abs(P[:, 0]) < 0.12)]
    z0 = top - 0.12; q = P[(P[:, 2] > z0) & (P[:, 2] < z0 + 0.02)]
    return dict(top=top, w=q[:, 0].max() - q[:, 0].min(), y0=q[:, 1].min(), y1=q[:, 1].max(), cx=(q[:, 0].max() + q[:, 0].min()) / 2)
cm = caixa_cabeca(Pm); cr = caixa_cabeca(pos)
print('cabeca MPFB', cm); print('cabeca Reom', cr)
sx = cr['w'] / cm['w']; sy = (cr['y1'] - cr['y0']) / (cm['y1'] - cm['y0']); sz = (sx + sy) / 2
CAB_AJ = [float(x) for x in os.environ.get('CAB_AJ', '1.0,1.0,1.0,0,0,0').split(',')]  # escala extra x,y,z e deslocamento
def encaixa(P):
    Q = P.copy()
    Q[:, 0] = (P[:, 0] - cm['cx']) * sx * CAB_AJ[0] + cr['cx'] + CAB_AJ[3]
    Q[:, 1] = ((P[:, 1] - (cm['y0'] + cm['y1']) / 2) * sy * CAB_AJ[1]) + (cr['y0'] + cr['y1']) / 2 + CAB_AJ[4]
    Q[:, 2] = (P[:, 2] - cm['top']) * sz * CAB_AJ[2] + cr['top'] + CAB_AJ[5]
    return Q
extras = []
for o in novos:
    nm = o.data.materials[0].name if o.data.materials else ''
    if nm.startswith('cabelo') or nm.startswith('sobrancelha'):
        Q = encaixa(pegar(o))
        o.parent = None; o.matrix_world = o.matrix_world.__class__.Identity(4)
        for v, q in zip(o.data.vertices, Q): v.co = Vector(q)
        o.data.shape_keys and bpy.context.view_layer.objects.active  # sem morphs
        extras.append(o)
# sobrancelha: sobe/afasta até ficar ~2,7 cm acima do centro da íris e rente à testa
_iris = pos[[v for v in sorted({v for q in me.polygons if q.material_index == 2 for v in q.vertices})]]
_izc = _iris[:, 2].mean()
for o in extras:
    if o.data.materials and o.data.materials[0].name.startswith('sobrancelha') and 'eyebrow' in o.name:
        V = np.array([list(v.co) for v in o.data.vertices]); zc = V[:, 2].mean()
        dz = (_izc + 0.021) - zc
        sk = pos[(np.abs(pos[:, 2] - (_izc + 0.021)) < 0.006) & (np.abs(pos[:, 0]) < 0.06)]
        dy = (sk[:, 1].min() - 0.0015) - V[:, 1].min() if len(sk) else 0
        print('sobrancelha dz', dz, 'dy', dy, 'iris z', _izc)
        for v in o.data.vertices: v.co = Vector((v.co[0], v.co[1] + dy, zc + dz + (v.co[2] - zc) * 0.45))   # achata a inclinação (sem cara brava)
for o in novos:
    if o not in extras or 'eyelash' in o.name: bpy.data.objects.remove(o)

# --- roupa íntima preta (top + calcinha), derivada da malha do corpo (acompanha todos os morphs)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mpfb'))
import roupa as RP
me.calc_loop_triangles()
tris = [tuple(t.vertices) for t in me.loop_triangles]
co0 = [Vector(q) for q in pos]
nor0 = RP._normais(co0, tris)
Z = lambda fr: fr * H
f_top = []
for c in co0:
    faixa = min(c.z - Z(0.700), Z(0.787) - c.z, 0.132 - abs(c.x))
    alca = min(0.013 - abs(abs(c.x) - 0.082), c.z - Z(0.76), Z(0.84) - c.z) if c.z > Z(0.73) else -1
    f_top.append(faixa)  # top sem alças (sem enrugar nos ombros)
f_short = [min(c.z - (0.775 + 0.55 * abs(c.x)), 0.955 - c.z, 0.215 - abs(c.x)) for c in co0]
extra = RP.protuberancia(co0, tris, nor0, teto=0.004)
chaves = [k for k in MORPH]
mroupa = mat('roupa', cor=(0.025, 0.025, 0.03), rough=0.55)
for nome, f in (('top', f_top), ('short', f_short)):
    o2, orig2, n = RP.casca(nome, ob, co0, nor0, tris, f, off=(0.005 if nome == 'top' else 0.0045), esp=0.002, extra=extra)
    RP.morphs(o2, orig2, ob, chaves); o2.data.materials.append(mroupa)
    print('ROUPA', nome, len(o2.data.vertices), 'verts')

if os.environ.get('SO_CORPO', '1') == '1':
    bpy.ops.export_scene.gltf(filepath=SAIDA + '/avatar.glb', export_format='GLB', export_morph=True, export_apply=False,
                              export_image_format='JPEG', export_yup=True, export_materials='EXPORT')
    print('GLB', os.path.getsize(SAIDA + '/avatar.glb') / 1e6, 'MB', 'verts', len(me.vertices))
