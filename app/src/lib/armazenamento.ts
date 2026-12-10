import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { novoId } from './camadas';

export const CATEGORIAS = ['Parte de cima', 'Parte de baixo', 'Vestido', 'Calçado', 'Acessório'] as const;
export type Categoria = (typeof CATEGORIAS)[number];

export type Peca = { id: string; uri: string; categoria: Categoria; nome?: string; w: number; h: number; criadaEm: number };
export type FotoUsuaria = { id: string; uri: string; w: number; h: number; criadaEm: number };
export type Look = { id: string; uri: string; pecas: string[]; criadoEm: number };

const CHAVES = { pecas: 'provador:pecas', fotos: 'provador:fotos', looks: 'provador:looks', fotoAtual: 'provador:fotoAtual' };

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
export const listarPecas = () => ler<Peca>(CHAVES.pecas);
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
