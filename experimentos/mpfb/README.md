# Avatar realista com MPFB2 (MakeHuman, CC0)

`gerar.py` monta, no Blender (módulo `bpy`, sem interface), uma mulher com altura, busto, cintura, quadril e
um dos 6 tons de pele (Fitzpatrick I–VI), com cabelo, olhos e roupa, e renderiza frente e lado.

Preparo (uma vez):
1. `pip install bpy pillow numpy`
2. `git clone --depth 1 https://github.com/makehumancommunity/mpfb2` (caminho em `sys.path` no script)
3. Baixar o pacote CC0 `makehuman_system_assets_cc0.zip` (files.makehumancommunity.org) e ligar as pastas em `<home>/data/`.

Uso: `python3 gerar.py '{"altura":165,"busto":84,"cintura":78,"quadril":98,"tom":1}' saida`

Limites conhecidos: a cintura do alvo MPFB vai de ~57 a ~75 cm (macro peso 0,6); o rosto dos tons I–II fica claro demais;
músculos e ossos ainda não têm relevo próprio; falta exportar GLB e carregar no app.
Caminhos do script são do ambiente de teste (/home/user/...).

## GLB do app
`exportar_glb.py` gera `app/public/avatar/avatar.glb` (corpo + olhos + cabelo + top/short, com morph targets de busto,
cintura e quadril) e `calibracao.json` (cm medidos com peso −1, 0 e +1). O app (web) lê os dois em `CenaGLB.web.tsx`
e converte as medidas da pessoa em pesos dos morphs (`lib/avatarRealista.ts`). O tom de pele é a cor que multiplica a textura base.
