import { useEffect, useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { idMaisNovo, novidadesNaoVistas, type Novidade } from '../lib/atualizacoes';
import { lerNovidadeVista, salvarNovidadeVista } from '../lib/armazenamento';
import { Botao, cor, s } from './ui';

/** Janela "O que mudou", mostrada uma vez depois de cada atualização do app. */
export function AvisoAtualizacao() {
  const [lista, setLista] = useState<Novidade[]>([]);
  useEffect(() => {
    lerNovidadeVista().then((v) => setLista(novidadesNaoVistas(v)));
  }, []);
  if (!lista.length) return null;
  const fechar = () => { salvarNovidadeVista(idMaisNovo()).catch((e) => console.warn('não salvou o aviso visto', e)); setLista([]); };
  return (
    <Modal transparent animationType="fade" visible onRequestClose={fechar}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 20 }}>
        <View style={[s.cartao, { maxHeight: '80%', gap: 12 }]}>
          <ScrollView contentContainerStyle={{ gap: 14 }}>
            {lista.map((n) => (
              <View key={n.id} style={{ gap: 8 }}>
                <Text accessibilityRole="header" style={[s.display, { fontSize: 20 }]}>{n.titulo}</Text>
                {n.itens.map((t) => <Text key={t} style={[s.corpo, { color: cor.texto }]}>• {t}</Text>)}
              </View>
            ))}
          </ScrollView>
          <Botao titulo="Entendi" onPress={fechar} testID="fechar-novidades" />
        </View>
      </View>
    </Modal>
  );
}
