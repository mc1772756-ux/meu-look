import {
  POSES, avisosDaFoto, gerarMalha, medidas, medirSilhueta, montarCorpo, perimetroElipse, projetar,
  segmentarPessoa, sentidoDoLado, type Pose, type Silhueta,
} from '../corpo';
import { borrar, fotoSintetica, forma } from './sinteticos';

const W = 240, H = 420, ALT = 360;

function silhuetas(): Record<Pose, Silhueta> {
  const r = {} as Record<Pose, Silhueta>;
  for (const p of POSES) {
    const k = segmentarPessoa(borrar(fotoSintetica(p, W, H, ALT), W, H), W, H);
    const s = medirSilhueta(k);
    if (!s) throw new Error('sem silhueta ' + p);
    r[p] = s;
  }
  return r;
}

test('separa a pessoa de parede e chão de cores diferentes', () => {
  const k = segmentarPessoa(fotoSintetica('frente', W, H, ALT), W, H);
  const s = medirSilhueta(k)!;
  expect(Math.abs(s.topo - 30)).toBeLessThanOrEqual(2);
  expect(Math.abs(s.base - (30 + ALT - 1))).toBeLessThanOrEqual(2);
  expect(Math.abs(s.centro - W / 2)).toBeLessThan(2);
  expect(avisosDaFoto(k, s)).toEqual([]);
});

test('foto sem pessoa gera aviso', () => {
  const px = new Uint8ClampedArray(W * H * 4).fill(200);
  const k = segmentarPessoa(px, W, H);
  expect(avisosDaFoto(k, medirSilhueta(k))[0]).toMatch(/Não encontrei/);
});

test('descobre para que lado a pessoa está virada pelos pés', () => {
  const s = silhuetas();
  expect(sentidoDoLado(s.direita, -1)).toBe(1);
  expect(sentidoDoLado(s.esquerda, 1)).toBe(-1);
});

test('corpo 3D tem tronco e duas pernas e medidas próximas das reais', () => {
  const alturaCm = 165;
  const c = montarCorpo(silhuetas(), alturaCm);
  expect(c.aneis.some((a) => a.e.length === 1)).toBe(true);
  expect(c.aneis.some((a) => a.e.length === 2)).toBe(true);
  // medidas esperadas a partir da forma sintética
  const esperado = (a: number, b: number, mx: boolean) => {
    const v: number[] = [];
    for (let t = 1 - b; t <= 1 - a; t += 0.002) { const f = forma(t); v.push(perimetroElipse(f.rx * alturaCm, f.rz * alturaCm)); }
    return mx ? Math.max(...v) : Math.min(...v);
  };
  const m = medidas(c);
  expect(Math.abs(m.busto - esperado(0.69, 0.76, true)) / m.busto).toBeLessThan(0.06);
  expect(Math.abs(m.cintura - esperado(0.59, 0.66, false)) / m.cintura).toBeLessThan(0.06);
  expect(m.quadril).toBeGreaterThan(m.cintura);
  expect(m.busto).toBeGreaterThan(m.cintura);
});

test('malha fechada vira triângulos visíveis ao projetar', () => {
  const c = montarCorpo(silhuetas(), 165);
  const mal = gerarMalha(c, 20);
  expect(mal.tris.length % 3).toBe(0);
  expect(Math.max(...mal.tris)).toBeLessThan(mal.pos.length / 3);
  const frente = projetar(mal, 0, 0, 2, 200, 400);
  const lado = projetar(mal, Math.PI / 2, 0, 2, 200, 400);
  expect(frente.pontos.length).toBeGreaterThan(0);
  expect(frente.pontos.length).toBe(frente.cores.length);
  // aproximadamente metade dos triângulos fica visível
  const tot = mal.tris.length;
  expect(frente.pontos.length / tot).toBeGreaterThan(0.35);
  expect(frente.pontos.length / tot).toBeLessThan(0.65);
  // vista de lado é mais estreita que a de frente
  const largura = (p: { x: number }[]) => Math.max(...p.map((q) => q.x)) - Math.min(...p.map((q) => q.x));
  expect(largura(lado.pontos)).toBeLessThan(largura(frente.pontos));
});

test('vão entre as pernas fica como fundo (não é preenchido)', () => {
  const k = segmentarPessoa(borrar(fotoSintetica('frente', W, H, ALT), W, H), W, H);
  const y = 30 + Math.round(ALT * 0.85);
  expect(k.m[y * W + W / 2]).toBe(0);
});
