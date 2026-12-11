/**
 * Reconhece o tipo da peça com um modelo de visão que roda no próprio aparelho (só na versão web/PWA).
 *
 * Modelo: Marqo-FashionSigLIP (licença Apache 2.0), parte de visão em 4 bits (61 MB), executado
 * pelo ONNX Runtime Web (wasm, num worker para não travar a tela). A foto não sai do aparelho.
 * Cada tipo de peça do app tem um vetor de texto calculado antes (experimentos/reconhecer/rotulos.py);
 * o tipo sugerido é o vetor mais parecido com o vetor da foto.
 *
 * Os arquivos só são baixados quando a pessoa liga o recurso, e ficam guardados no aparelho
 * (Cache Storage), então depois funciona sem internet.
 */
import { Platform } from 'react-native';
import { ehGrupo, type Grupo } from './guardaRoupa';
import type { Bitmap } from './imagem';

export const LADO = 224;
/** Download total ao ligar: modelo (61 MB) + motor wasm (15 MB) + rótulos. */
export const TAMANHO_MB = 76;
// Muda quando o modelo ou o onnxruntime-web (versão fixa no package.json) mudam: o cache antigo é apagado.
const CACHE = 'pecas-ia-siglip-c56244c-ort-1.31.1';
const base = process.env.EXPO_BASE_URL ?? '';
const ARQ = {
  ort: `${base}/ort/ort.wasm.min.js`,
  mjs: `${base}/ort/ort-wasm-simd-threaded.mjs`,
  wasm: `${base}/ort/ort-wasm-simd-threaded.wasm`,
  rotulos: `${base}/modelos/rotulos-siglip.json`,
  modelo: `${base}/modelos/fashion-siglip-q4.onnx`,
};

export type Rotulos = { tipos: { grupo: Grupo; tipo: string }[]; dim: number; vetores: Float32Array };
export type Palpite = {
  grupo: Grupo; tipo: string;
  /** "alta" quando o primeiro lugar fica bem à frente do segundo. */
  confianca: 'alta' | 'media';
  /** Os próximos tipos mais prováveis, para corrigir com um toque. */
  alternativas: { grupo: Grupo; tipo: string }[];
};

/** Diferença mínima entre 1º e 2º lugar para chamar de "alta" (nas fotos de teste, ~89% de acerto acima disso). */
const MARGEM_ALTA = 0.02;

/** Reduz a foto para 224×224 (média dos pixels de cada caixa) e normaliza para [-1, 1], canais separados. */
export function preparar(px: ArrayLike<number>, w: number, h: number): Float32Array {
  const n = LADO * LADO, x = new Float32Array(3 * n);
  for (let oy = 0; oy < LADO; oy++) {
    const y0 = Math.floor((oy * h) / LADO), y1 = Math.max(y0 + 1, Math.floor(((oy + 1) * h) / LADO));
    for (let ox = 0; ox < LADO; ox++) {
      const x0 = Math.floor((ox * w) / LADO), x1 = Math.max(x0 + 1, Math.floor(((ox + 1) * w) / LADO));
      let r = 0, g = 0, b = 0, c = 0;
      for (let y = y0; y < y1 && y < h; y++) for (let xx = x0; xx < x1 && xx < w; xx++) {
        const i = (y * w + xx) * 4;
        r += px[i]; g += px[i + 1]; b += px[i + 2]; c++;
      }
      const o = oy * LADO + ox, k = 1 / (127.5 * Math.max(1, c));
      x[o] = r * k - 1; x[n + o] = g * k - 1; x[2 * n + o] = b * k - 1;
    }
  }
  return x;
}

/** Compara o vetor da foto com os vetores dos tipos e devolve o palpite. */
export function classificar(e: ArrayLike<number>, r: Rotulos): Palpite | null {
  if (e.length !== r.dim || !r.tipos.length) return null;
  let norma = 0;
  for (let i = 0; i < e.length; i++) norma += e[i] * e[i];
  norma = Math.sqrt(norma);
  if (!(norma > 0)) return null;
  const notas = r.tipos.map((_, t) => {
    let s = 0;
    for (let i = 0; i < r.dim; i++) s += r.vetores[t * r.dim + i] * e[i];
    return { t, s: s / norma };
  }).sort((a, b) => b.s - a.s);
  const [p1, p2] = notas;
  return {
    ...r.tipos[p1.t],
    confianca: p2 && p1.s - p2.s < MARGEM_ALTA ? 'media' : 'alta',
    alternativas: notas.slice(1, 3).map((n) => r.tipos[n.t]),
  };
}

/** Lê o arquivo de rótulos (vetores em base64, float32). */
export function lerRotulos(j: { dim: number; tipos: { grupo: string; tipo: string }[]; vetores: string }): Rotulos {
  const bin = atob(j.vetores);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const vetores = new Float32Array(bytes.buffer);
  if (vetores.length !== j.dim * j.tipos.length || !j.tipos.every((t) => ehGrupo(t.grupo))) {
    throw new Error('Arquivo de rótulos inválido.');
  }
  return { dim: j.dim, tipos: j.tipos as Rotulos['tipos'], vetores };
}

// ---- download, cache e execução (só no navegador) ----

/** O aparelho consegue rodar o reconhecimento (web com Cache Storage e WebAssembly). */
export function suportado(): boolean {
  return Platform.OS === 'web' && typeof caches !== 'undefined' && typeof WebAssembly !== 'undefined' && typeof Worker !== 'undefined';
}

/** Todos os arquivos já estão guardados no aparelho. */
export async function baixado(): Promise<boolean> {
  if (!suportado()) return false;
  const c = await caches.open(CACHE);
  for (const u of Object.values(ARQ)) if (!(await c.match(u))) return false;
  return true;
}

/** Baixa e guarda os arquivos. `progresso` recebe de 0 a 1. */
export async function baixar(progresso: (f: number) => void): Promise<void> {
  for (const k of await caches.keys()) if (k.startsWith('pecas-ia-') && k !== CACHE) await caches.delete(k);
  const c = await caches.open(CACHE);
  const total = TAMANHO_MB * 1e6;
  let feito = 0;
  for (const u of Object.values(ARQ)) {
    if (await c.match(u)) continue;
    const r = await fetch(u, { cache: 'no-store' });
    if (!r.ok || !r.body) throw new Error(`Não consegui baixar ${u.split('/').pop()} (${r.status}).`);
    const leitor = r.body.getReader(), partes: Uint8Array[] = [];
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      partes.push(value); feito += value.length;
      progresso(Math.min(0.99, feito / total));
    }
    const tipo = r.headers.get('content-type') ?? 'application/octet-stream';
    await c.put(u, new Response(new Blob(partes as BlobPart[], { type: tipo }), { headers: { 'content-type': tipo } }));
  }
  progresso(1);
}

type Ort = {
  env: { wasm: { wasmPaths: string; numThreads: number; proxy: boolean } };
  Tensor: new (tipo: 'float32', dados: Float32Array, forma: number[]) => unknown;
  InferenceSession: { create(m: Uint8Array, o: object): Promise<{ run(f: Record<string, unknown>): Promise<Record<string, { data: Float32Array }>> }> };
};
let sessao: Promise<{ ort: Ort; s: Awaited<ReturnType<Ort['InferenceSession']['create']>>; r: Rotulos }> | null = null;

async function doCache(u: string): Promise<Response> {
  const r = (await (await caches.open(CACHE)).match(u)) ?? (await fetch(u));
  if (!r.ok) throw new Error(`Arquivo ausente: ${u}`);
  return r;
}

function carregarScript(src: string): Promise<void> {
  return new Promise((ok, falha) => {
    const el = document.createElement('script');
    el.src = src; el.async = true;
    el.onload = () => ok();
    el.onerror = () => falha(new Error('Não consegui carregar o motor de IA.'));
    document.head.appendChild(el);
  });
}

function carregar() {
  sessao ??= (async () => {
    const w = window as unknown as { ort?: Ort };
    // sem internet, o service worker do app entrega o script e o wasm a partir do cache
    if (!w.ort) await carregarScript(ARQ.ort);
    const ort = w.ort!;
    ort.env.wasm.wasmPaths = new URL(`${base}/ort/`, location.href).href;
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = true;
    const [m, j] = await Promise.all([
      doCache(ARQ.modelo).then((r) => r.arrayBuffer()),
      doCache(ARQ.rotulos).then((r) => r.json()),
    ]);
    const s = await ort.InferenceSession.create(new Uint8Array(m), { executionProviders: ['wasm'] });
    return { ort, s, r: lerRotulos(j) };
  })();
  sessao.catch(() => { sessao = null; });
  return sessao;
}

/** Reconhece a peça na foto (pixels RGBA). Lança erro se o motor não carregar. */
let vez: Promise<unknown> = Promise.resolve();
export function reconhecer(b: Bitmap): Promise<Palpite | null> {
  // o ONNX não aceita duas execuções ao mesmo tempo na mesma sessão: uma foto por vez
  const r = vez.then(() => rodar(b), () => rodar(b));
  vez = r.catch(() => undefined);
  return r;
}
async function rodar(b: Bitmap): Promise<Palpite | null> {
  const { ort, s, r } = await carregar();
  const out = await s.run({ pixel_values: new ort.Tensor('float32', preparar(b.px, b.w, b.h), [1, 3, LADO, LADO]) });
  const e = out.image_embeds?.data ?? Object.values(out)[0]?.data;
  return e ? classificar(e, r) : null;
}
