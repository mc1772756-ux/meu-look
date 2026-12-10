"""Prova virtual genérica: roupa em manequim ou em modelo -> pessoa.
Uso: python3 provar2.py <pessoa> <roupa> <saida_prefixo>   (nomes usados no analisar.py)"""
import sys, json, os, numpy as np, cv2
from scipy import ndimage as ndi
from skimage.transform import PiecewiseAffineTransform, warp

import os; D = os.environ.get('VTO_DIR', '/tmp/vto').rstrip('/') + '/'
NP, NV, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
P = cv2.imread(D + f'{NP}.png'); V = cv2.imread(D + f'{NV}.png')
pc, vc = np.load(D + f'{NP}_cls.npy'), np.load(D + f'{NV}_cls.npy')
pp = np.array(json.load(open(D + f'{NP}_pose.json')))
if len(pp) < 33: sys.exit(f'ERRO: pose não encontrada na foto da pessoa ({NP})')
vis = pp[:, 2]; pp = pp[:, :2]
if vis[[11, 12, 23, 24]].min() < 0.5: sys.exit(f'ERRO: ombros/quadril pouco visíveis na foto da pessoa ({NP}); use foto de frente, corpo inteiro')
if (vc == 4).sum() < 0.01 * vc.size: sys.exit(f'ERRO: roupa não encontrada na foto da roupa ({NV})')
# a roupa pode estar vestida por outra pessoa (modelo): a pose dela dá ombros e quadril confiáveis
pv = np.array(json.load(open(D + f'{NV}_pose.json'))) if os.path.exists(D + f'{NV}_pose.json') else np.zeros((0, 3))
modelo = len(pv) >= 33 and pv[[11, 12, 23, 24], 2].min() > 0.5
pes_v = np.load(D + f'{NV}_pessoa.npy') > 127 if os.path.exists(D + f'{NV}_pessoa.npy') else None
pes_p = np.load(D + f'{NP}_pessoa.npy') > 127 if os.path.exists(D + f'{NP}_pessoa.npy') else np.ones(pc.shape, bool)
H, W = P.shape[:2]; f32 = lambda m: m.astype(np.float32)
YY, XX = np.mgrid[:H, :W]

def maior(m):
    n, lab, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8))
    return lab == 1 + np.argmax(st[1:, cv2.CC_STAT_AREA]) if n > 1 else m.astype(bool)

def extensao(m, y):
    xs = np.where(m[int(y)])[0]
    return (xs.min(), xs.max()) if len(xs) else None

# ---------- roupa: máscara e níveis (ombro, busto, cintura, barra) ----------
# foto com várias pessoas: só a roupa da pessoa cuja pose foi detectada
roupa_cls = vc == 4
if modelo and pes_v is not None and (roupa_cls & pes_v).sum() > 0.01 * vc.size:
    roupa_cls &= ndi.binary_dilation(pes_v, iterations=3)
roupa = maior(roupa_cls)
roupa = ndi.binary_fill_holes(roupa) & ~np.isin(vc, (1, 2, 3)) | roupa
hsv = cv2.cvtColor(V, cv2.COLOR_BGR2HSV).astype(np.float32) / 255
sat_med = np.median(hsv[..., 1][roupa])
claro = (hsv[..., 1] < 0.09) & (hsv[..., 2] > 0.68)
if (claro & roupa).sum() < 0.3 * roupa.sum():  # roupa não é branca: partes brancas são o manequim
    manequim = claro
    manequim = cv2.morphologyEx(manequim.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)).astype(bool)
    roupa &= ~manequim
    roupa = maior(cv2.morphologyEx(roupa.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)))
# corta pés/pernas finas do manequim abaixo da saia: linhas muito estreitas na parte de baixo
if not roupa.any(): sys.exit(f'ERRO: roupa não isolada na foto da roupa ({NV})')
ys = np.where(roupa.any(1))[0]; topo, barra = ys.min(), ys.max()
wl = np.array([roupa[y].sum() for y in range(V.shape[0])])
for y in range(int(topo + 0.6 * (barra - topo)), barra + 1):
    if wl[y] < 0.3 * wl[topo:barra].max():
        roupa[y:] = False; break
if modelo:
    # calça/pernas: abaixo do quadril, se o meio entre as pernas fica vazio, a peça de cima acabou
    ombro_mv_, quad_v_ = pv[[11, 12], 1].mean(), pv[[23, 24], 1].mean()
    mx = int(pv[[23, 24], 0].mean()); dx = max(2, int(0.04 * abs(pv[23, 0] - pv[24, 0]) + 2))
    for y in range(int(quad_v_ + 0.15 * (quad_v_ - ombro_mv_)), V.shape[0]):
        lin = roupa[y]
        if lin[:mx - dx].any() and lin[mx + dx:].any() and not lin[mx - dx:mx + dx].any():
            roupa[y:] = False; break
    roupa = maior(roupa)
if not roupa.any(): sys.exit(f'ERRO: roupa não isolada na foto da roupa ({NV})')
ys = np.where(roupa.any(1))[0]; topo, barra = ys.min(), ys.max()
cx_v = np.mean(np.where(roupa)[1]); XV = np.mgrid[:V.shape[0], :V.shape[1]][1]
# ombros: primeira linha (no terço de cima) com largura >= 80% da maior largura do terço de cima
larg_ext = [extensao(roupa, y) for y in range(V.shape[0])]
w_of = lambda y: (larg_ext[y][1] - larg_ext[y][0]) if larg_ext[y] else 0
terco = range(topo, int(topo + 0.3 * (barra - topo)))
wmax = max(w_of(y) for y in terco)
y_omb = next(y for y in terco if w_of(y) >= 0.8 * wmax)
pts_alca = np.array([[larg_ext[y_omb][0], y_omb], [larg_ext[y_omb][1], y_omb]], float)
# se a largura vem de alças finas (ex.: vestido de alcinha), usa o ponto mais alto de cada metade
y_s = y_omb
if w_of(y_s) and roupa[y_s].sum() / w_of(y_s) < 0.35:  # linha de cima quase vazia = alças
    pts = []
    for lado in (XV < cx_v, XV >= cx_v):
        yy_, xx_ = np.where(roupa & lado); i = np.argmin(yy_); pts.append([xx_[i], yy_[i]])
    pts_alca = np.array(pts, float)
ombro_v = pts_alca[:, 1].mean() + 6
# cintura = linha mais estreita entre 35% e 70% da altura da roupa
larg = np.array([(lambda e: e[1] - e[0] if e else 1e9)(extensao(roupa, y)) for y in range(V.shape[0])], float)
faixa = np.arange(int(topo + 0.30 * (barra - topo)), int(topo + 0.62 * (barra - topo)))
cint_v = faixa[np.argmin(larg[faixa])]
e = extensao(roupa, cint_v); cint_cx_v, cint_mv = (e[0] + e[1]) / 2, (e[1] - e[0]) / 2
busto_v = (ombro_v + cint_v) / 2; eb = extensao(roupa, busto_v); busto_mv = (eb[1] - eb[0]) / 2
ombro_mv = abs(pts_alca[0, 0] - pts_alca[1, 0]) / 2
if not modelo and len(pv) >= 33 and pv[[11, 12], 2].min() > 0.5:
    # foto da roupa só até a cintura (sem quadril): ao menos os ombros vêm da pose
    ombro_v = pv[[11, 12], 1].mean(); ombro_mv = np.linalg.norm(pv[11, :2] - pv[12, :2]) / 2
    pts_alca = pv[[11, 12], :2].astype(float)
    # cintura pela proporção típica (ombro→quadril ≈ 2,5 × meia largura dos ombros)
    cint_v = int(min(ombro_v + 0.62 * 2.5 * ombro_mv, barra - 1))
    e = extensao(roupa, cint_v) or (cx_v - 0.7 * ombro_mv, cx_v + 0.7 * ombro_mv)
    cint_cx_v, cint_mv = (e[0] + e[1]) / 2, min((e[1] - e[0]) / 2, 0.9 * ombro_mv)
    busto_v = (ombro_v + cint_v) / 2; eb = extensao(roupa, busto_v) or e; busto_mv = (eb[1] - eb[0]) / 2
if modelo:
    # com modelo, ombro e cintura vêm do corpo dela (mesma regra usada na pessoa)
    ombro_v = pv[[11, 12], 1].mean(); quad_v = pv[[23, 24], 1].mean()
    ombro_mv = np.linalg.norm(pv[11, :2] - pv[12, :2]) / 2
    pts_alca = pv[[11, 12], :2].astype(float)
    cint_v = int(ombro_v + 0.62 * (quad_v - ombro_v))
    e = extensao(roupa, cint_v) or (cx_v - 0.7 * ombro_mv, cx_v + 0.7 * ombro_mv)
    cint_cx_v, cint_mv = (e[0] + e[1]) / 2, min((e[1] - e[0]) / 2, 0.9 * ombro_mv)
    busto_v = (ombro_v + cint_v) / 2; eb = extensao(roupa, busto_v) or e; busto_mv = (eb[1] - eb[0]) / 2

# ---------- pessoa: níveis equivalentes ----------
ombro_p = pp[[11, 12], 1].mean(); quad_p = pp[[23, 24], 1].mean()
tronco_p = (pc == 4) & pes_p & (YY < quad_p + 0.2 * (quad_p - ombro_p))  # roupa de cima (sem braços)
cint_p = ombro_p + 0.62 * (quad_p - ombro_p)
def meia(y, padrao):
    e = extensao(maior(tronco_p), y); return ((e[0] + e[1]) / 2, (e[1] - e[0]) / 2) if e else (pp[[11, 12], 0].mean(), padrao)
ombro_mp = np.linalg.norm(pp[11] - pp[12]) / 2
cint_cx_p, cint_mp = meia(cint_p, ombro_mp * 0.72)
cint_mp = min(cint_mp, 0.72 * ombro_mp)  # blusa folgada não é a cintura
busto_p = (ombro_p + cint_p) / 2; busto_cx_p, busto_mp = meia(busto_p, ombro_mp * 0.85)
kv = (cint_p - ombro_p) / max(cint_v - ombro_v, 1)
# sem modelo, a cintura do manequim/peça cortada pode enganar: confere com a escala pela largura dos ombros
kv_ombro = ombro_mp / max(ombro_mv, 1)
if not modelo and not 0.6 < kv / kv_ombro < 1.6:
    kv = kv_ombro
barra_p = cint_p + (barra - cint_v) * kv
tornoz = pp[[27, 28], 1].mean(); joelho = pp[[25, 26], 1].mean()
COMP = sys.argv[4] if len(sys.argv) > 4 else None  # coxa | joelho | midi | longo (informado no cadastro)
if COMP not in (None, 'coxa', 'joelho', 'midi', 'longo'): sys.exit(f'ERRO: comprimento inválido: {COMP} (use coxa, joelho, midi ou longo)')
alvo = {'coxa': quad_p + 0.45 * (joelho - quad_p), 'joelho': joelho + 0.06 * (tornoz - joelho),
        'midi': joelho + 0.55 * (tornoz - joelho), 'longo': tornoz - 0.005 * H}.get(COMP)
if alvo: barra_p = alvo
elif barra >= V.shape[0] - 3:  # peça cortada pela borda da foto: barra real desconhecida, usa altura de casaco
    barra_p = min(barra_p, quad_p + 0.3 * (quad_p - ombro_p))
# a barra nunca passa do tornozelo (ou do fim da foto) e fica pelo menos um pouco abaixo da cintura
lim_cima = min(tornoz, H * 1.05) if vis[[27, 28]].min() > 0.5 else H * 1.05
barra_p = float(max(cint_p + 0.2 * (quad_p - ombro_p), min(barra_p, lim_cima)))
print('comprimento', COMP, round(barra_p))
quad_cx_p = pp[[23, 24], 0].mean()

niv_v = [(pts_alca[:, 0].mean(), ombro_v, ombro_mv), (cx_v, busto_v, busto_mv), (cint_cx_v, cint_v, cint_mv)]
niv_p = [(pp[[11, 12], 0].mean(), ombro_p, ombro_mp), (busto_cx_p, busto_p, busto_mp), (cint_cx_p, cint_p, cint_mp)]
for fr in (0.33, 0.66, 1.0, 1.15):  # saia: unidade = meia cintura (preserva o rodado)
    niv_v.append((cint_cx_v, cint_v + fr * (barra - cint_v), cint_mv))
    niv_p.append((quad_cx_p, cint_p + fr * (barra_p - cint_p), cint_mp))
T = (-6, -3.5, -2.2, -1.4, -0.7, 0, 0.7, 1.4, 2.2, 3.5, 6)
src = np.array([[c + t * m, y] for c, y, m in niv_v for t in T])
dst = np.array([[c + t * m, y] for c, y, m in niv_p for t in T])
# acima do ombro: mantém as alças
src = np.vstack([src, [[c + t * ombro_mv, topo - 30] for c in [pts_alca[:, 0].mean()] for t in T]])
dst = np.vstack([dst, [[c + t * ombro_mp, ombro_p - (ombro_v - topo + 30) * kv] for c in [pp[[11, 12], 0].mean()] for t in T]])
if hasattr(PiecewiseAffineTransform, 'from_estimate'):
    t = PiecewiseAffineTransform.from_estimate(dst, src)
else:
    t = PiecewiseAffineTransform(); t.estimate(dst, src)
dw = lambda img, o=1: warp(img, t, output_shape=(H, W), order=o, preserve_range=True, cval=0)
rgb_w = dw(V.astype(np.float32)).astype(np.float32)
a_w = dw(f32(cv2.GaussianBlur(f32(roupa), (3, 3), 0)))

# ---------- pessoa sem a roupa original ----------
silh = pes_p
pele_p = np.isin(pc, (2, 3)); cabelo_p = pc == 1
def perto_segmentos(cadeias, r):
    m = np.zeros((H, W), np.uint8)
    for cad in cadeias:
        for a, b in zip(cad[:-1], cad[1:]):
            cv2.line(m, tuple(int(v) for v in pp[a]), tuple(int(v) for v in pp[b]), 1, int(r))
    return m.astype(bool)
zona_braco = perto_segmentos([(11, 13, 15), (12, 14, 16)], ombro_mp * 0.5)
roupa_p = ndi.binary_dilation((pc == 4) | (pc == 5) & (YY > ombro_p) & (YY < barra_p), iterations=4) & ~cabelo_p & ~np.isin(pc, (3,))
roupa_p &= ~(pele_p & ~ndi.binary_dilation(pc == 4, iterations=4))
# só tira a roupa original onde a peça nova cobre ou perto dela; abaixo da barra e nos braços, a roupa fica
perto = ndi.binary_dilation(a_w > 0.5, iterations=int(0.06 * H))
roupa_p &= perto & (YY < barra_p - 4) & ~(zona_braco & ~(a_w > 0.5))
coberto = a_w > 0.5
# pele onde a roupa saiu e o vestido não cobre (decote, coxas): inpaint a partir da pele vizinha
limpa = cv2.inpaint(P, (roupa_p).astype(np.uint8) * 255, 15, cv2.INPAINT_TELEA).astype(np.float32)
fora = roupa_p & ~silh
fundo = cv2.inpaint(P, ((silh | roupa_p)).astype(np.uint8) * 255, 9, cv2.INPAINT_TELEA).astype(np.float32)
limpa[fora] = fundo[fora]

def compor(base, cor, alfa): return cor * alfa[..., None] + base * (1 - alfa[..., None])

# braços e mãos (perto dos segmentos ombro-cotovelo-punho-dedos) ficam na frente
r = ombro_mp * 0.55
bracos = pele_p & perto_segmentos([(11, 13, 15, 19), (15, 17), (15, 21), (12, 14, 16, 20), (16, 18), (16, 22)], r) & (YY > ombro_p + 8)
frente = cv2.GaussianBlur(f32(bracos | cabelo_p | (pc == 3)), (3, 3), 0)

# ---------- modelo 2.5D: profundidade -> normais -> luz ----------
corpo = silh | coberto
dist = ndi.distance_transform_edt(corpo)
prof = cv2.GaussianBlur(np.sqrt(dist * 2 * dist.max() / 3).astype(np.float32), (0, 0), 6)
gy, gx = np.gradient(prof)
n = np.dstack([-gx, -gy, np.ones_like(prof) * 1.2]); n /= np.linalg.norm(n, axis=2, keepdims=True)
luz = np.array([-0.3, -0.45, 0.84]); luz /= np.linalg.norm(luz)
somb = 0.84 + 0.22 * np.clip((n * luz).sum(2), 0, 1)
sombra_b = cv2.GaussianBlur(np.roll(f32(bracos), 8, axis=1) * 0.5 + np.roll(f32(bracos), 8, axis=0) * 0.5, (0, 0), 7)
somb *= 1 - 0.35 * np.clip(sombra_b * 1.5, 0, 1) * (1 - frente)
cab = cv2.GaussianBlur(np.roll(f32(cabelo_p), 10, axis=0), (0, 0), 6)
somb *= 1 - 0.3 * np.clip(cab * 1.5, 0, 1) * (1 - frente)

# cor: aproxima o balanço de branco do fundo da roupa ao da foto da pessoa
labP = cv2.cvtColor(P, cv2.COLOR_BGR2LAB).astype(np.float32); labV = cv2.cvtColor(V, cv2.COLOR_BGR2LAB).astype(np.float32)
desvio = labP[pc == 0][:, 1:].mean(0) - labV[vc == 0][:, 1:].mean(0) if min((pc == 0).sum(), (vc == 0).sum()) > 100 else np.zeros(2)
lab = cv2.cvtColor(np.clip(rgb_w, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
lab[..., 1:] += desvio * 0.5
cor = cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32) * somb[..., None]
# nitidez/grão iguais aos da foto da pessoa
ruido_p = (P.astype(np.float32) - cv2.GaussianBlur(P.astype(np.float32), (0, 0), 1.5))[pc == 0].std()
cor = cv2.GaussianBlur(cor, (0, 0), 0.5) + np.random.default_rng(1).normal(0, max(1.0, ruido_p), cor.shape)
a_d = cv2.GaussianBlur(a_w, (0, 0), 0.8)

saida = compor(limpa, cor, a_d)
# sombra de contato da saia nas coxas
saia = cv2.GaussianBlur(np.roll(a_w, 10, axis=0), (0, 0), 6) * (1 - a_d) * silh
saida *= (1 - 0.35 * np.clip(saia, 0, 1))[..., None]
saida = compor(saida, P.astype(np.float32), frente)

# colagem simples para comparar
x, y, w, h = cv2.boundingRect(roupa.astype(np.uint8))
s = (barra_p - ombro_p) / (barra - ombro_v); pec = cv2.resize(V[y:y + h, x:x + w], None, fx=s, fy=s)
m = cv2.resize(f32(roupa[y:y + h, x:x + w]), None, fx=s, fy=s)
col = P.astype(np.float32).copy(); ox = int(pp[[11, 12], 0].mean() - (pts_alca[:, 0].mean() - x) * s); oy = int(ombro_p - (ombro_v - y) * s)
# recorta a peça nos limites da foto (ox/oy podem ser negativos ou passar da borda)
y0, x0 = max(oy, 0), max(ox, 0); y1, x1 = min(oy + pec.shape[0], H), min(ox + pec.shape[1], W)
if y1 > y0 and x1 > x0:
    sl = (slice(y0 - oy, y1 - oy), slice(x0 - ox, x1 - ox))
    col[y0:y1, x0:x1] = compor(col[y0:y1, x0:x1], pec[sl].astype(np.float32), m[sl])

cv2.imwrite(D + f'{OUT}_colagem.png', np.clip(col, 0, 255).astype(np.uint8))
cv2.imwrite(D + f'{OUT}_final.png', np.clip(saida, 0, 255).astype(np.uint8))
cv2.imwrite(D + f'{OUT}_limpa.png', np.clip(limpa, 0, 255).astype(np.uint8))
np.save(D + f'{OUT}_prof.npy', prof); np.save(D + f'{OUT}_alfa.npy', a_w)
print('medidas', dict(cint_mv=cint_mv, cint_mp=cint_mp, busto_mv=busto_mv, busto_mp=busto_mp, ombro_mv=ombro_mv, ombro_mp=ombro_mp, kv=kv, quad=np.linalg.norm(pp[23]-pp[24])/2)); print('ok', dict(ombro_v=ombro_v, cint_v=cint_v, barra=barra, ombro_p=ombro_p, cint_p=cint_p, barra_p=barra_p))
