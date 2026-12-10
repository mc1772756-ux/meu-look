import { lerAltura, lerNumero, sugerirBiotipo, validarPerfil } from '../perfil';
import { normalizarClassificacao, contarPorGrupo, posicaoNoProvador, GRUPOS, TIPOS } from '../guardaRoupa';

test('lê números com vírgula e altura em metros', () => {
  expect(lerNumero('62,5')).toBe(62.5);
  expect(lerNumero('')).toBeUndefined();
  expect(lerNumero('abc')).toBeNull();
  expect(lerAltura('1,65')).toBe(165);
  expect(lerAltura('170')).toBe(170);
});

test('valida peso e altura', () => {
  expect(validarPerfil({ peso: 60, altura: 165, cidade: 'Recife' })).toEqual({});
  expect(validarPerfil({ peso: 10 }).peso).toBeDefined();
  expect(validarPerfil({ altura: 300 }).altura).toBeDefined();
  expect(validarPerfil({})).toEqual({});
  expect(validarPerfil({ idade: 34 })).toEqual({});
  expect(validarPerfil({ idade: 8 }).idade).toBeDefined();
  expect(validarPerfil({ idade: 30.5 }).idade).toBeDefined();
});

test('sugere biotipo pelas medidas', () => {
  expect(sugerirBiotipo({ busto: 92, cintura: 66, quadril: 94 })).toBe('Ampulheta');
  expect(sugerirBiotipo({ busto: 86, cintura: 70, quadril: 102 })).toBe('Triângulo');
  expect(sugerirBiotipo({ busto: 102, cintura: 80, quadril: 90 })).toBe('Triângulo invertido');
  expect(sugerirBiotipo({ busto: 88, cintura: 78, quadril: 90 })).toBe('Retângulo');
  expect(sugerirBiotipo({ busto: 100, cintura: 99, quadril: 101 })).toBe('Oval');
});

test('peças antigas ganham grupo e tipo novos', () => {
  expect(normalizarClassificacao('Vestido', undefined)).toEqual({ grupo: 'Peça inteira', tipo: 'Vestido' });
  expect(normalizarClassificacao('Calçado', undefined)).toEqual({ grupo: 'Calçados', tipo: undefined });
  expect(normalizarClassificacao('Casacos', 'Blazer')).toEqual({ grupo: 'Casacos', tipo: 'Blazer' });
  expect(normalizarClassificacao('Casacos', 'Saia')).toEqual({ grupo: 'Casacos', tipo: undefined });
  expect(normalizarClassificacao('???', undefined).grupo).toBe('Parte de cima');
});

test('todos os grupos têm tipos e posição no provador', () => {
  for (const g of GRUPOS) {
    expect(TIPOS[g].length).toBeGreaterThan(2);
    for (const t of TIPOS[g]) expect(posicaoNoProvador(g, t)).toHaveLength(2);
  }
  expect(contarPorGrupo([{ categoria: 'Casacos' }, { categoria: 'Casacos' }]).Casacos).toBe(2);
});
