# Modelo de roupa (IA própria)

`roupa.onnx` (~13 MB): MobileNetV3-Large + LR-ASPP (torchvision, BSD), 3 classes (fundo/pele/cabelo, roupa de cima, roupa de baixo), entrada 160×224 RGB 0..1 (normalização já dentro do modelo).

- Dados: Fashionpedia (anotações CC BY 4.0, Jia et al. 2020, https://fashionpedia.github.io), conjunto de validação (1.158 fotos), 100 separadas para teste.
- Backbone: pesos ImageNet do torchvision (BSD).
- `prep.py` monta as máscaras; `train.py` treina (CPU, ~17 min). Evitados de propósito: ATR/LIP/CIHP (só pesquisa) e SegFormer da NVIDIA (não comercial).
- Crédito a exibir no app: "Fashionpedia (CC BY 4.0)".
