# 014. Tabuleiro

## Problema

Entre um minijogo e outro só mudava o placar. Faltava um modo em que a partida tivesse um caminho para andar, e em que quem perde a rodada também fizesse alguma coisa.

## Requisitos

- RF-1. De 2 a 5 pessoas, com os minijogos de Cada um por si. O servidor aceita o modo `tabuleiro`; no motor é `vs` com `regra: 'tabuleiro'`, e os pontos são a casa de cada um (`CASAS = 24`).
- RF-2. Depois do resultado vem a fase `tabuleiro`: todos jogam o dado ao mesmo tempo. Quem venceu joga o grande (3 a 6); os outros, o pequeno (1 a 3). Em empate, ou com o ponto segurado pelo Escudo, todos jogam o pequeno.
- RF-3. Cada um para o próprio dado com o botão do celular. Sem toque em 5 s ele para sozinho. O valor é sorteado antes, então o momento do toque não dá vantagem.
- RF-4. Vale dobro, rodada de ouro e embalo somam casas ao dado grande.
- RF-5. Casas especiais: mola (mais 2), furo (volta 2), embalo (entra na próxima rodada um nível mais forte, com carta) e ímã (puxa 2 para trás quem lidera, se estiver na frente). O efeito não encadeia em outro, e dois ímãs puxam uma vez só.
- RF-6. Só o dado grande entra na última casa. Os outros esperam na porta do sofá, então a partida sempre acaba com uma vitória e um só campeão.
- RF-7. Quem saiu do sofá não anda nem segura o dado dos outros. Quem descansa com 5 joga o dado pequeno.
- RF-8. Pular na pausa leva todos à casa final, sem perder o que tiraram.
- RF-9. O prêmio de campeão chega separado do da rodada e não mexe na sequência de vitórias.
- RF-10. Com seis modos, o menu do celular cabe inteiro de 360 a 915 px, deitado e em pé.

## Critérios de aceite

`tabuleiro.test.mjs` cobre a regra e a duração da partida (7 a 9 rodadas em média); `e2e/teste-tabuleiro.js` cobre a escolha no celular, o menu, o dado no dedo, a caminhada, as casas especiais, a pausa, a chegada e o prêmio.
