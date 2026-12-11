// Casca fina sobre uma malha: copia os triângulos onde campo(i) >= 0 (cortando limpo no campo = 0),
// afastada pela normal. Usada por roupas, cabelo e roupa íntima do avatar.
export type Saida = { pos: number[]; tris: number[]; parte: number[]; cor: number[]; peso: number[]; mat: number[] };
type Base = { pos: Float32Array; tris: Uint32Array; parte?: Uint8Array; peso?: Float32Array };

export function cascar(
  base: Base, N: Float32Array, campo: (i: number) => number, grosso: (i: number) => number,
  cor: (x: number, y: number, z: number) => number[], s: Saida, mat = 2,
) {
  const nv = base.pos.length / 3;
  const f = Float32Array.from({ length: nv }, (_, i) => campo(i));
  const mapa = new Map<number, number>();
  const pt = (i: number) => base.parte?.[i] ?? 0, pe = (i: number) => base.peso?.[i] ?? 1;
  const nova = (x: number, y: number, z: number, pa: number, w: number) => {
    const n = s.pos.length / 3;
    s.pos.push(x, y, z); s.parte.push(pa); s.cor.push(...cor(x, y, z).map(Math.round)); s.peso.push(w); s.mat.push(mat);
    return n;
  };
  const vert = (i: number) => {
    let n = mapa.get(i);
    if (n === undefined) {
      const g = grosso(i);
      n = nova(base.pos[i * 3] + N[i * 3] * g, base.pos[i * 3 + 1] + N[i * 3 + 1] * g, base.pos[i * 3 + 2] + N[i * 3 + 2] * g, pt(i), pe(i));
      mapa.set(i, n);
    }
    return n;
  };
  const arestas = new Map<number, number>();
  const corte = (a: number, b: number) => { // a dentro, b fora
    const k = a * nv + b;
    let n = arestas.get(k);
    if (n === undefined) {
      const t = f[a] / (f[a] - f[b]), ga = grosso(a), gb = grosso(b);
      const p = (c: number) => base.pos[a * 3 + c] + N[a * 3 + c] * ga + (base.pos[b * 3 + c] + N[b * 3 + c] * gb - base.pos[a * 3 + c] - N[a * 3 + c] * ga) * t;
      n = nova(p(0), p(1), p(2), pt(a), pe(a));
      arestas.set(k, n);
    }
    return n;
  };
  for (let t = 0; t < base.tris.length; t += 3) {
    const v = [base.tris[t], base.tris[t + 1], base.tris[t + 2]];
    const dentro = v.filter((i) => f[i] >= 0).length;
    if (dentro === 0) continue;
    if (dentro === 3) { s.tris.push(vert(v[0]), vert(v[1]), vert(v[2])); continue; }
    const poly: number[] = [];
    for (let k = 0; k < 3; k++) {
      const a = v[k], b = v[(k + 1) % 3];
      if (f[a] >= 0) poly.push(vert(a));
      if ((f[a] >= 0) !== (f[b] >= 0)) poly.push(f[a] >= 0 ? corte(a, b) : corte(b, a));
    }
    for (let k = 1; k + 1 < poly.length; k++) s.tris.push(poly[0], poly[k], poly[k + 1]);
  }
}
