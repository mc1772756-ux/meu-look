import { lerCorpo, lerPerfil, listarPecas, listarRegistros } from './armazenamento';
import { treinarGosto, type Gosto } from './gosto';
import { juntarMedidas, type MedidasCorpo } from './caimento';
import { medidas, type Corpo } from './corpo';

/** Medidas da usuária: as digitadas no perfil e, no que faltar, as estimadas pelo corpo 3D. */
export async function medidasDaUsuaria(): Promise<MedidasCorpo> {
  const [p, c] = await Promise.all([lerPerfil(), lerCorpo()]);
  return juntarMedidas(p, c ? medidas(c.dados as Corpo) : null);
}

export const temMedidas = (m: MedidasCorpo) => !!(m.busto || m.cintura || m.quadril || m.calcado);

/** Modelo de gosto treinado com as avaliações e fotos dela (tudo no aparelho). */
export async function gostoDaUsuaria(): Promise<Gosto> {
  const [regs, pecas] = await Promise.all([listarRegistros(), listarPecas()]);
  return treinarGosto(regs, pecas);
}
