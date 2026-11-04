/* Mistake journal — every wrong answer until it is answered correctly */
import { el, hebDate, LETTERS, pct } from '../util.js';
import * as store from '../store.js';
import { SECTION_META } from '../store.js';
import { getBank, topicHe } from '../bank.js';

export default async function mistakes(params) {
  const s = store.get();
  const bank = getBank();
  const filter = params.section || 'all';
  const wrap = el('div');

  wrap.append(el('div', { class: 'between' },
    el('h1', { text: '⚠️ יומן טעויות' }),
    s.mistakes.length ? el('a', { class: 'btn sm primary', href: '#/run?section=mistakes&mode=practice&len=10' }, 'תרגל אותן') : null,
  ));
  wrap.append(el('p', { class: 'muted', text: 'כל טעות שאתה לא מתעד — אתה עתיד לחזור עליה. שאלה יוצאת מהיומן ברגע שענית עליה נכון.' }));

  if (!s.mistakes.length) {
    wrap.append(el('div', { class: 'empty' },
      el('div', { class: 'big', text: '🧼' }),
      el('h2', { text: 'היומן ריק' }),
      el('p', { text: 'או שעוד לא התחלת, או שאתה פשוט טוב. לך לתרגל ונראה.' }),
      el('a', { class: 'btn primary mt', href: '#/practice' }, 'לתרגול')));
    return wrap;
  }

  /* filter chips */
  const counts = { all: s.mistakes.length };
  for (const m of s.mistakes) counts[m.section] = (counts[m.section] || 0) + 1;
  const chips = el('div', { class: 'row', style: 'margin-bottom:.9rem' });
  for (const [key, label] of [['all', 'הכול'], ...Object.keys(SECTION_META).filter((k) => k !== 'vocab').map((k) => [k, SECTION_META[k].he])]) {
    if (key !== 'all' && !counts[key]) continue;
    chips.append(el('a', {
      class: 'btn sm' + (filter === key ? ' primary' : ''),
      href: `#/mistakes?section=${key}`,
    }, `${label} (${counts[key] || 0})`));
  }
  wrap.append(chips);

  /* weakest topics inside the journal */
  const byTopic = {};
  for (const m of s.mistakes) byTopic[m.topic] = (byTopic[m.topic] || 0) + 1;
  const top = Object.entries(byTopic).sort((a, b) => b[1] - a[1]).slice(0, 4);
  if (top.length) {
    wrap.append(el('section', { class: 'card', style: 'margin-bottom:1rem' },
      el('h3', { text: 'הנושאים שהכי מפילים אותך' }),
      el('div', { class: 'row' },
        ...top.map(([t, n]) => el('a', {
          class: 'chip bad', href: `#/run?section=mix&mode=practice&topic=${encodeURIComponent(t)}&len=10`,
        }, `${topicHe(t)} · ${n}`)))));
  }

  const items = filter === 'all' ? s.mistakes : s.mistakes.filter((m) => m.section === filter);
  const listWrap = el('div');
  for (const m of items.slice(0, 80)) {
    const q = bank.byId[m.id];
    if (!q) continue;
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
    listWrap.append(det);
  }
  wrap.append(listWrap);

  wrap.append(el('button', {
    class: 'btn danger mt', onclick: () => {
      if (!confirm('לנקות את כל יומן הטעויות?')) return;
      store.update((st) => { st.mistakes = []; });
      location.reload();
    },
  }, 'ניקוי היומן'));

  return wrap;
}
