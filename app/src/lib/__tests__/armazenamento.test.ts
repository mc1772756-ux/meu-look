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
