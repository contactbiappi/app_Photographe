// Écran de jeu, identique sur l'appareil de l'hôte et sur les téléphones.
import { h } from './dom.js';
import { BONUS_CELLS, BRIDGE_QUESTIONS } from './engine.js';
import { board, PAWN_COLORS } from './board.js';
import { openRules } from './rules.js';

const THEME_COLORS = ['#ffb347', '#5cc8ff', '#5fd39a', '#b78cff', '#ff7a7a', '#f2e36b'];
const LETTERS = ['A', 'B', 'C'];
const JOKERS = { shield: 'Trépied', swap: 'Autre question' };

const initial = (name) => name.trim().charAt(0).toUpperCase();
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
const themeColor = (game, theme) => `--c:${THEME_COLORS[game.themes.indexOf(theme) % THEME_COLORS.length]}`;

export const pawnDot = (pawn) =>
  h('span', { className: 'pawn', style: `background:${PAWN_COLORS[pawn.id]}`, title: pawn.name }, initial(pawn.name));

// ---------------------------------------------------------------- Scores

function scores(game) {
  return h('div', { className: 'scores' }, game.pawns.map((pawn) =>
    h('div', { className: `score${pawn.id === game.turn ? ' active' : ''}` },
      h('span', { className: 'dot', style: `background:${PAWN_COLORS[pawn.id]}` }),
      h('span', {}, pawn.name),
      h('strong', {}, String(pawn.pos)))));
}

export const helpButton = (mode) =>
  h('button', { className: 'help', ariaLabel: 'Notice', title: 'Notice', onclick: () => openRules(mode) }, '?');

// ---------------------------------------------------------------- Questions et choix

function choiceList(game, { pick, selected } = {}) {
  const { choices, answer } = game.question;
  return h('div', { className: 'choices' }, choices.map((text, i) => {
    let state = i === selected ? ' selected' : '';
    if (answer !== null && i === answer) state = ' right';
    else if (answer !== null && game.result?.choice === i) state = ' wrong';
    const voters = game.mode === 'mind' && answer !== null
      ? game.pawns.filter((pawn) => (pawn.id ? game.guesses[pawn.id]?.choice === i : game.secret === i))
      : [];
    return h('button', { className: `choice${state}`, disabled: !pick, onclick: () => pick(i) },
      h('b', {}, LETTERS[i]), h('span', {}, text),
      h('span', { className: 'who' }, voters.map(pawnDot)));
  }));
}

function questionCard(game, ...extra) {
  return h('section', { className: 'card' },
    h('span', { className: 'tag', style: themeColor(game, game.theme) }, game.theme),
    h('p', { className: 'question' }, game.question.text),
    game.question.image && h('figure', {},
      h('img', { src: game.question.image.url, alt: '' }),
      game.question.image.credit && h('figcaption', {}, game.question.image.credit)),
    extra);
}

const waiting = (title, onTake) =>
  h('section', { className: 'card center' },
    h('h2', {}, title),
    onTake && h('button', { className: 'quiet', onclick: onTake }, 'Jouer sur cet écran'));

// ---------------------------------------------------------------- Une fonction par phase

const phases = {
  theme(game, ui) {
    const pawn = game.pawns[game.turn];
    const mine = ui.controls(game.turn);
    const crossing = game.bridge ? `Passerelle ${game.bridge.done + 1}/${BRIDGE_QUESTIONS} : quel thème ?` : null;
    return h('section', { className: 'card' },
      h('h2', {}, crossing || (game.mode === 'solo' ? 'Quel thème ?' : `${pawn.name}, quel thème ?`)),
      h('div', { className: 'themes' }, game.themes.map((theme) => {
        const closed = pawn.closed.includes(theme);
        const streak = pawn.streakTheme === theme ? pawn.streak : 0;
        const showStreak = game.mode !== 'mind' && !game.bridge;
        return h('button', {
          className: 'theme',
          style: themeColor(game, theme),
          disabled: closed || !mine,
          onclick: () => ui.send({ type: 'theme', theme }),
        },
        h('strong', {}, theme),
        closed ? h('span', { className: 'soft' }, 'Fermé')
          : showStreak && h('span', { className: 'streak' },
            [0, 1, 2].map((i) => h('i', { className: i < streak ? 'on' : '' }))));
      })),
      !mine && ui.takeOver(game.turn));
  },

  bridge(game, ui) {
    const mine = ui.controls(game.turn);
    const choose = (take) => ui.send({ type: 'bridge', take });
    return h('section', { className: 'card center' },
      h('h2', {}, '🌉 Passerelle'),
      h('p', {}, `${BRIDGE_QUESTIONS} bonnes réponses de suite pour aller à la case ${game.bridge.to}.`),
      h('div', { className: 'row' },
        h('button', { className: 'primary', disabled: !mine, onclick: () => choose(true) }, 'Tenter'),
        h('button', { disabled: !mine, onclick: () => choose(false) }, 'Continuer le chemin')));
  },

  stake(game, ui) {
    const mine = ui.controls(game.turn);
    return h('section', { className: 'card' },
      h('span', { className: 'tag', style: themeColor(game, game.theme) }, game.theme),
      h('h2', {}, `${game.pawns[game.turn].name}, pour combien ?`),
      h('div', { className: 'row' }, [1, 2, 3].map((stake) =>
        h('button', { disabled: !mine, onclick: () => ui.send({ type: 'stake', stake }) },
          h('strong', {}, `+${stake}`),
          h('div', { className: 'soft' }, stake > 1 ? `ou −${stake - 1}` : 'ou 0')))),
      !mine && ui.takeOver(game.turn));
  },

  question(game, ui) {
    const pawn = game.pawns[game.turn];
    const mine = ui.controls(game.turn);
    return [
      questionCard(game, choiceList(game, { pick: mine && ((choice) => ui.send({ type: 'answer', choice })) })),
      mine
        ? h('div', { className: 'row' }, Object.entries(JOKERS).map(([joker, label]) => {
          if (joker === 'shield' && game.bridge) return null;
          const armed = joker === 'shield' && game.shield;
          return h('button', {
            className: armed ? 'selected' : '',
            disabled: armed || !pawn.jokers[joker],
            onclick: () => ui.send({ type: 'joker', joker }),
          }, armed ? `${label} actif` : label);
        }))
        : ui.takeOver(game.turn),
    ];
  },

  secret(game, ui) {
    if (!ui.controls(0)) return [questionCard(game, choiceList(game)), waiting('Philippe répond…', ui.force(0))];
    return ui.cover(game.pawns[0], () => [
      h('h2', {}, `${game.pawns[0].name}, ta réponse`),
      questionCard(game, choiceList(game, { pick: (choice) => ui.send({ type: 'secret', choice }) })),
    ]);
  },

  guess(game, ui) {
    const pending = game.pawns.slice(1).filter((pawn) => !game.guessed.includes(pawn.id));
    const mine = pending.find((pawn) => ui.controls(pawn.id));
    if (!mine) {
      return [
        questionCard(game, choiceList(game)),
        waiting(`Paris attendus : ${pending.map((p) => p.name).join(', ')}`, ui.force(pending[0].id)),
      ];
    }
    return ui.cover(mine, () => {
      const { bet } = ui;
      return [
        h('h2', {}, `${mine.name}, qu’a répondu ${game.pawns[0].name} ?`),
        questionCard(game, choiceList(game, { selected: bet.choice, pick: (choice) => ui.setBet({ choice }) })),
        h('div', { className: 'row' }, [1, 2, 3].map((stake) =>
          h('button', { className: bet.stake === stake ? 'selected' : '', onclick: () => ui.setBet({ stake }) },
            h('strong', {}, `Mise ${stake}`),
            h('div', { className: 'soft' }, stake > 1 ? `+${stake} ou −${stake - 1}` : '+1 ou 0')))),
        h('button', {
          className: 'primary',
          disabled: bet.choice === null,
          onclick: () => ui.send({ type: 'guess', pawn: mine.id, choice: bet.choice, stake: bet.stake }),
        }, 'Parier'),
      ];
    });
  },

  reveal(game, ui) {
    const { correct, moves, bonus } = game.result;
    const pawn = game.pawns[game.turn];
    const name = game.pawns[0].name;
    const verdict = game.mode === 'mind'
      ? (correct ? `${name} a juste` : `${name} s’est trompé`)
      : (correct ? 'Bonne réponse' : 'Raté');
    const summary = game.mode === 'solo'
      ? `${signed(moves[0].delta)} case${Math.abs(moves[0].delta) > 1 ? 's' : ''}`
      : moves.map(({ id, delta }) => `${game.pawns[id].name} ${signed(delta)}`).join(' · ');
    const mine = ui.controls(game.turn);
    const crossing = {
      step: `Passerelle : encore ${BRIDGE_QUESTIONS - (game.bridge?.done || 0)}`,
      won: 'Passerelle franchie',
      lost: 'Passerelle manquée',
    }[game.result.bridge];
    return [
      questionCard(game, choiceList(game), game.question.note && h('p', { className: 'soft' }, game.question.note)),
      h('section', { className: 'card center' },
        h('p', { className: `verdict ${correct ? 'good' : 'bad'}` }, verdict),
        h('p', {}, crossing || summary),
        bonus
          ? [
            h('h2', {}, 'Série de 3 : ton bonus'),
            h('div', { className: 'row' },
              h('button', { className: 'primary', disabled: !mine, onclick: () => ui.send({ type: 'bonus', kind: 'cells' }) }, `+${BONUS_CELLS} cases`),
              Object.entries(JOKERS).filter(([kind]) => !pawn.jokers[kind]).map(([kind, label]) =>
                h('button', { disabled: !mine, onclick: () => ui.send({ type: 'bonus', kind }) }, `Reprendre « ${label} »`))),
            !mine && ui.takeOver(game.turn),
          ]
          : h('button', { className: 'primary', onclick: () => ui.send({ type: 'next' }) }, 'Continuer')),
    ];
  },

  over(game, ui) {
    const names = game.winners.map((id) => game.pawns[id]).sort((a, b) => b.pos - a.pos).map((p) => p.name);
    let title = names.length ? `Victoire : ${names.join(' et ')}` : 'Pellicule terminée';
    if (game.mode === 'solo' && names.length) title = 'Gagné !';
    return h('section', { className: 'card center' },
      h('p', { className: 'verdict' }, title),
      game.mode === 'solo' && h('p', { className: 'soft' },
        names.length ? `Poses restantes : ${game.poses}` : `Case ${game.pawns[0].pos} sur ${game.size}`),
      ui.replay && h('button', { className: 'primary', onclick: ui.replay }, 'Rejouer'));
  },
};

export function gameView(game, ui) {
  return [
    h('header', { className: 'bar' },
      ui.quit ? h('button', { className: 'quiet', onclick: ui.quit }, '‹ Accueil') : h('span', { className: 'soft' }, ui.identity),
      h('span', { className: 'tools' },
        game.poses !== null && h('span', { className: 'film', title: 'Poses restantes' }, `${game.poses} poses`),
        helpButton(game.mode))),
    board(game),
    game.mode !== 'solo' && scores(game),
    phases[game.phase](game, ui),
  ];
}
