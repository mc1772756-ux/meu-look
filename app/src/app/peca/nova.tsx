import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Canvas, Image as SkiaImage, type SkImage } from '@shopify/react-native-skia';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { adicionarPeca, salvarImagem } from '../../lib/armazenamento';
import { CORES, EMOJI, GRUPOS, TIPOS, type Grupo } from '../../lib/guardaRoupa';
import { aparar, removerFundo, suavizarBorda } from '../../lib/recorte';
import { abrirReduzida, bitmapParaImagem, lerPixels, paraPng, pincel, type Bitmap } from '../../lib/imagem';
import { Botao, Chip, cor, pegarImagem, s } from '../../components/ui';

const LADO_MAX = 1024;

export default function NovaPeca() {
  const { width, height } = useWindowDimensions();
  const [orig, setOrig] = useState<Bitmap | null>(null);
  const atual = useRef<Uint8ClampedArray | null>(null);
  const [img, setImg] = useState<SkImage | null>(null);
  const [tol, setTol] = useState(18);
  const [modo, setModo] = useState<'apagar' | 'restaurar'>('apagar');
  const [raio, setRaio] = useState(18);
  const [categoria, setCategoria] = useState<Grupo>('Parte de cima');
  const [tipo, setTipo] = useState<string | undefined>(undefined);
  const [cores, setCores] = useState<string[]>([]);
  const [nome, setNome] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const quadro = useRef<number | null>(null);

  const redesenhar = useCallback(() => {
    if (quadro.current != null || !orig) return;
    quadro.current = requestAnimationFrame(() => {
      quadro.current = null;
      if (atual.current) setImg(bitmapParaImagem({ px: atual.current, w: orig.w, h: orig.h }));
    });
  }, [orig]);

  const recortar = useCallback((b: Bitmap, t: number) => {
    atual.current = t < 0 ? new Uint8ClampedArray(b.px) : suavizarBorda(removerFundo(b.px, b.w, b.h, t), b.w, b.h);
    setImg(bitmapParaImagem({ px: atual.current, w: b.w, h: b.h }));
  }, []);

  useEffect(() => { if (orig) recortar(orig, tol); }, [orig, tol, recortar]);

  async function escolher(origem: 'camera' | 'galeria') {
    setErro('');
    const b64 = await pegarImagem(origem);
    if (!b64) return;
    setOcupado(true);
    try {
      const { img: red } = abrirReduzida(b64, LADO_MAX);
      setOrig(lerPixels(red));
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  // tamanho do quadro de edição, mantendo a proporção da foto
  const maxW = Math.min(width, 600) - 32, maxH = height * 0.5;
  let cw = maxW, ch = orig ? (maxW * orig.h) / orig.w : maxW;
  if (ch > maxH) { cw = (cw * maxH) / ch; ch = maxH; }
  const k = orig ? orig.w / cw : 1;

  const pintar = (x: number, y: number) => {
    if (!orig || !atual.current) return;
    pincel(atual.current, orig.px, orig.w, orig.h, x * k, y * k, raio * k, modo === 'apagar');
    redesenhar();
  };
  const pan = usePanGesture({
    minDistance: 0, runOnJS: true,
    onBegin: (e) => pintar(e.x, e.y),
    onUpdate: (e) => pintar(e.x, e.y),
  });

  async function salvar() {
    if (!orig || !atual.current) return;
    setOcupado(true);
    try {
      const r = aparar(atual.current, orig.w, orig.h);
      if (!r) { setErro('A peça ficou vazia. Diminua a tolerância ou use “Restaurar”.'); return; }
      const uri = await salvarImagem(paraPng(bitmapParaImagem(r)));
      await adicionarPeca({ uri, categoria, tipo, cores: cores.length ? cores : undefined, nome: nome.trim() || undefined, w: r.w, h: r.h });
      router.back();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  if (!orig) {
    return (
      <View style={[s.tela, { padding: 24, gap: 12, justifyContent: 'center' }]}>
        <Text style={{ fontSize: 40, textAlign: 'center' }}>📸</Text>
        <Text style={[s.vazioTitulo, { textAlign: 'center' }]}>Foto da roupa</Text>
        <Text style={[s.vazioTexto, { marginBottom: 12 }]}>
          Dica: roupa esticada sobre um fundo liso e de cor diferente da peça, com boa luz.
        </Text>
        <Botao titulo="Tirar foto" onPress={() => escolher('camera')} />
        <Botao tipo="secundario" titulo="Escolher da galeria" onPress={() => escolher('galeria')} testID="galeria-peca" />
        {ocupado && <ActivityIndicator color={cor.rosa} />}
        {!!erro && <Text style={{ color: '#B3261E', textAlign: 'center' }}>{erro}</Text>}
      </View>
    );
  }

  return (
    <ScrollView style={s.tela} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
      <View style={{ alignItems: 'center' }}>
        <GestureDetector gesture={pan}>
          <View testID="quadro-recorte" style={{ width: cw, height: ch, borderRadius: 16, overflow: 'hidden', backgroundColor: cor.nude }}>
            <Canvas style={{ width: cw, height: ch }}>
              {img && <SkiaImage image={img} x={0} y={0} width={cw} height={ch} fit="fill" />}
            </Canvas>
          </View>
        </GestureDetector>
        <Text style={{ color: cor.suave, fontSize: 12, marginTop: 6 }}>
          Passe o dedo para {modo === 'apagar' ? 'apagar sobras do fundo' : 'trazer de volta partes da peça'}.
        </Text>
      </View>

      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Chip titulo="🧽 Apagar" ativo={modo === 'apagar'} onPress={() => setModo('apagar')} />
        <Chip titulo="🖌️ Restaurar" ativo={modo === 'restaurar'} onPress={() => setModo('restaurar')} />
        {[10, 18, 32].map((r, i) => (
          <Chip key={r} titulo={['Fino', 'Médio', 'Grosso'][i]} ativo={raio === r} onPress={() => setRaio(r)} />
        ))}
      </View>

      <View style={{ gap: 8 }}>
        <Text style={s.titulo}>Recorte automático</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Botao tipo="secundario" titulo="−" onPress={() => setTol((t) => Math.max(0, t - 4))} style={{ width: 48 }} />
          <Text style={{ flex: 1, textAlign: 'center', color: cor.texto }}>
            {tol < 0 ? 'Desligado' : `Tolerância ${tol}`}
          </Text>
          <Botao tipo="secundario" titulo="+" onPress={() => setTol((t) => Math.min(60, Math.max(0, t) + 4))} style={{ width: 48 }} />
        </View>
        <Botao tipo="texto" titulo={tol < 0 ? 'Ligar recorte automático' : 'Desfazer recorte (foto inteira)'}
          onPress={() => setTol((t) => (t < 0 ? 18 : -1))} />
      </View>

      <View style={{ gap: 8 }}>
        <Text style={s.titulo}>Grupo</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {GRUPOS.map((c) => <Chip key={c} titulo={`${EMOJI[c]} ${c}`} ativo={categoria === c}
            onPress={() => { setCategoria(c); setTipo(undefined); }} />)}
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <Text style={s.titulo}>Tipo</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {TIPOS[categoria].map((t) => <Chip key={t} titulo={t} ativo={tipo === t}
            onPress={() => setTipo((x) => (x === t ? undefined : t))} />)}
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <Text style={s.titulo}>Cor (pode marcar mais de uma)</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {CORES.map((c) => <Chip key={c.nome} titulo={c.nome} ativo={cores.includes(c.nome)}
            onPress={() => setCores((v) => (v.includes(c.nome) ? v.filter((x) => x !== c.nome) : [...v, c.nome]))} />)}
        </View>
      </View>
      <TextInput placeholder="Nome (opcional), ex.: vestido floral" placeholderTextColor={cor.suave}
        value={nome} onChangeText={setNome} maxLength={40}
        style={{ backgroundColor: '#fff', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: cor.linha, color: cor.texto }} />

      {!!erro && <Text style={{ color: '#B3261E' }}>{erro}</Text>}
      <Botao titulo={ocupado ? 'Salvando…' : 'Salvar no guarda-roupa'} onPress={salvar} desativado={ocupado} testID="salvar-peca" />
      <Botao tipo="texto" titulo="Trocar foto" onPress={() => { setOrig(null); setImg(null); }} />
    </ScrollView>
  );
}
