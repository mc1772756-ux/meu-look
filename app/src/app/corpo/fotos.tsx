import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Canvas, Image as SkiaImage, type SkImage } from '@shopify/react-native-skia';
import { lerPerfil, salvarCorpo, salvarImagem, salvarPerfil } from '../../lib/armazenamento';
import {
  POSES, avisosDaFoto, mascaraRGBA, medirSilhueta, montarCorpo, segmentarPessoa, type Pose, type Silhueta,
} from '../../lib/corpo';
import { bitmapParaImagem, decodificar, reduzir, lerPixels, paraJpeg, type Bitmap } from '../../lib/imagem';
import { LIMITES, lerAltura } from '../../lib/perfil';
import { Botao, cor, pegarImagem, s } from '../../components/ui';

const LADO_ANALISE = 480;

export const DICAS = [
  ['👕', 'Roupa justa', 'Legging e top, ou roupa de ginástica. Prenda o cabelo para mostrar o pescoço e os ombros.'],
  ['🧱', 'Parede lisa atrás', 'Fique a cerca de 1 metro de uma parede lisa, de cor diferente da sua roupa e da sua pele. Nada de móveis, espelho ou porta atrás de você.'],
  ['💡', 'Boa luz', 'Luz de frente para você, sem sombra forte na parede. Luz do dia perto de uma janela funciona bem.'],
  ['📱', 'Celular em pé e reto', 'Peça para alguém fotografar ou apoie o celular a uns 2,5 m de você, na altura do umbigo, sem inclinar para cima ou para baixo.'],
  ['🧍‍♀️', 'Corpo inteiro', 'Da cabeça aos pés, com um pouco de espaço sobrando em cima e embaixo. Descalça ou com sapato baixo.'],
  ['🙆‍♀️', 'Postura', 'Corpo relaxado e reto. Nas fotos de frente e de costas, braços um pouco afastados do corpo e pés afastados na largura do quadril.'],
  ['📏', 'Mesma distância', 'Tire as 4 fotos no mesmo lugar, com o celular na mesma altura e distância.'],
] as const;

export const POSE_INFO: Record<Pose, { titulo: string; emoji: string; texto: string }> = {
  frente: { titulo: '1. De frente', emoji: '🧍‍♀️', texto: 'Olhe para a câmera. Braços afastados do corpo (uns 30°), pés na largura do quadril.' },
  costas: { titulo: '2. De costas', emoji: '🔙', texto: 'Vire de costas para a câmera, com os braços e os pés na mesma posição da foto de frente.' },
  direita: { titulo: '3. Lado direito', emoji: '➡️', texto: 'Seu ombro direito virado para a câmera. Braços retos ao lado do corpo, olhando para a frente.' },
  esquerda: { titulo: '4. Lado esquerdo', emoji: '⬅️', texto: 'Agora o ombro esquerdo virado para a câmera, na mesma posição.' },
};

type Foto = { b64: string; bmp: Bitmap; img: SkImage; tol: number; mascara: SkImage | null; sil: Silhueta | null; avisos: string[] };

const deixarDesenhar = () => new Promise<void>((r) => setTimeout(r, 0));

function analisar(bmp: Bitmap, tol: number) {
  const k = segmentarPessoa(bmp.px, bmp.w, bmp.h, tol);
  const sil = medirSilhueta(k);
  return { sil, avisos: avisosDaFoto(k, sil), mascara: bitmapParaImagem({ px: mascaraRGBA(k), w: k.w, h: k.h }) };
}

export default function FotosCorpo() {
  const { width } = useWindowDimensions();
  const [etapa, setEtapa] = useState<'dicas' | 'fotos'>('dicas');
  const [fotos, setFotos] = useState<Partial<Record<Pose, Foto>>>({});
  const [altura, setAltura] = useState('');
  const [ocupado, setOcupado] = useState<Pose | 'gerar' | null>(null);
  const [erro, setErro] = useState('');

  useEffect(() => { lerPerfil().then((p) => setAltura(p.altura ? String(p.altura) : '')); }, []);

  async function escolher(pose: Pose, origem: 'camera' | 'galeria') {
    setErro('');
    const b64 = await pegarImagem(origem);
    if (!b64) return;
    setOcupado(pose);
    try {
      await deixarDesenhar(); // mostra o indicador antes do processamento pesado
      const orig = decodificar(b64); // decodifica uma vez só
      const grande = reduzir(orig, 1280);
      const { img } = reduzir(grande.img, LADO_ANALISE);
      const bmp = lerPixels(img);
      const tol = 10;
      setFotos((f) => ({ ...f, [pose]: { b64: paraJpeg(grande.img, 85), bmp, img, tol, ...analisar(bmp, tol) } }));
    } catch (e) { setErro((e as Error).message); } finally { setOcupado(null); }
  }

  function ajustar(pose: Pose, d: number) {
    setFotos((v) => {
      const f = v[pose];
      if (!f) return v;
      const tol = Math.max(3, Math.min(40, f.tol + d));
      return { ...v, [pose]: { ...f, tol, ...analisar(f.bmp, tol) } };
    });
  }

  const alturaCm = lerAltura(altura);
  const alturaOk = typeof alturaCm === 'number' && alturaCm >= LIMITES.altura[0] && alturaCm <= LIMITES.altura[1];
  const prontas = POSES.filter((p) => fotos[p]?.sil).length;

  async function gerar() {
    if (!alturaOk || prontas < 4) return;
    setOcupado('gerar'); setErro('');
    try {
      await deixarDesenhar();
      const sils = Object.fromEntries(POSES.map((p) => [p, fotos[p]!.sil!])) as Record<Pose, Silhueta>;
      const corpo = montarCorpo(sils, alturaCm);
      if (corpo.aneis.length < 20) throw new Error('Não consegui montar o corpo com essas fotos. Confira as silhuetas e tente de novo.');
      const uris: string[] = [];
      for (const p of POSES) uris.push(await salvarImagem(fotos[p]!.b64, 'jpeg'));
      const perfil = await lerPerfil();
      if (perfil.altura !== alturaCm) await salvarPerfil({ ...perfil, altura: alturaCm });
      await salvarCorpo({ criadoEm: Date.now(), alturaCm, fotos: uris, dados: corpo });
      router.replace('/corpo');
    } catch (e) { setErro((e as Error).message); } finally { setOcupado(null); }
  }

  const largura = Math.min(width, 640) - 32;

  if (etapa === 'dicas') {
    return (
      <ScrollView style={s.tela} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <Text style={[s.vazioTitulo, { textAlign: 'center' }]}>Como tirar as fotos</Text>
        <Text style={[s.vazioTexto]}>
          Vou precisar de 4 fotos suas: de frente, de costas, do lado direito e do lado esquerdo. Com elas eu meço sua silhueta e monto o corpo 3D. As fotos ficam só no seu celular.
        </Text>
        {DICAS.map(([e, t, d]) => (
          <View key={t} style={{ flexDirection: 'row', gap: 12, backgroundColor: '#fff', padding: 12, borderRadius: 14, borderWidth: 1, borderColor: cor.linha }}>
            <Text style={{ fontSize: 26 }}>{e}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700', color: cor.texto }}>{t}</Text>
              <Text style={{ color: cor.suave, marginTop: 2, lineHeight: 19 }}>{d}</Text>
            </View>
          </View>
        ))}
        <Text style={s.titulo}>As 4 poses</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {POSES.map((p) => (
            <View key={p} style={{ width: (largura - 8) / 2, backgroundColor: cor.rosaClaro, borderRadius: 14, padding: 10 }}>
              <Text style={{ fontSize: 22 }}>{POSE_INFO[p].emoji}</Text>
              <Text style={{ fontWeight: '700', color: cor.texto }}>{POSE_INFO[p].titulo}</Text>
              <Text style={{ color: cor.texto, fontSize: 12, marginTop: 2 }}>{POSE_INFO[p].texto}</Text>
            </View>
          ))}
        </View>
        <Botao titulo="Entendi, vamos às fotos" onPress={() => setEtapa('fotos')} testID="ir-fotos" />
      </ScrollView>
    );
  }

  return (
    <ScrollView style={s.tela} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      <View style={{ gap: 6 }}>
        <Text style={s.titulo}>Sua altura (cm)</Text>
        <TextInput testID="altura-corpo" value={altura} onChangeText={setAltura} keyboardType="decimal-pad" placeholder="ex.: 165"
          placeholderTextColor={cor.suave} maxLength={5}
          style={{ backgroundColor: '#fff', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: cor.linha, color: cor.texto }} />
        <Text style={{ color: cor.suave, fontSize: 12 }}>É ela que dá a escala do corpo: as medidas saem em centímetros.</Text>
      </View>

      {POSES.map((p) => {
        const f = fotos[p];
        const info = POSE_INFO[p];
        let pw = largura * 0.45, ph = pw * 1.6;
        if (f) ph = (pw * f.bmp.h) / f.bmp.w;
        return (
          <View key={p} testID={`pose-${p}`} style={{ backgroundColor: '#fff', borderRadius: 18, padding: 12, gap: 8, borderWidth: 1, borderColor: f?.sil && !f.avisos.length ? cor.rosa : cor.linha }}>
            <Text style={{ fontWeight: '800', color: cor.texto, fontSize: 16 }}>{info.emoji} {info.titulo}</Text>
            <Text style={{ color: cor.suave }}>{info.texto}</Text>
            {f ? (
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <Canvas style={{ width: pw, height: ph, borderRadius: 12 }}>
                  <SkiaImage image={f.img} x={0} y={0} width={pw} height={ph} fit="fill" />
                  {f.mascara && <SkiaImage image={f.mascara} x={0} y={0} width={pw} height={ph} fit="fill" opacity={0.55} />}
                </Canvas>
                <View style={{ flex: 1, gap: 8 }}>
                  <Text style={{ color: cor.texto, fontSize: 13 }}>
                    Em rosa está o que eu reconheci como você. Se pegou parte do fundo ou faltou um pedaço, ajuste:
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    <Botao tipo="secundario" titulo="−" onPress={() => ajustar(p, -2)} style={{ width: 44 }} />
                    <Text style={{ flex: 1, textAlign: 'center', color: cor.texto, fontSize: 12 }}>Sensibilidade {f.tol}</Text>
                    <Botao tipo="secundario" titulo="+" onPress={() => ajustar(p, 2)} style={{ width: 44 }} />
                  </View>
                  {f.avisos.map((a) => <Text key={a} style={{ color: '#B3261E', fontSize: 12 }}>⚠️ {a}</Text>)}
                  {!f.avisos.length && <Text style={{ color: cor.rosa, fontWeight: '600', fontSize: 13 }}>✓ Silhueta ok</Text>}
                  <Botao tipo="texto" titulo="Trocar foto" onPress={() => escolher(p, 'galeria')} />
                </View>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Botao titulo="Tirar foto" style={{ flex: 1 }} onPress={() => escolher(p, 'camera')} />
                <Botao tipo="secundario" titulo="Galeria" style={{ flex: 1 }} onPress={() => escolher(p, 'galeria')} testID={`galeria-${p}`} />
              </View>
            )}
            {ocupado === p && <ActivityIndicator color={cor.rosa} />}
          </View>
        );
      })}

      {!!erro && <Text style={{ color: '#B3261E' }}>{erro}</Text>}
      {!alturaOk && <Text style={{ color: cor.suave, textAlign: 'center' }}>Informe sua altura para gerar o corpo.</Text>}
      <Botao titulo={ocupado === 'gerar' ? 'Montando…' : `Gerar corpo 3D (${prontas}/4 fotos)`}
        desativado={!alturaOk || prontas < 4 || !!ocupado} onPress={gerar} testID="gerar-corpo" />
      <Botao tipo="texto" titulo="Ver as instruções de novo" onPress={() => setEtapa('dicas')} />
    </ScrollView>
  );
}
