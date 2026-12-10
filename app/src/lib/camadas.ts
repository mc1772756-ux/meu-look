/** Peça posicionada sobre a foto. A ordem no array é a ordem de desenho (último = frente). */
export type Camada = {
  id: string;
  pecaId: string;
  x: number; // centro, em px da tela do provador
  y: number;
  escala: number;
  rotacao: number; // radianos
};

export const ESCALA_MIN = 0.1;
export const ESCALA_MAX = 8;

export function limitarEscala(s: number): number {
  if (!Number.isFinite(s)) return 1;
  return Math.min(ESCALA_MAX, Math.max(ESCALA_MIN, s));
}

let seq = 0;
export function novoId(prefixo = 'c'): string {
  seq = (seq + 1) % 1e6;
  return `${prefixo}${Date.now().toString(36)}${seq.toString(36)}`;
}

export function adicionar(c: Camada[], pecaId: string, x: number, y: number, escala = 1): Camada[] {
  return [...c, { id: novoId(), pecaId, x, y, escala: limitarEscala(escala), rotacao: 0 }];
}

export function atualizar(c: Camada[], id: string, m: Partial<Omit<Camada, 'id' | 'pecaId'>>): Camada[] {
  return c.map((k) => (k.id === id
    ? { ...k, ...m, escala: limitarEscala(m.escala ?? k.escala) }
    : k));
}

export function remover(c: Camada[], id: string): Camada[] {
  return c.filter((k) => k.id !== id);
}

export function trazerFrente(c: Camada[], id: string): Camada[] {
  const k = c.find((x) => x.id === id);
  return k ? [...remover(c, id), k] : c;
}

export function enviarTras(c: Camada[], id: string): Camada[] {
  const k = c.find((x) => x.id === id);
  return k ? [k, ...remover(c, id)] : c;
}

/** Remove camadas de peças que não existem mais no armário. */
export function semPecasApagadas(c: Camada[], idsExistentes: Set<string>): Camada[] {
  return c.filter((k) => idsExistentes.has(k.pecaId));
}
