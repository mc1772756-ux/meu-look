// Otimiza public/avatar/avatar.glb sem mudar o visual: funde no corpo os morphs de peso fixo
// (tom, músculos, anatomia) e mantém só os morphs que o app move (measure-*). Uso:
//   node scripts/otimizar-glb.mjs entrada.glb saida.glb   (precisa de @gltf-transform/core e /functions)
import { NodeIO } from '@gltf-transform/core';
import { sparse, dedup, prune } from '@gltf-transform/functions';

const [entrada, saida] = process.argv.slice(2);
const io = new NodeIO();
const doc = await io.read(entrada);

for (const mesh of doc.getRoot().listMeshes()) {
  const nomes = mesh.getExtras()?.targetNames ?? [];
  const pesos = mesh.getWeights();
  for (const prim of mesh.listPrimitives()) {
    prim.listTargets().forEach((alvo, k) => {
      const nome = nomes[k] ?? '';
      if (nome.startsWith('measure-')) return;
      const w = pesos[k] ?? 0;
      if (w !== 0) {
        for (const sem of ['POSITION', 'NORMAL']) {
          const base = prim.getAttribute(sem), delta = alvo.getAttribute(sem);
          if (!base || !delta) continue;
          const a = [0, 0, 0], d = [0, 0, 0];
          for (let i = 0; i < base.getCount(); i++) {
            base.getElement(i, a); delta.getElement(i, d);
            base.setElement(i, [a[0] + d[0] * w, a[1] + d[1] * w, a[2] + d[2] * w]);
          }
        }
      }
    });
    // remove os alvos fundidos (do último para o primeiro)
    const alvos = prim.listTargets();
    alvos.forEach((alvo, k) => { if (!(nomes[k] ?? '').startsWith('measure-')) prim.removeTarget(alvo); });
  }
  const manter = nomes.map((n, k) => (n.startsWith('measure-') ? k : -1)).filter((k) => k >= 0);
  mesh.setWeights(manter.map((k) => pesos[k] ?? 0));
  const ex = mesh.getExtras() ?? {};
  if (nomes.length) mesh.setExtras({ ...ex, targetNames: manter.map((k) => nomes[k]) });
}
await doc.transform(dedup(), prune(), sparse({ ratio: 0.2 }));
await io.write(saida, doc);
