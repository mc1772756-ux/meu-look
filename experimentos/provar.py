"""Prova virtual sem IA generativa, em etapas, para comparar:
A colagem | B pose + apagar roupa original | C oclusão (braços/cabelo na frente) + decote com pele
D modelo 2.5D do corpo: sombreamento, sombras de contato, cor e grão."""
import json, numpy as np, cv2
from scipy import ndimage as ndi
from skimage.transform import PiecewiseAffineTransform, warp

import os; D = os.environ.get('VTO_DIR', '/tmp/vto').rstrip('/') + '/'
P = cv2.imread(D + 'pessoa.png'); V = cv2.imread(D + 'vestido.png')
pc, vc = np.load(D + 'pessoa_cls.npy'), np.load(D + 'vestido_cls.npy')
pp = np.array(json.load(open(D + 'pessoa_pose.json')))[:, :2]
vp = np.array(json.load(open(D + 'vestido_pose.json')))[:, :2]
H, W = P.shape[:2]
f32 = lambda m: m.astype(np.float32)

def maior(m):
    n, lab, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8))
    return lab == 1 + np.argmax(st[1:, cv2.CC_STAT_AREA]) if n > 1 else m.astype(bool)

# ---------- 1. Vestido: máscara limpa + preenche buracos (mão no quadril, fenda) ----------
roupa = maior(vc == 4)
cheio = ndi.binary_fill_holes(cv2.morphologyEx(roupa.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((31, 31), np.uint8)))
# o braço da modelo fica fora do vestido; não deixa o fechamento "colar" o braço
braco_v = (vc == 2) & ~ndi.binary_erosion(cheio, iterations=12)
cheio &= ~braco_v
# decote: pele da modelo entre os ombros, acima da cintura -> vira pele da usuária
ombro_y = vp[[11, 12], 1].mean(); cintura_y = vp[[23, 24], 1].mean()
xs = sorted(vp[[11, 12], 0])
decote = (vc == 2) & ~roupa
yy, xx = np.mgrid[:V.shape[0], :V.shape[1]]
decote &= (yy > ombro_y - 40) & (yy < (ombro_y + cintura_y) / 2) & (xx > xs[0] + 15) & (xx < xs[1] - 15)
decote = maior(decote) if decote.any() else decote
# ombro escondido pelo cabelo da modelo: reconstrói espelhando o outro lado
cx_v = vp[[11, 12], 0].mean()
espelho_x = np.clip((2 * cx_v - xx).astype(int), 0, V.shape[1] - 1)
cheio_esp = cheio[yy, espelho_x]
oculto = cheio_esp & ~cheio & (vc == 1) & (yy > ombro_y - 45) & (yy < cintura_y)
oculto = cv2.morphologyEx(oculto.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)).astype(bool) & cheio_esp
V = V.copy(); V[oculto] = V[yy, espelho_x][oculto]
cheio |= oculto
roupa = roupa | oculto
buracos = cheio & ~roupa & ~decote
tecido = cv2.inpaint(V, buracos.astype(np.uint8) * 255, 9, cv2.INPAINT_TELEA)
cheio |= decote

# ---------- 2. Deformação guiada pela pose (piecewise affine) ----------
def guias(p, largura_saia):
    """Pontos de controle: ombros, cintura, quadril, joelhos, tornozelos, barra.
    Abaixo do quadril a largura vem do quadril (saia solta não segue as pernas)."""
    L, R = p[[11, 12]], p[[23, 24]]
    ombro_c, quad_c = L.mean(0), R.mean(0)
    lo, lq = np.linalg.norm(L[0] - L[1]), largura_saia
    tor = quad_c[1] - ombro_c[1]
    pes_c = p[[27, 28]].mean(0); joe_c = p[[25, 26]].mean(0)
    niveis = [  # (centro, meia-largura)
        (ombro_c + [0, -0.18 * tor], lo * 0.45), (ombro_c, lo * 0.5), (ombro_c + [0, 0.45 * tor], lo * 0.45),
        (quad_c, lq * 0.5), (joe_c * [1, 1], lq * 0.55), (pes_c, lq * 0.6), (pes_c + [0, 0.12 * tor], lq * 0.62)]
    out = []
    for c, m in niveis:
        for t in (-2.2, -1.4, -0.7, 0, 0.7, 1.4, 2.2):
            out.append([c[0] + t * m, c[1]])
    return np.array(out)

lq_p = np.linalg.norm(pp[23] - pp[24]); lq_v = np.linalg.norm(vp[23] - vp[24])
src, dst = guias(vp, lq_v), guias(pp, lq_p)
# centro das pernas da modelo está deslocado (passo): alinhe só o x médio por nível
borda = lambda w, h: np.array([[0, 0], [w, 0], [0, h], [w, h], [w / 2, 0], [w / 2, h], [0, h / 2], [w, h / 2]], float)
k = (dst[3 * 7 + 3, 1] - dst[1 * 7 + 3, 1]) / (src[3 * 7 + 3, 1] - src[1 * 7 + 3, 1])
src = np.vstack([src, borda(V.shape[1], V.shape[0])])
dst = np.vstack([dst, (borda(V.shape[1], V.shape[0]) - src[1 * 7 + 3]) * k + dst[1 * 7 + 3]])
t = PiecewiseAffineTransform(); t.estimate(dst, src)  # mapeia saída -> entrada

def deformar(img, ordem=1):
    return warp(img, t, output_shape=(H, W), order=ordem, preserve_range=True)

rgb_w = deformar(tecido.astype(np.float32)).astype(np.float32)
a_w = deformar(f32(cv2.GaussianBlur(f32(cheio), (3, 3), 0)))
dec_w = deformar(f32(decote)) > 0.5

# ---------- A: colagem simples (para comparar) ----------
def colagem():
    x, y, w, h = cv2.boundingRect(roupa.astype(np.uint8))
    s = (pp[27:29, 1].mean() - pp[11:13, 1].mean() + 60) / h
    pec = cv2.resize(V[y:y + h, x:x + w], None, fx=s, fy=s); m = cv2.resize(f32(roupa[y:y + h, x:x + w]), None, fx=s, fy=s)
    o = P.astype(np.float32).copy(); cx = int(pp[[11, 12], 0].mean()) - pec.shape[1] // 2; cy = int(pp[[11, 12], 1].mean()) - 30
    hh, ww = min(pec.shape[0], H - cy), min(pec.shape[1], W - cx)
    o[cy:cy + hh, cx:cx + ww] = pec[:hh, :ww] * m[:hh, :ww, None] + o[cy:cy + hh, cx:cx + ww] * (1 - m[:hh, :ww, None])
    return o.astype(np.uint8)

# ---------- 3. Pessoa sem a roupa original ----------
pele_p = np.isin(pc, (2, 3)); cabelo_p = pc == 1
roupa_p = ndi.binary_dilation(pc == 4, iterations=3) & ~pele_p & ~cabelo_p
fundo_cor = np.median(P[pc == 0].reshape(-1, 3), axis=0)
limpa = P.astype(np.float32).copy()
limpa[roupa_p] = fundo_cor  # fundo de estúdio liso: cor do fundo
silh = np.load(D + 'pessoa_pessoa.npy') > 127
YY = np.mgrid[:H, :W][0]
expo = roupa_p & silh & (YY < pp[[23, 24], 1].mean()) & (YY < pp[[11, 12], 1].mean() + 60)
expo &= np.abs(np.mgrid[:H, :W][1] - pp[[11, 12], 0].mean()) < np.linalg.norm(pp[11] - pp[12]) * 0.42
pele_cor = np.median(P[pc == 2].reshape(-1, 3), axis=0)
limpa[expo] = pele_cor
lim_u8 = limpa.astype(np.uint8)
borda_pele = cv2.GaussianBlur(lim_u8, (0, 0), 3)
limpa[expo] = borda_pele[expo]

def compor(base, cor, alfa):
    return (cor * alfa[..., None] + base.astype(np.float32) * (1 - alfa[..., None]))

# pele da usuária: tom médio para recolorir o decote
def recolorir_pele(rgb, mask):
    lab = cv2.cvtColor(np.clip(rgb, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    alvo = cv2.cvtColor(P, cv2.COLOR_BGR2LAB).astype(np.float32)[pc == 3]
    src_ = cv2.cvtColor(V, cv2.COLOR_BGR2LAB).astype(np.float32)[decote]
    for c in range(3):
        lab[..., c][mask] = (lab[..., c][mask] - src_[:, c].mean()) / (src_[:, c].std() + 1e-3) * alvo[:, c].std() + alvo[:, c].mean()
    return cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)

# ---------- B: pose + remove roupa original ----------
B = compor(limpa, rgb_w, a_w)
# ---------- C: oclusão + decote com o tom de pele dela ----------
cor_c = recolorir_pele(rgb_w, dec_w)
C = compor(limpa, cor_c, a_w)
frente = (pele_p & (YY > pp[[11, 12], 1].mean() + 10) & (YY < pp[[23, 24], 1].mean() + 20)) | cabelo_p | (pc == 3)
frente = cv2.GaussianBlur(f32(frente), (3, 3), 0)
C = compor(C, P.astype(np.float32), frente)

# ---------- D: modelo 2.5D do corpo (inflar silhueta -> profundidade -> normais) ----------
corpo = ((P_m := np.load(D + 'pessoa_pessoa.npy')) > 127) | (a_w > 0.5)
dist = ndi.distance_transform_edt(corpo)
prof = np.sqrt(np.clip(dist, 0, None) * 2 * dist.max() / 3)  # perfil arredondado
prof = cv2.GaussianBlur(prof.astype(np.float32), (0, 0), 6)
gy, gx = np.gradient(prof)
n = np.dstack([-gx, -gy, np.ones_like(prof) * 1.2]); n /= np.linalg.norm(n, axis=2, keepdims=True)
luz = np.array([-0.35, -0.45, 0.82]); luz /= np.linalg.norm(luz)
lamb = np.clip((n * luz).sum(2), 0, 1)
somb = 0.80 + 0.26 * lamb  # sombreamento do volume do corpo
# sombra dos braços cruzados sobre o vestido (oclusão ambiente deslocada para baixo)
bracos = f32(pele_p & (np.mgrid[:H, :W][0] > pp[[11, 12], 1].mean() + 10) & (np.mgrid[:H, :W][0] < pp[[23, 24], 1].mean()))
sombra_b = cv2.GaussianBlur(np.roll(bracos, 10, axis=0), (0, 0), 9)
somb = somb * (1 - 0.45 * np.clip(sombra_b * 1.6, 0, 1) * (1 - frente))
# sombra do cabelo/pescoço no decote
cab = cv2.GaussianBlur(np.roll(f32(cabelo_p | (pc == 3)), 12, axis=0), (0, 0), 7)
somb = somb * (1 - 0.3 * np.clip(cab * 1.5, 0, 1) * (1 - frente))
# harmoniza cor: luz de estúdio neutra -> tira o tom quente da foto externa e ajusta contraste
lab = cv2.cvtColor(np.clip(cor_c, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
m = a_w > 0.5
neutro = cv2.cvtColor(P, cv2.COLOR_BGR2LAB).astype(np.float32)[pc == 0].mean(0)
lab[..., 1][m & ~dec_w] -= (lab[..., 1][m & ~dec_w].mean() - 128) * 0.25
lab[..., 2][m & ~dec_w] -= (lab[..., 2][m & ~dec_w].mean() - 128) * 0.35
cor_d = cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)
cor_d = cor_d * somb[..., None]
# nitidez igual à da foto dela (foto original é pequena e suave) + grão
cor_d = cv2.GaussianBlur(cor_d, (0, 0), 0.55)
rng = np.random.default_rng(1); cor_d += rng.normal(0, 2.2, cor_d.shape)
# borda: suaviza 1–2 px
a_d = cv2.GaussianBlur(a_w, (0, 0), 0.8)
Dimg = compor(limpa, cor_d, a_d)
# sombra de contato do vestido no fundo/pernas logo abaixo da barra e nas laterais
saia = cv2.GaussianBlur(np.roll(a_w, 6, axis=0), (0, 0), 7) * (1 - a_d)
Dimg *= (1 - 0.12 * np.clip(saia, 0, 1) * (YY > pp[[27, 28], 1].mean() - 40))[..., None]
Dimg = compor(Dimg, P.astype(np.float32), frente)

for nome, img in {'A_colagem': colagem(), 'B_pose': B, 'C_oclusao': C, 'D_3d': Dimg}.items():
    cv2.imwrite(D + f'{nome}.png', np.clip(img, 0, 255).astype(np.uint8))
np.save(D + 'prof.npy', prof); np.save(D + 'alfa_vestido.npy', a_w)
cv2.imwrite(D + 'cor_vestido_3d.png', np.clip(cor_d, 0, 255).astype(np.uint8))
print('ok')
