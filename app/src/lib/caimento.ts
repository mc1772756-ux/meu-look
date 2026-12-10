/**
 * Caimento: diz se uma peça deve servir, ficar pequena ou grande, comparando as medidas do corpo
 * (do perfil ou do corpo 3D) com o tamanho da etiqueta ou com as medidas da própria peça.
 * Tabela de referência: numeração feminina brasileira usual (aprox. NBR 16933). Cada marca varia,
 * então é um aviso, não uma certeza.
 */
import type { Peca } from './armazenamento';

export type MedidasCorpo = { busto?: number; cintura?: number; quadril?: number; calcado?: number };
export type MedidasPeca = { busto?: number; cintura?: number; quadril?: number };

export const TAMANHOS_LETRA = ['PP', 'P', 'M', 'G', 'GG', 'XGG'] as const;
export const TAMANHOS_NUM = ['34', '36', '38', '40', '42', '44', '46', '48', '50', '52', '54'] as const;
export const NUMERACAO_CALCADO = ['33', '34', '35', '36', '37', '38', '39', '40', '41', '42', '43', '44'] as const;

/** Medidas do corpo (cm) que cada numeração veste. */
const TABELA: Record<string, [busto: number, cintura: number, quadril: number]> = {
  34: [80, 62, 88], 36: [84, 66, 92], 38: [88, 70, 96], 40: [92, 74, 100], 42: [96, 78, 104], 44: [100, 82, 108],
  46: [104, 86, 112], 48: [110, 92, 118], 50: [116, 98, 124], 52: [122, 104, 130], 54: [128, 110, 136],
};
const LETRA: Record<string, [number, number]> = {
  PP: [34, 34], P: [36, 38], M: [40, 42], G: [44, 46], GG: [48, 50], XGG: [52, 54],
};

type Medida = 'busto' | 'cintura' | 'quadril';
const IDX: Record<Medida, number> = { busto: 0, cintura: 1, quadril: 2 };

/** Faixa de corpo (cm) que a etiqueta veste, para uma medida. */
export function faixaDoTamanho(tamanho: string, m: Medida): [number, number] | null {
  const t = tamanho.trim().toUpperCase();
  const [a, b] = LETRA[t] ?? (TABELA[t] ? [Number(t), Number(t)] : [NaN, NaN]);
  if (!TABELA[a] || !TABELA[b]) return null;
  // cada numeração cobre ±2 cm em volta do valor de referência
  return [TABELA[a][IDX[m]] - 2, TABELA[b][IDX[m]] + 2];
}

/** Medidas que importam para cada papel da peça. */
function medidasDoPapel(p: Pick<Peca, 'categoria' | 'tipo'>): Medida[] {
  switch (p.categoria) {
    case 'Parte de cima': case 'Casacos': return ['busto'];
    case 'Parte de baixo': return ['cintura', 'quadril'];
    case 'Peça inteira': return ['busto', 'cintura', 'quadril'];
    case 'Moda praia': return p.tipo === 'Saída de praia' ? [] : ['busto', 'quadril'];
    default: return [];
  }
}

/** Tecidos que esticam: aceitam corpo um pouco maior que a peça. */
const ELASTICOS = new Set(['Legging', 'Body', 'Biquíni', 'Maiô', 'Tricô', 'Moletom', 'Regata', 'Camiseta', 'Cropped']);
/** Peças que vão por cima de outras e pedem mais folga. */
const POR_CIMA = new Set(['Jaqueta', 'Casaco', 'Blazer', 'Cardigã', 'Moletom', 'Colete']);
/** Peças largas de propósito: sobrar não é defeito. */
const LARGAS = new Set(['Moletom', 'Saída de praia', 'Cardigã', 'Casaco']);

export type Veredito = 'serve' | 'pequena' | 'grande' | 'sem dados';
export type Caimento = { veredito: Veredito; detalhes: string[] };

const NOMES: Record<Medida, string> = { busto: 'busto', cintura: 'cintura', quadril: 'quadril' };

export function avaliarCaimento(
  p: Pick<Peca, 'categoria' | 'tipo' | 'tamanho' | 'medidas'>, corpo: MedidasCorpo,
): Caimento {
  // calçado: compara a numeração
  if (p.categoria === 'Calçados') {
    const n = Number(p.tamanho);
    if (!p.tamanho || !Number.isFinite(n) || !corpo.calcado) return { veredito: 'sem dados', detalhes: [] };
    const d = n - corpo.calcado;
    if (d < 0) return { veredito: 'pequena', detalhes: [`Numeração ${n}; você calça ${corpo.calcado}`] };
    if (d >= 1) return { veredito: 'grande', detalhes: [`Numeração ${n}; você calça ${corpo.calcado}`] };
    return { veredito: 'serve', detalhes: [`Numeração ${n}, a sua`] };
  }
  const ms = medidasDoPapel(p);
  const tipo = p.tipo ?? '';
  const estica = ELASTICOS.has(tipo) ? 4 : 0;
  const folgaMin = POR_CIMA.has(tipo) ? 4 : 0; // casaco precisa caber por cima da roupa
  const sobraMax = LARGAS.has(tipo) ? 24 : POR_CIMA.has(tipo) ? 16 : 10;
  const pequenas: string[] = [], grandes: string[] = [], ok: string[] = [];
  let comparou = false;

  for (const m of ms) {
    const c = corpo[m];
    if (!c) continue;
    const daPeca = p.medidas?.[m];
    if (daPeca) {
      // medida da própria peça (circunferência, em cm)
      comparou = true;
      const folga = daPeca - c;
      const txt = `${NOMES[m]}: peça ${daPeca} cm, você ${c} cm`;
      if (folga < folgaMin - estica - (m === 'busto' ? 0 : 1)) pequenas.push(txt);
      else if (folga > sobraMax + (m === 'cintura' ? -4 : 0)) grandes.push(txt);
      else ok.push(txt);
      continue;
    }
    const faixa = p.tamanho ? faixaDoTamanho(p.tamanho, m) : null;
    if (!faixa) continue;
    comparou = true;
    const [min, max] = faixa;
    const txt = `${NOMES[m]}: tamanho ${p.tamanho} veste ${min}–${max} cm, você ${c} cm`;
    if (c > max + estica - folgaMin) pequenas.push(txt);
    else if (c < min - (LARGAS.has(tipo) ? 14 : 6)) grandes.push(txt);
    else ok.push(txt);
  }
  if (!comparou) return { veredito: 'sem dados', detalhes: [] };
  if (pequenas.length) return { veredito: 'pequena', detalhes: pequenas };
  if (grandes.length) return { veredito: 'grande', detalhes: grandes };
  return { veredito: 'serve', detalhes: ok };
}

/** Frase curta para mostrar na peça. */
export function resumoCaimento(c: Caimento): string {
  if (c.veredito === 'pequena') return 'Pode ficar apertada';
  if (c.veredito === 'grande') return 'Pode ficar larga';
  if (c.veredito === 'serve') return 'Deve servir';
  return '';
}

/**
 * Junta as medidas do corpo: o que a pessoa digitou no perfil vale mais; o que faltar vem do corpo 3D.
 */
export function juntarMedidas(perfil: MedidasCorpo, corpo3d?: Partial<MedidasCorpo> | null): MedidasCorpo {
  const v = (a?: number, b?: number) => (a && a > 0 ? a : b && b > 0 ? b : undefined);
  return {
    busto: v(perfil.busto, corpo3d?.busto), cintura: v(perfil.cintura, corpo3d?.cintura),
    quadril: v(perfil.quadril, corpo3d?.quadril), calcado: v(perfil.calcado),
  };
}

/** Tamanho de etiqueta sugerido pelas medidas (o maior entre busto, cintura e quadril). */
export function tamanhoSugerido(c: MedidasCorpo): string | null {
  let maior = 0;
  for (const m of ['busto', 'cintura', 'quadril'] as Medida[]) {
    const v = c[m];
    if (!v) continue;
    const num = Object.keys(TABELA).map(Number).find((n) => TABELA[n][IDX[m]] + 2 >= v) ?? 54;
    maior = Math.max(maior, num);
  }
  if (!maior) return null;
  const letra = Object.entries(LETRA).find(([, [a, b]]) => maior >= a && maior <= b)?.[0];
  return letra ? `${maior} (${letra})` : String(maior);
}

/** Mantém o tamanho só se ele faz sentido para a gaveta (numeração de calçado × etiqueta de roupa). */
export function tamanhoValido(grupo: string, t?: string): string | undefined {
  if (!t || grupo === 'Acessórios') return undefined;
  const lista: readonly string[] = grupo === 'Calçados' ? NUMERACAO_CALCADO : [...TAMANHOS_LETRA, ...TAMANHOS_NUM];
  return lista.includes(t) ? t : undefined;
}
