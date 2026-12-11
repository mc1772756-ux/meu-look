/** Aparência do avatar 3D: tons de pele e cores de cabelo (RGB). */
export const TONS_PELE: { nome: string; rgb: number[] }[] = [
  { nome: 'Muito clara', rgb: [246, 214, 190] },
  { nome: 'Clara', rgb: [226, 178, 158] },
  { nome: 'Média', rgb: [205, 156, 120] },
  { nome: 'Morena', rgb: [180, 126, 92] },
  { nome: 'Escura', rgb: [130, 88, 64] },
  { nome: 'Muito escura', rgb: [92, 60, 46] },
];
export const CORES_CABELO: { nome: string; rgb: number[] }[] = [
  { nome: 'Preto', rgb: [28, 22, 20] },
  { nome: 'Castanho escuro', rgb: [58, 40, 32] },
  { nome: 'Castanho', rgb: [100, 66, 44] },
  { nome: 'Loiro', rgb: [196, 160, 100] },
  { nome: 'Ruivo', rgb: [140, 60, 36] },
  { nome: 'Grisalho', rgb: [150, 146, 142] },
];
const pega = (l: { rgb: number[] }[], i?: number) => (typeof i === 'number' && l[i] ? l[i].rgb : undefined);
export const peleDoPerfil = (p: { tomPele?: number }) => pega(TONS_PELE, p.tomPele);
export const cabeloDoPerfil = (p: { corCabelo?: number }) => pega(CORES_CABELO, p.corCabelo);
