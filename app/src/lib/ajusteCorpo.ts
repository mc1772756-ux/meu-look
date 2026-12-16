/**
 * Encaixa uma peça (recorte com fundo transparente) no corpo da pessoa na foto:
 * mede pescoço, ombros e barra pela silhueta, deforma a peça linha a linha para a largura do tronco
 * e repete (aumenta ou reduz) até cobrir o tronco sem passar do corpo. Sem ML: usa a máscara de `segmentarPessoa`.
 */
import type { Mascara } from './silhueta';

export type Rgba = { px: Uint8ClampedArray; w: number; h: number };
export type Tronco = {
  topo: number; base: number; pescocoY: number; ombroY: number; ombroW: number;
  /** extremos do corpo por linha (−1 onde não há corpo) e centro suavizado */
  L: Int32Array; R: Int32Array; centro: Float32Array;
};
export type Ajuste = { saida: Rgba; cobertura: number; excesso: number; iteracoes: number; barraY: number };
export type Comprimento = 'cropped' | 'normal' | 'longa';

const COMP: Record<Comprimento, number> = { cropped: 0.8, normal: 1.25, longa: 1.5 };

function suavizar(v: number[], r: number): number[] {
  return v.map((_, i) => {
    let s = 0, n = 0;
    for (let k = Math.max(0, i - r); k <= Math.min(v.length - 1, i + r); k++) { s += v[k]; n++; }
    return s / n;
  });
}

/** Pescoço, ombros e largura dos ombros pela silhueta. null se não achar uma pessoa de pé. */
export function medirTronco(k: Mascara): Tronco | null {
  const { m, w, h } = k;
  const L = new Int32Array(h).fill(-1), R = new Int32Array(h).fill(-1);
  let topo = -1, base = -1;
  for (let y = 0; y < h; y++) {
    let a = -1, b = -1;
    for (let x = 0; x < w; x++) if (m[y * w + x]) { if (a < 0) a = x; b = x; }
    L[y] = a; R[y] = b;
    if (a >= 0) { if (topo < 0) topo = y; base = y; }
  }
  if (topo < 0) return null;
  const H = base - topo + 1;
  if (H < 60) return null;
  const W = suavizar(Array.from({ length: h }, (_, y) => (L[y] < 0 ? 0 : R[y] - L[y] + 1)), Math.max(1, Math.round(H * 0.006)));
  // ombros: largura máxima na metade de cima da silhueta; a linha dos ombros é onde ela chega a 90%
  let ombroW = 0;
  const meio = topo + Math.round(H * 0.5);
  for (let y = topo; y <= meio; y++) ombroW = Math.max(ombroW, W[y]);
  let ombroY = topo;
  for (let y = topo; y <= meio; y++) if (W[y] >= 0.9 * ombroW) { ombroY = y; break; }
  if (ombroW < 20 || ombroY - topo < H * 0.08) return null;
  // pescoço: o ponto mais estreito depois da cabeça, se houver um vão claro; senão, proporção do corpo
  let pescocoY = Math.round(ombroY - 0.22 * ombroW), minW = Infinity, maxCab = 0;
  for (let y = topo; y <= ombroY; y++) {
    maxCab = Math.max(maxCab, W[y]);
    if (y > topo + H * 0.05 && W[y] < minW) { minW = W[y]; if (minW < 0.8 * maxCab) pescocoY = y; }
  }
  pescocoY = Math.min(ombroY - 1, Math.max(topo + Math.round(H * 0.05), pescocoY));
  const c0 = Array.from({ length: h }, (_, y) => (L[y] < 0 ? NaN : (L[y] + R[y]) / 2));
  const ref = c0[Math.min(base, ombroY + Math.round(ombroW * 0.6))] || c0[ombroY];
  const centro = new Float32Array(h);
  const cs = suavizar(c0.map((v) => (Number.isFinite(v) && Math.abs(v - ref) < ombroW ? v : ref)), Math.max(2, Math.round(H * 0.02)));
  for (let y = 0; y < h; y++) centro[y] = cs[y];
  return { topo, base, pescocoY, ombroY, ombroW, L, R, centro };
}

type Caixa = { x0: number; y0: number; x1: number; y1: number };
function caixa(g: Rgba): Caixa | null {
  let x0 = g.w, y0 = g.h, x1 = -1, y1 = -1;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.px[(y * g.w + x) * 4 + 3] > 128) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}

function amostrar(g: Rgba, x: number, y: number, o: Uint8ClampedArray, oi: number): number {
  if (x < 0 || y < 0 || x > g.w - 1 || y > g.h - 1) return 0;
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(g.w - 1, x0 + 1), y1 = Math.min(g.h - 1, y0 + 1);
  const fx = x - x0, fy = y - y0;
  const i00 = (y0 * g.w + x0) * 4, i10 = (y0 * g.w + x1) * 4, i01 = (y1 * g.w + x0) * 4, i11 = (y1 * g.w + x1) * 4;
  const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
  const a = g.px[i00 + 3] * w00 + g.px[i10 + 3] * w10 + g.px[i01 + 3] * w01 + g.px[i11 + 3] * w11;
  if (a <= 0) return 0;
  for (let c = 0; c < 3; c++) {
    o[oi + c] = (g.px[i00 + c] * g.px[i00 + 3] * w00 + g.px[i10 + c] * g.px[i10 + 3] * w10
      + g.px[i01 + c] * g.px[i01 + 3] * w01 + g.px[i11 + c] * g.px[i11 + 3] * w11) / a;
  }
  o[oi + 3] = a;
  return a;
}

type Par = { margem: number; barra: number };

/** Uma passada: desenha a peça deformada. Devolve a imagem e as medidas de cobertura e excesso. */
function renderizar(k: Mascara, t: Tronco, g: Rgba, cx: Caixa, p: Par) {
  const { w, h } = k;
  const out = new Uint8ClampedArray(w * h * 4);
  const gh = cx.y1 - cx.y0 + 1;
  // largura da peça nos 35% de cima (inclui mangas) e centro
  const gl = new Float32Array(gh), gr = new Float32Array(gh);
  let gW = 0, gc = 0, nc = 0;
  for (let r = 0; r < gh; r++) {
    let a = -1, b = -1;
    for (let x = cx.x0; x <= cx.x1; x++) if (g.px[((cx.y0 + r) * g.w + x) * 4 + 3] > 128) { if (a < 0) a = x; b = x; }
    gl[r] = a; gr[r] = b;
    if (a >= 0 && r < gh * 0.35) { gW = Math.max(gW, b - a + 1); }
    if (a >= 0 && r >= gh * 0.2 && r < gh * 0.8) { gc += (a + b) / 2; nc++; }
  }
  gc = nc ? gc / nc : (cx.x0 + cx.x1) / 2;
  const sx = (t.ombroW * p.margem) / Math.max(1, gW);
  const yTop = t.pescocoY + 0.25 * (t.ombroY - t.pescocoY);
  const sy = (p.barra - yTop) / gh;
  let cobertas = 0, alvo = 0, dentro = 0, fora = 0;
  const yNucleo = yTop + 0.35 * t.ombroW;
  for (let y = Math.max(0, Math.floor(yTop)); y <= Math.min(h - 1, Math.ceil(p.barra)); y++) {
    const r = (y - yTop) / sy;
    if (r < 0 || r > gh - 1) continue;
    const r0 = Math.floor(r);
    const a = gl[r0], b = gr[r0];
    if (a < 0) continue;
    // ajuste fino da largura nessa linha: aproxima da largura do corpo (limites evitam esticar demais)
    const meia = ((b - a + 1) / 2) * sx;
    const corpo = t.L[y] < 0 ? meia : (t.R[y] - t.L[y] + 1) / 2;
    const adj = Math.min(1.3, Math.max(0.85, corpo / Math.max(1, meia)));
    const sxl = sx * adj;
    const c = t.centro[y];
    const nucleoMeia = t.ombroW * 0.4;
    for (let x = Math.max(0, Math.floor(c - t.ombroW)); x <= Math.min(w - 1, Math.ceil(c + t.ombroW)); x++) {
      const sxp = gc + (x - c) / sxl;
      const o = (y * w + x) * 4;
      const al = amostrar(g, sxp, cx.y0 + r, out, o);
      const dentroCorpo = t.L[y] >= 0 && x >= t.L[y] - 2 && x <= t.R[y] + 2;
      if (y >= yNucleo && Math.abs(x - c) < nucleoMeia && t.L[y] >= 0 && x >= t.L[y] && x <= t.R[y]) { alvo++; if (al > 128) cobertas++; }
      if (al > 128) { if (dentroCorpo) dentro++; else fora++; }
      if (!dentroCorpo) out[o + 3] = 0;
    }
  }
  return {
    out, cobertura: alvo ? cobertas / alvo : 0, excesso: dentro + fora ? fora / (dentro + fora) : 0,
  };
}

/** Veste `peca` (recorte RGBA) na pessoa da máscara `k`; repete até cobrir o tronco sem passar do corpo. */
export function ajustarAoCorpo(k: Mascara, peca: Rgba, comprimento: Comprimento = 'normal', maxIter = 8): Ajuste | null {
  let area = 0;
  for (let i = 0; i < k.m.length; i++) area += k.m[i];
  if (area / k.m.length > 0.58) return null; // fundo não separado: não dá para achar o corpo
  const t = medirTronco(k), cx = caixa(peca);
  if (!t || !cx) return null;
  const p: Par = { margem: 1.0, barra: Math.min(t.base - 2, t.ombroY + COMP[comprimento] * t.ombroW) };
  const barraMax = t.base - 2;
  let melhor = renderizar(k, t, peca, cx, p), n = 1;
  while (n < maxIter && (melhor.cobertura < 0.93 || melhor.excesso > 0.05)) {
    if (melhor.cobertura < 0.93) {
      // cobre mais: primeiro alarga, depois alonga
      if (p.margem < 1.25) p.margem *= 1.05; else p.barra = Math.min(barraMax, p.barra + 0.06 * t.ombroW);
    } else p.margem = Math.max(0.85, p.margem * 0.96);
    melhor = renderizar(k, t, peca, cx, p); n++;
  }
  return { saida: { px: melhor.out, w: k.w, h: k.h }, cobertura: melhor.cobertura, excesso: melhor.excesso, iteracoes: n, barraY: p.barra };
}

/** Coloca `cima` (RGBA, alfa) sobre `base` (RGBA opaco) e devolve uma cópia. */
export function compor(base: Rgba, cima: Rgba): Rgba {
  const px = new Uint8ClampedArray(base.px);
  for (let i = 0; i < px.length; i += 4) {
    const a = cima.px[i + 3] / 255;
    if (a <= 0) continue;
    for (let c = 0; c < 3; c++) px[i + c] = cima.px[i + c] * a + px[i + c] * (1 - a);
  }
  return { px, w: base.w, h: base.h };
}
