import type { Perfil } from './armazenamento';

export const BIOTIPOS = [
  { nome: 'Ampulheta', desc: 'Busto e quadril parecidos, cintura bem marcada.' },
  { nome: 'Triângulo', desc: 'Quadril mais largo que o busto (corpo “pera”).' },
  { nome: 'Triângulo invertido', desc: 'Ombros e busto mais largos que o quadril.' },
  { nome: 'Retângulo', desc: 'Busto, cintura e quadril com medidas próximas.' },
  { nome: 'Oval', desc: 'Volume maior na região da cintura e barriga.' },
] as const;
export type Biotipo = (typeof BIOTIPOS)[number]['nome'];

export const LIMITES = { peso: [30, 250], altura: [120, 220], idade: [12, 100], medida: [50, 180], calcado: [30, 46] } as const;

/** Converte texto digitado ("1,65", "165", "62.5") em número; vazio → undefined. */
export function lerNumero(txt: string): number | undefined | null {
  const t = txt.trim().replace(',', '.');
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Altura em cm; aceita metros ("1,65"). */
export function lerAltura(txt: string): number | undefined | null {
  const n = lerNumero(txt);
  if (n == null) return n;
  return n < 3 ? Math.round(n * 100) : n;
}

export type Erros = Partial<Record<'peso' | 'altura' | 'idade' | 'cidade' | 'busto' | 'cintura' | 'quadril' | 'calcado' | 'pescoco' | 'ombros', string>>;

export function validarPerfil(p: Perfil): Erros {
  const e: Erros = {};
  const [pmin, pmax] = LIMITES.peso, [amin, amax] = LIMITES.altura;
  if (p.peso !== undefined && !(p.peso >= pmin && p.peso <= pmax)) e.peso = `Use um peso entre ${pmin} e ${pmax} kg.`;
  if (p.altura !== undefined && !(p.altura >= amin && p.altura <= amax)) e.altura = `Use uma altura entre ${amin} e ${amax} cm.`;
  const [imin, imax] = LIMITES.idade;
  if (p.idade !== undefined && !(Number.isInteger(p.idade) && p.idade >= imin && p.idade <= imax)) e.idade = `Use uma idade entre ${imin} e ${imax} anos.`;
  if (p.cidade !== undefined && p.cidade.length > 60) e.cidade = 'Nome da cidade muito longo.';
  const [mmin, mmax] = LIMITES.medida, [cmin, cmax] = LIMITES.calcado;
  for (const k of ['busto', 'cintura', 'quadril', 'pescoco', 'ombros'] as const) {
    const v = p[k];
    if (v !== undefined && !(v >= mmin && v <= mmax)) e[k] = `Use uma medida entre ${mmin} e ${mmax} cm.`;
  }
  if (p.calcado !== undefined && !(p.calcado >= cmin && p.calcado <= cmax)) e.calcado = `Use uma numeração entre ${cmin} e ${cmax}.`;
  return e;
}

export type Medidas = { busto: number; cintura: number; quadril: number };

/** Sugestão de biotipo a partir das medidas (cm), por regras de proporção usuais. */
export function sugerirBiotipo({ busto, cintura, quadril }: Medidas): Biotipo {
  const maior = Math.max(busto, quadril);
  if (cintura >= maior * 0.95) return 'Oval';
  const dif = (busto - quadril) / maior;
  if (Math.abs(dif) <= 0.05 && cintura <= maior * 0.78) return 'Ampulheta';
  if (dif < -0.05) return 'Triângulo';
  if (dif > 0.05) return 'Triângulo invertido';
  return 'Retângulo';
}
