import { useCallback, useState } from 'react';
import { FlatList, Image, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { apagarLook, listarLooks, type Look } from '../../lib/armazenamento';
import { compartilhar } from '../../lib/compartilhar';
import { Botao, Vazio, confirmar, cor, s } from '../../components/ui';

export default function Looks() {
  const [looks, setLooks] = useState<Look[]>([]);
  const { width } = useWindowDimensions();
  const lado = (Math.min(width, 900) - 16 * 2 - 12) / 2;
  useFocusEffect(useCallback(() => { listarLooks().then(setLooks); }, []));

  if (!looks.length) {
    return (
      <View style={s.tela}>
        <Vazio emoji="✨" titulo="Nenhum look salvo" texto="Monte uma combinação no Provador e toque em “Salvar look”." />
      </View>
    );
  }
  return (
    <FlatList
      style={s.tela}
      data={looks}
      numColumns={2}
      keyExtractor={(l) => l.id}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      columnWrapperStyle={{ gap: 12 }}
      renderItem={({ item }) => (
        <View style={{ width: lado, backgroundColor: cor.cartao, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: cor.linha }}>
          <Image source={{ uri: item.uri }} style={{ width: lado, height: lado * 1.3, backgroundColor: cor.nude }} resizeMode="cover" />
          <Text style={{ color: cor.suave, fontSize: 12, paddingHorizontal: 10, paddingTop: 8 }}>
            {new Date(item.criadoEm).toLocaleDateString('pt-BR')} · {item.pecas.length} peça(s)
          </Text>
          <View style={{ flexDirection: 'row' }}>
            <Botao tipo="texto" titulo="Compartilhar" style={{ flex: 1.7, paddingHorizontal: 0 }} onPress={() => compartilhar(item.uri)} />
            <Botao tipo="texto" titulo="Apagar" style={{ flex: 1, paddingHorizontal: 0 }} onPress={() => confirmar('Apagar este look?', async () => {
              await apagarLook(item.id); setLooks(await listarLooks());
            })} />
          </View>
        </View>
      )}
    />
  );
}
