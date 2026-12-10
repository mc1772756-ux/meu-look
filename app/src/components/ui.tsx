import { createElement, useMemo, type ReactNode } from 'react';
import {
  Alert, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Canvas, Group, Path, Skia } from '@shopify/react-native-skia';

/*
 * Identidade "ateliê": linho, tinta e amora.
 * Contrastes (WCAG): texto/fundo 14,9:1 · suave/fundo 5,6:1 · branco/amora 9:1 ·
 * amora/amoraClaro 7:1 · contorno/cartão 3,8:1 (bordas de campos e botões).
 */
export const cor = {
  fundo: '#F6F1EA',      // linho
  cartao: '#FFFDFA',
  nude: '#EDE3DA',       // fundo de fotos e palco
  tinta: '#241B1F',      // chips ativos e destaques escuros
  texto: '#241B1F',
  suave: '#6B5C63',
  amora: '#7A2E4E',      // cor principal
  amoraClaro: '#F0DFE4',
  terracota: '#A8502B',  // detalhe pontual (avisos de sucesso, marcações)
  linha: '#E6DCD3',      // divisórias decorativas
  contorno: '#8F7F79',   // bordas que precisam ser vistas (campos, botões contornados)
  desativado: '#E7DED6',
  erro: '#A4262C',
  ok: '#2F6B46',
  // nomes antigos, mantidos para não quebrar telas
  rosa: '#7A2E4E',
  rosaClaro: '#F0DFE4',
};

/** Famílias carregadas em app/_layout (expo-google-fonts). Não usar fontWeight junto: o peso vem da família. */
export const fonte = {
  display: 'Fraunces_600SemiBold',
  displayItalico: 'Fraunces_400Regular_Italic',
  corpo: 'Manrope_400Regular',
  medio: 'Manrope_600SemiBold',
  forte: 'Manrope_700Bold',
};

export const sombra: ViewStyle = Platform.select({
  web: { boxShadow: '0 1px 2px rgba(36,27,31,0.06), 0 6px 18px rgba(36,27,31,0.06)' } as ViewStyle,
  default: {
    shadowColor: '#241B1F', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
})!;

// Ícones de traço próprios (grade 24×24). Na web viram <svg>; no celular, Skia.
const ICONES = {
  espelho: 'M12 3c-3.3 0-5.5 3-5.5 7s2.2 7 5.5 7 5.5-3 5.5-7-2.2-7-5.5-7z M12 17v4 M8.5 21h7 M9.5 7.5c.6-1 1.4-1.5 2.5-1.5',
  cabide: 'M10 5a2 2 0 1 1 2 2v1.5 M12 8.5l-8.6 7c-.8.7-.3 2 .8 2h15.6c1.1 0 1.6-1.3.8-2z',
  brilho: 'M11 3l1.7 5.3L18 10l-5.3 1.7L11 17l-1.7-5.3L4 10l5.3-1.7z M18.5 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z',
  pessoa: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4.5 20.5c.8-3.6 3.8-6 7.5-6s6.7 2.4 7.5 6',
  camera: 'M4 7.5h3l1.5-2.5h7L17 7.5h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1z M12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  galeria: 'M4 4.5h16a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1z M3 16l5-5 4 4 3-3 6 6 M14.5 9a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0',
  mais: 'M12 5v14 M5 12h14',
  menos: 'M5 12h14',
  compartilhar: 'M12 14.5V3.5 M7.5 8L12 3.5 16.5 8 M5 11.5v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8',
  lixeira: 'M4 6.5h16 M9 6.5V4h6v2.5 M6 6.5l1 13.5h10l1-13.5 M10 10.5v6 M14 10.5v6',
  cima: 'M12 19V5 M6 11l6-6 6 6',
  baixo: 'M12 5v14 M6 13l6 6 6-6',
  fechar: 'M6 6l12 12 M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  corpo: 'M12 6.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M8 21.5l1.2-7.5L7 9h10l-2.2 5 1.2 7.5 M9.2 14h5.6',
  alerta: 'M12 4l9 16H3z M12 10v4.5 M12 17.5v.01',
  borracha: 'M15 4l5 5-9.5 9.5H6L3.5 16z M10 9l5 5 M11 18.5h9',
  pincel: 'M14 4l6 6-8 8-6-6z M6 12l-2.5 6.5L10 16',
} as const;
export type NomeIcone = keyof typeof ICONES;

export function Icone({ nome, tamanho = 22, cor: c = cor.texto, traco = 1.75 }: {
  nome: NomeIcone; tamanho?: number; cor?: string; traco?: number;
}) {
  const d = ICONES[nome];
  const path = useMemo(() => (Platform.OS === 'web' ? null : Skia.Path.MakeFromSVGString(d)), [d]);
  if (Platform.OS === 'web') {
    return createElement('svg', {
      width: tamanho, height: tamanho, viewBox: '0 0 24 24', fill: 'none', stroke: c, strokeWidth: traco,
      strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false,
      style: { flexShrink: 0, display: 'block' },
    }, createElement('path', { d }));
  }
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: tamanho, height: tamanho }}>
      <Canvas style={{ width: tamanho, height: tamanho }}>
        {path && (
          <Group transform={[{ scale: tamanho / 24 }]}>
            <Path path={path} style="stroke" strokeWidth={traco} strokeCap="round" strokeJoin="round" color={c} />
          </Group>
        )}
      </Canvas>
    </View>
  );
}

/** Anel de foco visível para quem navega por teclado (web). */
export const anelFoco = (focado?: boolean): ViewStyle | null =>
  focado ? ({ outlineColor: cor.amora, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: 2 } as ViewStyle) : null;

type Estado = { pressed: boolean; focused?: boolean; hovered?: boolean };

type BotaoProps = {
  titulo: string; onPress: () => void; tipo?: 'primario' | 'secundario' | 'texto';
  icone?: NomeIcone; desativado?: boolean; style?: StyleProp<ViewStyle>; testID?: string; dica?: string;
};
export function Botao({ titulo, onPress, tipo = 'primario', icone, desativado, style, testID, dica }: BotaoProps) {
  const corTxt = desativado ? cor.suave : tipo === 'primario' ? '#fff' : cor.amora;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={titulo}
      accessibilityHint={dica}
      accessibilityState={{ disabled: !!desativado }}
      disabled={desativado}
      onPress={onPress}
      hitSlop={tipo === 'texto' ? 6 : 0}
      style={(e) => {
        const { pressed, focused, hovered } = e as Estado;
        return [
          s.botao, tipo === 'secundario' && s.secundario, tipo === 'texto' && s.textoBtn,
          desativado && (tipo === 'texto' ? { opacity: 0.6 } : s.botaoDesativado),
          hovered && !desativado && tipo !== 'primario' && { backgroundColor: cor.amoraClaro },
          pressed && { transform: [{ scale: 0.97 }], opacity: 0.9 },
          anelFoco(focused), style,
        ];
      }}
    >
      {icone && <Icone nome={icone} tamanho={20} cor={corTxt} traco={2} />}
      <Text style={[s.botaoTxt, { color: corTxt }, tipo === 'texto' && s.botaoTxtTexto]}>{titulo}</Text>
    </Pressable>
  );
}

/** Botão só com ícone (mínimo 48×48 de área de toque). */
export function BotaoIcone({ icone, rotulo, onPress, style, testID }: {
  icone: NomeIcone; rotulo: string; onPress: () => void; style?: StyleProp<ViewStyle>; testID?: string;
}) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={rotulo} onPress={onPress}
      style={(e) => {
        const { pressed, focused } = e as Estado;
        return [s.botaoIcone, pressed && { transform: [{ scale: 0.94 }] }, anelFoco(focused), style];
      }}>
      <Icone nome={icone} cor={cor.amora} traco={2} />
    </Pressable>
  );
}

export function Chip({ titulo, ativo, onPress, testID, rotulo }: { titulo: string; ativo: boolean; onPress: () => void; testID?: string; rotulo?: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ selected: ativo }} accessibilityLabel={rotulo ?? titulo}
      onPress={onPress} hitSlop={{ top: 4, bottom: 4 }}
      style={(e) => {
        const { pressed, focused } = e as Estado;
        return [s.chip, ativo && s.chipAtivo, pressed && { opacity: 0.8 }, anelFoco(focused)];
      }}>
      {ativo && <Icone nome="check" tamanho={16} cor="#fff" traco={2.25} />}
      <Text style={[s.chipTxt, ativo && { color: '#fff' }]}>{titulo}</Text>
    </Pressable>
  );
}

/** Título de seção: rótulo pequeno espaçado com um fio à direita. */
export function Secao({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>
      <Text accessibilityRole="header" style={s.titulo}>{children}</Text>
      <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: cor.contorno, opacity: 0.5 }} />
    </View>
  );
}

export function Cartao({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.cartao, style]}>{children}</View>;
}

export function Vazio({ icone, titulo, texto, children }: { icone: NomeIcone; titulo: string; texto: string; children?: ReactNode }) {
  return (
    <View style={s.vazio}>
      <View style={s.vazioSelo}>
        <Icone nome={icone} tamanho={44} cor={cor.amora} traco={1.5} />
      </View>
      <Text accessibilityRole="header" style={s.vazioTitulo}>{titulo}</Text>
      <Text style={s.vazioTexto}>{texto}</Text>
      <View style={{ gap: 10, marginTop: 14, alignSelf: 'stretch' }}>{children}</View>
    </View>
  );
}

/** Mensagem de retorno (sucesso ou erro), anunciada pelo leitor de tela. */
export function Aviso({ texto, tipo = 'ok' }: { texto: string; tipo?: 'ok' | 'erro' }) {
  if (!texto) return null;
  const c = tipo === 'ok' ? cor.ok : cor.erro;
  return (
    <View accessibilityLiveRegion="polite" accessibilityRole={tipo === 'erro' ? 'alert' : undefined}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' }}>
      <Icone nome={tipo === 'ok' ? 'check' : 'alerta'} tamanho={18} cor={c} traco={2} />
      <Text style={[s.legenda, { color: c, fontFamily: fonte.medio, flexShrink: 1 }]}>{texto}</Text>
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

const campoBase: TextStyle = {
  backgroundColor: cor.cartao, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, minHeight: 52,
  borderWidth: 1, borderColor: cor.contorno, color: cor.texto, fontSize: 16, fontFamily: fonte.corpo,
};

export const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  botao: {
    backgroundColor: cor.amora, minHeight: 52, paddingVertical: 12, paddingHorizontal: 20, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8,
  },
  secundario: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: cor.amora },
  textoBtn: { backgroundColor: 'transparent', minHeight: 44, paddingVertical: 8, paddingHorizontal: 10 },
  botaoDesativado: { backgroundColor: cor.desativado, borderColor: cor.desativado },
  botaoTxt: { fontSize: 16, fontFamily: fonte.forte, letterSpacing: 0.2, textAlign: 'center', flexShrink: 1 },
  botaoTxtTexto: { textDecorationLine: 'underline', fontFamily: fonte.medio },
  botaoIcone: {
    width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: cor.amora, backgroundColor: cor.cartao,
  },
  chip: {
    minHeight: 40, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 6,
    borderWidth: 1, borderColor: cor.contorno, backgroundColor: cor.cartao,
  },
  chipAtivo: { backgroundColor: cor.tinta, borderColor: cor.tinta },
  chipTxt: { color: cor.texto, fontFamily: fonte.medio, fontSize: 14 },
  cartao: { backgroundColor: cor.cartao, borderRadius: 20, padding: 16, ...sombra },
  vazio: { alignItems: 'center', paddingHorizontal: 28, paddingVertical: 32, gap: 8, marginTop: 24, maxWidth: 520, width: '100%', alignSelf: 'center' },
  vazioSelo: {
    width: 96, height: 96, borderRadius: 48, backgroundColor: cor.amoraClaro, alignItems: 'center', justifyContent: 'center', marginBottom: 6,
  },
  vazioTitulo: { fontSize: 26, lineHeight: 32, fontFamily: fonte.display, color: cor.texto, textAlign: 'center' },
  vazioTexto: { fontSize: 16, lineHeight: 24, fontFamily: fonte.corpo, color: cor.suave, textAlign: 'center' },
  titulo: { fontSize: 12, fontFamily: fonte.forte, color: cor.suave, textTransform: 'uppercase', letterSpacing: 1.6 },
  display: { fontSize: 22, lineHeight: 28, fontFamily: fonte.display, color: cor.texto },
  corpo: { fontSize: 15, lineHeight: 22, fontFamily: fonte.corpo, color: cor.texto },
  corpoForte: { fontSize: 15, lineHeight: 22, fontFamily: fonte.forte, color: cor.texto },
  legenda: { fontSize: 13, lineHeight: 19, fontFamily: fonte.corpo, color: cor.suave },
  erro: { fontSize: 13, lineHeight: 19, fontFamily: fonte.medio, color: cor.erro },
  campo: campoBase,
});

export function confirmar(msg: string, ok: () => void) {
  if (Platform.OS === 'web') { if (confirm(msg)) ok(); return; }
  Alert.alert(msg, undefined, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Apagar', style: 'destructive', onPress: ok }]);
}
