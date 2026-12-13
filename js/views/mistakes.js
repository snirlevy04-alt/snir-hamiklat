/* Mistake journal — every wrong answer (questions and vocabulary) until it is answered correctly */
import { el, hebDate, LETTERS, pct } from '../util.js';
import * as store from '../store.js';
import { SECTION_META } from '../store.js';
import { getBank, topicHe, posHe } from '../bank.js';
import { diffChip, highlight } from './vocab.js';
import { face } from '../snir.js';

const bdi = (text) => el('bdi', { dir: 'ltr', text });

export default async function mistakes(params) {
  const s = store.get();
  const bank = getBank();
  const wordById = Object.fromEntries(bank.vocab.map((w) => [w.id, w]));
  const qm = s.mistakes;
  const vm = s.vocabMistakes.filter((m) => wordById[m.id]);
  const filter = params.section || 'all';
  const showQ = filter !== 'vocab';
  const showV = filter === 'all' || filter === 'vocab';
  const wrap = el('div');

  wrap.append(el('div', { class: 'between' },
    el('h1', { text: '⚠️ יומן טעויות' }),
    el('div', { class: 'row', style: 'margin-bottom:.7rem' },
      showQ && qm.length ? el('a', { class: 'btn sm primary', href: '#/run?section=mistakes&mode=practice&len=10' }, 'תרגל את השאלות') : null,
      showV && vm.length ? el('a', { class: 'btn sm primary', href: '#/vocab?mode=quiz&from=mistakes' }, 'תרגל את המילים') : null),
  ));
  wrap.append(el('p', {
    class: 'muted',
    text: 'כל טעות שאתה לא מתעד — אתה עתיד לחזור עליה. שאלה יוצאת מהיומן ברגע שענית עליה נכון. '
      + 'מילה יוצאת כשתענה עליה נכון בסבב הבא (בבוחן, או "זכרתי" בכרטיסיות).',
  }));

  if (!qm.length && !vm.length) {
    wrap.append(el('div', { class: 'empty' },
      face('night', { size: 96, crown: true }),
      el('h2', { text: 'היומן ריק' }),
      el('p', { text: 'או שעוד לא התחלת, או שאתה פשוט טוב. לך לתרגל ונראה.' }),
      el('a', { class: 'btn primary mt', href: '#/practice' }, 'לתרגול')));
    return wrap;
  }

  /* filter chips */
  const counts = { all: qm.length + vm.length, vocab: vm.length };
  for (const m of qm) counts[m.section] = (counts[m.section] || 0) + 1;
  const chips = el('div', { class: 'row', style: 'margin-bottom:.9rem' });
  for (const [key, label] of [['all', 'הכול'], ...Object.keys(SECTION_META).map((k) => [k, SECTION_META[k].he])]) {
    if (key !== 'all' && !counts[key]) continue;
    chips.append(el('a', {
      class: 'btn sm' + (filter === key ? ' primary' : ''),
      href: `#/mistakes?section=${key}`,
    }, `${label} (${counts[key] || 0})`));
  }
  wrap.append(chips);

  /* weakest topics inside the journal (questions only) */
  const byTopic = {};
  if (showQ) for (const m of qm) byTopic[m.topic] = (byTopic[m.topic] || 0) + 1;
  const top = Object.entries(byTopic).sort((a, b) => b[1] - a[1]).slice(0, 4);
  if (top.length) {
    wrap.append(el('section', { class: 'card', style: 'margin-bottom:1rem' },
      el('h3', { text: 'הנושאים שהכי מפילים אותך' }),
      el('div', { class: 'row' },
        ...top.map(([t, n]) => el('a', {
          class: 'chip bad', href: `#/run?section=mix&mode=practice&topic=${encodeURIComponent(t)}&len=10`,
        }, `${topicHe(t)} · ${n}`)))));
  }

  /* newest first, questions and words together */
  const items = [
    ...(showQ ? qm.filter((m) => filter === 'all' || m.section === filter).map((m) => ({ m, kind: 'q' })) : []),
    ...(showV ? vm.map((m) => ({ m, kind: 'v' })) : []),
  ].sort((a, b) => b.m.ts - a.m.ts);

  const listWrap = el('div');
  for (const { m, kind } of items.slice(0, 80)) {
    const node = kind === 'v' ? wordEntry(m, wordById, s) : questionEntry(m, bank, s);
    if (node) listWrap.append(node);
  }
  wrap.append(listWrap);

  const clearLabel = filter === 'all' ? 'ניקוי היומן' : `ניקוי ${SECTION_META[filter]?.he || ''} מהיומן`;
  wrap.append(el('button', {
    class: 'btn danger mt', onclick: () => {
      if (!confirm(filter === 'all' ? 'לנקות את כל יומן הטעויות?' : `לנקות את הטעויות ב${SECTION_META[filter]?.he || ''}?`)) return;
      store.update((st) => {
        if (filter === 'all' || filter === 'vocab') st.vocabMistakes = [];
        if (filter === 'all') st.mistakes = [];
        else if (filter !== 'vocab') st.mistakes = st.mistakes.filter((m) => m.section !== filter);
      });
      location.reload();
    },
  }, clearLabel));

  return wrap;
}

function questionEntry(m, bank, s) {
  const q = bank.byId[m.id];
  if (!q) return null;
  const seen = s.seen[q.id] || { n: 0, correct: 0 };
  const det = el('details', { class: 'acc' },
    el('summary', { text: `${SECTION_META[q.section].he} · ${topicHe(q.topic)} · ${hebDate(m.ts)}` }));
  const body = el('div');
  body.append(el('p', { class: 'qtext', style: 'font-size:1rem', text: q.text }));

  if (q.passageId) {
    const p = bank.passageById[q.passageId];
    if (p) body.append(el('details', { class: 'acc' },
      el('summary', { text: `הקטע: ${p.title}` }),
      el('div', { class: 'passage', style: 'max-height:none' }, ...p.passage.map((x) => el('p', { text: x })))));
  }

  q.options.forEach((opt, i) => {
    const cls = i === q.answer ? 'chip ok' : i === m.chosen ? 'chip bad' : 'chip';
    body.append(el('div', { style: 'margin-bottom:.3rem' },
      el('span', { class: cls, text: LETTERS[i] }),
      el('span', { style: 'direction:ltr;display:inline-block;margin-inline-start:.4rem', text: opt })));
  });
  body.append(el('p', { class: 'why', style: 'margin-top:.6rem', text: q.explain }));
  if (q.distractors?.[String(m.chosen)]) {
    body.append(el('p', { class: 'why mute2', text: q.distractors[String(m.chosen)] }));
  }
  body.append(el('p', { class: 'mute2', style: 'margin-top:.5rem', text: `נפגשת בשאלה ${seen.n} פעמים · ${pct(seen.correct, seen.n)}% הצלחה` }));
  det.append(body);
  return det;
}

function wordEntry(m, wordById, s) {
  const w = wordById[m.id];
  const card = s.vocab[w.id] || { seen: 0, lapses: 0 };
  const det = el('details', { class: 'acc' },
    el('summary', null, `${SECTION_META.vocab.he} · `, bdi(w.w), ` · ${hebDate(m.ts)}`));

  const chosen = m.mode === 'quiz' && m.chosen ? wordById[m.chosen] : null;
  const what = chosen
    ? el('p', { class: 'vwhat' }, 'בבוחן בחרת ', bdi(chosen.w), ` (${chosen.he}) במקום `, bdi(w.w), ` (${w.he}).`)
    : m.mode === 'cards'
      ? el('p', { class: 'vwhat', text: 'בכרטיסיות סימנת "לא זכרתי".' })
      : el('p', { class: 'vwhat', text: 'בפעם האחרונה שענית על המילה הזו — טעית.' });

  det.append(el('div', null,
    el('div', { class: 'exhead' },
      el('span', { class: 'exw', style: 'font-size:1.15rem', text: w.w }),
      el('span', { class: 'vpos', text: posHe(w.pos) }),
      el('span', { class: 'exhe', text: w.he }),
      diffChip(w)),
    what,
    w.ex ? el('div', { class: 'vex', style: 'margin-top:.5rem' }, '“', ...highlight(w.ex, w.w), '”') : null,
    w.syn ? el('p', { class: 'mute2', style: 'margin-top:.5rem' }, 'מילים נרדפות: ', bdi(w.syn)) : null,
    el('p', { class: 'mute2', style: 'margin-top:.5rem', text: `נפגשת במילה ${card.seen} פעמים · ${card.lapses} טעויות` }),
  ));
  return det;
}
