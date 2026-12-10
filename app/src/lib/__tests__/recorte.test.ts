import { removerFundo, aparar, corDoFundo, suavizarBorda } from '../recorte';

type RGB = [number, number, number];
function imagem(w: number, h: number, cor: (x: number, y: number) => RGB) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; const c = cor(x, y);
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
  }
  return px;
}
const alfa = (px: Uint8ClampedArray, w: number, x: number, y: number) => px[(y * w + x) * 4 + 3];
const BRANCO: RGB = [250, 250, 250], AZUL: RGB = [20, 40, 160];

test('fundo branco vira transparente e a peça central fica', () => {
  const px = imagem(10, 10, (x, y) => (x >= 3 && x <= 6 && y >= 3 && y <= 6 ? AZUL : BRANCO));
  const out = removerFundo(px, 10, 10);
  expect(alfa(out, 10, 0, 0)).toBe(0);
  expect(alfa(out, 10, 9, 9)).toBe(0);
  expect(alfa(out, 10, 4, 4)).toBe(255);
});

test('buraco interno da cor do fundo, sem ligação com a borda, é preservado', () => {
  const px = imagem(9, 9, (x, y) => {
    if (x === 4 && y === 4) return BRANCO;
    return x >= 2 && x <= 6 && y >= 2 && y <= 6 ? AZUL : BRANCO;
  });
  const out = removerFundo(px, 9, 9);
  expect(alfa(out, 9, 4, 4)).toBe(255);
  expect(alfa(out, 9, 0, 4)).toBe(0);
});

test('tolerância controla fundo com variação de cor', () => {
  const px = imagem(8, 8, (x, y) => (x >= 3 && x <= 4 && y >= 3 && y <= 4 ? AZUL : (x + y) % 2 ? [250, 250, 250] : [225, 225, 225]));
  expect(alfa(removerFundo(px, 8, 8, 0), 8, 0, 0)).toBe(255); // 225 ≠ mediana 250: fica
  const out = removerFundo(px, 8, 8, 18);
  expect(alfa(out, 8, 1, 0)).toBe(0);
  expect(alfa(out, 8, 0, 0)).toBe(0);
  expect(alfa(out, 8, 3, 3)).toBe(255);
});

test('cor do fundo é a mediana da borda', () => {
  const px = imagem(5, 5, (x, y) => (x === 0 && y === 0 ? [0, 0, 0] : BRANCO));
  expect(corDoFundo(px, 5, 5)).toEqual(BRANCO);
});

test('aparar recorta ao redor do que é visível e devolve null se vazio', () => {
  const px = imagem(10, 10, (x, y) => (x >= 3 && x <= 6 && y >= 2 && y <= 7 ? AZUL : BRANCO));
  const r = aparar(removerFundo(px, 10, 10), 10, 10)!;
  expect([r.w, r.h]).toEqual([4, 6]);
  expect(aparar(removerFundo(imagem(4, 4, () => BRANCO), 4, 4), 4, 4)).toBeNull();
});

test('suavizarBorda reduz o alfa só na borda da peça', () => {
  const px = imagem(7, 7, (x, y) => (x >= 2 && x <= 4 && y >= 2 && y <= 4 ? AZUL : BRANCO));
  const out = suavizarBorda(removerFundo(px, 7, 7), 7, 7);
  expect(alfa(out, 7, 2, 2)).toBeLessThan(255);
  expect(alfa(out, 7, 3, 3)).toBe(255);
});
