// Liaison entre l'appareil de l'hôte et les téléphones, en WebRTC avec le serveur public de PeerJS.
// L'hôte garde la partie ; les téléphones reçoivent la vue publique et renvoient leurs actions.

const PREFIX = 'qpp-photo-';
const PEER_SCRIPT = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const QR_SCRIPT = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const loading = new Map();
function loadScript(src) {
  if (!loading.has(src)) {
    loading.set(src, new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = () => {
        loading.delete(src);
        script.remove();
        reject(new Error('Connexion Internet requise'));
      };
      document.head.append(script);
    }));
  }
  return loading.get(src);
}

export const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => ALPHABET[n % ALPHABET.length]).join('');

export async function qrDataUrl(text) {
  await loadScript(QR_SCRIPT);
  const qr = window.qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createDataURL(8, 16);
}

// ---------------------------------------------------------------- Hôte

export async function openRoom(code, { onMessage, onLeave, onStatus }) {
  await loadScript(PEER_SCRIPT);
  const links = new Set();
  const peer = new window.Peer(PREFIX + code);
  peer.on('connection', (link) => {
    link.on('open', () => links.add(link));
    link.on('data', (message) => onMessage(link, message));
    link.on('close', () => {
      links.delete(link);
      onLeave(link);
    });
  });
  peer.on('open', () => onStatus('ready'));
  peer.on('disconnected', () => !peer.destroyed && peer.reconnect());
  peer.on('error', (error) => onStatus(error.type));
  return {
    links,
    close: () => peer.destroy(),
  };
}

// ---------------------------------------------------------------- Téléphone

export async function joinRoom(code, { onOpen, onMessage, onLost }) {
  await loadScript(PEER_SCRIPT);
  const peer = new window.Peer();
  let link = null;
  let lost = false;
  let timer = null;
  const fail = () => {
    if (lost) return;
    lost = true;
    clearTimeout(timer);
    peer.destroy();
    onLost();
  };
  peer.on('open', () => {
    link = peer.connect(PREFIX + code, { reliable: true });
    link.on('open', () => {
      clearTimeout(timer);
      onOpen();
    });
    link.on('error', fail);
    link.on('data', onMessage);
    link.on('close', fail);
  });
  // Une coupure du serveur de mise en relation n'interrompt pas une liaison déjà ouverte.
  peer.on('error', () => !link?.open && fail());
  // Certains réseaux bloquent la liaison sans signaler d'erreur.
  timer = setTimeout(fail, 12000);
  return {
    send: (message) => link?.open && link.send(message),
    close: () => {
      lost = true;
      clearTimeout(timer);
      peer.destroy();
    },
  };
}
