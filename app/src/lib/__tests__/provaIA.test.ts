import { corpoDoPedido, escalar, iaVesteEssaPeca, lerEventos, mover, posicaoInicial, provarComIA } from '../provaIA';

const foto = { w: 600, h: 900 };

test('posição inicial fica dentro da foto e respeita a proporção', () => {
  const r = posicaoInicial(foto, { w: 200, h: 100, categoria: 'Parte de cima', tipo: 'Camiseta' });
  expect(r.w).toBeCloseTo(372);
  expect(r.w / r.h).toBeCloseTo(2);
  expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.w).toBeLessThanOrEqual(600);
  expect(r.y).toBeGreaterThanOrEqual(0); expect(r.y + r.h).toBeLessThanOrEqual(900);
});

test('parte de cima: centro mais alto em foto de corpo inteiro e nunca passa de 60% da altura', () => {
  const peca = { w: 100, h: 100, categoria: 'Parte de cima' as const };
  const meio = posicaoInicial({ w: 600, h: 800 }, peca), inteiro = posicaoInicial({ w: 400, h: 900 }, peca);
  expect(meio.y).toBeGreaterThanOrEqual(0.2 * 800 - 1);
  expect((inteiro.y + inteiro.h / 2) / 900).toBeGreaterThan(0.3);
  expect(meio.y + meio.h).toBeLessThanOrEqual(800);
  // 
  expect(posicaoInicial({ w: 600, h: 800 }, { w: 100, h: 400, categoria: 'Parte de cima' }).h).toBeLessThanOrEqual(480);
});

test('mover não sai da foto e escalar mantém o centro', () => {
  const r = { x: 10, y: 10, w: 100, h: 100 };
  expect(mover(r, -50, 2000, foto)).toMatchObject({ x: 0, y: 800 });
  const e = escalar(r, 2);
  expect(e.x + e.w / 2).toBeCloseTo(60); expect(e.w).toBe(200);
});

test('IA só veste parte de cima e casacos', () => {
  expect(iaVesteEssaPeca('Parte de cima')).toBe(true);
  expect(iaVesteEssaPeca('Parte de baixo')).toBe(false);
});

test('corpo do pedido tem os 7 argumentos do /tryon', () => {
  const c = corpoDoPedido('a', 'b', 'blusa');
  expect(c.data).toHaveLength(7);
  expect(c.data[2]).toBe('blusa');
});

test('lerEventos devolve o complete e levanta erro do Space', () => {
  expect(lerEventos('event: generating\ndata: null\n\nevent: complete\ndata: [{"url":"u"}]\n')).toEqual([{ url: 'u' }]);
  expect(() => lerEventos('event: error\ndata: "cota"\n')).toThrow('cota');
  expect(() => lerEventos('')).toThrow();
});

test('provarComIA faz upload, chamada e leitura do resultado', async () => {
  const chamadas: string[] = [];
  const f = (async (url: string, init?: any) => {
    chamadas.push(`${init?.method ?? 'GET'} ${url.split('/gradio_api')[1]}`);
    if (url.endsWith('/upload')) return { ok: true, json: async () => ['/tmp/x'] };
    if (url.endsWith('/call/tryon')) return { ok: true, json: async () => ({ event_id: 'e1' }) };
    return { ok: true, text: async () => 'event: complete\ndata: [{"url":"https://r/img.png"}]\n' };
  }) as any;
  const url = await provarComIA('tok', new Blob(['a']), new Blob(['b']), 'blusa', f);
  expect(url).toBe('https://r/img.png');
  expect(chamadas).toEqual(['POST /upload', 'POST /upload', 'POST /call/tryon', 'GET /call/tryon/e1']);
  await expect(provarComIA(' ', new Blob(), new Blob(), '', f)).rejects.toThrow('token');
});
