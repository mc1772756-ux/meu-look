import { useCallback, useState } from 'react';
import { FlatList, Image, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { CATEGORIAS, apagarPeca, listarPecas, type Categoria, type Peca } from '../../lib/armazenamento';
import { Botao, Chip, Vazio, confirmar, cor, s } from '../../components/ui';

export default function Armario() {
  const [pecas, setPecas] = useState<Peca[]>([]);
  const [filtro, setFiltro] = useState<Categoria | null>(null);
  const { width } = useWindowDimensions();
  const col = width > 700 ? 4 : 3;
  const lado = (Math.min(width, 900) - 16 * 2 - 10 * (col - 1)) / col;

  useFocusEffect(useCallback(() => { listarPecas().then(setPecas); }, []));

  const visiveis = filtro ? pecas.filter((p) => p.categoria === filtro) : pecas;

  if (!pecas.length) {
    return (
      <View style={s.tela}>
        <Vazio emoji="👗" titulo="Seu armário está vazio"
          texto="Fotografe uma roupa esticada sobre a cama ou contra uma parede lisa. Eu tiro o fundo para você.">
          <Botao titulo="Adicionar peça" onPress={() => router.push('/peca/nova')} testID="add-peca" />
        </Vazio>
      </View>
    );
  }

  return (
    <View style={s.tela}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}
        contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}>
        <Chip titulo="Todas" ativo={!filtro} onPress={() => setFiltro(null)} />
        {CATEGORIAS.map((c) => <Chip key={c} titulo={c} ativo={filtro === c} onPress={() => setFiltro(c)} />)}
      </ScrollView>
      <FlatList
        key={col}
        data={visiveis}
        numColumns={col}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 100 }}
        columnWrapperStyle={{ gap: 10 }}
        ListEmptyComponent={<Text style={[s.vazioTexto, { marginTop: 30 }]}>Nenhuma peça nesta categoria.</Text>}
        renderItem={({ item }) => (
          <Pressable
            accessibilityLabel={`${item.nome || item.categoria}. Toque e segure para apagar.`}
            onLongPress={() => confirmar('Apagar esta peça do armário?', async () => {
              await apagarPeca(item.id); setPecas(await listarPecas());
            })}
            style={{ width: lado, backgroundColor: cor.cartao, borderRadius: 16, padding: 8, borderWidth: 1, borderColor: cor.linha }}>
            <View style={{ height: lado * 1.2, backgroundColor: cor.fundo, borderRadius: 12, padding: 6 }}>
              <Image source={{ uri: item.uri }} style={{ flex: 1 }} resizeMode="contain" />
            </View>
            <Text numberOfLines={1} style={{ color: cor.texto, fontWeight: '600', marginTop: 6, fontSize: 13 }}>
              {item.nome || item.categoria}
            </Text>
          </Pressable>
        )}
      />
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: 16 }}>
        <Botao titulo="+ Adicionar peça" onPress={() => router.push('/peca/nova')} testID="add-peca" />
      </View>
    </View>
  );
}
