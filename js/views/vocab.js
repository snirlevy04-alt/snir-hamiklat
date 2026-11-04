/* Vocabulary — spaced-repetition flashcards + multiple-choice drill */
import { el, shuffle, pick, toast, pct, LETTERS, dayKey } from '../util.js';
import * as store from '../store.js';
import { getBank, DIFFS, DIFF_HE, DIFF_CLS } from '../bank.js';
import { reviewWord, dueWords, vocabStats, GRADES } from '../engine.js';
import { refreshStreak } from '../main.js';

/** Deterministic pick so the "word of the day" is stable for the whole day. */
function wordOfDay(words) {
  const k = dayKey();
  let h = 0;
  for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0;
  return words[h % words.length];
}

/** Coloured easy / medium / hard chip for a word. */
const diffChip = (w) => el('span', { class: `chip ${DIFF_CLS[w.diff]}`, text: DIFF_HE[w.diff] });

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
  if (params.mode === 'cards') return cards(words, diff);
  if (params.mode === 'quiz') return quiz(words, diff);
  return menu(all, diff);
}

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
      el('div', { class: 'vpos', text: wod.pos }),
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
      el('p', { class: 'mute2', text: 'רואה מילה, נזכר בתרגום, ומדרג כמה היה קל. האלגוריתם קובע מתי לחזור עליה.' }),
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
function cards(words, diff) {
  const queue = dueWords(words, 25);
  const wrap = el('div');
  if (!queue.length) {
    return el('div', { class: 'empty' },
      el('div', { class: 'big', text: '✨' }),
      el('h2', { text: diff ? `אין מילים ברמה ${DIFF_HE[diff]} לחזרה כרגע` : 'אין מילים לחזרה כרגע' }),
      el('p', { text: 'חזור מאוחר יותר — או התחל תרגול אמריקאי.' }),
      el('a', { class: 'btn primary mt', href: vocabHref('quiz', diff) }, 'תרגול אמריקאי'));
  }

  let i = 0, revealed = false, done = 0;
  const host = el('div');
  const bar = el('div', { class: 'simbar' });
  wrap.append(bar, host);

  function draw() {
    if (i >= queue.length) {
      store.touchDay(0, 0, 0);
      wrap.replaceChildren(el('div', { class: 'empty' },
        el('div', { class: 'big', text: '🎉' }),
        el('h2', { text: `סיימת ${done} מילים` }),
        el('a', { class: 'btn primary mt', href: vocabHref(null, diff) }, 'חזרה לאוצר מילים')));
      return;
    }
    const w = queue[i];
    bar.replaceChildren(
      el('span', { class: 'chip brand', text: `${i + 1}/${queue.length}` }),
      diffChip(w),
      el('a', { class: 'btn sm ghost', href: vocabHref(null, diff) }, 'יציאה'));

    const card = el('section', { class: 'card qwrap' },
      el('div', { class: 'vcard' },
        el('div', { class: 'vword', text: w.w }),
        el('div', { class: 'vpos', text: w.pos }),
        revealed ? el('div', { class: 'vheb', text: w.he }) : el('div', { class: 'mute2', text: 'מה התרגום?' }),
        revealed && w.ex ? el('div', { class: 'vex', text: `“${w.ex}”` }) : null,
        revealed && w.syn ? el('div', { class: 'mute2', style: 'direction:ltr', text: `≈ ${w.syn}` }) : null,
      ));

    if (!revealed) {
      card.append(el('button', { class: 'btn primary block', onclick: () => { revealed = true; draw(); } }, 'גלה תשובה'));
    } else {
      const row = el('div', { class: 'grid', style: 'grid-template-columns:repeat(4,1fr);gap:.4rem' });
      const opts = [['again', 'שוב', 'danger'], ['hard', 'קשה', ''], ['good', 'טוב', ''], ['easy', 'קל', 'primary']];
      for (const [g, label, cls] of opts) {
        row.append(el('button', { class: `btn sm ${cls}`, onclick: () => grade(w, GRADES[g]) }, label));
      }
      card.append(row);
    }
    host.replaceChildren(card);
  }

  function grade(w, g) {
    const card = reviewWord(w.id, g);
    done += 1;
    if (g < 3) queue.push(w); // re-queue lapses at the end of the session
    toast(g < 3 ? 'נחזור אליה בהמשך' : `חזרה בעוד ${card.interval} ימים`);
    i += 1; revealed = false; draw();
  }

  draw();
  return wrap;
}

/* ---------------- example sentences for the answer options ---------------- */

/** Split an example sentence so the (possibly inflected) target word is wrapped in <mark>. */
function highlight(sentence, word) {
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
        el('span', { class: 'vpos', text: c.pos }),
        el('span', { class: 'exhe', text: c.he }),
        diffChip(c)),
      el('div', { class: 'vex' }, '“', ...highlight(c.ex, c.w), '”')));
  });
  return list;
}

/* ---------------- multiple-choice drill ---------------- */
function quiz(words, diff) {
  const wrap = el('div');
  const pool = shuffle(words).slice(0, 20);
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
        el('div', { class: 'row mt', style: 'justify-content:center' },
          el('button', { class: 'btn primary', onclick: () => location.reload() }, 'סבב נוסף'),
          el('a', { class: 'btn', href: vocabHref(null, diff) }, 'חזרה'))));
      return;
    }
    const w = pool[i];
    const toEnglish = Math.random() < 0.5;
    const others = shuffle(words.filter((x) => x.id !== w.id && x.pos === w.pos)).slice(0, 3);
    const fill = others.length === 3 ? others : [...others, ...shuffle(words.filter((x) => x.id !== w.id)).slice(0, 3 - others.length)];
    const choices = shuffle([w, ...fill]);
    const answer = choices.indexOf(w);
    locked = false;

    bar.replaceChildren(
      el('span', { class: 'chip brand', text: `${i + 1}/${pool.length}` }),
      el('span', { class: 'chip', text: `${correct} נכונות` }),
      diffChip(w),
      el('a', { class: 'btn sm ghost', href: vocabHref(null, diff) }, 'יציאה'));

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
