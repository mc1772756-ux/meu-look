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
  const faixa = Math.max(2, Math.round(w * 0.015));
  const refLinha = (y: number, x0: number) => {
    const r: number[] = [], g: number[] = [], b: number[] = [];
    for (let yy = Math.max(0, y - 2); yy <= Math.min(h - 1, y + 2); yy++) for (let x = x0; x < x0 + faixa; x++) {
      const i = (yy * w + x) * 4;
      r.push(px[i]); g.push(px[i + 1]); b.push(px[i + 2]);
    }
    return [mediana(r), mediana(g), mediana(b)];
  };
  let m: Uint8Array = new Uint8Array(w * h);
  const lim2 = ((tol / 100) * 441.673) ** 2; // tol é 0–100 da distância máxima RGB
  for (let y = 0; y < h; y++) {
    const e = refLinha(y, 0), d = refLinha(y, w - faixa);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const R = px[i], G = px[i + 1], B = px[i + 2];
      m[y * w + x] = dist2(R, G, B, e) <= lim2 || dist2(R, G, B, d) <= lim2 ? 0 : 1;
    }
  }
  m = dilatar(erodir(m, w, h), w, h);
  m = maiorRegiao(m, w, h);
  return { m: preencherBuracos(m, w, h), w, h };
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

function maiorRegiao(m: Uint8Array, w: number, h: number): Uint8Array {
  const rot = new Int32Array(m.length);
  const fila = new Int32Array(m.length);
  let melhor = 0, melhorTam = 0, n = 0;
  for (let s = 0; s < m.length; s++) {
    if (!m[s] || rot[s]) continue;
    n++;
    let ini = 0, fim = 0;
    fila[fim++] = s; rot[s] = n;
    while (ini < fim) {
      const p = fila[ini++];
      const x = p % w;
      // sem criar array por pixel (laço quente em fotos grandes)
      if (x > 0 && m[p - 1] && !rot[p - 1]) { rot[p - 1] = n; fila[fim++] = p - 1; }
      if (x < w - 1 && m[p + 1] && !rot[p + 1]) { rot[p + 1] = n; fila[fim++] = p + 1; }
      if (p >= w && m[p - w] && !rot[p - w]) { rot[p - w] = n; fila[fim++] = p - w; }
      if (p < m.length - w && m[p + w] && !rot[p + w]) { rot[p + w] = n; fila[fim++] = p + w; }
    }
    if (fim > melhorTam) { melhorTam = fim; melhor = n; }
  }
  const o = new Uint8Array(m.length);
  for (let i = 0; i < m.length; i++) o[i] = rot[i] === melhor && melhor ? 1 : 0;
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
export type Anel = { y: number; e: Elipse[] }; // y em cm a partir do chão; 1 elipse (tronco) ou 2 (pernas)
export type Corpo = { alturaCm: number; aneis: Anel[] };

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

export function montarCorpo(s: Record<Pose, Silhueta>, alturaCm: number): Corpo {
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
  for (const qt of [1, 2]) {
    const idx = aneis.map((a, i) => (a.e.length === qt ? i : -1)).filter((i) => i >= 0);
    for (let j = 0; j < qt; j++) for (const campo of ['cx', 'cz', 'rx', 'rz'] as const) {
      const v = suavizar(idx.map((i) => aneis[i].e[j][campo]));
      idx.forEach((i, k) => { aneis[i].e[j][campo] = v[k]; });
    }
  }
  // centraliza o tronco em z
  const tronco = aneis.filter((a) => a.e.length === 1);
  const mz = tronco.length ? tronco.reduce((a, t) => a + t.e[0].cz, 0) / tronco.length : 0;
  for (const a of aneis) for (const e of a.e) e.cz -= mz;
  return { alturaCm, aneis };
}

// ---------------------------------------------------------------- medidas

export const perimetroElipse = (a: number, b: number) =>
  Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));

function perimetroNoAnel(a: Anel): number {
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

export type Malha = { pos: Float32Array; tris: Uint32Array };

/** Tubos de anéis elípticos (tronco e duas pernas), com tampas. Triângulos virados para fora. */
export function gerarMalha(c: Corpo, lados = 28): Malha {
  const pos: number[] = [];
  const tris: number[] = [];
  const centros: number[][] = [];
  const anel = (y: number, e: Elipse) => {
    const base = pos.length / 3;
    for (let k = 0; k < lados; k++) {
      const t = (k / lados) * Math.PI * 2;
      pos.push(e.cx + e.rx * Math.cos(t), y, e.cz + e.rz * Math.sin(t));
    }
    centros.push([e.cx, y, e.cz]);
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
  const tampa = (b: number, y: number, e: Elipse, dy: number) => {
    const centro = pos.length / 3;
    pos.push(e.cx, y + dy, e.cz);
    for (let k = 0; k < lados; k++) tri(b + k, b + ((k + 1) % lados), centro, [e.cx, y - dy, e.cz]);
  };
  const tubo = (serie: { y: number; e: Elipse }[]) => {
    if (serie.length < 2) return;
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
    tampa(bases[0], p.y, p.e, Math.sign(p.y - u.y) * Math.min(p.e.rx, 3));
    tampa(bases[bases.length - 1], u.y, u.e, Math.sign(u.y - p.y) * 0.5);
  };
  const tronco = c.aneis.filter((a) => a.e.length === 1).map((a) => ({ y: a.y, e: a.e[0] }));
  tubo(tronco);
  const fimTronco = tronco[tronco.length - 1];
  for (const j of [0, 1]) {
    const perna = c.aneis.filter((a) => a.e.length === 2).map((a) => ({ y: a.y, e: a.e[j] }));
    // a perna começa um pouco dentro do tronco, para não sobrar fresta na virilha
    if (fimTronco && perna.length) perna.unshift({ y: fimTronco.y + 1, e: { ...perna[0].e } });
    tubo(perna);
  }
  return { pos: new Float32Array(pos), tris: new Uint32Array(tris) };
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
  const luz = [-0.35, 0.45, 0.82];
  const nl = Math.hypot(...luz);
  const vis: { a: number; b: number; c: number; z: number; l: number }[] = [];
  for (let t = 0; t < mal.tris.length; t += 3) {
    const a = mal.tris[t], b = mal.tris[t + 1], c = mal.tris[t + 2];
    const ux = X[b] - X[a], uy = Y[b] - Y[a], uz = Z[b] - Z[a];
    const vx = X[c] - X[a], vy = Y[c] - Y[a], vz = Z[c] - Z[a];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nz <= 0) continue; // de costas para quem olha
    const n = Math.hypot(nx, ny, nz) || 1;
    const l = Math.max(0, (nx * luz[0] + ny * luz[1] + nz * luz[2]) / (n * nl));
    vis.push({ a, b, c, z: (Z[a] + Z[b] + Z[c]) / 3, l });
  }
  vis.sort((p, q) => p.z - q.z);
  const pontos: { x: number; y: number }[] = [];
  const cores: string[] = [];
  for (const v of vis) {
    const k = 0.38 + 0.62 * v.l;
    const cor = `rgb(${Math.round(corBase[0] * k)},${Math.round(corBase[1] * k)},${Math.round(corBase[2] * k)})`;
    for (const i of [v.a, v.b, v.c]) {
      pontos.push({ x: ox + X[i] * escala, y: oy - Y[i] * escala });
      cores.push(cor);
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
