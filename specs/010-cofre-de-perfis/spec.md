# 010. Cofre de perfis

## Problema

Moedas, compras e troféus ficavam só no navegador do celular, que guarda por endereço. Quando o roteador dá outro IP ao PC, o endereço muda e todo mundo começa do zero.

## Para quem

Quem joga na mesma casa, no mesmo PC, por semanas.

## Requisitos

- RF-1. Cada perfil tem um `id` aleatório de 16 letras e números, criado no celular.
- RF-2. Toda mudança salva no celular vai também para o PC (`POST /cofre`), que grava em `dados/perfis.json`, fora do git. A variável `DADOS` troca a pasta (os testes usam uma temporária).
- RF-3. Num celular sem perfil naquele lugar, a tela pergunta "Você já jogou aqui?" e lista quem tem nome e, depois, quem tem 30 moedas ou mais sem nome. Escolher um nome traz o perfil inteiro; "Sou novo" começa do zero.
- RF-4. O servidor recusa `id` fora do formato, perfil com `nome` que não é texto ou `moedas` que não é inteiro a partir de 0, corpo acima de 32 mil caracteres e gravação vinda de outro site (`Origin`). A mesma checagem vale para o que é lido do arquivo. Guarda no máximo 60 perfis e, cheio, descarta o mais antigo sem nome (se todos têm nome, o mais antigo).
- RF-5. Arquivo estragado não impede o jogo de abrir: é posto de lado e o cofre começa vazio. Arquivo que existe mas não pôde ser lido não é trocado nem sobrescrito.
- RF-6. O PC numera as versões do perfil (`v`). Só aceita mudança feita em cima da última cópia dele; qualquer outra é recusada e recebe de volta a cópia do PC, que o celular passa a usar. Se o celular está à frente (o PC não conseguiu gravar no disco), vale o celular. Mandar o mesmo conteúdo de novo não sobe a versão. O celular manda uma mudança por vez.
- RF-7. A gravação em disco é feita na hora, porque fechar a janela do jogo não avisa o servidor.
- RF-8. Se a lista demora, o celular espera; se a busca do perfil falha, avisa e deixa tentar de novo, sem entrar zerado.
- RF-9. Cópia de teste em outra porta usa `dados/<porta>/`.

## Critérios de aceite e rastreabilidade

| Critério | Teste |
|---|---|
| CA-1. Guarda, lista só o resumo e devolve o perfil inteiro pelo `id` | `cofre.test.mjs`, "guarda o perfil, lista so o resumo e devolve inteiro pelo id" |
| CA-2. Quem não tem nome só aparece com 30 moedas ou mais | `cofre.test.mjs`, "sem nome so aparece com 30 moedas ou mais" |
| CA-7. Cofre cheio não apaga quem tem nome para guardar visita | `cofre.test.mjs`, "cheio, sai primeiro quem nao tem nome" |
| CA-3. Entrada torta ou gigante é recusada | `cofre.test.mjs`, "id torto, perfil que nao e objeto e corpo gigante sao recusados" |
| CA-4. Sobrevive a reiniciar e a arquivo estragado | `cofre.test.mjs`, "sobrevive a reiniciar o servidor" |
| CA-5. Outro site não grava | `cofre.test.mjs`, "outro site aberto no navegador nao consegue gravar perfil" |
| CA-6. O celular sem perfil recupera as moedas escolhendo o nome | `e2e/teste-cofre.js` |
| CA-8. Campo torto não derruba o servidor, nem vindo do arquivo | `cofre.test.mjs`, "perfil com campo torto e recusado" |
| CA-9. Cópia velha não apaga a nova | `cofre.test.mjs`, "so aceita mudanca feita em cima da ultima copia", e `e2e/teste-cofre.js` |
| CA-10. PC lento e busca que falha não zeram o perfil | `e2e/teste-cofre.js` |

## Fora do escopo

Não há senha: quem está no Wi-Fi da casa pode escolher o nome de outra pessoa. É um jogo de família, e as moedas não valem dinheiro. Perfis salvos só no celular antes desta versão entram no cofre na primeira vez que o celular abrir o jogo no mesmo endereço de antes e alguma coisa for salva.

O mesmo perfil aberto em dois celulares ao mesmo tempo não é somado: vale quem gravou primeiro, e o outro celular troca a cópia dele pela do PC (perde só a mudança recusada).

Se o Wi-Fi cai exatamente entre o PC gravar e o celular receber a resposta, e algo muda no celular antes da reconexão, essa mudança é recusada e se perde. O resto do perfil fica certo.
