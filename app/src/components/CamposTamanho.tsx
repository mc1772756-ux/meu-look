import { Text, TextInput, View } from 'react-native';
import type { Grupo } from '../lib/guardaRoupa';
import { NUMERACAO_CALCADO, TAMANHOS_LETRA, TAMANHOS_NUM, type MedidasPeca } from '../lib/caimento';
import { Chip, Secao, cor, s } from './ui';

const CAMPOS: Partial<Record<Grupo, (keyof MedidasPeca)[]>> = {
  'Parte de cima': ['busto'], Casacos: ['busto'], 'Parte de baixo': ['cintura', 'quadril'],
  'Peça inteira': ['busto', 'cintura', 'quadril'], 'Moda praia': ['busto', 'quadril'],
};
const ROTULO: Record<keyof MedidasPeca, string> = { busto: 'Busto', cintura: 'Cintura', quadril: 'Quadril' };

/** Tamanho da etiqueta e, se quiser, as medidas da peça (para saber se vai servir). */
export function CamposTamanho({ grupo, tamanho, setTamanho, medidas, setMedidas }: {
  grupo: Grupo; tamanho?: string; setTamanho: (t?: string) => void;
  medidas: Record<string, string>; setMedidas: (m: Record<string, string>) => void;
}) {
  if (grupo === 'Acessórios') return null;
  const opcoes = grupo === 'Calçados' ? NUMERACAO_CALCADO : [...TAMANHOS_LETRA, ...TAMANHOS_NUM];
  const campos = CAMPOS[grupo] ?? [];
  return (
    <View style={{ gap: 8 }}>
      <Secao>{grupo === 'Calçados' ? 'Numeração' : 'Tamanho da etiqueta'}</Secao>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {opcoes.map((t) => <Chip key={t} titulo={t} ativo={tamanho === t} onPress={() => setTamanho(tamanho === t ? undefined : t)} />)}
      </View>
      {campos.length > 0 && (
        <>
          <Text style={s.legenda}>
            Opcional, mais preciso que a etiqueta: com a peça deitada, meça de um lado ao outro e digite o dobro (a volta), em cm.
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {campos.map((k) => (
              <View key={k} style={{ flex: 1, gap: 4 }}>
                <Text style={s.titulo}>{ROTULO[k]}</Text>
                <TextInput value={medidas[k] ?? ''} onChangeText={(v) => setMedidas({ ...medidas, [k]: v })}
                  keyboardType="decimal-pad" maxLength={5} placeholder="cm" placeholderTextColor={cor.suave}
                  accessibilityLabel={`${ROTULO[k]} da peça, em centímetros`} style={s.campo} />
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

/** Converte os campos digitados em medidas (ignora vazios e valores fora de 30–250 cm). */
export function lerMedidasPeca(m: Record<string, string>): MedidasPeca | undefined {
  const r: MedidasPeca = {};
  for (const k of ['busto', 'cintura', 'quadril'] as const) {
    const n = Number((m[k] ?? '').trim().replace(',', '.'));
    if (Number.isFinite(n) && n >= 30 && n <= 250) r[k] = Math.round(n);
  }
  return Object.keys(r).length ? r : undefined;
}
export const medidasParaCampos = (m?: MedidasPeca): Record<string, string> =>
  Object.fromEntries(Object.entries(m ?? {}).map(([k, v]) => [k, String(v)]));
