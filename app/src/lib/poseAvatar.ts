/**
 * Poses e espessura dos membros do avatar realista (GLB sem esqueleto).
 * Em vez de ossos no arquivo, usa 4 ossos virtuais por lado (braço, antebraço, coxa, perna) com pesos calculados
 * pela distância ao eixo de cada membro. Metros, espaço do modelo (1,60 m, de pé, frente = +z, lado direito = +x).
 * Funções puras sobre Float32Array (xyz intercalado): testáveis sem WebGL.
 */
export type PoseRealista = 'em pé' | 'em T' | 'sentada' | 'andando' | 'fotos';
export const POSES_REALISTA: PoseRealista[] = ['em pé', 'em T', 'sentada', 'andando', 'fotos'];

export type V3 = [number, number, number];
/** Articulações do lado direito (+x), medidas no modelo Reom de 1,65 m; o lado esquerdo é o espelho. */
export const ART = {
  ombro: [0.2, 1.24, -0.125] as V3, cotovelo: [0.295, 1.0, -0.105] as V3, punho: [0.318, 0.82, -0.085] as V3, ponta: [0.322, 0.74, -0.09] as V3,
  quadril: [0.09, 0.86, -0.055] as V3, joelho: [0.095, 0.48, -0.06] as V3, tornozelo: [0.115, 0.09, -0.09] as V3,
};
const BRACO: V3[] = [ART.ombro, ART.cotovelo, ART.punho, ART.ponta];
const PERNA: V3[] = [ART.quadril, ART.joelho, ART.tornozelo];

const suave = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a || 1e-9))); return t * t * (3 - 2 * t); };
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cruz = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const espelha = (p: V3): V3 => [-p[0], p[1], p[2]];

/** Distância de p à poligonal, ponto mais próximo e comprimento de arco até ele. */
function distPoli(p: V3, pts: V3[]): { d: number; s: number; q: V3 } {
  let melhor = { d: Infinity, s: 0, q: pts[0] }, acum = 0;
  for (let k = 0; k + 1 < pts.length; k++) {
    const a = pts[k], b = pts[k + 1], ab = sub(b, a), l = len(ab), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (l * l || 1)));
    const q: V3 = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t], d = len(sub(p, q));
    if (d < melhor.d) melhor = { d, s: acum + l * t, q };
    acum += l;
  }
  return melhor;
}
const arco = (pts: V3[], k: number) => { let s = 0; for (let i = 0; i < k; i++) s += len(sub(pts[i + 1], pts[i])); return s; };
const S_COT = arco(BRACO, 1), S_PUNHO = arco(BRACO, 2), S_JOE = arco(PERNA, 1), S_TORN = arco(PERNA, 2);

export type Pesos = { lado: Int8Array; braco: Float32Array; antebraco: Float32Array; coxa: Float32Array; perna: Float32Array; mao: Float32Array; pe: Float32Array };

/** Pesos de cada vértice na pose de repouso. */
export function calcularPesos(pos: Float32Array): Pesos {
  const n = pos.length / 3;
  const P: Pesos = { lado: new Int8Array(n), braco: new Float32Array(n), antebraco: new Float32Array(n), coxa: new Float32Array(n), perna: new Float32Array(n), mao: new Float32Array(n), pe: new Float32Array(n) };
  for (let i = 0; i < n; i++) {
    P.lado[i] = pos[i * 3] >= 0 ? 1 : -1;
    const p: V3 = [Math.abs(pos[i * 3]), pos[i * 3 + 1], pos[i * 3 + 2]];
    const a = distPoli(p, BRACO);
    const wa = (1 - suave(0.09, 0.13, a.d)) * suave(-0.005, 0.06, a.s) * suave(0.15, 0.21, p[0] + (1.3 - p[1]) * 0.1);
    const wf = suave(S_COT - 0.05, S_COT + 0.05, a.s);
    P.braco[i] = wa * (1 - wf);
    P.antebraco[i] = wa * wf;
    P.mao[i] = suave(S_PUNHO - 0.03, S_PUNHO + 0.05, a.s) * (wa > 0 ? 1 : 0);
    if (wa < 0.5) {
      const l = distPoli(p, PERNA);
      const alto = 1 - suave(ART.quadril[1] - 0.04, ART.quadril[1] + 0.1, p[1]); // da virilha para cima é tronco
      const pePiso = p[1] < 0.13 && p[0] > 0.05 ? 1 : 0; // o pé inteiro segue a perna (não estica)
      const w = Math.max(1 - suave(0.115, 0.19, l.d), pePiso) * suave(0.0, 0.04, p[0]) * alto * (1 - wa);
      const wj = suave(S_JOE - 0.06, S_JOE + 0.06, l.s);
      P.coxa[i] = w * (1 - wj);
      P.perna[i] = w * wj;
      P.pe[i] = w > 0 ? suave(0.11, 0.05, p[1]) : 0;
    }
  }
  return P;
}

/** Fator de espessura (1 = como o modelo) de braços e pernas. */
export type Membros = { braco: number; perna: number };

/** Direção de cada segmento do braço (mundo, lado direito) e flexões da perna, por lado. */
type Lado = { braco: V3 | null; ante: V3 | null; coxaX: number; coxaZ: number; joeX: number };
export type Posicao = { d: Lado; e: Lado };
const rad = (g: number) => (g * Math.PI) / 180;
const pra = (a: V3): V3 => norm(a);

/** Dados do corpo 3D (fotos): abertura dos braços (rad, da vertical, direito/esquerdo) e das pernas. */
export type DoCorpo = { aberturaBraco?: [number, number]; aberturaPerna?: number };

export function angulosDaPose(pose: PoseRealista, f?: DoCorpo): Posicao {
  const rep = (): Lado => ({ braco: null, ante: null, coxaX: 0, coxaZ: 0, joeX: 0 });
  const d = rep(), e = rep();
  switch (pose) {
    case 'em pé':
      for (const l of [d, e]) { l.braco = pra([0.2, -1, 0.02]); l.ante = pra([0.14, -1, 0.1]); l.coxaZ = rad(-2); }
      break;
    case 'em T':
      for (const l of [d, e]) { l.braco = pra([1, -0.04, 0]); l.ante = pra([1, -0.03, 0.08]); }
      break;
    case 'sentada':
      for (const l of [d, e]) { l.braco = pra([0.1, -1, 0.1]); l.ante = pra([0.15, -0.55, 1]); l.coxaX = rad(-88); l.joeX = rad(88); l.coxaZ = rad(-3); }
      break;
    case 'andando':
      d.braco = pra([0.1, -1, 0.42]); d.ante = pra([0.08, -0.8, 0.75]); e.braco = pra([0.1, -1, -0.38]); e.ante = pra([0.1, -1, -0.15]);
      d.coxaX = rad(-24); d.joeX = rad(5); e.coxaX = rad(18); e.joeX = rad(30); d.coxaZ = e.coxaZ = rad(-2);
      break;
    case 'fotos': {
      const [ad, ae] = f?.aberturaBraco ?? [rad(12), rad(12)];
      d.braco = pra([Math.sin(ad), -Math.cos(ad), 0.02]); d.ante = pra([Math.sin(ad) * 0.7, -Math.cos(ad), 0.12]);
      e.braco = pra([Math.sin(ae), -Math.cos(ae), 0.02]); e.ante = pra([Math.sin(ae) * 0.7, -Math.cos(ae), 0.12]);
      d.coxaZ = e.coxaZ = f?.aberturaPerna ?? 0;
      break;
    }
  }
  return { d, e };
}

// matrizes afins 3×4 por linha
type M = number[];
const mul = (a: M, b: M): M => {
  const r: M = new Array(12).fill(0);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) r[i * 4 + j] = a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j];
    r[i * 4 + 3] = a[i * 4] * b[3] + a[i * 4 + 1] * b[7] + a[i * 4 + 2] * b[11] + a[i * 4 + 3];
  }
  return r;
};
const linear = (m: M, v: V3): V3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[4] * v[0] + m[5] * v[1] + m[6] * v[2], m[8] * v[0] + m[9] * v[1] + m[10] * v[2]];
const afim = (m: M, v: V3): V3 => { const l = linear(m, v); return [l[0] + m[3], l[1] + m[7], l[2] + m[11]]; };
/** Rotação `R` (3×3 em linha) em torno do ponto c. */
function emTorno(R: number[], c: V3): M {
  const m: M = [R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0];
  const rc = linear(m, c);
  m[3] = c[0] - rc[0]; m[7] = c[1] - rc[1]; m[11] = c[2] - rc[2];
  return m;
}
function rodrigues(eixo: V3, ang: number): number[] {
  const [x, y, z] = eixo, c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
}
/** Rotação mínima que leva a direção `de` até `para`. */
function girar(de: V3, para: V3): number[] {
  const c = Math.max(-1, Math.min(1, dot(de, para)));
  let eixo = cruz(de, para);
  if (len(eixo) < 1e-6) { if (c > 0) return [1, 0, 0, 0, 1, 0, 0, 0, 1]; eixo = [0, 0, 1]; }
  return rodrigues(norm(eixo), Math.acos(c));
}

type Osso = 'braco' | 'antebraco' | 'coxa' | 'perna';
function ossosDoLado(l: Lado, lado: 1 | -1): Record<Osso, M> {
  const j = (p: V3) => (lado === 1 ? p : espelha(p));
  const dir = (v: V3) => (lado === 1 ? v : espelha(v));
  const S = j(ART.ombro), E = j(ART.cotovelo), H = j(ART.quadril), K = j(ART.joelho);
  const u0 = norm(sub(E, S)), f0 = norm(sub(j(ART.punho), E));
  const I: number[] = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const Rb = l.braco ? girar(u0, dir(l.braco)) : I;
  const braco = emTorno(Rb, S);
  const f1 = linear(braco, f0), E1 = afim(braco, E);
  const Re = l.ante ? girar(f1, dir(l.ante)) : I;
  const ante = mul(emTorno(Re, E1), braco);
  // perna: abre em z e balança em x (rodrigues em torno dos eixos)
  const Rc = mul(emTorno(rodrigues([1, 0, 0], l.coxaX), H), emTorno(rodrigues([0, 0, 1], lado * l.coxaZ), H));
  const perna = mul(Rc, emTorno(rodrigues([1, 0, 0], l.joeX), K));
  return { braco, antebraco: ante, coxa: Rc, perna };
}

/**
 * Deforma posições de repouso (ou vetores — normais e deslocamentos de morph —, se `vetor`) pela pose.
 * Com `membros`, antes afina/engrossa braços e pernas em volta do eixo de cada membro.
 */
export function deformar(rep: Float32Array, pesos: Pesos, pos: Posicao, vetor: boolean, membros?: Membros): Float32Array {
  const out = new Float32Array(rep.length);
  const D = ossosDoLado(pos.d, 1), E = ossosDoLado(pos.e, -1);
  const n = rep.length / 3;
  for (let i = 0; i < n; i++) {
    let x = rep[i * 3], y = rep[i * 3 + 1], z = rep[i * 3 + 2];
    const dir = pesos.lado[i];
    const O = dir === 1 ? D : E;
    const wb = pesos.braco[i] + pesos.antebraco[i], wl = pesos.coxa[i] + pesos.perna[i];
    if (!vetor && membros && (wb > 0 || wl > 0)) {
      const p: V3 = [Math.abs(x), y, z];
      if (wb > 0) {
        const dp = distPoli(p, BRACO);
        const k = (membros.braco - 1) * wb * (1 - pesos.mao[i]) * suave(0.02, 0.12, dp.s); // o ombro mantém o volume
        const q = dp.q;
        x += (p[0] - q[0]) * k * dir; y += (p[1] - q[1]) * k; z += (p[2] - q[2]) * k;
      }
      if (wl > 0) {
        // só da metade da coxa para baixo: o volume do alto da coxa já vem do quadril informado
        const k = (membros.perna - 1) * wl * (1 - pesos.pe[i]) * suave(0.68, 0.5, p[1]);
        const q = distPoli(p, PERNA).q;
        x += (p[0] - q[0]) * k * dir; z += (p[2] - q[2]) * k;
      }
    }
    const wt = wb + wl;
    let ox = x, oy = y, oz = z;
    if (wt > 0) {
      const wr = Math.max(0, 1 - wt);
      ox = x * wr; oy = y * wr; oz = z * wr;
      for (const k of ['braco', 'antebraco', 'coxa', 'perna'] as Osso[]) {
        const w = pesos[k][i];
        if (!w) continue;
        const r = vetor ? linear(O[k], [x, y, z]) : afim(O[k], [x, y, z]);
        ox += r[0] * w; oy += r[1] * w; oz += r[2] * w;
      }
    }
    out[i * 3] = ox; out[i * 3 + 1] = oy; out[i * 3 + 2] = oz;
  }
  return out;
}

/** Menor altura da malha (m): o quanto descer o corpo para os pés tocarem o chão. */
export const alturaDoChao = (pos: Float32Array): number => { let m = Infinity; for (let i = 1; i < pos.length; i += 3) m = Math.min(m, pos[i]); return Number.isFinite(m) ? m : 0; };

/**
 * Espessura dos membros pelo IMC (peso/altura). A malha base (Reom) tem membros esguios de porte médio;
 * sem peso assume IMC 22.
 */
export function fatorMembros(peso?: number, alturaCm?: number): Membros {
  const imc = peso && alturaCm ? peso / (alturaCm / 100) ** 2 : 22;
  const k = Math.max(-1, Math.min(1.2, (imc - 21) / 6));
  return { braco: Math.max(0.88, Math.min(1.12, 1 + 0.07 * k)), perna: Math.max(0.88, Math.min(1.12, 1 + 0.08 * k)) };
}

/** Abertura de braços e pernas medida nas fotos (Corpo.bracos e anéis com duas elipses nas pernas). */
export function doCorpo(c: { alturaCm: number; aneis: { y: number; e: { cx: number }[] }[]; bracos?: { y: number; e: { cx: number }[] }[][] }): DoCorpo {
  const r: DoCorpo = {};
  const ang = (a: { y: number; e: { cx: number }[] }[] | undefined) => {
    if (!a || a.length < 2 || !a[0].e.length || !a[a.length - 1].e.length) return undefined;
    const p = a[0], q = a[a.length - 1], dy = p.y - q.y;
    if (dy < 15) return undefined;
    return Math.max(0, Math.min(rad(95), Math.atan2(Math.abs(q.e[0].cx - p.e[0].cx), dy)));
  };
  const b = c.bracos ?? [];
  const a1 = ang(b[0]), a2 = ang(b[1]);
  if (a1 !== undefined || a2 !== undefined) r.aberturaBraco = [a1 ?? a2 ?? rad(14), a2 ?? a1 ?? rad(14)];
  const pernas = c.aneis.filter((x) => x.e.length === 2).sort((u, v) => v.y - u.y);
  if (pernas.length > 3) {
    const alto = pernas[0], baixo = pernas[pernas.length - 1], dy = alto.y - baixo.y;
    const sep = (x: { e: { cx: number }[] }) => Math.abs(x.e[1].cx - x.e[0].cx) / 2;
    if (dy > 20) r.aberturaPerna = Math.max(-rad(6), Math.min(rad(15), Math.atan2(sep(baixo) - sep(alto), dy) - Math.atan2(ART.tornozelo[0] - ART.quadril[0], ART.quadril[1] - ART.tornozelo[1])));
  }
  return r;
}
