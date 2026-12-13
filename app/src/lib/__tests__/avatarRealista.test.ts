import { ganhoDePele, influencias, pesoParaMedida, type Calibracao } from '../avatarRealista';

const cal: Calibracao = { altura_cm: 165, calibracao: { busto: [87, 96, 111], cintura: [56, 66, 75], quadril: [92, 101, 119] } };

test('peso do morph: 0 na medida base, ±1 nas pontas, extrapola e limita', () => {
  expect(pesoParaMedida([87, 96, 111], 96)).toBeCloseTo(0);
  expect(pesoParaMedida([87, 96, 111], 111)).toBeCloseTo(1);
  expect(pesoParaMedida([87, 96, 111], 87)).toBeCloseTo(-1);
  expect(pesoParaMedida([56, 66, 75], 79.5)).toBeCloseTo(1.5);
  expect(pesoParaMedida([56, 66, 75], 500)).toBe(1.5);
  expect(pesoParaMedida([56, 66, 75], 10)).toBe(-1.5);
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
test('ganho de pele: tom I não muda a textura, tons escuros escurecem, tudo em [0,1]', () => {
  const g0 = ganhoDePele([247, 226, 201], 0);
  g0.forEach((v) => expect(v).toBeCloseTo(1));
  const g5 = ganhoDePele([46, 30, 21], 5);
  g5.forEach((v) => { expect(v).toBeGreaterThan(0); expect(v).toBeLessThan(0.2); });
});
