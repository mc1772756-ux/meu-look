import { Alert, Platform } from 'react-native';
import { salvarImagem } from '../lib/armazenamento';
import { abrirReduzida, paraJpeg } from '../lib/imagem';
import { pegarImagem } from './ui';

/** No celular pergunta câmera ou galeria; na web abre a galeria (que já oferece a câmera no celular). */
function escolherOrigem(): Promise<'camera' | 'galeria' | null> {
  if (Platform.OS === 'web') return Promise.resolve('galeria');
  return new Promise((ok) => Alert.alert('Foto sua com o look', undefined, [
    { text: 'Câmera', onPress: () => ok('camera') },
    { text: 'Galeria', onPress: () => ok('galeria') },
    { text: 'Cancelar', style: 'cancel', onPress: () => ok(null) },
  ], { cancelable: true, onDismiss: () => ok(null) }));
}

/** Foto real dela vestindo o look, reduzida e gravada. null se cancelou. */
export async function fotoDoLook(): Promise<{ uri: string; w: number; h: number } | null> {
  const origem = await escolherOrigem();
  if (!origem) return null;
  const b64 = await pegarImagem(origem);
  if (!b64) return null;
  const { img, w, h } = abrirReduzida(b64, 1200);
  return { uri: await salvarImagem(paraJpeg(img), 'jpeg'), w, h };
}
