import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as E from '../js/engine.js';
import * as Q from '../js/quiz.js';
import { questions as EXAMPLES, themes } from './fixtures.mjs';
import { decrypt, toQuestions } from '../js/database.js';

const solo = (options) => E.createGame({ themes, ...options });

function play(game, theme, good = true) {
  if (game.phase === 'bridge') E.chooseBridge(game, false);
  assert.ok(E.chooseTheme(game, theme, EXAMPLES));
  const right = game.question.answer;
  assert.ok(E.answer(game, good ? right : (right + 1) % 3));
}

// ---------------------------------------------------------------- Solo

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
  assert.equal(game.asked, 3);
});

test('échelle : proposée une fois le pied dépassé, montée avec trois bonnes réponses', () => {
  const game = solo();
  play(game, themes[0]);
  E.nextTurn(game);
  play(game, themes[0]); // case 3, le pied en 2 est dépassé
  E.nextTurn(game);
  assert.equal(game.phase, 'bridge');
  assert.ok(E.chooseBridge(game, true));
  for (const theme of [themes[1], themes[2]]) {
    play(game, theme);
    assert.equal(game.result.bridge, 'step');
    assert.equal(game.pawns[0].pos, 3);
    E.nextTurn(game);
  }
  play(game, themes[3]);
  assert.equal(game.result.bridge, 'won');
  assert.equal(game.pawns[0].pos, 22);
  assert.equal(game.pawns[0].streak, 2, 'la série est conservée');
  assert.equal(game.asked, 5);
  E.nextTurn(game);
  assert.equal(game.phase, 'theme', 'la seconde échelle est derrière le pion');
});

test('échelle : une erreur laisse sur place et elle n’est plus proposée', () => {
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
  const game = solo({ size: 200 });
  game.pawns[0].closed = themes.slice(1);
  for (let i = 0; i < 3; i++) {
    play(game, themes[0]);
    if (i < 2) E.nextTurn(game);
  }
  E.chooseBonus(game, 'cells');
  assert.deepEqual(E.openThemes(game), [themes[0]]);
});

test('arriver au bout termine la partie', () => {
  const game = solo();
  game.pawns[0].pos = game.size - 1;
  play(game, themes[0]);
  E.nextTurn(game);
  assert.equal(game.phase, 'over');
});

test('les questions se répètent seulement quand le thème est épuisé', () => {
  const game = solo({ size: 500 });
  const seen = [];
  for (let i = 0; i < 4; i++) {
    play(game, themes[0], false);
    seen.push(game.question.text);
    E.nextTurn(game);
  }
  assert.equal(new Set(seen).size, 4);
  play(game, themes[0], false);
});

// ---------------------------------------------------------------- Quiz

function quizWith(...names) {
  const quiz = Q.createQuiz();
  for (const name of names) Q.addPlayer(quiz, name);
  Q.nextQuestion(quiz, EXAMPLES);
  return quiz;
}

test('quiz : un point par bonne réponse, une seule validation', () => {
  const quiz = quizWith('A', 'B');
  const right = quiz.question.answer;
  assert.ok(Q.submit(quiz, 0, right));
  assert.equal(Q.submit(quiz, 0, (right + 1) % 3), false);
  assert.equal(Q.allAnswered(quiz, new Set([0, 1])), false);
  assert.ok(Q.submit(quiz, 1, (right + 1) % 3));
  assert.ok(Q.allAnswered(quiz, new Set([0, 1])));
  assert.ok(Q.reveal(quiz));
  assert.deepEqual(quiz.players.map((p) => p.score), [1, 0]);
  assert.equal(Q.submit(quiz, 1, right), false, 'trop tard');
});

test('quiz : rien ne filtre avant la révélation', () => {
  const quiz = quizWith('A', 'B');
  Q.submit(quiz, 0, 1);
  const view = Q.publicView(quiz, new Set([0, 1]), quiz.deadline - Q.DURATION + 10000);
  assert.equal(view.question.answer, null);
  assert.equal(view.players[0].choice, null);
  assert.equal(view.players[0].answered, true);
  assert.equal(view.remaining, Q.DURATION - 10000);
});

test('quiz : un joueur déconnecté ne fait pas attendre, les questions ne se répètent pas', () => {
  const quiz = quizWith('A', 'B');
  Q.submit(quiz, 0, 0);
  assert.ok(Q.allAnswered(quiz, new Set([0])));
  const seen = new Set([quiz.question.id]);
  for (let i = 1; i < EXAMPLES.length; i++) {
    Q.reveal(quiz);
    Q.nextQuestion(quiz, EXAMPLES);
    seen.add(quiz.question.id);
  }
  assert.equal(seen.size, EXAMPLES.length);
  Q.reveal(quiz);
  assert.ok(Q.finish(quiz));
  assert.ok(Q.restart(quiz));
  assert.deepEqual(quiz.players.map((p) => p.score), [0, 0]);
});

test('quiz : une réponse hors délai est refusée', () => {
  const quiz = quizWith('A');
  assert.equal(Q.submit(quiz, 0, 0, quiz.deadline + 1), false);
});

// ---------------------------------------------------------------- Questions

test('base de questions : trois choix distincts et un texte unique', () => {
  for (const q of EXAMPLES) assert.equal(new Set(q.choices).size, 3, q.text);
  assert.equal(new Set(EXAMPLES.map((q) => q.text)).size, EXAMPLES.length);
});

test('une explication qui cite une lettre garde l’ordre des choix', () => {
  const card = { id: 'x', choices: ['a', 'b', 'c'], answer: 2 };
  const rng = () => 0;
  for (const note of ['La réponse officielle du jeu est C.', 'Bonne réponse : B.', 'Si vous avez répondu A, bravo.']) {
    assert.deepEqual(E.shuffled({ ...card, note }, rng).choices, card.choices, note);
  }
  assert.notDeepEqual(E.shuffled({ ...card, note: 'Vendu en 2003 sur le Dimage A1.' }, rng).choices, card.choices);
});

test('cartes : seuls les thèmes de la boîte sont repris', () => {
  const cards = [
    { id: 'a', cat: 'histoire', q: 'Q ?', choix: ['x', 'y', 'z'], bonne: 2, complement: { texte: 'C' } },
    { id: 'b', cat: 'velo', q: 'Q ?', choix: ['x', 'y', 'z'], bonne: 0 },
  ];
  assert.deepEqual(toQuestions(cards), [{ id: 'a', theme: 'Histoire', text: 'Q ?', choices: ['x', 'y', 'z'], answer: 2, note: 'C', image: null }]);
});

test('cartes : une phrase fausse est refusée', async () => {
  const payload = JSON.parse(await readFile(new URL('../data/cartes.enc.json', import.meta.url), 'utf8'));
  await assert.rejects(decrypt(payload, 'phrase fausse'));
});
