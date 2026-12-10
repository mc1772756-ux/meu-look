"""Gera fotos (silhuetas) de corpos sintéticos realistas em 8 ângulos + medidas reais de fita."""
import sys, json, numpy as np
from PIL import Image
sys.path.insert(0, '/tmp/c3d/exp')
from fotos import corte, fita
rng = np.random.default_rng(int(sys.argv[2]) if len(sys.argv) > 2 else 7)
A = 900; W, H = 900, 1000; TOP = 50
def lerp(pts, t):
    ts = [p[0] for p in pts]
    return {k: float(np.interp(t, ts, [p[1][k] for p in pts])) for k in pts[0][1]}
def corpo(k, busto, gluteo, barriga):
    # âncoras do tronco (t = fração da altura a partir do chão): a, b em fração de A
    tr = [(0.47, dict(a=.100*k, b=.066*k, bu=0, gl=gluteo*.6, be=0)),
          (0.52, dict(a=.106*k, b=.070*k, bu=0, gl=gluteo, be=0)),
          (0.56, dict(a=.100*k, b=.066*k, bu=0, gl=gluteo*.7, be=barriga*.5)),
          (0.63, dict(a=.076*k**1.3, b=.056*k**1.3, bu=0, gl=0, be=barriga)),
          (0.68, dict(a=.082*k, b=.058*k, bu=busto*.3, gl=0, be=barriga*.4)),
          (0.725, dict(a=.090*k, b=.060*k, bu=busto, gl=0, be=0)),
          (0.78, dict(a=.095*k, b=.055*k, bu=busto*.2, gl=0, be=0)),
          (0.815, dict(a=.105*k, b=.050*k, bu=0, gl=0, be=0)),
          (0.83, dict(a=.05, b=.04, bu=0, gl=0, be=0)),
          (0.845, dict(a=.03, b=.033, bu=0, gl=0, be=0)),
          (0.865, dict(a=.03, b=.035, bu=0, gl=0, be=0))]
    return tr
def secoes(t, tr, k, emT=False):
    parts, torso = [], None
    if 0.47 <= t <= 0.865:
        p = lerp(tr, t)
        torso = corte(p['a']*A, p['b']*A, n=2.3, busto=p['bu']*A/100, gluteo=p['gl']*A/100, barriga=p['be']*A/100)
        parts.append(torso)
    if t > 0.865:  # cabeça
        u = (t - 0.865) / 0.135; f = np.sqrt(max(0, 1 - (2*u-1)**2))
        parts.append(corte(max(.03, .047*f)*A, max(.033, .056*f)*A) + [0, .008*A])
    if t < 0.49:  # pernas
        u = (0.49 - t) / 0.49
        r = np.interp(u, [0, .5, .65, .92, 1], [.055*k, .036*k, .035*k, .021, .022])
        for sx in (-1, 1):
            cx = sx * np.interp(u, [0, 1], [.052*k, .045]) * A
            sec = corte(r*A, r*A*1.05) + [cx, 0]
            if u > .96: sec = corte(r*A, .06*A) + [cx, .035*A]  # pé
            parts.append(sec)
    if emT and 0.795 <= t <= 0.835:  # braços em T (abertos na altura dos ombros)
        for sx in (-1, 1):
            xs = np.linspace(0.09*k*A, (0.09*k + 0.36)*A, 40)
            ret = np.concatenate([np.stack([xs, np.full(40, -.02*A)], 1), np.stack([xs[::-1], np.full(40, .02*A)], 1)])
            parts.append(ret * [sx, 1])
    if 0.47 <= t <= 0.80 and not emT:  # braços em A (30°)
        d = (0.80 - t) / np.cos(np.radians(30))
        if d <= 0.36:
            r = np.interp(d, [0, .36], [.022, .015])
            for sx in (-1, 1):
                cx = sx * (0.098*k + (0.80 - t)*np.tan(np.radians(30)) + 0.01) * A
                parts.append(corte(r*A/np.cos(np.radians(30)), r*A) + [cx, 0])
    return parts, torso
def gerar(nome, k, busto, gluteo, barriga, ruido_ang=0.0):
    tr = corpo(k, busto, gluteo, barriga)
    angs = {'frente':0,'frente-direita':45,'direita':90,'costas-direita':135,'costas':180,'costas-esquerda':225,'esquerda':270,'frente-esquerda':315}
    imgs = {p: np.zeros((H, W), bool) for p in angs}
    real = []
    for row in range(A):
        t = 1 - (row + 0.5) / A
        parts, torso = secoes(t, tr, k)
        partsT, _ = secoes(t, tr, k, True)
        if torso is not None or t < 0.49:
            hull = torso if torso is not None else np.vstack(parts[:2])
            real.append((t, fita(hull) / A * 165))
        for p, ang in angs.items():
            ph = np.radians(ang + rng.normal(0, ruido_ang))
            u = np.array([np.cos(ph), np.sin(ph)])
            for q in (partsT if ang % 90 else parts):
                d = q @ u
                imgs[p][TOP+row, int(W/2 + d.min()):int(W/2 + d.max())+1] = True
    for p, m in imgs.items():
        a = np.zeros((H, W, 4), np.uint8); a[...] = (228, 226, 220, 255); a[m] = (205, 150, 125, 255)
        Image.fromarray(a).save(f'/tmp/c3d/sint/{nome}_{p}.png')
        open(f'/tmp/c3d/sint/{nome}_{p}.rgba', 'wb').write(a.tobytes())
    real = np.array(real)
    band = lambda a, b: real[(real[:,0] >= a) & (real[:,0] <= b), 1]
    json.dump(dict(busto=band(.69,.76).max(), cintura=band(.59,.66).min(), quadril=band(.47,.56).max()), open(f'/tmp/c3d/sint/{nome}.json','w'))
import os; os.makedirs('/tmp/c3d/sint', exist_ok=True)
ruido = float(sys.argv[1]) if len(sys.argv) > 1 else 0
if __name__ == "__main__":
  pass
for nome, k, bu, gl, be in [('magra', .88, 1.2, 1.0, 0), ('media', 1.0, 2.2, 2.0, .8), ('curvas', 1.05, 3.2, 3.2, .5), ('plus', 1.3, 3.0, 2.5, 3.0)]:
    gerar(nome, k, bu, gl, be, ruido)
    print(nome, json.load(open(f'/tmp/c3d/sint/{nome}.json')))
