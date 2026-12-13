import { ART, angulosDaPose, calcularPesos, deformar, fatorMembros, doCorpo } from '../poseAvatar';

const ponto = (p: number[]) => new Float32Array(p);
test('em T: o punho fica na altura do ombro e a mão fora do corpo', () => {
  const rep = ponto([...ART.punho]);
  const o = deformar(rep, calcularPesos(rep), angulosDaPose('em T'), false);
  expect(o[1]).toBeGreaterThan(1.15);
  expect(o[0]).toBeGreaterThan(0.5);
});
test('lado esquerdo espelha o direito', () => {
  const r = ponto([...ART.punho, -ART.punho[0], ART.punho[1], ART.punho[2]]);
  const o = deformar(r, calcularPesos(r), angulosDaPose('andando'), false);
  expect(o[1]).not.toBeCloseTo(o[4]); // braços balançam em sentidos opostos
  const t = deformar(r, calcularPesos(r), angulosDaPose('em T'), false);
  expect(t[0]).toBeCloseTo(-t[3], 3); expect(t[1]).toBeCloseTo(t[4], 3);
});
test('sentada: tornozelo vai à frente do quadril na altura do joelho e a perna desce', () => {
  const r = ponto([...ART.tornozelo]);
  const o = deformar(r, calcularPesos(r), angulosDaPose('sentada'), false);
  expect(o[2]).toBeGreaterThan(ART.quadril[2] + 0.2); // z à frente
  expect(o[1]).toBeLessThan(ART.quadril[1] - 0.2);
});
test('tronco e cabeça não se mexem em nenhuma pose', () => {
  const r = ponto([0, 1.1, 0.05, 0, 1.5, 0.1]);
  for (const p of ['em pé', 'em T', 'sentada', 'andando', 'fotos'] as const) {
    const o = deformar(r, calcularPesos(r), angulosDaPose(p), false);
    expect(Array.from(o)).toEqual(Array.from(r));
  }
});
test('membros: IMC alto engrossa, baixo afina, sem peso é médio; limites', () => {
  expect(fatorMembros(90, 165).perna).toBeGreaterThan(fatorMembros(50, 165).perna);
  const m = fatorMembros(undefined, undefined); expect(m.braco).toBeCloseTo(1, 1); expect(fatorMembros(300, 100).braco).toBeLessThanOrEqual(1.12);
});
test('doCorpo: ângulo do braço pelas fotos e sem dados vazio', () => {
  expect(doCorpo({ alturaCm: 165, aneis: [] })).toEqual({});
  const r = doCorpo({ alturaCm: 165, aneis: [], bracos: [[{ y: 140, e: [{ cx: 20 }] }, { y: 100, e: [{ cx: 40 }] }], [{ y: 140, e: [{ cx: -20 }] }, { y: 100, e: [{ cx: -30 }] }]] });
  expect(r.aberturaBraco![0]).toBeCloseTo(Math.atan2(20, 40));
});
