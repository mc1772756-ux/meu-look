import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { lerPerfil, salvarPerfil } from '../lib/armazenamento';
import { CORES } from '../lib/guardaRoupa';
import { EXEMPLO_PELE, PROFUNDIDADES, SUBTONS, paletaDe, type Pele, type Profundidade, type Subtom } from '../lib/paleta';
import { Botao, Cartao, Chip, Secao, cor, s } from '../components/ui';

const hexDaCor = (nome: string) => CORES.find((c) => c.nome === nome)?.hex ?? '#ccc';
const PROF: Record<Profundidade, string> = { clara: 'Clara', media: 'Média', escura: 'Escura' };
const SUB: Record<Subtom, string> = { quente: 'Quente (dourado)', frio: 'Frio (rosado)', neutro: 'Neutro' };

function Bolinha({ nome, hex, borda }: { nome: string; hex: string; borda?: boolean }) {
  return (
    <View accessible accessibilityLabel={nome} style={{ alignItems: 'center', width: 72, gap: 4 }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: hex, borderWidth: borda ? 1 : 0, borderColor: cor.contorno }} />
      <Text style={[s.legenda, { textAlign: 'center' }]} numberOfLines={1}>{nome}</Text>
    </View>
  );
}

export default function Paleta() {
  const [pele, setPele] = useState<Pele | null | undefined>(undefined);
  useFocusEffect(useCallback(() => { lerPerfil().then((p) => setPele(p.pele ?? null)); }, []));

  async function ajustar(m: Partial<Pick<Pele, 'subtom' | 'profundidade'>>) {
    const atual: Pele = pele ?? { hex: EXEMPLO_PELE.media.neutro, subtom: 'neutro', profundidade: 'media', auto: false };
    const nova: Pele = { ...atual, ...m, auto: false };
    nova.hex = EXEMPLO_PELE[nova.profundidade][nova.subtom];
    setPele(nova);
    await salvarPerfil({ ...(await lerPerfil()), pele: nova });
  }

  if (pele === undefined) return <View style={s.tela} />;
  const pal = pele ? paletaDe(pele) : null;
  return (
    <ScrollView style={s.tela} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      {pele && pal ? (
        <>
          <Cartao style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View accessibilityLabel={`Cor de pele estimada ${pele.hex}`} style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: pele.hex, borderWidth: 1, borderColor: cor.contorno }} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.display}>{`Pele ${PROF[pele.profundidade].toLowerCase()}, subtom ${pele.subtom}`}</Text>
              <Text style={s.legenda}>{pele.auto ? 'Estimado pelas fotos do seu avatar, no próprio celular.' : 'Escolhido por você.'}</Text>
            </View>
          </Cartao>
          <Secao>Cores que favorecem você</Secao>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{pal.bons.map((n) => <Bolinha key={n} nome={n} hex={hexDaCor(n)} borda />)}</View>
          <Secao>Tons de destaque</Secao>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{pal.destaques.map((d) => <Bolinha key={d.nome} nome={d.nome} hex={d.hex} borda />)}</View>
          <Secao>Melhor longe do rosto</Secao>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{pal.evitar.map((n) => <Bolinha key={n} nome={n} hex={hexDaCor(n)} borda />)}</View>
          <Text style={s.legenda}>As sugestões de look já usam isso: cores que favorecem ganham pontos e as outras avisam. Cores a evitar servem para a parte de cima, casacos e peças inteiras; em calça, sapato e bolsa vale qualquer uma.</Text>
        </>
      ) : (
        <Cartao style={{ gap: 10 }}>
          <Text style={s.display}>Ainda não sei o seu tom de pele</Text>
          <Text style={s.legenda}>Crie o avatar 3D com fotos de roupa justa e boa luz, e eu estimo pelo rosto e braços. Ou escolha abaixo.</Text>
          <Botao titulo="Criar meu corpo 3D" onPress={() => router.push('/corpo/fotos')} />
        </Cartao>
      )}
      <Secao>{pele ? 'Ajustar à mão' : 'Escolher à mão'}</Secao>
      <Text style={s.legenda}>A luz da foto pode enganar. Subtom: olhe as veias do pulso, verdes indicam quente, azuladas frio.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {PROFUNDIDADES.map((p) => <Chip key={p} titulo={PROF[p]} ativo={pele?.profundidade === p} onPress={() => ajustar({ profundidade: p })} testID={`prof-${p}`} />)}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {SUBTONS.map((t) => <Chip key={t} titulo={SUB[t]} ativo={pele?.subtom === t} onPress={() => ajustar({ subtom: t })} testID={`sub-${t}`} />)}
      </View>
    </ScrollView>
  );
}
