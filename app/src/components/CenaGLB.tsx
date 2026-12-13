import type { MedidasAvatar } from '../lib/avatarRealista';
import type { DoCorpo, PoseRealista } from '../lib/poseAvatar';

export type PropsCenaGLB = {
  largura: number; altura: number; giro: number; incl: number; alturaCm: number; medidas: MedidasAvatar;
  peleRgb?: number[]; tomIndice?: number; cabeloRgb?: number[]; peso?: number;
  pose?: PoseRealista; doCorpo?: DoCorpo; aoFalhar?: () => void;
};
/** Nativo: ainda sem avatar realista (só web); quem chama usa o avatar simples. */
export function CenaGLB(_: PropsCenaGLB) { return null; }
export const AVATAR_REALISTA_DISPONIVEL = false;
