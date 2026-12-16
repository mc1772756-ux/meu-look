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

import { removerFundoComIA } from '../recorte';
test('recorte por cor falhou (nada some): usa a máscara da IA', () => {
  const w = 20, h = 20, px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) px.set([(i * 37) % 256, (i * 91) % 256, (i * 53) % 256, 255], i * 4);
  const ia = new Uint8Array(w * h); for (let y = 5; y < 15; y++) for (let x = 5; x < 15; x++) ia[y * w + x] = 1;
  const o = removerFundoComIA(px, w, h, 1, ia);
  expect(o[(10 * w + 10) * 4 + 3]).toBe(255);
  expect(o[3 * 4 + 3]).toBe(0);
  expect(removerFundoComIA(px, w, h, 1, null)[3]).toBe(255);
});
