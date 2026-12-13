/** Fotos sintéticas de um corpo com medidas conhecidas (usadas nos testes). */
import type { Pose } from '../silhueta';

/** Meia-largura e meia-profundidade (fração da altura) em função de t (0 = cabeça, 1 = pés). */
export function forma(t: number): { rx: number; rz: number; pernas: boolean; afast: number } {
  const lerp = (a: number, b: number, u: number) => a + (b - a) * Math.min(1, Math.max(0, u));
  if (t < 0.12) { const u = Math.sin((t / 0.12) * Math.PI); return { rx: 0.055 * Math.max(0.3, u), rz: 0.065 * Math.max(0.3, u), pernas: false, afast: 0 }; }
  if (t < 0.16) return { rx: 0.03, rz: 0.035, pernas: false, afast: 0 }; // pescoço
  if (t < 0.2) return { rx: lerp(0.03, 0.12, (t - 0.16) / 0.04), rz: 0.06, pernas: false, afast: 0 }; // ombros
  if (t < 0.36) return { rx: lerp(0.12, 0.1, (t - 0.2) / 0.16), rz: lerp(0.075, 0.068, (t - 0.2) / 0.16), pernas: false, afast: 0 }; // busto
  if (t < 0.45) return { rx: lerp(0.1, 0.075, (t - 0.36) / 0.04), rz: lerp(0.068, 0.055, (t - 0.36) / 0.06), pernas: false, afast: 0 }; // cintura
  if (t < 0.53) return { rx: lerp(0.075, 0.115, (t - 0.42) / 0.07), rz: lerp(0.055, 0.075, (t - 0.42) / 0.08), pernas: false, afast: 0 }; // quadril
  // pernas
  const u = (t - 0.53) / 0.47;
  return { rx: lerp(0.052, 0.022, u), rz: lerp(0.06, 0.028, u), pernas: true, afast: lerp(0.06, 0.05, u) };
}

export const PAREDE = [228, 226, 220], CHAO = [140, 128, 115], PELE = [205, 150, 125];

/** Imagem RGBA w×h com o corpo de altura `alt` px na pose pedida. */
export function fotoSintetica(pose: Pose, w = 240, h = 420, alt = 360): Uint8ClampedArray {
  const px = new Uint8ClampedArray(w * h * 4);
  const topo = 30, cx = w / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const c = y > topo + alt - 25 ? CHAO : PAREDE;
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
  }
  const lado = pose === 'direita' || pose === 'esquerda';
  const sentido = pose === 'esquerda' ? -1 : 1;
  for (let y = topo; y < topo + alt; y++) {
    const t = (y - topo + 0.5) / alt;
    const f = forma(t);
    const pinta = (a: number, b: number) => {
      for (let x = Math.round(a); x <= Math.round(b); x++) {
        if (x < 0 || x >= w) continue;
        const i = (y * w + x) * 4;
        px[i] = PELE[0]; px[i + 1] = PELE[1]; px[i + 2] = PELE[2];
      }
    };
    if (lado) {
      // pés apontam para a frente nas últimas linhas
      const pe = t > 0.975 ? 0.04 * alt * sentido : 0;
      pinta(cx - f.rz * alt + Math.min(0, pe), cx + f.rz * alt + Math.max(0, pe));
    } else if (f.pernas) {
      pinta(cx - f.afast * alt - f.rx * alt, cx - f.afast * alt + f.rx * alt);
      pinta(cx + f.afast * alt - f.rx * alt, cx + f.afast * alt + f.rx * alt);
    } else pinta(cx - f.rx * alt, cx + f.rx * alt);
  }
  return px;
}

/** Desfoque 3×3 repetido (imita foto real com bordas suaves). */
export function borrar(px: Uint8ClampedArray, w: number, h: number, vezes = 2): Uint8ClampedArray {
  let a = px;
  for (let v = 0; v < vezes; v++) {
    const o = new Uint8ClampedArray(a);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) for (let c = 0; c < 3; c++) {
      let s = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += a[((y + dy) * w + x + dx) * 4 + c];
      o[(y * w + x) * 4 + c] = s / 9;
    }
    a = o;
  }
  return a;
}
