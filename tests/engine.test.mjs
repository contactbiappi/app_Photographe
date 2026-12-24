import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import { questions as EXAMPLES, themes } from './fixtures.mjs';
import { decrypt, toQuestions } from '../js/database.js';

const solo = () => E.createGame({ mode: 'solo', names: ['Philippe'], themes });
const teams = () => E.createGame({ mode: 'teams', names: ['Rouges', 'Bleus'], themes });
const mind = () => E.createGame({ mode: 'mind', names: ['Philippe', 'Rouges', 'Bleus'], themes });

function play(game, theme, good = true, stake = 1) {
  if (game.phase === 'bridge') E.chooseBridge(game, false);
  assert.ok(E.chooseTheme(game, theme, EXAMPLES));
  if (game.mode === 'teams') assert.ok(E.chooseStake(game, stake, EXAMPLES));
  const right = game.question.answer;
  assert.ok(E.answer(game, good ? right : (right + 1) % 3));
}

test('la série avance de 1, 2 puis 3 cases et ouvre le bonus', () => {
  const game = solo();
  for (const expected of [1, 3, 6]) {
    play(game, themes[0]);
    assert.equal(game.pawns[0].pos, expected);
    if (expected < 6) E.nextTurn(game);
  }
  assert.equal(game.result.bonus, true);
  assert.equal(E.nextTurn(game), false, 'le bonus doit être choisi avant de continuer');
  assert.ok(E.chooseBonus(game, 'cells'));
  assert.equal(game.pawns[0].pos, 9);
  assert.deepEqual(game.pawns[0].closed, [themes[0]]);
  assert.equal(game.poses, 21);
});

test('passerelle : proposée une fois l’entrée dépassée, franchie avec deux bonnes réponses', () => {
  const game = solo();
  play(game, themes[0]);
  E.nextTurn(game);
  play(game, themes[0]); // case 3, l'entrée 2 est dépassée
  E.nextTurn(game);
  assert.equal(game.phase, 'bridge');
  assert.ok(E.chooseBridge(game, true));
  play(game, themes[1]);
  assert.equal(game.result.bridge, 'step');
  assert.equal(game.pawns[0].pos, 3);
  E.nextTurn(game);
  play(game, themes[2]);
  assert.equal(game.result.bridge, 'won');
  assert.equal(game.pawns[0].pos, 14);
  assert.equal(game.pawns[0].streak, 2, 'la série est conservée');
  assert.equal(game.poses, 20);
  E.nextTurn(game);
  assert.equal(game.bridge, null);
  assert.equal(game.phase, 'theme');
});

test('passerelle : une erreur laisse sur place et elle n’est plus proposée', () => {
  const game = solo();
  game.pawns[0].pos = 1;
  play(game, themes[0]);
  E.nextTurn(game);
  E.chooseBridge(game, true);
  assert.equal(E.playJoker(game, 'shield', EXAMPLES), false);
  play(game, themes[0], false);
  assert.equal(game.result.bridge, 'lost');
  assert.equal(game.pawns[0].pos, 2);
  E.nextTurn(game);
  assert.equal(game.phase, 'theme');
});

test('changer de thème ou se tromper remet la série à zéro', () => {
  const game = solo();
  play(game, themes[0]);
  E.nextTurn(game);
  play(game, themes[1]);
  assert.equal(game.pawns[0].pos, 2);
  E.nextTurn(game);
  play(game, themes[1], false);
  assert.equal(game.pawns[0].streak, 0);
});

test('le trépied protège la série', () => {
  const game = solo();
  play(game, themes[0]);
  E.nextTurn(game);
  E.chooseTheme(game, themes[0], EXAMPLES);
  assert.ok(E.playJoker(game, 'shield', EXAMPLES));
  E.answer(game, (game.question.answer + 1) % 3);
  assert.equal(game.pawns[0].streak, 1);
  assert.equal(game.pawns[0].jokers.shield, 0);
});

test('changer de question donne une autre question du même thème', () => {
  const game = solo();
  E.chooseTheme(game, themes[0], EXAMPLES);
  const before = game.question.id;
  assert.ok(E.playJoker(game, 'swap', EXAMPLES));
  assert.notEqual(game.question.id, before);
  assert.equal(E.playJoker(game, 'swap', EXAMPLES), false);
});

test('le dernier thème ouvert ne se ferme pas', () => {
  const game = E.createGame({ mode: 'solo', names: ['P'], themes, size: 200, film: 'facile' });
  game.pawns[0].closed = themes.slice(1);
  for (let i = 0; i < 3; i++) {
    play(game, themes[0]);
    if (i < 2) E.nextTurn(game);
  }
  E.chooseBonus(game, 'cells');
  assert.deepEqual(E.openThemes(game), [themes[0]]);
});

test('la pellicule vide termine la partie sans vainqueur', () => {
  const game = solo();
  game.poses = 1;
  play(game, themes[0], false);
  E.nextTurn(game);
  assert.equal(game.phase, 'over');
  assert.deepEqual(game.winners, []);
});

test('équipes : la mise fait avancer ou reculer, sans passer sous zéro', () => {
  const game = teams();
  play(game, themes[0], true, 3);
  assert.equal(game.pawns[0].pos, 3);
  E.nextTurn(game);
  play(game, themes[0], false, 3);
  assert.equal(game.pawns[1].pos, 0);
  E.nextTurn(game);
  play(game, themes[1], false, 3);
  assert.equal(game.pawns[0].pos, 1);
});

test('équipes : arriver au bout donne la victoire', () => {
  const game = teams();
  game.pawns[0].pos = game.size - 1;
  play(game, themes[0], true, 3);
  E.nextTurn(game);
  assert.deepEqual(game.winners, [0]);
});

test('dans la tête de Philippe : les paris portent sur sa réponse', () => {
  const game = mind();
  assert.equal(game.turn, 1);
  E.chooseTheme(game, themes[0], EXAMPLES);
  const wrong = (game.question.answer + 1) % 3;
  assert.ok(E.setSecret(game, wrong));
  assert.equal(E.setGuess(game, 0, wrong, 1), false, 'Philippe ne parie pas');
  assert.ok(E.setGuess(game, 1, wrong, 3));
  assert.equal(E.publicView(game).secret, null);
  assert.equal(E.publicView(game).question.answer, null);
  assert.ok(E.setGuess(game, 2, (wrong + 1) % 3, 1));
  assert.equal(game.phase, 'reveal');
  assert.deepEqual(game.pawns.map((p) => p.pos), [0, 3, 0]);
  E.nextTurn(game);
  assert.equal(game.turn, 2);
});

test('les questions se répètent seulement quand le thème est épuisé', () => {
  const game = E.createGame({ mode: 'solo', names: ['P'], themes, size: 500, film: 'facile' });
  const seen = [];
  for (let i = 0; i < 4; i++) {
    play(game, themes[0], false);
    seen.push(E.publicView(game).question.text);
    E.nextTurn(game);
  }
  assert.equal(new Set(seen).size, 4);
  play(game, themes[0], false);
});

test('base de questions : trois choix distincts et un texte unique', () => {
  for (const q of EXAMPLES) assert.equal(new Set(q.choices).size, 3, q.text);
  assert.equal(new Set(EXAMPLES.map((q) => q.text)).size, EXAMPLES.length);
});

test('cartes : seuls les thèmes de la boîte sont repris', () => {
  const cards = [
    { id: 'a', cat: 'histoire', q: 'Q ?', choix: ['x', 'y', 'z'], bonne: 2, complement: { texte: 'C' } },
    { id: 'b', cat: 'velo', q: 'Q ?', choix: ['x', 'y', 'z'], bonne: 0 },
  ];
  assert.deepEqual(toQuestions(cards), [{ id: 'a', theme: 'Histoire', text: 'Q ?', choices: ['x', 'y', 'z'], answer: 2, note: 'C', image: null }]);
});

test('cartes : une phrase fausse est refusée', async () => {
  const payload = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../data/cartes.enc.json', import.meta.url), 'utf8'));
  await assert.rejects(decrypt(payload, 'phrase fausse'));
});
