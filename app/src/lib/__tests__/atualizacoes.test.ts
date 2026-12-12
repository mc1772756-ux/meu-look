import { idMaisNovo, novidadesNaoVistas, type Novidade } from '../atualizacoes';

const L: Novidade[] = [{ id: 2, titulo: 'b', itens: [] }, { id: 1, titulo: 'a', itens: [] }, { id: 3, titulo: 'c', itens: [] }];
test('mostra só o que ainda não foi visto, em ordem', () => {
  expect(novidadesNaoVistas(0, L).map((n) => n.id)).toEqual([1, 2, 3]);
  expect(novidadesNaoVistas(2, L).map((n) => n.id)).toEqual([3]);
  expect(novidadesNaoVistas(3, L)).toEqual([]);
  expect(idMaisNovo(L)).toBe(3);
});
