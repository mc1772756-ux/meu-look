// Avatar a partir da malha humana do MakeHuman (CC0), ajustada às medidas do Corpo (altura, tronco, pernas).
// Os dados vêm de experimentos/humano/prep.py. Offline e sem dependências.
import { HUMANO_B64, HUMANO_META } from './humanoDados';
import { cascar, type Saida } from './casca';
import { normaisDosVertices, type Esqueleto, type Malha } from './malha';
import { type Corpo } from './corpo';

const ALF = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function base64(s: string): Uint8Array {
  const tab = new Int16Array(128).fill(-1);
  for (let i = 0; i < 64; i++) tab[ALF.charCodeAt(i)] = i;
  const n = s.length, pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((n * 3) / 4 - pad);
  let o = 0;
  for (let i = 0; i < n; i += 4) {
    const v = (tab[s.charCodeAt(i)] << 18) | (tab[s.charCodeAt(i + 1)] << 12) | ((tab[s.charCodeAt(i + 2)] & 63) << 6) | (tab[s.charCodeAt(i + 3)] & 63);
    if (o < out.length) out[o++] = (v >> 16) & 255;
    if (o < out.length) out[o++] = (v >> 8) & 255;
    if (o < out.length) out[o++] = v & 255;
  }
  return out;
}

type Modelo = { pos: Float32Array; tris: Uint32Array; parte: Uint8Array; cor: Uint8Array };
let cache: Modelo | null = null;
function modelo(): Modelo {
  if (cache) return cache;
  const { nv, nt, esc } = HUMANO_META;
  const b = base64(HUMANO_B64);
  let o = 0;
  const q = new Int16Array(b.buffer.slice(o, o + nv * 6)); o += nv * 6;
  const f = new Uint16Array(b.buffer.slice(o, o + nt * 6)); o += nt * 6;
  const parte = b.slice(o, o + nv); o += nv;
  const cor = b.slice(o, o + nv * 3);
  const pos = new Float32Array(nv * 3);
  for (let i = 0; i < pos.length; i++) pos[i] = (q[i] / esc) * 10; // dm → cm
  cache = { pos, tris: Uint32Array.from(f), parte, cor };
  return cache;
}

/** Interpola y em séries ordenadas (fora do intervalo, fica no extremo). */
function interp(ys: number[], vs: number[], y: number): number {
  const n = ys.length;
  if (!n) return 0;
  if (y <= ys[0]) return vs[0];
  if (y >= ys[n - 1]) return vs[n - 1];
  let j = 1;
  while (ys[j] < y) j++;
  const t = (y - ys[j - 1]) / (ys[j] - ys[j - 1] || 1);
  return vs[j - 1] + (vs[j] - vs[j - 1]) * t;
}

type Faixas = { y0: number; cx: number[]; cz: number[]; rx: number[]; rz: number[] };
const PASSO = 1; // cm

/** Largura/profundidade da malha por faixa de 1 cm (suavizada), para os vértices em `sel`. */
function faixas(pos: Float32Array, tris: Uint32Array, sel: (i: number) => boolean, altura: number, centrado = false): Faixas {
  const n = Math.ceil(altura / PASSO) + 1;
  const mn = (k: number) => new Array<number>(n).fill(k);
  const x0 = mn(Infinity), x1 = mn(-Infinity), z0 = mn(Infinity), z1 = mn(-Infinity);
  const ponto = (x: number, y: number, z: number) => {
    const k = Math.max(0, Math.min(n - 1, Math.round(y / PASSO)));
    x0[k] = Math.min(x0[k], x); x1[k] = Math.max(x1[k], x); z0[k] = Math.min(z0[k], z); z1[k] = Math.max(z1[k], z);
  };
  // pontos ao longo das arestas dos triângulos (a malha decimada tem triângulos longos: só os vértices não bastam)
  for (let t = 0; t < tris.length; t += 3) {
    const v = [tris[t], tris[t + 1], tris[t + 2]];
    if (!v.every(sel)) continue;
    for (let e = 0; e < 3; e++) {
      const a = v[e] * 3, b = v[(e + 1) % 3] * 3, passos = Math.max(1, Math.ceil(Math.abs(pos[b + 1] - pos[a + 1]) / (PASSO * 0.5)));
      for (let s = 0; s <= passos; s++) { const u = s / passos; ponto(pos[a] + (pos[b] - pos[a]) * u, pos[a + 1] + (pos[b + 1] - pos[a + 1]) * u, pos[a + 2] + (pos[b + 2] - pos[a + 2]) * u); }
    }
  }
  if (centrado) for (let k = 0; k < n; k++) if (isFinite(x0[k])) { const m = Math.max(Math.abs(x0[k]), Math.abs(x1[k])); x0[k] = -m; x1[k] = m; } // tronco simétrico, centro em x = 0
  const vazio = (k: number) => !isFinite(x0[k]);
  const idx = Array.from({ length: n }, (_, k) => k).filter((k) => !vazio(k));
  const ys = idx.map((k) => k * PASSO);
  const pega = (a: number[], b: number[], f: (u: number, v: number) => number) => Array.from({ length: n }, (_, k) => interp(ys, idx.map((i) => f(a[i], b[i])), k * PASSO));
  const suave = (v: number[]) => {
    let r = v;
    for (let it = 0; it < 6; it++) r = r.map((_, k) => (r[Math.max(0, k - 1)] + 2 * r[k] + r[Math.min(n - 1, k + 1)]) / 4);
    return r;
  };
  return {
    y0: 0,
    cx: suave(pega(x0, x1, (a, b) => (a + b) / 2)), cz: suave(pega(z0, z1, (a, b) => (a + b) / 2)),
    rx: suave(pega(x0, x1, (a, b) => (b - a) / 2)), rz: suave(pega(z0, z1, (a, b) => (b - a) / 2)),
  };
}
const EIXOS = new Map<number, number[]>();
const F = (f: Faixas, k: 'cx' | 'cz' | 'rx' | 'rz', y: number) => {
  const n = f.cx.length;
  let ys = EIXOS.get(n);
  if (!ys) { ys = Array.from({ length: n }, (_, i) => i * PASSO); EIXOS.set(n, ys); }
  return interp(ys, f[k], y);
};

export type OpcoesHumano = { pele?: number[]; cabelo?: number[]; roupaIntima?: boolean; corIntima?: number[]; /** 0 = malha original, 1 = segue as medidas do Corpo */ ajuste?: number };
export const CABELO_PADRAO = [58, 40, 32];
export const ROUPA_INTIMA = [236, 232, 226];

export function gerarMalhaHumana(c: Corpo, op: OpcoesHumano = {}): Malha {
  const m = modelo(), nv = m.parte.length;
  const J = HUMANO_META.juntas as unknown as Record<string, number[]>;
  // 1) escala uniforme até a altura, pés no chão
  let ymin = Infinity, ymax = -Infinity;
  for (let i = 0; i < HUMANO_META.nCorpo; i++) { ymin = Math.min(ymin, m.pos[i * 3 + 1]); ymax = Math.max(ymax, m.pos[i * 3 + 1]); }
  const s = c.alturaCm / Math.max(1e-6, ymax - ymin);
  const pos = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) { pos[i * 3] = m.pos[i * 3] * s; pos[i * 3 + 1] = (m.pos[i * 3 + 1] - ymin) * s; pos[i * 3 + 2] = m.pos[i * 3 + 2] * s; }
  const jun = (k: string): [number, number, number] => [J[k][0] * 10 * s, (J[k][1] * 10 - ymin) * s, J[k][2] * 10 * s];
  const yNeck = jun('neck')[1], yVir = (HUMANO_META.virilha * 10 - ymin) * s;

  // 2) ajusta tronco e pernas às elipses do Corpo
  const tr = c.aneis.filter((a) => a.e.length === 1);
  const trY = tr.map((a) => a.y);
  const alvoTr = (k: 'cx' | 'cz' | 'rx' | 'rz', y: number) => interp(trY, tr.map((a) => a.e[0][k]), y);
  const pernas = [0, 1].map((j) => c.aneis.filter((a) => a.e.length === 2).sort((a, b) => a.y - b.y).map((a) => ({ y: a.y, e: a.e[j] })));
  const ftr = faixas(pos, m.tris, (i) => m.parte[i] === 0 && i < HUMANO_META.nCorpo && pos[i * 3 + 1] > yVir - 3, c.alturaCm, true);
  // as duas pernas da malha não são simétricas (decimação): mede a perna esquerda (x<0) espelhando a outra
  const posE = Float32Array.from(pos);
  for (let i = 0; i < nv; i++) if (m.parte[i] === 2) posE[i * 3] = -posE[i * 3];
  const fp0 = faixas(posE, m.tris, (i) => m.parte[i] === 1 || m.parte[i] === 2, c.alturaCm);
  const fpe = [fp0, { ...fp0, cx: fp0.cx.map((v) => -v) }];
  const lim = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  const yTornoz = jun('l-ankle')[1];

  type Ajuste = { cx0: number; cz0: number; cx: number; cz: number; fx: number; fz: number };
  const N = Math.ceil(c.alturaCm / PASSO) + 1;
  const suaviza = (v: number[], vezes: number) => {
    let r = v;
    for (let it = 0; it < vezes; it++) r = r.map((_, k) => (r[Math.max(0, k - 1)] + 2 * r[k] + r[Math.min(N - 1, k + 1)]) / 4);
    return r;
  };
  /** Tabela de ajuste por faixa de 1 cm: fatores de escala e deslocamento do centro, suaves e limitados. */
  const tabela = (f: Faixas, alvo: (k: 'cx' | 'cz' | 'rx' | 'rz', y: number) => number, lo: number, hi: number, desl: number, w: (y: number) => number) => {
    const ks = Array.from({ length: N }, (_, i) => i);
    const fx = suaviza(ks.map((i) => lim(alvo('rx', i * PASSO) / (F(f, 'rx', i * PASSO) || 1), lo, hi)), 8);
    const fz = suaviza(ks.map((i) => lim(alvo('rz', i * PASSO) / (F(f, 'rz', i * PASSO) || 1), lo, hi)), 8);
    const dx = suaviza(ks.map((i) => (alvo('cx', i * PASSO) - F(f, 'cx', i * PASSO)) * desl), 8);
    const dz = suaviza(ks.map((i) => (alvo('cz', i * PASSO) - F(f, 'cz', i * PASSO)) * desl), 8);
    return (y: number): Ajuste => {
      const t = (v: number[]) => interp(ks.map((i) => i * PASSO), v, y), ww = w(y) * (op.ajuste ?? 1);
      const cx0 = F(f, 'cx', y), cz0 = F(f, 'cz', y);
      return { cx0, cz0, cx: cx0 + t(dx) * ww, cz: cz0 + t(dz) * ww, fx: 1 + (t(fx) - 1) * ww, fz: 1 + (t(fz) - 1) * ww };
    };
  };
  const topoTr = trY[trY.length - 1] ?? c.alturaCm;
  const tTronco = tabela(ftr, (k, y) => alvoTr(k, Math.min(y, topoTr)), 0.7, 1.7, 0.5, (y) => (y > yNeck ? lim(1 - (y - yNeck) / 6, 0, 1) * 0.5 : 1));
  const tPerna = [0, 1].map((j) => tabela(fpe[j], (k, y) => interp(pernas[j].map((a) => a.y), pernas[j].map((a) => a.e[k]), y), 0.75, 1.5, 0, (y) => lim((y - yTornoz) / 6, 0, 1)));
  const ajusteTronco = tTronco;
  const ajustePerna = (j: number, y: number) => tPerna[j](y);
  const aplica = (a: Ajuste, p: number[]): [number, number, number] => [a.cx + (p[0] - a.cx0) * a.fx, p[1], a.cz + (p[2] - a.cz0) * a.fz];
  // na virilha/quadril, tronco e perna se misturam (16 cm), sem degrau entre os dois ajustes
  const ponto = (p: number[], parte: number): [number, number, number] => {
    const s = lim((p[1] - (yVir - 8)) / 16, 0, 1);
    if (s >= 1 && !(parte === 1 || parte === 2)) return aplica(ajusteTronco(p[1]), p);
    const j = parte === 1 || parte === 2 ? parte - 1 : p[0] < 0 ? 0 : 1;
    const L = aplica(ajustePerna(j, p[1]), p);
    if (s <= 0) return L;
    const T = aplica(ajusteTronco(p[1]), p);
    return [L[0] + (T[0] - L[0]) * s, L[1], L[2] + (T[2] - L[2]) * s];
  };

  const out = new Float32Array(nv * 3);
  const braco = (j: number) => jun(j === 0 ? 'r-shoulder' : 'l-shoulder');
  const desloc = [0, 1].map((j) => { const o = braco(j), n = ponto(o, 0); return [n[0] - o[0], n[1] - o[1], n[2] - o[2]]; });
  for (let i = 0; i < nv; i++) {
    const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], pa = m.parte[i];
    let q: number[];
    if (pa === 3 || pa === 4) { const d = desloc[pa - 3]; q = [p[0] + d[0], p[1] + d[1], p[2] + d[2]]; } // braço inteiro acompanha o ombro
    else q = ponto(p, pa);
    out[i * 3] = q[0]; out[i * 3 + 1] = q[1]; out[i * 3 + 2] = q[2];
  }

  // 3) esqueleto (x < 0 = índice 0, como em gerarMalha)
  const E: Esqueleto = { pernas: [], bracos: [null, null] };
  for (const j of [0, 1]) {
    const L = j === 0 ? 'r' : 'l';
    E.pernas.push({ quadril: ponto(jun(`${L}-upper-leg`), j + 1), joelho: ponto(jun(`${L}-knee`), j + 1) });
    const ombro = ponto(jun(`${L}-shoulder`), 0), cot = (() => { const d = desloc[j], e = jun(`${L}-elbow`); return [e[0] + d[0], e[1] + d[1], e[2] + d[2]] as [number, number, number]; })();
    const tip = (() => { const d = desloc[j], e = jun(`${L}-tip`); return [e[0] + d[0], e[1] + d[1], e[2] + d[2]]; })();
    const dx = Math.abs(tip[0] - ombro[0]), dy = ombro[1] - tip[1];
    E.bracos[j] = { ombro, cotovelo: cot, ang: Math.atan2(dx, dy), comp: Math.hypot(dx, dy), lado: j === 0 ? -1 : 1 };
  }

  // 4) peso de mistura nas juntas (ombro e quadril giram só a malha longe do tronco)
  const peso = new Float32Array(nv).fill(1);
  for (let i = 0; i < nv; i++) {
    const pa = m.parte[i], y = out[i * 3 + 1];
    if (pa === 1 || pa === 2) { const q = E.pernas[pa - 1].quadril; peso[i] = lim((q[1] + 8 - y) / 18, 0, 1); }
    else if (pa === 3 || pa === 4) {
      const o = E.bracos[pa - 3]!.ombro, d = Math.hypot(out[i * 3] - o[0], y - o[1], out[i * 3 + 2] - o[2]);
      peso[i] = lim((d - 1) / 6, 0, 1);
    }
  }

  // 5) cor: pele (tom ajustável), olhos vêm do modelo
  const cor = new Uint8Array(m.cor);
  const pele = op.pele && op.pele.length >= 3 && op.pele.every(Number.isFinite) ? op.pele : [226, 178, 158], base0 = [226, 178, 158];
  const cabelo = op.cabelo ?? CABELO_PADRAO;
  for (let i = 0; i < HUMANO_META.nCorpo; i++)
    for (let k = 0; k < 3; k++) cor[i * 3 + k] = Math.round(lim((m.cor[i * 3 + k] * pele[k]) / base0[k], 0, 255));
  const mistura = (i: number, c2: number[], t: number) => { for (let k = 0; k < 3; k++) cor[i * 3 + k] = Math.round(cor[i * 3 + k] * (1 - t) + c2[k] * t); };

  // pontos de referência do rosto (cm, já ajustados)
  let eyeY = 0, ne = 0, topo = 0;
  for (let i = HUMANO_META.nCorpo; i < nv; i++) { eyeY += out[i * 3 + 1]; ne++; }
  eyeY /= Math.max(1, ne);
  for (let i = 0; i < HUMANO_META.nCorpo; i++) topo = Math.max(topo, out[i * 3 + 1]);
  let zc = 0, nz = 0, zf = -Infinity, xw = 0;
  for (let i = 0; i < HUMANO_META.nCorpo; i++) if (m.parte[i] === 0 && out[i * 3 + 1] > eyeY - 3) { zc += out[i * 3 + 2]; nz++; zf = Math.max(zf, out[i * 3 + 2]); xw = Math.max(xw, Math.abs(out[i * 3])); }
  zc /= Math.max(1, nz);
  let chin = Infinity;
  for (let i = 0; i < HUMANO_META.nCorpo; i++) if (m.parte[i] === 0 && out[i * 3 + 1] > yNeck + 1 && out[i * 3 + 1] < eyeY && out[i * 3 + 2] > zc + (zf - zc) * 0.5) chin = Math.min(chin, out[i * 3 + 1]);
  const D = eyeY - (isFinite(chin) ? chin : eyeY - 11), yBoca = eyeY - 0.6 * D, profF = zf - zc;
  let zn = 0, nn = 0;
  for (let i = 0; i < HUMANO_META.nCorpo; i++) if (m.parte[i] === 0 && out[i * 3 + 1] > yNeck && out[i * 3 + 1] < yNeck + 3) { zn += out[i * 3 + 2]; nn++; }
  const zNuca = zn / Math.max(1, nn) - 0.3;
  // testa: o MakeHuman neutro vem com a sobrancelha franzida; alisa só essa faixa (Laplaciano leve)
  {
    const yb0 = eyeY + 0.03 * D, yb1 = eyeY + 0.3 * D;
    const alvo = new Uint8Array(nv);
    for (let i = 0; i < HUMANO_META.nCorpo; i++) if (m.parte[i] === 0 && out[i * 3 + 1] > yb0 && out[i * 3 + 1] < yb1 && out[i * 3 + 2] > zc + profF * 0.2 && Math.abs(out[i * 3]) < 6.5) alvo[i] = 1;
    const viz: number[][] = Array.from({ length: nv }, () => []);
    for (let t = 0; t < m.tris.length; t += 3) for (let k = 0; k < 3; k++) { const a = m.tris[t + k], b = m.tris[t + (k + 1) % 3]; if (alvo[a]) viz[a].push(b); if (alvo[b]) viz[b].push(a); }
    for (let it = 0; it < 4; it++) {
      const nova = Float32Array.from(out);
      for (let i = 0; i < nv; i++) if (alvo[i] && viz[i].length) {
        const f = Math.min(1, Math.max(0, 1 - Math.abs(out[i * 3 + 1] - (yb0 + yb1) / 2) / ((yb1 - yb0) / 2))) * 0.6; // mais forte no meio da faixa
        for (let c = 0; c < 3; c++) { let s = 0; for (const j of viz[i]) s += out[j * 3 + c]; nova[i * 3 + c] = out[i * 3 + c] + (s / viz[i].length - out[i * 3 + c]) * f; }
      }
      out.set(nova);
    }
  }
  const LABIO = [178, 84, 94], SOBR = cabelo.map((v) => v * 0.85 + 8);
  for (let i = 0; i < HUMANO_META.nCorpo; i++) {
    const x = Math.abs(out[i * 3]), y = out[i * 3 + 1], z = out[i * 3 + 2];
    if (m.parte[i] !== 0 || z < zc + profF * 0.45 || y < yNeck) continue;
    if (x < 2.7 && Math.abs(y - yBoca) < D * 0.065) mistura(i, [...LABIO.map((v, k) => v * 0.6 + pele[k] * 0.4)], 0.7 - (Math.abs(y - yBoca) / (D * 0.065)) * 0.4 - (x / 2.7) * 0.25);
    else if (x > 0.8 && x < 4.4 && Math.abs(y - (eyeY + 0.13 * D)) < D * 0.035) mistura(i, SOBR, 0.22);
    else if (x > 2.2 && x < 5 && Math.abs(y - (eyeY - 0.35 * D)) < D * 0.2) mistura(i, [226, 140, 130], 0.12); // bochecha
  }

  // 6) cascas finas sobre a malha: cabelo e roupa íntima (triângulos copiados e afastados pela normal)
  const mal: Malha = { pos: out, tris: m.tris, parte: new Uint8Array(m.parte), esqueleto: E, cor, peso };
  const normais = normaisDosVertices(mal);
  const Hh = c.alturaCm, yCintura = Hh * 0.62;
  type Casca = { campo: (i: number) => number; grosso: (i: number) => number; cor: number[]; mat: number };
  const cascas: Casca[] = [];
  const zr = (i: number) => (out[i * 3 + 2] - zc) / Math.max(1, profF);
  const yTemplo = eyeY + 0.3 * (topo - eyeY), yFrente = eyeY + 0.56 * (topo - eyeY), yTras = yNeck - 8;
  cascas.push({
    campo: (i) => {
      if (i >= HUMANO_META.nCorpo || m.parte[i] !== 0) return -1;
      const y = out[i * 3 + 1], r = zr(i), x = Math.abs(out[i * 3]);
      if (y < yNeck - 9) return -1;
      // linha do cabelo em função do ângulo em volta da cabeça: testa alta, têmporas acima da orelha, nuca baixa
      const ang = Math.abs(Math.atan2(out[i * 3], out[i * 3 + 2] - zc)); // 0 = frente, π = atrás
      const sm = (e0: number, e1: number, v: number) => { const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
      const lim0 = ang < Math.PI * 0.5
        ? yFrente + (yTemplo - yFrente) * sm(0.15 * Math.PI, 0.5 * Math.PI, ang)
        : yTemplo + (yTras - yTemplo) * sm(0.7 * Math.PI, 0.92 * Math.PI, ang);
      let f = y - lim0;
      if (y < eyeY - 0.5 * D) f = Math.min(f, 3.8 - x, (-0.7 - r) * 10); // nuca: só atrás e estreito
      return f;
    },
    grosso: (i) => (out[i * 3 + 1] > yNeck + 4 ? 0.7 : 1.4), cor: cabelo, mat: 1,
  });
  if (op.roupaIntima !== false) {
    const intima = op.corIntima ?? ROUPA_INTIMA;
    cascas.push({
      campo: (i) => {
        if (i >= HUMANO_META.nCorpo) return -1;
        const y = out[i * 3 + 1], pa = m.parte[i];
        if (pa === 0) return Math.min(y - (yVir - 2), Hh * 0.545 - y);
        if (pa === 1 || pa === 2) return y - (yVir - 3.5);
        return -1;
      }, grosso: () => 0.6, cor: intima, mat: 2,
    });
    cascas.push({ campo: (i) => (i < HUMANO_META.nCorpo && m.parte[i] === 0 ? Math.min(out[i * 3 + 1] - Hh * 0.675, Hh * 0.745 - out[i * 3 + 1]) : -1), grosso: () => 0.6, cor: intima, mat: 2 });
  }
  const sai: Saida = { pos: Array.from(out), tris: Array.from(m.tris), parte: Array.from(m.parte), cor: Array.from(cor), peso: Array.from(peso), mat: Array.from({ length: nv }, (_, i) => (i >= HUMANO_META.nCorpo ? 3 : 0)) };
  for (const cs of cascas) cascar(mal, normais, cs.campo, cs.grosso, () => cs.cor, sai, cs.mat);
  return { pos: new Float32Array(sai.pos), tris: Uint32Array.from(sai.tris), parte: Uint8Array.from(sai.parte), esqueleto: E, cor: Uint8Array.from(sai.cor), peso: Float32Array.from(sai.peso), mat: Uint8Array.from(sai.mat) };
}
