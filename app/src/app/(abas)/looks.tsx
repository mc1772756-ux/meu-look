import { useCallback, useState } from 'react';
import { FlatList, Image, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { apagarLook, listarLooks, type Look } from '../../lib/armazenamento';
import { compartilhar } from '../../lib/compartilhar';
import { BotaoIcone, Vazio, confirmar, cor, s, sombra } from '../../components/ui';

export default function Looks() {
  const [looks, setLooks] = useState<Look[]>([]);
  const { width } = useWindowDimensions();
  const lado = (Math.min(width, 900) - 16 * 2 - 12) / 2;
  useFocusEffect(useCallback(() => { listarLooks().then(setLooks); }, []));

  if (!looks.length) {
    return (
      <View style={s.tela}>
        <Vazio icone="brilho" titulo="Nenhum look salvo ainda" texto="Monte uma combinação no Provador e toque em “Salvar look”." />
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
        <View style={[{ width: lado, backgroundColor: cor.cartao, borderRadius: 20 }, sombra]}>
          <Image source={{ uri: item.uri }} style={{ width: lado, height: lado * 1.3, backgroundColor: cor.nude, borderTopLeftRadius: 20, borderTopRightRadius: 20 }} resizeMode="cover" />
          <Text style={[s.legenda, { paddingHorizontal: 12, paddingTop: 10 }]}>
            {new Date(item.criadoEm).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} · {item.pecas.length} {item.pecas.length === 1 ? 'peça' : 'peças'}
          </Text>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', padding: 10, gap: 8 }}>
            <BotaoIcone icone="compartilhar" rotulo="Compartilhar look" onPress={() => compartilhar(item.uri)} />
            <BotaoIcone icone="lixeira" rotulo="Apagar look" onPress={() => confirmar('Apagar este look?', async () => {
              await apagarLook(item.id); setLooks(await listarLooks());
            })} />
          </View>
        </View>
      )}
    />
  );
}
