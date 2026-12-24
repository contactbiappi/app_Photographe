// Nombre moyen de questions du solo selon la part de bonnes réponses : node tests/simulate.mjs
import * as E from '../js/engine.js';
import { questions, themes } from './fixtures.mjs';

const RUNS = 4000;

function playOnce(p, climb) {
  const game = E.createGame({ themes });
  while (game.phase !== 'over' && game.asked < 500) {
    const pawn = game.pawns[0];
    if (game.phase === 'bridge') E.chooseBridge(game, climb);
    const open = E.openThemes(game);
    E.chooseTheme(game, open.includes(pawn.streakTheme) ? pawn.streakTheme : open[0], questions);
    if (pawn.streak === 2 && pawn.jokers.shield) E.playJoker(game, 'shield', questions);
    const right = game.question.answer;
    E.answer(game, Math.random() < p ? right : (right + 1) % 3);
    if (game.result.bonus) E.chooseBonus(game, 'cells');
    E.nextTurn(game);
  }
  return game.asked;
}

for (const climb of [false, true]) {
  const means = [0.5, 0.65, 0.8].map((p) => {
    let total = 0;
    for (let i = 0; i < RUNS; i++) total += playOnce(p, climb);
    return `${Math.round(p * 100)} % justes : ${(total / RUNS).toFixed(1)} questions`;
  });
  console.log(`${climb ? 'avec' : 'sans'} les échelles | ${means.join(' | ')}`);
}
