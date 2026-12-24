// Écrans du quiz, identiques pour le maître du jeu et les autres joueurs.
import { h } from './dom.js';
import { DURATION } from './quiz.js';
import { helpButton, choiceList, questionCard } from './ui.js';

const ranking = (players) => [...players].sort((a, b) => b.score - a.score);

function scoreList(players, mark) {
  return h('ol', { className: 'ranking' }, ranking(players).map((player) =>
    h('li', { className: player.online ? '' : 'offline' },
      h('span', {}, mark?.(player), player.name),
      h('strong', {}, String(player.score)))));
}

// La barre et les secondes sont mises à jour sans redessiner l'écran (voir tick dans app.js).
const countdown = () =>
  h('div', { className: 'countdown' }, h('div', { className: 'track' }, h('i', { id: 'time-bar' })), h('strong', { id: 'time-left' }));

export function tick(end) {
  const left = Math.max(0, end - Date.now());
  const bar = document.getElementById('time-bar');
  if (!bar) return;
  bar.style.width = `${(100 * left) / DURATION}%`;
  document.getElementById('time-left').textContent = `${Math.ceil(left / 1000)} s`;
}

const phases = {
  question(view, ui) {
    const me = view.players[ui.me];
    const sent = me.answered;
    const waiting = view.players.filter((p) => p.online && !p.answered).length;
    return [
      countdown(),
      questionCard(view.question, choiceList(view.question, { selected: ui.pick, pick: sent ? null : ui.setPick })),
      sent
        ? h('p', { className: 'soft center' }, waiting ? `Réponse envoyée. En attente de ${waiting} joueur${waiting > 1 ? 's' : ''}.` : 'Réponse envoyée')
        : h('button', { className: 'primary', disabled: ui.pick === null, onclick: ui.validate }, 'Valider'),
    ];
  },

  reveal(view, ui) {
    const { answer } = view.question;
    const winners = view.players.filter((p) => p.choice === answer).map((p) => p.name);
    const mine = view.players[ui.me].choice;
    return [
      questionCard(view.question, choiceList(view.question, { answered: mine })),
      h('section', { className: 'card center' },
        h('p', { className: `verdict ${winners.length ? 'good' : 'bad'}` }, winners.length ? `✓ ${winners.join(', ')}` : 'Personne n’a trouvé'),
        scoreList(view.players, (p) => (p.choice === answer ? '✓ ' : '✗ ')),
        ui.next
          ? h('div', { className: 'row' },
            h('button', { className: 'primary', onclick: ui.next }, 'Question suivante'),
            h('button', { onclick: ui.finish }, 'Terminer'))
          : h('p', { className: 'soft' }, 'Le maître du jeu lance la suite'),
        view.question.note && h('p', { className: 'soft' }, view.question.note)),
    ];
  },

  over(view, ui) {
    const best = ranking(view.players)[0].score;
    const winners = view.players.filter((p) => p.score === best).map((p) => p.name);
    return h('section', { className: 'card center' },
      h('p', { className: 'verdict' }, view.players.length > 1 ? `🏆 ${winners.join(', ')}` : `${best} sur ${view.number}`),
      h('p', { className: 'soft' }, `${view.number} question${view.number > 1 ? 's' : ''}`),
      scoreList(view.players),
      ui.replay && h('button', { className: 'primary', onclick: ui.replay }, 'Rejouer'));
  },
};

export function quizView(view, ui) {
  return [
    h('header', { className: 'bar' },
      h('button', { className: 'quiet', onclick: ui.quit }, '‹ Accueil'),
      h('span', { className: 'counter' }, `Question ${view.number} · ${view.players[ui.me].score} pt${view.players[ui.me].score > 1 ? 's' : ''}`),
      helpButton('quiz')),
    phases[view.phase](view, ui),
  ];
}
