import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Canvas, Vertices } from '@shopify/react-native-skia';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { POSES_AVATAR, gerarMalha, posar, projetar, type Corpo, type PoseAvatar } from '../lib/corpo';
import { gerarMalhaHumana } from '../lib/humano';
import { vestir, type PecaVestir } from '../lib/vestir';
import { Chip, cor, s, sombra } from './ui';

const NOME_POSE: Record<PoseAvatar, string> = { fotos: 'Como nas fotos', 'em pé': 'Em pé', 'em T': 'Em T', sentada: 'Sentada', andando: 'Andando' };

/** Avatar 3D girável: arraste para os lados para girar, para cima/baixo para inclinar. Muda de pose pelos chips. */
export function Corpo3D({ corpo, largura, altura, pecas, pele }: { corpo: Corpo; largura: number; altura: number; pecas?: PecaVestir[]; pele?: number[] }) {
  // malha humana (MakeHuman, CC0) ajustada ao corpo; se falhar, volta para o corpo de tubos
  const base = useMemo(() => { try { return gerarMalhaHumana(corpo, { pele }); } catch (e) { console.warn('malha humana falhou, usando tubos', e); return gerarMalha(corpo); } }, [corpo, pele]);
  const [pose, setPose] = useState<PoseAvatar>('em pé');
  const vestida = useMemo(() => (pecas?.length ? vestir(base, corpo, pecas).malha : base), [base, corpo, pecas]);
  const malha = useMemo(() => posar(vestida, pose), [vestida, pose]);
  // corpos salvos antes dos braços não têm esqueleto: só a pose das fotos
  const temPoses = !!base.esqueleto && base.esqueleto.pernas.length === 2;
  const [giro, setGiro] = useState(0.5);
  const [incl, setIncl] = useState(0.08);
  const [girando, setGirando] = useState(false);
  const ini = useRef({ g: 0, i: 0 });

  useEffect(() => {
    if (!girando) return;
    let id = 0, antes = 0;
    const passo = (t: number) => {
      if (antes) setGiro((g) => g + ((t - antes) / 1000) * 0.9);
      antes = t;
      id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [girando]);

  const pan = usePanGesture({
    runOnJS: true, minDistance: 2,
    onBegin: () => { ini.current = { g: giro, i: incl }; setGirando(false); },
    onUpdate: (e) => {
      setGiro(ini.current.g + e.translationX / 90);
      setIncl(Math.max(-0.6, Math.min(0.6, ini.current.i + e.translationY / 250)));
    },
  });

  // cabe em pé e de braços abertos, em qualquer giro: usa a altura e o maior raio em volta do eixo
  const escala = useMemo(() => {
    let alto = 1, raio = 1;
    for (let i = 0; i < malha.pos.length; i += 3) {
      alto = Math.max(alto, malha.pos[i + 1]);
      raio = Math.max(raio, Math.hypot(malha.pos[i], malha.pos[i + 2]));
    }
    return Math.min((altura * 0.9) / Math.max(alto, corpo.alturaCm * 0.6), (largura * 0.92) / (2 * raio));
  }, [malha, altura, largura, corpo.alturaCm]);
  const { pontos, cores } = useMemo(
    () => projetar(malha, giro, incl, escala, largura / 2, altura * 0.95),
    [malha, giro, incl, escala, largura, altura],
  );

  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <GestureDetector gesture={pan}>
        <View testID="corpo3d" style={{ width: largura, height: altura, borderRadius: 20, backgroundColor: cor.cartao, overflow: 'hidden', ...sombra }}>
          <Canvas style={{ width: largura, height: altura }}>
            {pontos.length > 0 && <Vertices vertices={pontos} colors={cores} mode="triangles" />}
          </Canvas>
        </View>
      </GestureDetector>
      {temPoses && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }} accessibilityRole="radiogroup" accessibilityLabel="Pose do avatar">
          {([...POSES_AVATAR, 'fotos'] as PoseAvatar[]).map((p) => (
            <Chip key={p} titulo={NOME_POSE[p]} ativo={pose === p} onPress={() => setPose(p)} testID={`pose-avatar-${p}`} />
          ))}
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Text style={s.legenda}>Arraste para girar</Text>
        <Chip titulo={girando ? '⏸ Parar' : '↻ Girar sozinho'} ativo={girando} onPress={() => setGirando((g) => !g)} />
        <Chip titulo="Frente" ativo={false} onPress={() => { setGirando(false); setGiro(0); setIncl(0.08); }} />
        <Chip titulo="Lado" ativo={false} onPress={() => { setGirando(false); setGiro(Math.PI / 2); setIncl(0.08); }} />
      </View>
    </View>
  );
}
