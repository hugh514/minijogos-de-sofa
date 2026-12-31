// Minijogo repetido nao entra na rotacao: as duas versoes do mesmo jogo nunca caem no mesmo modo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { elegiveis, registra, versaoDeFesta } from './logica.mjs';

for (const f of readdirSync(new URL('./jogos/', import.meta.url)).filter(f => f.endsWith('.mjs') && !f.endsWith('.test.mjs') && !f.startsWith('_'))) {
  const j = (await import('./jogos/' + f)).default; if (j?.id) registra(j);
}
const TODOS = [['classico', 2], ['vs', 2], ['vs', 3], ['vs', 4], ['vs', 5], ['times', 4], ['times', 5], ['coop', 2], ['coop', 5]];
const ids = (modo, n) => elegiveis(modo, n).map(j => j.id);

test('repetidos: nenhum modo junta as duas versoes do mesmo jogo', () => {
  for (const [modo, n] of TODOS) {
    const lista = ids(modo, n);
    for (const id of lista) assert.ok(!lista.includes(versaoDeFesta(id)), `${modo} ${n}: ${id} e ${versaoDeFesta(id)}`);
    assert.equal(new Set(lista).size, lista.length);
  }
  assert.ok(ids('vs', 2).includes('sumo-vidas') && !ids('vs', 2).includes('sumo'));
  assert.ok(ids('classico', 2).includes('sumo'), 'no Duelo vale a versao de dois');
});

test('repetidos: ainda sobra variedade em todo modo', () => {
  for (const [modo, n] of TODOS) assert.ok(elegiveis(modo, n).length >= (modo === 'coop' ? 11 : 38), `${modo} ${n}: ${elegiveis(modo, n).length}`);
});
