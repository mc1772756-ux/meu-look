import { Text, View } from 'react-native';
import { resumoCaimento, type Caimento } from '../lib/caimento';
import { Icone, cor, fonte, s } from './ui';

/** Quadro com o veredito do caimento (serve, pequena, grande) e o porquê. */
export function AvisoCaimento({ caimento, extra }: { caimento: Caimento; extra?: string }) {
  const ruim = caimento.veredito === 'pequena' || caimento.veredito === 'grande';
  const titulo = caimento.veredito === 'sem dados'
    ? 'Marque o tamanho ou as medidas da peça para eu dizer se serve.'
    : resumoCaimento(caimento);
  return (
    <View accessibilityLiveRegion="polite" testID="aviso-caimento"
      style={{ padding: 12, borderRadius: 14, gap: 4, backgroundColor: ruim ? '#F7E3E1' : caimento.veredito === 'serve' ? '#E3EFE6' : cor.cartao,
        borderWidth: 1, borderColor: ruim ? cor.erro : caimento.veredito === 'serve' ? cor.ok : cor.linha }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Icone nome={ruim ? 'alerta' : caimento.veredito === 'serve' ? 'check' : 'corpo'} tamanho={18}
          cor={ruim ? cor.erro : caimento.veredito === 'serve' ? cor.ok : cor.suave} traco={2} />
        <Text style={[s.corpo, { fontFamily: fonte.forte, flex: 1, color: ruim ? cor.erro : cor.texto }]}>{titulo}</Text>
      </View>
      {caimento.detalhes.map((d) => <Text key={d} style={s.legenda}>{d.charAt(0).toUpperCase() + d.slice(1)}.</Text>)}
      {extra && <Text style={s.legenda}>{extra}</Text>}
      {ruim && <Text style={s.legenda}>Cada marca veste de um jeito; é uma estimativa.</Text>}
    </View>
  );
}
