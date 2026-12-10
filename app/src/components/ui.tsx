import { Alert, Platform, Pressable, StyleSheet, Text, View, type ViewStyle, type StyleProp } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

export const cor = {
  fundo: '#FBF5F2',
  cartao: '#FFFFFF',
  nude: '#F1DFD7',
  rosa: '#C45C7C',
  rosaClaro: '#F6D5DF',
  texto: '#3B2A31',
  suave: '#8C7880',
  linha: '#EADBD4',
};

type BotaoProps = {
  titulo: string; onPress: () => void; tipo?: 'primario' | 'secundario' | 'texto';
  desativado?: boolean; style?: StyleProp<ViewStyle>; testID?: string;
};
export function Botao({ titulo, onPress, tipo = 'primario', desativado, style, testID }: BotaoProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={titulo}
      disabled={desativado}
      onPress={onPress}
      style={({ pressed }) => [
        s.botao, tipo === 'secundario' && s.secundario, tipo === 'texto' && s.textoBtn,
        (pressed || desativado) && { opacity: desativado ? 0.4 : 0.75 }, style,
      ]}
    >
      <Text style={[s.botaoTxt, tipo !== 'primario' && { color: cor.rosa }]}>{titulo}</Text>
    </Pressable>
  );
}

export function Chip({ titulo, ativo, onPress }: { titulo: string; ativo: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: ativo }} onPress={onPress}
      style={[s.chip, ativo && s.chipAtivo]}>
      <Text style={[s.chipTxt, ativo && { color: '#fff' }]}>{titulo}</Text>
    </Pressable>
  );
}

export function Vazio({ emoji, titulo, texto, children }: { emoji: string; titulo: string; texto: string; children?: React.ReactNode }) {
  return (
    <View style={s.vazio}>
      <Text style={{ fontSize: 48 }}>{emoji}</Text>
      <Text style={s.vazioTitulo}>{titulo}</Text>
      <Text style={s.vazioTexto}>{texto}</Text>
      <View style={{ gap: 10, marginTop: 8, alignSelf: 'stretch' }}>{children}</View>
    </View>
  );
}

/** Abre câmera ou galeria e devolve a imagem em base64 (ou null se cancelou). */
export async function pegarImagem(origem: 'camera' | 'galeria'): Promise<string | null> {
  const perm = origem === 'camera'
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    alert(origem === 'camera' ? 'Preciso de acesso à câmera.' : 'Preciso de acesso às suas fotos.');
    return null;
  }
  const opcoes: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], base64: true, quality: 0.9 };
  const r = origem === 'camera'
    ? await ImagePicker.launchCameraAsync(opcoes)
    : await ImagePicker.launchImageLibraryAsync(opcoes);
  if (r.canceled || !r.assets[0]) return null;
  const a = r.assets[0];
  if (a.base64) return a.base64;
  const m = /^data:[^;]+;base64,(.*)$/.exec(a.uri);
  return m ? m[1] : null;
}

export const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  botao: { backgroundColor: cor.rosa, paddingVertical: 13, paddingHorizontal: 18, borderRadius: 999, alignItems: 'center' },
  secundario: { backgroundColor: cor.rosaClaro },
  textoBtn: { backgroundColor: 'transparent', paddingVertical: 8 },
  botaoTxt: { color: '#fff', fontWeight: '700', fontSize: 15 },
  chip: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: cor.nude },
  chipAtivo: { backgroundColor: cor.rosa },
  chipTxt: { color: cor.texto, fontWeight: '600', fontSize: 13 },
  vazio: { alignItems: 'center', padding: 32, gap: 6, marginTop: 40 },
  vazioTitulo: { fontSize: 20, fontWeight: '700', color: cor.texto, marginTop: 6 },
  vazioTexto: { fontSize: 15, color: cor.suave, textAlign: 'center', lineHeight: 21 },
  titulo: { fontSize: 13, fontWeight: '700', color: cor.suave, textTransform: 'uppercase', letterSpacing: 1 },
});

export function confirmar(msg: string, ok: () => void) {
  if (Platform.OS === 'web') { if (confirm(msg)) ok(); return; }
  Alert.alert(msg, undefined, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Apagar', style: 'destructive', onPress: ok }]);
}

