import { POSES, avisosDaFoto, medirSilhueta, segmentarPessoa, type Pose, type Silhueta } from '../silhueta';
import { POSES_AVATAR, posar, gerarMalha, projetar } from '../malha';
import { medidas, volumeEsperadoLitros, volumeLitros, montarCorpo, perimetroElipse, sentidoDoLado } from '../corpo';
import { borrar, fotoSintetica, forma } from './sinteticos';

const W = 240, H = 420, ALT = 360;

function silhuetas(): Record<Pose, Silhueta> {
  const r = {} as Record<Pose, Silhueta>;
  for (const p of POSES) {
    const k = segmentarPessoa(borrar(fotoSintetica(p, W, H, ALT), W, H), W, H);
    const s = medirSilhueta(k);
    if (!s) throw new Error('sem silhueta ' + p);
    r[p] = s;
  }
  return r;
}

test('separa a pessoa de parede e chão de cores diferentes', () => {
  const k = segmentarPessoa(fotoSintetica('frente', W, H, ALT), W, H);
  const s = medirSilhueta(k)!;
  expect(Math.abs(s.topo - 30)).toBeLessThanOrEqual(2);
  expect(Math.abs(s.base - (30 + ALT - 1))).toBeLessThanOrEqual(2);
  expect(Math.abs(s.centro - W / 2)).toBeLessThan(2);
  expect(avisosDaFoto(k, s)).toEqual([]);
});

test('foto sem pessoa gera aviso', () => {
  const px = new Uint8ClampedArray(W * H * 4).fill(200);
  const k = segmentarPessoa(px, W, H);
  expect(avisosDaFoto(k, medirSilhueta(k))[0]).toMatch(/Não encontrei/);
});

test('descobre para que lado a pessoa está virada pelos pés', () => {
  const s = silhuetas();
  expect(sentidoDoLado(s.direita, -1)).toBe(1);
  expect(sentidoDoLado(s.esquerda, 1)).toBe(-1);
});

test('corpo 3D tem tronco e duas pernas e medidas próximas das reais', () => {
  const alturaCm = 165;
  const c = montarCorpo(silhuetas(), alturaCm);
  expect(c.aneis.some((a) => a.e.length === 1)).toBe(true);
  expect(c.aneis.some((a) => a.e.length === 2)).toBe(true);
  // medidas esperadas a partir da forma sintética
  const esperado = (a: number, b: number, mx: boolean) => {
    const v: number[] = [];
    for (let t = 1 - b; t <= 1 - a; t += 0.002) { const f = forma(t); v.push(perimetroElipse(f.rx * alturaCm, f.rz * alturaCm)); }
    return mx ? Math.max(...v) : Math.min(...v);
  };
  const m = medidas(c);
  expect(Math.abs(m.busto - esperado(0.69, 0.76, true)) / m.busto).toBeLessThan(0.06);
  expect(Math.abs(m.cintura - esperado(0.59, 0.66, false)) / m.cintura).toBeLessThan(0.06);
  expect(m.quadril).toBeGreaterThan(m.cintura);
  expect(m.busto).toBeGreaterThan(m.cintura);
});

test('malha fechada vira triângulos visíveis ao projetar', () => {
  const c = montarCorpo(silhuetas(), 165);
  const mal = gerarMalha(c, 20);
  expect(mal.tris.length % 3).toBe(0);
  expect(Math.max(...mal.tris)).toBeLessThan(mal.pos.length / 3);
  const frente = projetar(mal, 0, 0, 2, 200, 400);
  const lado = projetar(mal, Math.PI / 2, 0, 2, 200, 400);
  expect(frente.pontos.length).toBeGreaterThan(0);
  expect(frente.pontos.length).toBe(frente.cores.length);
  // aproximadamente metade dos triângulos fica visível
  const tot = mal.tris.length;
  expect(frente.pontos.length / tot).toBeGreaterThan(0.35);
  expect(frente.pontos.length / tot).toBeLessThan(0.65);
  // vista de lado é mais estreita que a de frente
  const largura = (p: { x: number }[]) => Math.max(...p.map((q) => q.x)) - Math.min(...p.map((q) => q.x));
  expect(largura(lado.pontos)).toBeLessThan(largura(frente.pontos));
});

test('vão entre as pernas fica como fundo (não é preenchido)', () => {
  const k = segmentarPessoa(borrar(fotoSintetica('frente', W, H, ALT), W, H), W, H);
  const y = 30 + Math.round(ALT * 0.85);
  expect(k.m[y * W + W / 2]).toBe(0);
});

/** Pinta um retângulo de "pele" na foto (cabelo armado, braço, barra larga da calça). */
function pintar(px: Uint8ClampedArray, x0: number, x1: number, y0: number, y1: number) {
  for (let y = y0; y <= y1; y++) for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) {
    const i = (y * W + x) * 4;
    px[i] = 205; px[i + 1] = 150; px[i + 2] = 125;
  }
}

function silhuetasCom(extra: (px: Uint8ClampedArray, p: Pose) => void): Record<Pose, Silhueta> {
  const r = {} as Record<Pose, Silhueta>;
  for (const p of POSES) {
    const px = fotoSintetica(p, W, H, ALT);
    extra(px, p);
    r[p] = medirSilhueta(segmentarPessoa(borrar(px, W, H), W, H))!;
  }
  return r;
}

function pintarBracos(px: Uint8ClampedArray, p: Pose) {
  if (p === 'direita' || p === 'esquerda') return;
  // braço do ombro (y≈30+0.2·ALT) até a mão (y≈30+0.55·ALT), afastado ~6 px do tronco
  for (let y = 30 + Math.round(ALT * 0.19); y < 30 + ALT * 0.55; y++) {
    const t = (y - 30) / ALT;
    const d = t < 0.27 ? 0 : 6 + (t - 0.27) * 40;
    const borda = 0.12 * ALT - (t < 0.36 ? (t - 0.2) * 0.125 * ALT : 0.02 * ALT);
    pintar(px, Math.round(W / 2 + borda + d - 2), Math.round(W / 2 + borda + d + 7), y, y);
    pintar(px, Math.round(W / 2 - borda - d - 7), Math.round(W / 2 - borda - d + 2), y, y);
  }
}

test('cabelo armado não vira chapéu: a cabeça fica com tamanho de cabeça', () => {
  const alturaCm = 165;
  const s = silhuetasCom((px) => pintar(px, 50, 190, 32, 60)); // cabelo bem largo no topo
  const c = montarCorpo(s, alturaCm);
  const cabeca = c.aneis.filter((a) => a.e.length === 1 && a.y > alturaCm * 0.88);
  expect(cabeca.length).toBeGreaterThan(5);
  expect(Math.max(...cabeca.map((a) => a.e[0].rx))).toBeLessThan(alturaCm * 0.06);
});

test('acha os braços afastados do corpo e o busto não soma o braço', () => {
  const alturaCm = 165;
  const semBraco = medidas(montarCorpo(silhuetas(), alturaCm));
  const s = silhuetasCom(pintarBracos);
  const c = montarCorpo(s, alturaCm);
  expect(c.bracos?.length).toBe(2);
  const [e, d] = c.bracos!;
  expect(Math.sign(e[0].e[0].cx)).not.toBe(Math.sign(d[0].e[0].cx));
  const m = medidas(c);
  expect(Math.abs(m.busto - semBraco.busto) / semBraco.busto).toBeLessThan(0.08);
  // malha inclui os braços
  expect(gerarMalha(c).tris.length).toBeGreaterThan(gerarMalha(montarCorpo(silhuetas(), alturaCm)).tris.length);
});

test('calça balão não engorda o tornozelo', () => {
  const alturaCm = 165;
  const s = silhuetasCom((px, p) => {
    const y0 = 30 + Math.round(ALT * 0.86), y1 = 30 + Math.round(ALT * 0.94);
    if (p === 'direita' || p === 'esquerda') pintar(px, W / 2 - 22, W / 2 + 22, y0, y1);
    else { pintar(px, W / 2 - 45, W / 2 - 4, y0, y1); pintar(px, W / 2 + 4, W / 2 + 45, y0, y1); }
  });
  const c = montarCorpo(s, alturaCm);
  const pernas = c.aneis.filter((a) => a.e.length === 2);
  const coxa = pernas[0].e[0].rx;
  const tornozelo = pernas.filter((a) => a.y < alturaCm * 0.12 && a.y > alturaCm * 0.06);
  for (const a of tornozelo) expect(a.e[0].rx).toBeLessThan(coxa * 0.75);
});

test('fotos extras: diagonal entra na fita, repetição não quebra e medidas seguem plausíveis', () => {
  const s = silhuetas();
  const base = medidas(montarCorpo(s, 165));
  // diagonal "falsa" = a foto de lado (largura dentro da caixa frente × lado)
  const c = montarCorpo(s, 165, [{ pose: 'frente-direita', sil: s.direita }, { pose: 'frente', sil: s.frente }]);
  expect(c.aneis.some((a) => a.fita && Number.isFinite(a.fita))).toBe(true);
  const m = medidas(c);
  for (const k of ['busto', 'cintura', 'quadril'] as const) {
    expect(m[k]).toBeGreaterThan(0);
    expect(Math.abs(m[k] - base[k]) / base[k]).toBeLessThan(0.2);
  }
});

test('peso e idade: volume esperado sobe com o peso e o ajuste só mexe na profundidade, até 8%', () => {
  expect(volumeEsperadoLitros(80, 165, 30)).toBeGreaterThan(volumeEsperadoLitros(60, 165, 30));
  // mais idade = mais gordura estimada = menos denso = mais volume pelo mesmo peso
  expect(volumeEsperadoLitros(60, 165, 60)).toBeGreaterThan(volumeEsperadoLitros(60, 165, 20));
  const s = silhuetas();
  const sem = montarCorpo(s, 165);
  expect(sem.ajustePeso).toBe(1);
  const pesada = montarCorpo(s, 165, [], { peso: 200, idade: 40 });
  const leve = montarCorpo(s, 165, [], { peso: 35, idade: 40 });
  expect(pesada.ajustePeso).toBeCloseTo(1.08);
  expect(leve.ajustePeso).toBeCloseTo(0.92);
  expect(volumeLitros(pesada)).toBeGreaterThan(volumeLitros(sem));
  expect(medidas(pesada).cintura).toBeGreaterThan(medidas(leve).cintura);
  // largura (frente) não muda
  const t = (c: typeof sem) => c.aneis.find((a) => a.e.length === 1 && a.y < 110)!.e[0].rx;
  expect(t(pesada)).toBeCloseTo(t(sem));
  // com diagonal, as fotos mandam
  expect(montarCorpo(s, 165, [{ pose: 'frente-direita', sil: s.direita }], { peso: 200 }).ajustePeso).toBe(1);
});

test('poses do avatar: pé no chão, T abre os braços, sentada encurta, tronco não se mexe', () => {
  const s = silhuetasCom(pintarBracos);
  const mal = gerarMalha(montarCorpo(s, 165));
  expect(mal.esqueleto?.pernas.length).toBe(2);
  expect(mal.esqueleto?.bracos.filter(Boolean).length).toBe(2);
  const ext = (m: typeof mal, eixo: number, parte?: number[]) => {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < m.pos.length / 3; i++) {
      if (parte && !parte.includes(m.parte![i])) continue;
      lo = Math.min(lo, m.pos[i * 3 + eixo]); hi = Math.max(hi, m.pos[i * 3 + eixo]);
    }
    return [lo, hi];
  };
  for (const p of POSES_AVATAR) {
    const m = posar(mal, p);
    expect(m.pos.length).toBe(mal.pos.length);
    expect(ext(m, 1)[0]).toBeCloseTo(0, 5); // pé no chão
  }
  const largura = (m: typeof mal) => { const [a, b] = ext(m, 0); return b - a; };
  expect(largura(posar(mal, 'em T'))).toBeGreaterThan(largura(mal) * 1.3);
  expect(largura(posar(mal, 'em pé'))).toBeLessThan(largura(posar(mal, 'em T')) * 0.6);
  expect(ext(posar(mal, 'sentada'), 1)[1]).toBeLessThan(ext(mal, 1)[1] * 0.85);
  // sentada: joelhos vão para a frente
  expect(ext(posar(mal, 'sentada'), 2, [1, 2])[1]).toBeGreaterThan(ext(mal, 2, [1, 2])[1] + 20);
  // a forma do tronco é a mesma (só translada)
  const t0 = ext(mal, 0, [0]), t1 = ext(posar(mal, 'andando'), 0, [0]);
  expect(t1[1] - t1[0]).toBeCloseTo(t0[1] - t0[0], 3);
  // corpo antigo sem esqueleto: devolve a mesma malha
  expect(posar({ pos: mal.pos, tris: mal.tris }, 'em T').pos).toBe(mal.pos);
});

test('avatar humano: rosto, cabelo, mãos e pés existem, têm cor própria e seguem as poses', () => {
  const c = montarCorpo(silhuetasCom(pintarBracos), 165);
  const mal = gerarMalha(c);
  const nv = mal.pos.length / 3;
  expect(mal.cor!.length).toBe(nv * 3);
  const cores = new Set<string>();
  for (let i = 0; i < nv; i++) cores.add(`${mal.cor![i * 3]},${mal.cor![i * 3 + 1]},${mal.cor![i * 3 + 2]}`);
  expect(cores.size).toBeGreaterThanOrEqual(5); // pele, cabelo, lábios, olho, branco do olho
  expect(mal.pos.every(Number.isFinite)).toBe(true);
  expect(Math.max(...mal.tris)).toBeLessThan(nv);
  // pés: chegam ao chão e saem à frente da canela; mãos: vértices de braço abaixo do pulso
  const sentada = posar(mal, 'sentada');
  let pesZ = -Infinity, maoY = Infinity, armY = Infinity;
  for (let i = 0; i < nv; i++) {
    if (mal.parte![i] === 1) pesZ = Math.max(pesZ, mal.pos[i * 3 + 2]);
    if (mal.parte![i] === 3) maoY = Math.min(maoY, mal.pos[i * 3 + 1]);
  }
  for (const b of c.bracos!) armY = Math.min(armY, ...b.map((a) => a.y));
  expect(pesZ).toBeGreaterThan(10);
  expect(maoY).toBeLessThan(armY - 5); // dedos passam da ponta do braço
  expect(Math.min(...Array.from({ length: nv }, (_, i) => sentada.pos[i * 3 + 1]))).toBeCloseTo(0, 5);
  expect(mal.tris.length / 3).toBeLessThan(24000); // limite para o celular desenhar a cada quadro
});

test('parede com degradê e luz de janela (foto real) não vira "pessoa" e as medidas se mantêm', () => {
  const r = {} as Record<Pose, Silhueta>;
  for (const p of POSES) {
    const px = fotoSintetica(p, W, H, ALT);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (px[i] === 205 && px[i + 1] === 150) continue; // pele
      // degradê horizontal + mancha de luz (como a janela e o canto de uma sala)
      const g = -30 * (x / W) + 25 * Math.exp(-(((x - 40) / 50) ** 2 + ((y - 80) / 60) ** 2));
      px[i] = Math.min(255, Math.max(0, px[i] + g)); px[i + 1] = Math.min(255, Math.max(0, px[i + 1] + g * 0.6)); px[i + 2] = Math.min(255, Math.max(0, px[i + 2] + g * 0.3));
    }
    const k = segmentarPessoa(borrar(px, W, H), W, H);
    const s = medirSilhueta(k);
    if (!s) throw new Error('sem silhueta ' + p);
    expect(avisosDaFoto(k, s)).toEqual([]);
    r[p] = s;
  }
  const m = medidas(montarCorpo(r, 165));
  const ref = medidas(montarCorpo(silhuetas(), 165));
  expect(Math.abs(m.busto - ref.busto) / ref.busto).toBeLessThan(0.05);
  expect(Math.abs(m.cintura - ref.cintura) / ref.cintura).toBeLessThan(0.05);
});

test('braço colado ao tronco e cabelo na foto de lado não inflam o busto', () => {
  const alt = 165;
  const base = montarCorpo(silhuetas(), alt);
  const rzMax = Math.max(...base.aneis.filter((a) => a.e.length === 1 && a.y > alt * 0.5 && a.y < alt * 0.82).map((a) => a.e[0].rz / a.e[0].rx));
  expect(rzMax).toBeLessThanOrEqual(0.85 + 1e-9);
});

test('pernas ficam simétricas e sem tornozelo torto, mesmo com a foto pedindo o contrário', () => {
  const c = montarCorpo(silhuetas(), 165);
  const pernas = c.aneis.filter((a) => a.e.length === 2);
  expect(pernas.length).toBeGreaterThan(5);
  const hip = pernas[0];
  const centro = (hip.e[0].cx + hip.e[1].cx) / 2;
  for (const a of pernas) {
    expect(Math.abs((a.e[0].cx + a.e[1].cx) / 2 - centro)).toBeLessThan(1e-6);
    expect(a.e[0].rx).toBeCloseTo(a.e[1].rx);
    expect(Math.abs(a.e[0].cz - hip.e[0].cz)).toBeLessThanOrEqual(165 * 0.02 + 1e-9);
  }
});
