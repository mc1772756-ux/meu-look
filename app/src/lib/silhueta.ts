/** Silhueta da pessoa a partir de uma foto: máscara (fundo liso) e medição por altura. Código puro (sem Skia/React). */
import type { Pixels } from './recorte';

export const POSES = ['frente', 'costas', 'direita', 'esquerda'] as const;
export type Pose = (typeof POSES)[number];

/**
 * Ângulo de cada foto em volta da pessoa (graus): 0 = de frente, 90 = ombro direito para a câmera.
 * As 4 diagonais são opcionais e deixam as medidas mais precisas (ver docs/quantas-fotos.md).
 */
export const ANGULOS = {
  frente: 0, 'frente-direita': 45, direita: 90, 'costas-direita': 135,
  costas: 180, 'costas-esquerda': 225, esquerda: 270, 'frente-esquerda': 315,
} as const;
export type PoseFoto = keyof typeof ANGULOS;
export const DIAGONAIS = ['frente-direita', 'costas-direita', 'costas-esquerda', 'frente-esquerda'] as const;
/** Foto além das 4 obrigatórias: uma diagonal ou uma repetição de qualquer pose. */
export type FotoExtra = { pose: PoseFoto; sil: Silhueta };

export type Mascara = { m: Uint8Array; w: number; h: number };

// ---------------------------------------------------------------- silhueta

export function mediana(v: number[]): number {
  const s = [...v].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
}
/** Distância de cor ao quadrado, sem raiz (comparada com o limite ao quadrado). */
const dist2 = (r: number, g: number, b: number, c: number[]) =>
  (r - c[0]) * (r - c[0]) + (g - c[1]) * (g - c[1]) + (b - c[2]) * (b - c[2]);

/**
 * Separa a pessoa do fundo. Para cada linha, a cor do fundo é estimada nas duas bordas
 * laterais (parede em cima, chão embaixo, sombras e degradês acompanham a linha).
 * Pixel parecido com a borda esquerda ou direita da sua linha é fundo. Depois:
 * abertura 1px, maior região e preenchimento de buracos.
 */
export function segmentarPessoa(px: Pixels, w: number, h: number, tol = 10): Mascara {
  const bg = fundoSuave(px, w, h, tol);
  let m: Uint8Array = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) m[p] = bg.d[p] > bg.lim[p] ? 1 : 0;
  // abertura proporcional à foto: tira linhas finas (rodapé, junta de piso) e respingos
  for (let r = Math.max(1, Math.round(w * 0.004)); r > 0; r--) m = erodir(m, w, h);
  m = maiorRegiao(m, w, h);
  for (let r = Math.max(1, Math.round(w * 0.004)); r > 0; r--) m = dilatar(m, w, h);
  return { m: preencherBuracos(m, w, h), w, h };
}

/** Resolve o sistema (A x = B) de n×n por eliminação com pivô; B tem 3 colunas (R, G, B). */
function resolverSistema(A: number[][], B: number[][]): number[][] | null {
  const n = A.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-9) return null;
    [A[c], A[p]] = [A[p], A[c]]; [B[c], B[p]] = [B[p], B[c]];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      for (let k = 0; k < 3; k++) B[r][k] -= f * B[c][k];
    }
  }
  const x: number[][] = Array.from({ length: n }, () => [0, 0, 0]);
  for (let r = n - 1; r >= 0; r--) for (let k = 0; k < 3; k++) {
    let v = B[r][k];
    for (let c = r + 1; c < n; c++) v -= A[r][c] * x[c][k];
    x[r][k] = v / A[r][r];
  }
  return x;
}

const termos = (x: number, y: number, grau: number) => {
  const t: number[] = [];
  for (let i = 0; i <= grau; i++) for (let j = 0; j <= grau - i; j++) t.push(x ** i * y ** j);
  return t;
};

/**
 * Modelo do fundo: uma superfície suave de cor (polinômio de grau 3 em x e y, por canal), ajustada
 * só nos pixels que parecem fundo (começa pelas bordas e descarta o que destoa, por 8 rodadas).
 * Parede e chão têm superfícies separadas, divididas na linha do rodapé (maior salto de brilho nas
 * bordas). Serve a parede com degradê, luz de janela e sombra de canto, que a cor de borda não pegava.
 * Devolve a distância de cada pixel ao fundo e o limite (o chão, com juntas de piso, aceita mais).
 */
function fundoSuave(px: Pixels, w: number, h: number, tol: number): { d: Float32Array; lim: Float32Array } {
  const grau = 4, nt = ((grau + 1) * (grau + 2)) / 2;
  const limParede = Math.max(2, tol * 1.4), limChao = limParede * 3.2;
  // linha do chão
  const brilho = new Float32Array(h);
  const fx = Math.max(2, Math.round(w * 0.12));
  for (let y = 0; y < h; y++) {
    let s = 0, c = 0;
    for (let x = 0; x < fx; x++) for (const xx of [x, w - 1 - x]) { const i = (y * w + xx) * 4; s += px[i] + px[i + 1] + px[i + 2]; c += 3; }
    brilho[y] = s / c;
  }
  const lis = suavizarG(Array.from(brilho), 4);
  let yChao = h, melhor = 0;
  for (let y = Math.round(h * 0.3); y < Math.round(h * 0.92); y++) {
    const g = Math.abs(lis[Math.min(h - 1, y + 3)] - lis[Math.max(0, y - 3)]);
    if (g > melhor) { melhor = g; yChao = y; }
  }
  if (melhor < 6) yChao = h; // sem rodapé claro: uma superfície só
  const d = new Float32Array(w * h).fill(1e9), lim = new Float32Array(w * h).fill(Infinity);
  const passo = Math.max(1, Math.round(Math.sqrt((w * h) / 40000)));
  const faixaBorda = Math.max(3, Math.round(h * 0.012)); // perto do rodapé a foto desfoca: mistura de parede e chão
  const regioes: [number, number, number][] = [[0, yChao, limParede], [yChao, h, limChao]];
  const modelos = regioes.map(([y0, y1, lm]) => {
    if (y1 - y0 < 8) return null;
    const pts: { t: number[]; i: number; ini: boolean }[] = [];
    for (let y = y0; y < y1; y += passo) for (let x = 0; x < w; x += passo) {
      const nx = (x / w) * 2 - 1, ny = (y / h) * 2 - 1;
      // começa só pelas bordas (faixas laterais): lá a pessoa não está
      pts.push({ t: termos(nx, ny, grau), i: (y * w + x) * 4, ini: Math.abs(nx) > 0.72 });
    }
    let w8 = pts.map((p) => p.ini);
    let coef: number[][] | null = null;
    for (let rod = 0; rod < 8; rod++) {
      const A = Array.from({ length: nt }, () => new Array(nt).fill(0));
      const B = Array.from({ length: nt }, () => [0, 0, 0]);
      let n = 0;
      pts.forEach((p, k) => {
        if (!w8[k]) return;
        n++;
        for (let a = 0; a < nt; a++) {
          for (let b = a; b < nt; b++) A[a][b] += p.t[a] * p.t[b];
          for (let c = 0; c < 3; c++) B[a][c] += p.t[a] * px[p.i + c];
        }
      });
      if (n < nt * 4) break;
      for (let a = 0; a < nt; a++) { A[a][a] += 1e-6; for (let b = 0; b < a; b++) A[a][b] = A[b][a]; }
      const c = resolverSistema(A, B);
      if (!c) break;
      coef = c;
      w8 = pts.map((p) => {
        let e2 = 0;
        for (let k = 0; k < 3; k++) { let v = 0; for (let a = 0; a < nt; a++) v += p.t[a] * c[a][k]; e2 += (px[p.i + k] - v) ** 2; }
        return e2 < lm * lm;
      });
    }
    return coef;
  });
  const avalia = (coef: number[][], t: number[]) => [0, 1, 2].map((k) => { let v = 0; for (let a = 0; a < nt; a++) v += t[a] * coef[a][k]; return v; });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, p = y * w + x;
    const t = termos((x / w) * 2 - 1, (y / h) * 2 - 1, grau);
    const r = y < yChao ? 0 : 1;
    const coef = modelos[r];
    const perto = yChao < h && Math.abs(y - yChao) <= faixaBorda && modelos[0] && modelos[1];
    if (perto) {
      // pixel desfocado = mistura de parede e chão: distância ao segmento entre os dois fundos
      const vw = avalia(modelos[0]!, t), vf = avalia(modelos[1]!, t);
      const ux = vf[0] - vw[0], uy = vf[1] - vw[1], uz = vf[2] - vw[2];
      const n2 = ux * ux + uy * uy + uz * uz || 1;
      const a = Math.min(1, Math.max(0, ((px[i] - vw[0]) * ux + (px[i + 1] - vw[1]) * uy + (px[i + 2] - vw[2]) * uz) / n2));
      d[p] = Math.hypot(px[i] - vw[0] - a * ux, px[i + 1] - vw[1] - a * uy, px[i + 2] - vw[2] - a * uz);
      lim[p] = limParede;
      continue;
    }
    lim[p] = regioes[r][2];
    if (!coef) continue; // sem modelo: tudo vira "pessoa", e o aviso de fundo avisa
    const v = avalia(coef, t);
    d[p] = Math.hypot(px[i] - v[0], px[i + 1] - v[1], px[i + 2] - v[2]);
  }
  return { d, lim };
}

function erodir(m: Uint8Array, w: number, h: number): Uint8Array {
  const o = new Uint8Array(m.length);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x;
    o[p] = m[p] & m[p - 1] & m[p + 1] & m[p - w] & m[p + w];
  }
  return o;
}
function dilatar(m: Uint8Array, w: number, h: number): Uint8Array {
  const o = new Uint8Array(m);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x;
    if (!m[p]) continue;
    if (x > 0) o[p - 1] = 1; if (x < w - 1) o[p + 1] = 1;
    if (y > 0) o[p - w] = 1; if (y < h - 1) o[p + w] = 1;
  }
  return o;
}

/**
 * Fica com a maior região e com as outras grandes e centrais (a roupa clara some contra a parede
 * e separa tronco e pernas; sem isso as pernas e a altura da pessoa se perdiam).
 */
function maiorRegiao(m: Uint8Array, w: number, h: number): Uint8Array {
  const rot = new Int32Array(m.length);
  const fila = new Int32Array(m.length);
  const regioes: { n: number; tam: number; cx: number }[] = [];
  let n = 0;
  for (let s = 0; s < m.length; s++) {
    if (!m[s] || rot[s]) continue;
    n++;
    let ini = 0, fim = 0, sx = 0;
    fila[fim++] = s; rot[s] = n;
    while (ini < fim) {
      const p = fila[ini++];
      const x = p % w;
      sx += x;
      // sem criar array por pixel (laço quente em fotos grandes)
      if (x > 0 && m[p - 1] && !rot[p - 1]) { rot[p - 1] = n; fila[fim++] = p - 1; }
      if (x < w - 1 && m[p + 1] && !rot[p + 1]) { rot[p + 1] = n; fila[fim++] = p + 1; }
      if (p >= w && m[p - w] && !rot[p - w]) { rot[p - w] = n; fila[fim++] = p - w; }
      if (p < m.length - w && m[p + w] && !rot[p + w]) { rot[p + w] = n; fila[fim++] = p + w; }
    }
    regioes.push({ n, tam: fim, cx: sx / fim / w });
  }
  const maior = regioes.reduce((a, r) => (r.tam > a.tam ? r : a), { n: 0, tam: 0, cx: 0.5 });
  const manter = new Set(regioes
    .filter((r) => r.n === maior.n || (r.tam >= maior.tam * 0.04 && r.cx > 0.3 && r.cx < 0.7))
    .map((r) => r.n));
  const o = new Uint8Array(m.length);
  for (let i = 0; i < m.length; i++) o[i] = rot[i] && manter.has(rot[i]) ? 1 : 0;
  return o;
}

function preencherBuracos(m: Uint8Array, w: number, h: number): Uint8Array {
  const fora = new Uint8Array(m.length);
  const fila = new Int32Array(m.length);
  let ini = 0, fim = 0;
  const tentar = (p: number) => { if (!m[p] && !fora[p]) { fora[p] = 1; fila[fim++] = p; } };
  for (let x = 0; x < w; x++) { tentar(x); tentar((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { tentar(y * w); tentar(y * w + w - 1); }
  while (ini < fim) {
    const p = fila[ini++];
    const x = p % w;
    if (x > 0) tentar(p - 1); if (x < w - 1) tentar(p + 1);
    if (p >= w) tentar(p - w); if (p < m.length - w) tentar(p + w);
  }
  const o = new Uint8Array(m.length);
  for (let i = 0; i < m.length; i++) o[i] = fora[i] ? 0 : 1;
  return o;
}

// ---------------------------------------------------------------- medição da silhueta

export type Trecho = [number, number]; // x inicial e final (inclusive)
export type Silhueta = { topo: number; base: number; centro: number; niveis: Trecho[][]; w: number; h: number };

function trechosDaLinha(k: Mascara, y: number): Trecho[] {
  const r: Trecho[] = [];
  let ini = -1;
  for (let x = 0; x <= k.w; x++) {
    const v = x < k.w && k.m[y * k.w + x];
    if (v && ini < 0) ini = x;
    else if (!v && ini >= 0) { r.push([ini, x - 1]); ini = -1; }
  }
  return r;
}

/** Corta a silhueta em `n` alturas (0 = cabeça, n-1 = pés). */
export function medirSilhueta(k: Mascara, n = 60): Silhueta | null {
  let topo = -1, base = -1;
  for (let y = 0; y < k.h; y++) {
    let tem = false;
    for (let x = 0; x < k.w && !tem; x++) tem = !!k.m[y * k.w + x];
    if (tem) { if (topo < 0) topo = y; base = y; }
  }
  if (topo < 0 || base - topo < 20) return null;
  const H = base - topo + 1;
  // centro: média dos x na faixa do tronco
  let soma = 0, cont = 0;
  for (let y = topo + Math.round(H * 0.2); y < topo + H * 0.45; y++) for (let x = 0; x < k.w; x++) {
    if (k.m[y * k.w + x]) { soma += x; cont++; }
  }
  const centro = cont ? soma / cont : k.w / 2;
  const niveis: Trecho[][] = [];
  for (let i = 0; i < n; i++) niveis.push(trechosDaLinha(k, Math.min(base, Math.round(topo + ((i + 0.5) / n) * H))));
  return { topo, base, centro, niveis, w: k.w, h: k.h };
}

export function avisosDaFoto(k: Mascara, s: Silhueta | null): string[] {
  if (!s) return ['Não encontrei você na foto. Use uma parede lisa e boa luz.'];
  const a: string[] = [];
  let area = 0;
  for (let i = 0; i < k.m.length; i++) area += k.m[i];
  if (area / k.m.length > 0.55) a.push('O fundo não foi separado direito. Fique em frente a uma parede lisa, de cor diferente da roupa.');
  if (s.topo <= 1 || s.base >= k.h - 2) a.push('Cabeça ou pés ficaram cortados. Afaste o celular.');
  if ((s.base - s.topo) / k.h < 0.5) a.push('Você ficou pequena na foto. Chegue um pouco mais perto.');
  return a;
}

export function suavizar(v: number[]): number[] {
  // nas pontas fica o próprio valor (mediana de 2 puxaria para o maior)
  return v.map((x, i) => (i === 0 || i === v.length - 1 ? x : mediana([v[i - 1], x, v[i + 1]])));
}

/** Suavização gaussiana [1 2 1] repetida; as pontas ficam. */
export function suavizarG(v: number[], passadas: number): number[] {
  let a = v;
  for (let p = 0; p < passadas; p++) a = a.map((x, i) => (i === 0 || i === a.length - 1 ? x : (a[i - 1] + 2 * x + a[i + 1]) / 4));
  return a;
}
