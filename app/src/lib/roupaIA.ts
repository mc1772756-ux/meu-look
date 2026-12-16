/**
 * Separa a roupa de cima da pessoa na foto com uma rede pequena (MobileNetV3 + LR-ASPP, ~13 MB), rodando no aparelho
 * pelo ONNX Runtime Web (só na web/PWA). Treinada para o app com Fashionpedia (CC BY 4.0); ver modelos-treinados/LEIAME.md.
 * Classes: 0 fundo/pele/cabelo, 1 roupa de cima (com mangas, vestido), 2 roupa de baixo.
 */
import { Platform } from 'react-native';

export const W_ROUPA = 160;
export const H_ROUPA = 224;

/** Foto RGBA → tensor float NCHW 0..1 (160×224, esticado como no treino). */
export function prepararRoupa(px: Uint8ClampedArray | Uint8Array, w: number, h: number): Float32Array {
  const o = new Float32Array(3 * W_ROUPA * H_ROUPA), n = W_ROUPA * H_ROUPA;
  for (let y = 0; y < H_ROUPA; y++) for (let x = 0; x < W_ROUPA; x++) {
    const sx = Math.min(w - 1, Math.floor(((x + 0.5) * w) / W_ROUPA)), sy = Math.min(h - 1, Math.floor(((y + 0.5) * h) / H_ROUPA));
    const i = (sy * w + sx) * 4;
    o[y * W_ROUPA + x] = px[i] / 255; o[n + y * W_ROUPA + x] = px[i + 1] / 255; o[2 * n + y * W_ROUPA + x] = px[i + 2] / 255;
  }
  return o;
}

/** Saída [1,3,224,160] → máscara 0/1 da roupa de cima no tamanho da foto (interpolação bilinear dos valores). */
export function lerRoupa(logits: Float32Array, w: number, h: number): Uint8Array {
  const n = W_ROUPA * H_ROUPA, m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(H_ROUPA - 1, Math.max(0, ((y + 0.5) * H_ROUPA) / h - 0.5)), y0 = Math.floor(fy), y1 = Math.min(H_ROUPA - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(W_ROUPA - 1, Math.max(0, ((x + 0.5) * W_ROUPA) / w - 0.5)), x0 = Math.floor(fx), x1 = Math.min(W_ROUPA - 1, x0 + 1), tx = fx - x0;
      const v = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        const b = c * n;
        v[c] = (logits[b + y0 * W_ROUPA + x0] * (1 - tx) + logits[b + y0 * W_ROUPA + x1] * tx) * (1 - ty)
          + (logits[b + y1 * W_ROUPA + x0] * (1 - tx) + logits[b + y1 * W_ROUPA + x1] * tx) * ty;
      }
      m[y * w + x] = v[1] > v[0] && v[1] >= v[2] ? 1 : 0;
    }
  }
  return m;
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
    if (!w.ort) {
      await new Promise<void>((ok, falha) => {
        const el = document.createElement('script');
        el.src = `${base}/ort/ort.wasm.min.js`; el.async = true;
        el.onload = () => ok(); el.onerror = () => falha(new Error('Não consegui carregar o motor de IA.'));
        document.head.appendChild(el);
      });
    }
    const ort = w.ort!;
    ort.env.wasm.wasmPaths = `${base}/ort/`;
    ort.env.wasm.proxy = false;
    ort.env.wasm.numThreads = 1;
    const r = await fetch(`${base}/modelos/roupa.onnx`);
    if (!r.ok) throw new Error('Modelo de roupa ausente.');
    const s = await ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer()), { executionProviders: ['wasm'] });
    return { ort, s };
  })();
  sessao.catch(() => { sessao = null; });
  return sessao;
}

/** Máscara da roupa de cima (tamanho da foto). null fora da web ou se o modelo não carregar: vale a separação por cor. */
export async function detectarRoupa(px: Uint8ClampedArray, w: number, h: number): Promise<Uint8Array | null> {
  if (Platform.OS !== 'web') return null;
  try {
    const { ort, s } = await carregar();
    const out = await s.run({ x: new ort.Tensor('float32', prepararRoupa(px, w, h), [1, 3, H_ROUPA, W_ROUPA]) });
    const d = out.y?.data ?? Object.values(out)[0]?.data;
    return d ? lerRoupa(d, w, h) : null;
  } catch {
    return null;
  }
}
