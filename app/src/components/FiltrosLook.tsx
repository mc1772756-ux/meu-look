import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { lerPerfil } from '../lib/armazenamento';
import { previsaoDoDia, type Previsao } from '../lib/clima';
import { CLIMAS, ESTILOS, OCASIOES, type Filtros } from '../lib/sugestoes';
import { Chip, Icone, Secao, cor, s } from './ui';

/** Previsão do dia para a cidade do perfil (null = sem cidade ou sem internet). */
export function usePrevisao() {
  const [prev, setPrev] = useState<Previsao | null | undefined>(undefined);
  const [cidade, setCidade] = useState<string | undefined>();
  useEffect(() => {
    let vivo = true;
    lerPerfil().then(async (p) => {
      setCidade(p.cidade);
      const r = p.cidade ? await previsaoDoDia(p.cidade) : null;
      if (vivo) setPrev(r);
    });
    return () => { vivo = false; };
  }, []);
  return { prev, cidade };
}

const Linha = ({ children }: { children: React.ReactNode }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>{children}</ScrollView>
);

/** Escolha de ocasião, estilo e clima. `ocasiaoOpcional` permite "Qualquer". */
export function FiltrosLook({ f, setF, prev, cidade, ocasiaoOpcional }: {
  f: Filtros; setF: (f: Filtros) => void; prev?: Previsao | null; cidade?: string; ocasiaoOpcional?: boolean;
}) {
  const climaAuto = prev && f.clima === prev.clima;
  return (
    <View style={{ gap: 10 }}>
      <Secao>Ocasião</Secao>
      <Linha>
        {ocasiaoOpcional && <Chip titulo="Qualquer" ativo={!f.ocasiao} onPress={() => setF({ ...f, ocasiao: undefined })} />}
        {OCASIOES.map((o) => <Chip key={o} titulo={o} ativo={f.ocasiao === o} testID={`ocasiao-${o}`}
          onPress={() => setF({ ...f, ocasiao: ocasiaoOpcional && f.ocasiao === o ? undefined : o })} />)}
      </Linha>
      <Secao>Estilo</Secao>
      <Linha>
        <Chip titulo="Qualquer" ativo={!f.estilo} onPress={() => setF({ ...f, estilo: undefined })} />
        {ESTILOS.map((e) => <Chip key={e} titulo={e} ativo={f.estilo === e} onPress={() => setF({ ...f, estilo: f.estilo === e ? undefined : e })} />)}
      </Linha>
      <Secao>Clima</Secao>
      <Linha>
        <Chip titulo="Qualquer" ativo={!f.clima} onPress={() => setF({ ...f, clima: undefined, chuva: false })} />
        {CLIMAS.map((c) => <Chip key={c} titulo={c} ativo={f.clima === c}
          onPress={() => setF({ ...f, clima: f.clima === c ? undefined : c, chuva: prev && c === prev.clima ? prev.chuva >= 60 : false })} />)}
      </Linha>
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
        <Icone nome="brilho" tamanho={16} cor={cor.suave} />
        <Text style={[s.legenda, { flex: 1 }]} accessibilityLiveRegion="polite">
          {prev
            ? `Hoje em ${prev.cidade}: ${prev.min}° a ${prev.max}°${prev.chuva >= 40 ? `, ${prev.chuva}% de chance de chuva` : ''}.${climaAuto ? ' Clima escolhido pela previsão.' : ''}`
            : prev === undefined ? 'Buscando a previsão do tempo…'
              : cidade ? `Não consegui a previsão para ${cidade}; escolha o clima acima.` : 'Coloque sua cidade no Perfil para eu usar a previsão do tempo.'}
        </Text>
      </View>
    </View>
  );
}
