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
  {
    id: 2,
    titulo: 'Avatar 3D realista',
    itens: [
      'Em "Meu corpo 3D" (versão web) o boneco agora é realista: pele com textura, cabelo, rosto, anatomia de superfície e tornozelos retos.',
      'O corpo segue as suas medidas de busto, cintura e quadril e o tom de pele escolhido. O modelo antigo continua disponível em "Simples (com poses)".',
      'A prova de roupas ainda usa o modelo simples.',
    ],
  },
];

/** Novidades com id maior que o último visto, da mais antiga para a mais nova. */
export function novidadesNaoVistas(ultimoVisto: number, lista: Novidade[] = NOVIDADES): Novidade[] {
  return lista.filter((n) => n.id > ultimoVisto).sort((a, b) => a.id - b.id);
}
export const idMaisNovo = (lista: Novidade[] = NOVIDADES) => lista.reduce((m, n) => Math.max(m, n.id), 0);
