/** Tipos de peça do guarda-roupa, organizados em grupos. */

export const GRUPOS = [
  'Parte de cima', 'Casacos', 'Parte de baixo', 'Peça inteira', 'Moda praia', 'Calçados', 'Acessórios',
] as const;
export type Grupo = (typeof GRUPOS)[number];

export const TIPOS: Record<Grupo, readonly string[]> = {
  'Parte de cima': ['Camiseta', 'Blusa', 'Camisa', 'Regata', 'Cropped', 'Tricô', 'Body'],
  Casacos: ['Jaqueta', 'Casaco', 'Blazer', 'Cardigã', 'Moletom', 'Colete'],
  'Parte de baixo': ['Calça', 'Jeans', 'Legging', 'Shorts', 'Bermuda', 'Saia'],
  'Peça inteira': ['Vestido', 'Macacão', 'Jardineira', 'Conjunto'],
  'Moda praia': ['Biquíni', 'Maiô', 'Saída de praia'],
  Calçados: ['Tênis', 'Sandália', 'Salto', 'Bota', 'Sapatilha', 'Chinelo'],
  Acessórios: ['Bolsa', 'Cinto', 'Chapéu/Boné', 'Óculos', 'Bijuteria', 'Lenço', 'Relógio'],
};

export const EMOJI: Record<Grupo, string> = {
  'Parte de cima': '👚', Casacos: '🧥', 'Parte de baixo': '👖', 'Peça inteira': '👗',
  'Moda praia': '👙', Calçados: '👠', Acessórios: '👜',
};

export const CORES = [
  { nome: 'Preto', hex: '#222222' }, { nome: 'Branco', hex: '#FFFFFF' }, { nome: 'Cinza', hex: '#9E9E9E' },
  { nome: 'Bege', hex: '#D9C3A5' }, { nome: 'Marrom', hex: '#7B4B2A' }, { nome: 'Vermelho', hex: '#C62828' },
  { nome: 'Rosa', hex: '#F48FB1' }, { nome: 'Laranja', hex: '#FB8C00' }, { nome: 'Amarelo', hex: '#FDD835' },
  { nome: 'Verde', hex: '#43A047' }, { nome: 'Azul', hex: '#1E88E5' }, { nome: 'Jeans', hex: '#5C7BA6' },
  { nome: 'Roxo', hex: '#8E24AA' }, { nome: 'Estampado', hex: 'estampa' },
] as const;

/** Categorias da primeira versão do app → grupo e tipo atuais. */
const ANTIGAS: Record<string, { grupo: Grupo; tipo?: string }> = {
  'Parte de baixo': { grupo: 'Parte de baixo' },
  'Parte de cima': { grupo: 'Parte de cima' },
  Vestido: { grupo: 'Peça inteira', tipo: 'Vestido' },
  'Calçado': { grupo: 'Calçados' },
  'Acessório': { grupo: 'Acessórios' },
};

export const ehGrupo = (g: unknown): g is Grupo => (GRUPOS as readonly unknown[]).includes(g);

/** Grupo e tipo válidos a partir de dados gravados (inclusive da versão antiga). */
export function normalizarClassificacao(categoria: unknown, tipo: unknown): { grupo: Grupo; tipo?: string } {
  let grupo: Grupo;
  let t = typeof tipo === 'string' ? tipo : undefined;
  if (ehGrupo(categoria)) grupo = categoria;
  else if (typeof categoria === 'string' && ANTIGAS[categoria]) {
    grupo = ANTIGAS[categoria].grupo;
    t ??= ANTIGAS[categoria].tipo;
  } else grupo = 'Parte de cima';
  if (t && !TIPOS[grupo].includes(t)) t = undefined;
  return { grupo, tipo: t };
}

/** Onde a peça entra no provador: [altura como fração da foto, centro vertical]. */
export function posicaoNoProvador(grupo: Grupo, tipo?: string): [number, number] {
  if (tipo === 'Shorts' || tipo === 'Bermuda') return [0.22, 0.56];
  if (tipo === 'Saia') return [0.28, 0.6];
  if (tipo === 'Cropped') return [0.2, 0.33];
  if (tipo === 'Bolsa') return [0.18, 0.5];
  if (tipo === 'Óculos' || tipo === 'Chapéu/Boné') return [0.07, 0.08];
  if (tipo === 'Cinto') return [0.04, 0.47];
  const base: Record<Grupo, [number, number]> = {
    'Parte de cima': [0.3, 0.36], Casacos: [0.38, 0.38], 'Parte de baixo': [0.45, 0.66],
    'Peça inteira': [0.62, 0.53], 'Moda praia': [0.3, 0.42], Calçados: [0.07, 0.95], Acessórios: [0.12, 0.22],
  };
  return base[grupo];
}

/** Contagem por grupo, na ordem de GRUPOS. */
export function contarPorGrupo(pecas: { categoria: Grupo }[]): Record<Grupo, number> {
  const r = Object.fromEntries(GRUPOS.map((g) => [g, 0])) as Record<Grupo, number>;
  for (const p of pecas) r[p.categoria]++;
  return r;
}
