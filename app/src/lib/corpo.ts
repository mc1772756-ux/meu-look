/**
 * Corpo 3D a partir de 4 fotos (frente, costas, lado direito, lado esquerdo).
 *
 * 1. Cada foto vira uma silhueta (máscara) separando a pessoa de um fundo liso.
 * 2. Em N alturas, a frente/costas dão a largura e os lados dão a profundidade.
 *    A escala em cm vem da altura informada (cabeça aos pés = altura).
 * 3. Cada altura vira uma elipse (ou duas, nas pernas). As elipses formam a malha.
 * Tudo é código puro (sem Skia/React) para poder ser testado.
 */
import type { Medidas } from './perfil';
import { ANGULOS, POSES, mediana, suavizar, suavizarG, type Trecho, type FotoExtra, type Mascara, type Pose, type PoseFoto, type Silhueta } from './silhueta';

// ---------------------------------------------------------------- corpo

export type Elipse = { cx: number; cz: number; rx: number; rz: number }; // cm
/** y em cm a partir do chão; 1 elipse (tronco) ou 2 (pernas). `fita`: perímetro medido com fotos de 3+ ângulos. */
export type Anel = { y: number; e: Elipse[]; fita?: number };
/** `bracos`: até dois tubos (esquerdo e direito), anéis de cima para baixo. Corpos salvos antes não têm. */
export type Corpo = { alturaCm: number; aneis: Anel[]; bracos?: Anel[][]; /** fator na profundidade pelo peso (1 = nada) */ ajustePeso?: number };

type Largura = { modo: 1 | 2; c: number[]; r: number[] }; // centros e raios em px relativos ao centro

function larguraFrontal(s: Silhueta, i: number, espelhar: boolean): Largura | null {
  const t = s.niveis[i];
  const c = s.centro;
  const conv = (a: number, b: number) => {
    const m = (a + b) / 2 - c;
    return { c: espelhar ? -m : m, r: (b - a + 1) / 2 };
  };
  const meio = t.find(([a, b]) => a <= c && c <= b);
  if (meio) { const v = conv(...meio); return { modo: 1, c: [v.c], r: [v.r] }; }
  const esq = t.filter(([, b]) => b < c).sort((p, q) => q[1] - p[1])[0];
  const dir = t.filter(([a]) => a > c).sort((p, q) => p[0] - q[0])[0];
  if (!esq || !dir) return null;
  const e = conv(...esq), d = conv(...dir);
  const pernas = [e, d].sort((p, q) => p.c - q.c);
  return { modo: 2, c: pernas.map((p) => p.c), r: pernas.map((p) => p.r) };
}

/** Profundidade (raio) e deslocamento para a frente, em px, numa foto de lado. */
function larguraLateral(s: Silhueta, i: number, sentido: number, ref: number): { c: number; r: number } | null {
  const t = s.niveis[i];
  if (!t.length) return null;
  const alvo = t.find(([a, b]) => a <= ref && ref <= b)
    ?? [...t].sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))[0];
  return { c: sentido * ((alvo[0] + alvo[1]) / 2 - ref), r: (alvo[1] - alvo[0] + 1) / 2 };
}

/** Para que lado (no eixo x da imagem) a pessoa está virada numa foto de lado: pés apontam para a frente. */
export function sentidoDoLado(s: Silhueta, padrao: 1 | -1): 1 | -1 {
  const n = s.niveis.length;
  if (n < 4) return padrao;
  const meio = (t: Trecho[]) => {
    if (!t.length) return null;
    const a = Math.min(...t.map((x) => x[0])), b = Math.max(...t.map((x) => x[1]));
    return (a + b) / 2;
  };
  const pe = meio(s.niveis[n - 1]), tornozelo = meio(s.niveis[n - 4]);
  if (pe == null || tornozelo == null) return padrao;
  const H = s.base - s.topo + 1;
  const d = pe - tornozelo;
  return Math.abs(d) > H * 0.006 ? (d > 0 ? 1 : -1) : padrao;
}


/** Trechos fora do corpo (à esquerda e à direita) numa altura da foto de frente/costas: os braços. */
function bracosNoNivel(s: Silhueta, i: number, espelhar: boolean): { c: number; r: number }[] {
  const t = s.niveis[i];
  const c = s.centro;
  const meio = t.find(([a, b]) => a <= c && c <= b);
  let corpo: Trecho[];
  if (meio) corpo = [meio];
  else {
    const esq = t.filter(([, b]) => b < c).sort((p, q) => q[1] - p[1])[0];
    const dir = t.filter(([a]) => a > c).sort((p, q) => p[0] - q[0])[0];
    if (!esq || !dir) return [];
    corpo = [esq, dir];
  }
  const x0 = Math.min(...corpo.map((p) => p[0])), x1 = Math.max(...corpo.map((p) => p[1]));
  const fora = [
    t.filter(([, b]) => b < x0).sort((p, q) => q[1] - p[1])[0],
    t.filter(([a]) => a > x1).sort((p, q) => p[0] - q[0])[0],
  ].filter(Boolean) as Trecho[];
  return fora.map(([a, b]) => { const m = (a + b) / 2 - c; return { c: espelhar ? -m : m, r: (b - a + 1) / 2 }; });
}

/**
 * Braços a partir das fotos de frente e costas (braços afastados do corpo, como pede a tela).
 * Onde o braço encosta no ombro ele some na silhueta: o tubo é prolongado em linha reta até o
 * ombro e o tronco nessa faixa é estreitado (senão o busto mediria o braço junto).
 */
/**
 * Pescoço: anel mais fino entre 75% e 93% da altura (acima dele o cabelo alarga).
 * Ombro: primeiro anel abaixo do pescoço com mais que o dobro da largura dele.
 */
function pescocoEOmbro(aneis: Anel[], A: number): { yP: number | null; yOmbro: number } {
  const cand = aneis.filter((a) => a.e.length === 1 && a.y >= A * 0.75 && a.y <= A * 0.93);
  if (!cand.length) return { yP: null, yOmbro: A * 0.815 };
  const p = cand.reduce((m, a) => (a.e[0].rx < m.e[0].rx ? a : m));
  const ombro = aneis.find((a) => a.e.length === 1 && a.y < p.y && a.y >= p.y - A * 0.12 && a.e[0].rx >= p.e[0].rx * 2.2);
  return { yP: p.y, yOmbro: ombro ? ombro.y : p.y - A * 0.05 };
}

function acharBracos(
  s: Record<Pose, Silhueta>, n: number, A: number, kF: number, kC: number, aneis: Anel[], yOmbro: number, encostado: Set<Anel>,
): Anel[][] {
  const lados: { i: number; y: number; c: number; r: number }[][] = [[], []];
  for (let i = 0; i < n; i++) {
    const y = A * (1 - (i + 0.5) / n);
    if (y > yOmbro - A / n || y < A * 0.3) continue; // acima: ombro e cabelo; abaixo: mãos não chegam
    const vs = [
      ...bracosNoNivel(s.frente, i, false).map((b) => ({ c: b.c * kF, r: b.r * kF })),
      ...bracosNoNivel(s.costas, i, true).map((b) => ({ c: b.c * kC, r: b.r * kC })),
    ];
    for (const [j, sinal] of [[0, -1], [1, 1]] as const) {
      const v = vs.filter((b) => Math.sign(b.c) === sinal);
      if (!v.length) continue;
      lados[j].push({ i, y, c: v.reduce((a, b) => a + b.c, 0) / v.length, r: v.reduce((a, b) => a + b.r, 0) / v.length });
    }
  }
  const tronco = aneis.filter((a) => a.e.length === 1);
  const troncoEm = (y: number) => tronco.reduce<Anel | null>((m, a) => (!m || Math.abs(a.y - y) < Math.abs(m.y - y) ? a : m), null);
  const passo = A / n;
  const res: Anel[][] = [];
  for (const pts of lados) {
    // maior sequência contínua (tolera 1 nível faltando)
    let melhor: typeof pts = [], atual: typeof pts = [];
    for (const p of pts) {
      if (atual.length && p.i - atual[atual.length - 1].i > 2) atual = [];
      atual.push(p);
      if (atual.length > melhor.length) melhor = [...atual];
    }
    if (melhor.length < n * 0.12) continue;
    const r = suavizarG(melhor.map((p) => mediana(melhor.slice(Math.max(0, melhor.indexOf(p) - 2), melhor.indexOf(p) + 3).map((q) => q.r))), 2);
    const c = suavizarG(melhor.map((p) => p.c), 2);
    const yAxila = melhor[0].y;
    // inclinação do braço (cm em x por cm em y) no trecho de cima
    const m = Math.min(6, melhor.length - 1);
    const incl = (c[0] - c[m]) / (melhor[0].y - melhor[m].y);
    const rAxila = r[0];
    // estreita o tronco entre a axila e o ombro (lá a silhueta inclui o braço)
    // Largura do tronco logo abaixo da axila (onde o braço já está solto). No nível da axila a silhueta
    // ainda junta braço e tronco, e usá-lo como referência deixava o busto largo demais.
    const abaixo = tronco.filter((a) => a.y <= yAxila && a.y >= yAxila - 5 * passo).map((a) => a.e[0].rx);
    const rxRef = abaixo.length ? Math.min(...abaixo) : troncoEm(yAxila)?.e[0].rx;
    if (rxRef) for (const a of tronco) {
      if (a.y <= yAxila - 5 * passo || a.y > yOmbro) continue;
      const lim = rxRef * (1 + 0.25 * Math.max(0, a.y - yAxila) / Math.max(1, yOmbro - yAxila));
      a.e[0].rx = Math.min(a.e[0].rx, lim);
      if (a.y > yAxila) encostado.add(a);
    }
    const serie: Anel[] = [];
    // prolonga até o ombro
    for (let y = yOmbro - rAxila * 1.7; y > yAxila + passo * 0.5; y -= passo) { // topo do braço fica abaixo da linha do ombro
      const t = troncoEm(y);
      let cx = c[0] + incl * (y - yAxila);
      if (t) {
        const borda = t.e[0].cx + Math.sign(cx) * t.e[0].rx;
        // o centro do braço fica um pouco para dentro da borda do ombro
        cx = Math.sign(cx) * Math.min(Math.abs(cx), Math.abs(borda) - rAxila * 0.8);
      }
      serie.push({ y, e: [{ cx, cz: t?.e[0].cz ?? 0, rx: rAxila * 1.05, rz: rAxila * 1.05 }] });
    }
    melhor.forEach((p, k) => {
      const t = troncoEm(p.y);
      const cz = p.y > (tronco[tronco.length - 1]?.y ?? 0) ? t?.e[0].cz ?? 0 : (aneis.find((a) => Math.abs(a.y - p.y) < passo && a.e.length === 2)?.e[0].cz ?? 0);
      // corte horizontal de um tubo inclinado é mais largo que o tubo: corrige a profundidade
      const k0 = Math.max(0, k - 2), k1 = Math.min(melhor.length - 1, k + 2);
      const dcdy = k1 > k0 ? (c[k0] - c[k1]) / (melhor[k0].y - melhor[k1].y) : incl;
      serie.push({ y: p.y, e: [{ cx: c[k], cz, rx: r[k], rz: r[k] / Math.sqrt(1 + dcdy * dcdy) }] });
    });
    res.push(serie);
  }
  return res;
}

/**
 * Roupa larga (calça balão, pantalona) engrossa a perna embaixo. Perna de verdade afina da coxa
 * ao tornozelo: limita cada anel por um teto proporcional à coxa e não deixa a perna engordar
 * para baixo (só um pouco, na panturrilha). O pé (últimos 5%) fica livre na profundidade.
 */
function pernasSemRoupaLarga(aneis: Anel[]) {
  const pernas = aneis.filter((a) => a.e.length === 2);
  if (pernas.length < 4) return;
  const yVirilha = pernas[0].y;
  const teto = (u: number) => {
    const pts: [number, number][] = [[0, 1], [0.45, 0.74], [0.62, 0.72], [0.9, 0.46], [1, 0.5]];
    for (let k = 1; k < pts.length; k++) if (u <= pts[k][0]) {
      const [u0, f0] = pts[k - 1], [u1, f1] = pts[k];
      return f0 + ((f1 - f0) * (u - u0)) / (u1 - u0);
    }
    return 0.5;
  };
  for (let j = 0; j < 2; j++) for (const campo of ['rx', 'rz'] as const) {
    const r0 = pernas[0].e[j][campo];
    let menor = r0;
    for (const a of pernas) {
      const u = 1 - a.y / yVirilha;
      if (campo === 'rz' && u > 0.95) continue;
      const v = Math.min(a.e[j][campo], r0 * teto(u) * 1.15, menor * 1.08);
      a.e[j][campo] = v;
      menor = Math.min(menor, v);
    }
  }
}

/**
 * Pernas realistas: simétricas, com afastamento que não cresce para baixo e sem deslocamento para a
 * frente ou para trás (tornozelo dobrado, pé virado e perna torta são raros e quase sempre erro de
 * silhueta: foto de lado com a perna de trás aparecendo, sombra no chão, roupa larga).
 */
function padronizarPernas(aneis: Anel[], A: number) {
  const pernas = aneis.filter((a) => a.e.length === 2);
  if (pernas.length < 3) return;
  const hip = pernas[0];
  const mHip = Math.abs(hip.e[0].cx - hip.e[1].cx) / 2;
  const centro = (hip.e[0].cx + hip.e[1].cx) / 2;
  const maxM = Math.max(mHip * 1.1, A * 0.045);
  const czHip = hip.e[0].cz, lim = A * 0.02;
  for (const a of pernas) {
    const [l, r] = a.e[0].cx <= a.e[1].cx ? [a.e[0], a.e[1]] : [a.e[1], a.e[0]];
    const m = Math.min(maxM, (r.cx - l.cx) / 2);
    const rx = (l.rx + r.rx) / 2, rz = (l.rz + r.rz) / 2;
    const cz = czHip + Math.max(-lim, Math.min(lim, (l.cz + r.cz) / 2 - czHip));
    l.cx = centro - m; r.cx = centro + m;
    l.rx = r.rx = rx; l.rz = r.rz = rz;
    l.cz = r.cz = cz;
  }
}

/**
 * Cabelo armado vira "chapéu" na silhueta. Troca tudo acima do pescoço por uma cabeça em forma de ovo, com proporções médias pela altura.
 */
function cabecaSuave(aneis: Anel[], A: number, yP: number, yOmbro: number) {
  const pesc = aneis.find((a) => a.e.length === 1 && a.y === yP);
  if (!pesc) return;
  const e0 = pesc.e[0];
  e0.rx = Math.min(Math.max(e0.rx, A * 0.022), A * 0.03);
  e0.rz = Math.min(Math.max(e0.rz, e0.rx * 1.05), e0.rx * 1.25);
  // tira tudo acima do pescoço
  for (let k = aneis.length - 1; k >= 0; k--) if (aneis[k].e.length === 1 && aneis[k].y > yP) aneis.splice(k, 1);
  // entre o pescoço e os ombros, o cabelo solto também alarga: não deixa passar de um funil suave
  for (const a of aneis) {
    if (a.e.length !== 1 || a.y >= yP || a.y < yOmbro) continue;
    const u = (yP - a.y) / Math.max(1, yP - yOmbro);
    const ombro = aneis.filter((b) => b.e.length === 1 && b.y < yOmbro)[0]?.e[0];
    const alvo = ombro ? e0.rx + (ombro.rx - e0.rx) * u * u : a.e[0].rx;
    a.e[0].rx = Math.min(a.e[0].rx, alvo);
  }
  const yQ = yP + A * 0.012; // queixo
  const hH = Math.min(Math.max(A - yQ, A * 0.105), A * 0.13);
  const cy = yQ + hH / 2;
  const rx = A * 0.047, rz = A * 0.056, cz = e0.cz + A * 0.008;
  const cab: Anel[] = [];
  const N = 16;
  for (let k = 0; k <= N; k++) {
    const f = 0.06 + ((Math.PI - 0.06) * k) / N; // de cima para baixo
    const y = cy + (hH / 2) * Math.cos(f);
    if (y <= yP + 0.3) break;
    const queixo = Math.cos(f) < 0 ? 1 - 0.12 * -Math.cos(f) : 1; // mandíbula mais estreita
    const sx = Math.pow(Math.max(Math.sin(f), 0), Math.cos(f) < 0 ? 0.55 : 0.8) * queixo; // maxilar cheio, topo redondo
    const baixo = Math.cos(f) < 0; // metade de baixo encontra o pescoço sem degrau
    cab.push({ y, e: [{
      cx: e0.cx, cz: cz + (e0.cz - cz) * Math.max(0, -Math.cos(f)),
      rx: baixo ? Math.max(rx * sx, e0.rx) : rx * sx, rz: baixo ? Math.max(rz * sx, e0.rz) : rz * sx,
    }] });
  }
  // cabeça vai antes de todos os anéis (de cima para baixo)
  aneis.unshift(...cab);
}

/**
 * Na foto de lado o cabelo comprido, o braço e a roupa solta engrossam o tronco (cintura e busto saíam
 * 30% maiores). O tronco de uma pessoa tem profundidade de 55% a 80% da largura; acima de 85% é sinal
 * de contaminação da silhueta (cabelo nas costas, braço junto do corpo), então limita.
 */
const PROFUNDIDADE_MAX = 0.85;
function limitarProfundidadeDoTronco(aneis: Anel[], A: number) {
  for (const a of aneis) {
    if (a.e.length !== 1 || a.y < A * 0.5 || a.y > A * 0.82) continue;
    a.e[0].rz = Math.min(a.e[0].rz, a.e[0].rx * PROFUNDIDADE_MAX);
  }
}

/** Largura do corpo (sem braços) numa altura: o trecho do centro, ou do começo da perna esquerda ao fim da direita. */
function larguraSemBracos(s: Silhueta, i: number): number | null {
  const t = s.niveis[i];
  if (!t) return null;
  const c = s.centro;
  const meio = t.find(([a, b]) => a <= c && c <= b);
  if (meio) return meio[1] - meio[0] + 1;
  const esq = t.filter(([, b]) => b < c).sort((p, q) => q[1] - p[1])[0];
  const dir = t.filter(([a]) => a > c).sort((p, q) => p[0] - q[0])[0];
  return esq && dir ? dir[1] - esq[0] + 1 : null;
}

/**
 * Perímetro "de fita" em cada anel do tronco, medido direto nas silhuetas (sem a suavização da malha,
 * que achata o pico do busto e do quadril e enche a cintura).
 * - Só frente e lado (2 direções): elipse com essas larguras.
 * - Com diagonais (3+ direções): fórmula de Cauchy, π × largura média em todas as direções, que é
 *   o perímetro do contorno convexo, o mesmo que a fita mede. Frente e costas medem a mesma direção,
 *   assim como os dois lados e cada par de diagonais opostas; repetições entram na média.
 * A largura de frente não passa de 10% acima da malha; onde o braço encosta no tronco vale a da malha,
 * que já descontou o braço e cada diagonal é limitada pela caixa frente × lado.
 */
function medirFitas(aneis: Anel[], fotos: FotoExtra[], A: number, n: number, encostado: Set<Anel>, fatorZ = 1) {
  const passo = A / n;
  const porDir = new Map<number, Map<number, number[]>>(); // direção (0–179) → nível → larguras (cm)
  for (const x of fotos) {
    const dir = ANGULOS[x.pose] % 180;
    const k = A / (x.sil.base - x.sil.topo + 1);
    const m = porDir.get(dir) ?? new Map<number, number[]>();
    for (let i = 0; i < x.sil.niveis.length; i++) {
      const w = larguraSemBracos(x.sil, i);
      if (w != null) m.set(i, [...(m.get(i) ?? []), w * k]);
    }
    porDir.set(dir, m);
  }
  const media = (v: number[]) => v.reduce((p, q) => p + q, 0) / v.length;
  const alvo = aneis.filter((a) => a.y >= A * 0.4 && a.y <= A * 0.8);
  for (const a of alvo) {
    const i = Math.round((1 - a.y / A) * n - 0.5);
    if (Math.abs(A * (1 - (i + 0.5) / n) - a.y) > passo * 0.25) continue; // anel criado (cabeça)
    const x0 = Math.min(...a.e.map((e) => e.cx - e.rx)), x1 = Math.max(...a.e.map((e) => e.cx + e.rx));
    const mx = x1 - x0, mz = 2 * Math.max(...a.e.map((e) => e.rz));
    const bruta = (d: number) => { const v = porDir.get(d)?.get(i); return v?.length ? media(v) : null; };
    const wx = encostado.has(a) ? mx : Math.min(bruta(0) ?? mx, mx * 1.1), wz = Math.min((bruta(90) ?? mz) * fatorZ, mz * 1.1);
    const ws = [wx, wz];
    for (const [d, m] of porDir) {
      if (d % 90 === 0) continue;
      const v = m.get(i);
      if (!v?.length) continue;
      const r = (d * Math.PI) / 180;
      ws.push(Math.min(media(v), (wx * Math.abs(Math.cos(r)) + wz * Math.abs(Math.sin(r))) * 1.03));
    }
    a.fita = ws.length >= 3 ? Math.PI * media(ws) : perimetroElipse(wx / 2, wz / 2);
  }
  // só tira picos isolados (mediana de 3), sem achatar as curvas
  const com = alvo.filter((a) => a.fita != null);
  const v = suavizar(com.map((a) => a.fita!));
  com.forEach((a, k) => { a.fita = v[k]; });
}

/** `extras`: diagonais e repetições. `perfil`: peso (kg) e idade ajustam a profundidade quando só há 4 fotos. */
export function montarCorpo(
  s: Record<Pose, Silhueta>, alturaCm: number, extras: FotoExtra[] = [], perfil: { peso?: number; idade?: number } = {},
): Corpo {
  const n = s.frente.niveis.length;
  const esc = (p: Pose) => alturaCm / (s[p].base - s[p].topo + 1);
  const kF = esc('frente'), kC = esc('costas'), kD = esc('direita'), kE = esc('esquerda');
  // referência de cada foto de lado: centro médio dos trechos
  const refLado = (k: Silhueta) => {
    const cs = k.niveis.flatMap((t) => t.map(([a, b]) => (a + b) / 2));
    return cs.length ? cs.reduce((x, y) => x + y, 0) / cs.length : k.centro;
  };
  const rD = refLado(s.direita), rE = refLado(s.esquerda);
  const sD = sentidoDoLado(s.direita, 1), sE = sentidoDoLado(s.esquerda, -1);

  // primeira altura (de cima para baixo) em que aparecem duas pernas
  let iPernas = n;
  for (let i = Math.floor(n * 0.4); i < n; i++) {
    const f = larguraFrontal(s.frente, i, false);
    if (f?.modo === 2) { iPernas = i; break; }
  }

  const aneis: Anel[] = [];
  for (let i = 0; i < n; i++) {
    const y = alturaCm * (1 - (i + 0.5) / n);
    let f = larguraFrontal(s.frente, i, false);
    let c = larguraFrontal(s.costas, i, true);
    const pernas = i >= iPernas;
    const forcar = (l: Largura | null): Largura | null => {
      if (!l || !pernas || l.modo === 2) return l;
      // pés juntos: divide o trecho em dois no centro
      const r = l.r[0] / 2;
      return { modo: 2, c: [l.c[0] - r, l.c[0] + r], r: [r, r] };
    };
    f = forcar(f); c = forcar(c);
    if (!f && !c) continue;
    const ld = larguraLateral(s.direita, i, sD, rD);
    const le = larguraLateral(s.esquerda, i, sE, rE);
    const prof = [ld && { c: ld.c * kD, r: ld.r * kD }, le && { c: le.c * kE, r: le.r * kE }].filter(Boolean) as { c: number; r: number }[];
    const rz = prof.length ? prof.reduce((a, p) => a + p.r, 0) / prof.length : 0;
    const cz = prof.length ? prof.reduce((a, p) => a + p.c, 0) / prof.length : 0;
    const usar = [f && { l: f, k: kF }, c && { l: c, k: kC }].filter((x) => x && x.l.modo === (pernas ? 2 : 1)) as { l: Largura; k: number }[];
    if (!usar.length) continue;
    const qt = pernas ? 2 : 1;
    const e: Elipse[] = [];
    for (let j = 0; j < qt; j++) {
      const rx = usar.reduce((a, u) => a + u.l.r[j] * u.k, 0) / usar.length;
      const cx = usar.reduce((a, u) => a + u.l.c[j] * u.k, 0) / usar.length;
      // nas pernas a foto de lado mostra as duas sobrepostas: a profundidade não passa da largura de uma perna × 1,4
      e.push({ cx, cz, rx, rz: rz > 0 ? (pernas ? Math.min(rz, rx * 1.4) : rz) : rx * 0.7 });
    }
    aneis.push({ y, e });
  }
  // suaviza ruído vertical em cada série (tronco e pernas separadamente)
  const series = (qt: 1 | 2) => aneis.map((a, i) => (a.e.length === qt ? i : -1)).filter((i) => i >= 0);
  for (const qt of [1, 2] as const) {
    const idx = series(qt);
    for (let j = 0; j < qt; j++) for (const campo of ['cx', 'cz', 'rx', 'rz'] as const) {
      const v = suavizar(idx.map((i) => aneis[i].e[j][campo]));
      idx.forEach((i, k) => { aneis[i].e[j][campo] = v[k]; });
    }
  }

  const po = pescocoEOmbro(aneis, alturaCm);
  const encostado = new Set<Anel>(); // anéis em que o braço encosta no tronco na foto de frente
  const bracos = acharBracos(s, n, alturaCm, kF, kC, aneis, po.yOmbro, encostado);
  pernasSemRoupaLarga(aneis);
  padronizarPernas(aneis, alturaCm);
  // segunda passada, mais suave (tira os degraus entre os anéis)
  for (const qt of [1, 2] as const) {
    const idx = series(qt);
    for (let j = 0; j < qt; j++) for (const campo of ['cx', 'cz', 'rx', 'rz'] as const) {
      const v = suavizarG(idx.map((i) => aneis[i].e[j][campo]), 2);
      idx.forEach((i, k) => { aneis[i].e[j][campo] = v[k]; });
    }
  }
  limitarProfundidadeDoTronco(aneis, alturaCm);
  if (po.yP != null) cabecaSuave(aneis, alturaCm, po.yP, po.yOmbro);
  const temDiagonais = extras.some((x) => ANGULOS[x.pose] % 90 !== 0);
  const ajustePeso = ajustarPeloPeso({ alturaCm, aneis, bracos }, perfil.peso, perfil.idade, temDiagonais);
  medirFitas(aneis, [...POSES.map((p) => ({ pose: p, sil: s[p] })), ...extras], alturaCm, n, encostado, ajustePeso);

  // centraliza o tronco em z
  const tronco = aneis.filter((a) => a.e.length === 1);
  const mz = tronco.length ? tronco.reduce((a, t) => a + t.e[0].cz, 0) / tronco.length : 0;
  for (const a of aneis) for (const e of a.e) e.cz -= mz;
  for (const b of bracos) for (const a of b) for (const e of a.e) e.cz -= mz;
  return { alturaCm, aneis, bracos, ajustePeso };
}

// ---------------------------------------------------------------- volume e peso

/** Volume do avatar em litros (soma de fatias elípticas: tronco com cabeça, pernas e braços). */
export function volumeLitros(c: Corpo): number {
  const fatias = (serie: { y: number; area: number }[]) => {
    let v = 0;
    for (let j = 0; j + 1 < serie.length; j++) v += (Math.abs(serie[j].y - serie[j + 1].y) * (serie[j].area + serie[j + 1].area)) / 2;
    return v;
  };
  const area = (e: Elipse) => Math.PI * e.rx * e.rz;
  let cm3 = fatias(c.aneis.filter((a) => a.e.length === 1).map((a) => ({ y: a.y, area: area(a.e[0]) })));
  cm3 += fatias(c.aneis.filter((a) => a.e.length === 2).map((a) => ({ y: a.y, area: area(a.e[0]) + area(a.e[1]) })));
  for (const b of c.bracos ?? []) cm3 += fatias(b.map((a) => ({ y: a.y, area: Math.PI * a.e[0].rz * a.e[0].rz })));
  return cm3 / 1000;
}

/**
 * Volume esperado pelo peso: gordura corporal estimada pelo IMC e pela idade (Deurenberg, mulheres)
 * e densidade do corpo pela fórmula de Siri. Sem idade, usa 30 anos.
 */
export function volumeEsperadoLitros(pesoKg: number, alturaCm: number, idade = 30): number {
  const imc = pesoKg / (alturaCm / 100) ** 2;
  const gordura = Math.min(55, Math.max(8, 1.2 * imc + 0.23 * idade - 5.4));
  const densidade = 495 / (gordura + 450); // kg/L
  return pesoKg / densidade;
}

/**
 * A profundidade (foto de lado) é a medida mais incerta: braço na frente do corpo, postura, respiração.
 * Com só 4 fotos, o peso corrige a profundidade de tronco e pernas para o volume bater com o esperado,
 * pela metade da diferença e no máximo 8%. Com diagonais as fotos já fecham a forma: nada muda.
 * Devolve o fator aplicado (1 = nada).
 */
function ajustarPeloPeso(c: Corpo, peso: number | undefined, idade: number | undefined, temDiagonais: boolean): number {
  if (!peso || temDiagonais) return 1;
  const atual = volumeLitros(c);
  if (!(atual > 0)) return 1;
  const f = Math.min(1.08, Math.max(0.92, Math.sqrt(volumeEsperadoLitros(peso, c.alturaCm, idade) / atual)));
  for (const a of c.aneis) for (const e of a.e) e.rz *= f;
  for (const b of c.bracos ?? []) for (const a of b) for (const e of a.e) e.rz *= f; // o volume conta os braços
  return f;
}

// ---------------------------------------------------------------- medidas

export const perimetroElipse = (a: number, b: number) =>
  Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));

function perimetroNoAnel(a: Anel): number {
  if (a.fita) return a.fita;
  if (a.e.length === 1) return perimetroElipse(a.e[0].rx, a.e[0].rz);
  const x0 = Math.min(...a.e.map((e) => e.cx - e.rx)), x1 = Math.max(...a.e.map((e) => e.cx + e.rx));
  return perimetroElipse((x1 - x0) / 2, Math.max(...a.e.map((e) => e.rz)));
}

/** Busto, cintura e quadril (cm), procurados em faixas de altura típicas. */
export function medidas(c: Corpo): Medidas {
  const faixa = (a: number, b: number) => c.aneis.filter((x) => x.y >= c.alturaCm * a && x.y <= c.alturaCm * b).map(perimetroNoAnel);
  const maxOu0 = (v: number[]) => (v.length ? Math.max(...v) : 0);
  const minOu0 = (v: number[]) => (v.length ? Math.min(...v) : 0);
  return {
    busto: Math.round(maxOu0(faixa(0.69, 0.76))),
    cintura: Math.round(minOu0(faixa(0.59, 0.66))),
    quadril: Math.round(maxOu0(faixa(0.47, 0.56))),
  };
}
