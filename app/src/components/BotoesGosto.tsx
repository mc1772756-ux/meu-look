import { Text, View } from 'react-native';
import type { Nota } from '../lib/gosto';
import { Chip, s } from './ui';

const OPCOES: [Nota, string, string][] = [[1, 'Gostei', 'Gostei'], [0, 'Neutro', 'Neutro'], [-1, 'Não gostei', 'Não']];

/** Gostei / neutro / não gostei: ensina as próximas sugestões. */
export function BotoesGosto({ nota, onNota, testID, compacto }: { nota?: Nota; onNota: (n: Nota) => void; testID?: string; compacto?: boolean }) {
  return (
    <View style={{ gap: 6 }}>
      {!compacto && <Text style={s.legenda}>{nota === undefined ? 'O que achou? Isso ensina as próximas sugestões.' : 'Obrigado! Vou levar isso em conta.'}</Text>}
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {OPCOES.map(([n, t, curto]) => <Chip key={t} titulo={compacto ? curto : t} rotulo={t} ativo={nota === n} onPress={() => onNota(n)} testID={testID ? `${testID}-${n}` : undefined} />)}
      </View>
    </View>
  );
}
