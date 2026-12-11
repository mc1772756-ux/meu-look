/**
 * Combinação de peças: avalia um look (ocasião, clima, estilo e harmonia de cores) e sugere looks
 * com as peças do guarda-roupa. Tudo por regras simples, sem internet (o clima vem de clima.ts).
 */
import type { Peca } from './armazenamento';
import type { Grupo } from './guardaRoupa';
import { avaliarCaimento, type MedidasCorpo } from './caimento';
import { afinidade, type Gosto } from './gosto';
import { notaDaCor, type Paleta } from './paleta';
import { repeticao, type Uso } from './usos';

export const OCASIOES = ['Dia a dia', 'Trabalho', 'Festa', 'Encontro', 'Praia', 'Esporte'] as const;
export type Ocasiao = (typeof OCASIOES)[number];
export const ESTILOS = ['Clássico', 'Casual', 'Romântico', 'Esportivo', 'Moderno'] as const;
export type Estilo = (typeof ESTILOS)[number];
export const CLIMAS = ['Calor', 'Ameno', 'Frio'] as const;
export type Clima = (typeof CLIMAS)[number];

export type Filtros = {
  ocasiao?: Ocasiao; estilo?: Estilo; clima?: Clima; chuva?: boolean;
  /** Medidas da usuária: peças que não serviriam saem das sugestões e geram aviso. */
  corpo?: MedidasCorpo;
  /** O que o app aprendeu com as avaliações e fotos dela. */
  gosto?: Gosto;
  /** Cores que favorecem o tom de pele dela. */
  paleta?: Paleta;
  /** O que ela vestiu nos últimos dias: evita repetir. */
  usos?: Uso[];
  /** Hoje (AAAA-MM-DD); só para testes. */
  hoje?: string;
};

// ---------- o que cada tipo de peça combina ----------
// "ocasiões | estilos | clima", nota de 0 a 2 (ausente = 0).
// Ocasiões: D dia a dia, T trabalho, F festa, E encontro, P praia, S esporte.
// Estilos: c clássico, k casual, r romântico, e esportivo, m moderno. Clima: q calor, a ameno, f frio.
const TABELA: Record<string, string> = {
  Camiseta: 'D2 E1 P1 S1 | k2 e1 m1 | q2 a2 f1',
  Blusa: 'D2 T2 E2 F1 | r2 c1 k1 | q2 a2 f1',
  Camisa: 'D1 T2 E1 F1 | c2 k1 m1 | q1 a2 f2',
  Regata: 'D2 P2 S2 E1 | k2 e2 | q2 a1',
  Cropped: 'D1 F1 E2 P1 | m2 k1 r1 | q2 a1',
  'Tricô': 'D2 T2 E1 | c2 r1 k1 | a2 f2',
  Body: 'D1 T1 F2 E2 | m2 c1 r1 | q2 a2 f1',
  Jaqueta: 'D2 E2 F1 T1 | m2 k2 | a2 f2',
  Casaco: 'D1 T2 E1 F1 | c2 m1 | a1 f2',
  Blazer: 'T2 F1 E1 D1 | c2 m1 | q1 a2 f1',
  'Cardigã': 'D2 T1 E1 | r2 k1 c1 | a2 f2',
  Moletom: 'D2 S2 | k2 e2 | a2 f2',
  Colete: 'D1 T1 E1 | m1 c1 k1 | q1 a2 f1',
  'Calça': 'D2 T2 E1 F1 | c2 k1 m1 | q1 a2 f2',
  Jeans: 'D2 E2 T1 F1 | k2 m1 e1 | q1 a2 f2',
  Legging: 'S2 D1 | e2 k1 | q1 a2 f2',
  Shorts: 'D2 P2 S1 E1 | k2 e1 m1 | q2 a1',
  Bermuda: 'D2 P1 | k2 | q2 a1',
  Saia: 'D2 T1 F2 E2 | r2 c1 m1 | q2 a2 f1',
  Vestido: 'D2 T1 F2 E2 P1 | r2 c1 m1 | q2 a2 f1',
  'Macacão': 'D1 T1 F2 E1 | m2 c1 | q2 a2 f1',
  Jardineira: 'D2 E1 | k2 r1 | q2 a2',
  Conjunto: 'D1 T2 F2 E1 | c2 m1 | q1 a2 f1',
  'Biquíni': 'P2 | k1 r1 m1 e1 | q2',
  'Maiô': 'P2 | c1 r1 m1 | q2',
  'Saída de praia': 'P2 | r1 k1 | q2',
  'Tênis': 'D2 S2 E1 | k2 e2 m1 | q2 a2 f2',
  'Sandália': 'D2 F1 E2 P1 | r2 k1 | q2 a1',
  Salto: 'T1 F2 E2 | c2 r1 m1 | q2 a2 f2',
  Bota: 'D1 T1 E1 F1 | m2 c1 | a2 f2',
  Sapatilha: 'D2 T2 E1 | r2 c1 k1 | q1 a2 f1',
  Chinelo: 'P2 D1 | k2 | q2',
  Bolsa: 'D2 T2 F2 E2 P1 | c1 k1 r1 m1 | q2 a2 f2',
  Cinto: 'D1 T2 F1 E1 | c2 m1 | q2 a2 f2',
  'Chapéu/Boné': 'D1 P2 S1 | k2 e1 | q2 a1',
  'Óculos': 'D2 P2 S1 E1 | m1 k1 | q2 a2 f1',
  Bijuteria: 'D1 T1 F2 E2 | r2 m1 c1 | q2 a2 f2',
  'Lenço': 'D1 T1 E1 | c1 r1 | a2 f2',
  'Relógio': 'D2 T2 E1 | c2 e1 | q2 a2 f2',
};
/** Peça sem tipo: usa uma nota média do grupo. */
const PADRAO_GRUPO: Record<Grupo, string> = {
  'Parte de cima': 'D2 T1 E1 F1 | k1 c1 | q2 a2 f1',
  Casacos: 'D2 T1 E1 | k1 c1 | a2 f2',
  'Parte de baixo': 'D2 T1 E1 F1 | k1 c1 | q1 a2 f2',
  'Peça inteira': 'D2 F1 E1 T1 | r1 c1 | q2 a2 f1',
  'Moda praia': 'P2 | k1 | q2',
  Calçados: 'D2 T1 E1 F1 | k1 c1 | q2 a2 f2',
  Acessórios: 'D1 T1 F1 E1 | k1 c1 | q2 a2 f2',
};

const LETRA_OC: Record<string, Ocasiao> = { D: 'Dia a dia', T: 'Trabalho', F: 'Festa', E: 'Encontro', P: 'Praia', S: 'Esporte' };
const LETRA_EST: Record<string, Estilo> = { c: 'Clássico', k: 'Casual', r: 'Romântico', e: 'Esportivo', m: 'Moderno' };
const LETRA_CLIMA: Record<string, Clima> = { q: 'Calor', a: 'Ameno', f: 'Frio' };

type Notas = { oc: Partial<Record<Ocasiao, number>>; est: Partial<Record<Estilo, number>>; clima: Partial<Record<Clima, number>> };
function ler(linha: string): Notas {
  const [o, e, c] = linha.split('|').map((x) => x.trim().split(/\s+/).filter(Boolean));
  const mapa = <K extends string>(itens: string[], letras: Record<string, K>) =>
    Object.fromEntries(itens.map((i) => [letras[i[0]], Number(i.slice(1))])) as Partial<Record<K, number>>;
  return { oc: mapa(o, LETRA_OC), est: mapa(e, LETRA_EST), clima: mapa(c, LETRA_CLIMA) };
}
const CACHE: Record<string, Notas> = {};
export function notas(p: Pick<Peca, 'categoria' | 'tipo'>): Notas {
  const linha = (p.tipo && TABELA[p.tipo]) || PADRAO_GRUPO[p.categoria] || PADRAO_GRUPO['Parte de cima'];
  return (CACHE[linha] ??= ler(linha));
}

// ---------- papel da peça no look ----------
export type Papel = 'cima' | 'baixo' | 'inteira' | 'banho' | 'saida' | 'casaco' | 'calcado' | 'acessorio';
export function papel(p: Pick<Peca, 'categoria' | 'tipo'>): Papel {
  switch (p.categoria) {
    case 'Parte de cima': return 'cima';
    case 'Parte de baixo': return 'baixo';
    case 'Peça inteira': return 'inteira';
    case 'Moda praia': return p.tipo === 'Saída de praia' ? 'saida' : 'banho';
    case 'Casacos': return 'casaco';
    case 'Calçados': return 'calcado';
    default: return 'acessorio';
  }
}
/** Ordem de vestir no provador (de baixo para cima nas camadas). */
export const ORDEM_VESTIR: Papel[] = ['banho', 'baixo', 'inteira', 'cima', 'saida', 'casaco', 'calcado', 'acessorio'];
export const ordenarParaVestir = <T extends Pick<Peca, 'categoria' | 'tipo'>>(ps: T[]) =>
  [...ps].sort((a, b) => ORDEM_VESTIR.indexOf(papel(a)) - ORDEM_VESTIR.indexOf(papel(b)));

// ---------- harmonia de cores ----------
const MATIZ: Record<string, number> = { Vermelho: 0, Laranja: 30, Amarelo: 55, Verde: 125, Azul: 215, Roxo: 280, Rosa: 335 };
const NEUTRAS = new Set(['Preto', 'Branco', 'Cinza', 'Bege', 'Marrom', 'Jeans']);
const distMatiz = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

export type Harmonia = { pontos: number; motivo?: string; alerta?: string };

/** Avalia as cores principais das peças (a primeira cor de cada uma). */
export function harmonia(cores: (string | undefined)[], estilo?: Estilo): Harmonia {
  const lista = cores.filter((c): c is string => !!c);
  if (lista.length < 2) return { pontos: 0 };
  const estampas = lista.filter((c) => c === 'Estampado').length;
  const vivas = lista.filter((c) => MATIZ[c] !== undefined);
  const distintas = [...new Set(vivas)];
  if (estampas > 1) return { pontos: -2, alerta: 'Duas estampas disputam atenção; troque uma por peça lisa.' };
  if (estampas === 1 && distintas.length > 1) return { pontos: -1, alerta: 'A estampa pede o resto em tons neutros ou numa cor só.' };
  if (estampas === 1) return { pontos: 1.5, motivo: 'Estampa como destaque, com o resto mais calmo.' };
  if (!distintas.length) {
    return { pontos: estilo === 'Clássico' ? 2 : 1, motivo: 'Base neutra: elegante e fácil de combinar.' };
  }
  if (distintas.length === 1) {
    return vivas.length > 1
      ? { pontos: 2, motivo: `Tom sobre tom em ${distintas[0].toLowerCase()}.` }
      : { pontos: 2, motivo: `${distintas[0]} como cor de destaque sobre neutros.` };
  }
  if (distintas.length === 2) {
    const d = distMatiz(MATIZ[distintas[0]], MATIZ[distintas[1]]);
    const par = `${distintas[0].toLowerCase()} e ${distintas[1].toLowerCase()}`;
    if (d <= 60) return { pontos: 1.5, motivo: `Cores vizinhas (${par}) em harmonia análoga.` };
    if (d >= 140) {
      return { pontos: estilo === 'Moderno' ? 2.5 : 1.5, motivo: `Cores complementares (${par}): contraste marcante.` };
    }
    return { pontos: -1, alerta: `${par[0].toUpperCase()}${par.slice(1)} podem brigar; experimente uma delas com neutros.` };
  }
  return { pontos: -1.5, alerta: 'Muitas cores ao mesmo tempo; deixe no máximo duas e complete com neutros.' };
}

// ---------- nota de uma peça e de um look ----------
const PESO = { oc: 2, est: 1.5 };

function notaPeca(p: Peca, f: Filtros): number {
  const n = notas(p);
  let v = 0;
  if (f.ocasiao) v += ((n.oc[f.ocasiao] ?? 0) - 0.5) * PESO.oc;
  if (f.estilo) v += (n.est[f.estilo] ?? 0) * PESO.est;
  if (f.clima) { const c = n.clima[f.clima] ?? 0; v += c === 0 ? -4 : c === 2 ? 1 : 0; }
  if (f.corpo) { const c = avaliarCaimento(p, f.corpo).veredito; if (c === 'pequena' || c === 'grande') v -= 8; }
  if (f.chuva && p.categoria === 'Calçados') v += p.tipo === 'Bota' || p.tipo === 'Tênis' ? 1 : p.tipo === 'Chinelo' || p.tipo === 'Sandália' ? -1 : 0;
  return v;
}

export type Avaliacao = { pontos: number; motivos: string[]; alertas: string[] };

const nomePeca = (p: Peca) => (p.nome || p.tipo || p.categoria).toLowerCase();

/** Avalia um look montado (pela usuária ou pelo app). */
export function avaliarLook(pecas: Peca[], f: Filtros = {}): Avaliacao {
  const motivos: string[] = [], alertas: string[] = [];
  let pontos = 0;
  for (const p of pecas) pontos += notaPeca(p, f);
  const papeis = pecas.map(papel);
  const tem = (x: Papel) => papeis.includes(x);

  // estrutura
  if (!pecas.length) return { pontos: 0, motivos, alertas };
  if (tem('inteira') && (tem('cima') || tem('baixo'))) alertas.push('Peça inteira já veste o corpo todo; tire a parte de cima ou de baixo.');
  const corpo = tem('inteira') || tem('banho') || (tem('cima') && tem('baixo'));
  if (!corpo) alertas.push(tem('cima') ? 'Falta a parte de baixo.' : tem('baixo') ? 'Falta a parte de cima.' : 'Falta a peça principal do look.');
  if (papeis.filter((x) => x === 'cima').length > 1 && !tem('casaco')) alertas.push('Duas partes de cima: use uma por baixo e outra como camada só se fizer sentido.');
  if (papeis.filter((x) => x === 'baixo').length > 1) alertas.push('Duas partes de baixo no mesmo look.');
  if (papeis.filter((x) => x === 'calcado').length > 1) alertas.push('Escolha um só calçado.');

  // ocasião
  if (f.ocasiao) {
    const ruins = pecas.filter((p) => p.categoria !== 'Acessórios' && (notas(p).oc[f.ocasiao!] ?? 0) === 0);
    if (ruins.length) alertas.push(`${ruins.map(nomePeca).join(', ')} não ${ruins.length > 1 ? 'combinam' : 'combina'} muito com ${f.ocasiao.toLowerCase()}.`);
    else motivos.push(`Peças que funcionam para ${f.ocasiao.toLowerCase()}.`);
  }
  if (f.ocasiao && f.ocasiao !== 'Praia' && tem('banho')) { alertas.push('Moda praia fica para a praia ou piscina.'); pontos -= 6; }

  // clima
  if (f.clima) {
    const ruins = pecas.filter((p) => (notas(p).clima[f.clima!] ?? 0) === 0);
    if (ruins.length) alertas.push(`${ruins.map(nomePeca).join(', ')}: pouco ${f.clima === 'Frio' ? 'quente' : 'fresco'} para o tempo.`);
    if (f.clima === 'Frio') {
      if (tem('casaco')) { pontos += 2; motivos.push('Casaco para o frio.'); } else { pontos -= 2; alertas.push('Está frio: vale levar um casaco.'); }
    }
    if (f.clima === 'Calor' && tem('casaco') && !pecas.some((p) => p.tipo === 'Blazer' || p.tipo === 'Colete')) pontos -= 2;
  }
  if (f.chuva) {
    const aberto = pecas.find((p) => p.tipo === 'Chinelo' || p.tipo === 'Sandália');
    if (aberto) alertas.push(`Previsão de chuva: ${nomePeca(aberto)} pode molhar; tênis ou bota vão melhor.`);
  }

  // caimento
  if (f.corpo) {
    for (const p of pecas) {
      const c = avaliarCaimento(p, f.corpo);
      if (c.veredito === 'pequena') alertas.push(`${nomePeca(p)} pode ficar pequena (${c.detalhes[0]}).`);
      if (c.veredito === 'grande') alertas.push(`${nomePeca(p)} pode ficar grande (${c.detalhes[0]}).`);
    }
  }

  // estilo
  if (f.estilo) {
    const afinadas = pecas.filter((p) => (notas(p).est[f.estilo!] ?? 0) >= 2).length;
    if (afinadas >= Math.max(1, Math.ceil(pecas.length / 3))) motivos.push(`Pegada ${f.estilo.toLowerCase()}.`);
  }

  // cores (acessórios contam menos: só entram se a peça tiver cor viva)
  const h = harmonia(pecas.map((p) => p.cores?.[0]), f.estilo);
  pontos += h.pontos * 1.5;
  if (h.motivo) motivos.unshift(h.motivo);
  if (h.alerta) alertas.push(h.alerta);
  if (!tem('calcado')) pontos -= 1;

  // paleta pessoal: só o que fica perto do rosto (parte de cima, peça inteira, casaco, saída)
  if (f.paleta) {
    const perto = pecas.filter((p) => ['cima', 'inteira', 'casaco', 'saida', 'banho'].includes(papel(p)));
    const n = perto.map((p) => notaDaCor(p.cores?.[0], f.paleta!));
    const bons = n.filter((x) => x > 0).length, ruins = perto.filter((_, i) => n[i] < 0);
    pontos += bons * 1 - ruins.length * 1.5;
    if (ruins.length) alertas.push(`${ruins.map((p) => `${p.cores![0].toLowerCase()} (${nomePeca(p)})`).join(', ')} pouco favorece${ruins.length > 1 ? 'm' : ''} o seu tom de pele.`);
    else if (bons) motivos.push('Cor que favorece o seu tom de pele.');
  }

  // não repetir o que usou há pouco
  if (f.usos?.length) {
    const r = repeticao(pecas, f.usos, f.hoje);
    pontos += r.pontos;
    alertas.push(...r.alertas);
  }

  // gosto aprendido
  const af = afinidade(f.gosto, pecas, f.ocasiao);
  pontos += af.pontos * 1.5;
  if (af.motivo) motivos.unshift(af.motivo);
  if (af.alerta) alertas.push(af.alerta);
  const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  return { pontos, motivos: motivos.map(maiuscula), alertas: alertas.map(maiuscula) };
}

// ---------- sugestões ----------
export type Sugestao = { pecas: Peca[]; avaliacao: Avaliacao };

const MAX_POR_PAPEL = 6;

/**
 * Sugere looks com as peças do guarda-roupa. `fixas` são peças que a usuária já escolheu:
 * entram em todos os looks (serve para "completar" uma combinação).
 */
export function sugerirLooks(todas: Peca[], f: Filtros = {}, quantas = 6, fixas: Peca[] = []): Sugestao[] {
  const porPapel = (x: Papel) => {
    const fixa = fixas.filter((p) => papel(p) === x);
    if (fixa.length) return fixa;
    const ps = todas.filter((p) => papel(p) === x)
      .map((p) => ({ p, n: notaPeca(p, f) }))
      .filter(({ p }) => !f.ocasiao || p.categoria === 'Acessórios' || (notas(p).oc[f.ocasiao] ?? 0) > 0)
      .filter(({ p }) => !f.corpo || !['pequena', 'grande'].includes(avaliarCaimento(p, f.corpo).veredito));
    ps.sort((a, b) => b.n - a.n);
    return ps.slice(0, MAX_POR_PAPEL).map((x) => x.p);
  };
  const papelFixo = new Set(fixas.map(papel));
  const cima = porPapel('cima'), baixo = porPapel('baixo'), inteira = porPapel('inteira');
  const banho = porPapel('banho'), saida = porPapel('saida');
  const casacos = porPapel('casaco'), calcados = porPapel('calcado'), acessorios = porPapel('acessorio');

  // bases: o que veste o corpo
  const bases: Peca[][] = [];
  const querBaseA = !papelFixo.has('inteira') && !papelFixo.has('banho');
  const querBaseB = !papelFixo.has('cima') && !papelFixo.has('baixo') && !papelFixo.has('banho');
  if (querBaseA) for (const c of cima) for (const b of baixo) bases.push([c, b]);
  if (querBaseB) for (const i of inteira) bases.push([i]);
  if ((!f.ocasiao || f.ocasiao === 'Praia') && !papelFixo.has('inteira') && !papelFixo.has('cima')) {
    for (const b of banho) {
      bases.push([b]);
      for (const s of saida.slice(0, 2)) bases.push([b, s]);
      if (!papelFixo.has('banho')) continue;
    }
  }
  // só peças fixas que não formam base (ex.: só um calçado) não impedem as bases normais
  if (!bases.length) return [];

  const opcCasaco: (Peca | null)[] = papelFixo.has('casaco') ? casacos
    : [null, ...(f.clima === 'Calor' ? casacos.filter((p) => p.tipo === 'Blazer' || p.tipo === 'Colete') : casacos).slice(0, 3)];
  const opcCalcado: (Peca | null)[] = calcados.length ? calcados.slice(0, 4) : [null];

  const candidatos: Sugestao[] = [];
  for (const base of bases) for (const ca of opcCasaco) for (const sa of opcCalcado) {
    const ps = [...base, ...(ca ? [ca] : []), ...(sa ? [sa] : [])];
    candidatos.push({ pecas: ps, avaliacao: avaliarLook(ps, f) });
  }
  // acessórios: entram os que melhoram a nota (até 2, tipos diferentes)
  const acessFixos = fixas.filter((p) => papel(p) === 'acessorio');
  for (const c of candidatos) {
    if (acessFixos.length) { c.pecas.push(...acessFixos); c.avaliacao = avaliarLook(c.pecas, f); continue; }
    for (const a of acessorios) {
      if (c.pecas.filter((p) => p.categoria === 'Acessórios').length >= 2) break;
      if (c.pecas.some((p) => p.tipo && p.tipo === a.tipo)) continue;
      const nova = avaliarLook([...c.pecas, a], f);
      if (nova.pontos > c.avaliacao.pontos + 0.4) { c.pecas.push(a); c.avaliacao = nova; }
    }
  }
  candidatos.sort((a, b) => b.avaliacao.pontos - a.avaliacao.pontos);

  // variedade: não repetir a mesma base e não reaproveitar demais a mesma peça
  const escolhidas: Sugestao[] = [];
  const usoBase = new Set<string>();
  const uso: Record<string, number> = {};
  for (const c of candidatos) {
    if (escolhidas.length >= quantas) break;
    const chave = c.pecas.filter((p) => ['cima', 'baixo', 'inteira', 'banho'].includes(papel(p))).map((p) => p.id).sort().join('+');
    if (usoBase.has(chave)) continue;
    const livres = fixas.length ? 99 : 2;
    if (c.pecas.some((p) => !fixas.includes(p) && (uso[p.id] ?? 0) >= livres && papel(p) !== 'calcado' && papel(p) !== 'acessorio')) continue;
    usoBase.add(chave);
    for (const p of c.pecas) uso[p.id] = (uso[p.id] ?? 0) + 1;
    escolhidas.push(c);
  }
  return escolhidas;
}

// ---------- montar à mão ----------
const MAX_MAO: Partial<Record<Papel, number>> = { acessorio: 3 };

/** Marca ou desmarca uma peça: uma por papel; peça inteira substitui cima e baixo, e vice-versa. */
export function alternarPeca(escolhidas: Peca[], p: Peca): Peca[] {
  if (escolhidas.some((x) => x.id === p.id)) return escolhidas.filter((x) => x.id !== p.id);
  const pp = papel(p);
  const conflito: Papel[] = pp === 'inteira' ? ['cima', 'baixo', 'banho'] : pp === 'cima' || pp === 'baixo' ? ['inteira', 'banho']
    : pp === 'banho' ? ['inteira', 'cima', 'baixo'] : [];
  let r = escolhidas.filter((x) => !conflito.includes(papel(x)));
  const mesmos = r.filter((x) => papel(x) === pp);
  if (mesmos.length >= (MAX_MAO[pp] ?? 1)) r = r.filter((x) => x.id !== mesmos[0].id);
  return [...r, p];
}
