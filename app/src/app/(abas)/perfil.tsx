import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { lerCorpo, lerPerfil, salvarPerfil, type Perfil } from '../../lib/armazenamento';
import { BIOTIPOS, lerAltura, lerNumero, sugerirBiotipo, validarPerfil, type Erros } from '../../lib/perfil';
import { medidas, type Corpo } from '../../lib/corpo';
import { Botao, cor, s } from '../../components/ui';

const campo = { backgroundColor: '#fff', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: cor.linha, color: cor.texto, fontSize: 16 } as const;

export default function PerfilTela() {
  const [peso, setPeso] = useState('');
  const [altura, setAltura] = useState('');
  const [cidade, setCidade] = useState('');
  const [biotipo, setBiotipo] = useState<string | undefined>();
  const [erros, setErros] = useState<Erros>({});
  const [aviso, setAviso] = useState('');
  const [corpo, setCorpo] = useState<Corpo | null>(null);

  useFocusEffect(useCallback(() => {
    (async () => {
      const p = await lerPerfil();
      setPeso(p.peso ? String(p.peso).replace('.', ',') : '');
      setAltura(p.altura ? String(p.altura) : '');
      setCidade(p.cidade ?? '');
      setBiotipo(p.biotipo);
      const c = await lerCorpo();
      setCorpo(c ? (c.dados as Corpo) : null);
    })();
  }, []));

  const m = corpo ? medidas(corpo) : null;
  const sugestao = m && m.busto && m.cintura && m.quadril ? sugerirBiotipo(m) : null;

  async function salvar() {
    setAviso('');
    const p = lerNumero(peso), a = lerAltura(altura);
    const novo: Perfil = {
      peso: p ?? undefined, altura: a ?? undefined, cidade: cidade.trim() || undefined, biotipo,
    };
    const e: Erros = { ...validarPerfil(novo) };
    if (p === null) e.peso = 'Digite só números, ex.: 62,5';
    if (a === null) e.altura = 'Digite só números, ex.: 165';
    setErros(e);
    if (Object.keys(e).length) return;
    await salvarPerfil(novo);
    setAviso('Perfil salvo ✓');
  }

  return (
    <ScrollView style={s.tela} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={s.titulo}>Peso (kg)</Text>
          <TextInput testID="peso" value={peso} onChangeText={setPeso} keyboardType="decimal-pad" placeholder="ex.: 62,5"
            placeholderTextColor={cor.suave} style={campo} maxLength={6} />
          {!!erros.peso && <Text style={{ color: '#B3261E', fontSize: 12 }}>{erros.peso}</Text>}
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={s.titulo}>Altura (cm)</Text>
          <TextInput testID="altura" value={altura} onChangeText={setAltura} keyboardType="decimal-pad" placeholder="ex.: 165"
            placeholderTextColor={cor.suave} style={campo} maxLength={5} />
          {!!erros.altura && <Text style={{ color: '#B3261E', fontSize: 12 }}>{erros.altura}</Text>}
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={s.titulo}>Cidade onde mora</Text>
        <TextInput testID="cidade" value={cidade} onChangeText={setCidade} placeholder="ex.: Belo Horizonte, MG"
          placeholderTextColor={cor.suave} style={campo} maxLength={60} autoComplete="postal-address-locality" />
        {!!erros.cidade && <Text style={{ color: '#B3261E', fontSize: 12 }}>{erros.cidade}</Text>}
      </View>

      <View style={{ gap: 8 }}>
        <Text style={s.titulo}>Biotipo</Text>
        {BIOTIPOS.map((b) => {
          const ativo = biotipo === b.nome;
          return (
            <Pressable key={b.nome} accessibilityRole="radio" accessibilityState={{ selected: ativo }}
              onPress={() => setBiotipo(ativo ? undefined : b.nome)}
              style={{ padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: ativo ? cor.rosa : cor.linha, backgroundColor: ativo ? cor.rosaClaro : '#fff' }}>
              <Text style={{ fontWeight: '700', color: cor.texto }}>
                {b.nome}{sugestao === b.nome ? '  · sugerido pelo seu corpo 3D' : ''}
              </Text>
              <Text style={{ color: cor.suave, fontSize: 13, marginTop: 2 }}>{b.desc}</Text>
            </Pressable>
          );
        })}
      </View>

      {!!aviso && <Text style={{ color: cor.rosa, textAlign: 'center', fontWeight: '600' }}>{aviso}</Text>}
      <Botao titulo="Salvar perfil" onPress={salvar} testID="salvar-perfil" />

      <View style={{ backgroundColor: '#fff', borderRadius: 18, padding: 16, gap: 8, borderWidth: 1, borderColor: cor.linha, marginTop: 6 }}>
        <Text style={{ fontSize: 18, fontWeight: '800', color: cor.texto }}>🧍‍♀️ Corpo 3D</Text>
        {corpo && m ? (
          <>
            <Text style={{ color: cor.suave }}>
              Medidas estimadas: busto {m.busto} cm · cintura {m.cintura} cm · quadril {m.quadril} cm
            </Text>
            <Botao titulo="Ver meu corpo 3D" onPress={() => router.push('/corpo')} testID="ver-corpo" />
            <Botao tipo="texto" titulo="Refazer com novas fotos" onPress={() => router.push('/corpo/fotos')} />
          </>
        ) : (
          <>
            <Text style={{ color: cor.suave }}>
              Com 4 fotos suas (frente, costas e os dois lados) eu monto um modelo 3D do seu corpo e estimo suas medidas.
            </Text>
            <Botao titulo="Criar meu corpo 3D" onPress={() => router.push('/corpo/fotos')} testID="criar-corpo" />
          </>
        )}
      </View>
    </ScrollView>
  );
}
