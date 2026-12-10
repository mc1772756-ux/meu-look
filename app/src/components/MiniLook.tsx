import { Image, Text, View } from 'react-native';
import type { Peca } from '../lib/armazenamento';
import { papel } from '../lib/sugestoes';
import { cor, s } from './ui';

/**
 * Look "estendido na cama": corpo à esquerda (cima, baixo ou peça inteira, calçado embaixo) e
 * casaco e acessórios à direita.
 */
export function MiniLook({ pecas, largura }: { pecas: Peca[]; largura: number }) {
  const ORDEM = ['cima', 'banho', 'inteira', 'saida', 'baixo'];
  const esquerda = pecas.filter((p) => ORDEM.includes(papel(p))).sort((a, b) => ORDEM.indexOf(papel(a)) - ORDEM.indexOf(papel(b)));
  const calcado = pecas.find((p) => papel(p) === 'calcado');
  const direita = pecas.filter((p) => papel(p) === 'casaco' || papel(p) === 'acessorio');
  const altura = largura * 1.15;
  const img = (p: Peca, flex: number) => (
    <Image key={p.id} source={{ uri: p.uri }} style={{ flex, width: '100%' }} resizeMode="contain"
      accessibilityLabel={p.nome || p.tipo || p.categoria} />
  );
  const peso = (p: Peca) => (papel(p) === 'inteira' ? 2.2 : 1.2);
  return (
    <View accessibilityLabel={`Look com ${pecas.map((p) => (p.nome || p.tipo || p.categoria).toLowerCase()).join(', ')}`}
      style={{ width: largura, height: altura, flexDirection: 'row', gap: 6, padding: 10, backgroundColor: cor.nude, borderRadius: 16 }}>
      <View style={{ flex: direita.length ? 1.6 : 1, gap: 4, alignItems: 'center' }}>
        {esquerda.map((p) => img(p, peso(p)))}
        {calcado && img(calcado, 0.7)}
        {!esquerda.length && !calcado && <Text style={[s.legenda, { marginTop: 40 }]}>Escolha as peças abaixo</Text>}
      </View>
      {direita.length > 0 && <View style={{ flex: 1, gap: 4, alignItems: 'center' }}>{direita.map((p) => img(p, papel(p) === 'casaco' ? 1.6 : 0.7))}</View>}
    </View>
  );
}
