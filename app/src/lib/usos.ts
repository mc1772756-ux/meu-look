/**
 * Calendário de looks e peças paradas: o que ela vestiu em cada dia (tudo no aparelho),
 * usado para avisar de peças sem uso e para não repetir looks nas sugestões.
 */
import type { Peca } from './armazenamento';

export type Uso = { id: string; dia: string; pecas: string[]; combinacao?: string };

const DIA_MS = 86400000;
const pad = (n: number) => String(n).padStart(2, '0');
/** Dia no formato AAAA-MM-DD, no fuso do aparelho. */
export const diaISO = (d: Date = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ehDia = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
/** Número de dias inteiros (meio-dia UTC evita problema de horário de verão). */
const numDia = (iso: string) => { const [a, m, d] = iso.split('-').map(Number); return Math.round(Date.UTC(a, m - 1, d) / DIA_MS); };
export const diasEntre = (de: string, ate: string) => numDia(ate) - numDia(de);

/** Último dia em que a peça foi usada (só registros até `hoje`). */
export function ultimoUso(id: string, usos: Uso[], hoje = diaISO()): string | undefined {
  let r: string | undefined;
  for (const u of usos) if (ehDia(u.dia) && u.dia <= hoje && u.pecas.includes(id) && (!r || u.dia > r)) r = u.dia;
  return r;
}

export type Parada = { peca: Peca; dias: number; nunca: boolean };

/**
 * Peças sem uso há `minDias` ou mais. Peça que nunca foi registrada conta a partir do dia em que entrou
 * no guarda-roupa (peça nova não aparece como parada).
 */
export function pecasParadas(pecas: Peca[], usos: Uso[], minDias = 60, hoje = diaISO(), agora = Date.now()): Parada[] {
  const r: Parada[] = [];
  for (const peca of pecas) {
    const u = ultimoUso(peca.id, usos, hoje);
    const dias = u ? diasEntre(u, hoje) : diasEntre(diaISO(new Date(peca.criadaEm || agora)), hoje);
    if (dias >= minDias) r.push({ peca, dias, nunca: !u });
  }
  return r.sort((a, b) => b.dias - a.dias);
}

const PAPEIS_BASE = new Set(['Parte de cima', 'Parte de baixo', 'Peça inteira', 'Moda praia']);
const JANELA_LOOK = 14, JANELA_PECA = 3;

/**
 * Quanto um look repete o que ela vestiu há pouco: mesma base (cima+baixo, peça inteira…) nos últimos
 * 14 dias pesa muito; peça de base usada nos últimos 3 dias pesa pouco. Calçado e acessório podem repetir.
 */
export function repeticao(pecas: Peca[], usos: Uso[], hoje = diaISO()): { pontos: number; alertas: string[] } {
  const base = pecas.filter((p) => PAPEIS_BASE.has(p.categoria)).map((p) => p.id);
  if (!base.length) return { pontos: 0, alertas: [] };
  let pontos = 0;
  const alertas: string[] = [];
  let igual: number | undefined;
  const recente = new Map<string, number>();
  for (const u of usos) {
    if (!ehDia(u.dia)) continue;
    const d = diasEntre(u.dia, hoje);
    if (d < 0 || d > JANELA_LOOK) continue;
    const ub = u.pecas.filter((i) => base.includes(i));
    if (ub.length === base.length && u.pecas.length >= base.length && base.every((i) => u.pecas.includes(i))) igual = Math.min(igual ?? d, d);
    if (d <= JANELA_PECA) for (const i of ub) recente.set(i, Math.min(recente.get(i) ?? d, d));
  }
  const quando = (d: number) => (d === 0 ? 'hoje' : d === 1 ? 'ontem' : `há ${d} dias`);
  if (igual !== undefined) { pontos -= 8; alertas.push(`Você já usou este look ${quando(igual)}.`); }
  else if (recente.size) {
    pontos -= 1.5 * recente.size;
    const nomes = pecas.filter((p) => recente.has(p.id)).map((p) => `${(p.nome || p.tipo || p.categoria).toLowerCase()} (${quando(recente.get(p.id)!)})`);
    alertas.push(`Já usou ${nomes.join(', ')}.`);
  }
  return { pontos, alertas };
}
