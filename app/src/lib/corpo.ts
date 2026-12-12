/**
 * Corpo 3D a partir de 4 fotos (frente, costas, lado direito, lado esquerdo).
 *
 * 1. Cada foto vira uma silhueta (máscara) separando a pessoa de um fundo liso.
 * 2. Em N alturas, a frente/costas dão a largura e os lados dão a profundidade.
 *    A escala em cm vem da altura informada (cabeça aos pés = altura).
 * 3. Cada altura vira uma elipse (ou duas, nas pernas). As elipses formam a malha.
 * Tudo é código puro (sem Skia/React) para poder ser testado.
 */
import type { Pixels } from './recorte';
import type { Medidas } from './perfil';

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

function mediana(v: number[]): number {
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

type Trecho = [number, number]; // x inicial e final (inclusive)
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

// ---------------------------------------------------------------- corpo

export type Elipse = { cx: number; cz: number; rx: number; rz: number }; // cm
/** y em cm a partir do chão; 1 elipse (tronco) ou 2 (pernas). `fita`: perímetro medido com fotos de 3+ ângulos. */
export type Anel = { y: number; e: Elipse[]; fita?: number };
/** `bracos`: até dois tubos (esquerdo e direito), anéis de cima para baixo. Corpos salvos antes não têm. */
export type Corpo = { alturaCm: number; aneis: Anel[]; bracos?: Anel[][]; /** fator na profundidade pelo peso (1 = nada) */ ajustePeso?: number };

type Largura = { modo: 1 | 2; c: number[]; r: number[] }; // centros e raios em px relativos ao centro

function larguraFrontal(s: Silhueta, i: number, espelhar: boolean): Largura | null {
  const t = s.niveis[i];
  const c = s.centro;
  const conv = (a: number, b: number) => {
    const m = (a + b) / 2 - c;
    return { c: espelhar ? -m : m, r: (b - a + 1) / 2 };
  };
  const meio = t.find(([a, b]) => a <= c && c <= b);
  if (meio) { const v = conv(...meio); return { modo: 1, c: [v.c], r: [v.r] }; }
  const esq = t.filter(([, b]) => b < c).sort((p, q) => q[1] - p[1])[0];
  const dir = t.filter(([a]) => a > c).sort((p, q) => p[0] - q[0])[0];
  if (!esq || !dir) return null;
  const e = conv(...esq), d = conv(...dir);
  const pernas = [e, d].sort((p, q) => p.c - q.c);
  return { modo: 2, c: pernas.map((p) => p.c), r: pernas.map((p) => p.r) };
}

/** Profundidade (raio) e deslocamento para a frente, em px, numa foto de lado. */
function larguraLateral(s: Silhueta, i: number, sentido: number, ref: number): { c: number; r: number } | null {
  const t = s.niveis[i];
  if (!t.length) return null;
  const alvo = t.find(([a, b]) => a <= ref && ref <= b)
    ?? [...t].sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))[0];
  return { c: sentido * ((alvo[0] + alvo[1]) / 2 - ref), r: (alvo[1] - alvo[0] + 1) / 2 };
}

/** Para que lado (no eixo x da imagem) a pessoa está virada numa foto de lado: pés apontam para a frente. */
export function sentidoDoLado(s: Silhueta, padrao: 1 | -1): 1 | -1 {
  const n = s.niveis.length;
  if (n < 4) return padrao;
  const meio = (t: Trecho[]) => {
    if (!t.length) return null;
    const a = Math.min(...t.map((x) => x[0])), b = Math.max(...t.map((x) => x[1]));
    return (a + b) / 2;
  };
  const pe = meio(s.niveis[n - 1]), tornozelo = meio(s.niveis[n - 4]);
  if (pe == null || tornozelo == null) return padrao;
  const H = s.base - s.topo + 1;
  const d = pe - tornozelo;
  return Math.abs(d) > H * 0.006 ? (d > 0 ? 1 : -1) : padrao;
}

function suavizar(v: number[]): number[] {
  // nas pontas fica o próprio valor (mediana de 2 puxaria para o maior)
  return v.map((x, i) => (i === 0 || i === v.length - 1 ? x : mediana([v[i - 1], x, v[i + 1]])));
}

/** Suavização gaussiana [1 2 1] repetida; as pontas ficam. */
function suavizarG(v: number[], passadas: number): number[] {
  let a = v;
  for (let p = 0; p < passadas; p++) a = a.map((x, i) => (i === 0 || i === a.length - 1 ? x : (a[i - 1] + 2 * x + a[i + 1]) / 4));
  return a;
}

/** Trechos fora do corpo (à esquerda e à direita) numa altura da foto de frente/costas: os braços. */
function bracosNoNivel(s: Silhueta, i: number, espelhar: boolean): { c: number; r: number }[] {
  const t = s.niveis[i];
  const c = s.centro;
  const meio = t.find(([a, b]) => a <= c && c <= b);
  let corpo: Trecho[];
  if (meio) corpo = [meio];
  else {
    const esq = t.filter(([, b]) => b < c).sort((p, q) => q[1] - p[1])[0];
    const dir = t.filter(([a]) => a > c).sort((p, q) => p[0] - q[0])[0];
    if (!esq || !dir) return [];
    corpo = [esq, dir];
  }
  const x0 = Math.min(...corpo.map((p) => p[0])), x1 = Math.max(...corpo.map((p) => p[1]));
  const fora = [
    t.filter(([, b]) => b < x0).sort((p, q) => q[1] - p[1])[0],
    t.filter(([a]) => a > x1).sort((p, q) => p[0] - q[0])[0],
  ].filter(Boolean) as Trecho[];
  return fora.map(([a, b]) => { const m = (a + b) / 2 - c; return { c: espelhar ? -m : m, r: (b - a + 1) / 2 }; });
}

/**
 * Braços a partir das fotos de frente e costas (braços afastados do corpo, como pede a tela).
 * Onde o braço encosta no ombro ele some na silhueta: o tubo é prolongado em linha reta até o
 * ombro e o tronco nessa faixa é estreitado (senão o busto mediria o braço junto).
 */
/**
 * Pescoço: anel mais fino entre 75% e 93% da altura (acima dele o cabelo alarga).
 * Ombro: primeiro anel abaixo do pescoço com mais que o dobro da largura dele.
 */
function pescocoEOmbro(aneis: Anel[], A: number): { yP: number | null; yOmbro: number } {
  const cand = aneis.filter((a) => a.e.length === 1 && a.y >= A * 0.75 && a.y <= A * 0.93);
  if (!cand.length) return { yP: null, yOmbro: A * 0.815 };
  const p = cand.reduce((m, a) => (a.e[0].rx < m.e[0].rx ? a : m));
  const ombro = aneis.find((a) => a.e.length === 1 && a.y < p.y && a.y >= p.y - A * 0.12 && a.e[0].rx >= p.e[0].rx * 2.2);
  return { yP: p.y, yOmbro: ombro ? ombro.y : p.y - A * 0.05 };
}

function acharBracos(
  s: Record<Pose, Silhueta>, n: number, A: number, kF: number, kC: number, aneis: Anel[], yOmbro: number, encostado: Set<Anel>,
): Anel[][] {
  const lados: { i: number; y: number; c: number; r: number }[][] = [[], []];
  for (let i = 0; i < n; i++) {
    const y = A * (1 - (i + 0.5) / n);
    if (y > yOmbro - A / n || y < A * 0.3) continue; // acima: ombro e cabelo; abaixo: mãos não chegam
    const vs = [
      ...bracosNoNivel(s.frente, i, false).map((b) => ({ c: b.c * kF, r: b.r * kF })),
      ...bracosNoNivel(s.costas, i, true).map((b) => ({ c: b.c * kC, r: b.r * kC })),
    ];
    for (const [j, sinal] of [[0, -1], [1, 1]] as const) {
      const v = vs.filter((b) => Math.sign(b.c) === sinal);
      if (!v.length) continue;
      lados[j].push({ i, y, c: v.reduce((a, b) => a + b.c, 0) / v.length, r: v.reduce((a, b) => a + b.r, 0) / v.length });
    }
  }
  const tronco = aneis.filter((a) => a.e.length === 1);
  const troncoEm = (y: number) => tronco.reduce<Anel | null>((m, a) => (!m || Math.abs(a.y - y) < Math.abs(m.y - y) ? a : m), null);
  const passo = A / n;
  const res: Anel[][] = [];
  for (const pts of lados) {
    // maior sequência contínua (tolera 1 nível faltando)
    let melhor: typeof pts = [], atual: typeof pts = [];
    for (const p of pts) {
      if (atual.length && p.i - atual[atual.length - 1].i > 2) atual = [];
      atual.push(p);
      if (atual.length > melhor.length) melhor = [...atual];
    }
    if (melhor.length < n * 0.12) continue;
    const r = suavizarG(melhor.map((p) => mediana(melhor.slice(Math.max(0, melhor.indexOf(p) - 2), melhor.indexOf(p) + 3).map((q) => q.r))), 2);
    const c = suavizarG(melhor.map((p) => p.c), 2);
    const yAxila = melhor[0].y;
    // inclinação do braço (cm em x por cm em y) no trecho de cima
    const m = Math.min(6, melhor.length - 1);
    const incl = (c[0] - c[m]) / (melhor[0].y - melhor[m].y);
    const rAxila = r[0];
    // estreita o tronco entre a axila e o ombro (lá a silhueta inclui o braço)
    // Largura do tronco logo abaixo da axila (onde o braço já está solto). No nível da axila a silhueta
    // ainda junta braço e tronco, e usá-lo como referência deixava o busto largo demais.
    const abaixo = tronco.filter((a) => a.y <= yAxila && a.y >= yAxila - 5 * passo).map((a) => a.e[0].rx);
    const rxRef = abaixo.length ? Math.min(...abaixo) : troncoEm(yAxila)?.e[0].rx;
    if (rxRef) for (const a of tronco) {
      if (a.y <= yAxila - 5 * passo || a.y > yOmbro) continue;
      const lim = rxRef * (1 + 0.25 * Math.max(0, a.y - yAxila) / Math.max(1, yOmbro - yAxila));
      a.e[0].rx = Math.min(a.e[0].rx, lim);
      if (a.y > yAxila) encostado.add(a);
    }
    const serie: Anel[] = [];
    // prolonga até o ombro
    for (let y = yOmbro - rAxila * 1.7; y > yAxila + passo * 0.5; y -= passo) { // topo do braço fica abaixo da linha do ombro
      const t = troncoEm(y);
      let cx = c[0] + incl * (y - yAxila);
      if (t) {
        const borda = t.e[0].cx + Math.sign(cx) * t.e[0].rx;
        // o centro do braço fica um pouco para dentro da borda do ombro
        cx = Math.sign(cx) * Math.min(Math.abs(cx), Math.abs(borda) - rAxila * 0.8);
      }
      serie.push({ y, e: [{ cx, cz: t?.e[0].cz ?? 0, rx: rAxila * 1.05, rz: rAxila * 1.05 }] });
    }
    melhor.forEach((p, k) => {
      const t = troncoEm(p.y);
      const cz = p.y > (tronco[tronco.length - 1]?.y ?? 0) ? t?.e[0].cz ?? 0 : (aneis.find((a) => Math.abs(a.y - p.y) < passo && a.e.length === 2)?.e[0].cz ?? 0);
      // corte horizontal de um tubo inclinado é mais largo que o tubo: corrige a profundidade
      const k0 = Math.max(0, k - 2), k1 = Math.min(melhor.length - 1, k + 2);
      const dcdy = k1 > k0 ? (c[k0] - c[k1]) / (melhor[k0].y - melhor[k1].y) : incl;
      serie.push({ y: p.y, e: [{ cx: c[k], cz, rx: r[k], rz: r[k] / Math.sqrt(1 + dcdy * dcdy) }] });
    });
    res.push(serie);
  }
  return res;
}

/**
 * Roupa larga (calça balão, pantalona) engrossa a perna embaixo. Perna de verdade afina da coxa
 * ao tornozelo: limita cada anel por um teto proporcional à coxa e não deixa a perna engordar
 * para baixo (só um pouco, na panturrilha). O pé (últimos 5%) fica livre na profundidade.
 */
function pernasSemRoupaLarga(aneis: Anel[]) {
  const pernas = aneis.filter((a) => a.e.length === 2);
  if (pernas.length < 4) return;
  const yVirilha = pernas[0].y;
  const teto = (u: number) => {
    const pts: [number, number][] = [[0, 1], [0.45, 0.74], [0.62, 0.72], [0.9, 0.46], [1, 0.5]];
    for (let k = 1; k < pts.length; k++) if (u <= pts[k][0]) {
      const [u0, f0] = pts[k - 1], [u1, f1] = pts[k];
      return f0 + ((f1 - f0) * (u - u0)) / (u1 - u0);
    }
    return 0.5;
  };
  for (let j = 0; j < 2; j++) for (const campo of ['rx', 'rz'] as const) {
    const r0 = pernas[0].e[j][campo];
    let menor = r0;
    for (const a of pernas) {
      const u = 1 - a.y / yVirilha;
      if (campo === 'rz' && u > 0.95) continue;
      const v = Math.min(a.e[j][campo], r0 * teto(u) * 1.15, menor * 1.08);
      a.e[j][campo] = v;
      menor = Math.min(menor, v);
    }
  }
}

/**
 * Pernas realistas: simétricas, com afastamento que não cresce para baixo e sem deslocamento para a
 * frente ou para trás (tornozelo dobrado, pé virado e perna torta são raros e quase sempre erro de
 * silhueta: foto de lado com a perna de trás aparecendo, sombra no chão, roupa larga).
 */
function padronizarPernas(aneis: Anel[], A: number) {
  const pernas = aneis.filter((a) => a.e.length === 2);
  if (pernas.length < 3) return;
  const hip = pernas[0];
  const mHip = Math.abs(hip.e[0].cx - hip.e[1].cx) / 2;
  const centro = (hip.e[0].cx + hip.e[1].cx) / 2;
  const maxM = Math.max(mHip * 1.1, A * 0.045);
  const czHip = hip.e[0].cz, lim = A * 0.02;
  for (const a of pernas) {
    const [l, r] = a.e[0].cx <= a.e[1].cx ? [a.e[0], a.e[1]] : [a.e[1], a.e[0]];
    const m = Math.min(maxM, (r.cx - l.cx) / 2);
    const rx = (l.rx + r.rx) / 2, rz = (l.rz + r.rz) / 2;
    const cz = czHip + Math.max(-lim, Math.min(lim, (l.cz + r.cz) / 2 - czHip));
    l.cx = centro - m; r.cx = centro + m;
    l.rx = r.rx = rx; l.rz = r.rz = rz;
    l.cz = r.cz = cz;
  }
}

/**
 * Cabelo armado vira "chapéu" na silhueta. Troca tudo acima do pescoço por uma cabeça em forma de ovo, com proporções médias pela altura.
 */
function cabecaSuave(aneis: Anel[], A: number, yP: number, yOmbro: number) {
  const pesc = aneis.find((a) => a.e.length === 1 && a.y === yP);
  if (!pesc) return;
  const e0 = pesc.e[0];
  e0.rx = Math.min(Math.max(e0.rx, A * 0.022), A * 0.03);
  e0.rz = Math.min(Math.max(e0.rz, e0.rx * 1.05), e0.rx * 1.25);
  // tira tudo acima do pescoço
  for (let k = aneis.length - 1; k >= 0; k--) if (aneis[k].e.length === 1 && aneis[k].y > yP) aneis.splice(k, 1);
  // entre o pescoço e os ombros, o cabelo solto também alarga: não deixa passar de um funil suave
  for (const a of aneis) {
    if (a.e.length !== 1 || a.y >= yP || a.y < yOmbro) continue;
    const u = (yP - a.y) / Math.max(1, yP - yOmbro);
    const ombro = aneis.filter((b) => b.e.length === 1 && b.y < yOmbro)[0]?.e[0];
    const alvo = ombro ? e0.rx + (ombro.rx - e0.rx) * u * u : a.e[0].rx;
    a.e[0].rx = Math.min(a.e[0].rx, alvo);
  }
  const yQ = yP + A * 0.012; // queixo
  const hH = Math.min(Math.max(A - yQ, A * 0.105), A * 0.13);
  const cy = yQ + hH / 2;
  const rx = A * 0.047, rz = A * 0.056, cz = e0.cz + A * 0.008;
  const cab: Anel[] = [];
  const N = 16;
  for (let k = 0; k <= N; k++) {
    const f = 0.06 + ((Math.PI - 0.06) * k) / N; // de cima para baixo
    const y = cy + (hH / 2) * Math.cos(f);
    if (y <= yP + 0.3) break;
    const queixo = Math.cos(f) < 0 ? 1 - 0.12 * -Math.cos(f) : 1; // mandíbula mais estreita
    const sx = Math.pow(Math.max(Math.sin(f), 0), Math.cos(f) < 0 ? 0.55 : 0.8) * queixo; // maxilar cheio, topo redondo
    const baixo = Math.cos(f) < 0; // metade de baixo encontra o pescoço sem degrau
    cab.push({ y, e: [{
      cx: e0.cx, cz: cz + (e0.cz - cz) * Math.max(0, -Math.cos(f)),
      rx: baixo ? Math.max(rx * sx, e0.rx) : rx * sx, rz: baixo ? Math.max(rz * sx, e0.rz) : rz * sx,
    }] });
  }
  // cabeça vai antes de todos os anéis (de cima para baixo)
  aneis.unshift(...cab);
}

/**
 * Na foto de lado o cabelo comprido, o braço e a roupa solta engrossam o tronco (cintura e busto saíam
 * 30% maiores). O tronco de uma pessoa tem profundidade de 55% a 80% da largura; acima de 85% é sinal
 * de contaminação da silhueta (cabelo nas costas, braço junto do corpo), então limita.
 */
const PROFUNDIDADE_MAX = 0.85;
function limitarProfundidadeDoTronco(aneis: Anel[], A: number) {
  for (const a of aneis) {
    if (a.e.length !== 1 || a.y < A * 0.5 || a.y > A * 0.82) continue;
    a.e[0].rz = Math.min(a.e[0].rz, a.e[0].rx * PROFUNDIDADE_MAX);
  }
}

/** Largura do corpo (sem braços) numa altura: o trecho do centro, ou do começo da perna esquerda ao fim da direita. */
function larguraSemBracos(s: Silhueta, i: number): number | null {
  const t = s.niveis[i];
  if (!t) return null;
  const c = s.centro;
  const meio = t.find(([a, b]) => a <= c && c <= b);
  if (meio) return meio[1] - meio[0] + 1;
  const esq = t.filter(([, b]) => b < c).sort((p, q) => q[1] - p[1])[0];
  const dir = t.filter(([a]) => a > c).sort((p, q) => p[0] - q[0])[0];
  return esq && dir ? dir[1] - esq[0] + 1 : null;
}

/**
 * Perímetro "de fita" em cada anel do tronco, medido direto nas silhuetas (sem a suavização da malha,
 * que achata o pico do busto e do quadril e enche a cintura).
 * - Só frente e lado (2 direções): elipse com essas larguras.
 * - Com diagonais (3+ direções): fórmula de Cauchy, π × largura média em todas as direções, que é
 *   o perímetro do contorno convexo, o mesmo que a fita mede. Frente e costas medem a mesma direção,
 *   assim como os dois lados e cada par de diagonais opostas; repetições entram na média.
 * A largura de frente não passa de 10% acima da malha; onde o braço encosta no tronco vale a da malha,
 * que já descontou o braço e cada diagonal é limitada pela caixa frente × lado.
 */
function medirFitas(aneis: Anel[], fotos: FotoExtra[], A: number, n: number, encostado: Set<Anel>, fatorZ = 1) {
  const passo = A / n;
  const porDir = new Map<number, Map<number, number[]>>(); // direção (0–179) → nível → larguras (cm)
  for (const x of fotos) {
    const dir = ANGULOS[x.pose] % 180;
    const k = A / (x.sil.base - x.sil.topo + 1);
    const m = porDir.get(dir) ?? new Map<number, number[]>();
    for (let i = 0; i < x.sil.niveis.length; i++) {
      const w = larguraSemBracos(x.sil, i);
      if (w != null) m.set(i, [...(m.get(i) ?? []), w * k]);
    }
    porDir.set(dir, m);
  }
  const media = (v: number[]) => v.reduce((p, q) => p + q, 0) / v.length;
  const alvo = aneis.filter((a) => a.y >= A * 0.4 && a.y <= A * 0.8);
  for (const a of alvo) {
    const i = Math.round((1 - a.y / A) * n - 0.5);
    if (Math.abs(A * (1 - (i + 0.5) / n) - a.y) > passo * 0.25) continue; // anel criado (cabeça)
    const x0 = Math.min(...a.e.map((e) => e.cx - e.rx)), x1 = Math.max(...a.e.map((e) => e.cx + e.rx));
    const mx = x1 - x0, mz = 2 * Math.max(...a.e.map((e) => e.rz));
    const bruta = (d: number) => { const v = porDir.get(d)?.get(i); return v?.length ? media(v) : null; };
    const wx = encostado.has(a) ? mx : Math.min(bruta(0) ?? mx, mx * 1.1), wz = Math.min((bruta(90) ?? mz) * fatorZ, mz * 1.1);
    const ws = [wx, wz];
    for (const [d, m] of porDir) {
      if (d % 90 === 0) continue;
      const v = m.get(i);
      if (!v?.length) continue;
      const r = (d * Math.PI) / 180;
      ws.push(Math.min(media(v), (wx * Math.abs(Math.cos(r)) + wz * Math.abs(Math.sin(r))) * 1.03));
    }
    a.fita = ws.length >= 3 ? Math.PI * media(ws) : perimetroElipse(wx / 2, wz / 2);
  }
  // só tira picos isolados (mediana de 3), sem achatar as curvas
  const com = alvo.filter((a) => a.fita != null);
  const v = suavizar(com.map((a) => a.fita!));
  com.forEach((a, k) => { a.fita = v[k]; });
}

/** `extras`: diagonais e repetições. `perfil`: peso (kg) e idade ajustam a profundidade quando só há 4 fotos. */
export function montarCorpo(
  s: Record<Pose, Silhueta>, alturaCm: number, extras: FotoExtra[] = [], perfil: { peso?: number; idade?: number } = {},
): Corpo {
  const n = s.frente.niveis.length;
  const esc = (p: Pose) => alturaCm / (s[p].base - s[p].topo + 1);
  const kF = esc('frente'), kC = esc('costas'), kD = esc('direita'), kE = esc('esquerda');
  // referência de cada foto de lado: centro médio dos trechos
  const refLado = (k: Silhueta) => {
    const cs = k.niveis.flatMap((t) => t.map(([a, b]) => (a + b) / 2));
    return cs.length ? cs.reduce((x, y) => x + y, 0) / cs.length : k.centro;
  };
  const rD = refLado(s.direita), rE = refLado(s.esquerda);
  const sD = sentidoDoLado(s.direita, 1), sE = sentidoDoLado(s.esquerda, -1);

  // primeira altura (de cima para baixo) em que aparecem duas pernas
  let iPernas = n;
  for (let i = Math.floor(n * 0.4); i < n; i++) {
    const f = larguraFrontal(s.frente, i, false);
    if (f?.modo === 2) { iPernas = i; break; }
  }

  const aneis: Anel[] = [];
  for (let i = 0; i < n; i++) {
    const y = alturaCm * (1 - (i + 0.5) / n);
    let f = larguraFrontal(s.frente, i, false);
    let c = larguraFrontal(s.costas, i, true);
    const pernas = i >= iPernas;
    const forcar = (l: Largura | null): Largura | null => {
      if (!l || !pernas || l.modo === 2) return l;
      // pés juntos: divide o trecho em dois no centro
      const r = l.r[0] / 2;
      return { modo: 2, c: [l.c[0] - r, l.c[0] + r], r: [r, r] };
    };
    f = forcar(f); c = forcar(c);
    if (!f && !c) continue;
    const ld = larguraLateral(s.direita, i, sD, rD);
    const le = larguraLateral(s.esquerda, i, sE, rE);
    const prof = [ld && { c: ld.c * kD, r: ld.r * kD }, le && { c: le.c * kE, r: le.r * kE }].filter(Boolean) as { c: number; r: number }[];
    const rz = prof.length ? prof.reduce((a, p) => a + p.r, 0) / prof.length : 0;
    const cz = prof.length ? prof.reduce((a, p) => a + p.c, 0) / prof.length : 0;
    const usar = [f && { l: f, k: kF }, c && { l: c, k: kC }].filter((x) => x && x.l.modo === (pernas ? 2 : 1)) as { l: Largura; k: number }[];
    if (!usar.length) continue;
    const qt = pernas ? 2 : 1;
    const e: Elipse[] = [];
    for (let j = 0; j < qt; j++) {
      const rx = usar.reduce((a, u) => a + u.l.r[j] * u.k, 0) / usar.length;
      const cx = usar.reduce((a, u) => a + u.l.c[j] * u.k, 0) / usar.length;
      // nas pernas a foto de lado mostra as duas sobrepostas: a profundidade não passa da largura de uma perna × 1,4
      e.push({ cx, cz, rx, rz: rz > 0 ? (pernas ? Math.min(rz, rx * 1.4) : rz) : rx * 0.7 });
    }
    aneis.push({ y, e });
  }
  // suaviza ruído vertical em cada série (tronco e pernas separadamente)
  const series = (qt: 1 | 2) => aneis.map((a, i) => (a.e.length === qt ? i : -1)).filter((i) => i >= 0);
  for (const qt of [1, 2] as const) {
    const idx = series(qt);
    for (let j = 0; j < qt; j++) for (const campo of ['cx', 'cz', 'rx', 'rz'] as const) {
      const v = suavizar(idx.map((i) => aneis[i].e[j][campo]));
      idx.forEach((i, k) => { aneis[i].e[j][campo] = v[k]; });
    }
  }

  const po = pescocoEOmbro(aneis, alturaCm);
  const encostado = new Set<Anel>(); // anéis em que o braço encosta no tronco na foto de frente
  const bracos = acharBracos(s, n, alturaCm, kF, kC, aneis, po.yOmbro, encostado);
  pernasSemRoupaLarga(aneis);
  padronizarPernas(aneis, alturaCm);
  // segunda passada, mais suave (tira os degraus entre os anéis)
  for (const qt of [1, 2] as const) {
    const idx = series(qt);
    for (let j = 0; j < qt; j++) for (const campo of ['cx', 'cz', 'rx', 'rz'] as const) {
      const v = suavizarG(idx.map((i) => aneis[i].e[j][campo]), 2);
      idx.forEach((i, k) => { aneis[i].e[j][campo] = v[k]; });
    }
  }
  limitarProfundidadeDoTronco(aneis, alturaCm);
  if (po.yP != null) cabecaSuave(aneis, alturaCm, po.yP, po.yOmbro);
  const temDiagonais = extras.some((x) => ANGULOS[x.pose] % 90 !== 0);
  const ajustePeso = ajustarPeloPeso({ alturaCm, aneis, bracos }, perfil.peso, perfil.idade, temDiagonais);
  medirFitas(aneis, [...POSES.map((p) => ({ pose: p, sil: s[p] })), ...extras], alturaCm, n, encostado, ajustePeso);

  // centraliza o tronco em z
  const tronco = aneis.filter((a) => a.e.length === 1);
  const mz = tronco.length ? tronco.reduce((a, t) => a + t.e[0].cz, 0) / tronco.length : 0;
  for (const a of aneis) for (const e of a.e) e.cz -= mz;
  for (const b of bracos) for (const a of b) for (const e of a.e) e.cz -= mz;
  return { alturaCm, aneis, bracos, ajustePeso };
}

// ---------------------------------------------------------------- volume e peso

/** Volume do avatar em litros (soma de fatias elípticas: tronco com cabeça, pernas e braços). */
export function volumeLitros(c: Corpo): number {
  const fatias = (serie: { y: number; area: number }[]) => {
    let v = 0;
    for (let j = 0; j + 1 < serie.length; j++) v += (Math.abs(serie[j].y - serie[j + 1].y) * (serie[j].area + serie[j + 1].area)) / 2;
    return v;
  };
  const area = (e: Elipse) => Math.PI * e.rx * e.rz;
  let cm3 = fatias(c.aneis.filter((a) => a.e.length === 1).map((a) => ({ y: a.y, area: area(a.e[0]) })));
  cm3 += fatias(c.aneis.filter((a) => a.e.length === 2).map((a) => ({ y: a.y, area: area(a.e[0]) + area(a.e[1]) })));
  for (const b of c.bracos ?? []) cm3 += fatias(b.map((a) => ({ y: a.y, area: Math.PI * a.e[0].rz * a.e[0].rz })));
  return cm3 / 1000;
}

/**
 * Volume esperado pelo peso: gordura corporal estimada pelo IMC e pela idade (Deurenberg, mulheres)
 * e densidade do corpo pela fórmula de Siri. Sem idade, usa 30 anos.
 */
export function volumeEsperadoLitros(pesoKg: number, alturaCm: number, idade = 30): number {
  const imc = pesoKg / (alturaCm / 100) ** 2;
  const gordura = Math.min(55, Math.max(8, 1.2 * imc + 0.23 * idade - 5.4));
  const densidade = 495 / (gordura + 450); // kg/L
  return pesoKg / densidade;
}

/**
 * A profundidade (foto de lado) é a medida mais incerta: braço na frente do corpo, postura, respiração.
 * Com só 4 fotos, o peso corrige a profundidade de tronco e pernas para o volume bater com o esperado,
 * pela metade da diferença e no máximo 8%. Com diagonais as fotos já fecham a forma: nada muda.
 * Devolve o fator aplicado (1 = nada).
 */
function ajustarPeloPeso(c: Corpo, peso: number | undefined, idade: number | undefined, temDiagonais: boolean): number {
  if (!peso || temDiagonais) return 1;
  const atual = volumeLitros(c);
  if (!(atual > 0)) return 1;
  const f = Math.min(1.08, Math.max(0.92, Math.sqrt(volumeEsperadoLitros(peso, c.alturaCm, idade) / atual)));
  for (const a of c.aneis) for (const e of a.e) e.rz *= f;
  for (const b of c.bracos ?? []) for (const a of b) for (const e of a.e) e.rz *= f; // o volume conta os braços
  return f;
}

// ---------------------------------------------------------------- medidas

export const perimetroElipse = (a: number, b: number) =>
  Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));

function perimetroNoAnel(a: Anel): number {
  if (a.fita) return a.fita;
  if (a.e.length === 1) return perimetroElipse(a.e[0].rx, a.e[0].rz);
  const x0 = Math.min(...a.e.map((e) => e.cx - e.rx)), x1 = Math.max(...a.e.map((e) => e.cx + e.rx));
  return perimetroElipse((x1 - x0) / 2, Math.max(...a.e.map((e) => e.rz)));
}

/** Busto, cintura e quadril (cm), procurados em faixas de altura típicas. */
export function medidas(c: Corpo): Medidas {
  const faixa = (a: number, b: number) => c.aneis.filter((x) => x.y >= c.alturaCm * a && x.y <= c.alturaCm * b).map(perimetroNoAnel);
  const maxOu0 = (v: number[]) => (v.length ? Math.max(...v) : 0);
  const minOu0 = (v: number[]) => (v.length ? Math.min(...v) : 0);
  return {
    busto: Math.round(maxOu0(faixa(0.69, 0.76))),
    cintura: Math.round(minOu0(faixa(0.59, 0.66))),
    quadril: Math.round(maxOu0(faixa(0.47, 0.56))),
  };
}

// ---------------------------------------------------------------- malha

/** `parte` de cada vértice: 0 tronco e cabeça, 1/2 perna esquerda/direita, 3/4 braço esquerdo/direito. */
export type Malha = {
  pos: Float32Array; tris: Uint32Array; parte?: Uint8Array; esqueleto?: Esqueleto;
  /** cor RGB de cada vértice (roupas); sem ela, tudo na cor da pele */
  cor?: Uint8Array;
  /** peso (0..1) da rotação de ombro/quadril em cada vértice (malha humana: junta macia) */
  peso?: Float32Array;
  /** material de cada vértice (cena 3D): 0 pele, 1 cabelo, 2 tecido */
  mat?: Uint8Array;
};
type Junta = [number, number, number];
/** Juntas na pose das fotos (cm). Braço: ombro, ângulo com a vertical (rad) e comprimento. */
export type Esqueleto = {
  pernas: { quadril: Junta; joelho: Junta }[]; // [esquerda, direita]
  bracos: ({ ombro: Junta; cotovelo: Junta; ang: number; comp: number; lado: 1 | -1 } | null)[]; // [esquerdo, direito]
};

/** Catmull-Rom entre anéis: um anel intermediário em cada vão (silhueta sem quinas). */
function refinar(serie: { y: number; e: Elipse }[]): { y: number; e: Elipse }[] {
  if (serie.length < 3) return serie;
  const o: { y: number; e: Elipse }[] = [];
  const cr = (p0: number, p1: number, p2: number, p3: number) => (-p0 + 9 * p1 + 9 * p2 - p3) / 16; // t = 0,5
  for (let j = 0; j < serie.length; j++) {
    o.push(serie[j]);
    if (j + 1 >= serie.length) break;
    const a = serie[Math.max(0, j - 1)], b = serie[j], c = serie[j + 1], d = serie[Math.min(serie.length - 1, j + 2)];
    const campo = (k: keyof Elipse) => cr(a.e[k], b.e[k], c.e[k], d.e[k]);
    o.push({ y: (b.y + c.y) / 2, e: { cx: campo('cx'), cz: campo('cz'), rx: Math.max(0.1, campo('rx')), rz: Math.max(0.1, campo('rz')) } });
  }
  return o;
}

/** Tubos de anéis elípticos (tronco com cabeça, duas pernas e braços), com tampas. Triângulos virados para fora. */
export const PELE_BASE = [232, 186, 164];
const CABELO = [58, 40, 32];

export function gerarMalha(c: Corpo, lados = 28): Malha {
  const pos: number[] = [];
  const tris: number[] = [];
  const parte: number[] = [];
  const cor: number[] = [];
  let parteAtual = 0;
  let corAtual: number[] = [...PELE_BASE];
  const anel = (y: number, e: Elipse) => {
    const base = pos.length / 3;
    for (let k = 0; k < lados; k++) { parte.push(parteAtual); cor.push(...corAtual); }
    for (let k = 0; k < lados; k++) {
      const t = (k / lados) * Math.PI * 2;
      pos.push(e.cx + e.rx * Math.cos(t), y, e.cz + e.rz * Math.sin(t));
    }
    return base;
  };
  const tri = (a: number, b: number, d: number, dentro: number[]) => {
    // orienta para fora: normal aponta para longe do ponto `dentro`
    const P = (i: number) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    const [A, B, D] = [P(a), P(b), P(d)];
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [D[0] - A[0], D[1] - A[1], D[2] - A[2]];
    const nrm = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const m = [(A[0] + B[0] + D[0]) / 3 - dentro[0], (A[1] + B[1] + D[1]) / 3 - dentro[1], (A[2] + B[2] + D[2]) / 3 - dentro[2]];
    if (nrm[0] * m[0] + nrm[1] * m[1] + nrm[2] * m[2] < 0) tris.push(a, d, b); else tris.push(a, b, d);
  };
  const tampa = (b0: number, y: number, e: Elipse, dy: number) => {
    // anel copiado: a tampa não entorta as normais da lateral (senão aparece uma faixa clara na borda)
    const b = pos.length / 3;
    for (let k = 0; k < lados; k++) { pos.push(pos[(b0 + k) * 3], pos[(b0 + k) * 3 + 1], pos[(b0 + k) * 3 + 2]); parte.push(parteAtual); cor.push(...corAtual); }
    const centro = pos.length / 3;
    pos.push(e.cx, y + dy, e.cz); parte.push(parteAtual); cor.push(...corAtual);
    for (let k = 0; k < lados; k++) tri(b + k, b + ((k + 1) % lados), centro, [e.cx, y - dy, e.cz]);
  };
  /** Ponta arredondada: anéis que encolhem como um quarto de círculo (sem bico nem quina). */
  const domo = (s: { y: number; e: Elipse }, dir: number, alto: number) =>
    [1, 2, 3, 4].map((k) => {
      const t = (k / 5) * (Math.PI / 2);
      return { y: s.y + dir * alto * Math.sin(t), e: { ...s.e, rx: s.e.rx * Math.cos(t), rz: s.e.rz * Math.cos(t) } };
    });
  type Ponta = { domo?: number; tampa?: number; aberta?: boolean };
  const tubo = (bruta: { y: number; e: Elipse }[], topo: Ponta = { tampa: 3 }, fundo: Ponta = { tampa: 0.5 }) => {
    if (bruta.length < 2) return;
    let serie = refinar(bruta);
    const sobe = Math.sign(serie[0].y - serie[serie.length - 1].y) || 1;
    if (topo.domo) serie = [...domo(serie[0], sobe, topo.domo).reverse(), ...serie];
    if (fundo.domo) serie = [...serie, ...domo(serie[serie.length - 1], -sobe, fundo.domo)];
    const bases = serie.map((s) => anel(s.y, s.e));
    for (let j = 0; j + 1 < serie.length; j++) {
      const a = bases[j], b = bases[j + 1];
      const dentro = [(serie[j].e.cx + serie[j + 1].e.cx) / 2, (serie[j].y + serie[j + 1].y) / 2, (serie[j].e.cz + serie[j + 1].e.cz) / 2];
      for (let k = 0; k < lados; k++) {
        const k2 = (k + 1) % lados;
        tri(a + k, a + k2, b + k, dentro);
        tri(a + k2, b + k2, b + k, dentro);
      }
    }
    const p = serie[0], u = serie[serie.length - 1];
    if (!topo.aberta) tampa(bases[0], p.y, p.e, sobe * Math.min(p.e.rx, topo.tampa ?? 0.3));
    if (!fundo.aberta) tampa(bases[bases.length - 1], u.y, u.e, -sobe * Math.min(u.e.rx, fundo.tampa ?? 0.3));
  };
  const tronco = c.aneis.filter((a) => a.e.length === 1).map((a) => ({ y: a.y, e: a.e[0] }));
  tubo(tronco, { tampa: 0.3 }, { tampa: 0.5 });
  const fimTronco = tronco[tronco.length - 1];
  const A = c.alturaCm;
  const esqueleto: Esqueleto = { pernas: [], bracos: [null, null] };
  for (const j of [0, 1]) {
    const perna = c.aneis.filter((a) => a.e.length === 2).map((a) => ({ y: a.y, e: a.e[j] }));
    // a perna começa um pouco dentro do tronco e alargada até a borda do quadril, sem degrau na virilha
    if (fimTronco && perna.length) {
      const t = fimTronco.e, p0 = perna[0].e;
      const borda = t.cx + Math.sign(p0.cx - t.cx || (j ? 1 : -1)) * t.rx;
      const rx = Math.max(p0.rx, (Math.abs(borda - p0.cx) + p0.rx) / 2) * 0.98; // fica rente, por dentro do quadril
      const cx = borda - Math.sign(borda - p0.cx) * rx;
      perna.unshift({ y: fimTronco.y + 0.8, e: { cx, cz: (p0.cz + t.cz) / 2, rx, rz: Math.max(p0.rz, t.rz * 0.92) } });
    }
    if (perna.length) {
      // quadril um pouco acima da virilha; joelho a ~28,5% da altura (proporções médias)
      const topo = perna[0];
      const perto = (y: number) => perna.reduce((m, p) => (Math.abs(p.y - y) < Math.abs(m.y - y) ? p : m));
      const yJ = A * 0.285, pj = perto(yJ);
      esqueleto.pernas.push({ quadril: [topo.e.cx, topo.y + A * 0.03, topo.e.cz], joelho: [pj.e.cx, yJ, pj.e.cz] });
    }
    parteAtual = 1 + j;
    tubo(perna, { tampa: 0.3 }, { tampa: 0.5 }); // tampa rasa em cima: some dentro do tronco, mas fecha a perna ao andar
  }
  for (const b of c.bracos ?? []) {
    if (b.length < 2) continue;
    const lado = b[0].e[0].cx < 0 ? -1 : 1;
    const o = b[0], f = b[b.length - 1];
    const dx = Math.abs(f.e[0].cx - o.e[0].cx), dy = o.y - f.y;
    const comp = Math.hypot(dx, dy);
    const ang = Math.atan2(dx, dy);
    // cotovelo a ~55% do ombro até a ponta da mão
    const k = 0.55;
    // a junta do ombro fica um raio abaixo do topo do braço (senão o ombro "sobe" ao baixar o braço)
    const yO = o.y - o.e[0].rx;
    esqueleto.bracos[lado < 0 ? 0 : 1] = {
      ombro: [o.e[0].cx + lado * Math.sin(ang) * o.e[0].rx, yO, o.e[0].cz], ang, lado, comp,
      cotovelo: [o.e[0].cx + lado * Math.sin(ang) * comp * k, o.y - Math.cos(ang) * comp * k, o.e[0].cz],
    };
    parteAtual = lado < 0 ? 3 : 4;
    tubo(b.map((a) => ({ y: a.y, e: a.e[0] })), { domo: o.e[0].rx * 0.5 }, { domo: 1.5 }); // ombro e mão arredondados
  }

  // ---- detalhes humanos: cabelo, rosto, mãos e pés (elipsoides pequenos, poucos triângulos)
  const sc = A / 165;
  const elips = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, p: number, col: number[], rot = 0, nlat = 7, nlon = 10) => {
    const cs = Math.cos(rot), sn = Math.sin(rot), b0 = pos.length / 3;
    const pt = (dx: number, dy: number, dz: number) => { pos.push(cx + dx * cs - dy * sn, cy + dx * sn + dy * cs, cz + dz); parte.push(p); cor.push(...col); };
    pt(0, ry, 0);
    for (let i = 1; i < nlat; i++) { const th = (i / nlat) * Math.PI; for (let k = 0; k < nlon; k++) { const ph = (k / nlon) * Math.PI * 2; pt(rx * Math.sin(th) * Math.cos(ph), ry * Math.cos(th), rz * Math.sin(th) * Math.sin(ph)); } }
    pt(0, -ry, 0);
    const sul = pos.length / 3 - 1 - b0, dentro = [cx, cy, cz];
    for (let k = 0; k < nlon; k++) tri(b0, b0 + 1 + k, b0 + 1 + ((k + 1) % nlon), dentro);
    for (let i = 0; i + 1 < nlat - 1; i++) for (let k = 0; k < nlon; k++) {
      const a = b0 + 1 + i * nlon + k, b = b0 + 1 + i * nlon + ((k + 1) % nlon), d = a + nlon, e2 = b + nlon;
      tri(a, b, d, dentro); tri(b, e2, d, dentro);
    }
    for (let k = 0; k < nlon; k++) tri(b0 + sul, b0 + sul - nlon + ((k + 1) % nlon), b0 + sul - nlon + k, dentro);
  };
  const cabeca = tronco.filter((a) => a.y > A * 0.86);
  if (cabeca.length > 4) {
    const topo = Math.max(...cabeca.map((a) => a.y));
    const emH = (y: number) => cabeca.reduce((m, a) => (Math.abs(a.y - y) < Math.abs(m.y - y) ? a : m)).e;
    const zf = (y: number) => emH(y).cz + emH(y).rz; // frente do rosto
    const yE = topo - A * 0.056;
    // olhos, sobrancelhas, nariz e boca
    for (const sx of [-1, 1]) {
      elips(emH(yE).cx + sx * 3 * sc, yE, zf(yE) - 0.1 * sc, 1.05 * sc, 0.55 * sc, 0.5 * sc, 0, [250, 248, 244], 0, 5, 8);
      elips(emH(yE).cx + sx * 3 * sc, yE, zf(yE) + 0.2 * sc, 0.5 * sc, 0.5 * sc, 0.3 * sc, 0, [48, 32, 26], 0, 5, 8);
      elips(emH(yE).cx + sx * 3.1 * sc, yE + 1.9 * sc, zf(yE) - 0.2 * sc, 1.7 * sc, 0.3 * sc, 0.4 * sc, 0, CABELO, sx * -0.12, 5, 8);
    }
    const yN = topo - A * 0.083;
    elips(emH(yN).cx, yN, zf(yN) + 0.3 * sc, 1.05 * sc, 1.8 * sc, 1.7 * sc, 0, [...PELE_BASE].map((v) => v * 0.97), 0, 6, 8);
    const yL = topo - A * 0.104;
    elips(emH(yL).cx, yL, zf(yL) - 0.1 * sc, 2.1 * sc, 0.55 * sc, 0.8 * sc, 0, [178, 86, 100], 0, 5, 10);
    // cabelo: calota na cabeça e mechas para trás/ao lado da nuca; a testa e o rosto ficam livres
    const yQ = topo - A * 0.125, linha = topo - A * 0.045, base = yQ - 3 * sc;
    const aneisCab: { y: number; e: Elipse }[] = [];
    const ys = [topo + 0.7, topo + 0.1, topo - 0.8, topo - 1.9, topo - 3.4, ...Array.from({ length: 10 }, (_, k) => topo - 3.4 - ((topo - 3.4 - base) * (k + 1)) / 10)];
    ys.forEach((y, i) => {
      const e = emH(Math.min(y, topo - 0.3));
      const f = Math.min(1, Math.max(0, (linha - y) / (A * 0.02))); // 0 = cobre tudo, 1 = só atrás
      const cobre = { cx: e.cx, cz: e.cz, rx: e.rx + 1.0, rz: e.rz + 1.0 };
      const atras = { cx: e.cx, cz: e.cz - e.rz * 0.45 - 0.3, rx: e.rx + 1.0, rz: e.rz * 0.55 + 1.2 };
      const q = (k: 'cx' | 'cz' | 'rx' | 'rz') => cobre[k] + (atras[k] - cobre[k]) * f;
      const r = i === 0 ? 0.35 : i === 1 ? 0.75 : 1;
      aneisCab.push({ y, e: { cx: q('cx'), cz: q('cz'), rx: q('rx') * r, rz: q('rz') * r } });
    });
    parteAtual = 0; corAtual = CABELO;
    tubo(aneisCab, { tampa: 0.3 }, { tampa: 0.3 });
    corAtual = [...PELE_BASE];
  }
  // pés (um elipsoide para o pé e outro para os dedos) e mãos (palma, 4 dedos e polegar)
  const baixo = c.aneis.filter((a) => a.e.length === 2).sort((a, b) => a.y - b.y)[0];
  if (baixo) for (const j of [0, 1]) {
    const e = baixo.e[j];
    elips(e.cx, 3.2 * sc, e.cz + 7.2 * sc, 4.1 * sc, 3.2 * sc, 12.2 * sc, 1 + j, PELE_BASE, 0, 7, 12);
    elips(e.cx, 2.0 * sc, e.cz + 16 * sc, 3.6 * sc, 2.0 * sc, 4.4 * sc, 1 + j, PELE_BASE, 0, 6, 10);
  }
  for (const b of c.bracos ?? []) {
    if (b.length < 2) continue;
    const f = b[b.length - 1], lado = b[0].e[0].cx < 0 ? -1 : 1;
    const th = lado * Math.atan2(Math.abs(f.e[0].cx - b[0].e[0].cx), b[0].y - f.y), co = Math.cos(th), sn = Math.sin(th);
    const p = lado < 0 ? 3 : 4;
    const mao = (lx: number, ly: number, lz: number, rx: number, ry: number, rz: number) =>
      elips(f.e[0].cx + lx * co - ly * sn, f.y + lx * sn + ly * co, f.e[0].cz + lz, rx, ry, rz, p, PELE_BASE, th, 6, 8);
    mao(0, -4.2 * sc, 0, 1.4 * sc, 4.6 * sc, 3.5 * sc); // palma (fina em x, larga em z)
    [[-2.4, 3.3], [-0.8, 3.8], [0.8, 3.5], [2.4, 2.8]].forEach(([z, len]) => mao(0, -(8.2 + len) * sc, z * sc, 0.65 * sc, len * sc, 0.62 * sc));
    mao(0.3 * sc, -5.4 * sc, 4.1 * sc, 0.8 * sc, 2.7 * sc, 0.75 * sc); // polegar, para a frente
  }
  return { pos: new Float32Array(pos), tris: new Uint32Array(tris), parte: new Uint8Array(parte), esqueleto, cor: new Uint8Array(cor) };
}

// ---------------------------------------------------------------- poses

export const POSES_AVATAR = ['em pé', 'em T', 'sentada', 'andando'] as const;
export type PoseAvatar = (typeof POSES_AVATAR)[number] | 'fotos';

/** Ângulos (graus) de cada pose. Quadril/ombro positivo = para a frente; joelho/cotovelo = dobra. */
type Angulos = {
  quadril: [number, number]; joelho: [number, number];
  /** abertura do braço em relação à vertical, no plano da frente (null = como nas fotos) */
  abertura: number | null;
  ombro: [number, number]; cotovelo: [number, number];
};
const ANG: Record<Exclude<PoseAvatar, 'fotos'>, Angulos> = {
  'em pé': { quadril: [0, 0], joelho: [0, 0], abertura: 8, ombro: [0, 0], cotovelo: [5, 5] },
  'em T': { quadril: [0, 0], joelho: [0, 0], abertura: 88, ombro: [0, 0], cotovelo: [0, 0] },
  sentada: { quadril: [88, 88], joelho: [88, 88], abertura: 10, ombro: [22, 22], cotovelo: [45, 45] },
  andando: { quadril: [22, -14], joelho: [6, 24], abertura: 7, ombro: [-16, 18], cotovelo: [10, 25] },
};

type Vet = [number, number, number];
/** Gira `p` em torno de `c` no plano y–z (eixo x): ângulo positivo leva o que está abaixo para a frente. */
const giraX = (p: Vet, c: Vet, a: number): Vet => {
  const dy = p[1] - c[1], dz = p[2] - c[2], co = Math.cos(a), si = Math.sin(a);
  return [p[0], c[1] + co * dy + si * dz, c[2] - si * dy + co * dz];
};
/** Gira `p` em torno de `c` no plano x–y (eixo z), anti-horário. */
const giraZ = (p: Vet, c: Vet, a: number): Vet => {
  const dx = p[0] - c[0], dy = p[1] - c[1], co = Math.cos(a), si = Math.sin(a);
  return [c[0] + co * dx - si * dy, c[1] + si * dx + co * dy, p[2]];
};
const mistura = (a: Vet, b: Vet, t: number): Vet => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * Coloca o avatar numa pose. Cada perna gira no quadril e no joelho, cada braço no ombro
 * (abertura e para a frente) e no cotovelo; perto das juntas a dobra é misturada para não abrir fresta.
 * No fim, o corpo desce ou sobe até o pé encostar no chão (y = 0).
 */
export function posar(mal: Malha, pose: PoseAvatar): Malha {
  if (pose === 'fotos' || !mal.parte || !mal.esqueleto) return mal;
  const g = ANG[pose], rad = Math.PI / 180, E = mal.esqueleto;
  const out = new Float32Array(mal.pos.length);
  const zona = 4; // cm de mistura em volta das juntas
  for (let i = 0; i < mal.parte.length; i++) {
    let p: Vet = [mal.pos[i * 3], mal.pos[i * 3 + 1], mal.pos[i * 3 + 2]];
    const parte = mal.parte[i];
    if (parte === 1 || parte === 2) {
      const j = parte - 1, perna = E.pernas[j];
      if (perna) {
        const { quadril, joelho } = perna;
        // canela: dobra no joelho (para trás), com mistura perto dele
        const t = Math.min(1, Math.max(0, (joelho[1] + zona - p[1]) / (2 * zona)));
        if (t > 0) p = mistura(p, giraX(p, joelho, -g.joelho[j] * rad), t);
        p = giraX(p, quadril, g.quadril[j] * rad * (mal.peso ? mal.peso[i] : 1));
      }
    } else if (parte === 5 && E.pernas.length === 2) {
      // saia/vestido: um bloco só, gira com a média das pernas (não abre ao sentar); ao andar, alarga para as pernas não furarem
      const [q0, q1] = E.pernas, qm = (g.quadril[0] + g.quadril[1]) / 2;
      const piv: Vet = [(q0.quadril[0] + q1.quadril[0]) / 2, (q0.quadril[1] + q1.quadril[1]) / 2, (q0.quadril[2] + q1.quadril[2]) / 2];
      const t = Math.min(1, Math.max(0, (piv[1] + 2 - p[1]) / 4));
      const abre = 1 + 1.6 * Math.sin(Math.min(Math.abs(g.quadril[0] - g.quadril[1]) * rad, Math.PI / 3)) * t;
      p = [p[0], p[1], piv[2] + (p[2] - piv[2]) * abre];
      if (t > 0) p = mistura(p, giraX(p, piv, qm * rad), t);
    } else if (parte === 3 || parte === 4) {
      const j = parte - 3, b = E.bracos[j];
      if (b) {
        const { ombro, cotovelo, ang, lado } = b;
        // antebraço: dobra no cotovelo (para a frente)
        const dist = (q: Vet, r: Vet) => Math.hypot(q[0] - r[0], q[1] - r[1]);
        const dO = dist(p, ombro), dC = Math.hypot(cotovelo[0] - ombro[0], cotovelo[1] - ombro[1]);
        const t = Math.min(1, Math.max(0, (dO - dC + zona) / (2 * zona)));
        if (t > 0) p = mistura(p, giraX(p, cotovelo, g.cotovelo[j] * rad), t);
        const w = mal.peso ? mal.peso[i] : 1;
        if (g.abertura != null) p = giraZ(p, ombro, lado * (g.abertura * rad - ang) * w);
        p = giraX(p, ombro, g.ombro[j] * rad * w);
      }
    }
    out[i * 3] = p[0]; out[i * 3 + 1] = p[1]; out[i * 3 + 2] = p[2];
  }
  let ymin = Infinity;
  for (let i = 1; i < out.length; i += 3) ymin = Math.min(ymin, out[i]);
  for (let i = 1; i < out.length; i += 3) out[i] -= ymin;
  return { ...mal, pos: out };
}

const cacheNormais = new WeakMap<Malha, Float32Array>();
export function normaisDosVertices(mal: Malha): Float32Array {
  const c = cacheNormais.get(mal);
  if (c) return c;
  const P = mal.pos, N = new Float32Array(P.length);
  for (let t = 0; t < mal.tris.length; t += 3) {
    const a = mal.tris[t] * 3, b = mal.tris[t + 1] * 3, d = mal.tris[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const i of [a, b, d]) { N[i] += nx; N[i + 1] += ny; N[i + 2] += nz; }
  }
  for (let i = 0; i < N.length; i += 3) {
    const n = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1;
    N[i] /= n; N[i + 1] /= n; N[i + 2] /= n;
  }
  cacheNormais.set(mal, N);
  return N;
}

/**
 * Projeta a malha (ortográfica) girada em torno do eixo vertical (`giro`) e um pouco
 * inclinada (`incl`), com luz difusa. Devolve triângulos já ordenados de trás para frente.
 */
export function projetar(
  mal: Malha, giro: number, incl: number, escala: number, ox: number, oy: number,
  corBase: [number, number, number] = [232, 186, 164],
): { pontos: { x: number; y: number }[]; cores: string[] } {
  const cg = Math.cos(giro), sg = Math.sin(giro), ci = Math.cos(incl), si = Math.sin(incl);
  const nv = mal.pos.length / 3;
  const X = new Float32Array(nv), Y = new Float32Array(nv), Z = new Float32Array(nv);
  for (let i = 0; i < nv; i++) {
    const x = mal.pos[i * 3], y = mal.pos[i * 3 + 1], z = mal.pos[i * 3 + 2];
    const x1 = x * cg + z * sg, z1 = -x * sg + z * cg;
    const y2 = y * ci - z1 * si, z2 = y * si + z1 * ci;
    X[i] = x1; Y[i] = y2; Z[i] = z2;
  }
  // normais por vértice (média das faces vizinhas): sombreamento suave, sem facetas
  const N0 = normaisDosVertices(mal);
  const luz = [-0.35, 0.45, 0.82];
  const nl = Math.hypot(...luz);
  const cores1: string[] = new Array(nv);
  const corDo = (i: number) => {
    if (cores1[i]) return cores1[i];
    const x = N0[i * 3], y = N0[i * 3 + 1], z = N0[i * 3 + 2];
    const x1 = x * cg + z * sg, z1 = -x * sg + z * cg;
    const y2 = y * ci - z1 * si, z2 = y * si + z1 * ci;
    // difusa "embrulhada" (terminador suave), sombra avermelhada (pele) e brilho discreto
    const dd = (x1 * luz[0] + y2 * luz[1] + z2 * luz[2]) / nl;
    const w = Math.min(1, Math.max(0, (dd + 0.45) / 1.45)), sombra = 1 - w;
    const borda = Math.pow(1 - Math.max(0, z2), 3) * 0.1;
    const k = 0.5 + 0.55 * w + borda;
    const hz = luz[2] / nl + 1, hl = Math.hypot(luz[0] / nl, luz[1] / nl, hz);
    const brilho = Math.pow(Math.max(0, (x1 * luz[0] / nl + y2 * luz[1] / nl + z2 * hz) / hl), 28) * 14;
    const c = mal.cor;
    const r = c ? c[i * 3] : corBase[0], gg = c ? c[i * 3 + 1] : corBase[1], b = c ? c[i * 3 + 2] : corBase[2];
    const f = (v: number, t: number) => Math.min(255, Math.round(v * k * t + brilho));
    return (cores1[i] = `rgb(${f(r, 1 + 0.12 * sombra)},${f(gg, 1 - 0.04 * sombra)},${f(b, 1 - 0.1 * sombra)})`);
  };
  const vis: { a: number; b: number; c: number; z: number }[] = [];
  for (let t = 0; t < mal.tris.length; t += 3) {
    const a = mal.tris[t], b = mal.tris[t + 1], c = mal.tris[t + 2];
    const ux = X[b] - X[a], uy = Y[b] - Y[a];
    const vx = X[c] - X[a], vy = Y[c] - Y[a];
    if (ux * vy - uy * vx <= 0) continue; // de costas para quem olha
    vis.push({ a, b, c, z: (Z[a] + Z[b] + Z[c]) / 3 });
  }
  vis.sort((p, q) => p.z - q.z);
  const pontos: { x: number; y: number }[] = [];
  const cores: string[] = [];
  for (const v of vis) {
    for (const i of [v.a, v.b, v.c]) {
      pontos.push({ x: ox + X[i] * escala, y: oy - Y[i] * escala });
      cores.push(corDo(i));
    }
  }
  return { pontos, cores };
}

/** Máscara em RGBA (pessoa colorida, fundo transparente), para mostrar na tela. */
export function mascaraRGBA(k: Mascara, rgb: [number, number, number] = [196, 92, 124]): Uint8ClampedArray {
  const o = new Uint8ClampedArray(k.w * k.h * 4);
  for (let i = 0; i < k.m.length; i++) {
    if (!k.m[i]) continue;
    o[i * 4] = rgb[0]; o[i * 4 + 1] = rgb[1]; o[i * 4 + 2] = rgb[2]; o[i * 4 + 3] = 220;
  }
  return o;
}
