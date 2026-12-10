import { TIPOS } from '../guardaRoupa';
import { LADO, classificar, lerRotulos, preparar } from '../reconhecer';
import arquivo from '../../../public/modelos/rotulos-siglip.json';

describe('preparar', () => {
  it('reduz para 224×224 e normaliza cada canal para [-1, 1]', () => {
    const w = 500, h = 300, px = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) { px[i * 4] = 255; px[i * 4 + 1] = 0; px[i * 4 + 2] = 127.5; px[i * 4 + 3] = 255; }
    const x = preparar(px, w, h), n = LADO * LADO;
    expect(x.length).toBe(3 * n);
    expect(x[0]).toBeCloseTo(1); expect(x[n]).toBeCloseTo(-1); expect(x[2 * n + n - 1]).toBeCloseTo(0, 1);
  });
  it('funciona com foto menor que 224 px', () => {
    const px = new Uint8ClampedArray(10 * 10 * 4).fill(255);
    const x = preparar(px, 10, 10);
    expect(x.reduce((m, v) => Math.min(m, v), 9)).toBeCloseTo(1);
  });
});

describe('rótulos', () => {
  const r = lerRotulos(arquivo);
  it('têm um vetor para cada tipo de peça do app', () => {
    const doApp = Object.entries(TIPOS).flatMap(([g, ts]) => ts.map((t) => `${g}/${t}`)).sort();
    expect(r.tipos.map((t) => `${t.grupo}/${t.tipo}`).sort()).toEqual(doApp);
    expect(r.vetores.length).toBe(r.dim * r.tipos.length);
  });
  it('classifica pelo vetor mais parecido e dá alternativas', () => {
    const i = r.tipos.findIndex((t) => t.tipo === 'Saia');
    const e = Array.from(r.vetores.subarray(i * r.dim, (i + 1) * r.dim), (v) => v * 3);
    const p = classificar(e, r)!;
    expect(p).toMatchObject({ grupo: 'Parte de baixo', tipo: 'Saia', confianca: 'alta' });
    expect(p.alternativas).toHaveLength(2);
    expect(p.alternativas.map((a) => a.tipo)).not.toContain('Saia');
  });
  it('recusa vetor de tamanho errado ou vazio', () => {
    expect(classificar([1, 2, 3], r)).toBeNull();
    expect(classificar(new Array(r.dim).fill(0), r)).toBeNull();
  });
  it('recusa arquivo corrompido', () => {
    expect(() => lerRotulos({ ...arquivo, dim: 10 })).toThrow();
  });
});
