"""Quantas fotos? Cortes do corpo realistas (superelipse + busto/glúteo/barriga), fita = fecho convexo.
Compara estimadores e número de ângulos com erros de foto simulados."""
import numpy as np
rng = np.random.default_rng(1)
T = np.linspace(0, 2*np.pi, 720, endpoint=False)

def corte(a, b, n=2.0, busto=0.0, gluteo=0.0, barriga=0.0, rot=0.0):
    c, s = np.cos(T), np.sin(T)
    r = (np.abs(c/a)**n + np.abs(s/b)**n) ** (-1/n)
    g = lambda mu, sd: np.exp(-0.5*((np.angle(np.exp(1j*(T-mu))))/sd)**2)
    r = r + busto*(g(np.pi/2-0.45, 0.28) + g(np.pi/2+0.45, 0.28)) + gluteo*(g(-np.pi/2-0.5, 0.35) + g(-np.pi/2+0.5, 0.35)) + barriga*g(np.pi/2, 0.5)
    x, z = r*np.cos(T+rot), r*np.sin(T+rot)
    return np.stack([x, z], 1)

def fita(p):  # perímetro do fecho convexo (a fita passa por cima das reentrâncias)
    pts = sorted(map(tuple, p))
    def cross(o, a, b): return (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0])
    lo, up = [], []
    for q in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], q) <= 0: lo.pop()
        lo.append(q)
    for q in reversed(pts):
        while len(up) >= 2 and cross(up[-2], up[-1], q) <= 0: up.pop()
        up.append(q)
    h = np.array(lo[:-1] + up[:-1])
    return np.sum(np.linalg.norm(h - np.roll(h, -1, 0), axis=1))

def largura(p, phi):  # largura da silhueta numa foto tirada do ângulo phi (0 = de frente)
    u = np.array([np.cos(phi), np.sin(phi)])
    d = p @ u
    return d.max() - d.min()

def ramanujan(a, b): return np.pi*(3*(a+b) - np.sqrt((3*a+b)*(a+3*b)))

def estimar(p, nfotos, ruido_ang, ruido_larg, rep=1):
    """nfotos em volta (passo 360/n). Devolve (elipse 2 eixos, Cauchy, elipse ajustada)."""
    angs = np.arange(nfotos) * 2*np.pi/nfotos
    dirs, ws = [], []
    for a in angs:
        for _ in range(rep):
            ar = a + rng.normal(0, ruido_ang)
            w = largura(p, ar) * (1 + rng.normal(0, ruido_larg))
            dirs.append(a % np.pi); ws.append(w)  # o app só sabe o ângulo pedido
    dirs, ws = np.array(dirs), np.array(ws)
    # 1) como hoje: frente (largura em x) e lado (em z)
    wf = ws[np.isclose(dirs, 0)].mean(); wl = ws[np.isclose(dirs, np.pi/2)].mean() if np.any(np.isclose(dirs, np.pi/2)) else wf
    e2 = ramanujan(wf/2, wl/2)
    # 2) Cauchy: perímetro convexo = π · largura média em todas as direções
    ud = np.unique(np.round(dirs, 6))
    wm = np.array([ws[np.isclose(dirs, d)].mean() for d in ud])
    cau = np.pi * wm.mean()
    # 3) elipse geral ajustada às larguras (w² = 4(A c² + 2B cs + C s²)), perímetro de Ramanujan
    if len(ud) >= 3:
        M = np.stack([np.cos(ud)**2, 2*np.cos(ud)*np.sin(ud), np.sin(ud)**2], 1)
        A, B, C = np.linalg.lstsq(M, (wm/2)**2, rcond=None)[0]
        ev = np.clip(np.linalg.eigvalsh([[A, B], [B, C]]), 1e-6, None)
        ef = ramanujan(*np.sqrt(ev))
    else: ef = e2
    return e2, cau, ef

# corpos: (nome, busto, cintura, quadril) em cm de semi-eixos + formas
corpos = []
for _ in range(300):
    k = rng.uniform(0.85, 1.35)   # magra a plus
    busto = corte(15*k*rng.uniform(.9,1.1), 9.5*k*rng.uniform(.9,1.1), n=rng.uniform(2, 2.6), busto=rng.uniform(0.5, 3.5)*k, rot=rng.normal(0, .06))
    cint = corte(12.5*k**1.3*rng.uniform(.9,1.1), 9*k**1.3*rng.uniform(.9,1.1), n=rng.uniform(1.9, 2.3), barriga=rng.uniform(0, 2.5)*k**2, rot=rng.normal(0, .06))
    quad = corte(17.5*k*rng.uniform(.9,1.1), 11*k*rng.uniform(.9,1.1), n=rng.uniform(2, 2.5), gluteo=rng.uniform(0.5, 3.5)*k, rot=rng.normal(0, .06))
    corpos.append((busto, cint, quad))

def avaliar(nfotos, ra, rl, rep=1, estim=1):
    err = {'busto': [], 'cintura': [], 'quadril': []}
    for b, c, q in corpos:
        for nome, p in zip(err, (b, c, q)):
            v = estimar(p, nfotos, ra, rl, rep)[estim]
            err[nome].append(abs(v - fita(p)))
    return {k: (np.mean(v), np.percentile(v, 90)) for k, v in err.items()}

def main():
    ra, rl = np.radians(6), 0.02  # giro errado ~6°, borda/pose/respiração ~2%
    print('Erro médio / pior 10% (cm). Ruído: giro ±6°, largura ±2%')
    for nome, est in [('elipse 2 eixos (hoje)', 0), ('Cauchy', 1), ('elipse ajustada', 2)]:
        for n in [4, 6, 8, 12]:
            if est == 0 and n not in (4, 8): continue
            r = avaliar(n, ra, rl, 1, est)
            print(f'{nome:24s} {n:2d} fotos: ' + '  '.join(f'{k} {m:4.1f}/{p:4.1f}' for k, (m, p) in r.items()))
    print('Repetir cada foto 2x (média):')
    for n in [4, 8]:
        r = avaliar(n, ra, rl, 2, 1 if n > 4 else 0)
        print(f'{"":24s} {n:2d}x2 fotos: ' + '  '.join(f'{k} {m:4.1f}/{p:4.1f}' for k, (m, p) in r.items()))
    print('Sem ruído (só o limite do método):')
    for n in [4, 6, 8, 12]:
        r = avaliar(n, 0, 0, 1, 1 if n > 4 else 0)
        print(f'{"":24s} {n:2d} fotos: ' + '  '.join(f'{k} {m:4.1f}/{p:4.1f}' for k, (m, p) in r.items()))


if __name__ == "__main__":
    main()
