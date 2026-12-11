"""Prepara a malha humana do app a partir do MakeHuman base.obj (CC0, set/2020).
Uso: python3 prep.py /caminho/base.obj /caminho/saida/humanoDados.ts
Passos: corpo + olhos -> decimação (fast_simplification) -> partes (tronco/pernas/braços) -> estatísticas
de fatias do tronco e das pernas (para ajustar às medidas) -> binário em base64 dentro de um .ts."""
import sys, json, base64, collections
import numpy as np
import fast_simplification as fs

obj, saida = sys.argv[1], sys.argv[2]
V = []; grupos = collections.defaultdict(list); g = None
for l in open(obj):
    if l.startswith('v '): V.append(list(map(float, l.split()[1:4])))
    elif l.startswith('g '): g = l.split()[1]
    elif l.startswith('f '): grupos[g].append([int(t.split('/')[0]) - 1 for t in l.split()[1:]])
V = np.array(V)
J = lambda n: V[sorted({i for f in grupos['joint-' + n] for i in f})].mean(0)

def tris(quads): return np.array([t for q in quads for t in ([q[0], q[1], q[2]], [q[0], q[2], q[3]])])
def compacta(faces):
    usados = np.unique(faces); mapa = -np.ones(len(V), int); mapa[usados] = np.arange(len(usados))
    return V[usados], mapa[faces]


def divide_longas(v, f, limite, passes=3):
    """Divide ao meio as arestas maiores que `limite` (dm): a decimação deixa triângulos longos nas pernas."""
    v = np.asarray(v, float); f = np.asarray(f, int)
    for _ in range(passes):
        a, b, c = f[:, 0], f[:, 1], f[:, 2]
        L = np.stack([np.linalg.norm(v[b] - v[a], axis=1), np.linalg.norm(v[c] - v[b], axis=1), np.linalg.norm(v[a] - v[c], axis=1)], 1)
        if (L <= limite).all(): break
        mid = {}; nv = list(v)
        def m(i, j):
            k = (min(i, j), max(i, j))
            if k not in mid: mid[k] = len(nv); nv.append((v[i] + v[j]) / 2)
            return mid[k]
        out = []
        for t, l in zip(f, L):
            s = [x > limite for x in l]  # arestas (0,1) (1,2) (2,0)
            n = sum(s)
            if n == 0: out.append(t); continue
            # gira para a primeira aresta cortada ficar em (0,1)
            r = 0
            if n == 1: r = s.index(True)
            elif n == 2: r = 0 if (s[0] and s[1]) else (1 if (s[1] and s[2]) else 2)  # aresta cortada e a seguinte
            tt = [t[(r + k) % 3] for k in range(3)]; ss = [s[(r + k) % 3] for k in range(3)]
            p, q, w = tt
            if n == 1:
                x = m(p, q); out += [[p, x, w], [x, q, w]]
            elif n == 2:
                x = m(p, q); y = m(q, w); out += [[x, q, y], [p, x, y], [p, y, w]]
            else:
                x, y, z = m(p, q), m(q, w), m(w, p); out += [[p, x, z], [x, q, y], [z, y, w], [x, y, z]]
        v = np.array(nv); f = np.array(out)
    return v, f

# corpo, decimado
vb, fb = compacta(tris(grupos['body']))
alvo = float(sys.argv[3]) if len(sys.argv) > 3 else 0.70
vb, fb = fs.simplify(vb.astype(np.float32), fb.astype(np.int32), target_reduction=alvo)
lim_ar = float(sys.argv[4]) if len(sys.argv) > 4 else 0.30
vb, fb = divide_longas(vb, fb, lim_ar)
cor = np.tile([226, 178, 158], (len(vb), 1)).astype(int); parte = np.zeros(len(vb), int)

# olhos (helpers): branco com íris e pupila onde a normal aponta para a frente
ve_all, fe_all, ce_all = [], [], []
for lado in 'lr':
    ve, fe = compacta(tris(grupos[f'helper-{lado}-eye']))
    c = ve.mean(0); d = ve - c; d /= np.linalg.norm(d, axis=1, keepdims=True)
    cos = d[:, 2]
    col = np.where(cos[:, None] > 0.97, [25, 18, 16], np.where(cos[:, None] > 0.84, [92, 62, 40], [246, 244, 240]))
    ve_all.append(ve); fe_all.append(fe); ce_all.append(col)

# partes: 0 tronco/cabeça, 1 perna x<0, 2 perna x>0, 3 braço x<0, 4 braço x>0 (como no app; x>0 = lado esquerdo da pessoa)
def seg(P, a, b):
    ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(P - (a + t[:, None] * ab), axis=1)
def classifica(P):
    d = {}
    for s, sinal in (('l', 1), ('r', -1)):
        sh, el, ha = J(f'{s}-shoulder'), J(f'{s}-elbow'), J(f'{s}-hand')
        tip = np.mean([J(f'{s}-finger-{k}-4') for k in (2, 3, 4, 5)], axis=0)
        da = np.minimum.reduce([seg(P, sh, el) - 0.55, seg(P, el, ha) - 0.42, seg(P, ha, tip) - 0.5])
        d[3 if sinal < 0 else 4] = da
    return d
hip = J('l-upper-leg')
# virilha: primeira altura (de baixo para cima) em que o corpo une as pernas no centro
ys = np.arange(-8.2, 1.5, 0.05); virilha = None
for y in ys:
    m = (np.abs(vb[:, 1] - y) < 0.1) & (np.abs(vb[:, 0]) < 0.25)
    if m.any(): virilha = y; break
d = classifica(vb); da = np.minimum(d[3], d[4])
tronco_cap = seg(vb, J('pelvis'), J('neck')) - 1.9
for i, p in enumerate(vb):
    if p[1] < virilha + 0.15: parte[i] = 1 if p[0] < 0 else 2
    elif da[i] < tronco_cap[i] and abs(p[0]) > 1.2 and p[1] < 5.9: parte[i] = 3 if p[0] < 0 else 4
print('virilha', virilha, 'partes', np.bincount(parte))

# estatísticas das fatias (dm): tronco por altura e cada perna; usadas para ajustar às medidas
def fatias(mask, passo=0.1):
    P = vb[mask]; r = []
    for y in np.arange(P[:, 1].min(), P[:, 1].max(), passo):
        q = P[np.abs(P[:, 1] - y) < passo]
        if len(q): r.append([round(y + passo / 2, 3), round(q[:, 0].min(), 3), round(q[:, 0].max(), 3), round(q[:, 2].min(), 3), round(q[:, 2].max(), 3)])
    return r
stats = dict(tronco=fatias(parte == 0), perna1=fatias(parte == 1), perna2=fatias(parte == 2))

# junções do esqueleto (dm)
juntas = {k: J(k).round(3).tolist() for k in ('pelvis', 'neck', 'head', 'l-upper-leg', 'l-knee', 'l-ankle', 'r-upper-leg', 'r-knee', 'r-ankle',
          'l-shoulder', 'l-elbow', 'l-hand', 'r-shoulder', 'r-elbow', 'r-hand')}
for s in 'lr': juntas[f'{s}-tip'] = np.mean([J(f'{s}-finger-{k}-4') for k in (2, 3, 4, 5)], axis=0).round(3).tolist()

# monta o binário: corpo + olhos
VT = [vb] + ve_all; FT = []; off = 0; PT = [parte]; CT = [cor] + ce_all
FT.append(fb + off); off += len(vb)
for ve, fe in zip(ve_all, fe_all): FT.append(fe + off); off += len(ve); PT.append(np.zeros(len(ve), int))
P = np.vstack(VT); F = np.vstack(FT); PA = np.concatenate(PT); C = np.vstack(CT).astype(np.uint8)
ESC = 3000
q = np.round(P * ESC).astype(np.int16)
meta = dict(esc=ESC, nv=len(P), nt=len(F), nCorpo=len(vb), juntas=juntas, virilha=float(virilha), stats=stats)
blob = q.tobytes() + F.astype(np.uint16).tobytes() + PA.astype(np.uint8).tobytes() + C.tobytes()
open(saida, 'w').write("// Gerado por experimentos/humano/prep.py a partir do MakeHuman base.obj (CC0).\n"
  "// Não edite à mão. Corpo decimado + olhos: posições int16 (÷esc, em dm), triângulos uint16, parte uint8, cor RGB uint8.\n"
  f"export const HUMANO_META = {json.dumps(meta, separators=(',', ':'))} as const;\n"
  f"export const HUMANO_B64 = '{base64.b64encode(blob).decode()}';\n")
print('verts', len(P), 'tris', len(F), 'bytes', len(blob))
