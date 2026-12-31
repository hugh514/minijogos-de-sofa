# 012. Notas dos minijogos

## Problema

Nem todo minijogo agrada a todo mundo, e a TV não tinha como saber do que a casa gosta.

## Requisitos

- RF-1. Depois da rodada, o celular de quem jogou pergunta "Gostou?" com três botões: Amei, Legal e Não curti. Cada pessoa responde uma vez por minijogo; a pergunta divide a tela com Tire onda e Torcer e volta na próxima vez que o minijogo sair. Só conta toque dado depois de 0,7 s sem tocar, a resposta pode ser trocada por 4 s, e sem rede ela não vale.
- RF-2. O servidor guarda uma nota por pessoa e minijogo em `dados/notas.json`, fora do git. Nota nova da mesma pessoa troca a antiga.
- RF-3. O servidor só aceita `id` de pessoa e de minijogo que existe e nota 0, 1 ou 2, recusa gravação vinda de outro site e tem limite de tamanho. Arquivo estragado não impede o jogo de abrir.
- RF-4. A TV recebe só a contagem por minijogo, nunca quem votou.
- RF-5. Minijogo amado sai mais cedo no baralho, e o que ninguém curtiu sai mais tarde. Nenhum deixa de sair, e sem notas o sorteio é o de sempre.
- RF-6. A explicação do minijogo diz quantas pessoas amam, e Ajustes (tecla O) tem o ranking.

## Critérios de aceite

`notas.test.mjs` cobre o servidor e o sorteio; `e2e/teste-notas.js` cobre a pergunta no celular (sem repetir), a contagem na TV e o ranking.

## Fora do escopo

As notas ficam no PC da casa. Não há ranking entre casas nem conta de usuário. Quem está na rede da casa e conhece o `id` de um perfil consegue votar por ele (o cofre de perfis tem o mesmo limite).
