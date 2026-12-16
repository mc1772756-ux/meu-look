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
type Pt = { x: number; y: number };

/**
 * Gola: na foto da peça, dentro do decote aparece o avesso das costas (mais escuro que a frente).
 * Vestida, ali aparece o pescoço; então esses pixels ficam transparentes. Devolve uma cópia da peça.
 */
export function abrirGola(g: Rgba, cx: Caixa, gc: number, meia: number): { peca: Rgba; abertos: number } {
  const px = new Uint8ClampedArray(g.px);
  const gh = cx.y1 - cx.y0 + 1;
  const lum = (i: number) => 0.3 * px[i * 4] + 0.59 * px[i * 4 + 1] + 0.11 * px[i * 4 + 2];
  const ls: number[] = [];
  for (let y = Math.round(cx.y0 + gh * 0.4); y < cx.y0 + gh * 0.8; y += 2) for (let x = Math.round(gc - meia * 0.5); x < gc + meia * 0.5; x += 2) {
    const i = y * g.w + x; if (x >= 0 && x < g.w && px[i * 4 + 3] > 128) ls.push(lum(i));
  }
  ls.sort((a, b) => a - b);
  const frente = ls.length ? ls[Math.floor(ls.length / 2)] : 0;
  const q1 = ls[Math.floor(ls.length * 0.15)] ?? 0, q3 = ls[Math.floor(ls.length * 0.85)] ?? 0;
  const estampada = q3 - q1 > 60; // estampa: o escuro da estampa se confunde com o avesso
  if (frente < 35 || estampada) return { peca: { px, w: g.w, h: g.h }, abertos: 0 }; // peça escura: o avesso não se distingue
  const yMax = cx.y0 + gh * 0.3, xr = meia * 0.75;
  const cand = (x: number, y: number) => {
    if (x < 0 || x >= g.w || y < cx.y0 || y > yMax || Math.abs(x - gc) > xr) return false;
    const i = y * g.w + x;
    return px[i * 4 + 3] > 128 && lum(i) < 0.8 * frente;
  };
  // regiões escuras ligadas à borda de cima do decote (pixel transparente logo acima)
  const vis = new Uint8Array(g.w * g.h), fila: number[] = [], reg: number[] = [];
  let abertos = 0;
  for (let y = cx.y0; y <= yMax; y++) for (let x = Math.round(gc - xr * 0.4); x <= gc + xr * 0.4; x++) {
    if (!cand(x, y) || vis[y * g.w + x]) continue;
    fila.length = 0; reg.length = 0; fila.push(y * g.w + x); vis[y * g.w + x] = 1;
    let toca = false, yMin = g.h;
    while (fila.length) {
      const i = fila.pop()!; reg.push(i); const xx = i % g.w, yy = (i - xx) / g.w;
      if (yy === cx.y0 || px[(i - g.w) * 4 + 3] <= 128) toca = true;
      if (yy < yMin) yMin = yy;
      for (const [nx, ny] of [[xx - 1, yy], [xx + 1, yy], [xx, yy - 1], [xx, yy + 1]]) {
        const j = ny * g.w + nx;
        if (cand(nx, ny) && !vis[j]) { vis[j] = 1; fila.push(j); }
      }
    }
    const zona = gh * 0.3 * xr * 2;
    if ((toca || yMin < cx.y0 + gh * 0.2) && reg.length > 0.0015 * gh * meia * 2 && reg.length < 0.3 * zona) for (const i of reg) { px[i * 4 + 3] = 0; abertos++; }
  }
  if (abertos > 0.35 * gh * 0.3 * xr * 2) return { peca: { px: new Uint8ClampedArray(g.px), w: g.w, h: g.h }, abertos: 0 }; // grande demais: era dobra/sombra, não decote
  return { peca: { px, w: g.w, h: g.h }, abertos };
}

/** Partes da peça: tronco (|x − centro| ≤ meia) e mangas (o resto, na parte de cima). */
type Analise = {
  gc: number; meia: number; gh: number; gl: Float32Array; gr: Float32Array;
  mangas: ({ piv: Pt; dir: Pt; larg: number } | null)[]; // [esquerda, direita]
};

function analisarPeca(g: Rgba, cx: Caixa): Analise {
  const gh = cx.y1 - cx.y0 + 1;
  const gl = new Float32Array(gh), gr = new Float32Array(gh);
  let gc = 0, nc = 0;
  const meias: number[] = [];
  for (let r = 0; r < gh; r++) {
    let a = -1, b = -1;
    for (let x = cx.x0; x <= cx.x1; x++) if (g.px[((cx.y0 + r) * g.w + x) * 4 + 3] > 128) { if (a < 0) a = x; b = x; }
    gl[r] = a; gr[r] = b;
    if (a >= 0 && r >= gh * 0.2 && r < gh * 0.8) { gc += (a + b) / 2; nc++; }
  }
  gc = nc ? gc / nc : (cx.x0 + cx.x1) / 2;
  for (let r = Math.floor(gh * 0.6); r < gh * 0.92; r++) if (gl[r] >= 0) meias.push((gr[r] - gl[r] + 1) / 2);
  meias.sort((x, y) => x - y);
  const meia = meias.length ? meias[Math.floor(meias.length / 2)] : (cx.x1 - cx.x0 + 1) / 2;
  const mangas: Analise['mangas'] = [];
  for (const s of [-1, 1]) {
    // pixels da manga: fora do tronco, nos 70% de cima
    let n = 0, mx = 0, my = 0, ax = 0, ay = 0, na = 0;
    const pts: number[] = [];
    for (let y = cx.y0; y < cx.y0 + gh * 0.7; y++) for (let x = cx.x0; x <= cx.x1; x++) {
      if (g.px[(y * g.w + x) * 4 + 3] <= 128 || (x - gc) * s <= meia * 1.1) continue;
      n++; mx += x; my += y; pts.push(x, y);
      if ((x - gc) * s < meia * 1.3) { ax += x; ay += y; na++; }
    }
    if (n < 0.02 * gh * meia * 2 || !na) { mangas.push(null); continue; }
    mx /= n; my /= n;
    const piv = { x: gc + s * meia, y: ay / na };
    // eixo: do ponto de ligação ao centro da manga (o eixo principal falha em manga curta, mais larga que longa)
    const dl = Math.hypot(mx - piv.x, my - piv.y) || 1;
    const dir = { x: (mx - piv.x) / dl, y: (my - piv.y) / dl };
    // largura: variância perpendicular ao eixo
    let vp = 0;
    for (let i = 0; i < pts.length; i += 2) { const d = -(pts[i] - mx) * dir.y + (pts[i + 1] - my) * dir.x; vp += d * d; }
    mangas.push({ piv, dir, larg: Math.sqrt(12 * vp / n) });
  }
  return { gc, meia, gh, gl, gr, mangas };
}

/** Braço de cada lado: ponto do ombro, direção (para baixo) e meia largura, pela borda de fora da silhueta. */
function bracos(t: Tronco): { piv: Pt; dir: Pt; meia: number }[] {
  const res: { piv: Pt; dir: Pt; meia: number }[] = [];
  const meia = 0.11 * t.ombroW;
  for (const s of [-1, 1]) {
    const y0 = Math.round(t.ombroY + 0.15 * t.ombroW), y1 = Math.min(t.base, Math.round(t.ombroY + 1.0 * t.ombroW));
    let n = 0, sy = 0, sx = 0, syy = 0, sxy = 0;
    for (let y = y0; y <= y1; y++) {
      const e = s < 0 ? t.L[y] : t.R[y];
      if (e < 0) continue;
      n++; sy += y; sx += e; syy += y * y; sxy += y * e;
    }
    const b = n > 5 ? (n * sxy - sy * sx) / Math.max(1e-6, n * syy - sy * sy) : 0;
    const a = n > 5 ? (sx - b * sy) / n : t.centro[t.ombroY] + s * t.ombroW / 2;
    const yP = t.ombroY + 0.05 * t.ombroW;
    const len = Math.hypot(b, 1);
    res.push({ piv: { x: a + b * yP - s * meia, y: yP }, dir: { x: b / len, y: 1 / len }, meia });
  }
  return res;
}

/** Uma passada: desenha a peça deformada (tronco linha a linha + mangas giradas na direção dos braços). */
function renderizar(k: Mascara, t: Tronco, g: Rgba, cx: Caixa, an: Analise, br: ReturnType<typeof bracos>, p: Par, alvoM: Uint8Array | null) {
  const { w, h } = k;
  const out = new Uint8ClampedArray(w * h * 4);
  const { gc, meia, gh, gl, gr } = an;
  // tronco da pessoa sem braços ≈ 78% da largura dos ombros
  const sx = (t.ombroW * 0.78 * p.margem) / Math.max(1, 2 * meia);
  const yTop = t.pescocoY + 0.25 * (t.ombroY - t.pescocoY);
  const sy = (p.barra - yTop) / gh;
  const dentroCorpo = (x: number, y: number) => t.L[y] >= 0 && x >= t.L[y] - 2 && x <= t.R[y] + 2;
  // topo do corpo em cada coluna (ombros caem a partir do pescoço): a peça assenta nele
  const topoCol = new Float32Array(w).fill(yTop);
  for (let x = 0; x < w; x++) {
    for (let y = Math.max(0, Math.floor(yTop)); y < Math.min(h, t.ombroY + 0.5 * t.ombroW); y++) {
      if (k.m[y * w + x]) { topoCol[x] = Math.max(yTop, y + 0.03 * t.ombroW); break; }
    }
  }
  // suaviza o contorno dos ombros
  const tc = Array.from(topoCol);
  for (let x = 0; x < w; x++) { let a = 0, n = 0; for (let d = -6; d <= 6; d++) if (x + d >= 0 && x + d < w) { a += tc[x + d]; n++; } topoCol[x] = Math.min(t.ombroY + 0.3 * t.ombroW, a / n); }
  for (let y = Math.max(0, Math.floor(yTop)); y <= Math.min(h - 1, Math.ceil(p.barra)); y++) {
    const c = t.centro[y];
    const r0 = Math.min(gh - 1, Math.max(0, Math.floor((y - yTop) / sy)));
    if (gl[r0] < 0) continue;
    // ajuste fino: a largura do tronco da peça acompanha o corpo nessa linha (sem passar dos braços)
    const meiaG = Math.min(gc - gl[r0], gr[r0] - gc, meia * 1.1) * sx;
    const corpo = t.L[y] < 0 ? meiaG : Math.min((t.R[y] - t.L[y] + 1) / 2, t.ombroW * 0.5);
    const sxl = sx * Math.min(1.3, Math.max(0.85, corpo / Math.max(1, meiaG)));
    for (let x = Math.max(0, Math.floor(c - t.ombroW)); x <= Math.min(w - 1, Math.ceil(c + t.ombroW)); x++) {
      const tp = topoCol[x];
      const r = ((y - tp) / Math.max(1, p.barra - tp)) * gh;
      if (r < 0 || r > gh - 1) continue;
      const gx = gc + (x - c) / sxl;
      if (Math.abs(gx - gc) > meia * 1.1 || !dentroCorpo(x, y)) continue;
      amostrar(g, gx, cx.y0 + r, out, (y * w + x) * 4);
    }
  }
  // mangas: gira o eixo da manga da peça para o eixo do braço
  for (let i = 0; i < 2; i++) {
    const m = an.mangas[i], b = br[i], s = i === 0 ? -1 : 1;
    if (!m) continue;
    const cos = m.dir.x * b.dir.x + m.dir.y * b.dir.y, sin = m.dir.x * b.dir.y - m.dir.y * b.dir.x; // ângulo peça→braço
    const kPerp = Math.min(1.35, Math.max(0.7, (2 * b.meia * 1.15) / Math.max(1, m.larg * sx)));
    const alcance = t.ombroW * 1.4;
    const x0 = Math.max(0, Math.floor(b.piv.x - alcance)), x1 = Math.min(w - 1, Math.ceil(b.piv.x + alcance));
    const y0 = Math.max(0, Math.floor(b.piv.y - t.ombroW * 0.3)), y1 = Math.min(h - 1, Math.ceil(b.piv.y + alcance));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!dentroCorpo(x, y)) continue;
      const o = (y * w + x) * 4;
      if (out[o + 3] > 200) continue;
      // coordenadas no eixo do braço → eixo da manga
      const dx = x - b.piv.x, dy = y - b.piv.y;
      const ao = dx * b.dir.x + dy * b.dir.y, pe = (-dx * b.dir.y + dy * b.dir.x) / kPerp;
      const qx = (ao * b.dir.x - pe * b.dir.y), qy = (ao * b.dir.y + pe * b.dir.x);
      // volta pela rotação inversa (braço→peça) e escala
      const rx = (qx * cos + qy * sin) / sx, ry = (-qx * sin + qy * cos) / sx;
      const gx = m.piv.x + rx, gy = m.piv.y + ry;
      if ((gx - gc) * s <= meia * 1.05) continue;
      const tmp = new Uint8ClampedArray(4);
      if (amostrar(g, gx, gy, tmp, 0) > 0) { out[o] = tmp[0]; out[o + 1] = tmp[1]; out[o + 2] = tmp[2]; out[o + 3] = Math.max(out[o + 3], tmp[3]); }
    }
  }
  // medidas: cobertura do alvo (roupa de baixo, ou faixa central do tronco) e excesso fora do corpo
  let cobertas = 0, alvo = 0;
  const yNucleo = yTop + 0.35 * t.ombroW;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const conta = alvoM ? alvoM[i] === 1
      : y >= yNucleo && y <= p.barra && Math.abs(x - t.centro[y]) < t.ombroW * 0.4 && k.m[i] === 1;
    if (conta) { alvo++; if (out[i * 4 + 3] > 128) cobertas++; }
  }
  return { out, cobertura: alvo ? cobertas / alvo : 0, excesso: 0 };
}

/** Fecha frestas curtas (linha e coluna) entre partes da peça, dentro do corpo, interpolando as cores das pontas. */
function fecharFrestas(out: Uint8ClampedArray, k: Mascara, maxGap: number) {
  const { w, h } = k;
  const cheio = (i: number) => out[i * 4 + 3] >= 200;
  const passar = (n: number, idx: (a: number, b: number) => number, lim: number) => {
    for (let a = 0; a < n; a++) {
      let ult = -1;
      for (let b = 0; b < lim; b++) {
        const i = idx(a, b);
        if (!cheio(i)) continue;
        if (ult >= 0 && b - ult > 1 && b - ult <= maxGap) {
          let ok = true;
          for (let c = ult + 1; c < b && ok; c++) ok = k.m[idx(a, c)] === 1;
          if (ok) {
            const i0 = idx(a, ult);
            for (let c = ult + 1; c < b; c++) {
              const j = idx(a, c), tt = (c - ult) / (b - ult);
              for (let q = 0; q < 3; q++) out[j * 4 + q] = out[i0 * 4 + q] * (1 - tt) + out[i * 4 + q] * tt;
              out[j * 4 + 3] = 255;
            }
          }
        }
        ult = b;
      }
    }
  };
  passar(h, (y, x) => y * w + x, w);
  passar(w, (x, y) => y * w + x, h);
}

/** Média em janela (imagem integral) de um canal float. */
function borrar(v: Float32Array, w: number, h: number, r: number): Float32Array {
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let lin = 0; for (let x = 0; x < w; x++) { lin += v[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + lin; } }
  const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    o[y * w + x] = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
  }
  return o;
}

/** Leva as sombras e dobras grandes da foto (brilho suavizado) para a peça, e suaviza as bordas. */
function acabamento(out: Uint8ClampedArray, f: Rgba, raio: number) {
  const { w, h } = f;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = 0.3 * f.px[i * 4] + 0.59 * f.px[i * 4 + 1] + 0.11 * f.px[i * 4 + 2];
  const b = borrar(lum, w, h, raio);
  let s = 0, n = 0;
  for (let i = 0; i < w * h; i++) if (out[i * 4 + 3] > 128) { s += b[i]; n++; }
  if (n) {
    const media = s / n || 1;
    for (let i = 0; i < w * h; i++) {
      if (out[i * 4 + 3] === 0) continue;
      const k = Math.min(1.08, Math.max(0.88, 0.7 + 0.3 * b[i] / media));
      out[i * 4] = Math.min(255, out[i * 4] * k); out[i * 4 + 1] = Math.min(255, out[i * 4 + 1] * k); out[i * 4 + 2] = Math.min(255, out[i * 4 + 2] * k);
    }
  }
  // borda: alfa vira a média 3×3 (tira o serrilhado do recorte)
  const a = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = out[i * 4 + 3];
  const am = borrar(a, w, h, 1);
  for (let i = 0; i < w * h; i++) if (out[i * 4 + 3] > 0 && am[i] < 250) out[i * 4 + 3] = Math.min(out[i * 4 + 3], am[i]);
}

const d2 = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** k-médias simples das cores de um retângulo (meia largura rx, meia altura r) dentro da máscara. */
function paleta(f: Rgba, k: Mascara, cx: number, cy: number, r: number, n: number, rx = r): number[][] {
  const amostras: number[][] = [];
  const passo = Math.max(1, Math.round(r / 12));
  for (let y = Math.round(cy - r); y <= cy + r; y += passo) for (let x = Math.round(cx - rx); x <= cx + rx; x += passo) {
    if (x < 0 || y < 0 || x >= f.w || y >= f.h || !k.m[y * f.w + x]) continue;
    const i = (y * f.w + x) * 4;
    amostras.push([f.px[i], f.px[i + 1], f.px[i + 2]]);
  }
  if (!amostras.length) return [];
  let cs = Array.from({ length: Math.min(n, amostras.length) }, (_, j) => amostras[Math.floor((j + 0.5) * amostras.length / n)].slice());
  for (let it = 0; it < 6; it++) {
    const soma = cs.map(() => [0, 0, 0, 0]);
    for (const a of amostras) {
      let mi = 0;
      for (let j = 1; j < cs.length; j++) if (d2(a, cs[j]) < d2(a, cs[mi])) mi = j;
      soma[mi][0] += a[0]; soma[mi][1] += a[1]; soma[mi][2] += a[2]; soma[mi][3]++;
    }
    const vivos = soma.filter((q) => q[3] > 0).sort((a, b) => b[3] - a[3]);
    cs = vivos.map((q) => [q[0] / q[3], q[1] / q[3], q[2] / q[3]]);
  }
  return cs; // do grupo maior para o menor
}

/**
 * Onde está a roupa de cima que a pessoa veste na foto: pixels do corpo, abaixo do pescoço, mais parecidos
 * com as cores do peito do que com a pele (rosto) e a parte de baixo. Fica só a região ligada ao peito.
 */
export function roupaPorBaixo(f: Rgba, k: Mascara, t: Tronco): { m: Uint8Array; pele: number[] } {
  const { w, h } = k;
  const yPeito = Math.round(t.ombroY + 0.25 * t.ombroW);
  const yRosto = Math.round(t.topo + 0.6 * (t.pescocoY - t.topo));
  const yBaixo = Math.min(t.base - 4, Math.round(t.ombroY + 1.75 * t.ombroW));
  const cima = paleta(f, k, t.centro[yPeito], yPeito, 0.1 * t.ombroW, 4);
  const pele = paleta(f, k, t.centro[yRosto], yRosto, 0.06 * t.ombroW, 2);
  let baixo = paleta(f, k, t.centro[yBaixo], yBaixo, 0.06 * t.ombroW, 3, 0.6 * t.ombroW);
  // parte de baixo igual à de cima (roupa longa, mesma cor ou foto cortada): ignora
  if (baixo.every((b) => cima.some((c) => d2(b, c) < 30 * 30))) baixo = [];
  const yCab = Math.round(t.topo + 0.12 * (t.pescocoY - t.topo));
  const cabelo = paleta(f, k, t.centro[yCab], yCab, 0.05 * t.ombroW, 2, 0.15 * t.ombroW);
  const outros = [...pele, ...baixo];
  const yMax = Math.min(h - 1, Math.round(t.ombroY + 1.6 * t.ombroW));
  const m = new Uint8Array(w * h);
  const minD = (a: number[], ps: number[][]) => ps.reduce((mn, q) => Math.min(mn, d2(a, q)), Infinity);
  const yOmbro0 = Math.round(t.pescocoY + 0.3 * (t.ombroY - t.pescocoY)), yOmbro1 = Math.round(t.ombroY + 0.6 * t.ombroW);
  for (let y = t.pescocoY; y <= yMax; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!k.m[i]) continue;
    const c = [f.px[i * 4], f.px[i * 4 + 1], f.px[i * 4 + 2]];
    const dc = minD(c, cima);
    if (dc < 80 * 80 && dc < minD(c, outros)) m[i] = 1;
    else if (y >= yOmbro0 && y <= yOmbro1 && minD(c, pele) > 45 * 45 && minD(c, cabelo) > 40 * 40 && minD(c, baixo.length ? baixo : [[-999, -999, -999]]) > 40 * 40) m[i] = 1;
  }
  // só a região ligada ao peito, com buracos (estampas) preenchidos
  const lig = new Uint8Array(w * h);
  const sx0 = Math.round(t.centro[yPeito]);
  const fila: number[] = [];
  for (let dx = -3; dx <= 3; dx++) { const i = yPeito * w + sx0 + dx; if (m[i]) { lig[i] = 1; fila.push(i); } }
  while (fila.length) {
    const i = fila.pop()!; const x = i % w, y = (i - x) / w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
      if (j >= 0 && m[j] && !lig[j]) { lig[j] = 1; fila.push(j); }
    }
  }
  // buracos: o que não é alcançado pelo lado de fora (sem atravessar a roupa) vira roupa
  const fora = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) { fila.push(x, (h - 1) * w + x); }
  for (let y = 0; y < h; y++) { fila.push(y * w, y * w + w - 1); }
  for (const i of fila) if (!lig[i]) fora[i] = 1;
  while (fila.length) {
    const i = fila.pop()!; if (lig[i]) continue; const x = i % w, y = (i - x) / w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
      if (j >= 0 && !lig[j] && !fora[j]) { fora[j] = 1; fila.push(j); }
    }
  }
  for (let i = 0; i < w * h; i++) if (!fora[i] && k.m[i]) lig[i] = 1;
  return { m: lig, pele: pele[0] ?? [200, 160, 140] };
}

/**
 * Cobre o que sobrou da roupa de baixo: perto da peça nova, com a cor da peça; longe dela, com a cor da pele.
 * Nos dois casos a luz (suavizada) da foto entra como sombra, para manter volume e dobras.
 */
function cobrirResto(out: Uint8ClampedArray, f: Rgba, alvo: Uint8Array, pele: number[], alcance: number, decote: (x: number, y: number) => boolean) {
  const { w, h } = f;
  const falta = (i: number) => alvo[i] === 1 && out[i * 4 + 3] < 200;
  // cor da peça: média dos pixels desenhados
  let pr = 0, pg = 0, pb = 0, pn = 0;
  for (let i = 0; i < w * h; i++) if (out[i * 4 + 3] >= 200) { pr += out[i * 4]; pg += out[i * 4 + 1]; pb += out[i * 4 + 2]; pn++; }
  if (!pn) return;
  const corPeca = [pr / pn, pg / pn, pb / pn];
  // distância (em passos) até a peça, só dentro do que falta cobrir
  const dist = new Int32Array(w * h).fill(-1);
  let borda: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (!falta(i)) continue;
    const x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j >= 0 && j < w * h && out[j * 4 + 3] >= 200) { dist[i] = 1; borda.push(i); break; }
    }
  }
  for (let d = 2; d <= alcance && borda.length; d++) {
    const prox: number[] = [];
    for (const i of borda) {
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j >= 0 && j < w * h && dist[j] < 0 && falta(j)) { dist[j] = d; prox.push(j); }
      }
    }
    borda = prox;
  }
  // brilho suavizado da foto (média em janela) para sombrear
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = 0.3 * f.px[i * 4] + 0.59 * f.px[i * 4 + 1] + 0.11 * f.px[i * 4 + 2];
  let soma = 0, n = 0;
  for (let i = 0; i < w * h; i++) if (falta(i)) { soma += lum[i]; n++; }
  if (!n) return;
  const media = soma / n || 1, r = 5;
  const orig = new Uint8ClampedArray(out); // peça como desenhada, antes do preenchimento
  for (let i = 0; i < w * h; i++) {
    if (!falta(i)) continue;
    const x = i % w, y = (i - x) / w;
    let s = 0, c = 0;
    for (let dy = -r; dy <= r; dy += 2) for (let dx = -r; dx <= r; dx += 2) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < w && yy < h) { s += lum[yy * w + xx]; c++; }
    }
    const k = Math.min(1.25, Math.max(0.7, 0.55 + 0.45 * (s / c) / media));
    let base = pele;
    if (dist[i] > 0 && !decote(x, y)) {
      base = corPeca;
      // textura: espelha a peça na borda mais próxima (acima, ao lado), como se o tecido continuasse
      const D = alcance + 2;
      busca: for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
        for (let d = 1; d <= D; d++) {
          const ex = x + dx * d, ey = y + dy * d;
          if (ex < 0 || ey < 0 || ex >= w || ey >= h) break;
          if (orig[(ey * w + ex) * 4 + 3] >= 200) {
            const sx2 = ex + dx * (d - 1), sy2 = ey + dy * (d - 1); // reflexo: mesma distância para dentro
            if (sx2 >= 0 && sy2 >= 0 && sx2 < w && sy2 < h && orig[(sy2 * w + sx2) * 4 + 3] >= 200) {
              const j = (sy2 * w + sx2) * 4; base = [orig[j], orig[j + 1], orig[j + 2]];
            }
            break busca;
          }
        }
      }
    }
    out[i * 4] = Math.min(255, base[0] * k); out[i * 4 + 1] = Math.min(255, base[1] * k); out[i * 4 + 2] = Math.min(255, base[2] * k); out[i * 4 + 3] = 255;
  }
}

/**
 * Veste `peca` (recorte RGBA) na pessoa da máscara `k`; repete até cobrir sem passar do corpo.
 * Com `foto`, acha a roupa que a pessoa veste e cobre todo o contorno dela.
 */
export function ajustarAoCorpo(k: Mascara, peca: Rgba, comprimento: Comprimento = 'normal', maxIter = 8, foto?: Rgba): Ajuste | null {
  let area = 0;
  for (let i = 0; i < k.m.length; i++) area += k.m[i];
  if (area / k.m.length > 0.58) return null; // fundo não separado: não dá para achar o corpo
  const t = medirTronco(k), cx = caixa(peca);
  if (!t || !cx) return null;
  const an0 = analisarPeca(peca, cx);
  peca = abrirGola(peca, cx, an0.gc, an0.meia).peca; // modelo da peça: decote aberto
  const an = analisarPeca(peca, cx), br = bracos(t);
  const rb = foto ? roupaPorBaixo(foto, k, t) : null;
  let nAlvo = 0;
  if (rb) for (let i = 0; i < rb.m.length; i++) nAlvo += rb.m[i];
  const alvoM = rb && nAlvo > 0.02 * area ? rb.m : null;
  const p: Par = { margem: 1.0, barra: Math.min(t.base - 2, t.ombroY + COMP[comprimento] * t.ombroW) };
  const barraMax = t.base - 2;
  if (alvoM) {
    // a peça nova desce pelo menos até onde vai a roupa de baixo (faixa central, 97% das linhas)
    const ys: number[] = [];
    for (let y = t.ombroY; y < k.h; y++) {
      const c = Math.round(t.centro[y]), r = Math.round(0.3 * t.ombroW);
      for (let x = Math.max(0, c - r); x <= Math.min(k.w - 1, c + r); x += 4) if (alvoM[y * k.w + x]) ys.push(y);
    }
    if (ys.length) p.barra = Math.min(barraMax, Math.max(p.barra, ys[Math.floor(ys.length * 0.97)] + 0.02 * t.ombroW));
  }
  let melhor = renderizar(k, t, peca, cx, an, br, p, alvoM), n = 1;
  while (n < maxIter && melhor.cobertura < 0.93) {
    if (p.margem < 1.25) p.margem *= 1.05; else if (p.barra < barraMax) p.barra = Math.min(barraMax, p.barra + 0.06 * t.ombroW); else break;
    const r = renderizar(k, t, peca, cx, an, br, p, alvoM); n++;
    if (r.cobertura <= melhor.cobertura + 0.002) { melhor = r; break; }
    melhor = r;
  }
  const cobertura = melhor.cobertura;
  fecharFrestas(melhor.out, k, Math.round(0.1 * t.ombroW));
  if (foto && alvoM) cobrirResto(melhor.out, foto, alvoM, rb!.pele, Math.round(0.3 * t.ombroW),
    (x, y) => y < t.ombroY + 0.45 * t.ombroW && Math.abs(x - t.centro[y]) < 0.22 * t.ombroW);
  if (foto) acabamento(melhor.out, foto, Math.max(4, Math.round(0.08 * t.ombroW)));
  return { saida: { px: melhor.out, w: k.w, h: k.h }, cobertura, excesso: melhor.excesso, iteracoes: n, barraY: p.barra };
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
