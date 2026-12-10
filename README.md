# Provador

App de celular (React Native + Expo) para montar um armário com fotos das suas roupas e testar looks sobre uma foto sua, por sobreposição manual. Tudo fica no aparelho.

## Rodar
```bash
cd provador/app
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
- **Looks:** a imagem final é composta em alta resolução com Skia (`comporLook`) e salva no celular.

Design: `docs/specs/2026-12-10-provador-design.md` · Plano: `docs/plans/2026-12-10-provador.md`
