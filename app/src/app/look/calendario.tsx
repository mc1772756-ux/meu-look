import { useCallback, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { apagarUso, listarCombinacoes, listarPecas, listarUsos, registrarUso, type Combinacao, type Peca } from '../../lib/armazenamento';
import { diaISO, type Uso } from '../../lib/usos';
import { alternarPeca, ordenarParaVestir } from '../../lib/sugestoes';
import { MiniLook } from '../../components/MiniLook';
import { Botao, BotaoIcone, Cartao, Chip, Secao, confirmar, cor, fonte, s } from '../../components/ui';

const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const nome = (p: Peca) => (p.nome || p.tipo || p.categoria).toLowerCase();

export default function Calendario() {
  const hoje = diaISO();
  const [mes, setMes] = useState(() => { const d = new Date(); return { a: d.getFullYear(), m: d.getMonth() }; });
  const [dia, setDia] = useState(hoje);
  const [usos, setUsos] = useState<Uso[]>([]);
  const [pecas, setPecas] = useState<Peca[]>([]);
  const [combos, setCombos] = useState<Combinacao[]>([]);
  const [modo, setModo] = useState<'nada' | 'combos' | 'pecas'>('nada');
  const gravando = useRef(false);
  const [escolhidas, setEscolhidas] = useState<Peca[]>([]);

  const carregar = useCallback(async () => {
    const [u, p, c] = await Promise.all([listarUsos(), listarPecas(), listarCombinacoes()]);
    setUsos(u); setPecas(p); setCombos(c);
  }, []);
  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  const porId = Object.fromEntries(pecas.map((p) => [p.id, p]));
  const diasComUso = new Set(usos.map((u) => u.dia));
  const primeiro = new Date(mes.a, mes.m, 1).getDay();
  const nDias = new Date(mes.a, mes.m + 1, 0).getDate();
  const iso = (d: number) => `${mes.a}-${String(mes.m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const celulas: (number | null)[] = [...Array(primeiro).fill(null), ...Array.from({ length: nDias }, (_, i) => i + 1)];
  const trocarMes = (d: number) => setMes(({ a, m }) => { const x = new Date(a, m + d, 1); return { a: x.getFullYear(), m: x.getMonth() }; });
  const titulo = new Date(mes.a, mes.m, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase());

  const doDia = usos.filter((u) => u.dia === dia);
  async function registrar(ids: string[], combinacao?: string) {
    if (!ids.length || gravando.current) return;
    gravando.current = true;
    try {
      await registrarUso({ dia, pecas: ids, combinacao });
      setModo('nada'); setEscolhidas([]); carregar();
    } finally { gravando.current = false; }
  }
  const comPecas = combos.filter((c) => c.pecas.some((i) => porId[i]));
  const futuro = dia > hoje;

  return (
    <ScrollView style={s.tela} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <BotaoIcone icone="cima" rotulo="Mês anterior" onPress={() => trocarMes(-1)} style={{ transform: [{ rotate: '-90deg' }] }} />
        <Text accessibilityRole="header" style={s.display}>{titulo}</Text>
        <BotaoIcone icone="baixo" rotulo="Próximo mês" onPress={() => trocarMes(1)} style={{ transform: [{ rotate: '-90deg' }] }} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {SEMANA.map((d, i) => <Text key={i} style={[s.legenda, { width: '14.28%', textAlign: 'center' }]}>{d}</Text>)}
        {celulas.map((d, i) => {
          if (!d) return <View key={i} style={{ width: '14.28%', height: 48 }} />;
          const id = iso(d), sel = id === dia, tem = diasComUso.has(id);
          return (
            <Pressable key={i} accessibilityRole="button" testID={`dia-${id}`}
              accessibilityLabel={`Dia ${d}${id === hoje ? ', hoje' : ''}${tem ? ', com look registrado' : ''}`}
              accessibilityState={{ selected: sel }} onPress={() => { setDia(id); setModo('nada'); }}
              style={{ width: '14.28%', height: 48, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: sel ? cor.amora : 'transparent',
                borderWidth: id === hoje && !sel ? 1.5 : 0, borderColor: cor.amora }}>
                <Text style={{ color: sel ? '#fff' : cor.texto, fontFamily: fonte.forte }}>{d}</Text>
                {tem && <View style={{ position: 'absolute', bottom: 3, width: 5, height: 5, borderRadius: 3, backgroundColor: sel ? '#fff' : cor.amora }} />}
              </View>
            </Pressable>
          );
        })}
      </View>

      <Secao>{dia === hoje ? 'Hoje' : new Date(`${dia}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</Secao>
      {doDia.map((u) => {
        const ps = ordenarParaVestir(u.pecas.map((i) => porId[i]).filter(Boolean) as Peca[]);
        return (
          <Cartao key={u.id} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            {ps.length ? <MiniLook pecas={ps} largura={110} /> : null}
            <Text style={[s.legenda, { flex: 1 }]}>{ps.length ? ps.map(nome).join(' · ') : 'Peças que já saíram do guarda-roupa'}</Text>
            <BotaoIcone icone="lixeira" rotulo="Tirar do calendário" onPress={() => confirmar('Tirar este look do dia?', async () => { await apagarUso(u.id); carregar(); })} />
          </Cartao>
        );
      })}
      {!doDia.length && <Text style={s.vazioTexto}>Nada registrado neste dia.</Text>}

      {futuro ? <Text style={s.legenda}>Só dá para registrar dias que já chegaram.</Text> : modo === 'nada' ? (
        <View style={{ gap: 8 }}>
          <Botao icone="check" titulo="Registrar o que usei" onPress={() => setModo(comPecas.length ? 'combos' : 'pecas')} testID="registrar-uso" />
          <Botao tipo="secundario" icone="brilho" titulo="Sugerir um look para hoje" onPress={() => router.push('/look/sugerir')} />
        </View>
      ) : (
        <Cartao style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip titulo="Combinação salva" ativo={modo === 'combos'} onPress={() => setModo('combos')} />
            <Chip titulo="Escolher peças" ativo={modo === 'pecas'} onPress={() => setModo('pecas')} testID="modo-pecas" />
            <View style={{ flex: 1 }} />
            <BotaoIcone icone="fechar" rotulo="Cancelar" onPress={() => { setModo('nada'); setEscolhidas([]); }} />
          </View>
          {modo === 'combos' ? (
            comPecas.length ? comPecas.map((c) => {
              const ps = ordenarParaVestir(c.pecas.map((i) => porId[i]).filter(Boolean) as Peca[]);
              return (
                <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={`Usei: ${ps.map(nome).join(', ')}`}
                  onPress={() => registrar(ps.map((p) => p.id), c.id)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  <MiniLook pecas={ps} largura={90} />
                  <Text style={[s.legenda, { flex: 1 }]}>{ps.map(nome).join(' · ')}</Text>
                </Pressable>
              );
            }) : <Text style={s.legenda}>Nenhuma combinação salva ainda.</Text>
          ) : (
            <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {pecas.map((p) => {
                  const on = escolhidas.some((x) => x.id === p.id);
                  return (
                    <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={nome(p)} accessibilityState={{ selected: on }} testID={`escolher-${p.id}`}
                      onPress={() => setEscolhidas((e) => alternarPeca(e, p))}
                      style={{ width: 72, height: 72, borderRadius: 12, backgroundColor: cor.nude, borderWidth: on ? 3 : 0, borderColor: cor.amora, padding: 4 }}>
                      <Image source={{ uri: p.uri }} style={{ flex: 1 }} resizeMode="contain" />
                    </Pressable>
                  );
                })}
              </View>
              {!pecas.length && <Text style={s.legenda}>Adicione peças ao guarda-roupa primeiro.</Text>}
              <Botao titulo={escolhidas.length ? `Registrar ${escolhidas.length} ${escolhidas.length === 1 ? 'peça' : 'peças'}` : 'Toque nas peças que usou'}
                desativado={!escolhidas.length} onPress={() => registrar(escolhidas.map((p) => p.id))} testID="confirmar-uso" />
            </>
          )}
        </Cartao>
      )}
    </ScrollView>
  );
}
