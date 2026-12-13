/* Vocabulary — spaced-repetition flashcards + multiple-choice drill */
import { el, shuffle, pick, toast, pct, LETTERS, dayKey } from '../util.js';
import * as store from '../store.js';
import { getBank, DIFFS, DIFF_HE, DIFF_CLS, posHe } from '../bank.js';
import { reviewWord, previewReview, dueWords, vocabStats, GRADES } from '../engine.js';
import { refreshStreak, onLeave } from '../main.js';
import { face, onAnswer, verdict } from '../snir.js';

/** Deterministic pick so the "word of the day" is stable for the whole day. */
function wordOfDay(words) {
  const k = dayKey();
  let h = 0;
  for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0;
  return words[h % words.length];
}

/** Coloured easy / medium / hard chip for a word. */
export const diffChip = (w, prefix = '') => el('span', { class: `chip ${DIFF_CLS[w.diff]}`, text: prefix + DIFF_HE[w.diff] });

/** Link inside the vocab route that keeps the chosen difficulty tier. */
function vocabHref(mode, diff) {
  const p = new URLSearchParams();
  if (mode) p.set('mode', mode);
  if (diff) p.set('diff', diff);
  const qs = p.toString();
  return `#/vocab${qs ? `?${qs}` : ''}`;
}

export default async function vocab(params) {
  const all = getBank().vocab;
  const diff = DIFFS.includes(params.diff) ? params.diff : null;
  const words = diff ? all.filter((w) => w.diff === diff) : all;
  if (params.mode === 'quiz' && params.from === 'mistakes') return mistakesQuiz(all);
  if (params.mode === 'cards') return cards(words, diff);
  if (params.mode === 'quiz') return quiz(words, diff);
  return menu(all, diff);
}

/** Multiple-choice round over the words in the mistake journal (wrong options come from all words). */
function mistakesQuiz(all) {
  const ids = new Set(store.get().vocabMistakes.map((m) => m.id));
  const words = all.filter((w) => ids.has(w.id));
  if (!words.length) {
    return el('div', { class: 'empty' },
      el('div', { class: 'big', text: '🧼' }),
      el('h2', { text: 'אין מילים ביומן הטעויות' }),
      el('a', { class: 'btn primary mt', href: '#/mistakes' }, 'חזרה ליומן'));
  }
  return quiz(words, null, { distractors: all, back: '#/mistakes?section=vocab' });
}

const journalNote = (n) => el('p', { class: 'mute2 mt' },
  `${n === 1 ? 'מילה אחת שטעית בה נשמרה' : `${n} מילים שטעית בהן נשמרו`} ב`,
  el('a', { href: '#/mistakes?section=vocab', style: 'color:var(--brand-2);font-weight:700' }, 'יומן הטעויות'), '.');

function menu(all, diff) {
  const words = diff ? all.filter((w) => w.diff === diff) : all;
  const st = vocabStats(words);
  const wod = wordOfDay(all);
  const wrap = el('div');

  wrap.append(el('h1', { text: '🧠 אוצר מילים' }),
    el('p', { class: 'muted', text: 'חזרה מרווחת (Spaced Repetition): כל מילה חוזרת בדיוק ברגע שאתה עומד לשכוח אותה.' }));

  wrap.append(el('section', { class: 'card' },
    el('div', { class: 'between' },
      el('h3', { text: 'המילה של היום' }),
      diffChip(wod)),
    el('div', { class: 'vcard', style: 'min-height:auto;padding:1rem 0' },
      el('div', { class: 'vword', text: wod.w }),
      el('div', { class: 'vpos', text: posHe(wod.pos) }),
      el('div', { class: 'vheb', text: wod.he }),
      wod.ex ? el('div', { class: 'vex', text: `“${wod.ex}”` }) : null),
  ));

  /* difficulty tier picker — filters the stats, flashcards and quiz below */
  const picker = el('div', { class: 'row', role: 'group', 'aria-label': 'רמת קושי' });
  for (const d of [null, ...DIFFS]) {
    const n = d ? all.filter((w) => w.diff === d).length : all.length;
    picker.append(el('a', {
      class: `btn sm${d === diff ? ' primary' : ''}`, href: vocabHref(null, d),
      'aria-current': d === diff ? 'true' : null,
    }, `${d ? DIFF_HE[d] : 'כל המילים'} · ${n}`));
  }
  wrap.append(el('h2', { class: 'mt2', text: 'רמת קושי' }), picker);

  wrap.append(el('div', { class: 'grid g3 mt' },
    stat(st.due, 'מילים לחזרה היום'),
    stat(st.learning, 'בלמידה'),
    stat(st.known, 'נרכשו'),
    stat(st.total, diff ? `מילים ברמה ${DIFF_HE[diff]}` : 'סך המאגר'),
  ));

  wrap.append(el('div', { class: 'grid g2 mt' },
    el('section', { class: 'card' },
      el('h3', { text: '🗂️ כרטיסיות' }),
      el('p', { class: 'mute2', text: 'רואה מילה באנגלית, מנסה להיזכר בפירוש, חושף את התרגום ומסמן כמה טוב זכרת. לפי זה נקבע מתי המילה תחזור אליך.' }),
      el('a', { class: 'btn primary block', href: vocabHref('cards', diff) }, st.due ? `חזרה על ${st.due} מילים` : 'למד מילים חדשות')),
    el('section', { class: 'card' },
      el('h3', { text: '✅ תרגול אמריקאי' }),
      el('p', { class: 'mute2', text: 'בחירה מתוך ארבע — בדיוק כמו שהמילים מופיעות בשאלות השלמת המשפטים.' }),
      el('a', { class: 'btn block', href: vocabHref('quiz', diff) }, 'התחל תרגול')),
  ));

  /* progress per difficulty tier */
  const v = store.get().vocab;
  const list = el('div', { class: 'list' });
  for (const d of DIFFS) {
    const group = all.filter((w) => w.diff === d);
    if (!group.length) continue;
    const known = group.filter((w) => v[w.id]?.interval >= 21).length;
    list.append(el('div', { class: 'item' },
      el('div', { class: 'ti' }, el('b', null, diffChip({ diff: d })), el('small', { text: `${group.length} מילים` })),
      el('div', { style: 'min-width:120px' },
        el('div', { class: 'bar' }, el('i', { style: `width:${pct(known, group.length)}%` })),
        el('small', { class: 'mute2', text: `${known} נרכשו` })),
    ));
  }
  wrap.append(el('h2', { class: 'mt2', text: 'התקדמות לפי רמת קושי' }), list);
  return wrap;
}

const stat = (n, label) => el('div', { class: 'stat' }, el('b', { text: n }), el('span', { text: label }));

/* ---------------- flashcards ---------------- */

/** "When will this word come back", in Hebrew, for an interval in days (0 = later this round). */
function whenHe(days) {
  if (days <= 0) return 'שוב בסבב הזה';
  if (days === 1) return 'מחר';
  if (days === 2) return 'בעוד יומיים';
  if (days === 7) return 'בעוד שבוע';
  if (days === 14) return 'בעוד שבועיים';
  if (days < 30) return `בעוד ${days} ימים`;
  const m = Math.round(days / 30);
  if (m >= 12) return 'בעוד שנה';
  return m === 1 ? 'בעוד חודש' : m === 2 ? 'בעוד חודשיים' : `בעוד ${m} חודשים`;
}

/**
 * The four self-assessment answers. They describe how well *you* remembered —
 * deliberately not worded "easy / hard", which are the words' difficulty tiers.
 */
const RECALL = [
  { g: 'again', label: 'לא זכרתי', icon: '✗' },
  { g: 'hard', label: 'זכרתי בקושי', icon: '~' },
  { g: 'good', label: 'זכרתי', icon: '✓' },
  { g: 'easy', label: 'זכרתי מיד', icon: '⚡' },
];

const step = (n, text) => el('div', { class: 'fc-step' }, el('b', { text: n }), `שלב ${n} מתוך 2 · ${text}`);

function cards(words, diff) {
  const queue = dueWords(words, 25);
  const wrap = el('div');
  if (!queue.length) {
    return el('div', { class: 'empty' },
      face('ferry', { size: 96 }),
      el('h2', { text: diff ? `אין מילים ברמה ${DIFF_HE[diff]} לחזרה כרגע` : 'אין מילים לחזרה כרגע' }),
      el('p', { text: 'חזור מאוחר יותר — או התחל תרגול אמריקאי.' }),
      el('a', { class: 'btn primary mt', href: vocabHref('quiz', diff) }, 'תרגול אמריקאי'));
  }

  let i = 0, revealed = false;
  const roundStart = Date.now();
  const missed = new Set();
  const tally = { again: 0, hard: 0, good: 0, easy: 0 };
  const host = el('div');
  const bar = el('div', { class: 'simbar' });
  wrap.append(bar, host);

  function draw() {
    if (i >= queue.length) return finish();
    const w = queue[i];
    bar.replaceChildren(
      el('div', { class: 'row' },
        el('span', { class: 'chip brand', text: `כרטיס ${i + 1} מתוך ${queue.length}` }),
        diffChip(w, 'רמת המילה: '),
        el('a', { class: 'btn sm ghost', href: vocabHref(null, diff) }, 'יציאה')),
      el('div', { class: 'bar' }, el('i', { style: `width:${pct(i, queue.length)}%` })));

    const card = el('section', { class: 'card qwrap' });
    if (!revealed) {
      card.append(
        step(1, 'נסה להיזכר'),
        el('div', { class: 'vcard' },
          el('div', { class: 'vword', text: w.w }),
          el('div', { class: 'vpos', text: posHe(w.pos) }),
          el('p', { class: 'muted', style: 'margin:.6rem 0 0', text: 'מה פירוש המילה? נסה להיזכר בראש, ואז חשוף את התרגום.' })),
        el('button', { class: 'btn primary block', onclick: reveal }, 'הצג תרגום'),
        el('p', { class: 'kbd-hint' }, 'מקלדת: ', el('kbd', { text: 'רווח' }), ' להצגת התרגום'));
    } else {
      const details = el('dl', { class: 'fc-detail' });
      if (w.ex) details.append(el('div', null, el('dt', { text: 'משפט לדוגמה' }), el('dd', { class: 'vex' }, '“', ...highlight(w.ex, w.w), '”')));
      if (w.syn) details.append(el('div', null, el('dt', { text: 'מילים נרדפות' }), el('dd', { class: 'fc-syn', text: w.syn })));

      const grid = el('div', { class: 'recall' });
      RECALL.forEach((r, k) => {
        const next = previewReview(w.id, GRADES[r.g]);
        grid.append(el('button', { class: `rbtn ${r.g}`, type: 'button', onclick: () => grade(w, r.g) },
          el('b', null, el('span', { class: 'ric', 'aria-hidden': 'true', text: r.icon }), r.label),
          el('small', { text: `תחזור ${whenHe(next.interval)}` }),
          el('kbd', { 'aria-hidden': 'true', text: String(k + 1) })));
      });

      card.append(
        step(2, 'סמן כמה טוב זכרת'),
        el('div', { class: 'vcard fc-back' },
          el('div', { class: 'vword', text: w.w }),
          el('div', { class: 'vpos', text: posHe(w.pos) }),
          el('div', { class: 'vheb', text: w.he })),
        details.childElementCount ? details : null,
        el('h3', { class: 'fc-ask', text: 'כמה טוב זכרת את הפירוש?' }),
        el('p', { class: 'mute2', text: 'התשובה שלך קובעת מתי המילה תחזור אליך לחזרה — ככל שזכרת טוב יותר, היא תחזור מאוחר יותר. זה לא דירוג של רמת הקושי של המילה.' }),
        grid,
        el('p', { class: 'kbd-hint' }, 'מקלדת: ', el('kbd', { text: '1' }), '–', el('kbd', { text: '4' }), ' לבחירה'));
    }
    host.replaceChildren(card);
  }

  function reveal() { revealed = true; draw(); }

  function grade(w, g) {
    const card = reviewWord(w.id, GRADES[g]);
    store.recordVocab(w.id, g !== 'again', { mode: 'cards', roundStart });
    onAnswer(g !== 'again');
    if (g === 'again') missed.add(w.id);
    tally[g] += 1;
    if (g === 'again') queue.push(w); // forgotten words come back at the end of this round
    toast(g === 'again' ? 'המילה תחזור שוב בסבב הזה' : `המילה תחזור ${whenHe(card.interval)}`);
    i += 1; revealed = false; draw();
  }

  function finish() {
    document.removeEventListener('keydown', keys);
    store.touchDay(0, 0, 0);
    const done = Object.values(tally).reduce((a, b) => a + b, 0);
    const list = el('div', { class: 'recall-sum' });
    for (const r of RECALL) {
      list.append(el('div', { class: `rbtn ${r.g}`, style: 'cursor:default' },
        el('b', { text: String(tally[r.g]) }), el('small', { text: r.label })));
    }
    wrap.replaceChildren(el('section', { class: 'card qwrap center' },
      verdict(pct(done - tally.again, done)),
      el('h2', { text: `סיימת את הסבב · ${done} חזרות` }),
      list,
      el('p', { class: 'mute2 mt', text: 'מילים שלא זכרת חזרו אליך שוב בסוף הסבב. כל השאר יחזרו לפי מה שסימנת.' }),
      missed.size ? journalNote(missed.size) : null,
      el('div', { class: 'row mt', style: 'justify-content:center' },
        el('a', { class: 'btn primary', href: vocabHref(null, diff) }, 'חזרה לאוצר מילים'),
        el('a', { class: 'btn', href: vocabHref('quiz', diff) }, 'תרגול אמריקאי'))));
  }

  function keys(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input,textarea,select')) return;
    if (!revealed && (e.key === ' ' || e.key === 'Enter') && !e.target.closest('button,a')) {
      e.preventDefault(); reveal(); return;
    }
    const n = Number(e.key);
    if (revealed && n >= 1 && n <= 4) { e.preventDefault(); grade(queue[i], RECALL[n - 1].g); }
  }
  document.addEventListener('keydown', keys);
  onLeave(() => document.removeEventListener('keydown', keys));

  draw();
  return wrap;
}

/* ---------------- example sentences for the answer options ---------------- */

/** Split an example sentence so the (possibly inflected) target word is wrapped in <mark>. */
export function highlight(sentence, word) {
  const lower = word.toLowerCase();
  const stem = lower.replace(/(e|y)$/, '');
  const base = (stem.length >= 3 ? stem : lower).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = sentence.match(new RegExp(`\\b${base}[a-z]*`, 'i'));
  if (!m) return [sentence];
  return [sentence.slice(0, m.index), el('mark', { text: m[0] }), sentence.slice(m.index + m[0].length)];
}

/** One row per option: letter, word, gloss and its example sentence. */
function examplesPanel(choices, answer, picked) {
  const list = el('div', { class: 'exlist', role: 'region', 'aria-label': 'משפטים לדוגמה' });
  choices.forEach((c, k) => {
    const state = k === answer ? 'correct' : k === picked ? 'wrong' : '';
    list.append(el('div', { class: `exitem ${state}` },
      el('div', { class: 'exhead' },
        el('span', { class: 'lt', text: LETTERS[k] }),
        el('span', { class: 'exw', text: c.w }),
        el('span', { class: 'vpos', text: posHe(c.pos) }),
        el('span', { class: 'exhe', text: c.he }),
        diffChip(c)),
      el('div', { class: 'vex' }, '“', ...highlight(c.ex, c.w), '”')));
  });
  return list;
}

/* ---------------- multiple-choice drill ---------------- */
function quiz(words, diff, { distractors = words, back = vocabHref(null, diff) } = {}) {
  const wrap = el('div');
  const pool = shuffle(words).slice(0, 20);
  const roundStart = Date.now();
  const missed = new Set();
  let i = 0, correct = 0, locked = false;
  let showEx = false; // once opened, examples stay open for the rest of the round
  const host = el('div');
  const bar = el('div', { class: 'simbar' });
  wrap.append(bar, host);

  function draw() {
    if (i >= pool.length) {
      store.touchDay(0, 0, 0);
      wrap.replaceChildren(el('section', { class: 'card qwrap center' },
        el('h2', { text: 'סיימת' }),
        el('div', { class: 'ring', style: `--v:${pct(correct, pool.length)}` },
          el('div', null, el('b', { text: pct(correct, pool.length) + '%' }), el('span', { text: 'דיוק' }))),
        el('p', { class: 'muted', style: 'margin-top:.8rem', text: `${correct}/${pool.length}` }),
        verdict(pct(correct, pool.length)),
        missed.size ? journalNote(missed.size) : null,
        el('div', { class: 'row mt', style: 'justify-content:center' },
          el('button', { class: 'btn primary', onclick: () => location.reload() }, 'סבב נוסף'),
          el('a', { class: 'btn', href: back }, 'חזרה'))));
      return;
    }
    const w = pool[i];
    const toEnglish = Math.random() < 0.5;
    const others = shuffle(distractors.filter((x) => x.id !== w.id && x.pos === w.pos && x.he !== w.he)).slice(0, 3);
    const fill = others.length === 3 ? others : [...others, ...shuffle(distractors.filter((x) => x.id !== w.id && x.he !== w.he && !others.includes(x))).slice(0, 3 - others.length)];
    const choices = shuffle([w, ...fill]);
    const answer = choices.indexOf(w);
    locked = false;

    bar.replaceChildren(
      el('span', { class: 'chip brand', text: `${i + 1}/${pool.length}` }),
      el('span', { class: 'chip', text: `${correct} נכונות` }),
      diffChip(w),
      el('a', { class: 'btn sm ghost', href: back }, 'יציאה'));

    const card = el('section', { class: 'card qwrap' },
      el('h3', { style: toEnglish ? '' : 'direction:ltr;text-align:left', text: toEnglish ? w.he : w.w }),
      el('p', { class: 'mute2', text: toEnglish ? 'איזו מילה באנגלית מתאימה?' : 'מה התרגום?' }));

    const list = el('ul', { class: 'opts' });
    choices.forEach((c, idx) => {
      const btn = el('button', {
        class: 'opt', type: 'button',
        onclick: () => {
          if (locked) return;
          locked = true;
          const ok = idx === answer;
          if (ok) correct += 1;
          reviewWord(w.id, ok ? GRADES.good : GRADES.again);
          store.recordVocab(w.id, ok, { mode: 'quiz', chosen: c.id, toEnglish, roundStart });
          if (!ok) missed.add(w.id);
          onAnswer(ok);
          store.touchDay(1, ok ? 1 : 0, 0);
          refreshStreak();
          [...list.children].forEach((li, k) => {
            const b = li.firstChild;
            b.disabled = true;
            if (k === answer) b.classList.add('correct');
            else if (k === idx) b.classList.add('wrong');
          });
          const exPanel = examplesPanel(choices, answer, idx);
          exPanel.hidden = !showEx;
          const exLabel = () => (showEx ? '🙈 הסתר משפטים' : '📖 הצג משפט עם כל מילה מהאפשרויות');
          const exBtn = el('button', {
            class: 'btn block mt', type: 'button', 'aria-expanded': String(showEx),
            onclick: () => {
              showEx = !showEx;
              exPanel.hidden = !showEx;
              exBtn.setAttribute('aria-expanded', String(showEx));
              exBtn.textContent = exLabel();
            },
          }, exLabel());
          card.append(el('button', {
            class: 'btn primary block mt', onclick: () => { i += 1; draw(); },
          }, 'הבאה ←'), exBtn, exPanel);
        },
      },
        el('span', { class: 'lt', text: LETTERS[idx] }),
        el('span', { class: 'tx', style: toEnglish ? '' : 'direction:rtl', text: toEnglish ? c.w : c.he }));
      list.append(el('li', null, btn));
    });
    card.append(list);
    host.replaceChildren(card);
  }

  draw();
  return wrap;
}
