/** Novidades mostradas uma vez após cada atualização. Para avisar, acrescente uma entrada com `id` maior. */
export type Novidade = { id: number; titulo: string; itens: string[] };

export const NOVIDADES: Novidade[] = [
  {
    id: 1,
    titulo: 'O que mudou no meu look',
    itens: [
      'Medidas pelas fotos muito mais certas: o fundo da foto (parede com luz, chão, rodapé) é separado da pessoa com mais cuidado.',
      'Antes das fotos o app pergunta o seu tom de pele (obrigatório) e, se quiser, suas medidas (busto, cintura, quadril).',
      'Avatar 3D com pernas simétricas e sem tornozelo torto: só segue a foto quando ela mostra isso com clareza.',
    ],
  },
];

/** Novidades com id maior que o último visto, da mais antiga para a mais nova. */
export function novidadesNaoVistas(ultimoVisto: number, lista: Novidade[] = NOVIDADES): Novidade[] {
  return lista.filter((n) => n.id > ultimoVisto).sort((a, b) => a.id - b.id);
}
export const idMaisNovo = (lista: Novidade[] = NOVIDADES) => lista.reduce((m, n) => Math.max(m, n.id), 0);
