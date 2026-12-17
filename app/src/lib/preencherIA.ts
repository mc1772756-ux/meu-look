/**
 * Preenche com uma rede pequena (U-Net, ~1 MB) as sobras da roupa antiga que o encaixe teve de cobrir:
 * a rede vê a foto já com a peça nova, com os buracos em branco, e inventa a continuação (tecido, pele, fundo).
 * Treinada para o app com Fashionpedia (CC BY 4.0); ver modelos-treinados/LEIAME.md. Só na web/PWA.
 */
import { Platform } from 'react-native';
import { H_ROUPA, W_ROUPA } from './roupaIA';

/** Foto RGBA + buracos (0/1, tamanho da foto) → tensor NCHW [1,4,224,160]: RGB com buracos zerados + máscara. */
export function prepararPreencher(px: Uint8ClampedArray | Uint8Array, w: number, h: number, buracos: Uint8Array): Float32Array {
  const n = W_ROUPA * H_ROUPA, o = new Float32Array(4 * n);
  for (let y = 0; y < H_ROUPA; y++) for (let x = 0; x < W_ROUPA; x++) {
    const x0 = Math.floor((x * w) / W_ROUPA), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / W_ROUPA));
    const y0 = Math.floor((y * h) / H_ROUPA), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / H_ROUPA));
    let r = 0, g = 0, b = 0, c = 0, bur = 0, tot = 0;
    for (let yy = y0; yy < Math.min(h, y1); yy++) for (let xx = x0; xx < Math.min(w, x1); xx++) {
      const i = yy * w + xx; tot++;
      if (buracos[i]) { bur++; continue; }
      r += px[i * 4]; g += px[i * 4 + 1]; b += px[i * 4 + 2]; c++;
    }
    const k = y * W_ROUPA + x, buraco = bur * 2 > tot || c === 0;
    o[3 * n + k] = buraco ? 1 : 0;
    if (!buraco) { o[k] = r / c / 255; o[n + k] = g / c / 255; o[2 * n + k] = b / c / 255; }
  }
  return o;
}

/** Saída [1,3,224,160] (0..1) → escreve nos pixels com buraco, interpolando bilinear. Devolve uma cópia. */
export function aplicarPreencher(px: Uint8ClampedArray | Uint8Array, w: number, h: number, buracos: Uint8Array, saida: Float32Array): Uint8ClampedArray {
  const n = W_ROUPA * H_ROUPA, out = new Uint8ClampedArray(px);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(H_ROUPA - 1, Math.max(0, ((y + 0.5) * H_ROUPA) / h - 0.5)), y0 = Math.floor(fy), y1 = Math.min(H_ROUPA - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!buracos[i]) continue;
      const fx = Math.min(W_ROUPA - 1, Math.max(0, ((x + 0.5) * W_ROUPA) / w - 0.5)), x0 = Math.floor(fx), x1 = Math.min(W_ROUPA - 1, x0 + 1), tx = fx - x0;
      for (let c = 0; c < 3; c++) {
        const b = c * n;
        const v = (saida[b + y0 * W_ROUPA + x0] * (1 - tx) + saida[b + y0 * W_ROUPA + x1] * tx) * (1 - ty) + (saida[b + y1 * W_ROUPA + x0] * (1 - tx) + saida[b + y1 * W_ROUPA + x1] * tx) * ty;
        out[i * 4 + c] = Math.round(Math.min(1, Math.max(0, v)) * 255);
      }
      out[i * 4 + 3] = 255;
    }
  }
  return out;
}

const base = process.env.EXPO_BASE_URL ?? '';
type Ort = {
  env: { wasm: { wasmPaths: string; numThreads: number; proxy: boolean } };
  Tensor: new (tipo: 'float32', dados: Float32Array, forma: number[]) => unknown;
  InferenceSession: { create(m: Uint8Array, o: object): Promise<{ run(f: Record<string, unknown>): Promise<Record<string, { data: Float32Array }>> }> };
};
let sessao: Promise<{ ort: Ort; s: Awaited<ReturnType<Ort['InferenceSession']['create']>> }> | null = null;

function carregar() {
  sessao ??= (async () => {
    const w = window as unknown as { ort?: Ort };
    if (!w.ort) throw new Error('Motor de IA ainda não carregado.'); // a prova já carregou o motor (pose/roupa)
    const r = await fetch(`${base}/modelos/preencher.onnx`);
    if (!r.ok) throw new Error('Modelo de preenchimento ausente.');
    const s = await w.ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer()), { executionProviders: ['wasm'] });
    return { ort: w.ort, s };
  })();
  sessao.catch(() => { sessao = null; });
  return sessao;
}

/** Foto com os buracos preenchidos pela rede. null fora da web ou se o modelo falhar: vale o preenchimento simples. */
export async function preencherBuracos(px: Uint8ClampedArray, w: number, h: number, buracos: Uint8Array): Promise<Uint8ClampedArray | null> {
  if (Platform.OS !== 'web') return null;
  let n = 0;
  for (let i = 0; i < buracos.length; i++) n += buracos[i];
  if (n < 0.003 * w * h) return null;
  try {
    const { ort, s } = await carregar();
    const out = await s.run({ x: new ort.Tensor('float32', prepararPreencher(px, w, h, buracos), [1, 4, H_ROUPA, W_ROUPA]) });
    const d = out.y?.data ?? Object.values(out)[0]?.data;
    return d ? aplicarPreencher(px, w, h, buracos, d) : null;
  } catch {
    return null;
  }
}
