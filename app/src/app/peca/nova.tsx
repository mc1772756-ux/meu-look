import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Canvas, Image as SkiaImage, type SkImage } from '@shopify/react-native-skia';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { adicionarPeca, salvarImagem } from '../../lib/armazenamento';
import { CORES, GRUPOS, TIPOS, ehGrupo, type Grupo } from '../../lib/guardaRoupa';
import { identificarPeca, type Sugestao } from '../../lib/identificar';
import { TAMANHO_MB, baixado, baixar, reconhecer, suportado, type Palpite } from '../../lib/reconhecer';
import { detectarRoupa } from '../../lib/roupaIA';
import { aparar, removerFundoComIA, suavizarBorda } from '../../lib/recorte';
import { abrirReduzida, bitmapParaImagem, lerPixels, paraPng, pincel, type Bitmap } from '../../lib/imagem';
import { CamposTamanho, lerMedidasPeca } from '../../components/CamposTamanho';
import { tamanhoValido } from '../../lib/caimento';
import { Aviso, Botao, BotaoIcone, Cartao, Chip, Icone, Secao, Vazio, cor, fonte, pegarImagem, s } from '../../components/ui';

const LADO_MAX = 1024;

export default function NovaPeca() {
  const { width, height } = useWindowDimensions();
  const [orig, setOrig] = useState<Bitmap | null>(null);
  const atual = useRef<Uint8ClampedArray | null>(null);
  const [img, setImg] = useState<SkImage | null>(null);
  const [tol, setTol] = useState(18);
  const [modo, setModo] = useState<'apagar' | 'restaurar'>('apagar');
  const [raio, setRaio] = useState(18);
  // aberta de dentro de uma gaveta: começa nela
  const { grupo: grupoParam } = useLocalSearchParams<{ grupo?: string }>();
  const gavetaInicial: Grupo | null = ehGrupo(grupoParam) ? grupoParam : null;
  const [categoria, setCategoria] = useState<Grupo>(gavetaInicial ?? 'Parte de cima');
  const [tipo, setTipo] = useState<string | undefined>(undefined);
  const [cores, setCores] = useState<string[]>([]);
  const [nome, setNome] = useState('');
  const [tamanho, setTamanho] = useState<string | undefined>();
  const [medidasPeca, setMedidasPeca] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const quadro = useRef<number | null>(null);
  // sugestão automática pela silhueta; não passa por cima do que a pessoa escolheu
  const [sugestao, setSugestao] = useState<Sugestao | null>(null);
  const mexeuNoTipo = useRef(false), mexeuNasCores = useRef(false);
  // reconhecimento por IA no aparelho (só na web): manda no tipo quando está ligado
  const [ia, setIa] = useState<'indisponivel' | 'desligada' | 'baixando' | 'pronta' | 'erro'>('indisponivel');
  const [progresso, setProgresso] = useState(0);
  const [palpite, setPalpite] = useState<Palpite | null>(null);
  const [analisando, setAnalisando] = useState(false);
  const [falhaIa, setFalhaIa] = useState(false);
  const palpiteRef = useRef<Palpite | null>(null);

  const redesenhar = useCallback(() => {
    if (quadro.current != null || !orig) return;
    quadro.current = requestAnimationFrame(() => {
      quadro.current = null;
      if (atual.current) setImg(bitmapParaImagem({ px: atual.current, w: orig.w, h: orig.h }));
    });
  }, [orig]);

  const maskIA = useRef<Uint8Array | null>(null);
  const tolRef = useRef(0);

  const recortar = useCallback((b: Bitmap, t: number) => {
    atual.current = t < 0 ? new Uint8ClampedArray(b.px) : suavizarBorda(removerFundoComIA(b.px, b.w, b.h, t, maskIA.current), b.w, b.h);
    setImg(bitmapParaImagem({ px: atual.current, w: b.w, h: b.h }));
    const sug = t < 0 ? null : identificarPeca(atual.current, b.w, b.h);
    setSugestao(sug);
    // aberta de dentro de uma gaveta: só troca de gaveta se a forma não deixa dúvida
    const aplica = sug && (!gavetaInicial || sug.grupo === gavetaInicial || sug.confianca === 'alta');
    if (!mexeuNoTipo.current && !palpiteRef.current) {
      setCategoria(aplica ? sug.grupo : gavetaInicial ?? 'Parte de cima');
      setTipo(aplica ? sug.tipo : undefined);
    }
    if (!mexeuNasCores.current) setCores(sug?.cores ?? []);
  }, [gavetaInicial]);

  // no Android a região "polite" já anuncia; no iOS é preciso pedir
  useEffect(() => {
    if (Platform.OS === 'ios' && sugestao) AccessibilityInfo.announceForAccessibility(`Parece ${sugestao.tipo ?? sugestao.grupo}. ${sugestao.motivo}`);
  }, [sugestao]);

  useEffect(() => {
    if (!suportado()) return;
    let vivo = true;
    baixado().then((b) => { if (vivo) setIa(b ? 'pronta' : 'desligada'); }).catch(() => { if (vivo) setIa('desligada'); });
    return () => { vivo = false; };
  }, []);

  // foto nova com a IA pronta: reconhece a foto original (antes do recorte)
  useEffect(() => {
    palpiteRef.current = null; setPalpite(null); setFalhaIa(false); setAnalisando(false);
    if (!orig || ia !== 'pronta') return;
    let vivo = true;
    setAnalisando(true);
    reconhecer(orig)
      .then((p) => {
        if (!vivo || !p) return;
        palpiteRef.current = p; setPalpite(p);
        // aberta de dentro de uma gaveta: só troca de gaveta se a IA tiver certeza
        if (!mexeuNoTipo.current && (!gavetaInicial || p.grupo === gavetaInicial || p.confianca === 'alta')) {
          setCategoria(p.grupo); setTipo(p.tipo);
        }
      })
      // sem a IA, fica a sugestão pela silhueta
      .catch(() => { if (vivo) setFalhaIa(true); })
      .finally(() => { if (vivo) setAnalisando(false); });
    return () => { vivo = false; setAnalisando(false); };
  }, [orig, ia, gavetaInicial]);

  async function ligarIa() {
    setIa('baixando'); setProgresso(0);
    try {
      await baixar(setProgresso);
      setIa('pronta');
    } catch {
      setIa('erro');
    }
  }

  // IA de roupa como reforço do recorte por cor (só web); recorta de novo quando a máscara chega
  useEffect(() => {
    maskIA.current = null;
    if (!orig) return;
    let vivo = true;
    detectarRoupa(orig.px as Uint8ClampedArray, orig.w, orig.h).then((m) => { if (vivo && m) { maskIA.current = m; recortar(orig, tol); } }).catch(() => {});
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orig]);
  useEffect(() => { tolRef.current = tol; if (orig) recortar(orig, tol); }, [orig, tol, recortar]);

  async function escolher(origem: 'camera' | 'galeria') {
    setErro('');
    const b64 = await pegarImagem(origem);
    if (!b64) return;
    setOcupado(true);
    try {
      const { img: red } = abrirReduzida(b64, LADO_MAX);
      mexeuNoTipo.current = false; mexeuNasCores.current = false;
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
      await adicionarPeca({ uri, categoria, tipo, cores: cores.length ? cores : undefined, nome: nome.trim() || undefined, w: r.w, h: r.h,
        tamanho: tamanhoValido(categoria, tamanho), medidas: categoria === 'Calçados' || categoria === 'Acessórios' ? undefined : lerMedidasPeca(medidasPeca) });
      router.back();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  if (!orig) {
    return (
      <View style={[s.tela, { justifyContent: 'center' }]}>
        <Vazio icone="camera" titulo="Foto da roupa"
          texto="Estique a peça sobre um fundo liso, de cor diferente dela, com boa luz. Eu tiro o fundo para você.">
          <Botao icone="camera" titulo="Tirar foto" onPress={() => escolher('camera')} />
          <Botao icone="galeria" tipo="secundario" titulo="Escolher da galeria" onPress={() => escolher('galeria')} testID="galeria-peca" />
          {ocupado && <ActivityIndicator color={cor.amora} />}
          <Aviso tipo="erro" texto={erro} />
        </Vazio>
      </View>
    );
  }

  return (
    <ScrollView style={s.tela} contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      <View style={{ alignItems: 'center' }}>
        <GestureDetector gesture={pan}>
          <View testID="quadro-recorte" accessibilityLabel="Foto da peça. Passe o dedo para apagar ou restaurar partes." style={{ width: cw, height: ch, borderRadius: 20, overflow: 'hidden', backgroundColor: cor.nude }}>
            <Canvas style={{ width: cw, height: ch }}>
              {img && <SkiaImage image={img} x={0} y={0} width={cw} height={ch} fit="fill" />}
            </Canvas>
          </View>
        </GestureDetector>
        <Text style={[s.legenda, { marginTop: 8, textAlign: 'center' }]}>
          Passe o dedo para {modo === 'apagar' ? 'apagar sobras do fundo' : 'trazer de volta partes da peça'}.
        </Text>
      </View>

      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Chip titulo="Apagar fundo" ativo={modo === 'apagar'} onPress={() => setModo('apagar')} />
        <Chip titulo="Restaurar" ativo={modo === 'restaurar'} onPress={() => setModo('restaurar')} />
        {[10, 18, 32].map((r, i) => (
          <Chip key={r} titulo={['Fino', 'Médio', 'Grosso'][i]} ativo={raio === r} onPress={() => setRaio(r)} />
        ))}
      </View>

      <View style={{ gap: 8 }}>
        <Secao>Recorte automático</Secao>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <BotaoIcone icone="menos" rotulo="Diminuir tolerância" onPress={() => setTol((t) => Math.max(0, t - 4))} />
          <Text style={[s.corpo, { flex: 1, textAlign: 'center' }]}>
            {tol < 0 ? 'Desligado' : `Tolerância ${tol}`}
          </Text>
          <BotaoIcone icone="mais" rotulo="Aumentar tolerância" onPress={() => setTol((t) => Math.min(60, Math.max(0, t) + 4))} />
        </View>
        <Botao tipo="texto" titulo={tol < 0 ? 'Ligar recorte automático' : 'Desfazer recorte (foto inteira)'}
          onPress={() => setTol((t) => (t < 0 ? 18 : -1))} />
      </View>

      <Cartao style={{ gap: 6 }}>
        <View accessibilityLiveRegion="polite" testID="sugestao-tipo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {analisando ? <ActivityIndicator color={cor.amora} /> : <Icone nome={palpite || sugestao ? 'brilho' : 'alerta'} tamanho={20} cor={cor.amora} />}
          <Text style={[s.corpo, { fontFamily: fonte.medio, flex: 1 }]}>
            {analisando ? 'Reconhecendo a peça…'
              : palpite ? `Parece ${artigo(palpite.tipo)} ${palpite.tipo.toLowerCase()} · gaveta ${palpite.grupo}`
              : sugestao
                ? `Parece ${sugestao.tipo ? `${artigo(sugestao.tipo)} ${sugestao.tipo.toLowerCase()}` : 'ser'} · gaveta ${sugestao.grupo}`
                : tol < 0 ? 'Com o recorte desligado não consigo identificar a peça.' : 'Não consegui identificar o tipo pela foto.'}
          </Text>
        </View>
        {palpite && !analisando ? (
          <>
            <Text style={s.legenda}>Reconhecido no aparelho, sem enviar a foto. Se não for, toque no certo:</Text>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {palpite.alternativas.map((a) => (
                <Chip key={a.tipo} titulo={a.tipo} ativo={tipo === a.tipo}
                  onPress={() => { mexeuNoTipo.current = true; setCategoria(a.grupo); setTipo(a.tipo); }} />
              ))}
            </View>
          </>
        ) : !analisando && (
          <Text style={s.legenda}>
            {sugestao
              ? `${sugestao.motivo} Se não for, toque na gaveta e no tipo certos abaixo.`
              : 'Escolha a gaveta e o tipo abaixo. Foto de frente, com a peça esticada, ajuda.'}
          </Text>
        )}
        {(ia === 'desligada' || ia === 'erro') && (
          <View style={{ gap: 6, marginTop: 4 }}>
            <Text style={s.legenda}>
              Quer mais acerto? O reconhecimento por IA roda no próprio aparelho, sem enviar fotos, e depois funciona sem internet.
              Baixa cerca de {TAMANHO_MB} MB uma vez (prefira o Wi-Fi).
            </Text>
            <Aviso tipo="erro" texto={ia === 'erro' ? 'Não consegui baixar. Confira a internet e tente de novo.' : ''} />
            <Botao tipo="secundario" icone="brilho" titulo={ia === 'erro' ? 'Tentar de novo' : 'Ligar reconhecimento por IA'}
              onPress={ligarIa} testID="ligar-ia" />
          </View>
        )}
        {falhaIa && <Aviso tipo="erro" texto="A IA não rodou nesta foto. Usei a sugestão pela silhueta." />}
        {ia === 'baixando' && (
          <Text style={s.legenda} accessibilityLiveRegion="polite">Baixando a IA… {Math.round(progresso * 100)}%</Text>
        )}
      </Cartao>

      <View style={{ gap: 8 }}>
        <Secao>Gaveta</Secao>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {GRUPOS.map((c) => <Chip key={c} titulo={c} ativo={categoria === c}
            onPress={() => { mexeuNoTipo.current = true; setCategoria(c); setTipo(undefined); }} />)}
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <Secao>Tipo</Secao>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {TIPOS[categoria].map((t) => <Chip key={t} titulo={t} ativo={tipo === t}
            onPress={() => { mexeuNoTipo.current = true; setTipo((x) => (x === t ? undefined : t)); }} />)}
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <Secao>Cor · pode marcar mais de uma</Secao>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {CORES.map((c) => <Chip key={c.nome} titulo={c.nome} ativo={cores.includes(c.nome)}
            onPress={() => { mexeuNasCores.current = true; setCores((v) => (v.includes(c.nome) ? v.filter((x) => x !== c.nome) : [...v, c.nome])); }} />)}
        </View>
      </View>
      <CamposTamanho grupo={categoria} tamanho={tamanho} setTamanho={setTamanho} medidas={medidasPeca} setMedidas={setMedidasPeca} />
      <TextInput placeholder="Nome (opcional), ex.: vestido floral" placeholderTextColor={cor.suave}
        value={nome} onChangeText={setNome} maxLength={40}
        accessibilityLabel="Nome da peça (opcional)" style={s.campo} />

      <Aviso tipo="erro" texto={erro} />
      <Botao titulo={ocupado ? 'Salvando…' : 'Salvar no guarda-roupa'} onPress={salvar} desativado={ocupado} testID="salvar-peca" />
      <Botao tipo="texto" titulo="Trocar foto" onPress={() => { setOrig(null); setImg(null); }} />
    </ScrollView>
  );
}

/** "uma" ou "um", para a frase da sugestão. */
const FEMININOS = new Set(['Camiseta', 'Blusa', 'Camisa', 'Regata', 'Calça', 'Legging', 'Bermuda', 'Saia', 'Jardineira',
  'Jaqueta', 'Sandália', 'Bota', 'Sapatilha', 'Bolsa', 'Bijuteria', 'Saída de praia']);
const artigo = (tipo: string) => (FEMININOS.has(tipo) ? 'uma' : 'um');
