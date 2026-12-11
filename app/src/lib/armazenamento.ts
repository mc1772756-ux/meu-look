import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { novoId } from './camadas';
import { GRUPOS, normalizarClassificacao, type Grupo } from './guardaRoupa';
import type { Nota, Registro } from './gosto';
import type { Pele } from './paleta';
import type { Uso } from './usos';

/** Grupos do guarda-roupa (nome mantido por compatibilidade). */
export const CATEGORIAS = GRUPOS;
export type Categoria = Grupo;

export type Peca = {
  id: string; uri: string; categoria: Categoria; tipo?: string; cores?: string[];
  nome?: string; w: number; h: number; criadaEm: number;
  /** Etiqueta (PP…XGG, 34…54) ou numeração do calçado. */
  tamanho?: string;
  /** Medidas da própria peça, em volta (cm). */
  medidas?: { busto?: number; cintura?: number; quadril?: number };
};
export type FotoUsuaria = { id: string; uri: string; w: number; h: number; criadaEm: number };
export type Look = { id: string; uri: string; pecas: string[]; criadoEm: number };

const CHAVES = {
  pecas: 'provador:pecas', fotos: 'provador:fotos', looks: 'provador:looks', fotoAtual: 'provador:fotoAtual',
  perfil: 'provador:perfil', corpo: 'provador:corpo', combinacoes: 'provador:combinacoes', usos: 'provador:usos', gosto: 'provador:gosto',
};

async function ler<T>(chave: string): Promise<T[]> {
  try {
    const s = await AsyncStorage.getItem(chave);
    const v = s ? JSON.parse(s) : [];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
const gravar = (chave: string, v: unknown) => AsyncStorage.setItem(chave, JSON.stringify(v));

async function lerObjeto<T>(chave: string): Promise<T | null> {
  try {
    const s = await AsyncStorage.getItem(chave);
    const v = s ? JSON.parse(s) : null;
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/** Grava PNG/JPEG (base64) e devolve uma uri utilizável em <Image>/Skia. */
export async function salvarImagem(base64: string, tipo: 'png' | 'jpeg' = 'png'): Promise<string> {
  if (Platform.OS === 'web') return `data:image/${tipo};base64,${base64}`;
  const { File, Directory, Paths } = await import('expo-file-system');
  const dir = new Directory(Paths.document, 'provador');
  if (!dir.exists) dir.create();
  const f = new File(dir, `${novoId('img')}.${tipo === 'png' ? 'png' : 'jpg'}`);
  f.write(base64, { encoding: 'base64' });
  return f.uri;
}

export async function apagarImagem(uri: string): Promise<void> {
  if (Platform.OS === 'web' || !uri.startsWith('file:')) return;
  try {
    const { File } = await import('expo-file-system');
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch { /* arquivo já não existe */ }
}

// Peças
/** Lista as peças; as da versão antiga (5 categorias) são convertidas para grupo + tipo. */
export async function listarPecas(): Promise<Peca[]> {
  return (await ler<Peca>(CHAVES.pecas)).map((p) => {
    const { grupo, tipo } = normalizarClassificacao(p.categoria, p.tipo);
    return { ...p, categoria: grupo, tipo };
  });
}
export async function adicionarPeca(p: Omit<Peca, 'id' | 'criadaEm'>): Promise<Peca> {
  const nova: Peca = { ...p, id: novoId('p'), criadaEm: Date.now() };
  await gravar(CHAVES.pecas, [...(await listarPecas()), nova]);
  return nova;
}
export async function atualizarPeca(id: string, m: Partial<Omit<Peca, 'id' | 'uri' | 'criadaEm' | 'w' | 'h'>>): Promise<void> {
  const todas = await listarPecas();
  await gravar(CHAVES.pecas, todas.map((p) => (p.id === id ? { ...p, ...m } : p)));
}
export async function apagarPeca(id: string): Promise<void> {
  const todas = await listarPecas();
  const alvo = todas.find((p) => p.id === id);
  await gravar(CHAVES.pecas, todas.filter((p) => p.id !== id));
  if (alvo) await apagarImagem(alvo.uri);
  // tira a peça do calendário; o dia que ficar sem peças some
  const usos = await listarUsos();
  if (usos.some((u) => u.pecas.includes(id))) {
    await gravar(CHAVES.usos, usos.map((u) => ({ ...u, pecas: u.pecas.filter((x) => x !== id) })).filter((u) => u.pecas.length));
  }
  // tira a peça das combinações salvas; a que ficar vazia é apagada
  const combos = await listarCombinacoes();
  if (combos.some((c) => c.pecas.includes(id))) {
    const restantes = combos.map((c) => ({ ...c, pecas: c.pecas.filter((x) => x !== id) }));
    for (const c of restantes) if (!c.pecas.length && c.foto) await apagarImagem(c.foto.uri);
    await gravar(CHAVES.combinacoes, restantes.filter((c) => c.pecas.length));
  }
}

// Fotos da usuária
export const listarFotos = () => ler<FotoUsuaria>(CHAVES.fotos);
export async function adicionarFoto(f: Omit<FotoUsuaria, 'id' | 'criadaEm'>): Promise<FotoUsuaria> {
  const nova: FotoUsuaria = { ...f, id: novoId('f'), criadaEm: Date.now() };
  await gravar(CHAVES.fotos, [...(await listarFotos()), nova]);
  await AsyncStorage.setItem(CHAVES.fotoAtual, nova.id);
  return nova;
}
export async function apagarFoto(id: string): Promise<void> {
  const todas = await listarFotos();
  const alvo = todas.find((f) => f.id === id);
  await gravar(CHAVES.fotos, todas.filter((f) => f.id !== id));
  if (alvo) await apagarImagem(alvo.uri);
}
export async function fotoAtual(): Promise<FotoUsuaria | null> {
  const fotos = await listarFotos();
  const id = await AsyncStorage.getItem(CHAVES.fotoAtual);
  return fotos.find((f) => f.id === id) ?? fotos[fotos.length - 1] ?? null;
}
export const escolherFoto = (id: string) => AsyncStorage.setItem(CHAVES.fotoAtual, id);

// Looks (imagem composta salva: continua abrindo mesmo se a peça for apagada)
export const listarLooks = () => ler<Look>(CHAVES.looks);
export async function adicionarLook(l: Omit<Look, 'id' | 'criadoEm'>): Promise<Look> {
  const novo: Look = { ...l, id: novoId('l'), criadoEm: Date.now() };
  await gravar(CHAVES.looks, [novo, ...(await listarLooks())]);
  // provou e salvou: sinal fraco de que gostou
  await registrarGosto({ pecas: novo.pecas, nota: 0, salvo: true });
  return novo;
}
export async function apagarLook(id: string): Promise<void> {
  const todos = await listarLooks();
  const alvo = todos.find((l) => l.id === id);
  await gravar(CHAVES.looks, todos.filter((l) => l.id !== id));
  if (alvo) await apagarImagem(alvo.uri);
}

// Combinações montadas (só a lista de peças; peças apagadas somem da combinação)
export type Combinacao = {
  id: string; pecas: string[]; ocasiao?: string; estilo?: string; criadaEm: number;
  /** Avaliação dela: gostei (1), neutro (0), não gostei (−1). */
  nota?: Nota;
  /** Foto real dela vestindo o look. */
  foto?: { uri: string; w: number; h: number };
};
export const listarCombinacoes = () => ler<Combinacao>(CHAVES.combinacoes);
export async function adicionarCombinacao(c: Omit<Combinacao, 'id' | 'criadaEm'>): Promise<Combinacao> {
  const nova: Combinacao = { ...c, id: novoId('m'), criadaEm: Date.now() };
  await gravar(CHAVES.combinacoes, [nova, ...(await listarCombinacoes())]);
  await registrarGosto({ pecas: nova.pecas, nota: nova.nota ?? 0, salvo: true, ocasiao: nova.ocasiao, combinacao: nova.id, foto: !!nova.foto });
  return nova;
}
/** Atualiza uma combinação e o que o app aprende com ela (nota e foto). */
/** Devolve false se a combinação não existe mais (foi apagada em outra tela). */
export async function atualizarCombinacao(id: string, m: Partial<Pick<Combinacao, 'pecas' | 'nota' | 'foto' | 'ocasiao' | 'estilo'>>): Promise<boolean> {
  const todas = await listarCombinacoes();
  const alvo = todas.find((c) => c.id === id);
  if (!alvo) return false;
  const nova = { ...alvo, ...m };
  await gravar(CHAVES.combinacoes, todas.map((c) => (c.id === id ? nova : c)));
  if (alvo.foto && alvo.foto.uri !== nova.foto?.uri) await apagarImagem(alvo.foto.uri);
  await registrarGosto({ pecas: nova.pecas, nota: nova.nota ?? 0, salvo: true, ocasiao: nova.ocasiao, combinacao: id, foto: !!nova.foto });
  return true;
}
export async function apagarCombinacao(id: string): Promise<void> {
  const todas = await listarCombinacoes();
  const alvo = todas.find((c) => c.id === id);
  await gravar(CHAVES.combinacoes, todas.filter((c) => c.id !== id));
  if (alvo?.foto) await apagarImagem(alvo.foto.uri);
  // o que ela ensinou continua valendo, exceto o "salvei" sem avaliação
  const regs = await listarRegistros();
  await gravar(CHAVES.gosto, regs.filter((r) => !(r.combinacao === id && r.nota === 0 && !r.foto)));
}

// Gosto: avaliações que ensinam as sugestões
const MAX_REGISTROS = 500;
export const listarRegistros = () => ler<Registro>(CHAVES.gosto);
/** Grava uma avaliação; se for de uma combinação salva, substitui a anterior dela. */
export async function registrarGosto(r: Omit<Registro, 'id' | 'criadoEm'>): Promise<void> {
  const mesmoLook = (x: Registro) => x.pecas.length === r.pecas.length && x.pecas.every((i) => r.pecas.includes(i));
  // ao salvar um look já avaliado na sugestão, a avaliação passa a ser a da combinação (não conta duas vezes)
  // avaliar de novo o mesmo look (ou provar de novo) substitui o registro anterior
  const regs = (await listarRegistros()).filter((x) => !(r.combinacao
    ? x.combinacao === r.combinacao || (!x.combinacao && mesmoLook(x))
    : !x.combinacao && !!x.salvo === !!r.salvo && mesmoLook(x)));
  const novo: Registro = { ...r, id: novoId('g'), criadoEm: Date.now() };
  await gravar(CHAVES.gosto, [...regs, novo].slice(-MAX_REGISTROS));
}

// Calendário: o que vestiu em cada dia
const MAX_USOS = 2000;
export const listarUsos = () => ler<Uso>(CHAVES.usos);
export async function registrarUso(u: Omit<Uso, 'id'>): Promise<Uso> {
  const novo: Uso = { ...u, id: novoId('u') };
  await gravar(CHAVES.usos, [...(await listarUsos()), novo].slice(-MAX_USOS));
  return novo;
}
export async function apagarUso(id: string): Promise<void> {
  await gravar(CHAVES.usos, (await listarUsos()).filter((u) => u.id !== id));
}

// Perfil
export type Perfil = {
  peso?: number; altura?: number; idade?: number; cidade?: string; biotipo?: string;
  /** Medidas digitadas (cm) e numeração do calçado; valem mais que as do corpo 3D. */
  busto?: number; cintura?: number; quadril?: number; calcado?: number;
  /** Índices em TONS_PELE / CORES_CABELO (lib/aparencia). */
  tomPele?: number; corCabelo?: number;
  /** Tom de pele (estimado pelas fotos do avatar ou escolhido à mão). */
  pele?: Pele;
};
export const lerPerfil = async (): Promise<Perfil> => (await lerObjeto<Perfil>(CHAVES.perfil)) ?? {};
export const salvarPerfil = (p: Perfil) => gravar(CHAVES.perfil, p);

// Corpo 3D (o tipo vem de corpo.ts; aqui só é gravado)
/** `qtdFotos` e `diagonais`: quantas fotos montaram o avatar (continua valendo se as fotos forem apagadas). */
export type CorpoSalvo = { criadoEm: number; alturaCm: number; fotos: string[]; qtdFotos?: number; diagonais?: number; dados: unknown };
export async function lerCorpo(): Promise<CorpoSalvo | null> {
  const c = await lerObjeto<CorpoSalvo>(CHAVES.corpo);
  const dados = c?.dados as { aneis?: unknown } | undefined;
  return c && Array.isArray(c.fotos) && Array.isArray(dados?.aneis) ? c : null;
}
export async function salvarCorpo(c: CorpoSalvo): Promise<void> {
  const antigo = await lerCorpo();
  await gravar(CHAVES.corpo, c);
  for (const u of antigo?.fotos ?? []) if (!c.fotos.includes(u)) await apagarImagem(u);
}
/** Apaga só as fotos; o avatar e as medidas ficam. */
export async function apagarFotosDoCorpo(): Promise<void> {
  const c = await lerCorpo();
  if (!c) return;
  await gravar(CHAVES.corpo, { ...c, qtdFotos: c.qtdFotos ?? c.fotos.length, fotos: [] });
  for (const u of c.fotos) await apagarImagem(u);
}
export async function apagarCorpo(): Promise<void> {
  const antigo = await lerCorpo();
  await AsyncStorage.removeItem(CHAVES.corpo);
  for (const u of antigo?.fotos ?? []) await apagarImagem(u);
}
