# Quantas fotos para o corpo 3D

Teste feito em 10/12/2026 com corpos sintéticos de medidas conhecidas (cortes do tronco com
busto, glúteo e barriga, braços em A) e com o código do app (`montarCorpo` + `medidas`).
A medida "real" é a da fita: o contorno convexo, que passa por cima das reentrâncias.

## Por que 4 fotos têm limite

Frente e costas medem a mesma largura (só espelhada), e os dois lados também. Então 4 fotos dão
só 2 direções, e o corte do corpo vira uma elipse. Busto e glúteo não são elipses: a fita fica
2 a 6 cm diferente da elipse, sempre para menos no quadril.

Com fotos nas diagonais (45°), cada par oposto acrescenta uma direção. Com 3 ou mais direções o
app usa a fórmula de Cauchy (perímetro do contorno convexo = π × largura média), que converge
para a medida da fita.

## Simulação (300 corpos, erro em cm, média / pior 10%)

Ruído de foto: giro da pessoa ±6°, borda e postura ±2% na largura.

| Fotos | Busto | Cintura | Quadril |
|---|---|---|---|
| 4 (frente, costas, lados) | 1,3 / 2,8 | 0,9 / 1,8 | 1,7 / 3,3 |
| 6 (a cada 60°) | 1,0 / 2,1 | 0,8 / 1,6 | 1,3 / 2,7 |
| **8 (a cada 45°)** | **0,9 / 1,8** | **0,7 / 1,3** | **1,0 / 2,1** |
| 12 (a cada 30°) | 0,7 / 1,4 | 0,5 / 1,1 | 0,8 / 1,9 |
| 8, repetidas 2× | 0,7 / 1,4 | 0,5 / 0,9 | 0,7 / 1,4 |
| 4, repetidas 2× | 1,3 / 2,6 | 0,8 / 1,7 | 1,5 / 2,9 |

Repetir as 4 fotos quase não ajuda: o erro vem da forma, não do ruído. Passar de 8 para 12
ganha pouco e cansa (e girar exatamente 30° é difícil sem marca no chão).

## Pelo app, com silhuetas desenhadas (erro em cm)

| Corpo | 4 fotos (busto/cint./quadril) | 8 fotos |
|---|---|---|
| magra | −1 / 0 / −3 | −1 / +2 / −1 |
| média | −2 / +1 / −4 | −2 / +2 / −2 |
| curvas | −4 / +1 / −5 | −3 / +2 / −2 |
| plus | −4 / 0 / −5 | −3 / +1 / −3 |

O quadril é o que mais melhora. O resto do erro vem da amostragem em 60 alturas (um anel a
cada ~2,7 cm) e da segmentação.

## Decisão

- **Mínimo 4** (frente, costas, lado direito, lado esquerdo): o avatar fica bom, medidas ±5 cm.
- **Recomendado 8**: mais as 4 diagonais. Medidas ±2 a 3 cm.
- **Repetir** as 8 (opcional) reduz o pior caso de ~2 para ~1,4 cm.
- Nas diagonais, braços abertos em T (na altura dos ombros): em A o braço encosta no tronco
  visto na diagonal e soma ~14 cm no busto.
- Roupa: biquíni, maiô ou top e legging bem justos. Roupa larga e cabelo solto engordam a silhueta.

Scripts: `experimentos/corpo3d/` (`fotos.py` simulação, `corpo_sint.py` gera as fotos sintéticas).
