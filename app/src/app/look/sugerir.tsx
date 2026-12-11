import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { lerPerfil, listarUsos, adicionarCombinacao, apagarImagem, atualizarCombinacao, listarPecas, registrarGosto, registrarUso, type Peca } from '../../lib/armazenamento';
import { paletaDe, type Paleta } from '../../lib/paleta';
import { diaISO, type Uso } from '../../lib/usos';
import type { Gosto, Nota } from '../../lib/gosto';
import { BotoesGosto } from '../../components/BotoesGosto';
import { fotoDoLook } from '../../components/fotoLook';
import { ordenarParaVestir, sugerirLooks, type Filtros } from '../../lib/sugestoes';
import { gostoDaUsuaria, medidasDaUsuaria } from '../../lib/medidasUsuaria';
import type { MedidasCorpo } from '../../lib/caimento';
import { MiniLook } from '../../components/MiniLook';
import { FiltrosLook, usePrevisao } from '../../components/FiltrosLook';
import { Aviso, Botao, Cartao, Icone, Vazio, cor, s } from '../../components/ui';

export default function SugerirLooks() {
  const { width } = useWindowDimensions();
  const [todas, setTodas] = useState<Peca[] | null>(null);
  const [corpo, setCorpo] = useState<MedidasCorpo>({});
  const [f, setF] = useState<Filtros>({ ocasiao: 'Dia a dia' });
  const [quantas, setQuantas] = useState(4);
  const [salvos, setSalvos] = useState<Record<string, string>>({}); // chave do look → id da combinação salva
  // o gosto fica parado enquanto ela avalia, para os cards não trocarem de lugar; recarrega ao mudar filtros
  const [gosto, setGosto] = useState<Gosto | undefined>();
  const [notas, setNotas] = useState<Record<string, Nota>>({});
  const [comFoto, setComFoto] = useState<Set<string>>(new Set());
  const [paleta, setPaleta] = useState<Paleta | undefined>();
  const [usos, setUsos] = useState<Uso[]>([]);
  const [usadosHoje, setUsadosHoje] = useState<Set<string>>(new Set());
  const [erro, setErro] = useState('');
  const fotoAberta = useRef(false); // evita dois seletores (e duas combinações) com toque duplo
  const { prev, cidade } = usePrevisao();

  useFocusEffect(useCallback(() => { listarPecas().then(setTodas); medidasDaUsuaria().then(setCorpo); gostoDaUsuaria().then(setGosto);
    lerPerfil().then((p) => setPaleta(p.pele ? paletaDe(p.pele) : undefined)); listarUsos().then(setUsos); }, []));
  useEffect(() => { if (prev) setF((x) => (x.clima ? x : { ...x, clima: prev.clima, chuva: prev.chuva >= 60 })); }, [prev]);
  useEffect(() => { setSalvos({}); setQuantas(4); setNotas({}); setComFoto(new Set()); setUsadosHoje(new Set()); gostoDaUsuaria().then(setGosto); }, [f]);

  if (!todas) return <View style={s.tela}><ActivityIndicator color={cor.amora} style={{ marginTop: 40 }} /></View>;
  const looks = sugerirLooks(todas, { ...f, corpo, gosto, paleta, usos }, quantas);
  const lado = Math.min(width, 640) - 32;
  const mini = Math.min(lado * 0.42, 190);

  return (
    <ScrollView style={s.tela} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40, maxWidth: 672, width: '100%', alignSelf: 'center' }}>
      <FiltrosLook f={f} setF={setF} prev={prev} cidade={cidade} />

      {!looks.length && (
        <Vazio icone="cabide" titulo="Ainda não dá para montar um look"
          texto={todas.length
            ? `Para ${f.ocasiao?.toLowerCase() ?? 'esta ocasião'} preciso de uma parte de cima e uma de baixo, ou de uma peça inteira, que combinem com o clima e sirvam em você. Tente outra ocasião ou adicione peças.`
            : 'Adicione suas roupas ao guarda-roupa e eu monto os looks com elas.'}>
          <Botao icone="mais" titulo="Adicionar peça" onPress={() => router.push('/peca/nova')} />
        </Vazio>
      )}

      {looks.map((l, i) => {
        const ordem = ordenarParaVestir(l.pecas);
        const chave = ordem.map((p) => p.id).join();
        return (
          <Cartao key={chave} style={{ gap: 12, opacity: notas[chave] === -1 ? 0.6 : 1 }}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <MiniLook pecas={ordem} largura={mini} />
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={s.display}>{`Look ${i + 1}`}</Text>
                <Text style={s.legenda}>{ordem.map((p) => (p.nome || p.tipo || p.categoria).toLowerCase()).join(' · ')}</Text>
                {l.avaliacao.motivos.slice(0, 3).map((m) => (
                  <View key={m} style={{ flexDirection: 'row', gap: 6 }}>
                    <Icone nome="check" tamanho={16} cor={cor.ok} traco={2} />
                    <Text style={[s.legenda, { color: cor.texto, flex: 1 }]}>{m}</Text>
                  </View>
                ))}
                {l.avaliacao.alertas.slice(0, 2).map((m) => (
                  <View key={m} style={{ flexDirection: 'row', gap: 6 }}>
                    <Icone nome="alerta" tamanho={16} cor={cor.erro} traco={2} />
                    <Text style={[s.legenda, { color: cor.erro, flex: 1 }]}>{m}</Text>
                  </View>
                ))}
              </View>
            </View>
            <BotoesGosto nota={notas[chave]} testID={`gosto-${i}`} onNota={async (n) => {
              setNotas((x) => ({ ...x, [chave]: n }));
              // já salvo: a avaliação vai para a combinação (não conta duas vezes)
              if (!(salvos[chave] && await atualizarCombinacao(salvos[chave], { nota: n }))) {
                await registrarGosto({ pecas: ordem.map((p) => p.id), nota: n, ocasiao: f.ocasiao });
              }
            }} />
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Botao tipo="secundario" icone="espelho" titulo="Provar" style={{ flex: 1, paddingHorizontal: 8 }}
                onPress={() => router.navigate({ pathname: '/', params: { vestir: ordem.map((p) => p.id).join(',') } })} />
              <Botao tipo="secundario" icone="pincel" titulo="Ajustar" style={{ flex: 1, paddingHorizontal: 8 }}
                onPress={() => router.push({ pathname: '/look/montar', params: { pecas: ordem.map((p) => p.id).join(','), ocasiao: f.ocasiao } })} />
              <Botao tipo={!!salvos[chave] ? 'texto' : 'primario'} icone="check" titulo={!!salvos[chave] ? 'Salvo' : 'Salvar'} style={{ flex: 1, paddingHorizontal: 8 }}
                desativado={!!salvos[chave]} testID={`salvar-sugestao-${i}`}
                onPress={async () => {
                  const c = await adicionarCombinacao({ pecas: ordem.map((p) => p.id), ocasiao: f.ocasiao, estilo: f.estilo, nota: notas[chave] });
                  setSalvos((x) => ({ ...x, [chave]: c.id }));
                }} />
            </View>
            <Botao tipo="texto" icone="check" titulo={usadosHoje.has(chave) ? 'Registrado no calendário de hoje' : 'Vou usar hoje: registrar no calendário'}
              desativado={usadosHoje.has(chave)} testID={`usar-hoje-${i}`}
              onPress={async () => {
                if (usadosHoje.has(chave)) return;
                setUsadosHoje((x) => new Set(x).add(chave)); // marca já, para o toque duplo não registrar duas vezes
                try { await registrarUso({ dia: diaISO(), pecas: ordem.map((p) => p.id), combinacao: salvos[chave] }); }
                catch (e) {
                  setUsadosHoje((x) => { const n = new Set(x); n.delete(chave); return n; });
                  setErro((e as Error).message);
                }
              }} />
            <Botao tipo="texto" icone="camera" titulo={comFoto.has(chave) ? 'Foto guardada: vou sugerir mais looks assim' : 'Usei este look: adicionar foto'}
              desativado={comFoto.has(chave)} testID={`foto-sugestao-${i}`}
              onPress={async () => {
                if (fotoAberta.current) return;
                fotoAberta.current = true;
                setErro('');
                let foto: Awaited<ReturnType<typeof fotoDoLook>> = null;
                try {
                  // foto real vale mais que a prova virtual: salva o look com ela (gostei, se ainda não avaliou)
                  foto = await fotoDoLook();
                  if (!foto) return;
                  const nota = notas[chave] ?? 1;
                  if (!(salvos[chave] && await atualizarCombinacao(salvos[chave], { foto, nota }))) {
                    const c = await adicionarCombinacao({ pecas: ordem.map((p) => p.id), ocasiao: f.ocasiao, estilo: f.estilo, nota, foto });
                    setSalvos((x) => ({ ...x, [chave]: c.id }));
                  }
                  setNotas((x) => ({ ...x, [chave]: nota }));
                  setComFoto((x) => new Set(x).add(chave));
                } catch (e) {
                  if (foto) await apagarImagem(foto.uri); // não deixa a foto órfã
                  setErro((e as Error).message);
                } finally { fotoAberta.current = false; }
              }} />
          </Cartao>
        );
      })}
      <Aviso tipo="erro" texto={erro} />
      {Object.keys(salvos).length > 0 && <Aviso texto="Combinação salva na aba Looks." />}
      {looks.length >= quantas && (
        <Botao tipo="texto" titulo="Mais ideias" onPress={() => setQuantas((q) => q + 4)} />
      )}
    </ScrollView>
  );
}
