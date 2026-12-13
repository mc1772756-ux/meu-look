/** Malha 3D do corpo (elipses → triângulos), poses e projeção 2D. Código puro (sem Skia/React). */
import type { Corpo, Anel, Elipse } from './corpo';
import { perimetroElipse } from './corpo';
import type { Mascara } from './silhueta';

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
