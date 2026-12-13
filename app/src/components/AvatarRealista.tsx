import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import type { MedidasAvatar } from '../lib/avatarRealista';
import { POSES_REALISTA, type DoCorpo, type PoseRealista } from '../lib/poseAvatar';
import { CenaGLB } from './CenaGLB';
import { Chip, cor, s, sombra } from './ui';

const NOME_POSE: Record<PoseRealista, string> = { fotos: 'Como nas fotos', 'em pé': 'Em pé', 'em T': 'Em T', sentada: 'Sentada', andando: 'Andando' };

/** Avatar realista girável (arraste para girar). `aoFalhar`: sem WebGL ou arquivo, quem chama volta ao avatar simples. */
export function AvatarRealista({ largura, altura, alturaCm, medidas, peleRgb, tomIndice, cabeloRgb, peso, doCorpo, aoFalhar }: {
  largura: number; altura: number; alturaCm: number; medidas: MedidasAvatar; peleRgb?: number[]; tomIndice?: number; cabeloRgb?: number[]; peso?: number; doCorpo?: DoCorpo; aoFalhar?: () => void;
}) {
  const [giro, setGiro] = useState(0.35);
  const [incl, setIncl] = useState(0);
  const [girando, setGirando] = useState(false);
  const [pose, setPose] = useState<PoseRealista>('em pé');
  const ini = useRef({ g: 0, i: 0 });
  useEffect(() => {
    if (!girando) return;
    let id = 0, antes = 0;
    const passo = (t: number) => { if (antes) setGiro((g) => g + ((t - antes) / 1000) * 0.9); antes = t; id = requestAnimationFrame(passo); };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [girando]);
  const pan = usePanGesture({
    runOnJS: true, minDistance: 2,
    onBegin: () => { ini.current = { g: giro, i: incl }; setGirando(false); },
    onUpdate: (e) => { setGiro(ini.current.g + e.translationX / 90); setIncl(Math.max(-0.3, Math.min(0.3, ini.current.i + e.translationY / 400))); },
  });
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <GestureDetector gesture={pan}>
        <View testID="avatar-realista" style={{ width: largura, height: altura, borderRadius: 20, backgroundColor: cor.cartao, overflow: 'hidden', ...sombra }}>
          <CenaGLB largura={largura} altura={altura} giro={giro} incl={incl} alturaCm={alturaCm} medidas={medidas} peleRgb={peleRgb} tomIndice={tomIndice} cabeloRgb={cabeloRgb} peso={peso} pose={pose} doCorpo={doCorpo} aoFalhar={aoFalhar} />
        </View>
      </GestureDetector>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }} accessibilityRole="radiogroup" accessibilityLabel="Pose do avatar">
        {POSES_REALISTA.map((p) => <Chip key={p} titulo={NOME_POSE[p]} ativo={pose === p} onPress={() => setPose(p)} testID={`pose-realista-${p}`} />)}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Text style={s.legenda}>Arraste para girar</Text>
        <Chip titulo={girando ? '⏸ Parar' : '↻ Girar sozinho'} ativo={girando} onPress={() => setGirando((g) => !g)} />
        <Chip titulo="Frente" ativo={false} onPress={() => { setGirando(false); setGiro(0); setIncl(0); }} />
        <Chip titulo="Lado" ativo={false} onPress={() => { setGirando(false); setGiro(Math.PI / 2); setIncl(0); }} />
      </View>
    </View>
  );
}
