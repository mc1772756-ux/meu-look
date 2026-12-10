import { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { apagarPeca, listarPecas, type Peca } from '../../lib/armazenamento';
import { CORES, GRUPOS, TIPOS, contarPorGrupo, type Grupo } from '../../lib/guardaRoupa';
import { avaliarCaimento, type MedidasCorpo } from '../../lib/caimento';
import { medidasDaUsuaria } from '../../lib/medidasUsuaria';
import { Botao, Chip, Icone, anelFoco, Secao, confirmar, cor, fonte, s, sombra } from '../../components/ui';

export default function GuardaRoupa() {
  const [pecas, setPecas] = useState<Peca[]>([]);
  const [grupo, setGrupo] = useState<Grupo | null>(null);
  const [tipo, setTipo] = useState<string | null>(null);
  const [carregado, setCarregado] = useState(false);
  const [corpo, setCorpo] = useState<MedidasCorpo>({});
  const { width } = useWindowDimensions();
  const col = width > 700 ? 4 : 3;
  const lado = (Math.min(width, 900) - 16 * 2 - 10 * (col - 1)) / col;
  const colGaveta = width > 700 ? 4 : 2;
  const ladoGaveta = (Math.min(width, 900) - 16 * 2 - 12 * (colGaveta - 1)) / colGaveta;
  const adicionar = () => router.push(grupo ? { pathname: '/peca/nova', params: { grupo } } : '/peca/nova');

  useFocusEffect(useCallback(() => {
    listarPecas().then((v) => { setPecas(v); setCarregado(true); });
    medidasDaUsuaria().then(setCorpo);
  }, []));

  const contagem = contarPorGrupo(pecas);
  const tiposComPeca = grupo ? TIPOS[grupo].filter((t) => pecas.some((p) => p.categoria === grupo && p.tipo === t)) : [];
  // se a última peça do tipo escolhido foi apagada, volta a mostrar todos
  const tipoAtivo = tipo && tiposComPeca.includes(tipo) ? tipo : null;
  const filtradas = pecas.filter((p) => (!grupo || p.categoria === grupo) && (!tipoAtivo || p.tipo === tipoAtivo));
  // dentro da gaveta, as peças ficam separadas por tipo (na ordem da lista de tipos)
  const secoes = grupo
    ? [...TIPOS[grupo], undefined]
      .map((t) => ({ t, itens: filtradas.filter((p) => (t ? p.tipo === t : !p.tipo || !TIPOS[grupo].includes(p.tipo))) }))
      .filter((x) => x.itens.length)
    : [];

  const cartao = (item: Peca) => {
    const v = avaliarCaimento(item, corpo).veredito;
    const ruim = v === 'pequena' || v === 'grande';
    return (
    <Pressable key={item.id} accessibilityRole="button" testID={`peca-${item.id}`}
      accessibilityLabel={`${item.nome || item.tipo || item.categoria}${item.tamanho ? `, tamanho ${item.tamanho}` : ''}${ruim ? `, pode ficar ${v === 'pequena' ? 'apertada' : 'larga'}` : ''}. Toque para editar, toque e segure para apagar.`}
      onPress={() => router.push(`/peca/${item.id}`)}
      onLongPress={() => confirmar('Apagar esta peça do guarda-roupa?', async () => {
        await apagarPeca(item.id); setPecas(await listarPecas());
      })}
      style={[{ width: lado, backgroundColor: cor.cartao, borderRadius: 18, padding: 8 }, sombra]}>
      <View style={{ height: lado * 1.2, backgroundColor: cor.fundo, borderRadius: 12, padding: 8 }}>
        <Image source={{ uri: item.uri }} style={{ flex: 1 }} resizeMode="contain" />
        {ruim && (
          <View style={{ position: 'absolute', top: 6, left: 6, right: 6, backgroundColor: cor.erro, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 }}>
            <Text numberOfLines={1} style={[s.legenda, { color: '#fff', fontFamily: fonte.forte, fontSize: 11, textAlign: 'center' }]}>
              {v === 'pequena' ? 'Pode apertar' : 'Pode ficar larga'}
            </Text>
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8, paddingHorizontal: 2 }}>
        {(item.cores ?? []).slice(0, 3).map((c) => {
          const hex = CORES.find((k) => k.nome === c)?.hex ?? '#ccc';
          return <View key={c} style={{ width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: cor.contorno,
            backgroundColor: hex === 'estampa' ? cor.rosaClaro : hex }} />;
        })}
        <Text numberOfLines={1} style={[s.legenda, { color: cor.texto, fontFamily: 'Manrope_600SemiBold', flex: 1 }]}>
          {item.nome || item.tipo || item.categoria}
        </Text>
        {!!item.tamanho && <Text style={[s.legenda, { fontSize: 12 }]}>{item.tamanho}</Text>}
      </View>
    </Pressable>
    );
  };

  const gaveta = (g: Grupo) => {
    const dela = pecas.filter((p) => p.categoria === g);
    const tipos = TIPOS[g].filter((t) => dela.some((p) => p.tipo === t));
    return (
      <Pressable key={g} accessibilityRole="button" testID={`gaveta-${g}`}
        accessibilityLabel={dela.length
          ? `Gaveta ${g}: ${dela.length} ${dela.length === 1 ? 'peça' : 'peças'}. Abrir.`
          : `Gaveta ${g}: vazia. Adicionar peça nesta gaveta.`}
        // gaveta vazia: o toque já abre a câmera com a peça indo para ela
        onPress={() => {
          if (dela.length) { setGrupo(g); setTipo(null); } else router.push({ pathname: '/peca/nova', params: { grupo: g } });
        }}
        style={(e) => {
          const { pressed, focused } = e as { pressed: boolean; focused?: boolean };
          return [{ width: ladoGaveta, backgroundColor: cor.cartao, borderRadius: 18, padding: 10, gap: 8,
            opacity: pressed ? 0.85 : 1 }, sombra, anelFoco(focused)];
        }}>
        <View style={{ height: ladoGaveta * 0.62, backgroundColor: cor.fundo, borderRadius: 12, flexDirection: 'row',
          alignItems: 'center', justifyContent: 'center', gap: 4, padding: 6 }}>
          {dela.length
            ? dela.slice(0, 3).map((p) => <Image key={p.id} source={{ uri: p.uri }} style={{ flex: 1, height: '100%' }} resizeMode="contain" />)
            : <Icone nome="cabide" tamanho={34} cor={cor.suave} traco={1.5} />}
        </View>
        <Text numberOfLines={1} style={[s.corpo, { fontFamily: fonte.forte }]}>{g}</Text>
        {dela.length > 0 && (
          <Text numberOfLines={2} style={s.legenda}>
            {`${dela.length} ${dela.length === 1 ? 'peça' : 'peças'}${tipos.length ? ` · ${tipos.join(', ')}` : ''}`}
          </Text>
        )}
        {!dela.length && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 24 }}>
            <Icone nome="mais" tamanho={18} cor={cor.amora} traco={2} />
            <Text style={[s.legenda, { color: cor.amora, fontFamily: fonte.medio }]}>Vazia · adicionar</Text>
          </View>
        )}
      </Pressable>
    );
  };

  return (
    <View style={s.tela}>
      <ScrollView contentContainerStyle={{ paddingBottom: 110 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingTop: 10 }}>
          <Chip titulo={`Gavetas · ${pecas.length}`} ativo={!grupo} onPress={() => { setGrupo(null); setTipo(null); }} />
          {GRUPOS.map((g) => (
            <Chip key={g} titulo={`${g} · ${contagem[g]}`} ativo={grupo === g}
              onPress={() => { setGrupo(g); setTipo(null); }} />
          ))}
        </ScrollView>
        {grupo && (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 }}>
            <Text accessibilityRole="header" style={[s.corpo, { fontFamily: fonte.display, fontSize: 22 }]}>{`Gaveta ${grupo}`}</Text>
            <Botao tipo="texto" titulo="Ver gavetas" onPress={() => { setGrupo(null); setTipo(null); }} />
          </View>
        )}
        {grupo && tiposComPeca.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingTop: 8 }}>
            <Chip titulo="Todos os tipos" ativo={!tipoAtivo} onPress={() => setTipo(null)} />
            {tiposComPeca.map((t) => <Chip key={t} titulo={t} ativo={tipoAtivo === t} onPress={() => setTipo(t)} />)}
          </ScrollView>
        )}
        {!grupo && (
          <View style={{ paddingHorizontal: 16, marginTop: 18, gap: 12 }}>
            <Secao>Suas gavetas</Secao>
            {carregado && !pecas.length && (
              <Text style={s.legenda}>
                Seu guarda-roupa está vazio. Toque numa gaveta para fotografar a primeira peça dela: estique a roupa sobre a cama ou contra uma parede lisa e eu tiro o fundo.
              </Text>
            )}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{GRUPOS.map(gaveta)}</View>
          </View>
        )}
        {grupo && !secoes.length && (
          <Text style={[s.vazioTexto, { marginTop: 30, paddingHorizontal: 16 }]}>
            Nenhuma peça nesta gaveta ainda. Toque em “Adicionar peça” e ela já entra aqui.
          </Text>
        )}
        {secoes.map(({ t, itens }) => (
          <View key={t ?? 'sem-tipo'} style={{ paddingHorizontal: 16, marginTop: 22, gap: 12 }}>
            <Secao>{`${t ?? 'Sem tipo'} · ${itens.length}`}</Secao>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{itens.map(cartao)}</View>
          </View>
        ))}
      </ScrollView>
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: 16 }}>
        <Botao icone="mais" titulo="Adicionar peça" style={sombra} onPress={adicionar} testID="add-peca" />
      </View>
    </View>
  );
}
