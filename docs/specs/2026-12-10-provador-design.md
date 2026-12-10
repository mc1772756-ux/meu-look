# Provador — design (curto)

**Intenção:** app de celular para o público feminino. A usuária monta um armário com fotos das próprias roupas e testa looks sobrepondo as peças numa foto dela.

**Abordagens consideradas**
1. Sobreposição manual: recorta o fundo da roupa e a usuária arrasta, redimensiona e gira a peça. **Escolhida pela usuária.**
2. Provador com IA: mais realista, mas tem custo por uso, precisa de internet e envia fotos a um servidor.
3. Híbrido: fica para depois.

**Decidido:** React Native + Expo, iOS e Android, sobreposição manual.

**Metas (v1)**
- Foto da usuária: câmera ou galeria. Dá para ter várias e escolher uma.
- Armário: adicionar peça por foto, com categoria (parte de cima, parte de baixo, vestido, calçado, acessório) e cor/nome opcionais.
- Remoção de fundo da peça: automática quando possível, com fallback de borracha/recorte manual.
- Provador: escolher peças do armário, mover/pinçar/girar e ajustar a ordem das camadas (frente/trás).
- Salvar o look (imagem composta + lista de peças) e compartilhar.

**Não-metas:** IA de caimento, loja/compras, contas e nuvem, rede social.

**Anti-metas:** fotos saírem do aparelho sem a usuária pedir (privacidade/LGPD); uso confuso para quem não é técnica.

**Restrições:** tudo offline e local no aparelho. Visual delicado e moderno, pensado para o público feminino.

**Decisões minhas (podem ser corrigidas)**
- Gestos: `react-native-gesture-handler` + `reanimated`.
- Composição e exportação: `react-native-view-shot`.
- Dados: SQLite (`expo-sqlite`). Imagens no sistema de arquivos.
- Remoção de fundo on-device: ML Kit Subject Segmentation no Android e Vision no iOS, via módulo nativo do Expo, com a borracha manual como fallback. Isso exige *development build* (não roda no Expo Go).
- Código fica no repositório próprio meu-look, separado do Diário do Pet.

**Fica para o construtor:** layout das telas, paleta de cores e estrutura de pastas.
