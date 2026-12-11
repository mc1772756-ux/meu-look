jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('react-native', () => ({ Platform: { OS: 'web' } }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as A from '../armazenamento';

beforeEach(() => AsyncStorage.clear());

test('peças: adicionar, listar e apagar', async () => {
  const p = await A.adicionarPeca({ uri: 'data:x', categoria: 'Peça inteira', tipo: 'Vestido', w: 10, h: 20 });
  await A.adicionarPeca({ uri: 'data:y', categoria: 'Calçados', w: 1, h: 1 });
  expect((await A.listarPecas()).map((x) => x.categoria)).toEqual(['Peça inteira', 'Calçados']);
  await A.apagarPeca(p.id);
  expect((await A.listarPecas()).map((x) => x.categoria)).toEqual(['Calçados']);
});

test('foto atual é a última adicionada ou a escolhida', async () => {
  expect(await A.fotoAtual()).toBeNull();
  const f1 = await A.adicionarFoto({ uri: 'a', w: 1, h: 1 });
  const f2 = await A.adicionarFoto({ uri: 'b', w: 1, h: 1 });
  expect((await A.fotoAtual())?.id).toBe(f2.id);
  await A.escolherFoto(f1.id);
  expect((await A.fotoAtual())?.id).toBe(f1.id);
  await A.apagarFoto(f1.id);
  expect((await A.fotoAtual())?.id).toBe(f2.id);
});

test('look continua listado depois que a peça é apagada', async () => {
  const p = await A.adicionarPeca({ uri: 'data:x', categoria: 'Peça inteira', w: 1, h: 1 });
  await A.adicionarLook({ uri: 'data:look', pecas: [p.id] });
  await A.apagarPeca(p.id);
  expect(await A.listarLooks()).toHaveLength(1);
});

test('dado corrompido no armazenamento vira lista vazia', async () => {
  await AsyncStorage.setItem('provador:pecas', '{quebrado');
  expect(await A.listarPecas()).toEqual([]);
});

test('na web a imagem vira data URI', async () => {
  expect(await A.salvarImagem('QUJD')).toBe('data:image/png;base64,QUJD');
});

test('peça da versão antiga é convertida ao listar', async () => {
  await AsyncStorage.setItem('provador:pecas', JSON.stringify([{ id: 'x', uri: 'u', categoria: 'Vestido', w: 1, h: 1, criadaEm: 1 }]));
  expect((await A.listarPecas())[0]).toMatchObject({ categoria: 'Peça inteira', tipo: 'Vestido' });
});

test('perfil e corpo 3D são gravados', async () => {
  expect(await A.lerPerfil()).toEqual({});
  await A.salvarPerfil({ peso: 60, altura: 165, cidade: 'Recife', biotipo: 'Ampulheta' });
  expect((await A.lerPerfil()).cidade).toBe('Recife');
  expect(await A.lerCorpo()).toBeNull();
  await A.salvarCorpo({ criadoEm: 1, alturaCm: 165, fotos: ['a'], dados: { aneis: [] } });
  expect((await A.lerCorpo())?.alturaCm).toBe(165);
  await A.apagarCorpo();
  expect(await A.lerCorpo()).toBeNull();
});

test('gosto: reavaliar o mesmo look substitui; salvar herda a avaliação da sugestão', async () => {
  await A.registrarGosto({ pecas: ['a', 'b'], nota: 1 });
  await A.registrarGosto({ pecas: ['b', 'a'], nota: -1 });
  expect((await A.listarRegistros()).map((r) => r.nota)).toEqual([-1]);
  const c = await A.adicionarCombinacao({ pecas: ['a', 'b'], nota: -1 });
  expect(await A.listarRegistros()).toHaveLength(1);
  expect(await A.atualizarCombinacao(c.id, { nota: 1 })).toBe(true);
  expect((await A.listarRegistros()).map((r) => r.nota)).toEqual([1]);
  await A.apagarCombinacao(c.id);
  expect(await A.atualizarCombinacao(c.id, { nota: 0 })).toBe(false);
});

test('apagar peça tira ela das combinações', async () => {
  const p1 = await A.adicionarPeca({ uri: 'data:x', categoria: 'Parte de cima', w: 1, h: 1 });
  const p2 = await A.adicionarPeca({ uri: 'data:y', categoria: 'Parte de baixo', w: 1, h: 1 });
  await A.adicionarCombinacao({ pecas: [p1.id, p2.id] });
  await A.adicionarCombinacao({ pecas: [p1.id] });
  await A.apagarPeca(p1.id);
  expect((await A.listarCombinacoes()).map((c) => c.pecas)).toEqual([[p2.id]]);
});

test('calendário: registra usos e apagar a peça a tira do dia', async () => {
  const a = await A.adicionarPeca({ uri: 'a', categoria: 'Parte de cima', w: 1, h: 1 });
  const b = await A.adicionarPeca({ uri: 'b', categoria: 'Parte de baixo', w: 1, h: 1 });
  await A.registrarUso({ dia: '2026-06-01', pecas: [a.id, b.id] });
  const so = await A.registrarUso({ dia: '2026-06-02', pecas: [a.id] });
  await A.apagarPeca(a.id);
  expect((await A.listarUsos()).map((u) => u.pecas)).toEqual([[b.id]]);
  await A.apagarUso(so.id);
  expect(await A.listarUsos()).toHaveLength(1);
});
