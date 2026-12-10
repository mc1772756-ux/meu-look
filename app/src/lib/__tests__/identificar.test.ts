import { coresDaPeca, identificarPeca } from '../identificar';

type RGB = [number, number, number];
/** Foto w×h com fundo transparente e a peça onde `dentro` for verdadeiro. */
function peca(w: number, h: number, dentro: (x: number, y: number) => boolean, c: RGB | ((x: number, y: number) => RGB) = [200, 40, 40]) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!dentro(x, y)) continue;
    const i = (y * w + x) * 4, k = typeof c === 'function' ? c(x, y) : c;
    px[i] = k[0]; px[i + 1] = k[1]; px[i + 2] = k[2]; px[i + 3] = 255;
  }
  return px;
}
const id = (w: number, h: number, f: (x: number, y: number) => boolean, c?: RGB) => identificarPeca(peca(w, h, f, c), w, h);

test('camiseta (corpo com mangas abertas) vira Parte de cima', () => {
  const r = id(200, 200, (x, y) => (y >= 20 && y < 180 && x >= 50 && x < 150) || (y >= 20 && y < 80 && x >= 10 && x < 190));
  expect(r?.grupo).toBe('Parte de cima');
  expect(r?.tipo).toBe('Camiseta');
});

test('calça (duas pernas compridas) vira Parte de baixo', () => {
  const r = id(120, 260, (x, y) => y >= 10 && y < 250 && x >= 10 && x < 110 && !(y > 90 && x >= 55 && x < 65));
  expect(r).toMatchObject({ grupo: 'Parte de baixo', tipo: 'Calça', confianca: 'alta' });
});

test('calça azul-jeans vira Jeans', () => {
  const r = id(120, 260, (x, y) => y >= 10 && y < 250 && x >= 10 && x < 110 && !(y > 90 && x >= 55 && x < 65), [92, 123, 166]);
  expect(r?.tipo).toBe('Jeans');
});

test('shorts (pernas curtas) vira Shorts', () => {
  const r = id(160, 130, (x, y) => y >= 10 && y < 120 && x >= 10 && x < 150 && !(y > 60 && x >= 72 && x < 88));
  expect(r?.tipo).toBe('Shorts');
});

test('vestido (comprido, abrindo para baixo) vira Peça inteira', () => {
  const r = id(200, 300, (x, y) => { const meia = 30 + (y / 300) * 65; return y >= 5 && y < 295 && Math.abs(x - 100) < meia; });
  expect(r).toMatchObject({ grupo: 'Peça inteira', tipo: 'Vestido' });
});

test('saia (curta, abrindo para baixo) vira Saia', () => {
  const r = id(220, 160, (x, y) => { const meia = 45 + (y / 160) * 60; return y >= 5 && y < 155 && Math.abs(x - 110) < meia; });
  expect(r).toMatchObject({ grupo: 'Parte de baixo', tipo: 'Saia' });
});

test('regata (alças em cima, peça curta) vira Regata', () => {
  const r = id(180, 180, (x, y) => (y >= 40 && y < 175 && x >= 20 && x < 160) || (y >= 5 && y < 40 && ((x >= 35 && x < 55) || (x >= 125 && x < 145))));
  expect(r).toMatchObject({ grupo: 'Parte de cima', tipo: 'Regata' });
});

test('par de tênis (duas partes lado a lado) vira Calçados', () => {
  const r = id(240, 110, (x, y) => y >= 30 && y < 90 && ((x >= 10 && x < 110) || (x >= 130 && x < 230)));
  expect(r?.grupo).toBe('Calçados');
});

test('forma sem pistas (retângulo) não sugere nada', () => {
  expect(id(150, 150, (x, y) => x >= 20 && x < 130 && y >= 20 && y < 130)).toBeNull();
});

test('foto sem recorte (tudo visível) não sugere nada', () => {
  expect(id(100, 100, () => true)).toBeNull();
});

test('foto vazia não sugere nada', () => {
  expect(id(50, 50, () => false)).toBeNull();
});

test('cores: preto dominante com detalhe branco', () => {
  const w = 100, h = 100;
  const px = peca(w, h, () => true, (x) => (x < 70 ? [20, 20, 20] : [250, 250, 250]));
  expect(coresDaPeca(px, w, h)).toEqual(['Preto', 'Branco']);
});

test('cores: muitas cores misturadas viram Estampado', () => {
  const w = 100, h = 100;
  const pal: RGB[] = [[200, 30, 30], [30, 160, 60], [250, 220, 50], [30, 120, 230], [140, 40, 160]];
  const px = peca(w, h, () => true, (x, y) => pal[(Math.floor(x / 10) + Math.floor(y / 10)) % 5]);
  expect(coresDaPeca(px, w, h)).toEqual(['Estampado']);
});
