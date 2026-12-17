import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Stack, useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fotoAtual, listarPecas, type FotoUsuaria, type Peca } from '../lib/armazenamento';
import { escalar, iaVesteEssaPeca, mover, posicaoInicial, provarComIA, type Ret } from '../lib/provaIA';
import { detectarPose, type Pose } from '../lib/pose';
import { detectarRoupa } from '../lib/roupaIA';
import { preencherBuracos } from '../lib/preencherIA';
import { ajustarAoCorpo, compor, segmentarAuto, type Comprimento, type Rgba } from '../lib/ajusteCorpo';
import { abrirReduzida, bitmapParaImagem, lerPixels, paraPng } from '../lib/imagem';
import type { Mascara } from '../lib/silhueta';
import { Aviso, Botao, Cartao, Vazio, cor, fonte, s } from '../components/ui';

const CHAVE_TOKEN = 'provador:tokenHF';

async function base64De(uri: string): Promise<string> {
  const m = /^data:[^;]+;base64,(.*)$/.exec(uri);
  if (m) return m[1];
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    return await new Promise((ok, err) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = err; r.readAsDataURL(blob); });
  }
  const { File } = await import('expo-file-system');
  return await new File(uri).base64();
}
const comprimentoDe = (tipo?: string): Comprimento => (tipo === 'Cropped' ? 'cropped' : tipo === 'Casaco' || tipo === 'Blazer' || tipo === 'Camisa' ? 'longa' : 'normal');

/** Prova híbrida: encaixa as peças na foto (grátis, sem limite) e só as escolhidas vão para a IA. */
export default function Provar2D() {
  const { width } = useWindowDimensions();
  const [foto, setFoto] = useState<FotoUsuaria | null | undefined>();
  const [pecas, setPecas] = useState<Peca[]>([]);
  const [postas, setPostas] = useState<Record<string, Ret>>({});
  const [sel, setSel] = useState<string>();
  const [token, setToken] = useState('');
  const [msg, setMsg] = useState<{ t: string; erro?: boolean }>({ t: '' });
  const [carregando, setCarregando] = useState(false);
  const [resultado, setResultado] = useState<string>();
  const [encaixada, setEncaixada] = useState<string>();
  const base = useRef<{ foto: Rgba; mascara: Mascara; atual: Rgba; pose?: Pose; roupaIA?: Uint8Array | null } | null>(null);
  useEffect(() => { base.current = null; setEncaixada(undefined); }, [foto?.id]);

  useFocusEffect(useCallback(() => { fotoAtual().then(setFoto); listarPecas().then(setPecas); }, []));
  useEffect(() => { AsyncStorage.getItem(CHAVE_TOKEN).then((t) => t && setToken(t)); }, []);

  if (foto === undefined) return <ActivityIndicator style={{ marginTop: 40 }} />;
  if (!foto) return <Vazio icone="camera" titulo="Sem foto sua" texto="Adicione uma foto sua de corpo inteiro para provar as peças." />;

  const palco = Math.min(width, 520) - 32;
  const k = palco / foto.w;
  const dim = { w: foto.w, h: foto.h };
  const alternar = (p: Peca) => {
    setPostas((m) => { const n = { ...m }; if (n[p.id]) delete n[p.id]; else n[p.id] = posicaoInicial(dim, p); return n; });
    setSel(p.id);
  };
  const edita = (f: (r: Ret) => Ret) => sel && postas[sel] && setPostas((m) => ({ ...m, [sel]: f(m[sel]) }));
  const passo = foto.w * 0.02;
  const peca = pecas.find((p) => p.id === sel);

  async function encaixar() {
    if (!peca || !foto) return;
    setCarregando(true); setMsg({ t: '' });
    try {
      if (!base.current) {
        const f = abrirReduzida(await base64De(foto.uri), 700), bmp = lerPixels(f.img);
        const foto0: Rgba = { px: bmp.px, w: bmp.w, h: bmp.h };
        let pose: Pose | null = null;
        try { pose = await detectarPose(bmp.px, bmp.w, bmp.h); } catch { pose = null; }
        let roupaIA: Uint8Array | null = null;
        try { roupaIA = await detectarRoupa(bmp.px, bmp.w, bmp.h); } catch { roupaIA = null; }
        const mascara = segmentarAuto(bmp.px, bmp.w, bmp.h, pose ?? undefined);
        if (!mascara) {
          setMsg({ t: 'Não consegui separar você do fundo. Use uma foto de frente, com parede lisa e de cor diferente da roupa; enquanto isso, ajuste a peça com as setas.', erro: true });
          setCarregando(false); return;
        }
        base.current = { foto: foto0, mascara, atual: foto0, pose: pose ?? undefined, roupaIA };
      }
      const b = base.current;
      const g = lerPixels(abrirReduzida(await base64De(peca.uri), 500).img);
      const r = ajustarAoCorpo(b.mascara, { px: g.px, w: g.w, h: g.h }, comprimentoDe(peca.tipo), 8, b.foto, b.pose, b.roupaIA);
      if (!r) { setMsg({ t: 'Não achei seu corpo na foto. Use uma foto de frente com parede lisa; enquanto isso, ajuste a peça com as setas.', erro: true }); }
      else {
        let saida = r.saida;
        if (r.buracos) {
          // IA de preenchimento: refina as sobras da roupa antiga já cobertas (só web)
          const comp = compor(b.atual, r.saida);
          const fill = await preencherBuracos(comp.px, comp.w, comp.h, r.buracos);
          if (fill) saida = { px: fill, w: comp.w, h: comp.h };
        }
        const novo = saida === r.saida ? compor(b.atual, r.saida) : saida;
        b.atual = novo;
        setEncaixada(`data:image/png;base64,${paraPng(bitmapParaImagem(novo))}`);
        setPostas((m) => { const n = { ...m }; delete n[peca.id]; return n; });
        setMsg({ t: r.cobertura >= 0.9 ? 'Peça encaixada no seu corpo.' : `Encaixada, mas cobre só ${Math.round(r.cobertura * 100)}% do tronco; confira o resultado.` });
      }
    } catch (e) { setMsg({ t: e instanceof Error ? e.message : 'Não consegui encaixar.', erro: true }); }
    setCarregando(false);
  }

  async function gerar() {
    if (!peca) return;
    setCarregando(true); setResultado(undefined); setMsg({ t: '' });
    try {
      const blob = async (uri: string) => (await fetch(uri)).blob();
      const url = await provarComIA(token, await blob(foto!.uri), await blob(peca.uri), peca.nome ?? peca.tipo ?? 'peça');
      setResultado(url);
    } catch (e) { setMsg({ t: e instanceof Error ? e.message : 'Não deu certo.', erro: true }); }
    setCarregando(false);
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12, alignItems: 'center' }}>
      <Stack.Screen options={{ title: 'Provar em você' }} />
      <View style={{ width: palco, height: foto.h * k, backgroundColor: cor.nude, overflow: 'hidden', borderRadius: 12 }}>
        <Image source={{ uri: encaixada ?? foto.uri }} style={{ width: palco, height: foto.h * k }} resizeMode="contain" />
        {pecas.filter((p) => postas[p.id]).map((p) => {
          const r = postas[p.id];
          return <Image key={p.id} source={{ uri: p.uri }} resizeMode="contain" accessibilityLabel={p.nome ?? p.tipo}
            style={{ position: 'absolute', left: r.x * k, top: r.y * k, width: r.w * k, height: r.h * k, opacity: sel === p.id ? 1 : 0.92 }} />;
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Botao titulo={carregando ? 'Encaixando…' : 'Encaixar no meu corpo'} onPress={encaixar} desativado={carregando || !peca || !postas[peca.id]} />
        {encaixada ? <Botao titulo="Desfazer" tipo="secundario" onPress={() => { base.current = null; setEncaixada(undefined); setMsg({ t: '' }); }} /> : null}
      </View>
      {msg.t ? <Aviso texto={msg.t} tipo={msg.erro ? 'erro' : 'ok'} /> : null}
      {sel && postas[sel] && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
          <Botao titulo="←" tipo="secundario" onPress={() => edita((r) => mover(r, -passo, 0, dim))} />
          <Botao titulo="→" tipo="secundario" onPress={() => edita((r) => mover(r, passo, 0, dim))} />
          <Botao titulo="↑" tipo="secundario" onPress={() => edita((r) => mover(r, 0, -passo, dim))} />
          <Botao titulo="↓" tipo="secundario" onPress={() => edita((r) => mover(r, 0, passo, dim))} />
          <Botao titulo="−" tipo="secundario" onPress={() => edita((r) => escalar(r, 0.95))} />
          <Botao titulo="+" tipo="secundario" onPress={() => edita((r) => escalar(r, 1.05))} />
        </View>
      )}
      <Text style={{ fontFamily: fonte.display, fontSize: 18, color: cor.texto, alignSelf: 'flex-start' }}>Suas peças</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ alignSelf: 'stretch' }}>
        {pecas.map((p) => (
          <Pressable key={p.id} onPress={() => alternar(p)} accessibilityRole="button" accessibilityLabel={`${postas[p.id] ? 'Tirar' : 'Vestir'} ${p.nome ?? p.tipo ?? 'peça'}`}
            style={{ marginRight: 8, borderWidth: 2, borderRadius: 10, padding: 2, borderColor: postas[p.id] ? cor.amora : cor.linha }}>
            <Image source={{ uri: p.uri }} style={{ width: 72, height: 72 }} resizeMode="contain" />
          </Pressable>
        ))}
      </ScrollView>
      <Cartao style={{ alignSelf: 'stretch', gap: 8 }}>
        <Text style={{ fontFamily: fonte.medio, color: cor.suave }}>Refinar com IA (só a peça selecionada, parte de cima)</Text>
        <TextInput value={token} onChangeText={(t) => { setToken(t); AsyncStorage.setItem(CHAVE_TOKEN, t); }} placeholder="Token do Hugging Face (grátis)"
          secureTextEntry autoCapitalize="none" accessibilityLabel="Token do Hugging Face" style={s.campo} />
        <Botao titulo={carregando ? 'Gerando…' : 'Gerar foto com IA'} onPress={gerar}
          desativado={carregando || !peca || !postas[peca.id] || !iaVesteEssaPeca(peca.categoria)}
          dica="A IA veste só blusas e casacos; calças e vestidos ficam na prova simples." />
      </Cartao>
      {resultado && <Image source={{ uri: resultado }} style={{ width: palco, height: foto.h * k, borderRadius: 12 }} resizeMode="contain" accessibilityLabel="Foto gerada pela IA" />}
      <Text style={{ fontSize: 11, color: cor.suave ?? '#8a7f78', textAlign: 'center', marginTop: 8 }}>Separação da roupa: modelo treinado com Fashionpedia (CC BY 4.0, Jia et al., 2020).</Text>
    </ScrollView>
  );
}
