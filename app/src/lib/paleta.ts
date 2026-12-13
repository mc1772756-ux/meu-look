/**
 * Paleta pessoal: estima o tom de pele pelas fotos do avatar (só uma cor média, a foto não é guardada
 * para isso) e sugere as cores do guarda-roupa que mais favorecem. Tudo no aparelho.
 * É uma estimativa: a luz da foto muda o resultado, por isso o tom pode ser ajustado à mão.
 */
import type { Mascara, Silhueta } from './silhueta';

export type Subtom = 'quente' | 'frio' | 'neutro';
export type Profundidade = 'clara' | 'media' | 'escura';
export type Pele = { hex: string; subtom: Subtom; profundidade: Profundidade; /** false = escolhido à mão */ auto: boolean };
export type Paleta = { bons: string[]; evitar: string[]; destaques: { nome: string; hex: string }[] };

type RGB = [number, number, number];

const hexDe = ([r, g, b]: RGB) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
export function rgbDe(hex: string): RGB | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) as RGB : null;
}

function lab([r, g, b]: RGB): [number, number, number] {
  const lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const R = lin(r), G = lin(g), B = lin(b);
  const x = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, y = 0.2126 * R + 0.7152 * G + 0.0722 * B, z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** Pixel com cara de pele (regra clássica em YCbCr, com folga para pele escura). */
export function pareceComPele([r, g, b]: RGB): boolean {
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  return r > 60 && r > g && g > b * 0.9 && cb >= 77 && cb <= 127 && cr >= 133 && cr <= 177 && r - Math.min(g, b) > 15;
}

/**
 * Cor média da pele numa foto de corpo inteiro: pega o terço de cima da silhueta (rosto, pescoço,
 * ombros e braços) e usa a mediana de cada canal dos pixels que parecem pele.
 * Devolve null se achar pouca pele (roupa cobrindo, luz ruim).
 */
export function estimarPele(px: Uint8ClampedArray, k: Mascara, s: Silhueta): string | null {
  const H = s.base - s.topo + 1;
  const y0 = s.topo + Math.round(H * 0.02), y1 = s.topo + Math.round(H * 0.4);
  const R: number[] = [], G: number[] = [], B: number[] = [];
  for (let y = y0; y < y1 && y < k.h; y++) for (let x = 0; x < k.w; x++) {
    if (!k.m[y * k.w + x]) continue;
    const i = (y * k.w + x) * 4;
    const c: RGB = [px[i], px[i + 1], px[i + 2]];
    if (pareceComPele(c)) { R.push(c[0]); G.push(c[1]); B.push(c[2]); }
  }
  if (R.length < 150) return null;
  const med = (a: number[]) => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
  return hexDe([med(R), med(G), med(B)]);
}

/** Subtom (pelo matiz no espaço Lab) e profundidade (pela luminosidade) de uma cor de pele. */
export function classificarPele(hex: string): { subtom: Subtom; profundidade: Profundidade } {
  const rgb = rgbDe(hex) ?? [200, 160, 130];
  const [L, a, b] = lab(rgb);
  const matiz = (Math.atan2(b, a) * 180) / Math.PI; // pele fica entre ~40° (rosada) e ~70° (dourada)
  const subtom: Subtom = matiz < 52 ? 'frio' : matiz > 62 ? 'quente' : 'neutro';
  const profundidade: Profundidade = L >= 68 ? 'clara' : L >= 52 ? 'media' : 'escura';
  return { subtom, profundidade };
}

export const peleDeHex = (hex: string): Pele => ({ hex, ...classificarPele(hex), auto: true });

// ---------- cores que favorecem (nomes de CORES em guardaRoupa.ts) ----------
const BASE: Record<Subtom, { bons: string[]; evitar: string[]; destaques: [string, string][] }> = {
  quente: {
    bons: ['Bege', 'Marrom', 'Laranja', 'Amarelo', 'Verde', 'Vermelho', 'Jeans'], evitar: ['Roxo', 'Cinza', 'Rosa'],
    destaques: [['Terracota', '#C0643C'], ['Verde-oliva', '#6B7A3A'], ['Mostarda', '#D9A21B'], ['Creme', '#F3E6CC'], ['Coral', '#EE7A5E']],
  },
  frio: {
    bons: ['Azul', 'Roxo', 'Rosa', 'Cinza', 'Branco', 'Preto', 'Jeans', 'Verde'], evitar: ['Laranja', 'Amarelo', 'Marrom'],
    destaques: [['Azul-royal', '#2F5BD0'], ['Esmeralda', '#0E8F6B'], ['Fúcsia', '#C2347E'], ['Cinza-grafite', '#4A4F57'], ['Branco-gelo', '#F4F7FB']],
  },
  neutro: {
    bons: ['Azul', 'Verde', 'Rosa', 'Bege', 'Cinza', 'Branco', 'Preto', 'Vermelho', 'Jeans'], evitar: ['Laranja'],
    destaques: [['Azul-petróleo', '#1F6F7A'], ['Rosé', '#D98A9A'], ['Vinho', '#7A2E4E'], ['Off-white', '#F6F1EA'], ['Verde-sálvia', '#8DA58B']],
  },
};

export function paletaDe(p: Pick<Pele, 'subtom' | 'profundidade'>): Paleta {
  const b = BASE[p.subtom];
  let bons = [...b.bons], evitar = [...b.evitar];
  const mover = (nome: string, para: 'bons' | 'evitar') => {
    bons = bons.filter((c) => c !== nome); evitar = evitar.filter((c) => c !== nome);
    (para === 'bons' ? bons : evitar).push(nome);
  };
  // pele clara: o preto pesa e o bege some; pele escura: tons vivos e o branco brilham, o bege apaga
  if (p.profundidade === 'clara') { mover('Preto', 'evitar'); mover('Bege', 'evitar'); if (p.subtom !== 'quente') mover('Rosa', 'bons'); }
  if (p.profundidade === 'escura') { for (const c of ['Branco', 'Amarelo', 'Vermelho', 'Rosa', 'Azul', 'Laranja']) mover(c, 'bons'); mover('Bege', 'evitar'); }
  return { bons, evitar, destaques: b.destaques.map(([nome, hex]) => ({ nome, hex })) };
}

/** +1 cor que favorece, −1 cor a evitar perto do rosto, 0 neutra/desconhecida. */
export const notaDaCor = (cor: string | undefined, pal: Paleta): number =>
  !cor ? 0 : pal.bons.includes(cor) ? 1 : pal.evitar.includes(cor) ? -1 : 0;

export const SUBTONS: Subtom[] = ['quente', 'frio', 'neutro'];
export const PROFUNDIDADES: Profundidade[] = ['clara', 'media', 'escura'];
/** Cor-exemplo para o ajuste manual do tom (só para mostrar; não vira medida). */
export const EXEMPLO_PELE: Record<Profundidade, Record<Subtom, string>> = {
  clara: { quente: '#F0CDA8', frio: '#F2CBC0', neutro: '#F1CDB4' },
  media: { quente: '#D2A070', frio: '#CC9A8A', neutro: '#CFA07E' },
  escura: { quente: '#8D5A34', frio: '#7A4A40', neutro: '#84533A' },
};
