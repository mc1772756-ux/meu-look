import { H_ROUPA, W_ROUPA, lerRoupa, prepararRoupa } from '../roupaIA';

test('prepara a foto em NCHW 0..1 e lê a classe 1 como roupa', () => {
  const px = new Uint8ClampedArray(40 * 56 * 4).fill(255);
  const t = prepararRoupa(px, 40, 56);
  expect(t.length).toBe(3 * W_ROUPA * H_ROUPA);
  expect(t[0]).toBe(1);
  const n = W_ROUPA * H_ROUPA, lg = new Float32Array(3 * n);
  lg.fill(0, 0, n); lg.fill(2, n, 2 * n); // classe 1 vence em todo lugar
  const m = lerRoupa(lg, 40, 56);
  expect(m.every((v) => v === 1)).toBe(true);
});
