# 011 Cartas de ação e embalo

Arquivos de referência: `logica.mjs` (`CARTAS`, `usaCarta`, `cartaLiberada`, `embaloDe`, `pagaEmbalo`), `controle.html` (`mostraMao`, `tocaCarta`), `tela.html` (`cartaCelular`, `cartaNaTela`), `e2e/teste-cartas.js`.

## Problema

As cartas de poder agiam sozinhas: a pessoa escolhia e não sentia que tinha usado nada. Os itens ficavam no topo do celular, longe dos polegares. E, quando alguém abria vantagem, quem estava atrás não tinha como voltar: a partida ficava decidida antes do fim.

## Requisitos

- RF-1. Há quatro cartas de ação, usadas uma vez por rodada no momento que a pessoa escolher: Sopro (joga longe quem está perto), Ímã (puxa o rival mais perto), Gigante (cresce e pesa mais por alguns segundos) e Troca-troca (troca de lugar com o rival).
- RF-2. Carta de ação só vale depois de 1,5 s de rodada, em minijogo de joystick, nunca acerta o parceiro da rodada, não sai em minijogo que a proíbe (Troca-troca fica fora dos que têm um lado para cada um) e o Guarda-chuva a bloqueia. Em minijogo de joystick a oferta traz pelo menos uma carta de ação.
- RF-3. No celular, a carta e os itens ficam entre o joystick e os botões (a mão), sem cobrir nenhum dos dois, em pé e deitado. Sem joystick, os itens ficam no topo.
- RF-4. Embalo: no começo de cada rodada competitiva, quem está atrás do líder por 30% do alvo de pontos (no mínimo 2) entra no nível 1, e por metade do alvo (no mínimo 3), no nível 2. O nível vale a rodada inteira e não existe no cooperativo.
- RF-5. Quem está no embalo sempre recebe a oferta de cartas, usa a carta de ação mais uma vez por nível (com 1,5 s entre usos), pode jogar mais um item na rodada por nível, corre mais, recarrega o empurrão mais rápido e pesa mais no choque.
- RF-6. A vitória de quem está no embalo vale 1 ponto a mais, só para quem está no embalo. Quem descansa na rodada não perde ponto; em Duplas de 4 o placar é da dupla, então os dois perdem juntos. No nível 2, ainda tira 1 ponto de cada líder que perdeu a rodada. O Escudo do líder segura tudo.
- RF-7. A TV mostra quem está no embalo na explicação e no placar e anuncia o ponto roubado. O celular muda a cor do topo e diz o que o embalo dá.

## Critérios de aceite e rastreabilidade

| Critério | Requisito | Onde | Teste |
|---|---|---|---|
| CA-1. Cada carta de ação tem efeito, vale uma vez, respeita o tempo, o parceiro e o guarda-chuva | RF-1, RF-2 | `cartas.test.mjs` | o arquivo inteiro |
| CA-2. A mão não cobre joystick, botões nem topo em seis tamanhos de celular | RF-3 | `e2e/teste-cartas.js` | `ok a mao cabe em seis tamanhos de celular, em pe e deitado` |
| CA-3. O nível segue a distância para o líder | RF-4 | `embalo.test.mjs` | `embalo: o nivel segue a distancia para o lider e nao existe no cooperativo` |
| CA-4. Cartas, usos e itens a mais | RF-5 | `embalo.test.mjs` | `embalo: sempre recebe cartas, usa a de acao mais vezes (com respiro) e pode jogar mais itens` |
| CA-5. Corre mais e pesa mais | RF-5 | `embalo.test.mjs` | `embalo: corre mais e pesa mais no choque` |
| CA-6. Ponto a mais, ponto roubado e escudo | RF-6 | `embalo.test.mjs` | `embalo: vencer vale +1, e no nivel 2 ainda rouba 1 ponto de quem lidera`; `embalo: escudo de quem lidera segura o ponto e o roubo` |
| CA-7. O embalo diminui a diferença final, mas quem joga melhor ainda ganha a maioria das partidas | RF-6 | `embalo.test.mjs` | `embalo: aperta a partida sem tirar a vantagem de quem joga melhor` |
| CA-8. Aviso na TV e no celular | RF-7 | `e2e/teste-cartas.js` | `ok embalo: tres usos, vitoria vale 2 e tira 1 de quem lidera` |

## Fora do escopo

- Embalo no cooperativo, onde ninguém disputa com ninguém.
- Vantagem dentro das regras de cada minijogo (mais vida, mais tempo): o embalo só mexe no que é do motor.
