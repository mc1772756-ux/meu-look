import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { novoId } from './camadas';
import { GRUPOS, normalizarClassificacao, type Grupo } from './guardaRoupa';

/** Grupos do guarda-roupa (nome mantido por compatibilidade). */
export const CATEGORIAS = GRUPOS;
export type Categoria = Grupo;

export type Peca = {
  id: string; uri: string; categoria: Categoria; tipo?: string; cores?: string[];
  nome?: string; w: number; h: number; criadaEm: number;
};
export type FotoUsuaria = { id: string; uri: string; w: number; h: number; criadaEm: number };
export type Look = { id: string; uri: string; pecas: string[]; criadoEm: number };

const CHAVES = {
  pecas: 'provador:pecas', fotos: 'provador:fotos', looks: 'provador:looks', fotoAtual: 'provador:fotoAtual',
  perfil: 'provador:perfil', corpo: 'provador:corpo',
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
export async function apagarPeca(id: string): Promise<void> {
  const todas = await listarPecas();
  const alvo = todas.find((p) => p.id === id);
  await gravar(CHAVES.pecas, todas.filter((p) => p.id !== id));
  if (alvo) await apagarImagem(alvo.uri);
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
  return novo;
}
export async function apagarLook(id: string): Promise<void> {
  const todos = await listarLooks();
  const alvo = todos.find((l) => l.id === id);
  await gravar(CHAVES.looks, todos.filter((l) => l.id !== id));
  if (alvo) await apagarImagem(alvo.uri);
}

// Perfil
export type Perfil = { peso?: number; altura?: number; idade?: number; cidade?: string; biotipo?: string };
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
