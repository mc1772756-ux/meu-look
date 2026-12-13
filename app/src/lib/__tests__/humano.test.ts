import { gerarMalhaHumana } from '../humano';
import { posar, POSES_AVATAR, projetar } from '../malha';
import { type Corpo } from '../corpo';
import { vestir } from '../vestir';

/** Corpo sintético com anéis elípticos (tronco, cabeça e duas pernas), sem fotos. */
function corpoSint(A = 165, largura = 1): Corpo {
  const tr = [[0.995, 0.5, 0.5], [0.97, 4.2, 7], [0.93, 6.2, 8.5], [0.85, 5.4, 6.2], [0.82, 15, 5.5], [0.72, 15, 10], [0.62, 12 * largura, 8 * largura], [0.52, 17 * largura, 11 * largura]];
  const pe = [[0.5, 8, 8.4], [0.4, 7, 7.2], [0.29, 5, 5.3], [0.1, 3.2, 3.5], [0.03, 3, 3.4]];
  return {
    alturaCm: A,
    aneis: [
      ...tr.map(([f, rx, rz]) => ({ y: f * A, e: [{ cx: 0, cz: 1, rx, rz }] })),
      ...pe.map(([f, rx, rz]) => ({ y: f * A, e: [{ cx: -8 * largura - (0.5 - f) * 3, cz: 0, rx, rz }, { cx: 8 * largura + (0.5 - f) * 3, cz: 0, rx, rz }] })),
    ].sort((a, b) => a.y - b.y),
  };
}
const alt = (p: Float32Array) => { let a = Infinity, b = -Infinity; for (let i = 1; i < p.length; i += 3) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); } return [a, b]; };

test('malha humana: altura, pés no chão e tamanho razoável', () => {
  for (const A of [150, 165, 180]) {
    const m = gerarMalhaHumana(corpoSint(A));
    const [mn, mx] = alt(m.pos);
    expect(mn).toBeCloseTo(0, 0);
    expect(mx).toBeGreaterThan(A * 0.99); // cabelo pode passar um pouco
    expect(mx).toBeLessThan(A * 1.05);
    expect(m.tris.length / 3).toBeLessThan(30000);
    expect(m.parte!.length).toBe(m.pos.length / 3);
    expect(m.cor!.length).toBe(m.pos.length);
    expect(m.peso!.length).toBe(m.parte!.length);
    expect(Array.from(m.pos).every(Number.isFinite)).toBe(true);
  }
});

test('mais largura nas medidas deixa o corpo mais largo (biotipos) e o tom de pele muda a cor', () => {
  const larg = (m: ReturnType<typeof gerarMalhaHumana>) => { let a = Infinity, b = -Infinity; for (let i = 0; i < m.parte!.length; i++) if (m.parte![i] === 0 && Math.abs(m.pos[i * 3 + 1] - 0.55 * 165) < 3) { a = Math.min(a, m.pos[i * 3]); b = Math.max(b, m.pos[i * 3]); } return b - a; };
  const fino = gerarMalhaHumana(corpoSint(165, 0.85)), largo = gerarMalhaHumana(corpoSint(165, 1.25));
  expect(larg(largo)).toBeGreaterThan(larg(fino) * 1.15);
  const clara = gerarMalhaHumana(corpoSint(), { pele: [246, 214, 190], roupaIntima: false }), escura = gerarMalhaHumana(corpoSint(), { pele: [96, 64, 48], roupaIntima: false });
  const media = (m: ReturnType<typeof gerarMalhaHumana>) => { let s = 0; for (let i = 0; i < 300; i++) s += m.cor![i * 3]; return s; };
  expect(media(clara)).toBeGreaterThan(media(escura) + 300 * 40);
});

test('pernas simétricas e roupa íntima opcional', () => {
  const m = gerarMalhaHumana(corpoSint());
  const ext = (p: number) => { let a = Infinity, b = -Infinity; for (let i = 0; i < m.parte!.length; i++) if (m.parte![i] === p && Math.abs(m.pos[i * 3 + 1] - 60) < 2) { a = Math.min(a, m.pos[i * 3]); b = Math.max(b, m.pos[i * 3]); } return [a, b]; };
  const [a1, b1] = ext(1), [a2, b2] = ext(2);
  expect(Math.abs(b1 - a1 - (b2 - a2))).toBeLessThan(2.5);
  expect(gerarMalhaHumana(corpoSint(), { roupaIntima: false }).tris.length).toBeLessThan(m.tris.length);
});

test('poses, roupas e projeção funcionam na malha humana', () => {
  const c = corpoSint(), base = gerarMalhaHumana(c);
  expect(base.esqueleto!.pernas.length).toBe(2);
  expect(base.esqueleto!.bracos.every(Boolean)).toBe(true);
  for (const pose of POSES_AVATAR) {
    const p = posar(base, pose);
    expect(Array.from(p.pos).every(Number.isFinite)).toBe(true);
    expect(alt(p.pos)[0]).toBeCloseTo(0, 5);
  }
  const v = vestir(base, c, [{ categoria: 'Parte de cima', tipo: 'Camiseta', cor: [200, 30, 30] }, { categoria: 'Parte de baixo', tipo: 'Jeans', cor: [40, 60, 120] }]).malha;
  expect(v.tris.length).toBeGreaterThan(0);
  expect(v.tris.length).toBeLessThan(base.tris.length + 60000); // triângulos cobertos saem do corpo
  expect(v.peso!.length).toBe(v.parte!.length);
  const { pontos } = projetar(posar(v, 'sentada'), 0.5, 0.1, 2, 100, 400);
  expect(pontos.length).toBeGreaterThan(0);
  expect(pontos.length % 3).toBe(0);
});
