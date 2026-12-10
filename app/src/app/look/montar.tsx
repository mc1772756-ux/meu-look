import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { adicionarCombinacao, atualizarCombinacao, listarPecas, type Peca } from '../../lib/armazenamento';
import type { Gosto } from '../../lib/gosto';
import { alternarPeca, avaliarLook, ordenarParaVestir, papel, sugerirLooks, type Filtros, type Ocasiao, type Papel, OCASIOES } from '../../lib/sugestoes';
import { avaliarCaimento, type MedidasCorpo } from '../../lib/caimento';
import { gostoDaUsuaria, medidasDaUsuaria } from '../../lib/medidasUsuaria';
import { MiniLook } from '../../components/MiniLook';
import { FiltrosLook, usePrevisao } from '../../components/FiltrosLook';
import { Aviso, Botao, Cartao, Icone, Secao, cor, fonte, s, sombra } from '../../components/ui';

const GAVETAS: { titulo: string; papeis: Papel[] }[] = [
  { titulo: 'Parte de cima', papeis: ['cima'] },
  { titulo: 'Parte de baixo', papeis: ['baixo'] },
  { titulo: 'Peça inteira', papeis: ['inteira'] },
  { titulo: 'Moda praia', papeis: ['banho', 'saida'] },
  { titulo: 'Casaco', papeis: ['casaco'] },
  { titulo: 'Calçado', papeis: ['calcado'] },
  { titulo: 'Acessórios · até 3', papeis: ['acessorio'] },
];
export default function MontarLook() {
  const params = useLocalSearchParams<{ pecas?: string; ocasiao?: string; id?: string }>();
  const { width } = useWindowDimensions();
  const [todas, setTodas] = useState<Peca[] | null>(null);
  const [ids, setIds] = useState<string[]>(() => (params.pecas ? params.pecas.split(',') : []));
  const [f, setF] = useState<Filtros>({ ocasiao: OCASIOES.includes(params.ocasiao as Ocasiao) ? (params.ocasiao as Ocasiao) : undefined });
  const [corpo, setCorpo] = useState<MedidasCorpo>({});
  const [gosto, setGosto] = useState<Gosto | undefined>();
  const [salvaId, setSalvaId] = useState<string | undefined>(params.id);
  const [aviso, setAviso] = useState<{ t: string; erro?: boolean }>({ t: '' });
  const { prev, cidade } = usePrevisao();

  useFocusEffect(useCallback(() => {
    listarPecas().then(setTodas); medidasDaUsuaria().then(setCorpo); gostoDaUsuaria().then(setGosto);
  }, []));
  // clima da previsão entra sozinho, se a pessoa ainda não escolheu
  useEffect(() => { if (prev) setF((x) => (x.clima ? x : { ...x, clima: prev.clima, chuva: prev.chuva >= 60 })); }, [prev]);

  const porId = useMemo(() => Object.fromEntries((todas ?? []).map((p) => [p.id, p])), [todas]);
  const escolhidas = ids.map((i) => porId[i]).filter(Boolean) as Peca[];
  const filtros = { ...f, corpo, gosto };
  const aval = avaliarLook(escolhidas, filtros);
  const lado = Math.min(width, 640) - 32;

  if (!todas) return <View style={s.tela}><ActivityIndicator color={cor.amora} style={{ marginTop: 40 }} /></View>;

  const setEscolhidas = (ps: Peca[]) => { setIds(ps.map((p) => p.id)); setAviso({ t: '' }); };

  function completar() {
    const [melhor] = sugerirLooks(todas!, filtros, 1, escolhidas);
    if (!melhor) { setAviso({ t: 'Não achei peças para completar este look. Adicione mais roupas ou troque a ocasião.', erro: true }); return; }
    const novas = melhor.pecas.filter((p) => !escolhidas.includes(p)).length;
    setIds(melhor.pecas.map((p) => p.id));
    setAviso({ t: novas ? `Completei com ${novas} ${novas === 1 ? 'peça' : 'peças'}.` : 'Seu look já está completo.' });
  }

  async function salvar() {
    // reabriu uma combinação salva: atualiza (mantém a avaliação e a foto dela)
    const pecas = escolhidas.map((p) => p.id);
    const atualizou = salvaId && await atualizarCombinacao(salvaId, { pecas, ocasiao: f.ocasiao, estilo: f.estilo });
    if (!atualizou) setSalvaId((await adicionarCombinacao({ pecas, ocasiao: f.ocasiao, estilo: f.estilo })).id);
    setAviso({ t: 'Combinação salva na aba Looks.' });
  }

  return (
    <ScrollView style={s.tela} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40, maxWidth: 672, width: '100%', alignSelf: 'center' }}>
      <MiniLook pecas={ordenarParaVestir(escolhidas)} largura={lado} />

      {escolhidas.length > 0 && (
        <Cartao style={{ gap: 6 }}>
          {aval.motivos.map((m) => (
            <View key={m} style={{ flexDirection: 'row', gap: 8 }}>
              <Icone nome="check" tamanho={18} cor={cor.ok} traco={2} />
              <Text style={[s.corpo, { flex: 1 }]}>{m}</Text>
            </View>
          ))}
          {aval.alertas.map((m) => (
            <View key={m} style={{ flexDirection: 'row', gap: 8 }}>
              <Icone nome="alerta" tamanho={18} cor={cor.erro} traco={2} />
              <Text style={[s.corpo, { flex: 1, color: cor.erro }]}>{m}</Text>
            </View>
          ))}
          {!aval.motivos.length && !aval.alertas.length && <Text style={s.legenda}>Escolha a ocasião abaixo para eu comentar o look.</Text>}
        </Cartao>
      )}

      <View style={{ gap: 8 }}>
        <Botao icone="brilho" titulo="Completar para mim" onPress={completar} testID="completar" />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Botao tipo="secundario" icone="espelho" titulo="Provar" style={{ flex: 1 }} desativado={!escolhidas.length}
            onPress={() => router.navigate({ pathname: '/', params: { vestir: ordenarParaVestir(escolhidas).map((p) => p.id).join(',') } })} />
          <Botao tipo="secundario" icone="check" titulo="Salvar" style={{ flex: 1 }} desativado={!escolhidas.length} onPress={salvar} testID="salvar-combinacao" />
        </View>
        <Aviso texto={aviso.t} tipo={aviso.erro ? 'erro' : 'ok'} />
        {escolhidas.length > 0 && <Botao tipo="texto" titulo="Limpar escolhas" onPress={() => setEscolhidas([])} />}
      </View>

      <FiltrosLook f={f} setF={setF} prev={prev} cidade={cidade} ocasiaoOpcional />

      {!todas.length && (
        <Botao tipo="secundario" icone="mais" titulo="Adicionar peças ao guarda-roupa" onPress={() => router.push('/peca/nova')} />
      )}
      {GAVETAS.map(({ titulo, papeis }) => {
        const ps = todas.filter((p) => papeis.includes(papel(p)));
        if (!ps.length) return null;
        return (
          <View key={titulo} style={{ gap: 8 }}>
            <Secao>{titulo}</Secao>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 4 }}>
              {ps.map((p) => {
                const ativa = ids.includes(p.id);
                const v = avaliarCaimento(p, corpo).veredito;
                const ruim = v === 'pequena' || v === 'grande';
                return (
                  <Pressable key={p.id} testID={`escolher-${p.id}`} accessibilityRole="checkbox" accessibilityState={{ checked: ativa }}
                    accessibilityLabel={`${p.nome || p.tipo || p.categoria}${p.cores?.[0] ? `, ${p.cores[0].toLowerCase()}` : ''}${ruim ? `, pode ficar ${v === 'pequena' ? 'apertada' : 'larga'}` : ''}`}
                    onPress={() => setEscolhidas(alternarPeca(escolhidas, p))}
                    style={[{ width: 88, height: 112, backgroundColor: ativa ? cor.amoraClaro : cor.cartao, borderRadius: 16, padding: 8,
                      borderWidth: 2, borderColor: ativa ? cor.amora : 'transparent' }, sombra]}>
                    <Image source={{ uri: p.uri }} style={{ flex: 1 }} resizeMode="contain" />
                    {ativa && <View style={{ position: 'absolute', top: 4, right: 4, backgroundColor: cor.amora, borderRadius: 10, padding: 1 }}>
                      <Icone nome="check" tamanho={16} cor="#fff" traco={2.5} /></View>}
                    {ruim && <Text style={[s.legenda, { fontSize: 11, color: cor.erro, fontFamily: fonte.forte, textAlign: 'center' }]}>
                      {v === 'pequena' ? 'Pode apertar' : 'Pode ficar larga'}</Text>}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        );
      })}
    </ScrollView>
  );
}
