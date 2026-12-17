# Modelo de roupa (IA própria)

`roupa.onnx` (~13 MB): MobileNetV3-Large + LR-ASPP (torchvision, BSD), 3 classes (fundo/pele/cabelo, roupa de cima, roupa de baixo), entrada 160×224 RGB 0..1 (normalização já dentro do modelo).

- Dados: Fashionpedia (anotações CC BY 4.0, Jia et al. 2020, https://fashionpedia.github.io), treino (7.090 fotos) e validação (1.058), com 100 fotos separadas só para teste.
- Backbone: pesos ImageNet do torchvision (BSD).
- `prep.py` monta as máscaras; `train.py` treina (CPU, ~45 min (train2.py)). Evitados de propósito: ATR/LIP/CIHP (só pesquisa) e SegFormer da NVIDIA (não comercial).
- Crédito a exibir no app: "Fashionpedia (CC BY 4.0)".

Resultado nas 100 fotos de teste: 96,8% dos pixels certos; roupa de cima IoU 0,76 (Dice 0,87); roupa de baixo IoU 0,53.

## preencher.onnx (~3,5 MB)
U-Net pequena (4 canais: RGB com buraco zerado + máscara), 160×224, treinada em CPU (6 épocas, `treinar_preencher.py`) com 6.000 fotos do Fashionpedia (CC BY 4.0) e buracos aleatórios (barra, lateral, ombro). Usada em `lib/preencherIA.ts` para refinar as sobras da roupa antiga nos ombros e nas laterais. Resultado é suave/borrado (CPU, poucas épocas); com GPU e mais épocas melhora.
