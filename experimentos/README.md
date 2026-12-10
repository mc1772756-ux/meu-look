# Experimentos: prova virtual mais realista (sem IA generativa)

Esta pasta guarda só os scripts; as fotos de teste não estão no repositório.
Os caminhos das fotos estão fixos no começo de cada script. Para rodar com outras fotos, troque esses caminhos.

- `analisar.py`: detecta a pose (MediaPipe Pose, 33 pontos) e segmenta o corpo por classes (fundo, cabelo, pele, rosto, roupa).
- `provar.py`: gera as etapas A–D:
  - A: colagem simples.
  - B: deforma a roupa pela pose (piecewise affine entre ombros, quadril, joelhos e tornozelos) e apaga a roupa original.
  - C: braços, cabelo e rosto da pessoa ficam na frente; o decote recebe o tom de pele dela; o ombro escondido pelo cabelo da modelo é reconstruído por espelhamento.
  - D: modelo 2.5D do corpo (silhueta inflada → profundidade → normais) usado para luz e sombra, sombra dos braços, ajuste de cor e grão.
- `render3d.py`: renderiza o modelo 3D com a roupa como textura.

Dependências: `mediapipe scikit-image opencv-python-headless scipy matplotlib`, mais os modelos `pose_landmarker_heavy.task` e `selfie_multiclass_256x256.tflite` em `modelos/`.

## Versão genérica (roupa em manequim ou em modelo)
- `python3 analisar.py p2=<foto_pessoa> v2=<foto_roupa>`
- `python3 provar2.py p2 v2 r2`: sem pose na roupa (manequim), os pontos vêm do formato da peça (pontas das alças = ombros, linha mais estreita = cintura). A saia é deformada mantendo o rodado. Braços e mãos ficam na frente; a roupa original vira pele (inpaint) ou fundo.
- `python3 render3d2.py r2 p2`: modelo 3D do resultado.

## Testes com fotos da internet (Wikimedia Commons, licenças livres)
- `buscar.py <grupo> <termos...>` e `folha.py <grupo>`: buscam fotos e montam uma folha de miniaturas para escolher.
- `provar2.py <pessoa> <roupa> <saida> <comprimento>`: o comprimento (`coxa|joelho|midi|longo`) é informado, porque a proporção dos manequins varia demais para estimar.
- Melhorias: recorte automático da pessoa quando ela está pequena na foto; remoção das partes brancas do manequim; roupa original removida só onde a peça nova cobre (calça abaixo da barra e mangas ficam).

## Testes com 10 combinações de fotos reais (dez/2026)
- Pasta de trabalho: `VTO_DIR` (padrão `/tmp/vto`), com os modelos em `modelos/pose.task` e `modelos/seg.tflite`.
- `buscar.py` baixa miniaturas de 960px do `upload.wikimedia.org` e espera quando o Wikimedia limita requisições. `buscar_ov.py` faz o mesmo pelo Openverse.
- `painel.py testes.json painel.jpg` monta o painel pessoa · roupa · resultado.
- `provar2.py` agora usa a pose da modelo quando a roupa está vestida (ombro/cintura do corpo dela), isola a pessoa detectada em fotos com várias pessoas, corta calça/pernas abaixo do quadril, limita o comprimento (tornozelo, borda da foto, peça cortada) e confere a escala pela largura dos ombros. Para com mensagem clara quando não há pose ou roupa.
- Limites conhecidos: foto de casal usa a pessoa que a pose detectar (às vezes a errada); peças amarradas na cintura vêm junto; pessoa sentada fica com a roupa original nos braços.
