/**
 * Pose da pessoa na foto (ombros, cotovelos, punhos, quadris…) com o MoveNet Thunder (Google, Apache 2.0),
 * pelo ONNX Runtime Web, no próprio aparelho (só na versão web/PWA, como o reconhecimento de peças).
 * Serve para o encaixe da roupa achar ombros e braços mesmo com cabelo solto ou braço levantado.
 */
import { Platform } from 'react-native';

/** 17 pontos na ordem do MoveNet: 0 nariz, 1-2 olhos, 3-4 orelhas, 5-6 ombros, 7-8 cotovelos, 9-10 punhos, 11-12 quadris, 13-14 joelhos, 15-16 tornozelos (ímpar = lado esquerdo da pessoa). */
export type Ponto = { x: number; y: number; s: number };
export type Pose = Ponto[];

export const LADO_POSE = 256;
export const PONTOS = { nariz: 0, ombroE: 5, ombroD: 6, cotoveloE: 7, cotoveloD: 8, punhoE: 9, punhoD: 10, quadrilE: 11, quadrilD: 12 } as const;

/** Põe a foto num quadrado 256×256 (com bordas, sem distorcer), em int32 RGB. Devolve o tensor e a escala. */
export function prepararPose(px: Uint8ClampedArray | Uint8Array, w: number, h: number): { dados: Int32Array; k: number; dx: number; dy: number } {
  const L = LADO_POSE, k = L / Math.max(w, h);
  const dx = (L - w * k) / 2, dy = (L - h * k) / 2;
  const dados = new Int32Array(L * L * 3);
  for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) {
    const sx = Math.floor((x - dx) / k), sy = Math.floor((y - dy) / k);
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
    const i = (sy * w + sx) * 4, o = (y * L + x) * 3;
    dados[o] = px[i]; dados[o + 1] = px[i + 1]; dados[o + 2] = px[i + 2];
  }
  return { dados, k, dx, dy };
}

/** Saída do MoveNet [1,1,17,3] (y, x, confiança, normalizados no quadrado) → pontos em px da foto. */
export function lerPose(saida: Float32Array, k: number, dx: number, dy: number): Pose {
  const r: Pose = [];
  for (let i = 0; i < 17; i++) {
    const y = saida[i * 3] * LADO_POSE, x = saida[i * 3 + 1] * LADO_POSE;
    r.push({ x: (x - dx) / k, y: (y - dy) / k, s: saida[i * 3 + 2] });
  }
  return r;
}

const base = process.env.EXPO_BASE_URL ?? '';
type Ort = {
  env: { wasm: { wasmPaths: string; numThreads: number; proxy: boolean } };
  Tensor: new (tipo: 'int32', dados: Int32Array, forma: number[]) => unknown;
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
    ort.env.wasm.wasmPaths = new URL(`${base}/ort/`, location.href).href;
    ort.env.wasm.numThreads = 1;
    const r = await fetch(`${base}/modelos/movenet-thunder.onnx`);
    if (!r.ok) throw new Error('Modelo de pose ausente.');
    const s = await ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer()), { executionProviders: ['wasm'] });
    return { ort, s };
  })();
  sessao.catch(() => { sessao = null; });
  return sessao;
}

/** Pose da pessoa (pixels RGBA). null fora da web ou se o modelo não carregar: o encaixe usa só a silhueta. */
export async function detectarPose(px: Uint8ClampedArray, w: number, h: number): Promise<Pose | null> {
  if (Platform.OS !== 'web') return null;
  try {
    const { ort, s } = await carregar();
    const p = prepararPose(px, w, h);
    const out = await s.run({ input: new ort.Tensor('int32', p.dados, [1, LADO_POSE, LADO_POSE, 3]) });
    const d = out.output_0?.data ?? Object.values(out)[0]?.data;
    return d ? lerPose(d, p.k, p.dx, p.dy) : null;
  } catch {
    return null;
  }
}
