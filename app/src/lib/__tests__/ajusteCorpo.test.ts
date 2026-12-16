import { ajustarAoCorpo, compor, medirTronco, roupaPorBaixo, type Rgba } from '../ajusteCorpo';
import type { Mascara } from '../silhueta';

/** Pessoa sintética: cabeça (elipse), pescoço fino, ombros largos, tronco e pernas. 400×800. */
function pessoa(): Mascara {
  const w = 400, h = 800, m = new Uint8Array(w * h);
  const caixa = (x0: number, x1: number, y0: number, y1: number) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m[y * w + x] = 1; };
  for (let y = 20; y < 120; y++) { const d = (y - 70) / 50, meia = Math.round(40 * Math.sqrt(Math.max(0, 1 - d * d))); caixa(200 - meia, 200 + meia, y, y + 1); }
  caixa(185, 215, 120, 150);        // pescoço
  caixa(90, 310, 150, 450);         // ombros + tronco (com braços)
  caixa(140, 260, 450, 520);        // quadril
  caixa(140, 195, 520, 790); caixa(205, 260, 520, 790);
  return { m, w, h };
}
function peca(): Rgba {
  const w = 200, h = 220, px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; px[i] = 200; px[i + 1] = 30; px[i + 2] = 60; px[i + 3] = 255; }
  return { px, w, h };
}

test('mede pescoço e ombros da silhueta', () => {
  const t = medirTronco(pessoa())!;
  expect(t).not.toBeNull();
  expect(t.pescocoY).toBeGreaterThan(115); expect(t.pescocoY).toBeLessThan(150);
  expect(t.ombroY).toBeGreaterThanOrEqual(148); expect(t.ombroY).toBeLessThan(200);
  expect(t.ombroW).toBeGreaterThan(200);
});

test('encaixa: cobre o tronco, não passa do corpo e deixa o rosto livre', () => {
  const k = pessoa();
  const r = ajustarAoCorpo(k, peca())!;
  expect(r.cobertura).toBeGreaterThan(0.9);
  expect(r.excesso).toBeLessThan(0.05);
  let fora = 0, rosto = 0;
  for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) if (r.saida.px[(y * k.w + x) * 4 + 3] > 128) {
    if (!k.m[y * k.w + x]) fora++;
    if (y < 120) rosto++;
  }
  expect(fora).toBeLessThan(k.w * 4); // só a folga de 2 px nas bordas
  expect(rosto).toBe(0);
});

test('sem pessoa ou com fundo não separado devolve null', () => {
  expect(ajustarAoCorpo({ m: new Uint8Array(400 * 800), w: 400, h: 800 }, peca())).toBeNull();
  expect(ajustarAoCorpo({ m: new Uint8Array(400 * 800).fill(1), w: 400, h: 800 }, peca())).toBeNull();
});

test('compor põe a peça sobre a foto', () => {
  const base: Rgba = { px: new Uint8ClampedArray([10, 10, 10, 255, 10, 10, 10, 255]), w: 2, h: 1 };
  const cima: Rgba = { px: new Uint8ClampedArray([200, 0, 0, 255, 0, 0, 0, 0]), w: 2, h: 1 };
  expect(Array.from(compor(base, cima).px)).toEqual([200, 0, 0, 255, 10, 10, 10, 255]);
});

/** Foto sintética da mesma pessoa: rosto cor de pele, blusa vermelha comprida (até 470), calça azul. */
function fotoVestida(k: Mascara): Rgba {
  const px = new Uint8ClampedArray(k.w * k.h * 4);
  for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) {
    const i = y * k.w + x;
    const c = !k.m[i] ? [235, 235, 235] : y < 150 ? [205, 160, 135] : y < 470 ? [190, 20, 30] : [40, 60, 120];
    px.set([c[0], c[1], c[2], 255], i * 4);
  }
  return { px, w: k.w, h: k.h };
}

test('acha a roupa de baixo e a cobre inteira', () => {
  const k = pessoa(), f = fotoVestida(k);
  const t = medirTronco(k)!;
  const { m } = roupaPorBaixo(f, k, t);
  let achou = 0, errou = 0;
  for (let i = 0; i < m.length; i++) {
    const y = Math.floor(i / k.w);
    if (m[i]) { if (y >= 150 && y < 470) achou++; else errou++; }
  }
  expect(achou).toBeGreaterThan(0.9 * 220 * 300);
  expect(errou).toBeLessThan(0.05 * achou);
  // peça curta (cropped): o resto da blusa vermelha precisa sumir
  const r = ajustarAoCorpo(k, peca(), 'cropped', 8, f)!;
  const fim = compor(f, r.saida);
  let vermelho = 0;
  for (let i = 0; i < k.w * k.h; i++) if (fim.px[i * 4] > 170 && fim.px[i * 4 + 1] < 40 && fim.px[i * 4 + 2] < 50) vermelho++;
  expect(vermelho).toBeLessThan(0.01 * 220 * 300);
});
