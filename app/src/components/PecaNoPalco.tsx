import { Image, View } from 'react-native';
import {
  GestureDetector, usePanGesture, usePinchGesture, useRotationGesture, useSimultaneousGestures,
} from 'react-native-gesture-handler';
import type { Camada } from '../lib/camadas';
import type { Peca } from '../lib/armazenamento';
import { larguraBase } from '../lib/imagem';
import { cor } from './ui';

type Props = {
  camada: Camada; peca: Peca; palcoW: number; selecionada: boolean;
  onSelecionar: () => void;
  onMover: (d: { dx?: number; dy?: number; fatorEscala?: number; dRot?: number }) => void;
};

export function PecaNoPalco({ camada, peca, palcoW, selecionada, onSelecionar, onMover }: Props) {
  const w = larguraBase(palcoW) * camada.escala;
  const h = w * (peca.h / peca.w);
  const pan = usePanGesture({
    runOnJS: true, minDistance: 0, maxPointers: 1,
    onBegin: () => onSelecionar(),
    onUpdate: (e) => onMover({ dx: e.changeX, dy: e.changeY }),
  });
  const pinch = usePinchGesture({ runOnJS: true, onUpdate: (e) => onMover({ fatorEscala: e.scaleChange }) });
  const rot = useRotationGesture({ runOnJS: true, onUpdate: (e) => onMover({ dRot: e.rotationChange }) });
  const gestos = useSimultaneousGestures(pan, pinch, rot);

  return (
    <GestureDetector gesture={gestos}>
      <View
        testID={`camada-${peca.id}`}
        accessibilityLabel={peca.nome || peca.categoria}
        style={{
          position: 'absolute', left: camada.x - w / 2, top: camada.y - h / 2, width: w, height: h,
          transform: [{ rotate: `${camada.rotacao}rad` }],
          borderWidth: selecionada ? 1.5 : 0, borderColor: cor.rosa, borderStyle: 'dashed', borderRadius: 6,
        }}>
        <Image source={{ uri: peca.uri }} style={{ width: '100%', height: '100%' }} resizeMode="stretch" />
      </View>
    </GestureDetector>
  );
}
