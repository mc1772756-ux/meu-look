# Plano: guarda-roupa, perfil e corpo 3D

Pedido do Matheus (10/12/2026): guarda-roupa virtual com vários tipos de peças; perfil com peso, altura, cidade e biotipo; corpo 3D a partir de pelo menos 4 fotos, com instruções de como tirar as fotos.

## 1. Guarda-roupa (`src/lib/guardaRoupa.ts`, aba "Guarda-roupa")
- 7 grupos e 38 tipos: Parte de cima (camiseta, blusa, camisa, regata, cropped, tricô, body), Casacos (jaqueta, casaco, blazer, cardigã, moletom, colete), Parte de baixo (calça, jeans, legging, shorts, bermuda, saia), Peça inteira (vestido, macacão, jardineira, conjunto), Moda praia (biquíni, maiô, saída de praia), Calçados (tênis, sandália, salto, bota, sapatilha, chinelo), Acessórios (bolsa, cinto, chapéu/boné, óculos, bijuteria, lenço, relógio).
- Peça ganha `tipo` e `cores` (opcionais). Peças antigas (5 categorias) são convertidas na leitura, sem perder nada.
- Tela: resumo por grupo, filtro por grupo e por tipo, peças agrupadas em seções. Cadastro escolhe grupo → tipo → cor.
- Provador posiciona a peça pelo grupo.

## 2. Perfil (`src/lib/perfil.ts`, aba "Perfil")
- Peso (30–250 kg), altura (120–220 cm), cidade, biotipo (ampulheta, triângulo/pera, triângulo invertido, retângulo, oval), com descrição curta de cada.
- Validação pura e testada. Se houver corpo 3D, o app sugere o biotipo pelas medidas.

## 3. Corpo 3D (`src/lib/corpo.ts`, telas `corpo/fotos` e `corpo/index`)
- Sem IA nem servidor: tudo no celular.
- 4 fotos obrigatórias: frente, costas, lado direito, lado esquerdo. Tela de instruções (roupa justa, parede lisa, luz, distância, celular na altura da cintura, braços afastados, pés um pouco afastados) e um passo por foto com a pose pedida.
- Cada foto → silhueta (fundo estimado por trechos da borda, para separar parede e chão; maior região; buracos preenchidos). A silhueta aparece na tela para a usuária conferir.
- Em 60 alturas: largura pela frente/costas, profundidade pelos lados; a escala vem da altura do perfil. Abaixo do quadril a frente se divide em duas pernas.
- Cada altura vira uma elipse (largura × profundidade). As elipses formam a malha 3D, desenhada com Skia (triângulos ordenados por profundidade, luz simples). Arrastar gira o corpo.
- Medidas estimadas: busto, cintura e quadril (perímetro da elipse), e sugestão de biotipo.

## Testes
- Unitários: tipos/migração, validação do perfil, sugestão de biotipo, silhueta e corpo com imagens sintéticas (medida conhecida).
- Ponta a ponta no navegador (build web + Playwright) com 4 fotos sintéticas.

## Fora do escopo agora
- Braços no modelo 3D (o modelo é um manequim sem braços).
- Vestir as peças no corpo 3D.
