// Taux de réussite du solo selon la part de bonnes réponses : node tests/simulate.mjs
import * as E from '../js/engine.js';
import { questions as EXAMPLES, themes } from './fixtures.mjs';

const RUNS = 4000;

function playOnce(film, p, takeBridges) {
  const game = E.createGame({ mode: 'solo', names: ['P'], film, themes });
  while (game.phase !== 'over') {
    const pawn = game.pawns[0];
    if (game.phase === 'bridge') E.chooseBridge(game, takeBridges);
    const open = E.openThemes(game);
    E.chooseTheme(game, open.includes(pawn.streakTheme) ? pawn.streakTheme : open[0], EXAMPLES);
    if (pawn.streak === 2 && pawn.jokers.shield) E.playJoker(game, 'shield', EXAMPLES);
    const right = game.question.answer;
    E.answer(game, Math.random() < p ? right : (right + 1) % 3);
    if (game.result.bonus) E.chooseBonus(game, 'cells');
    E.nextTurn(game);
  }
  return game.winners.length > 0;
}

for (const takeBridges of [false, true]) for (const film of Object.keys(E.FILMS)) {
  const rates = [0.33, 0.5, 0.65, 0.8].map((p) => {
    let wins = 0;
    for (let i = 0; i < RUNS; i++) wins += playOnce(film, p, takeBridges);
    return `${Math.round(p * 100)} % justes : ${Math.round((100 * wins) / RUNS)} % de victoires`;
  });
  console.log(`${takeBridges ? 'avec' : 'sans'} passerelles, ${film} (${E.FILMS[film]} poses, ${E.BOARD_SIZE} cases) | ${rates.join(' | ')}`);
}
