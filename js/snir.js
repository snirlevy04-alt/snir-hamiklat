/* שניר מלך המקלט — the king's face around the app: logo, answer reactions, peek-a-boo, verdicts.
   Faces are circular crops in img/snir/ (one per photo). All of this is decoration: hidden from
   screen readers, never blocks a tap (except the peeking face, which is meant to be tapped). */
import { el, pick } from './util.js';
import * as store from './store.js';

const HAPPY = ['campfire', 'lisbon', 'coffee', 'tank', 'lounger', 'night', 'cave', 'ferry'];
export const faceSrc = (name) => `img/snir/${name}.webp`;

export const CROWN_SVG = '<svg viewBox="-5 -5 110 70" aria-hidden="true">'
  + '<path d="M4 58 0 12l27 22L50 0l23 34 27-22-4 46Z" fill="#f7c531" stroke="#8a5a00" stroke-width="4" stroke-linejoin="round"/>'
  + '<circle cx="50" cy="44" r="6" fill="#e5384f"/><circle cx="25" cy="47" r="6" fill="#3a86ff"/><circle cx="75" cy="47" r="6" fill="#3a86ff"/>'
  + '<g fill="#ffe680" stroke="#8a5a00" stroke-width="3"><circle cx="0" cy="12" r="6"/><circle cx="50" cy="0" r="6"/><circle cx="100" cy="12" r="6"/></g></svg>';

/** Round face, optionally crowned. */
export function face(name = pick(HAPPY), { size = 48, crown = false, cls = '' } = {}) {
  const n = el('span', { class: `snir ${cls}`.trim(), style: `--s:${size}px`, 'aria-hidden': 'true' },
    el('img', { src: faceSrc(name), alt: '', width: size, height: size, decoding: 'async', draggable: 'false' }));
  if (crown) n.append(el('span', { class: 'snir-crown', html: CROWN_SVG }));
  return n;
}

const LINES = {
  // Short on purpose: one shows after every answer, in the corner of the header.
  right: [
    'מלך! 👑', 'יפה!', 'בול!', 'שניר מאשר ✅', 'ראוי לכתר 👑', 'ככה עונים', 'תותח 🔥',
    'אלוף', 'נקי!', 'המקלט גאה 💪', 'וואלה יפה', 'כמו מלך',
  ],
  wrong: [
    'אחי... 😜', 'קורה 🤷', 'לא נורא', 'המלך ראה 👀', 'פעם הבאה', 'נרשם ביומן 📒',
    'אופס', 'חבל 😬', 'הכתר מתנדנד',
  ],
  peek: [
    'מה אתה מסתכל? תתרגל!', 'עוד 10 שאלות ואני משחרר אותך', 'מלך האנגלית של המזרח התיכון, נעים מאוד 👑',
    'שמעתי שמישהו פה עוד לא עשה את המילים של היום...', 'בלי לגלול סתם. שאלות!', 'קפה? יש. תרגול? עכשיו.',
    'אני רק בודק שאתה לומד', 'ששש... אני לא פה 🤫',
  ],
};

/* ---------- reactions to answers (practice, vocabulary quiz, flashcards) ---------- */
let streak = 0;
let popTimer, removeTimer;

/** Call after every answer: the king drops into the corner of the header bar for a moment.
    It never covers the question, the options or the next button, ignores taps and never takes
    focus, and the next answer simply replaces it — so it cannot slow anyone down. */
export function onAnswer(ok) {
  streak = ok ? streak + 1 : 0;
  if (!store.get().settings.snirReacts) return;
  const text = ok && streak >= 3 && streak % 3 === 0 ? `${streak} ברצף! 👑` : pick(LINES[ok ? 'right' : 'wrong']);
  pop(ok, text);
}

function pop(ok, text) {
  document.querySelector('.snir-pop')?.remove();
  clearTimeout(popTimer); clearTimeout(removeTimer);
  const node = el('div', { class: `snir-pop ${ok ? 'ok' : 'bad'}`, 'aria-hidden': 'true' },
    face(ok ? pick(HAPPY) : 'tongue', { size: 38, crown: ok }),
    el('span', { class: 'snir-bubble', text }));
  document.body.append(node);
  requestAnimationFrame(() => requestAnimationFrame(() => node.classList.add('in')));
  popTimer = setTimeout(() => { node.classList.remove('in'); removeTimer = setTimeout(() => node.remove(), 300); }, 1600);
}

/* ---------- peek-a-boo from the edge of the screen ---------- */
let peekTimer = null;

export function startPeeks() {
  clearTimeout(peekTimer);
  const next = (ms) => { peekTimer = setTimeout(() => { peek(); next(40000 + Math.random() * 50000); }, ms); };
  next(15000 + Math.random() * 15000);
}

export function peek() {
  // Never during an exam simulation, in a background tab, or twice at once.
  if (!store.get().settings.snirPeeks || document.hidden || /mode=sim/.test(location.hash) || document.querySelector('.snir-peek')) return;
  const side = Math.random() < 0.5 ? 'left' : 'right';
  const top = Math.round(22 + Math.random() * 46);
  let stay, bubble;
  const hide = () => {
    btn.classList.remove('in');
    bubble?.remove();
    setTimeout(() => btn.remove(), 500);
  };
  const btn = el('button', {
    class: `snir-peek ${side}`, type: 'button', style: `top:${top}%`, 'aria-label': 'שניר מציץ',
    onclick: () => {
      clearTimeout(stay);
      bubble?.remove();
      bubble = el('div', { class: `snir-peek-bubble ${side}`, style: `top:${top}%`, role: 'status', text: pick(LINES.peek) });
      document.body.append(bubble);
      stay = setTimeout(hide, 3800);
    },
  }, face(pick(HAPPY), { size: 76 }));
  document.body.append(btn);
  requestAnimationFrame(() => requestAnimationFrame(() => btn.classList.add('in')));
  stay = setTimeout(hide, 5500);
}

/* ---------- end-of-round verdict ---------- */
/** Face + one line for a result, from accuracy 0–100. */
export function verdict(accuracy) {
  const [name, crown, text] = accuracy >= 85 ? ['lounger', true, 'מלכותי! ככה עושים את זה 👑']
    : accuracy >= 60 ? ['cave', false, 'יפה מאוד. עוד קצת ואתה עולה על הכס']
      : ['tongue', false, 'נו... עוד סבב? גם המלך התחיל מאיפשהו'];
  return el('div', { class: 'snir-verdict' }, face(name, { size: 84, crown }), el('p', { class: 'snir-says', text }));
}
