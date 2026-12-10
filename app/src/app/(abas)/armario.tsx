import { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { apagarPeca, listarPecas, type Peca } from '../../lib/armazenamento';
import { CORES, EMOJI, GRUPOS, TIPOS, contarPorGrupo, type Grupo } from '../../lib/guardaRoupa';
import { Botao, Chip, Vazio, confirmar, cor, s } from '../../components/ui';

export default function GuardaRoupa() {
  const [pecas, setPecas] = useState<Peca[]>([]);
  const [grupo, setGrupo] = useState<Grupo | null>(null);
  const [tipo, setTipo] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  const col = width > 700 ? 4 : 3;
  const lado = (Math.min(width, 900) - 16 * 2 - 10 * (col - 1)) / col;

  useFocusEffect(useCallback(() => { listarPecas().then(setPecas); }, []));

  if (!pecas.length) {
    return (
      <View style={s.tela}>
        <Vazio emoji="👗" titulo="Seu guarda-roupa está vazio"
          texto="Fotografe uma roupa esticada sobre a cama ou contra uma parede lisa. Eu tiro o fundo para você. Dá para guardar blusas, casacos, calças, vestidos, moda praia, calçados e acessórios.">
          <Botao titulo="Adicionar peça" onPress={() => router.push('/peca/nova')} testID="add-peca" />
        </Vazio>
      </View>
    );
  }

  const contagem = contarPorGrupo(pecas);
  const tiposComPeca = grupo ? TIPOS[grupo].filter((t) => pecas.some((p) => p.categoria === grupo && p.tipo === t)) : [];
  // se a última peça do tipo escolhido foi apagada, volta a mostrar todos
  const tipoAtivo = tipo && tiposComPeca.includes(tipo) ? tipo : null;
  const filtradas = pecas.filter((p) => (!grupo || p.categoria === grupo) && (!tipoAtivo || p.tipo === tipoAtivo));
  const secoes = GRUPOS.map((g) => ({ g, itens: filtradas.filter((p) => p.categoria === g) })).filter((x) => x.itens.length);

  const cartao = (item: Peca) => (
    <Pressable key={item.id}
      accessibilityLabel={`${item.nome || item.tipo || item.categoria}. Toque e segure para apagar.`}
      onLongPress={() => confirmar('Apagar esta peça do guarda-roupa?', async () => {
        await apagarPeca(item.id); setPecas(await listarPecas());
      })}
      style={{ width: lado, backgroundColor: cor.cartao, borderRadius: 16, padding: 8, borderWidth: 1, borderColor: cor.linha }}>
      <View style={{ height: lado * 1.2, backgroundColor: cor.fundo, borderRadius: 12, padding: 6 }}>
        <Image source={{ uri: item.uri }} style={{ flex: 1 }} resizeMode="contain" />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 }}>
        {(item.cores ?? []).slice(0, 3).map((c) => {
          const hex = CORES.find((k) => k.nome === c)?.hex ?? '#ccc';
          return <View key={c} style={{ width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: cor.linha,
            backgroundColor: hex === 'estampa' ? cor.rosaClaro : hex }} />;
        })}
        <Text numberOfLines={1} style={{ color: cor.texto, fontWeight: '600', fontSize: 13, flex: 1 }}>
          {item.nome || item.tipo || item.categoria}
        </Text>
      </View>
    </Pressable>
  );

  return (
    <View style={s.tela}>
      <ScrollView contentContainerStyle={{ paddingBottom: 100 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingTop: 10 }}>
          <Chip titulo={`Todas (${pecas.length})`} ativo={!grupo} onPress={() => { setGrupo(null); setTipo(null); }} />
          {GRUPOS.map((g) => (
            <Chip key={g} titulo={`${EMOJI[g]} ${g} (${contagem[g]})`} ativo={grupo === g}
              onPress={() => { setGrupo(g); setTipo(null); }} />
          ))}
        </ScrollView>
        {grupo && tiposComPeca.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingTop: 8 }}>
            <Chip titulo="Todos os tipos" ativo={!tipoAtivo} onPress={() => setTipo(null)} />
            {tiposComPeca.map((t) => <Chip key={t} titulo={t} ativo={tipoAtivo === t} onPress={() => setTipo(t)} />)}
          </ScrollView>
        )}
        {!secoes.length && <Text style={[s.vazioTexto, { marginTop: 30 }]}>Nenhuma peça aqui ainda.</Text>}
        {secoes.map(({ g, itens }) => (
          <View key={g} style={{ paddingHorizontal: 16, marginTop: 16, gap: 10 }}>
            <Text style={s.titulo}>{EMOJI[g]} {g} · {itens.length}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{itens.map(cartao)}</View>
          </View>
        ))}
      </ScrollView>
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: 16 }}>
        <Botao titulo="+ Adicionar peça" onPress={() => router.push('/peca/nova')} testID="add-peca" />
      </View>
    </View>
  );
}
