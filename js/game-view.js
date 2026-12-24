// Écrans du solo.
import { h } from './dom.js';
import { BONUS_CELLS, BRIDGE_QUESTIONS, STREAK_FOR_BONUS } from './engine.js';
import { board } from './board.js';
import { helpButton, choiceList, questionCard, themeColor } from './ui.js';

const JOKERS = { shield: 'Trépied', swap: 'Autre question' };

const plural = (n, word) => `${n} ${word}${Math.abs(n) > 1 ? 's' : ''}`;

const jokerStatus = (pawn) =>
  h('p', { className: 'jokers soft' }, 'Jokers : ', Object.entries(JOKERS).map(([kind, label]) =>
    h('span', { className: pawn.jokers[kind] ? '' : 'spent' }, label)));

function gainLabel(game) {
  if (game.bridge) return `Échelle : question ${game.bridge.done + 1} sur ${BRIDGE_QUESTIONS}`;
  const pawn = game.pawns[0];
  return `Bonne réponse : +${plural(pawn.streakTheme === game.theme ? pawn.streak + 1 : 1, 'case')}`;
}

// Avant la réponse, ni la solution ni le crédit d'une photo, qui peut la nommer.
const unsolved = (question) => ({ ...question, answer: null, image: question.image && { url: question.image.url } });

// ---------------------------------------------------------------- Une fonction par phase

const phases = {
  theme(game, ui) {
    const pawn = game.pawns[0];
    return h('section', { className: 'card' },
      h('h2', {}, game.bridge ? `Échelle ${game.bridge.done + 1}/${BRIDGE_QUESTIONS} : quel thème ?` : 'Quel thème ?'),
      h('div', { className: 'themes' }, game.themes.map((theme) => {
        const closed = pawn.closed.includes(theme);
        const streak = pawn.streakTheme === theme ? pawn.streak : 0;
        return h('button', {
          className: 'theme',
          style: themeColor(theme),
          disabled: closed,
          onclick: () => ui.send({ type: 'theme', theme }),
        },
        h('strong', {}, theme),
        closed ? h('span', { className: 'soft' }, 'Fermé')
          : !game.bridge && h('span', { className: 'streak' }, Array.from({ length: STREAK_FOR_BONUS }, (_, i) => h('i', { className: i < streak ? 'on' : '' }))));
      })),
      jokerStatus(pawn));
  },

  bridge(game, ui) {
    const choose = (take) => ui.send({ type: 'bridge', take });
    return h('section', { className: 'card center' },
      h('h2', {}, `🪜 Échelle vers la case ${game.bridge.to}`),
      h('p', {}, `${BRIDGE_QUESTIONS} bonnes réponses de suite pour la monter.`),
      h('div', { className: 'row' },
        h('button', { className: 'primary', onclick: () => choose(true) }, 'Monter'),
        h('button', { onclick: () => choose(false) }, 'Suivre le chemin')));
  },

  question(game, ui) {
    const pawn = game.pawns[0];
    const question = unsolved(game.question);
    return [
      questionCard(question, choiceList(question, { pick: (choice) => ui.send({ type: 'answer', choice }) })),
      h('p', { className: 'soft center' }, gainLabel(game)),
      h('div', { className: 'row' }, Object.entries(JOKERS).map(([joker, label]) => {
        if (joker === 'shield' && game.bridge) return null;
        const armed = joker === 'shield' && game.shield;
        return h('button', {
          className: armed ? 'selected' : '',
          disabled: armed || !pawn.jokers[joker],
          onclick: () => ui.send({ type: 'joker', joker }),
        }, armed ? `${label} actif` : label);
      })),
    ];
  },

  reveal(game, ui) {
    const { correct, choice, delta, bonus, bridge } = game.result;
    const pawn = game.pawns[0];
    const climbing = {
      step: `Échelle : encore ${BRIDGE_QUESTIONS - (game.bridge?.done || 0)}`,
      won: 'Échelle montée',
      lost: 'Échelle manquée',
    }[bridge];
    return [
      questionCard(game.question, choiceList(game.question, { answered: choice })),
      h('section', { className: 'card center' },
        h('p', { className: `verdict ${correct ? 'good' : 'bad'}` }, correct ? 'Bonne réponse' : 'Raté'),
        h('p', {}, climbing || (delta ? `+${plural(delta, 'case')}` : 'Tu restes sur place')),
        bonus
          ? [
            h('h2', {}, `Série de ${STREAK_FOR_BONUS} : ton bonus`),
            h('div', { className: 'row' },
              h('button', { className: 'primary', onclick: () => ui.send({ type: 'bonus', kind: 'cells' }) }, `+${BONUS_CELLS} cases`),
              Object.entries(JOKERS).filter(([kind]) => !pawn.jokers[kind]).map(([kind, label]) =>
                h('button', { onclick: () => ui.send({ type: 'bonus', kind }) }, `Reprendre « ${label} »`))),
          ]
          : h('button', { className: 'primary', onclick: () => ui.send({ type: 'next' }) }, 'Continuer'),
        game.question.note && h('p', { className: 'soft' }, game.question.note)),
    ];
  },

  over(game, ui) {
    const beaten = !game.best || game.asked < game.best;
    return h('section', { className: 'card center' },
      h('p', { className: 'verdict' }, `Gagné en ${plural(game.asked, 'question')}`),
      h('p', { className: 'soft' }, beaten ? 'Nouveau record' : `Record : ${plural(game.best, 'question')}`),
      h('button', { className: 'primary', onclick: ui.replay }, 'Rejouer'));
  },
};

export function gameView(game, ui) {
  return [
    h('header', { className: 'bar' },
      h('button', { className: 'quiet', onclick: ui.quit }, '‹ Accueil'),
      h('span', { className: 'counter' }, `Case ${game.pawns[0].pos}/${game.size} · ${plural(game.asked, 'question')}`),
      helpButton('solo')),
    // Le plateau n'apparaît qu'entre deux questions.
    ['theme', 'bridge', 'over'].includes(game.phase) && h('div', { className: 'stage' }, board(game)),
    phases[game.phase](game, ui),
  ];
}
