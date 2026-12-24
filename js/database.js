// Les cartes du jeu sont dans data/cartes.enc.json, chiffrées : le dépôt public ne montre ni questions ni réponses.
// La phrase secrète n'est écrite nulle part dans le code.

const FILE = 'data/cartes.enc.json';
const PHRASE_KEY = 'qpp.phrase';

// Les cinq thèmes de la boîte. Une ligne ajoutée ici ouvre une autre catégorie du fichier.
const CATEGORIES = {
  histoire: 'Histoire',
  celebres: 'Photographes',
  materiel: 'Matériel',
  profession: 'Profession',
  univers: 'Univers',
};

export let themes = [];
export let questions = [];

const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export async function decrypt(payload, phrase) {
  const secret = new TextEncoder().encode(phrase.normalize('NFC').trim().toLowerCase());
  const material = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: bytes(payload.sel), iterations: payload.iter },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(payload.iv) }, key, bytes(payload.donnees));
  return JSON.parse(new TextDecoder().decode(clear));
}

export function toQuestions(cards) {
  return cards
    .filter((card) => CATEGORIES[card.cat])
    .map((card) => ({
      id: card.id,
      theme: CATEGORIES[card.cat],
      text: card.q,
      choices: card.choix,
      answer: card.bonne,
      note: card.complement?.texte || '',
      image: card.image || null,
    }));
}

// Renvoie « ok », « wrong » (phrase refusée) ou « network » (fichier inaccessible).
export async function unlock(phrase) {
  let payload;
  try {
    const response = await fetch(FILE, { cache: 'no-cache' });
    if (!response.ok) return 'network';
    payload = await response.json();
  } catch {
    return 'network';
  }
  try {
    questions = toQuestions((await decrypt(payload, phrase)).questions);
  } catch {
    return 'wrong';
  }
  themes = Object.values(CATEGORIES).filter((theme) => questions.some((q) => q.theme === theme));
  localStorage.setItem(PHRASE_KEY, phrase);
  return 'ok';
}

// Un appareil déjà déverrouillé ne redemande pas la phrase.
export async function unlockStored() {
  const phrase = localStorage.getItem(PHRASE_KEY);
  return phrase ? unlock(phrase) : 'locked';
}
