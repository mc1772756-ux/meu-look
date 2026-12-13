import type { Peca } from '../armazenamento';
import { avaliarLook, sugerirLooks } from '../sugestoes';
import { classificarPele, estimarPele, paletaDe, peleDeHex, notaDaCor } from '../paleta';
import { diasEntre, pecasParadas, repeticao, ultimoUso, type Uso } from '../usos';
import { medirSilhueta, segmentarPessoa } from '../silhueta';

let n = 0;
const peca = (categoria: Peca['categoria'], tipo: string, cor: string, extra: Partial<Peca> = {}): Peca =>
  ({ id: `q${++n}`, uri: '', categoria, tipo, cores: [cor], w: 1, h: 1, criadaEm: Date.parse('2026-01-01T12:00:00'), ...extra });
const HOJE = '2026-06-10';
const uso = (dia: string, ...ids: string[]): Uso => ({ id: `u${++n}`, dia, pecas: ids });

test('diasEntre conta dias inteiros', () => {
  expect(diasEntre('2026-06-01', HOJE)).toBe(9);
  expect(diasEntre('2025-12-31', '2026-01-01')).toBe(1);
});

describe('peças paradas', () => {
  const a = peca('Parte de cima', 'Camisa', 'Branco'), b = peca('Parte de baixo', 'Calça', 'Preto');
  const nova = peca('Parte de cima', 'Blusa', 'Rosa', { criadaEm: Date.parse('2026-06-05T12:00:00') });
  test('usada há pouco não é parada; sem uso conta desde a entrada; peça nova não aparece', () => {
    const usos = [uso('2026-06-01', a.id), uso('2026-01-10', b.id)];
    const r = pecasParadas([a, b, nova], usos, 60, HOJE);
    expect(r.map((x) => x.peca.id)).toEqual([b.id]);
    expect(r[0].dias).toBe(151);
    const so = pecasParadas([a], [], 60, HOJE);
    expect(so[0]).toMatchObject({ nunca: true, dias: 160 });
  });
  test('uso futuro não conta', () => {
    expect(ultimoUso(a.id, [uso('2026-07-01', a.id)], HOJE)).toBeUndefined();
  });
});

describe('não repetir', () => {
  const c = peca('Parte de cima', 'Camisa', 'Branco'), j = peca('Parte de baixo', 'Jeans', 'Jeans'), t = peca('Calçados', 'Tênis', 'Branco');
  test('mesma base nos últimos 14 dias penaliza forte; calçado repetido não', () => {
    expect(repeticao([c, j, t], [uso('2026-06-08', c.id, j.id)], HOJE).pontos).toBe(-8);
    expect(repeticao([c, j, t], [uso('2026-05-01', c.id, j.id)], HOJE).pontos).toBe(0);
    expect(repeticao([t], [uso('2026-06-09', t.id)], HOJE).pontos).toBe(0);
  });
  test('peça de base usada há 1 dia pesa pouco', () => {
    const r = repeticao([c, j], [uso('2026-06-09', c.id, peca('Parte de baixo', 'Saia', 'Preto').id)], HOJE);
    expect(r.pontos).toBe(-1.5);
    expect(r.alertas[0]).toContain('ontem');
  });
  test('sugerirLooks troca o look usado ontem', () => {
    const arm = [c, j, peca('Parte de baixo', 'Calça', 'Preto'), peca('Parte de cima', 'Camiseta', 'Cinza'), t];
    const sem = sugerirLooks(arm, { ocasiao: 'Dia a dia', hoje: HOJE }, 1)[0];
    const ids = sem.pecas.filter((p) => p.categoria !== 'Calçados').map((p) => p.id);
    const com = sugerirLooks(arm, { ocasiao: 'Dia a dia', hoje: HOJE, usos: [uso('2026-06-09', ...ids)] }, 1)[0];
    expect(com.pecas.filter((p) => p.categoria !== 'Calçados').map((p) => p.id).sort()).not.toEqual([...ids].sort());
  });
  test('peça parada fixa entra no look', () => {
    const arm = [c, j, t, peca('Parte de baixo', 'Saia', 'Preto')];
    const r = sugerirLooks(arm, { ocasiao: 'Dia a dia' }, 2, [arm[3]]);
    expect(r.length).toBeGreaterThan(0);
    for (const l of r) expect(l.pecas).toContain(arm[3]);
  });
});

describe('paleta', () => {
  test('classifica tons de pele de exemplo', () => {
    expect(classificarPele('#F0CDA8').profundidade).toBe('clara');
    expect(classificarPele('#8D5A34').profundidade).toBe('escura');
    expect(classificarPele('#E0AC69').subtom).toBe('quente');
    expect(classificarPele('#E8B4B0').subtom).toBe('frio');
  });
  test('quente favorece bege e evita roxo; pele escura favorece branco e evita bege', () => {
    const q = paletaDe({ subtom: 'quente', profundidade: 'media' });
    expect(notaDaCor('Marrom', q)).toBe(1);
    expect(notaDaCor('Roxo', q)).toBe(-1);
    const e = paletaDe({ subtom: 'neutro', profundidade: 'escura' });
    expect(notaDaCor('Branco', e)).toBe(1);
    expect(notaDaCor('Bege', e)).toBe(-1);
    expect(new Set([...e.bons, ...e.evitar]).size).toBe(e.bons.length + e.evitar.length); // sem cor nos dois lados
  });
  test('look com cor que favorece pontua mais que com cor a evitar', () => {
    const pal = paletaDe({ subtom: 'quente', profundidade: 'media' });
    const baixo = peca('Parte de baixo', 'Calça', 'Preto');
    const bom = avaliarLook([peca('Parte de cima', 'Camisa', 'Bege'), baixo], { paleta: pal });
    const ruim = avaliarLook([peca('Parte de cima', 'Camisa', 'Roxo'), baixo], { paleta: pal });
    expect(bom.pontos).toBeGreaterThan(ruim.pontos);
    expect(ruim.alertas.join()).toContain('tom de pele');
  });
  test('estima a pele só pelo terço de cima da silhueta, ignorando roupa', () => {
    const w = 60, h = 200, px = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) { px[i * 4] = 240; px[i * 4 + 1] = 240; px[i * 4 + 2] = 240; px[i * 4 + 3] = 255; } // parede clara
    for (let y = 10; y < 190; y++) for (let x = 20; x < 40; x++) {
      const i = (y * w + x) * 4;
      const pele = y < 70; // rosto/ombros; resto: roupa azul
      [px[i], px[i + 1], px[i + 2]] = pele ? [200, 150, 120] : [30, 60, 160];
    }
    const k = segmentarPessoa(px, w, h, 10);
    const s = medirSilhueta(k)!;
    const hex = estimarPele(px, k, s)!;
    expect(hex).toBe('#c89678');
    expect(peleDeHex(hex).auto).toBe(true);
    // sem pele (tudo coberto): não chuta
    for (let y = 0; y < 70; y++) for (let x = 20; x < 40; x++) { const i = (y * w + x) * 4; [px[i], px[i + 1], px[i + 2]] = [30, 60, 160]; }
    expect(estimarPele(px, k, s)).toBeNull();
  });
});
