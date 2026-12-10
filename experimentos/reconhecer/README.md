# Reconhecer o tipo da peça pela foto (offline)

Comparação de modelos de visão que rodam no próprio aparelho, sem API, para sugerir o tipo da peça
(39 tipos do app, em 7 gavetas). Feita em 10/12/2026.

## Fotos de teste (336, reais)

- **produtos** (186): fotos de loja do conjunto KAGL (Marqo/KAGL no Hugging Face, MIT), 4 a 12 por tipo.
  Atenção: a Marqo usou esse conjunto para avaliar os próprios modelos, o que pode favorecê-los aqui.
- **vestidas** (128): peças recortadas de fotos de pessoas do Fashionpedia (CC BY 4.0, validação).
  Rótulos mais gerais (ex.: "calçado", "calça ou jeans"); vale qualquer tipo compatível.
- **caseiras** (22): fotos do Openverse escolhidas à mão (cabide, varal, peça esticada).

As fotos não estão no git. `baixar.py` (Openverse), `extrair.py` (Hugging Face) e `folha.py` (folhas de
conferência) refazem o conjunto; `avaliar.py` compara os modelos; `validar.py` confere o caminho do app.

## Resultado (todos os 39 tipos do app)

| Modelo | Download | Acerto do tipo | Acerto da gaveta | Velocidade | Licença |
|---|---|---|---|---|---|
| MediaPipe EfficientNet-Lite0 (ImageNet) | 5 MB | 46% | 68% | muito rápido | Apache 2.0 |
| CLIP ViT-B/32 (OpenAI, 8 bits) | 89 MB | 65% | 85% | rápido | MIT |
| **Marqo-FashionSigLIP (4 bits)** | **61 MB** | **77%** | **90%** | 1,6 s no PC, ~7 s celular médio* | **Apache 2.0** |

Por conjunto, FashionSigLIP: produtos 73% / 92%, vestidas 78% / 83%, caseiras 91% / 95% (tipo / gaveta).
Nas 3 primeiras opções a peça certa aparece em 90% das fotos.

\* No navegador (ONNX Runtime Web, wasm, 1 thread, num worker). "Celular médio" = Chromium com CPU 4× mais lenta.
A versão de 8 bits (94 MB) acerta o mesmo e é ~2× mais rápida.

Também testados:
- **Marqo-FashionCLIP** (87 MB, Apache 2.0): 71% / 86%.
- **MobileCLIP-S0** (Apple, 23 MB em fp16): 78% / 90%, mas a licença dos pesos é só para pesquisa
  não comercial, então não serve para o app. A versão de 8 bits dele não funciona (acerto ~6%).
- EfficientNet-Lite2: igual ao Lite0. O ImageNet não tem calça, saia longa, salto, bota feminina etc.

Erros mais comuns do vencedor: salto com tira lido como sandália, sapatilha × sandália/chinelo,
saia com cinto/laço lida como cinto, camisa por baixo de blazer lida como blazer.

## No app

`app/src/lib/reconhecer.ts`. Só na versão web (PWA). A pessoa liga o recurso e baixa ~76 MB uma vez
(modelo + motor wasm), que ficam no Cache Storage; depois funciona sem internet e a foto não sai do aparelho.
O modelo não fica no git: `npm run modelo` (e o CI) baixa numa revisão fixa e confere o sha256.
Os vetores de texto dos tipos estão em `app/public/modelos/rotulos-siglip.json` (gerado por `rotulos.py`).
Nos apps nativos continua a sugestão pela silhueta. A correção manual continua igual, com as 2 alternativas
mais prováveis como atalho.
