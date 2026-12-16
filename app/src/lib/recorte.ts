/**
 * Remoção de fundo por preenchimento a partir das bordas.
 *
 * A cor de fundo é estimada pela mediana dos pixels da borda. Todo pixel ligado
 * à borda (vizinhança 4) cuja cor esteja a até `tolerancia` (0–100) dessa cor vira
 * transparente. Áreas internas da peça com a mesma cor, mas sem ligação com a
 * borda, são preservadas.
 */

export type Pixels = Uint8ClampedArray | Uint8Array;

function mediana(v: number[]): number {
  const s = [...v].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
}

/** Cor de fundo estimada (RGB) pela mediana da borda. */
export function corDoFundo(px: Pixels, w: number, h: number): [number, number, number] {
  const r: number[] = [], g: number[] = [], b: number[] = [];
  const add = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    r.push(px[i]); g.push(px[i + 1]); b.push(px[i + 2]);
  };
  for (let x = 0; x < w; x++) { add(x, 0); add(x, h - 1); }
  for (let y = 1; y < h - 1; y++) { add(0, y); add(w - 1, y); }
  return [mediana(r), mediana(g), mediana(b)];
}

/** Distância de cor normalizada 0–100. */
function distancia(px: Pixels, i: number, c: [number, number, number]): number {
  const dr = px[i] - c[0], dg = px[i + 1] - c[1], db = px[i + 2] - c[2];
  return (Math.sqrt(dr * dr + dg * dg + db * db) / 441.673) * 100;
}

/** Retorna uma cópia RGBA com alfa 0 no fundo. */
export function removerFundo(px: Pixels, w: number, h: number, tolerancia = 18): Uint8ClampedArray {
  const out = new Uint8ClampedArray(px);
  if (w === 0 || h === 0) return out;
  const fundo = corDoFundo(px, w, h);
  const visto = new Uint8Array(w * h);
  const fila = new Int32Array(w * h);
  let ini = 0, fim = 0;
  const tentar = (p: number) => {
    if (visto[p]) return;
    visto[p] = 1;
    if (px[p * 4 + 3] === 0 || distancia(px, p * 4, fundo) <= tolerancia) fila[fim++] = p;
  };
  for (let x = 0; x < w; x++) { tentar(x); tentar((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { tentar(y * w); tentar(y * w + w - 1); }
  while (ini < fim) {
    const p = fila[ini++];
    out[p * 4 + 3] = 0;
    const x = p % w, y = (p - x) / w;
    if (x > 0) tentar(p - 1);
    if (x < w - 1) tentar(p + 1);
    if (y > 0) tentar(p - w);
    if (y < h - 1) tentar(p + w);
  }
  return out;
}

/** Suaviza a borda: pixel opaco vizinho de transparente fica semitransparente. */
export function suavizarBorda(px: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(px);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4 + 3;
      if (px[i] === 0) continue;
      let transp = 0;
      if (x > 0 && px[i - 4] === 0) transp++;
      if (x < w - 1 && px[i + 4] === 0) transp++;
      if (y > 0 && px[i - w * 4] === 0) transp++;
      if (y < h - 1 && px[i + w * 4] === 0) transp++;
      if (transp) out[i] = Math.round(px[i] * (1 - transp / 6));
    }
  }
  return out;
}

/** Recorta para o retângulo dos pixels visíveis. Retorna null se nada sobrou. */
export function aparar(px: Uint8ClampedArray, w: number, h: number):
  { px: Uint8ClampedArray; w: number; h: number } | null {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (px[(y * w + x) * 4 + 3] > 0) {
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  const nw = x1 - x0 + 1, nh = y1 - y0 + 1;
  const out = new Uint8ClampedArray(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    out.set(px.subarray(((y + y0) * w + x0) * 4, ((y + y0) * w + x1 + 1) * 4), y * nw * 4);
  }
  return { px: out, w: nw, h: nh };
}

/**
 * Recorte por cor com reforço da IA: se o corte por cor falha (quase nada some, ou some quase tudo),
 * usa a máscara da rede de roupa (lib/roupaIA). Com o corte por cor bom, ele vale como sempre.
 * `ia`: máscara 0/1 do tamanho da foto, ou null quando a IA não está disponível.
 */
export function removerFundoComIA(px: Pixels, w: number, h: number, tolerancia: number, ia: Uint8Array | null): Uint8ClampedArray {
  const cor = removerFundo(px, w, h, tolerancia);
  if (!ia || ia.length !== w * h) return cor;
  let cheio = 0, nia = 0;
  for (let i = 0; i < w * h; i++) { if (cor[i * 4 + 3] > 0) cheio++; nia += ia[i]; }
  const f = cheio / (w * h), fia = nia / (w * h);
  const falhou = f > 0.92 || f < 0.04;
  if (!falhou || fia < 0.05 || fia > 0.9) return cor;
  const out = new Uint8ClampedArray(px);
  for (let i = 0; i < w * h; i++) if (!ia[i]) out[i * 4 + 3] = 0;
  return out;
}
