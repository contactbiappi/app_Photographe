// La notice : une fiche par mode, ouverte depuis l'accueil et depuis chaque partie.
import { h } from './dom.js';
import { BONUS_CELLS, BOARD_SIZE, BRIDGE_QUESTIONS, STREAK_FOR_BONUS } from './engine.js';
import { DURATION } from './quiz.js';

const RULES = {
  solo: ['Solo', [
    ['But', [`Atteindre la case ${BOARD_SIZE} en un minimum de questions.`]],
    ['Avancer', [
      'Choisir un thème puis répondre.',
      'Bonnes réponses d’affilée dans le même thème : 1, 2 puis 3 cases.',
      'Erreur ou changement de thème : la série repart de zéro.',
    ]],
    [`Série de ${STREAK_FOR_BONUS}`, [`Au choix : ${BONUS_CELLS} cases ou un joker déjà utilisé. Le thème se ferme ensuite, sauf s’il est le dernier ouvert.`]],
    ['Échelles', [
      'Proposée dès que le pion atteint ou dépasse son pied. Une seule tentative par échelle.',
      `${BRIDGE_QUESTIONS} bonnes réponses de suite : le pion monte au sommet. Une erreur : il reste en place.`,
      'Les questions comptent dans le score. La série ne change pas. Le Trépied est sans effet.',
    ]],
    ['Jokers (un de chaque)', [
      'Trépied : activé avant de répondre, il conserve la série en cas d’erreur.',
      'Autre question : remplace la question par une autre du même thème.',
    ]],
  ]],
  quiz: ['Quiz', [
    ['Déroulé', [
      'Le maître du jeu crée la partie, invite par QR code et lance chaque question.',
      `Chacun choisit une réponse puis la valide, en ${DURATION / 1000} secondes.`,
      'La réponse s’affiche quand tous ont validé ou à la fin du temps.',
    ]],
    ['Points', ['1 point par bonne réponse. Une réponse non validée ne compte pas.']],
    ['Fin', ['Le maître du jeu touche « Terminer » quand il le souhaite.']],
  ]],
};

// Sans mode, la notice présente les deux.
export function openRules(mode) {
  const sheet = ([title, sections], open) => h('details', { open },
    h('summary', {}, title),
    sections.map(([heading, lines]) => [h('h3', {}, heading), h('ul', {}, lines.map((line) => h('li', {}, line)))]));
  const dialog = h('dialog', { className: 'rules', onclose: () => dialog.remove() },
    h('div', { className: 'bar' },
      h('h2', {}, 'Notice'),
      h('button', { className: 'quiet', ariaLabel: 'Fermer', onclick: () => dialog.close() }, '✕')),
    mode ? sheet(RULES[mode], true) : Object.values(RULES).map((rules) => sheet(rules, false)));
  document.body.append(dialog);
  dialog.showModal();
}
