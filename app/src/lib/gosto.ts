/**
 * Gosto da usuária, aprendido no próprio celular a partir do que ela fez:
 * gostei (+1), neutro (0) ou não gostei (−1) numa combinação, e fotos reais dela vestindo o look
 * (valem o dobro: mostram o que ela de fato usa). Combinações salvas contam como um "gostei" fraco.
 *
 * O modelo soma pesos para o que aparece junto nos looks avaliados: a peça, o par de peças,
 * o par de cores e o par de tipos (esses dois generalizam para peças novas), e o tipo na ocasião.
 * Avaliações antigas pesam menos (meia-vida de 60 dias).
 */
import type { Peca } from './armazenamento';

export type Nota = -1 | 0 | 1;
export type Registro = {
  id: string; pecas: string[]; nota: Nota; criadoEm: number;
  /** Existe foto real dela com o look. */
  foto?: boolean;
  /** Só salvou (sem avaliar): sinal fraco. */
  salvo?: boolean;
  ocasiao?: string;
  /** Combinação salva a que o registro se refere (para atualizar em vez de repetir). */
  combinacao?: string;
};

type Tabela = Record<string, number>;
export type Gosto = { peca: Tabela; par: Tabela; cores: Tabela; tipos: Tabela; ocTipo: Tabela; total: number };

const MEIA_VIDA = 60 * 24 * 3600 * 1000;
const par = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const somar = (t: Tabela, k: string, v: number) => { t[k] = (t[k] ?? 0) + v; };

/** Peso de um registro: nota × (foto vale 2, só salvo vale 0,5) × idade. */
export function pesoDoRegistro(r: Registro, agora = Date.now()): number {
  const base = r.foto ? (r.nota === 0 ? 1 : r.nota * 2) : r.salvo && r.nota === 0 ? 0.5 : r.nota;
  return base * 0.5 ** (Math.max(0, agora - r.criadoEm) / MEIA_VIDA);
}

export function treinarGosto(registros: Registro[], pecas: Peca[], agora = Date.now()): Gosto {
  const g: Gosto = { peca: {}, par: {}, cores: {}, tipos: {}, ocTipo: {}, total: 0 };
  const porId = new Map(pecas.map((p) => [p.id, p]));
  for (const r of registros) {
    const w = pesoDoRegistro(r, agora);
    if (!w) continue;
    const ps = r.pecas.map((i) => porId.get(i)).filter((p): p is Peca => !!p);
    if (ps.length < 1) continue;
    g.total++;
    for (const p of ps) {
      somar(g.peca, p.id, w);
      if (r.ocasiao) somar(g.ocTipo, `${r.ocasiao}|${p.tipo ?? p.categoria}`, w);
    }
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], b = ps[j];
      somar(g.par, par(a.id, b.id), w);
      if (a.cores?.[0] && b.cores?.[0]) somar(g.cores, par(a.cores[0], b.cores[0]), w);
      somar(g.tipos, par(a.tipo ?? a.categoria, b.tipo ?? b.categoria), w);
    }
  }
  return g;
}

export type Afinidade = { pontos: number; motivo?: string; alerta?: string };

/** Quanto um look se parece com o que ela curtiu (positivo) ou não curtiu (negativo). Vai de −4 a 4. */
export function afinidade(g: Gosto | undefined, ps: Peca[], ocasiao?: string): Afinidade {
  if (!g || !g.total || !ps.length) return { pontos: 0 };
  let s = 0;
  for (const p of ps) {
    s += (g.peca[p.id] ?? 0) * 0.25;
    if (ocasiao) s += (g.ocTipo[`${ocasiao}|${p.tipo ?? p.categoria}`] ?? 0) * 0.3;
  }
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const a = ps[i], b = ps[j];
    s += (g.par[par(a.id, b.id)] ?? 0) * 1;
    if (a.cores?.[0] && b.cores?.[0]) s += (g.cores[par(a.cores[0], b.cores[0])] ?? 0) * 0.35;
    s += (g.tipos[par(a.tipo ?? a.categoria, b.tipo ?? b.categoria)] ?? 0) * 0.25;
  }
  const pontos = 4 * Math.tanh(s / 3);
  if (pontos >= 1) return { pontos, motivo: 'Parecido com looks que você curtiu.' };
  if (pontos <= -1) return { pontos, alerta: 'Lembra combinações que você não curtiu.' };
  return { pontos };
}
