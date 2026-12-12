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
