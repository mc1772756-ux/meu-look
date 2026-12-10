"""Renderiza o modelo 2.5D (silhueta inflada) do corpo com o vestido como textura, em 3 ângulos."""
import numpy as np, cv2, matplotlib
matplotlib.use('Agg'); import matplotlib.pyplot as plt
import os; D = os.environ.get('VTO_DIR', '/tmp/vto').rstrip('/') + '/'
prof = np.load(D + 'prof.npy'); img = cv2.cvtColor(cv2.imread(D + 'D_3d.png'), cv2.COLOR_BGR2RGB)
corpo = (np.load(D + 'pessoa_pessoa.npy') > 127) | (np.load(D + 'alfa_vestido.npy') > 0.5)
y0, y1, x0, x1 = 20, 1010, 260, 760
s = 4
Z = prof[y0:y1:s, x0:x1:s]; C = img[y0:y1:s, x0:x1:s] / 255.0; M = corpo[y0:y1:s, x0:x1:s]
Y, X = np.mgrid[y0:y1:s, x0:x1:s]
Zm = np.where(M, Z, np.nan)
fig = plt.figure(figsize=(15, 8), facecolor='white')
for i, (az, tit) in enumerate([(-90, 'Frente'), (-60, '3/4'), (-15, 'Perfil')]):
    ax = fig.add_subplot(1, 3, i + 1, projection='3d')
    ax.plot_surface(X, Zm * 1.0, -Y, facecolors=C, rstride=1, cstride=1, linewidth=0, antialiased=False, shade=True)
    ax.view_init(elev=8, azim=az); ax.set_box_aspect((x1 - x0, 260, y1 - y0)); ax.set_axis_off(); ax.set_title(tit, fontsize=14)
plt.tight_layout(); plt.savefig(D + 'modelo3d.png', dpi=80)
# mapa de profundidade e normais (o "modelo" usado no sombreamento)
gy, gx = np.gradient(cv2.GaussianBlur(prof.astype(np.float32), (0, 0), 2))
n = np.dstack([-gx, -gy, np.ones_like(prof)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
nm = ((n * 0.5 + 0.5) * 255).astype(np.uint8); nm[~corpo] = 255
pm = cv2.applyColorMap((prof / prof.max() * 255).astype(np.uint8), cv2.COLORMAP_MAGMA); pm[~corpo] = 255
cv2.imwrite(D + 'modelo_mapas.png', cv2.resize(np.hstack([pm[20:1010, 260:760], cv2.cvtColor(nm, cv2.COLOR_RGB2BGR)[20:1010, 260:760]]), None, fx=.5, fy=.5))
