/**
 * Avatar realista (MPFB2/MakeHuman, GLB): conversões puras entre as medidas da pessoa e os morph targets
 * do modelo. A tabela de calibração (cm medidos com peso -1, 0 e +1) vem de experimentos/mpfb/exportar_glb.py.
 */
export type Calibracao = { altura_cm: number; calibracao: Partial<Record<'busto' | 'cintura' | 'quadril' | 'pescoco' | 'ombros', [number, number, number]>> };
export type MedidasAvatar = { busto?: number; cintura?: number; quadril?: number; pescoco?: number; ombros?: number };
export const MORPH_MAX = 1.5; // além de ±1 extrapola em linha reta (cintura de 78 cm precisa disso)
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
export function influencias(cal: Calibracao, m: MedidasAvatar, alturaCm: number): Record<string, number> {
  const f = cal.altura_cm / Math.max(100, alturaCm);
  const r: Record<string, number> = {};
  for (const k of Object.keys(ALVO) as (keyof MedidasAvatar)[]) {
    const v = m[k], pts = cal.calibracao[k];
    const w = pts && typeof v === 'number' && v > 0 ? pesoParaMedida(pts, v * f) : 0;
    r[`${ALVO[k]}-decr`] = Math.max(0, -w);
    r[`${ALVO[k]}-incr`] = Math.max(0, w);
  }
  return r;
}

/** Cor (linear) que multiplica a textura base clara para chegar ao tom de pele (RGB sRGB 0–255). */
const MED_BASE = [206, 160, 131], TOM_I = [247, 226, 201];
export function ganhoDePele(rgb: number[], indice: number): [number, number, number] {
  const g = [0, 1, 2].map((i) => {
    const bruto = indice <= 2 ? (rgb[i] / TOM_I[i]) ** 0.9 : (rgb[i] / MED_BASE[i]) ** 0.85;
    return Math.max(0.12, Math.min(1, bruto));
  });
  // o ganho foi calibrado em sRGB; a luz do three multiplica em linear
  return [g[0] ** 2.2, g[1] ** 2.2, g[2] ** 2.2];
}
