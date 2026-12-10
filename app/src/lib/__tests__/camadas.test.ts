import { adicionar, atualizar, trazerFrente, enviarTras, remover, limitarEscala, semPecasApagadas, ESCALA_MAX, ESCALA_MIN } from '../camadas';

const base = () => {
  let c = adicionar([], 'p1', 0, 0);
  c = adicionar(c, 'p2', 0, 0);
  return adicionar(c, 'p3', 0, 0);
};
const ordem = (c: { pecaId: string }[]) => c.map((k) => k.pecaId);

test('adicionar põe na frente e ids são únicos', () => {
  const c = base();
  expect(ordem(c)).toEqual(['p1', 'p2', 'p3']);
  expect(new Set(c.map((k) => k.id)).size).toBe(3);
});

test('trazer para frente e enviar para trás', () => {
  const c = base();
  expect(ordem(trazerFrente(c, c[0].id))).toEqual(['p2', 'p3', 'p1']);
  expect(ordem(enviarTras(c, c[2].id))).toEqual(['p3', 'p1', 'p2']);
  expect(trazerFrente(c, 'nao-existe')).toBe(c);
});

test('remover tira só a camada pedida', () => {
  const c = base();
  expect(ordem(remover(c, c[1].id))).toEqual(['p1', 'p3']);
});

test('escala é limitada entre 0.1 e 8', () => {
  expect(limitarEscala(100)).toBe(ESCALA_MAX);
  expect(limitarEscala(0)).toBe(ESCALA_MIN);
  expect(limitarEscala(NaN)).toBe(1);
  const c = base();
  expect(atualizar(c, c[0].id, { escala: 50 })[0].escala).toBe(8);
  expect(atualizar(c, c[0].id, { x: 10 })[0]).toMatchObject({ x: 10, escala: 1 });
});

test('camadas de peças apagadas somem', () => {
  expect(ordem(semPecasApagadas(base(), new Set(['p1', 'p3'])))).toEqual(['p1', 'p3']);
});
