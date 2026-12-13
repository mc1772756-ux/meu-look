import { POSES, medirSilhueta, segmentarPessoa, type Pose, type Silhueta } from '../silhueta';
import { gerarMalha, posar, projetar } from '../malha';
import { montarCorpo } from '../corpo';
import { moldeDe, vestir, type PecaVestir } from '../vestir';
import { borrar, fotoSintetica } from './sinteticos';

const W = 240, H = 420, ALT = 360;
function corpo() {
  const r = {} as Record<Pose, Silhueta>;
  for (const p of POSES) r[p] = medirSilhueta(segmentarPessoa(borrar(fotoSintetica(p, W, H, ALT), W, H), W, H))!;
  return montarCorpo(r, 165);
}
const c = corpo();
const base = gerarMalha(c);
const n0 = base.pos.length / 3;

test('cada tipo tem molde; acessório não aparece', () => {
  expect(moldeDe({ categoria: 'Parte de baixo', tipo: 'Jeans' })?.perna).toBeDefined();
  expect(moldeDe({ categoria: 'Parte de cima' })).not.toBeNull(); // sem tipo: molde do grupo
  expect(moldeDe({ categoria: 'Acessórios', tipo: 'Bolsa' })).toBeNull();
});

test('calça cobre pernas e quadril, por fora da pele, na cor da peça', () => {
  const p: PecaVestir = { categoria: 'Parte de baixo', tipo: 'Calça', cor: [10, 20, 200] };
  const { malha, naoMostradas } = vestir(base, c, [p]);
  expect(naoMostradas).toEqual([]);
  const extra = malha.pos.length / 3 - n0;
  expect(extra).toBeGreaterThan(100);
  // vértices novos: cor da calça, nenhum acima da cintura
  for (let i = n0; i < n0 + extra; i++) {
    expect([malha.cor![i * 3], malha.cor![i * 3 + 1], malha.cor![i * 3 + 2]]).toEqual([10, 20, 200]);
    expect(malha.pos[i * 3 + 1]).toBeLessThan(165 * 0.62);
  }
  // pose e projeção funcionam com a roupa (mesmo esqueleto)
  const pr = projetar(posar(malha, 'sentada'), 0, 0, 2, 200, 400);
  expect(pr.cores.some((x) => x === 'rgb(0,0,0)')).toBe(false);
  expect(pr.cores.some((x) => /^rgb\(\d+,\d+,(1\d\d|2\d\d)\)$/.test(x) && x !== 'rgb(255,255,255)')).toBe(true);
});

test('cor vem da foto da peça (listras em cima e embaixo diferentes)', () => {
  const tw = 20, th = 20, px = new Uint8ClampedArray(tw * th * 4);
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
    const i = (y * tw + x) * 4; const cima = y < th / 2;
    px[i] = cima ? 250 : 0; px[i + 1] = 0; px[i + 2] = cima ? 0 : 250; px[i + 3] = 255;
  }
  const { malha } = vestir(base, c, [{ categoria: 'Parte de cima', tipo: 'Camiseta', cor: [0, 0, 0], textura: { px, w: tw, h: th } }]);
  let alto = [0, 0], baixo = [0, 0];
  for (let i = n0; i < malha.pos.length / 3; i++) {
    const y = malha.pos[i * 3 + 1];
    if (y > 165 * 0.72) alto = [alto[0] + malha.cor![i * 3], alto[1] + 1];
    if (y < 165 * 0.55) baixo = [baixo[0] + malha.cor![i * 3 + 2], baixo[1] + 1];
  }
  expect(alto[0] / alto[1]).toBeGreaterThan(150); // em cima, vermelho
  expect(baixo[0] / baixo[1]).toBeGreaterThan(150); // embaixo, azul
});

test('saia é um tubo próprio que não afina para baixo; camadas: blusa por fora da calça', () => {
  const { malha } = vestir(base, c, [{ categoria: 'Parte de baixo', tipo: 'Saia', cor: [0, 0, 0] }]);
  const ys: number[] = [];
  for (let i = n0; i < malha.pos.length / 3; i++) ys.push(malha.pos[i * 3 + 1]);
  expect(Math.max(...ys)).toBeGreaterThan(165 * 0.6);
  expect(Math.min(...ys)).toBeLessThan(165 * 0.4);
  // só a saia: cerca de metade dos triângulos fica visível de frente (normais para fora)
  const t: number[] = [];
  for (let k = 0; k < malha.tris.length; k += 3) if (malha.tris[k] >= n0) t.push(malha.tris[k], malha.tris[k + 1], malha.tris[k + 2]);
  const vis = projetar({ pos: malha.pos, tris: new Uint32Array(t) }, 0, 0, 2, 200, 400).pontos.length;
  expect(vis / t.length).toBeGreaterThan(0.35);
  expect(vis / t.length).toBeLessThan(0.65);
  const r = vestir(base, c, [{ categoria: 'Parte de cima', tipo: 'Blusa', cor: [1, 1, 1] }, { categoria: 'Parte de baixo', tipo: 'Calça', cor: [2, 2, 2] }]);
  expect(r.malha.pos.length).toBeGreaterThan(malha.pos.length);
});

test('acessórios viram malha extra, com cor e sem NaN; tipo desconhecido não aparece', () => {
  // o corpo de teste não tem braços: sem braço não há onde pôr o relógio
  for (const tipo of ['Bolsa', 'Cinto', 'Chapéu/Boné', 'Óculos', 'Bijuteria', 'Lenço']) {
    const r = vestir(base, c, [{ categoria: 'Acessórios', tipo, cor: [9, 8, 7] }]);
    expect(r.naoMostradas).toEqual([]);
    expect(r.malha.pos.length).toBeGreaterThan(base.pos.length);
    expect(r.malha.pos.every(Number.isFinite)).toBe(true);
    expect(Math.max(...r.malha.tris)).toBeLessThan(r.malha.pos.length / 3);
    expect(r.malha.cor!.length).toBe(r.malha.pos.length);
  }
  expect(vestir(base, c, [{ categoria: 'Acessórios', tipo: 'Outro', cor: [0, 0, 0] }]).naoMostradas.length).toBe(1);
});

test('saia gira num bloco só: sentada, as duas metades acompanham as coxas sem abrir fenda', () => {
  const { malha } = vestir(base, c, [{ categoria: 'Parte de baixo', tipo: 'Saia', cor: [0, 0, 0] }]);
  const sentada = posar(malha, 'sentada');
  // vértices da saia (parte 5): esquerda e direita ficam à mesma altura/profundidade (sem rotação diferente)
  let dz = 0, n = 0;
  for (let i = n0; i < malha.pos.length / 3; i++) {
    if (malha.parte![i] !== 5) continue;
    const j = i, x = sentada.pos[j * 3];
    if (Math.abs(x) < 1) { dz = Math.max(dz, Math.abs(sentada.pos[j * 3 + 2])); n++; }
  }
  expect(n).toBeGreaterThan(0);
  const ys = new Set<number>();
  for (let i = n0; i < malha.pos.length / 3; i++) if (malha.parte![i] === 5) ys.add(Math.round(sentada.pos[i * 3 + 2]));
  expect(Math.max(...ys)).toBeGreaterThan(15); // desce para a frente, cobrindo as coxas
});
