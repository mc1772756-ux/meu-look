# Provador

App de celular (React Native + Expo) para montar um guarda-roupa com fotos das suas roupas e testar looks sobre uma foto sua, por sobreposição manual. Tem perfil (peso, altura, cidade, biotipo) e um corpo 3D montado a partir de 4 fotos. Tudo fica no aparelho.

## Rodar
```bash
cd app
npm install
npx expo start          # abre no Expo Go (Android/iOS) ou no navegador (tecla w)
```

## Testes
```bash
npm test                # lógica: recorte de fundo, camadas, armazenamento
npm run typecheck
npx expo export --platform web   # build web usado no teste de ponta a ponta
```

## Como funciona
- **Recorte de fundo:** preenche a partir das bordas por semelhança de cor (`src/lib/recorte.ts`). Funciona melhor com a roupa num fundo liso. A borracha e o "Restaurar" corrigem o resto.
- **Provador:** arrastar move; com dois dedos, aumenta e gira. "Frente" e "Trás" mudam a ordem das camadas.
- **Guarda-roupa:** 7 grupos e 38 tipos de peça, com cor (`src/lib/guardaRoupa.ts`). Peças da versão antiga são convertidas ao abrir.
- **Perfil:** peso, altura, cidade e biotipo (`src/lib/perfil.ts`).
- **Corpo 3D:** 4 fotos (frente, costas, lados) viram silhuetas; em 60 alturas, a largura vem da frente/costas e a profundidade dos lados, na escala da altura informada. Cada altura vira uma elipse e a malha é desenhada com Skia (`src/lib/corpo.ts`). Também estima busto, cintura e quadril e sugere o biotipo.
- **Looks:** a imagem final é composta em alta resolução com Skia (`comporLook`) e salva no celular.

Design: `docs/specs/2026-12-10-provador-design.md` · Planos: `docs/plans/2026-12-10-provador.md`, `docs/plans/2026-12-10-guarda-roupa-perfil-corpo3d.md`
