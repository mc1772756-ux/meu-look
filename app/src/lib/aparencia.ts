/** Aparência do avatar 3D: tons de pele e cores de cabelo (RGB). */
/** Tons de pele (escala de Fitzpatrick I a VI, cores de referência). O 7º tom ainda será definido. */
export const TONS_PELE: { nome: string; rgb: number[] }[] = [
  { nome: 'Branca-pálida', rgb: [247, 226, 201] },
  { nome: 'Branca', rgb: [234, 201, 152] },
  { nome: 'Morena-clara', rgb: [213, 174, 116] },
  { nome: 'Morena-moderada', rgb: [186, 117, 80] },
  { nome: 'Morena-escura', rgb: [124, 78, 54] },
  { nome: 'Negra', rgb: [46, 30, 21] },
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
