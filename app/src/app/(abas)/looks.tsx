import { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import {
  apagarCombinacao, apagarLook, atualizarCombinacao, listarCombinacoes, listarLooks, listarPecas, listarUsos, type Combinacao, type Look, type Peca,
} from '../../lib/armazenamento';
import { pecasParadas } from '../../lib/usos';
import { compartilhar } from '../../lib/compartilhar';
import { ordenarParaVestir } from '../../lib/sugestoes';
import { MiniLook } from '../../components/MiniLook';
import { BotoesGosto } from '../../components/BotoesGosto';
import { fotoDoLook } from '../../components/fotoLook';
import { Aviso, Botao, BotaoIcone, Chip, Secao, confirmar, cor, fonte, s, sombra } from '../../components/ui';

export default function Looks() {
  const [looks, setLooks] = useState<Look[]>([]);
  const [combos, setCombos] = useState<Combinacao[]>([]);
  const [porId, setPorId] = useState<Record<string, Peca>>({});
  const [aba, setAba] = useState<'combinacoes' | 'provados'>('combinacoes');
  const [erro, setErro] = useState('');
  const [paradas, setParadas] = useState(0);
  const { width } = useWindowDimensions();
  const lado = (Math.min(width, 900) - 16 * 2 - 12) / 2;

  const carregar = useCallback(async () => {
    const [l, c, ps] = await Promise.all([listarLooks(), listarCombinacoes(), listarPecas()]);
    listarUsos().then((u) => setParadas(pecasParadas(ps, u).length));
    setLooks(l); setCombos(c); setPorId(Object.fromEntries(ps.map((p) => [p.id, p])));
  }, []);
  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  /** Foto real dela vestindo a combinação: ensina mais que a prova virtual. */
  async function fotoVestindo(c: Combinacao) {
    setErro('');
    try {
      const foto = await fotoDoLook();
      if (!foto) return;
      await atualizarCombinacao(c.id, { foto, nota: c.nota ?? 1 });
      carregar();
    } catch (e) { setErro((e as Error).message); }
  }

  const cartaoCombo = (c: Combinacao) => {
    const ps = ordenarParaVestir(c.pecas.map((i) => porId[i]).filter(Boolean) as Peca[]);
    if (!ps.length) return null;
    return (
      <View key={c.id} style={[{ width: lado, backgroundColor: cor.cartao, borderRadius: 20, padding: 8, gap: 6 }, sombra]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${c.foto ? 'Foto sua com o look' : 'Look'}: ${ps.map((p) => (p.nome || p.tipo || p.categoria).toLowerCase()).join(', ')}. Abrir para ajustar`}
          onPress={() => router.push({ pathname: '/look/montar', params: { pecas: ps.map((p) => p.id).join(','), ocasiao: c.ocasiao, id: c.id } })}>
          {c.foto
            ? <View>
                <Image source={{ uri: c.foto.uri }} accessibilityLabel="Foto sua com este look"
                  style={{ width: lado - 16, height: (lado - 16) * 1.15, borderRadius: 16, backgroundColor: cor.nude }} resizeMode="cover" />
                <Text style={[s.legenda, { position: 'absolute', left: 8, top: 8, backgroundColor: cor.tinta, color: '#fff', fontFamily: fonte.forte,
                  fontSize: 11, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, overflow: 'hidden' }]}>Foto real</Text>
              </View>
            : <MiniLook pecas={ps} largura={lado - 16} />}
        </Pressable>
        <Text style={[s.legenda, { paddingHorizontal: 4 }]} numberOfLines={1}>
          {[c.ocasiao, c.estilo].filter(Boolean).join(' · ') || `${ps.length} peças`}
        </Text>
        <BotoesGosto compacto nota={c.nota} onNota={async (n) => { await atualizarCombinacao(c.id, { nota: n }); carregar(); }} />
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
          <BotaoIcone icone="camera" rotulo={c.foto ? 'Trocar a foto sua com este look' : 'Adicionar foto sua vestindo este look'} onPress={() => fotoVestindo(c)} />
          <BotaoIcone icone="espelho" rotulo="Provar no provador"
            onPress={() => router.navigate({ pathname: '/', params: { vestir: ps.map((p) => p.id).join(',') } })} />
          <BotaoIcone icone="lixeira" rotulo="Apagar combinação" onPress={() => confirmar('Apagar esta combinação?', async () => {
            await apagarCombinacao(c.id); carregar();
          })} />
        </View>
      </View>
    );
  };

  const cartaoLook = (item: Look) => (
    <View key={item.id} style={[{ width: lado, backgroundColor: cor.cartao, borderRadius: 20 }, sombra]}>
      <Image source={{ uri: item.uri }} style={{ width: lado, height: lado * 1.3, backgroundColor: cor.nude, borderTopLeftRadius: 20, borderTopRightRadius: 20 }} resizeMode="cover" />
      <Text style={[s.legenda, { paddingHorizontal: 12, paddingTop: 10 }]}>
        {new Date(item.criadoEm).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} · {item.pecas.length} {item.pecas.length === 1 ? 'peça' : 'peças'}
      </Text>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', padding: 10, gap: 8 }}>
        <BotaoIcone icone="compartilhar" rotulo="Compartilhar look" onPress={() => compartilhar(item.uri)} />
        <BotaoIcone icone="lixeira" rotulo="Apagar look" onPress={() => confirmar('Apagar este look?', async () => {
          await apagarLook(item.id); carregar();
        })} />
      </View>
    </View>
  );

  const visiveis = combos.filter((c) => c.pecas.some((i) => porId[i]));
  const lista = aba === 'combinacoes' ? visiveis.map(cartaoCombo) : looks.map(cartaoLook);
  return (
    <ScrollView style={s.tela} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40, maxWidth: 900, width: '100%', alignSelf: 'center' }}>
      <Botao icone="brilho" titulo="Sugerir looks para mim" onPress={() => router.push('/look/sugerir')} testID="sugerir-looks" />
      <Botao tipo="secundario" icone="cabide" titulo="Montar uma combinação" onPress={() => router.push('/look/montar')} testID="montar-look" />

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}><Botao tipo="secundario" icone="galeria" titulo="Calendário" onPress={() => router.push('/look/calendario')} testID="abrir-calendario" /></View>
        <View style={{ flex: 1 }}><Botao tipo="secundario" icone="cabide" titulo={paradas ? `Paradas · ${paradas}` : 'Peças paradas'} onPress={() => router.push('/look/paradas')} testID="abrir-paradas" /></View>
      </View>

      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        <Chip titulo={`Combinações · ${visiveis.length}`} ativo={aba === 'combinacoes'} onPress={() => setAba('combinacoes')} />
        <Chip titulo={`Provados · ${looks.length}`} ativo={aba === 'provados'} onPress={() => setAba('provados')} />
      </View>
      <Secao>{aba === 'combinacoes' ? 'Combinações salvas' : 'Fotos do provador'}</Secao>
      {aba === 'combinacoes' && visiveis.length > 0 && (
        <Text style={s.legenda}>Avalie e, quando usar o look, adicione uma foto sua com ele (ícone da câmera): as próximas sugestões aprendem com isso.</Text>
      )}
      <Aviso tipo="erro" texto={erro} />
      {lista.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{lista}</View>
      ) : (
        <Text style={[s.vazioTexto, { marginTop: 12 }]}>
          {aba === 'combinacoes'
            ? 'Nenhuma combinação ainda. Peça sugestões ou monte uma com as suas peças.'
            : 'Nenhum look provado ainda. Vista as peças no Provador e toque em “Salvar look”.'}
        </Text>
      )}
    </ScrollView>
  );
}
