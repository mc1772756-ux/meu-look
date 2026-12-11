import { useCallback, useRef, useState } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { lerPerfil, listarPecas, listarUsos, registrarUso, type Peca } from '../../lib/armazenamento';
import { diaISO, pecasParadas, type Parada, type Uso } from '../../lib/usos';
import { ordenarParaVestir, sugerirLooks } from '../../lib/sugestoes';
import { gostoDaUsuaria, medidasDaUsuaria } from '../../lib/medidasUsuaria';
import { paletaDe } from '../../lib/paleta';
import { MiniLook } from '../../components/MiniLook';
import { Botao, Cartao, Chip, Vazio, cor, s } from '../../components/ui';

const PRAZOS = [30, 60, 90, 180] as const;
const tempo = (d: number) => (d >= 60 ? `${Math.floor(d / 30)} meses` : `${d} dias`);

export default function Paradas() {
  const [todas, setTodas] = useState<Peca[] | null>(null);
  const [usos, setUsos] = useState<Uso[]>([]);
  const [prazo, setPrazo] = useState<number>(60);
  const [aberta, setAberta] = useState<string | null>(null);
  const [looks, setLooks] = useState<Peca[][]>([]);
  const gravando = useRef(false);
  const [usados, setUsados] = useState<Set<string>>(new Set());

  const carregar = useCallback(async () => {
    const [p, u] = await Promise.all([listarPecas(), listarUsos()]);
    setTodas(p); setUsos(u);
  }, []);
  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  if (!todas) return <View style={s.tela} />;
  const paradas = pecasParadas(todas, usos, prazo);

  async function sugerir(p: Parada) {
    setAberta(p.peca.id); setLooks([]);
    const [corpo, gosto, perfil] = await Promise.all([medidasDaUsuaria(), gostoDaUsuaria(), lerPerfil()]);
    const f = { corpo, gosto, usos, paleta: perfil.pele ? paletaDe(perfil.pele) : undefined };
    // tenta "Dia a dia" e, se a peça não servir, sem filtro de ocasião
    let r = sugerirLooks(todas!, { ...f, ocasiao: 'Dia a dia' as const }, 2, [p.peca]);
    if (!r.length) r = sugerirLooks(todas!, f, 2, [p.peca]);
    setLooks(r.map((x) => ordenarParaVestir(x.pecas)));
  }

  return (
    <ScrollView style={s.tela} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      <Text style={s.legenda}>Peças que você não registrou no calendário há tempos (ou nunca). Registre o que vestir para a lista ficar certa.</Text>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {PRAZOS.map((d) => <Chip key={d} titulo={`${tempo(d)}+`} ativo={prazo === d} onPress={() => { setPrazo(d); setAberta(null); }} testID={`prazo-${d}`} />)}
      </View>
      {!paradas.length && (
        <Vazio icone="cabide" titulo="Nenhuma peça parada"
          texto={todas.length ? `Tudo foi usado nos últimos ${tempo(prazo)} ou entrou há pouco no guarda-roupa.` : 'Adicione suas roupas ao guarda-roupa.'}>
          <Botao tipo="secundario" icone="galeria" titulo="Abrir calendário" onPress={() => router.push('/look/calendario')} />
        </Vazio>
      )}
      {paradas.map((p) => (
        <Cartao key={p.peca.id} style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Image source={{ uri: p.peca.uri }} accessibilityLabel={p.peca.nome || p.peca.tipo || p.peca.categoria}
              style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: cor.nude }} resizeMode="contain" />
            <View style={{ flex: 1 }}>
              <Text style={s.titulo}>{p.peca.nome || p.peca.tipo || p.peca.categoria}</Text>
              <Text style={s.legenda}>{p.nunca ? `No guarda-roupa há ${tempo(p.dias)}, sem uso registrado` : `Parada há ${tempo(p.dias)}`}</Text>
            </View>
          </View>
          <Botao tipo="secundario" icone="brilho" titulo={aberta === p.peca.id ? 'Outras ideias' : 'Looks com esta peça'} testID={`looks-parada-${p.peca.id}`} onPress={() => sugerir(p)} />
          {aberta === p.peca.id && (looks.length ? looks.map((ps, i) => {
            const chave = ps.map((x) => x.id).join();
            return (
              <View key={chave} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <MiniLook pecas={ps} largura={110} />
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={s.legenda}>{ps.map((x) => (x.nome || x.tipo || x.categoria).toLowerCase()).join(' · ')}</Text>
                  <Botao tipo={usados.has(chave) ? 'texto' : 'primario'} icone="check" titulo={usados.has(chave) ? 'Registrado hoje' : 'Usar hoje'} desativado={usados.has(chave)} testID={`usar-${i}`}
                    onPress={async () => {
                      if (gravando.current) return;
                      gravando.current = true;
                      setUsados((x) => new Set(x).add(chave));
                      try { await registrarUso({ dia: diaISO(), pecas: ps.map((x) => x.id) }); carregar(); }
                      catch { setUsados((x) => { const n = new Set(x); n.delete(chave); return n; }); }
                      finally { gravando.current = false; }
                    }} />
                </View>
              </View>
            );
          }) : <Text style={s.legenda}>Não achei um look completo com esta peça; adicione peças que combinem.</Text>)}
        </Cartao>
      ))}
    </ScrollView>
  );
}
