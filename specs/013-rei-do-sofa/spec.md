# 013. Rei do sofá

## Problema

Os modos contavam pontos sempre do mesmo jeito. Faltava um com um alvo em cima de alguém a cada rodada.

## Requisitos

- RF-1. De 2 a 5 pessoas, com os minijogos de Cada um por si. O servidor aceita o modo `rei`; no motor é `vs` com `regra: 'rei'`.
- RF-2. A partida começa sem rei. Quem vence a rodada toma o trono (`p.rei`) e ganha 1 ponto.
- RF-3. Quem vence sentado no trono defende e ganha 1 ponto a mais. A partida vai até 8 (`ALVO_REI`).
- RF-4. Empate não mexe no trono. O Escudo segura o ponto e o trono. Com 5 pessoas, quem descansa no trono não o perde a menos que outra pessoa vença a rodada.
- RF-5. Quem está no trono veste a coroa na arena e no sofá, tem uma coroa no placar, e a TV anuncia a tomada, a defesa e quando o rei pode fechar a partida.
- RF-6. Partida nova começa sem rei, e trocar de modo desliga a regra.
- RF-7. Com cinco modos, o menu do celular cabe inteiro de 360 a 915 px, deitado e em pé.

## Critérios de aceite

`rei.test.mjs` cobre a regra; `e2e/teste-rei.js` cobre a escolha no celular, o menu em cinco tamanhos, a coroa, os anúncios e o fim da partida.
