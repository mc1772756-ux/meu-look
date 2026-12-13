import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Canvas, Image as SkiaImage, type SkImage } from '@shopify/react-native-skia';
import { TONS_PELE } from '../../lib/aparencia';
import { lerPerfil, salvarCorpo, salvarImagem, salvarPerfil } from '../../lib/armazenamento';
import { DIAGONAIS, POSES, avisosDaFoto, medirSilhueta, segmentarPessoa, type FotoExtra, type Pose, type PoseFoto, type Silhueta } from '../../lib/silhueta';
import { mascaraRGBA } from '../../lib/malha';
import { montarCorpo } from '../../lib/corpo';
import { bitmapParaImagem, decodificar, reduzir, lerPixels, paraJpeg, type Bitmap } from '../../lib/imagem';
import { estimarPele, peleDeHex } from '../../lib/paleta';
import { LIMITES, lerAltura, lerNumero, validarPerfil } from '../../lib/perfil';
import { Aviso, Botao, BotaoIcone, Cartao, Secao, cor, pegarImagem, s } from '../../components/ui';

const LADO_ANALISE = 480;

/** Instruções de captura. A precisão por número de fotos vem do teste em docs/quantas-fotos.md. */
export const DICAS = [
  ['Roupa bem justa ou de banho', 'Biquíni, maiô, ou top e legging justos. Roupa larga engorda a silhueta e as medidas saem erradas. Prenda o cabelo no alto para mostrar o pescoço e os ombros. Fique descalça.'],
  ['Parede lisa atrás', 'Fique a cerca de 1 metro de uma parede lisa, de cor diferente da sua roupa e da sua pele. Nada de móveis, espelho ou porta atrás de você.'],
  ['Boa luz', 'Luz de frente para você, sem sombra forte na parede. Luz do dia perto de uma janela funciona bem.'],
  ['Celular em pé, reto e longe', 'Apoie o celular a 2,5 ou 3 metros, na altura da sua cintura, em pé e sem inclinar. Use o temporizador ou peça ajuda. Não mude o celular de lugar entre as fotos.'],
  ['Corpo inteiro', 'Da cabeça aos pés, com um pouco de espaço sobrando em cima, embaixo e dos lados (inclusive das mãos).'],
  ['Marque o chão', 'Faça uma cruz com fita no chão e deixe os pés sempre no centro dela. Para cada foto, gire no lugar usando as linhas da cruz como guia.'],
  ['Postura', 'Corpo reto e relaxado, respiração normal (sem encolher a barriga), pés afastados na largura do quadril.'],
] as const;

type InfoPose = { titulo: string; texto: string };
const BRACOS_A = 'Braços afastados do corpo, uns 30°.';
const BRACOS_T = 'Braços abertos em T, na altura dos ombros.';
export const POSE_INFO: Record<PoseFoto, InfoPose> = {
  frente: { titulo: 'De frente', texto: `Olhe para a câmera. ${BRACOS_A}` },
  direita: { titulo: 'Lado direito', texto: 'Ombro direito virado para a câmera, olhando para a frente. Braços retos ao lado do corpo.' },
  costas: { titulo: 'De costas', texto: `Costas para a câmera. ${BRACOS_A}` },
  esquerda: { titulo: 'Lado esquerdo', texto: 'Ombro esquerdo virado para a câmera, olhando para a frente. Braços retos ao lado do corpo.' },
  'frente-direita': { titulo: 'Diagonal frente-direita', texto: `Meio caminho entre a foto de frente e a do lado direito. ${BRACOS_T}` },
  'costas-direita': { titulo: 'Diagonal costas-direita', texto: `Meio caminho entre o lado direito e as costas. ${BRACOS_T}` },
  'costas-esquerda': { titulo: 'Diagonal costas-esquerda', texto: `Meio caminho entre as costas e o lado esquerdo. ${BRACOS_T}` },
  'frente-esquerda': { titulo: 'Diagonal frente-esquerda', texto: `Meio caminho entre o lado esquerdo e a frente. ${BRACOS_T}` },
};
const ORDEM: PoseFoto[] = [...POSES, ...DIAGONAIS];
const MAX_POR_POSE = 3;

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
  const [fotos, setFotos] = useState<Partial<Record<PoseFoto, Foto[]>>>({});
  const [altura, setAltura] = useState('');
  const [peso, setPeso] = useState('');
  const [idade, setIdade] = useState('');
  const [tom, setTom] = useState<number | undefined>();
  const [med, setMed] = useState({ busto: '', cintura: '', quadril: '' });
  const [ocupado, setOcupado] = useState<PoseFoto | 'gerar' | null>(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    lerPerfil().then((p) => {
      setAltura(p.altura ? String(p.altura) : '');
      setPeso(p.peso ? String(p.peso).replace('.', ',') : '');
      setIdade(p.idade ? String(p.idade) : '');
      setTom(p.tomPele);
      setMed({ busto: p.busto ? String(p.busto) : '', cintura: p.cintura ? String(p.cintura) : '', quadril: p.quadril ? String(p.quadril) : '' });
    });
  }, []);

  /** `qual`: índice a trocar; sem ele, acrescenta uma repetição. */
  async function escolher(pose: PoseFoto, origem: 'camera' | 'galeria', qual?: number) {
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
      const nova: Foto = { b64: paraJpeg(grande.img, 85), bmp, img, tol, ...analisar(bmp, tol) };
      setFotos((f) => {
        const lista = [...(f[pose] ?? [])];
        if (qual != null && qual < lista.length) lista[qual] = nova; else lista.push(nova);
        return { ...f, [pose]: lista.slice(0, MAX_POR_POSE) };
      });
    } catch (e) { setErro((e as Error).message); } finally { setOcupado(null); }
  }

  function ajustar(pose: PoseFoto, qual: number, d: number) {
    setFotos((v) => {
      const f = v[pose]?.[qual];
      if (!f) return v;
      const tol = Math.max(3, Math.min(40, f.tol + d));
      const lista = [...v[pose]!];
      lista[qual] = { ...f, tol, ...analisar(f.bmp, tol) };
      return { ...v, [pose]: lista };
    });
  }

  function remover(pose: PoseFoto, qual: number) {
    setFotos((v) => ({ ...v, [pose]: (v[pose] ?? []).filter((_, i) => i !== qual) }));
  }

  const alturaCm = lerAltura(altura);
  const alturaOk = typeof alturaCm === 'number' && alturaCm >= LIMITES.altura[0] && alturaCm <= LIMITES.altura[1];
  // peso e idade são opcionais; só entram se forem válidos
  const pesoN = lerNumero(peso), idadeN = lerNumero(idade);
  // texto inválido (null) vira NaN para aparecer como erro em vez de sumir calado
  const errosOpc = validarPerfil({ peso: pesoN === null ? NaN : pesoN, idade: idadeN === null ? NaN : idadeN });
  const pesoOk = typeof pesoN === 'number' && !errosOpc.peso ? pesoN : undefined;
  const idadeOk = typeof idadeN === 'number' && !errosOpc.idade ? idadeN : undefined;
  const tomOk = typeof tom === 'number' && !!TONS_PELE[tom];
  // medidas digitadas são opcionais; só entram se estiverem na faixa válida
  const medOk = Object.fromEntries((['busto', 'cintura', 'quadril'] as const).map((k) => {
    const n = lerNumero(med[k]);
    return [k, typeof n === 'number' && n >= LIMITES.medida[0] && n <= LIMITES.medida[1] ? n : undefined];
  })) as Record<'busto' | 'cintura' | 'quadril', number | undefined>;
  const boas = (p: PoseFoto) => (fotos[p] ?? []).filter((f) => f.sil);
  const prontas = POSES.filter((p) => boas(p).length).length;
  const diagonais = DIAGONAIS.filter((p) => boas(p).length).length;
  const total = ORDEM.reduce((n, p) => n + boas(p).length, 0);

  async function gerar() {
    if (!alturaOk || !tomOk || prontas < 4) return;
    setOcupado('gerar'); setErro('');
    try {
      await deixarDesenhar();
      // a primeira foto de cada pose obrigatória monta o corpo; diagonais e repetições refinam as medidas
      const sils = Object.fromEntries(POSES.map((p) => [p, boas(p)[0].sil!])) as Record<Pose, Silhueta>;
      const extras: FotoExtra[] = ORDEM.flatMap((p) => boas(p).slice(POSES.includes(p as Pose) ? 1 : 0).map((f) => ({ pose: p, sil: f.sil! })));
      const corpo = montarCorpo(sils, alturaCm, extras, { peso: pesoOk, idade: idadeOk });
      if (corpo.aneis.length < 20) throw new Error('Não consegui montar o corpo com essas fotos. Confira as silhuetas e tente de novo.');
      const uris: string[] = [];
      for (const p of ORDEM) for (const f of boas(p)) uris.push(await salvarImagem(f.b64, 'jpeg'));
      const perfil = await lerPerfil();

      // tom de pele pela foto de frente (só a cor média fica guardada); tom escolhido à mão é mantido
      let pele = perfil.pele;
      const f0 = boas('frente')[0];
      if (!pele || pele.auto) try {
        const k = segmentarPessoa(f0.bmp.px, f0.bmp.w, f0.bmp.h, f0.tol);
        const hex = f0.sil ? estimarPele(f0.bmp.px, k, f0.sil) : null;
        if (hex) pele = peleDeHex(hex);
      } catch { /* sem tom de pele: o resto do avatar segue */ }
      await salvarCorpo({ criadoEm: Date.now(), alturaCm, fotos: uris, qtdFotos: uris.length, diagonais, dados: corpo });
      const novo = { ...perfil, altura: alturaCm, tomPele: tom, ...Object.fromEntries(Object.entries(medOk).filter(([, v]) => v !== undefined)), ...(pesoOk ? { peso: pesoOk } : {}), ...(idadeOk ? { idade: idadeOk } : {}), ...(pele ? { pele } : {}) };
      await salvarPerfil(novo);
      router.replace('/corpo');
    } catch (e) { setErro((e as Error).message); } finally { setOcupado(null); }
  }

  const largura = Math.min(width, 640) - 32;

  function cartaoPose(p: PoseFoto) {
    const lista = fotos[p] ?? [];
    const f = lista[0];
    const info = POSE_INFO[p];
    const pw = largura * 0.45;
    const ph = f ? (pw * f.bmp.h) / f.bmp.w : pw * 1.6;
    const tudoOk = lista.length > 0 && lista.every((x) => x.sil && !x.avisos.length);
    return (
      <View key={p} testID={`pose-${p}`} style={[s.cartao, { gap: 10, borderWidth: 2, borderColor: tudoOk ? cor.ok : 'transparent' }]}>
        <Text accessibilityRole="header" style={[s.display, { fontSize: 19 }]}>{info.titulo}</Text>
        <Text style={s.legenda}>{info.texto}</Text>
        {f ? (
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Canvas style={{ width: pw, height: ph, borderRadius: 12 }}>
              <SkiaImage image={f.img} x={0} y={0} width={pw} height={ph} fit="fill" />
              {f.mascara && <SkiaImage image={f.mascara} x={0} y={0} width={pw} height={ph} fit="fill" opacity={0.55} />}
            </Canvas>
            <View style={{ flex: 1, gap: 8 }}>
              <Text style={[s.legenda, { color: cor.texto }]}>
                Em rosa está o que eu reconheci como você. Se pegou parte do fundo ou faltou um pedaço, ajuste:
              </Text>
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                <BotaoIcone icone="menos" rotulo="Diminuir sensibilidade" onPress={() => ajustar(p, 0, -2)} />
                <Text style={[s.legenda, { flex: 1, textAlign: 'center', color: cor.texto }]}>Sensibilidade {f.tol}</Text>
                <BotaoIcone icone="mais" rotulo="Aumentar sensibilidade" onPress={() => ajustar(p, 0, 2)} />
              </View>
              {f.avisos.map((a) => <Aviso key={a} tipo="erro" texto={a} />)}
              {!f.avisos.length && <Aviso texto="Silhueta ok" />}
              <Botao tipo="texto" titulo="Trocar foto" onPress={() => escolher(p, 'galeria', 0)} />
            </View>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Botao icone="camera" titulo="Tirar foto" style={{ flex: 1, paddingHorizontal: 10 }} onPress={() => escolher(p, 'camera')} />
            <Botao icone="galeria" tipo="secundario" titulo="Galeria" style={{ flex: 1, paddingHorizontal: 10 }} onPress={() => escolher(p, 'galeria')} testID={`galeria-${p}`} />
          </View>
        )}
        {lista.slice(1).map((x, k) => (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Canvas style={{ width: 44, height: (44 * x.bmp.h) / x.bmp.w, borderRadius: 6 }}>
              <SkiaImage image={x.img} x={0} y={0} width={44} height={(44 * x.bmp.h) / x.bmp.w} fit="fill" />
              {x.mascara && <SkiaImage image={x.mascara} x={0} y={0} width={44} height={(44 * x.bmp.h) / x.bmp.w} fit="fill" opacity={0.55} />}
            </Canvas>
            <Text style={[s.legenda, { flex: 1, color: x.avisos.length ? cor.erro : cor.texto }]}>
              Repetição {k + 1}{x.avisos.length ? `: ${x.avisos[0]}` : ': silhueta ok'}
            </Text>
            <Botao tipo="texto" titulo="Tirar" onPress={() => remover(p, k + 1)} />
          </View>
        ))}
        {f && lista.length < MAX_POR_POSE && (
          <Botao tipo="texto" icone="mais" titulo="Repetir esta pose (mais precisão)" onPress={() => escolher(p, 'galeria')} testID={`repetir-${p}`} />
        )}
        {ocupado === p && <ActivityIndicator color={cor.rosa} />}
      </View>
    );
  }

  if (etapa === 'dicas') {
    return (
      <ScrollView style={s.tela} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <Text style={[s.vazioTitulo, { textAlign: 'center' }]}>Como tirar as fotos</Text>
        <Text style={s.vazioTexto}>
          Com fotos suas de vários lados eu monto o seu avatar 3D e meço busto, cintura e quadril. Você faz isso uma vez só: depois, todas as provas de roupa usam esse avatar.
        </Text>
        <Cartao style={{ gap: 6, backgroundColor: cor.amoraClaro }}>
          <Text style={s.corpoForte}>Suas fotos são só suas</Text>
          <Text style={[s.legenda, { color: cor.texto }]}>
            Elas ficam só neste celular e não são enviadas para lugar nenhum. Depois de gerar o avatar, elas ficam escondidas, e você pode apagá-las quando quiser sem perder o avatar.
          </Text>
        </Cartao>
        <Cartao style={{ gap: 14 }}>
          {DICAS.map(([t, d], i) => (
            <View key={t} style={{ flexDirection: 'row', gap: 14 }}>
              <Text style={[s.display, { color: cor.amora, width: 28, fontSize: 20 }]}>{String(i + 1).padStart(2, '0')}</Text>
              <View style={{ flex: 1 }}>
                <Text style={s.corpoForte}>{t}</Text>
                <Text style={[s.legenda, { marginTop: 2 }]}>{d}</Text>
              </View>
            </View>
          ))}
        </Cartao>
        <Secao style={{ marginTop: 6 }}>Quantas fotos</Secao>
        <Cartao style={{ gap: 8 }}>
          <Text style={s.corpo}><Text style={s.corpoForte}>4 obrigatórias</Text> (frente, lado direito, costas, lado esquerdo): avatar pronto, medidas com erro de até uns 5 cm.</Text>
          <Text style={s.corpo}><Text style={s.corpoForte}>8, recomendado</Text> (mais as 4 diagonais, de braços em T): medidas com erro de 2 a 3 cm.</Text>
          <Text style={s.corpo}><Text style={s.corpoForte}>Repetir</Text> as 8 fotos deixa as medidas ainda mais firmes.</Text>
          <Text style={s.legenda}>Tire na ordem, girando sempre para o mesmo lado: frente, diagonal, lado, diagonal, costas e assim por diante.</Text>
        </Cartao>
        <Secao style={{ marginTop: 6 }}>As poses</Secao>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {ORDEM.map((p) => (
            <View key={p} style={{ width: (largura - 8) / 2, backgroundColor: POSES.includes(p as Pose) ? cor.amoraClaro : cor.nude, borderRadius: 16, padding: 12 }}>
              <Text style={s.corpoForte}>{POSE_INFO[p].titulo}</Text>
              <Text style={[s.legenda, { color: cor.texto, marginTop: 2 }]}>{POSE_INFO[p].texto}</Text>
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
          accessibilityLabel="Sua altura em centímetros" style={s.campo} />
        <Text style={s.legenda}>É ela que dá a escala do corpo: as medidas saem em centímetros.</Text>
      </View>
      <View style={{ gap: 6 }}>
        <Text style={s.titulo}>Seu tom de pele (obrigatório)</Text>
        <Text style={s.legenda}>{tomOk ? TONS_PELE[tom as number].nome : 'Toque na cor mais parecida com a sua.'}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }} testID="tons-pele">
          {TONS_PELE.map((o, i) => (
            <Pressable key={o.nome} accessibilityRole="radio" accessibilityLabel={o.nome} accessibilityState={{ selected: tom === i }}
              onPress={() => setTom(i)}
              style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: `rgb(${o.rgb.join(',')})`, borderWidth: tom === i ? 3 : 1, borderColor: tom === i ? cor.amora : cor.contorno }} />
          ))}
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <Text style={s.titulo}>Suas medidas em cm (opcional)</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {([['busto', 'Busto'], ['cintura', 'Cintura'], ['quadril', 'Quadril']] as const).map(([k, rot]) => (
            <TextInput key={k} testID={`${k}-corpo`} value={med[k]} onChangeText={(t) => setMed((m) => ({ ...m, [k]: t }))} keyboardType="decimal-pad"
              placeholder={rot} placeholderTextColor={cor.suave} maxLength={5} accessibilityLabel={`${rot} em centímetros (opcional)`} style={[s.campo, { flex: 1 }]} />
          ))}
        </View>
        <Text style={s.legenda}>Se você souber, digite. Elas valem mais que a estimativa das fotos e ajudam a conferir o avatar.</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={s.titulo}>Peso (kg)</Text>
          <TextInput testID="peso-corpo" value={peso} onChangeText={setPeso} keyboardType="decimal-pad" placeholder="opcional"
            placeholderTextColor={cor.suave} maxLength={6} accessibilityLabel="Seu peso em quilos (opcional)" style={s.campo} />
          {!!peso && !!errosOpc.peso && <Text style={s.erro}>{errosOpc.peso}</Text>}
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={s.titulo}>Idade</Text>
          <TextInput testID="idade-corpo" value={idade} onChangeText={setIdade} keyboardType="number-pad" placeholder="opcional"
            placeholderTextColor={cor.suave} maxLength={3} accessibilityLabel="Sua idade em anos (opcional)" style={s.campo} />
          {!!idade && !!errosOpc.idade && <Text style={s.erro}>{errosOpc.idade}</Text>}
        </View>
      </View>
      <Text style={s.legenda}>Peso e idade ajudam quando você tira só as 4 fotos obrigatórias: corrigem a profundidade do corpo, que é a medida mais difícil pela foto de lado.</Text>

      <Secao>Obrigatórias</Secao>
      {POSES.map((p) => cartaoPose(p))}
      <Secao style={{ marginTop: 6 }}>Mais precisão (recomendado)</Secao>
      <Text style={s.legenda}>As diagonais, de braços em T, deixam as medidas 2 a 3 vezes mais precisas.</Text>
      {DIAGONAIS.map((p) => cartaoPose(p))}

      <Aviso tipo="erro" texto={erro} />
      {!tomOk && <Text style={[s.legenda, { textAlign: 'center' }]}>Escolha o seu tom de pele para gerar o corpo.</Text>}
      {!alturaOk && <Text style={[s.legenda, { textAlign: 'center' }]}>Informe sua altura para gerar o corpo.</Text>}
      <Botao titulo={ocupado === 'gerar' ? 'Montando…' : prontas < 4 ? `Gerar avatar 3D (${prontas}/4 obrigatórias)` : `Gerar avatar 3D com ${total} fotos`}
        desativado={!alturaOk || !tomOk || prontas < 4 || !!ocupado} onPress={gerar} testID="gerar-corpo" />
      <Botao tipo="texto" titulo="Ver as instruções de novo" onPress={() => setEtapa('dicas')} />
    </ScrollView>
  );
}
