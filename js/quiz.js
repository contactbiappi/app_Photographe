// Règles du quiz : les mêmes questions pour tous, le maître du jeu les fait avancer. Sans accès au DOM.
import { shuffled } from './engine.js';

export const DURATION = 30000;

export const createQuiz = () => ({ phase: 'lobby', players: [], used: [], number: 0, question: null, deadline: 0 });

export function addPlayer(quiz, name) {
  const player = { id: quiz.players.length, name, score: 0, choice: null };
  quiz.players.push(player);
  return player;
}

export function nextQuestion(quiz, bank, rng = Math.random, now = Date.now()) {
  if (quiz.phase === 'question' || !bank.length) return false;
  let fresh = bank.filter((q) => !quiz.used.includes(q.id));
  if (!fresh.length) {
    quiz.used = [];
    fresh = bank;
  }
  const source = fresh[Math.floor(rng() * fresh.length)];
  quiz.used.push(source.id);
  quiz.question = shuffled(source, rng);
  quiz.number += 1;
  quiz.deadline = now + DURATION;
  quiz.phase = 'question';
  for (const player of quiz.players) player.choice = null;
  return true;
}

// Une réponse validée ne se change plus, et aucune n'est acceptée après le temps imparti.
export function submit(quiz, id, choice, now = Date.now()) {
  const player = quiz.players[id];
  if (quiz.phase !== 'question' || now > quiz.deadline || !player || player.choice !== null || ![0, 1, 2].includes(choice)) return false;
  player.choice = choice;
  return true;
}

// Les joueurs déconnectés ne font pas attendre les autres.
export function allAnswered(quiz, online) {
  return online.size > 0 && quiz.players.every((p) => p.choice !== null || !online.has(p.id));
}

export function reveal(quiz) {
  if (quiz.phase !== 'question') return false;
  for (const player of quiz.players) if (player.choice === quiz.question.answer) player.score += 1;
  quiz.phase = 'reveal';
  return true;
}

export function finish(quiz) {
  if (quiz.phase !== 'reveal') return false;
  quiz.phase = 'over';
  return true;
}

// Nouvelle partie avec les mêmes joueurs, sans revoir les questions déjà posées.
export function restart(quiz) {
  if (quiz.phase !== 'over') return false;
  quiz.phase = 'lobby';
  quiz.number = 0;
  for (const player of quiz.players) player.score = 0;
  return true;
}

// Ce que reçoivent les téléphones : ni la bonne réponse ni les choix des autres avant la révélation.
export function publicView(quiz, online, now = Date.now()) {
  const revealed = quiz.phase === 'reveal' || quiz.phase === 'over';
  const { question } = quiz;
  return {
    phase: quiz.phase,
    number: quiz.number,
    remaining: quiz.phase === 'question' ? Math.max(0, quiz.deadline - now) : 0,
    question: question && {
      theme: question.theme,
      text: question.text,
      choices: question.choices,
      answer: revealed ? question.answer : null,
      note: revealed ? question.note : '',
      // Le crédit d'une photo peut nommer la réponse : il attend la révélation.
      image: question.image && { url: question.image.url, credit: revealed ? `${question.image.credit} · ${question.image.licence}` : '' },
    },
    players: quiz.players.map((p) => ({
      id: p.id,
      name: p.name,
      score: p.score,
      online: online.has(p.id),
      answered: p.choice !== null,
      choice: revealed ? p.choice : null,
    })),
  };
}
