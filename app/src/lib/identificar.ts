/**
 * Identifica o tipo da peça pela silhueta do recorte (a parte que sobrou depois de tirar o fundo)
 * e sugere as cores. Funciona sem internet: são regras simples de forma, pensadas para a peça
 * fotografada esticada, de frente e em pé na foto. É só uma sugestão: a pessoa pode corrigir.
 */
import { CORES, type Grupo } from './guardaRoupa';

export type Sugestao = {
  grupo: Grupo; tipo?: string; cores: string[];
  confianca: 'alta' | 'media';
  /** Frase curta para mostrar e para o leitor de tela. */
  motivo: string;
};

type Mascara = { m: Uint8Array; w: number; h: number; /** fração da foto inteira coberta pela peça */ cobre: number };

const LADO = 96;

/** Máscara reduzida (até 96 px) e aparada no retângulo da peça. */
function mascara(px: ArrayLike<number>, w: number, h: number): Mascara | null {
  const k = Math.max(1, Math.max(w, h) / LADO);
  const mw = Math.max(1, Math.round(w / k)), mh = Math.max(1, Math.round(h / k));
  const m = new Uint8Array(mw * mh);
  let x0 = mw, y0 = mh, x1 = -1, y1 = -1;
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    const sx = Math.min(w - 1, Math.floor((x + 0.5) * k)), sy = Math.min(h - 1, Math.floor((y + 0.5) * k));
    if (px[(sy * w + sx) * 4 + 3] > 127) {
      m[y * mw + x] = 1;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  let n = 0;
  for (let i = 0; i < m.length; i++) n += m[i];
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  const c = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) c[y * cw + x] = m[(y + y0) * mw + x + x0];
  return { m: c, w: cw, h: ch, cobre: n / m.length };
}

/** Trechos preenchidos de uma linha, juntando buracos pequenos (dobras, sombras). */
function trechos(k: Mascara, y: number): [number, number][] {
  const minBuraco = Math.max(2, Math.round(k.w * 0.04));
  const r: [number, number][] = [];
  let ini = -1;
  for (let x = 0; x <= k.w; x++) {
    const on = x < k.w && k.m[y * k.w + x] === 1;
    if (on && ini < 0) ini = x;
    if (!on && ini >= 0) {
      const ult = r[r.length - 1];
      if (ult && ini - ult[1] - 1 < minBuraco) ult[1] = x - 1; else r.push([ini, x - 1]);
      ini = -1;
    }
  }
  const minTrecho = Math.max(1, k.w * 0.03);
  return r.filter(([a, b]) => b - a + 1 >= minTrecho);
}

/** Largura ocupada (do primeiro ao último pixel) média numa faixa de alturas (frações). */
function largura(k: Mascara, de: number, ate: number): number {
  let soma = 0, n = 0;
  for (let y = Math.floor(de * k.h); y < Math.max(Math.floor(de * k.h) + 1, Math.ceil(ate * k.h)) && y < k.h; y++) {
    const t = trechos(k, y);
    soma += t.length ? t[t.length - 1][1] - t[0][0] + 1 : 0; n++;
  }
  return n ? soma / n / k.w : 0;
}

/** Fração das linhas da faixa que têm duas partes separadas (pernas, alças). */
function dividida(k: Mascara, de: number, ate: number): number {
  let sim = 0, n = 0;
  for (let y = Math.floor(de * k.h); y < Math.ceil(ate * k.h) && y < k.h; y++) {
    if (trechos(k, y).length >= 2) sim++;
    n++;
  }
  return n ? sim / n : 0;
}

/** Tamanhos das partes soltas (vizinhança 4), da maior para a menor. */
function partes(k: Mascara): number[] {
  const visto = new Uint8Array(k.m.length), fila = new Int32Array(k.m.length), r: number[] = [];
  for (let p0 = 0; p0 < k.m.length; p0++) {
    if (!k.m[p0] || visto[p0]) continue;
    let ini = 0, fim = 0; fila[fim++] = p0; visto[p0] = 1;
    while (ini < fim) {
      const p = fila[ini++], x = p % k.w;
      for (const q of [x > 0 ? p - 1 : -1, x < k.w - 1 ? p + 1 : -1, p - k.w, p + k.w]) {
        if (q >= 0 && q < k.m.length && k.m[q] && !visto[q]) { visto[q] = 1; fila[fim++] = q; }
      }
    }
    r.push(fim);
  }
  return r.sort((a, b) => b - a);
}

function lab(r: number, g: number, b: number): [number, number, number] {
  const f = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const R = f(r), G = f(g), B = f(b);
  const t = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const x = t((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047), y = t(0.2126 * R + 0.7152 * G + 0.0722 * B), z = t((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
let paletaLab: { nome: string; l: number; a: number; b: number }[] | null = null;

/** Cores da paleta do app mais presentes na peça (até duas) ou "Estampado". Compara no espaço Lab (mais próximo do olho). */
export function coresDaPeca(px: ArrayLike<number>, w: number, h: number): string[] {
  const lisas = (paletaLab ??= CORES.filter((c) => c.hex !== 'estampa').map((c) => {
    const [l, a, b] = lab(parseInt(c.hex.slice(1, 3), 16), parseInt(c.hex.slice(3, 5), 16), parseInt(c.hex.slice(5, 7), 16));
    return { nome: c.nome, l, a, b };
  }));
  const conta = new Map<string, number>();
  let total = 0;
  const passo = Math.max(1, Math.floor(Math.sqrt((w * h) / 20000)));
  for (let y = 0; y < h; y += passo) for (let x = 0; x < w; x += passo) {
    const i = (y * w + x) * 4;
    if (px[i + 3] <= 127) continue;
    const [L, A, B] = lab(px[i], px[i + 1], px[i + 2]);
    let melhor = lisas[0].nome, d = Infinity;
    for (const c of lisas) {
      const dd = (L - c.l) ** 2 + (A - c.a) ** 2 + (B - c.b) ** 2;
      if (dd < d) { d = dd; melhor = c.nome; }
    }
    conta.set(melhor, (conta.get(melhor) ?? 0) + 1); total++;
  }
  if (!total) return [];
  const ord = [...conta.entries()].sort((a, b) => b[1] - a[1]).map(([nome, n]) => ({ nome, f: n / total }));
  const relevantes = ord.filter((c) => c.f >= 0.1);
  if (ord[0].f < 0.4 && relevantes.length >= 4) return ['Estampado'];
  return ord.filter((c, i) => i === 0 || c.f >= 0.25).slice(0, 2).map((c) => c.nome);
}

/**
 * Sugere grupo e tipo pela silhueta. Devolve null quando a forma não dá pistas
 * (ou o recorte está desligado e a foto inteira ficou visível).
 */
export function identificarPeca(px: ArrayLike<number>, w: number, h: number): Sugestao | null {
  const k = mascara(px, w, h);
  if (!k || k.w < 8 || k.h < 8) return null;
  let cheios = 0;
  for (let i = 0; i < k.m.length; i++) cheios += k.m[i];
  // quase nada foi recortado: sem silhueta para analisar
  if (k.cobre > 0.95) return null;

  const cores = coresDaPeca(px, w, h);
  const asp = k.h / k.w;
  const pts = partes(k);
  const grandes = pts.filter((n) => n >= cheios * 0.15);
  const ok = (grupo: Grupo, tipo: string, confianca: Sugestao['confianca'], motivo: string): Sugestao =>
    ({ grupo, tipo, cores, confianca, motivo });

  // par de calçados: duas partes parecidas, mais largas que altas
  if (grandes.length === 2 && grandes[1] >= grandes[0] * 0.6 && asp < 1.2) {
    return ok('Calçados', 'Tênis', 'media', 'Vi duas partes parecidas, como um par de calçados.');
  }

  const topo = largura(k, 0.12, 0.3), meio = largura(k, 0.45, 0.58), base = largura(k, 0.82, 0.97);
  const pernas = dividida(k, 0.65, 0.97);
  const alcas = dividida(k, 0.0, 0.1);

  if (pernas > 0.6 && dividida(k, 0.0, 0.25) < 0.4) {
    const tipo = asp > 1.25 ? (cores[0] === 'Jeans' ? 'Jeans' : 'Calça') : 'Shorts';
    return ok('Parte de baixo', tipo, 'alta', 'Vi duas pernas separadas na parte de baixo.');
  }
  if (topo > meio * 1.3 && topo > 0.75) {
    const mangaLonga = largura(k, 0.5, 0.65) > 0.8;
    return ok('Parte de cima', mangaLonga ? 'Blusa' : 'Camiseta', 'media', 'Vi mangas abertas dos lados, como numa blusa.');
  }
  if (alcas > 0.6 && dividida(k, 0.3, 0.9) < 0.2) {
    return asp > 1.6
      ? ok('Peça inteira', 'Vestido', 'media', 'Vi alças em cima e uma peça comprida.')
      : ok('Parte de cima', 'Regata', 'media', 'Vi alças em cima e uma peça curta.');
  }
  if (base > topo * 1.3 && dividida(k, 0.3, 0.97) < 0.2) {
    return asp > 1.35
      ? ok('Peça inteira', 'Vestido', 'media', 'A peça é comprida e abre para baixo, como um vestido.')
      : ok('Parte de baixo', 'Saia', 'media', 'A peça é curta e abre para baixo, como uma saia.');
  }
  return null;
}
