import { AlphaType, ColorType, ImageFormat, Skia, type SkImage } from '@shopify/react-native-skia';
import type { Camada } from './camadas';

export type Bitmap = { px: Uint8ClampedArray; w: number; h: number };

const INFO = (w: number, h: number) => ({
  width: w, height: h, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul,
});

export function decodificar(base64: string): SkImage {
  const img = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBase64(base64));
  if (!img) throw new Error('Não consegui abrir essa imagem.');
  return img;
}

/** Abre a imagem reduzida para no máximo `lado` px no maior lado. */
export function abrirReduzida(base64: string, lado: number): { img: SkImage; w: number; h: number } {
  return reduzir(decodificar(base64), lado);
}

/** Reduz uma imagem já decodificada para no máximo `lado` px no maior lado. */
export function reduzir(orig: SkImage, lado: number): { img: SkImage; w: number; h: number } {
  const ow = orig.width(), oh = orig.height();
  const k = Math.min(1, lado / Math.max(ow, oh));
  const w = Math.max(1, Math.round(ow * k)), h = Math.max(1, Math.round(oh * k));
  if (k === 1) return { img: orig, w, h };
  const s = Skia.Surface.MakeOffscreen(w, h) ?? Skia.Surface.Make(w, h);
  if (!s) throw new Error('Sem memória para processar a imagem.');
  const paint = Skia.Paint();
  s.getCanvas().drawImageRect(orig, Skia.XYWHRect(0, 0, ow, oh), Skia.XYWHRect(0, 0, w, h), paint);
  s.flush();
  return { img: s.makeImageSnapshot().makeNonTextureImage() ?? s.makeImageSnapshot(), w, h };
}

export function lerPixels(img: SkImage): Bitmap {
  const w = img.width(), h = img.height();
  const p = img.readPixels(0, 0, INFO(w, h));
  if (!p) throw new Error('Não consegui ler a imagem.');
  return { px: new Uint8ClampedArray(p as Uint8Array), w, h };
}

export function bitmapParaImagem(b: Bitmap): SkImage {
  const img = Skia.Image.MakeImage(INFO(b.w, b.h), Skia.Data.fromBytes(new Uint8Array(b.px.buffer, b.px.byteOffset, b.px.byteLength)), b.w * 4);
  if (!img) throw new Error('Falha ao montar a imagem.');
  return img;
}

export const paraPng = (img: SkImage) => img.encodeToBase64(ImageFormat.PNG, 100);
export const paraJpeg = (img: SkImage, q = 90) => img.encodeToBase64(ImageFormat.JPEG, q);

/** Pinta (apagar=true) ou restaura um círculo da máscara de alfa. */
export function pincel(atual: Uint8ClampedArray, original: Uint8ClampedArray, w: number, h: number,
  cx: number, cy: number, raio: number, apagar: boolean) {
  const r2 = raio * raio;
  const x0 = Math.max(0, Math.floor(cx - raio)), x1 = Math.min(w - 1, Math.ceil(cx + raio));
  const y0 = Math.max(0, Math.floor(cy - raio)), y1 = Math.min(h - 1, Math.ceil(cy + raio));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = x - cx, dy = y - cy;
    if (dx * dx + dy * dy > r2) continue;
    const i = (y * w + x) * 4 + 3;
    atual[i] = apagar ? 0 : original[i];
  }
}

/** Largura (em px do palco) de uma peça com escala 1. */
export const larguraBase = (palcoW: number) => palcoW * 0.55;

/** Compõe foto + camadas na resolução da foto. */
export function comporLook(
  foto: SkImage, palcoW: number, camadas: Camada[], imagens: Record<string, SkImage | undefined>,
): SkImage {
  const fw = foto.width(), fh = foto.height();
  const s = Skia.Surface.MakeOffscreen(fw, fh) ?? Skia.Surface.Make(fw, fh);
  if (!s) throw new Error('Sem memória para salvar o look.');
  const c = s.getCanvas();
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  c.drawImage(foto, 0, 0, paint);
  const k = fw / palcoW;
  for (const cam of camadas) {
    const img = imagens[cam.pecaId];
    if (!img) continue;
    const w = larguraBase(palcoW) * cam.escala * k;
    const h = w * (img.height() / img.width());
    c.save();
    c.translate(cam.x * k, cam.y * k);
    c.rotate((cam.rotacao * 180) / Math.PI, 0, 0);
    c.drawImageRect(img, Skia.XYWHRect(0, 0, img.width(), img.height()), Skia.XYWHRect(-w / 2, -h / 2, w, h), paint);
    c.restore();
  }
  s.flush();
  return s.makeImageSnapshot().makeNonTextureImage() ?? s.makeImageSnapshot();
}
