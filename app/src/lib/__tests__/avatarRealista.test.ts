import { ganhoDePele, influencias, pesoParaMedida, pesoPelaTabela, perimetroNaAltura, type Calibracao } from '../avatarRealista';

const cal: Calibracao = { altura_cm: 165, calibracao: { busto: [87, 96, 111], cintura: [56, 66, 75], quadril: [92, 101, 119] } };

test('peso do morph: 0 na medida base, ±1 nas pontas, extrapola e limita', () => {
  expect(pesoParaMedida([87, 96, 111], 96)).toBeCloseTo(0);
  expect(pesoParaMedida([87, 96, 111], 111)).toBeCloseTo(1);
  expect(pesoParaMedida([87, 96, 111], 87)).toBeCloseTo(-1);
  expect(pesoParaMedida([56, 66, 75], 79.5)).toBeCloseTo(1.5);
  expect(pesoParaMedida([56, 66, 75], 500)).toBe(1.7);
  expect(pesoParaMedida([56, 66, 75], 10)).toBe(-1.7);
});
test('influências: decr e incr separados, sem medida fica neutro, altura reescala', () => {
  const a = influencias(cal, { busto: 84, cintura: 78, quadril: 98 }, 165);
  expect(a['measure-bust-circ-decr']).toBeGreaterThan(0);
  expect(a['measure-bust-circ-incr']).toBe(0);
  expect(a['measure-waist-circ-incr']).toBeGreaterThan(1);
  expect(a['measure-hips-circ-decr']).toBeGreaterThan(0);
  const sem = influencias(cal, {}, 165);
  expect(Object.values(sem).every((v) => v === 0)).toBe(true);
  // pessoa mais alta com a mesma medida de busto: no modelo (mais baixo) a medida equivalente é menor
  const alta = influencias(cal, { busto: 96 }, 180);
  expect(alta['measure-bust-circ-decr']).toBeGreaterThan(0);
});
test('ganho de pele: tons claros clareiam a textura, tons escuros escurecem, sempre positivo', () => {
  const g0 = ganhoDePele([247, 226, 201], 0);
  g0.forEach((v) => expect(v).toBeGreaterThan(1));
  const g5 = ganhoDePele([46, 30, 21], 5);
  g5.forEach((v) => { expect(v).toBeGreaterThan(0); expect(v).toBeLessThan(0.2); });
});

describe('pescoço e ombros', () => {
  const cal = { altura_cm: 165, calibracao: { pescoco: [33, 36, 41], ombros: [32, 35, 40] } } as any;
  it('converte as medidas em pesos dos morphs de pescoço e ombros', () => {
    const r = influencias(cal, { pescoco: 33, ombros: 37.4 }, 165);
    expect(r['measure-neck-circ-decr']).toBeCloseTo(1, 5);
    expect(r['measure-shoulder-dist-incr']).toBeCloseTo(0.48, 2);
  });
  it('ignora medidas sem calibração (GLB antigo)', () => {
    const r = influencias({ altura_cm: 165, calibracao: {} } as any, { pescoco: 33 }, 165);
    expect(r['measure-neck-circ-incr']).toBe(0);
  });
});

test('tabela de medidas: interpola, extrapola e respeita o mínimo', () => {
  const w = [-1, 0, 1], cm = [90, 100, 112];
  expect(pesoPelaTabela(w, cm, 100)).toBeCloseTo(0);
  expect(pesoPelaTabela(w, cm, 106)).toBeCloseTo(0.5);
  expect(pesoPelaTabela(w, cm, 95)).toBeCloseTo(-0.5);
  expect(pesoPelaTabela(w, cm, 60, -1)).toBe(-1);
  expect(pesoPelaTabela(w, cm, 300)).toBe(1.7);
});
test('perímetro: cubo de 0,2 m de lado tem 80 cm de fatia; x além do limite é ignorado', () => {
  const pos = new Float32Array([-0.1, 0, -0.1, 0.1, 0, -0.1, 0.1, 0, 0.1, -0.1, 0, 0.1, -0.1, 0.2, -0.1, 0.1, 0.2, -0.1, 0.1, 0.2, 0.1, -0.1, 0.2, 0.1]);
  const idx = [0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
  expect(perimetroNaAltura(pos, idx, 0.1) * 100).toBeCloseTo(80, 1);
  expect(perimetroNaAltura(pos, idx, 0.5)).toBe(0);
});
