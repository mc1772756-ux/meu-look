/**
 * Vestir o avatar 3D: cada peça vira uma "capa" sobre a malha do corpo (a pele empurrada para fora
 * pela folga), só nas partes que o molde do tipo cobre. Saia e vestido ganham um tubo próprio que
 * desce do quadril sem seguir cada perna. A cor de cada vértice vem da foto recortada da peça,
 * projetada de frente (a foto de uma peça estendida tem as mangas abertas, como o avatar nas fotos).
 * Tudo é código puro, para ser testado; a tela só desenha.
 */
import { cascar, type Saida } from './casca';
import { normaisDosVertices, type Malha } from './malha';
import { type Corpo, type Elipse } from './corpo';
import type { Pixels } from './recorte';

export type Textura = { px: Pixels; w: number; h: number };
export type PecaVestir = { id?: string; categoria: string; tipo?: string; cor: [number, number, number]; textura?: Textura };

/** Alturas em fração da altura da pessoa (1 = topo da cabeça). `V` = virilha. */
type Y = number | 'V';
export type Molde = {
  /** faixas do tronco cobertas: [de cima, de baixo] */
  tronco?: [Y, Y][];
  /** fração do braço coberta, do ombro para a mão (0 = sem manga) */
  manga?: number;
  /** perna coberta da virilha até esta altura */
  perna?: Y;
  saia?: { barra: number; roda: number };
  /** calçado: cobre o pé até esta altura */
  pes?: number;
  /** cm entre a pele e o tecido */
  folga: number;
};

const GOLA = 0.825; // base do pescoço
const CINTURA = 0.6;

const MOLDES: Record<string, Molde> = {
  Camiseta: { tronco: [[GOLA, 0.5]], manga: 0.28, folga: 1 },
  Blusa: { tronco: [[GOLA, 0.5]], manga: 0.45, folga: 1.2 },
  Camisa: { tronco: [[GOLA, 0.48]], manga: 0.95, folga: 1.4 },
  Regata: { tronco: [[0.8, 0.5]], folga: 0.8 },
  Cropped: { tronco: [[GOLA, 0.65]], manga: 0.2, folga: 0.6 },
  Tricô: { tronco: [[GOLA, 0.5]], manga: 0.95, folga: 1.8 },
  Body: { tronco: [[GOLA, 'V']], manga: 0.3, folga: 0.3 },
  Jaqueta: { tronco: [[GOLA, 0.5]], manga: 1, folga: 2.6 },
  Casaco: { tronco: [[GOLA, 0.36]], manga: 1, folga: 3.2 },
  Blazer: { tronco: [[GOLA, 0.47]], manga: 1, folga: 2.4 },
  Cardigã: { tronco: [[GOLA, 0.47]], manga: 1, folga: 2.2 },
  Moletom: { tronco: [[GOLA, 0.49]], manga: 1, folga: 2.8 },
  Colete: { tronco: [[0.8, 0.5]], folga: 2.2 },
  Calça: { tronco: [[CINTURA, 'V']], perna: 0.03, folga: 1.2 },
  Jeans: { tronco: [[CINTURA, 'V']], perna: 0.03, folga: 0.8 },
  Legging: { tronco: [[CINTURA, 'V']], perna: 0.04, folga: 0.25 },
  Shorts: { tronco: [[CINTURA, 'V']], perna: 0.41, folga: 1 },
  Bermuda: { tronco: [[CINTURA, 'V']], perna: 0.33, folga: 1.2 },
  Saia: { saia: { barra: 0.36, roda: 1.12 }, folga: 1 },
  Vestido: { tronco: [[0.8, CINTURA]], manga: 0.12, saia: { barra: 0.32, roda: 1.18 }, folga: 1 },
  Macacão: { tronco: [[GOLA, 'V']], manga: 0.25, perna: 0.03, folga: 1.3 },
  Jardineira: { tronco: [[0.74, 'V']], perna: 0.03, folga: 1.4 },
  Conjunto: { tronco: [[GOLA, 'V']], manga: 0.3, perna: 0.03, folga: 1.1 },
  Biquíni: { tronco: [[0.765, 0.7], [0.54, 'V']], folga: 0.2 },
  Maiô: { tronco: [[0.775, 'V']], folga: 0.25 },
  'Saída de praia': { tronco: [[0.8, CINTURA]], manga: 0.3, saia: { barra: 0.3, roda: 1.3 }, folga: 2.5 },
  Tênis: { pes: 0.06, folga: 1 },
  Sandália: { pes: 0.025, folga: 0.4 },
  Salto: { pes: 0.035, folga: 0.4 },
  Bota: { pes: 0.3, folga: 0.9 },
  Sapatilha: { pes: 0.03, folga: 0.4 },
  Chinelo: { pes: 0.015, folga: 0.4 },
};

const PADRAO_DO_GRUPO: Record<string, string> = {
  'Parte de cima': 'Blusa', Casacos: 'Jaqueta', 'Parte de baixo': 'Calça', 'Peça inteira': 'Vestido',
  'Moda praia': 'Maiô', Calçados: 'Tênis',
};

/** Molde da peça pelo tipo (ou pelo grupo, se não tiver tipo). Acessórios não aparecem no 3D. */
export function moldeDe(p: Pick<PecaVestir, 'categoria' | 'tipo'>): Molde | null {
  return (p.tipo && MOLDES[p.tipo]) || MOLDES[PADRAO_DO_GRUPO[p.categoria] ?? ''] || null;
}

/** A peça aparece no 3D: tem molde de roupa ou é um acessório com forma. */
export const vestivel = (p: Pick<PecaVestir, 'categoria' | 'tipo'>) => !!moldeDe(p) || (p.categoria === 'Acessórios' && !!p.tipo && ACESSORIOS.has(p.tipo));

/** Ordem de vestir: de dentro para fora (calçado e baixo, depois cima, depois casaco). */
const CAMADA: Record<string, number> = {
  'Moda praia': 0, Calçados: 1, 'Parte de baixo': 2, 'Peça inteira': 3, 'Parte de cima': 4, Casacos: 5,
};

/** Cor média dos pixels visíveis e caixa da parte não transparente. */
function preparar(t: Textura) {
  let x0 = t.w, y0 = t.h, x1 = -1, y1 = -1, r = 0, g = 0, b = 0, n = 0;
  for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) {
    const i = (y * t.w + x) * 4;
    if (t.px[i + 3] < 128) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    r += t.px[i]; g += t.px[i + 1]; b += t.px[i + 2]; n++;
  }
  return n ? { x0, y0, x1, y1, media: [r / n, g / n, b / n] as [number, number, number] } : null;
}

/** Amostra a foto da peça em (u, v) ∈ [0,1]², média 3×3; fora da peça, a cor média. */
function amostrar(t: Textura, cx: NonNullable<ReturnType<typeof preparar>>, u: number, v: number): [number, number, number] {
  const X = Math.round(cx.x0 + Math.min(1, Math.max(0, u)) * (cx.x1 - cx.x0));
  const Y = Math.round(cx.y0 + Math.min(1, Math.max(0, v)) * (cx.y1 - cx.y0));
  let r = 0, g = 0, b = 0, n = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = X + dx, y = Y + dy;
    if (x < 0 || y < 0 || x >= t.w || y >= t.h) continue;
    const i = (y * t.w + x) * 4;
    if (t.px[i + 3] < 128) continue;
    r += t.px[i]; g += t.px[i + 1]; b += t.px[i + 2]; n++;
  }
  return n ? [r / n, g / n, b / n] : cx.media;
}

const PELE: [number, number, number] = [232, 186, 164];

/** Altura da virilha: topo das pernas. */
const virilha = (c: Corpo) => Math.max(...c.aneis.filter((a) => a.e.length === 2).map((a) => a.y), 0);


/** Elipse que envolve a pele da malha (tronco e pernas) numa faixa de altura; null se não houver vértices. */
function envolvente(base: Malha, y: number): Elipse | null {
  const P: number[] = [];
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  const n = base.pos.length / 3;
  for (let i = 0; i < n; i++) {
    const pt = base.parte?.[i] ?? 0;
    if ((base.mat?.[i] ?? 0) === 1 || pt > 2 || Math.abs(base.pos[i * 3 + 1] - y) > 0.9) continue;
    const x = base.pos[i * 3], z = base.pos[i * 3 + 2];
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    P.push(x, z);
  }
  if (!(x1 > x0)) return null;
  const e = { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, rx: Math.max(0.5, (x1 - x0) / 2), rz: Math.max(0.5, (z1 - z0) / 2) };
  // a seção do quadril é mais "quadrada" que uma elipse: aumenta até conter todos os pontos
  let s = 1;
  for (let k = 0; k < P.length; k += 2) s = Math.max(s, Math.hypot((P[k] - e.cx) / e.rx, (P[k + 1] - e.cz) / e.rz));
  return { ...e, rx: e.rx * s, rz: e.rz * s };
}

/** Tubo da saia: do quadril até a barra, envolvendo as duas pernas, sem afinar para baixo e abrindo na roda. */
function tuboSaia(c: Corpo, de: number, ate: number, folga: number, roda: number, base?: Malha, lados = 32) {
  const yV = virilha(c);
  // anel mais próximo da altura, só se estiver perto (até ~2 anéis): longe demais daria degrau na saia
  const perto = (qt: 1 | 2, y: number) => {
    const m = c.aneis.filter((a) => a.e.length === qt)
      .reduce<typeof c.aneis[number] | null>((m, a) => (!m || Math.abs(a.y - y) < Math.abs(m.y - y) ? a : m), null);
    return m && Math.abs(m.y - y) <= c.alturaCm * 0.04 ? m : null;
  };
  const aneis: { y: number; e: Elipse }[] = [];
  let ant: Elipse | null = null;
  for (let y = de; y >= ate; y -= 1.5) {
    let e: Elipse | null = null;
    const t = y > yV ? perto(1, y) : null;
    const m = base?.mat ? envolvente(base, y) : null; // malha humana: o tecido envolve a própria malha (a silhueta das fotos pode ser menor)
    if (m) e = m;
    else if (t) e = { ...t.e[0] };
    else {
      const p = perto(2, y);
      if (p) {
        const x0 = Math.min(...p.e.map((q) => q.cx - q.rx)), x1 = Math.max(...p.e.map((q) => q.cx + q.rx));
        e = { cx: (x0 + x1) / 2, cz: (p.e[0].cz + p.e[1].cz) / 2, rx: (x1 - x0) / 2, rz: Math.max(...p.e.map((q) => q.rz)) * 1.1 };
      }
    }
    if (!e) continue;
    e.rx += folga; e.rz += folga;
    if (ant) {
      // não afina para baixo; abaixo do quadril vai abrindo até a roda pedida na barra
      e.rx = Math.max(e.rx, ant.rx); e.rz = Math.max(e.rz, ant.rz);
      if (y < yV) { const k = 1 + ((roda - 1) * 1.5) / Math.max(1, yV - ate); e.rx = Math.max(e.rx, ant.rx * k); e.rz = Math.max(e.rz, ant.rz * k); }
    }
    aneis.push({ y, e });
    ant = e;
  }
  const pos: number[] = [], tris: number[] = [], parte: number[] = [];
  aneis.forEach(({ y, e }) => {
    for (let k = 0; k < lados; k++) {
      const a = (k / lados) * Math.PI * 2;
      const x = e.cx + e.rx * Math.cos(a);
      pos.push(x, y, e.cz + e.rz * Math.sin(a));
      parte.push(y > yV ? 0 : 5); // 5 = saia: gira como um bloco só (ver posar)
    }
  });
  for (let j = 0; j + 1 < aneis.length; j++) for (let k = 0; k < lados; k++) {
    const a = j * lados + k, b = j * lados + ((k + 1) % lados), cc = a + lados, d = b + lados;
    // anéis de cima para baixo, ângulo crescendo de x para z: esta ordem deixa a normal para fora
    tris.push(a, b, cc, b, d, cc);
  }
  return { pos, tris, parte };
}

type Tri = { pos: number[]; tris: number[]; parte: number[] };
const novo = (): Tri => ({ pos: [], tris: [], parte: [] });

/** Tubo vertical (anéis de cima para baixo) com tampas; `girar` leva o eixo y local para z (lentes). */
function tuboAcc(t: Tri, aneis: { y: number; cx: number; cz: number; rx: number; rz: number }[], parte: number, girar = false, lados = 20) {
  const b0 = t.pos.length / 3, t0 = t.tris.length;
  for (const a of aneis) for (let k = 0; k < lados; k++) {
    const ang = (k / lados) * Math.PI * 2;
    const x = a.cx + a.rx * Math.cos(ang), z = a.cz + a.rz * Math.sin(ang);
    if (girar) t.pos.push(x, a.cz + a.rz * Math.sin(ang), a.y); else t.pos.push(x, a.y, z);
    t.parte.push(parte);
  }
  const n = aneis.length;
  for (let j = 0; j + 1 < n; j++) for (let k = 0; k < lados; k++) {
    const a = b0 + j * lados + k, b = b0 + j * lados + ((k + 1) % lados), c = a + lados, d = b + lados;
    t.tris.push(a, b, c, b, d, c);
  }
  for (const [j, topo] of [[0, true], [n - 1, false]] as const) {
    const a = aneis[j], ci = t.pos.length / 3;
    t.pos.push(...(girar ? [a.cx, a.cz, a.y] : [a.cx, a.y, a.cz])); t.parte.push(parte);
    for (let k = 0; k < lados; k++) {
      const u = b0 + j * lados + k, v = b0 + j * lados + ((k + 1) % lados);
      t.tris.push(...(topo ? [ci, v, u] : [ci, u, v]));
    }
  }
  if (girar) for (let i = t.tris.length - 1; i >= t0 + 2; i -= 3) { const x = t.tris[i]; t.tris[i] = t.tris[i - 1]; t.tris[i - 1] = x; } // eixo trocado: inverte a orientação
}

/** Caixa (bolsa) com normais para fora. */
function caixa(t: Tri, cx: number, cy: number, cz: number, w: number, h: number, d: number, parte: number) {
  const b0 = t.pos.length / 3;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { t.pos.push(cx + sx * w / 2, cy + sy * h / 2, cz + sz * d / 2); t.parte.push(parte); }
  const f = (a: number, b: number, c: number, d2: number, nx: number, ny: number, nz: number) => {
    const P = (i: number) => [t.pos[(b0 + i) * 3], t.pos[(b0 + i) * 3 + 1], t.pos[(b0 + i) * 3 + 2]];
    const A = P(a), B = P(b), C = P(c);
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const dot = (u[1] * v[2] - u[2] * v[1]) * nx + (u[2] * v[0] - u[0] * v[2]) * ny + (u[0] * v[1] - u[1] * v[0]) * nz;
    if (dot > 0) t.tris.push(b0 + a, b0 + b, b0 + c, b0 + a, b0 + c, b0 + d2); else t.tris.push(b0 + a, b0 + c, b0 + b, b0 + a, b0 + d2, b0 + c);
  };
  // vértice i = (sx,sy,sz) com bits (4,2,1)
  f(0, 1, 3, 2, -1, 0, 0); f(4, 5, 7, 6, 1, 0, 0); f(0, 1, 5, 4, 0, -1, 0); f(2, 3, 7, 6, 0, 1, 0); f(0, 2, 6, 4, 0, 0, -1); f(1, 3, 7, 5, 0, 0, 1);
}

export const ACESSORIOS = new Set(['Bolsa', 'Cinto', 'Chapéu/Boné', 'Óculos', 'Bijuteria', 'Lenço', 'Relógio']);

/** Acessório como malha extra (cabeça, pescoço, cintura e quadril ficam parados; relógio vai com o braço). */
function acessorio(p: PecaVestir, c: Corpo, base: Malha): Tri | null {
  if (p.categoria !== 'Acessórios' || !p.tipo || !ACESSORIOS.has(p.tipo)) return null;
  const A = c.alturaCm, t = novo(), nvBase = base.pos.length / 3;
  const tronco = c.aneis.filter((a) => a.e.length === 1);
  const emAneis = (y: number) => tronco.reduce((m, a) => (Math.abs(a.y - y) < Math.abs(m.y - y) ? a : m), tronco[0]).e[0];
  // malha humana: na cabeça, a elipse sai da própria malha (cabelo incluso); no resto, dos anéis
  const emMalha = (y: number): Elipse | null => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < nvBase; i++) {
      if (base.parte?.[i] !== 0 || (base.mat?.[i] ?? 0) > 1 || Math.abs(base.pos[i * 3 + 1] - y) > 0.8) continue;
      x0 = Math.min(x0, base.pos[i * 3]); x1 = Math.max(x1, base.pos[i * 3]); z0 = Math.min(z0, base.pos[i * 3 + 2]); z1 = Math.max(z1, base.pos[i * 3 + 2]);
    }
    return x1 > x0 ? { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, rx: (x1 - x0) / 2, rz: (z1 - z0) / 2 } : null;
  };
  const em = (y: number): Elipse => (base.mat && y > A * 0.86 ? emMalha(y) : null) ?? emAneis(y);
  // malha humana: o topo e os olhos vêm da própria malha (a silhueta das fotos pode incluir cabelo ou coque)
  let topoMalha = 0;
  if (base.mat) for (let i = 0; i < nvBase; i++) if (base.parte?.[i] === 0 && base.mat[i] === 0) topoMalha = Math.max(topoMalha, base.pos[i * 3 + 1]);
  const topo = topoMalha > 0 ? topoMalha : Math.max(...tronco.map((a) => a.y));
  const yOlhos = topoMalha > 0 ? A * 0.073 : A * 0.056;
  if (p.tipo === 'Chapéu/Boné') {
    const y0 = topo - A * 0.038, h = em(y0); // aba na altura da testa
    // copa: acompanha a cabeça (anéis reais dela) com 0,9 cm de folga e fecha no topo
    const cup = [topo + 0.9, topo - 0.5, ...[1, 2, 3, 4].map((k) => topo - 0.5 - ((topo - 0.5 - y0) * k) / 4)].map((y, i) => {
      const e = em(Math.min(y, topo - 0.4));
      return { y, cx: e.cx, cz: e.cz, rx: i === 0 ? e.rx * 0.45 : e.rx + 1.7, rz: i === 0 ? e.rz * 0.45 : e.rz + 1.7 };
    });
    tuboAcc(t, cup, 0);
    tuboAcc(t, [{ y: y0 + 0.2, cx: h.cx, cz: h.cz + 1.5, rx: h.rx * 1.9, rz: h.rz * 1.9 }, { y: y0 - 0.5, cx: h.cx, cz: h.cz + 1.5, rx: h.rx * 1.9, rz: h.rz * 1.9 }], 0);
  } else if (p.tipo === 'Óculos') {
    const yE = topo - yOlhos, h = em(yE), z = h.cz + h.rz * 0.93 + 0.2;
    for (const sx of [-1, 1]) tuboAcc(t, [0, 1].map((k) => ({ y: z + k * 0.5, cx: h.cx + sx * 3.1, cz: yE, rx: 2.3, rz: 1.9 })), 0, true);
    tuboAcc(t, [0, 1].map((k) => ({ y: z + 0.1 + k * 0.3, cx: h.cx, cz: yE, rx: 0.9, rz: 0.25 })), 0, true);
  } else if (p.tipo === 'Cinto') {
    const y = A * 0.6, e = em(y);
    tuboAcc(t, [y + 1.6, y - 1.6].map((yy) => ({ y: yy, cx: e.cx, cz: e.cz, rx: e.rx + 3, rz: e.rz + 3 })), 0); // por fora de qualquer roupa de cintura
  } else if (p.tipo === 'Lenço' || p.tipo === 'Bijuteria') {
    const cand = tronco.filter((a) => a.y > A * 0.78 && a.y < A * 0.93);
    if (!cand.length) return null;
    const pesc = cand.reduce((m, a) => (a.e[0].rx < m.e[0].rx ? a : m));
    const y = pesc.y - (p.tipo === 'Lenço' ? 0.5 : 2.5), e = em(y), h = p.tipo === 'Lenço' ? 2.6 : 0.5;
    tuboAcc(t, [y + h, y - h].map((yy) => ({ y: yy, cx: e.cx, cz: e.cz, rx: e.rx + (p.tipo === 'Lenço' ? 1.1 : 0.6), rz: e.rz + (p.tipo === 'Lenço' ? 1.1 : 0.6) })), 0);
  } else if (p.tipo === 'Bolsa') {
    const y = A * 0.5, e = em(y), x = e.cx - e.rx - 11;
    caixa(t, x, y - 4, e.cz, 7, 15, 20, 0);
    caixa(t, x, y + 6, e.cz, 0.8, 7, 1.2, 0); // alça (curta, sobre a bolsa)
  } else if (p.tipo === 'Relógio') {
    const b = base.esqueleto?.bracos[0];
    if (!b) return null;
    const wy = b.ombro[1] - Math.cos(b.ang) * b.comp * 0.9, wx = b.ombro[0] - Math.sin(b.ang) * b.comp * 0.9;
    tuboAcc(t, [wy + 1.2, wy - 1.2].map((yy) => ({ y: yy, cx: wx, cz: b.ombro[2], rx: 2.6, rz: 2.6 })), 3);
  }
  return t.pos.length ? t : null;
}

export type Vestido = { malha: Malha; naoMostradas: PecaVestir[] };

/**
 * Junta o corpo (malha na pose das fotos, com `parte` e `esqueleto`) e as capas das peças numa malha só,
 * com cor por vértice. Depois é só `posar` e `projetar` normalmente.
 */
export function vestir(base: Malha, corpo: Corpo, pecas: PecaVestir[]): Vestido {
  const A = corpo.alturaCm, yV = virilha(corpo);
  const nv = base.pos.length / 3;
  const N = normaisDosVertices(base);
  const pos: number[] = Array.from(base.pos);
  const tris: number[] = Array.from(base.tris);
  const nTrisBase = tris.length;
  const coberto = new Uint8Array(nv); // vértices do corpo (pele ou roupa íntima) escondidos por alguma peça
  // a capa de cada peça sai só da pele: cabelo e roupa íntima (cascas da malha humana) não entram
  const trisPele = (() => {
    if (!base.mat) return base.tris;
    const o: number[] = [];
    for (let t = 0; t < base.tris.length; t += 3) if (!base.mat[base.tris[t]] && !base.mat[base.tris[t + 1]] && !base.mat[base.tris[t + 2]]) o.push(base.tris[t], base.tris[t + 1], base.tris[t + 2]);
    return Uint32Array.from(o);
  })();
  const parte: number[] = Array.from(base.parte ?? new Uint8Array(nv));
  const cor: number[] = [];
  for (let i = 0; i < nv; i++) cor.push(...(base.cor && base.cor.length >= nv * 3 ? [base.cor[i * 3], base.cor[i * 3 + 1], base.cor[i * 3 + 2]] : PELE));
  const peso: number[] = Array.from(base.peso ?? new Float32Array(nv).fill(1));
  const mat: number[] = Array.from(base.mat ?? new Uint8Array(nv));
  const sai: Saida = { pos, tris, parte, cor, peso, mat };
  const naoMostradas: PecaVestir[] = [];
  // a gola não passa da base do pescoço desta pessoa (nem todo mundo tem o ombro na mesma altura)
  const pesc = corpo.aneis.filter((a) => a.e.length === 1 && a.y >= A * 0.7 && a.y <= A * 0.93);
  const minRx = Math.min(...pesc.map((a) => a.e[0].rx));
  const basePescoco = Math.min(...pesc.filter((a) => a.e[0].rx <= minRx * 1.05).map((a) => a.y));
  const emY = (y: Y) => (y === 'V' ? yV - 1 : y >= 0.79 && Number.isFinite(basePescoco) ? Math.min(y * A, basePescoco - A * 0.02) : y * A);

  // com saia por baixo, a blusa termina na cintura (por cima da borda da saia), senão a barra atravessa o tecido da saia
  const temSaia = pecas.some((q) => !!moldeDe(q)?.saia);
  const ordem = [...pecas].sort((a, b) => (CAMADA[a.categoria] ?? 9) - (CAMADA[b.categoria] ?? 9));
  ordem.forEach((p, camada) => {
    const acc = acessorio(p, corpo, base);
    if (acc) {
      const o = pos.length / 3;
      pos.push(...acc.pos); parte.push(...acc.parte); peso.push(...acc.parte.map(() => 1)); mat.push(...acc.parte.map(() => 2));
      for (const t of acc.tris) tris.push(t + o);
      const cc = p.textura ? (preparar(p.textura)?.media ?? p.cor) : p.cor;
      for (let k = 0; k < acc.pos.length / 3; k++) cor.push(...cc.map(Math.round));
      return;
    }
    const m = moldeDe(p);
    if (!m) { naoMostradas.push(p); return; }
    const folga = m.folga + camada * 0.25; // cada peça por cima fica um pouco mais para fora
    const caixa = p.textura ? preparar(p.textura) : null;
    const campo = (i: number): number => {
      const x = base.pos[i * 3], y = base.pos[i * 3 + 1], z = base.pos[i * 3 + 2];
      const pt = base.parte?.[i] ?? 0;
      if (pt === 0) return m.tronco ? Math.max(...m.tronco.map(([de, ate]) => (ate === 'V' && m.perna != null ? emY(de) - y : Math.min(emY(de) - y, y - (temSaia && !m.saia && typeof ate === 'number' && ate < CINTURA ? CINTURA * A : emY(ate)))))) : -1;
      if (pt === 1 || pt === 2) return Math.max(m.perna != null ? y - emY(m.perna) : -1, m.pes != null ? m.pes * A - y : -1);
      const b = base.esqueleto?.bracos[pt - 3];
      return b && m.manga ? m.manga * b.comp - Math.hypot(x - b.ombro[0], y - b.ombro[1], z - b.ombro[2]) : -1;
    };
    // caixa da área coberta (na pose das fotos), para projetar a foto da peça de frente
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const usar = (x: number, y: number) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
    for (let i = 0; i < nv; i++) if (campo(i) >= 0) usar(base.pos[i * 3], base.pos[i * 3 + 1]);
    const saia = m.saia ? tuboSaia(corpo, (CINTURA + 0.015) * A, m.saia.barra * A, folga, m.saia.roda, base) : null; // começa um pouco acima: sem fresta na cintura
    if (saia) for (let k = 0; k < saia.pos.length; k += 3) usar(saia.pos[k], saia.pos[k + 1]);
    const corEm = (x: number, y: number): number[] => (p.textura && caixa
      ? amostrar(p.textura, caixa, (x - x0) / Math.max(1, x1 - x0), (y1 - y) / Math.max(1, y1 - y0))
      : p.cor);

    cascar({ pos: base.pos, tris: trisPele, parte: base.parte, peso: base.peso }, N, campo, () => folga, (x, y) => corEm(x, y), sai);
    if (base.mat) for (let i = 0; i < nv; i++) if (campo(i) >= 0) coberto[i] = 1;
    // saia/vestido: a roupa íntima (cascas) dentro do tubo também some, senão aparece pelas emendas
    if (base.mat && m.saia) for (let i = 0; i < nv; i++) if (base.mat[i] === 2 && base.pos[i * 3 + 1] <= (CINTURA + 0.05) * A && base.pos[i * 3 + 1] >= m.saia.barra * A) coberto[i] = 1;
    if (saia) {
      const o = pos.length / 3;
      for (let k = 0; k < saia.pos.length; k += 3) {
        pos.push(saia.pos[k], saia.pos[k + 1], saia.pos[k + 2]);
        cor.push(...corEm(saia.pos[k], saia.pos[k + 1]).map(Math.round));
      }
      parte.push(...saia.parte); peso.push(...saia.parte.map(() => 1)); mat.push(...saia.parte.map(() => 2));
      for (const t of saia.tris) tris.push(t + o);
    }
  });
  // tira do corpo os triângulos (pele ou roupa íntima) que ficaram totalmente cobertos: menos peso e nada aparece por baixo
  let trisFinal = tris;
  if (base.mat && coberto.some(Boolean)) {
    const m = base.mat, escondida = (i: number) => coberto[i] === 1 && (m[i] === 0 || m[i] === 2);
    trisFinal = [];
    for (let t = 0; t < nTrisBase; t += 3) if (!(escondida(tris[t]) && escondida(tris[t + 1]) && escondida(tris[t + 2]))) trisFinal.push(tris[t], tris[t + 1], tris[t + 2]);
    for (let t = nTrisBase; t < tris.length; t++) trisFinal.push(tris[t]);
  }
  return {
    malha: {
      pos: new Float32Array(pos), tris: new Uint32Array(trisFinal), parte: new Uint8Array(parte),
      esqueleto: base.esqueleto, cor: new Uint8Array(cor), peso: new Float32Array(peso), mat: new Uint8Array(mat),
    },
    naoMostradas,
  };
}
