/**
 * Avatar realista (MPFB2/MakeHuman, GLB): conversões puras entre as medidas da pessoa e os morph targets
 * do modelo. A tabela de calibração (cm medidos com peso -1, 0 e +1) vem de experimentos/mpfb/exportar_glb.py.
 */
export type Calibracao = {
  altura_cm: number; calibracao: Partial<Record<'busto' | 'cintura' | 'quadril' | 'pescoco' | 'ombros', [number, number, number]>>;
  /** Medido na malha pronta (cm com o peso do morph em `w`); quando existe, vale mais que `calibracao` para busto, cintura e quadril. */
  tabelas?: { w: number[]; busto: number[]; cintura: number[]; quadril: number[] };
};
export type MedidasAvatar = { busto?: number; cintura?: number; quadril?: number; pescoco?: number; ombros?: number };
export const MORPH_MAX = 1.7; // além de ±1 extrapola em linha reta (cintura de 78 cm precisa disso)
/** A cintura do modelo engorda para a frente (barriga). Na prática ela cresce mais de lado: o deslocamento do morph da cintura é refeito com estes fatores em x e z (o laço de medição acerta o perímetro). */
export const FORMA_CINTURA = { x: 1.3, z: 0.45 };
const ALVO: Record<keyof MedidasAvatar, string> = { busto: 'measure-bust-circ', cintura: 'measure-waist-circ', quadril: 'measure-hips-circ', pescoco: 'measure-neck-circ', ombros: 'measure-shoulder-dist' };

/** Peso do morph (−MORPH_MAX…+MORPH_MAX) para a medida `cm` (já na escala do modelo). */
export function pesoParaMedida(pts: [number, number, number], cm: number): number {
  const [a, b, c] = pts;
  const w = cm >= b ? ((cm - b) / (c - b || 1)) : -((b - cm) / (b - a || 1));
  return Math.max(-MORPH_MAX, Math.min(MORPH_MAX, w));
}

/**
 * Influência de cada morph target pelo nome. `alturaCm` reescala as medidas para a altura do modelo
 * (a pessoa é escalada por inteiro pela altura, então a medida no modelo é a dela × altura do modelo / altura dela).
 */
/** Peso do morph cuja medida (tabela crescente em `w`) chega a `cm`; fora da tabela, extrapola e limita a ±MORPH_MAX. */
export function pesoPelaTabela(w: number[], cm: number[], alvo: number, minimo = -MORPH_MAX): number {
  let i = 0;
  while (i < w.length - 2 && alvo > cm[i + 1]) i++;
  const k = (cm[i + 1] - cm[i]) / (w[i + 1] - w[i]);
  return Math.max(minimo, Math.min(MORPH_MAX, w[i] + (alvo - cm[i]) / (k || 1e-6)));
}

export function influencias(cal: Calibracao, m: MedidasAvatar, alturaCm: number, corr: Partial<Record<keyof MedidasAvatar, number>> = {}): Record<string, number> {
  const f = cal.altura_cm / Math.max(100, alturaCm);
  const r: Record<string, number> = {};
  for (const k of Object.keys(ALVO) as (keyof MedidasAvatar)[]) {
    const v = m[k], pts = cal.calibracao[k];
    const tab = cal.tabelas && (k === 'busto' || k === 'cintura' || k === 'quadril') ? cal.tabelas[k] : undefined;
    const w = typeof v === 'number' && v > 0 ? (tab ? pesoPelaTabela(cal.tabelas!.w, tab, v * f + (corr[k] ?? 0), k === 'busto' ? -1 : -MORPH_MAX) : pts ? pesoParaMedida(pts, v * f) : 0) : 0;
    r[`${ALVO[k]}-decr`] = Math.max(0, -w);
    r[`${ALVO[k]}-incr`] = Math.max(0, w);
  }
  return r;
}

/**
 * Cor (linear) que multiplica a textura base para chegar ao tom de pele (RGB sRGB 0–255).
 * `AJUSTE[tom]` foi medido no render (luz e tone mapping do app): sem ele os tons I–III saíam escuros e rosados.
 * Pode passar de 1 (a textura base é mais escura que os tons claros).
 */
const MED_BASE = [206, 160, 131], TOM_I = [247, 226, 201];
export const AJUSTE: number[][] = [[1.38, 1.63, 1.64], [1.32, 1.53, 1.47], [1.23, 1.46, 1.42], [0.99, 1, 1], [0.93, 1.08, 1.07], [1.01, 1.05, 0.95]];
export function ganhoDePele(rgb: number[], indice: number): [number, number, number] {
  const aj = AJUSTE[indice] ?? [1, 1, 1];
  const g = [0, 1, 2].map((i) => {
    const bruto = indice <= 2 ? (rgb[i] / TOM_I[i]) ** 0.9 : (rgb[i] / MED_BASE[i]) ** 0.85;
    return Math.max(0.12, Math.min(2, bruto * aj[i]));
  });
  // o ganho foi calibrado em sRGB; a luz do three multiplica em linear
  return [g[0] ** 2.2, g[1] ** 2.2, g[2] ** 2.2];
}

/** Perímetro (m) da casca convexa da fatia da malha no plano y = y0 (cruzamento exato das arestas dos triângulos). */
export function perimetroNaAltura(pos: Float32Array, idx: ArrayLike<number>, y0: number, xMax = 1): number {
  const pts: [number, number][] = [];
  const cruza = (a: number, b: number) => {
    const ya = pos[a * 3 + 1] - y0, yb = pos[b * 3 + 1] - y0;
    if ((ya > 0) === (yb > 0) || ya === yb) return;
    const t = ya / (ya - yb);
    const x = pos[a * 3] + (pos[b * 3] - pos[a * 3]) * t;
    if (Math.abs(x) <= xMax) pts.push([x, pos[a * 3 + 2] + (pos[b * 3 + 2] - pos[a * 3 + 2]) * t]);
  };
  for (let i = 0; i + 2 < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    cruza(a, b); cruza(b, c); cruza(c, a);
  }
  if (pts.length < 3) return 0;
  pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const cr = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const meia = (ps: [number, number][]) => { const h: [number, number][] = []; for (const p of ps) { while (h.length >= 2 && cr(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } return h; };
  const low = meia(pts), up = meia([...pts].reverse());
  const hull = [...low.slice(0, -1), ...up.slice(0, -1)];
  let per = 0;
  for (let i = 0; i < hull.length; i++) { const p = hull[i], q = hull[(i + 1) % hull.length]; per += Math.hypot(p[0] - q[0], p[1] - q[1]); }
  return per;
}

/**
 * Busto (máximo entre 1,16 e 1,20 m), cintura (mínimo entre 0,97 e 1,09 m) e quadril (máximo entre 0,72 e 0,90 m), em cm do
 * modelo de 165 cm, medidos na malha de repouso (A-pose) com os morphs aplicados. O corte em |x| deixa os braços de fora.
 */
export function medirTronco(pos: Float32Array, idx: ArrayLike<number>): { busto: number; cintura: number; quadril: number } {
  const per = (y: number, xm: number) => perimetroNaAltura(pos, idx, y, xm) * 100;
  let busto = 0, cintura = Infinity, quadril = 0;
  for (let y = 1.16; y <= 1.2 + 1e-6; y += 0.01) busto = Math.max(busto, per(y, 0.175));
  for (let y = 0.97; y <= 1.09 + 1e-6; y += 0.01) { const p = per(y, 0.24); if (p > 0) cintura = Math.min(cintura, p); }
  for (let y = 0.72; y <= 0.9 + 1e-6; y += 0.01) quadril = Math.max(quadril, per(y, 0.3));
  return { busto, cintura: Number.isFinite(cintura) ? cintura : 0, quadril };
}
