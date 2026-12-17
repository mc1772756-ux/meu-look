import { aplicarPreencher, prepararPreencher } from '../preencherIA';
import { H_ROUPA, W_ROUPA } from '../roupaIA';

test('buraco vira máscara e a saída da rede entra só nos buracos', () => {
  const w = 80, h = 112, px = new Uint8ClampedArray(w * h * 4).fill(255);
  const bur = new Uint8Array(w * h); for (let y = 40; y < 70; y++) for (let x = 20; x < 60; x++) bur[y * w + x] = 1;
  const t = prepararPreencher(px, w, h, bur), n = W_ROUPA * H_ROUPA;
  expect(t.length).toBe(4 * n);
  expect(t[3 * n + 110 * W_ROUPA + 80]).toBe(1); // dentro do buraco
  expect(t[3 * n + 5 * W_ROUPA + 5]).toBe(0);
  const saida = new Float32Array(3 * n).fill(0); // rede devolve preto
  const o = aplicarPreencher(px, w, h, bur, saida);
  expect(o[(55 * w + 40) * 4]).toBe(0);
  expect(o[(5 * w + 5) * 4]).toBe(255);
  expect(H_ROUPA).toBe(224);
});
