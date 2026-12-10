import type { Peca } from '../armazenamento';
import { alternarPeca, avaliarLook, harmonia, ordenarParaVestir, sugerirLooks } from '../sugestoes';
import { avaliarCaimento, faixaDoTamanho, juntarMedidas, tamanhoSugerido } from '../caimento';
import { faixaDeClima, previsaoDoDia } from '../clima';

let n = 0;
const peca = (categoria: Peca['categoria'], tipo: string, cor: string, extra: Partial<Peca> = {}): Peca =>
  ({ id: `p${++n}`, uri: '', categoria, tipo, cores: [cor], w: 1, h: 1, criadaEm: 0, ...extra });

const armario = [
  peca('Parte de cima', 'Camisa', 'Branco'),
  peca('Parte de cima', 'Camiseta', 'Estampado'),
  peca('Parte de cima', 'Regata', 'Amarelo'),
  peca('Parte de baixo', 'Calça', 'Preto'),
  peca('Parte de baixo', 'Jeans', 'Jeans'),
  peca('Parte de baixo', 'Shorts', 'Jeans'),
  peca('Peça inteira', 'Vestido', 'Vermelho'),
  peca('Casacos', 'Blazer', 'Bege'),
  peca('Casacos', 'Moletom', 'Cinza'),
  peca('Moda praia', 'Biquíni', 'Azul'),
  peca('Calçados', 'Salto', 'Preto'),
  peca('Calçados', 'Tênis', 'Branco'),
  peca('Calçados', 'Chinelo', 'Preto'),
  peca('Acessórios', 'Bolsa', 'Preto'),
  peca('Acessórios', 'Óculos', 'Preto'),
];

describe('harmonia de cores', () => {
  test('neutros, cor de destaque, análogas e complementares', () => {
    expect(harmonia(['Preto', 'Branco']).pontos).toBeGreaterThan(0);
    expect(harmonia(['Preto', 'Vermelho']).motivo).toMatch(/destaque/);
    expect(harmonia(['Azul', 'Azul', 'Branco']).motivo).toMatch(/Tom sobre tom/);
    expect(harmonia(['Vermelho', 'Laranja']).motivo).toMatch(/análoga/);
    expect(harmonia(['Azul', 'Laranja']).motivo).toMatch(/complementares/);
    expect(harmonia(['Verde', 'Laranja']).alerta).toBeDefined();
    expect(harmonia(['Estampado', 'Estampado']).pontos).toBeLessThan(0);
    expect(harmonia(['Vermelho', 'Azul', 'Amarelo']).alerta).toMatch(/Muitas cores/);
  });
});

describe('avaliar look montado', () => {
  test('avisa o que falta e o que não combina', () => {
    const [camisa] = armario;
    expect(avaliarLook([camisa]).alertas.join(' ')).toMatch(/Falta a parte de baixo/);
    const biquini = armario.find((p) => p.tipo === 'Biquíni')!;
    const a = avaliarLook([biquini, armario.find((p) => p.tipo === 'Salto')!], { ocasiao: 'Trabalho' });
    expect(a.alertas.join(' ')).toMatch(/praia/);
    const vestido = armario.find((p) => p.tipo === 'Vestido')!;
    expect(avaliarLook([vestido, camisa]).alertas.join(' ')).toMatch(/Peça inteira/);
  });
  test('frio sem casaco pede casaco; chuva avisa sobre chinelo', () => {
    const look = [armario[0], armario[3], armario.find((p) => p.tipo === 'Chinelo')!];
    const a = avaliarLook(look, { clima: 'Frio', chuva: true });
    expect(a.alertas.join(' ')).toMatch(/casaco/);
    expect(a.alertas.join(' ')).toMatch(/chuva/);
  });
});

describe('sugerir looks', () => {
  test('trabalho: sem moda praia, chinelo ou moletom; com calçado', () => {
    const s = sugerirLooks(armario, { ocasiao: 'Trabalho', clima: 'Ameno' });
    expect(s.length).toBeGreaterThan(0);
    for (const l of s) {
      const tipos = l.pecas.map((p) => p.tipo);
      expect(tipos).not.toContain('Biquíni');
      expect(tipos).not.toContain('Chinelo');
      expect(tipos).not.toContain('Moletom');
      expect(l.pecas.some((p) => p.categoria === 'Calçados')).toBe(true);
    }
  });
  test('praia no calor usa biquíni ou peças leves, sem casaco', () => {
    const s = sugerirLooks(armario, { ocasiao: 'Praia', clima: 'Calor' });
    expect(s.some((l) => l.pecas.some((p) => p.tipo === 'Biquíni'))).toBe(true);
    for (const l of s) expect(l.pecas.some((p) => p.categoria === 'Casacos')).toBe(false);
  });
  test('frio sugere casaco', () => {
    const s = sugerirLooks(armario, { ocasiao: 'Dia a dia', clima: 'Frio' });
    expect(s[0].pecas.some((p) => p.categoria === 'Casacos')).toBe(true);
  });
  test('variedade: bases diferentes', () => {
    const s = sugerirLooks(armario, { ocasiao: 'Dia a dia' });
    const bases = s.map((l) => l.pecas.filter((p) => ['Parte de cima', 'Parte de baixo', 'Peça inteira'].includes(p.categoria)).map((p) => p.id).join());
    expect(new Set(bases).size).toBe(bases.length);
  });
  test('completar: mantém as peças fixas', () => {
    const fixa = armario.find((p) => p.tipo === 'Jeans')!;
    const s = sugerirLooks(armario, { ocasiao: 'Dia a dia' }, 3, [fixa]);
    expect(s.length).toBeGreaterThan(0);
    for (const l of s) {
      expect(l.pecas).toContain(fixa);
      expect(l.pecas.some((p) => p.categoria === 'Parte de cima')).toBe(true);
      expect(l.pecas.filter((p) => p.categoria === 'Parte de baixo')).toHaveLength(1);
    }
  });
  test('peça que não serve fica de fora', () => {
    const pequena = peca('Peça inteira', 'Vestido', 'Preto', { tamanho: 'PP' });
    const s = sugerirLooks([...armario, pequena], { ocasiao: 'Festa', corpo: { busto: 100, cintura: 84, quadril: 110 } }, 10);
    for (const l of s) expect(l.pecas).not.toContain(pequena);
  });
  test('ordem de vestir: baixo antes de cima, casaco por cima', () => {
    const o = ordenarParaVestir([armario[7], armario[0], armario[3]]).map((p) => p.tipo);
    expect(o).toEqual(['Calça', 'Camisa', 'Blazer']);
  });
});

test('montar à mão: vestido tira cima e baixo; troca o calçado', () => {
  const [camisa, , , calca] = armario;
  const vestido = armario.find((p) => p.tipo === 'Vestido')!;
  const salto = armario.find((p) => p.tipo === 'Salto')!, tenis = armario.find((p) => p.tipo === 'Tênis')!;
  let l = alternarPeca(alternarPeca(alternarPeca([], camisa), calca), salto);
  expect(l).toEqual([camisa, calca, salto]);
  l = alternarPeca(l, vestido);
  expect(l).toEqual([salto, vestido]);
  l = alternarPeca(l, tenis);
  expect(l).toEqual([vestido, tenis]);
  expect(alternarPeca(l, tenis)).toEqual([vestido]);
});

describe('caimento', () => {
  const corpo = { busto: 92, cintura: 74, quadril: 100, calcado: 37 };
  test('pela etiqueta', () => {
    expect(faixaDoTamanho('M', 'busto')).toEqual([90, 98]);
    expect(avaliarCaimento({ categoria: 'Parte de cima', tipo: 'Blusa', tamanho: 'M' }, corpo).veredito).toBe('serve');
    expect(avaliarCaimento({ categoria: 'Parte de cima', tipo: 'Blusa', tamanho: 'PP' }, corpo).veredito).toBe('pequena');
    expect(avaliarCaimento({ categoria: 'Parte de baixo', tipo: 'Calça', tamanho: '50' }, corpo).veredito).toBe('grande');
    // malha estica: uma numeração abaixo ainda serve
    expect(avaliarCaimento({ categoria: 'Parte de baixo', tipo: 'Legging', tamanho: '38' }, corpo).veredito).toBe('serve');
  });
  test('pelas medidas da peça', () => {
    expect(avaliarCaimento({ categoria: 'Parte de cima', tipo: 'Camisa', medidas: { busto: 86 } }, corpo).veredito).toBe('pequena');
    expect(avaliarCaimento({ categoria: 'Parte de cima', tipo: 'Camisa', medidas: { busto: 98 } }, corpo).veredito).toBe('serve');
    expect(avaliarCaimento({ categoria: 'Parte de cima', tipo: 'Camisa', medidas: { busto: 120 } }, corpo).veredito).toBe('grande');
    // casaco precisa de folga para ir por cima
    expect(avaliarCaimento({ categoria: 'Casacos', tipo: 'Blazer', medidas: { busto: 94 } }, corpo).veredito).toBe('pequena');
  });
  test('calçado e falta de dados', () => {
    expect(avaliarCaimento({ categoria: 'Calçados', tipo: 'Tênis', tamanho: '36' }, corpo).veredito).toBe('pequena');
    expect(avaliarCaimento({ categoria: 'Calçados', tipo: 'Tênis', tamanho: '37' }, corpo).veredito).toBe('serve');
    expect(avaliarCaimento({ categoria: 'Parte de cima', tipo: 'Blusa' }, corpo).veredito).toBe('sem dados');
    expect(avaliarCaimento({ categoria: 'Parte de cima', tipo: 'Blusa', tamanho: 'M' }, {}).veredito).toBe('sem dados');
  });
  test('medidas do perfil valem mais que as do corpo 3D; tamanho sugerido', () => {
    expect(juntarMedidas({ busto: 90 }, { busto: 95, cintura: 70, quadril: 0 })).toEqual({ busto: 90, cintura: 70, quadril: undefined, calcado: undefined });
    expect(tamanhoSugerido({ busto: 92, cintura: 74, quadril: 100 })).toBe('40 (M)');
  });
});

describe('clima', () => {
  test('faixas', () => {
    expect(faixaDeClima(32, 24)).toBe('Calor');
    expect(faixaDeClima(22, 14)).toBe('Ameno');
    expect(faixaDeClima(15, 8)).toBe('Frio');
  });
  test('busca a previsão e tolera falha', async () => {
    const resp = (j: unknown) => Promise.resolve({ json: () => Promise.resolve(j) } as Response);
    const fake = jest.fn((url: string) => (url.includes('geocoding')
      ? resp({ results: [{ name: 'Recife', latitude: -8, longitude: -35 }] })
      : resp({ daily: { temperature_2m_max: [31.4], temperature_2m_min: [25], precipitation_probability_max: [70] } })));
    const p = await previsaoDoDia('Recife, PE', fake as unknown as typeof fetch);
    expect(p).toEqual({ cidade: 'Recife', max: 31, min: 25, chuva: 70, clima: 'Calor' });
    expect(await previsaoDoDia('Lugar', (() => Promise.reject(new Error('off'))) as unknown as typeof fetch)).toBeNull();
  });
});

describe('gosto aprendido', () => {
  const { treinarGosto, afinidade, pesoDoRegistro } = jest.requireActual('../gosto') as typeof import('../gosto');
  const camisa = armario[0], calca = armario[3], jeans = armario[4], salto = armario[10], tenis = armario[11];
  const reg = (pecas: Peca[], nota: -1 | 0 | 1, extra = {}) => ({ id: 'r', pecas: pecas.map((p) => p.id), nota, criadoEm: Date.now(), ...extra });

  test('foto vale o dobro; avaliação antiga pesa menos', () => {
    expect(pesoDoRegistro(reg([camisa], 1, { foto: true }))).toBeCloseTo(2);
    expect(pesoDoRegistro(reg([camisa], 1, { criadoEm: Date.now() - 60 * 864e5 }))).toBeCloseTo(0.5);
    expect(pesoDoRegistro(reg([camisa], 0, { salvo: true }))).toBeCloseTo(0.5);
  });
  test('curtir e não curtir mudam a ordem das sugestões', () => {
    const f = { ocasiao: 'Trabalho' as const, clima: 'Ameno' as const };
    const gostou = treinarGosto([reg([camisa, jeans, tenis], 1, { foto: true }), reg([camisa, calca, salto], -1)], armario);
    expect(afinidade(gostou, [camisa, jeans, tenis]).motivo).toBeDefined();
    expect(afinidade(gostou, [camisa, calca, salto]).alerta).toBeDefined();
    const [primeiro] = sugerirLooks(armario, { ...f, gosto: gostou });
    const ids = primeiro.pecas.map((p) => p.id);
    expect(ids).toContain(jeans.id);
    expect(ids.includes(calca.id) && ids.includes(salto.id)).toBe(false);
  });
  test('sem avaliações não muda nada', () => {
    expect(afinidade(treinarGosto([], armario), [camisa, calca]).pontos).toBe(0);
  });
});
