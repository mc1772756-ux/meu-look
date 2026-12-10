import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Skia, type SkImage } from '@shopify/react-native-skia';
import {
  adicionarFoto, adicionarLook, fotoAtual, listarPecas, salvarImagem, type FotoUsuaria, type Peca,
} from '../../lib/armazenamento';
import {
  adicionar, atualizar, enviarTras, remover, semPecasApagadas, trazerFrente, type Camada,
} from '../../lib/camadas';
import { abrirReduzida, comporLook, larguraBase, paraJpeg, paraPng } from '../../lib/imagem';
import { compartilhar } from '../../lib/compartilhar';
import { PecaNoPalco } from '../../components/PecaNoPalco';
import { Botao, Vazio, cor, pegarImagem, s } from '../../components/ui';

async function carregarSkia(uri: string): Promise<SkImage | undefined> {
  const d = await Skia.Data.fromURI(uri);
  return Skia.Image.MakeImageFromEncoded(d) ?? undefined;
}

export default function Provador() {
  const { width, height } = useWindowDimensions();
  const [foto, setFoto] = useState<FotoUsuaria | null>(null);
  const [pecas, setPecas] = useState<Peca[]>([]);
  const [camadas, setCamadas] = useState<Camada[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState('');
  const [carregou, setCarregou] = useState(false);

  useFocusEffect(useCallback(() => {
    (async () => {
      const [f, ps] = await Promise.all([fotoAtual(), listarPecas()]);
      setFoto(f); setPecas(ps);
      setCamadas((c) => semPecasApagadas(c, new Set(ps.map((p) => p.id))));
      setCarregou(true);
    })();
  }, []));

  const porId = useMemo(() => Object.fromEntries(pecas.map((p) => [p.id, p])), [pecas]);

  // palco com a proporção da foto
  const maxW = Math.min(width, 520) - 24, maxH = height * 0.58;
  let pw = maxW, ph = foto ? (maxW * foto.h) / foto.w : maxW;
  if (ph > maxH) { pw = (pw * maxH) / ph; ph = maxH; }

  async function novaFoto(origem: 'camera' | 'galeria') {
    const b64 = await pegarImagem(origem);
    if (!b64) return;
    setOcupado(true);
    try {
      const { img, w, h } = abrirReduzida(b64, 1600);
      const uri = await salvarImagem(paraJpeg(img), 'jpeg');
      setFoto(await adicionarFoto({ uri, w, h }));
      setCamadas([]); setSel(null);
    } catch (e) { setAviso((e as Error).message); } finally { setOcupado(false); }
  }

  function vestir(p: Peca) {
    // altura da peça (fração da foto) e centro vertical, por categoria
    const [alt, cy] = ({
      'Parte de cima': [0.3, 0.36], 'Parte de baixo': [0.45, 0.66], Vestido: [0.68, 0.56],
      'Calçado': [0.07, 0.95], 'Acessório': [0.12, 0.22],
    } as const)[p.categoria];
    const escala = (alt * ph) / (larguraBase(pw) * (p.h / p.w));
    const nova = adicionar(camadas, p.id, pw / 2, ph * cy, escala);
    setCamadas(nova); setSel(nova[nova.length - 1].id);
  }

  const mover = (id: string) => (d: { dx?: number; dy?: number; fatorEscala?: number; dRot?: number }) =>
    setCamadas((c) => {
      const k = c.find((x) => x.id === id);
      if (!k) return c;
      return atualizar(c, id, {
        x: k.x + (d.dx ?? 0), y: k.y + (d.dy ?? 0),
        escala: k.escala * (d.fatorEscala ?? 1), rotacao: k.rotacao + (d.dRot ?? 0),
      });
    });

  async function salvarLook() {
    if (!foto) return;
    setOcupado(true); setAviso('');
    try {
      const fotoImg = await carregarSkia(foto.uri);
      if (!fotoImg) throw new Error('Não consegui abrir sua foto.');
      const imgs: Record<string, SkImage | undefined> = {};
      for (const c of camadas) imgs[c.pecaId] ??= await carregarSkia(porId[c.pecaId].uri);
      const look = comporLook(fotoImg, pw, camadas, imgs);
      const uri = await salvarImagem(paraPng(look));
      await adicionarLook({ uri, pecas: camadas.map((c) => c.pecaId) });
      setAviso('Look salvo! ✨ Veja na aba Looks.');
      return uri;
    } catch (e) { setAviso((e as Error).message); } finally { setOcupado(false); }
  }

  if (!carregou) return <View style={s.tela}><ActivityIndicator color={cor.rosa} style={{ marginTop: 40 }} /></View>;

  if (!foto) {
    return (
      <View style={s.tela}>
        <Vazio emoji="🪞" titulo="Comece com uma foto sua"
          texto="De corpo inteiro, de frente, com os braços um pouco afastados do corpo e roupa justa. Fica tudo só no seu celular.">
          <Botao titulo="Tirar foto" onPress={() => novaFoto('camera')} />
          <Botao tipo="secundario" titulo="Escolher da galeria" onPress={() => novaFoto('galeria')} testID="galeria-foto" />
          {ocupado && <ActivityIndicator color={cor.rosa} />}
        </Vazio>
      </View>
    );
  }

  const selecionada = camadas.find((c) => c.id === sel);
  return (
    <ScrollView style={s.tela} contentContainerStyle={{ alignItems: 'center', paddingVertical: 12, gap: 12 }}>
      <Pressable onPress={() => setSel(null)} accessible={false}>
        <View testID="palco" style={{ width: pw, height: ph, borderRadius: 20, overflow: 'hidden', backgroundColor: cor.nude }}>
          <Image source={{ uri: foto.uri }} style={{ width: pw, height: ph }} />
          {camadas.map((c) => porId[c.pecaId] && (
            <PecaNoPalco key={c.id} camada={c} peca={porId[c.pecaId]} palcoW={pw}
              selecionada={c.id === sel} onSelecionar={() => setSel(c.id)} onMover={mover(c.id)} />
          ))}
        </View>
      </Pressable>

      <View style={{ width: maxW, gap: 10 }}>
        {selecionada ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Botao tipo="secundario" titulo="⬆ Frente" style={{ flex: 1 }} onPress={() => setCamadas((c) => trazerFrente(c, selecionada.id))} />
            <Botao tipo="secundario" titulo="⬇ Trás" style={{ flex: 1 }} onPress={() => setCamadas((c) => enviarTras(c, selecionada.id))} />
            <Botao tipo="secundario" titulo="✕ Tirar" style={{ flex: 1 }} onPress={() => { setCamadas((c) => remover(c, selecionada.id)); setSel(null); }} />
          </View>
        ) : (
          <Text style={{ color: cor.suave, textAlign: 'center', fontSize: 13 }}>
            {camadas.length ? 'Arraste para mover · use dois dedos para aumentar e girar' : 'Toque numa peça abaixo para vestir'}
          </Text>
        )}

        <Text style={s.titulo}>Seu armário</Text>
        {pecas.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {pecas.map((p) => (
              <Pressable key={p.id} testID={`vestir-${p.id}`} accessibilityLabel={`Vestir ${p.nome || p.categoria}`}
                onPress={() => vestir(p)}
                style={{ width: 78, height: 96, backgroundColor: '#fff', borderRadius: 14, padding: 6, borderWidth: 1, borderColor: cor.linha }}>
                <Image source={{ uri: p.uri }} style={{ flex: 1 }} resizeMode="contain" />
              </Pressable>
            ))}
            <Pressable onPress={() => router.push('/peca/nova')} accessibilityLabel="Adicionar peça"
              style={{ width: 78, height: 96, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: cor.rosa, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: cor.rosa, fontSize: 28 }}>+</Text>
            </Pressable>
          </ScrollView>
        ) : (
          <Botao tipo="secundario" titulo="Adicionar primeira peça" onPress={() => router.push('/peca/nova')} />
        )}

        {!!aviso && <Text style={{ color: cor.rosa, textAlign: 'center', fontWeight: '600' }}>{aviso}</Text>}
        <Botao titulo={ocupado ? 'Salvando…' : 'Salvar look'} desativado={ocupado || !camadas.length} onPress={salvarLook} testID="salvar-look" />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Botao tipo="texto" titulo="Compartilhar" style={{ flex: 1 }} desativado={ocupado || !camadas.length}
            onPress={async () => { const u = await salvarLook(); if (u) compartilhar(u); }} />
          <Botao tipo="texto" titulo="Trocar minha foto" style={{ flex: 1 }} onPress={() => novaFoto('galeria')} />
        </View>
      </View>
    </ScrollView>
  );
}
