/* Progress & analytics */
import { el, pct, mmss, hebDate, dayKey, daysBetween } from '../util.js';
import * as store from '../store.js';
import { SECTION_META, SECTIONS } from '../store.js';
import { LEVEL_HE, bandFor, vocabStats } from '../engine.js';
import { getBank, topicHe } from '../bank.js';

function last14() {
  const out = [];
  const today = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(today); d.setDate(today.getDate() - i);
    const k = dayKey(d.getTime());
    out.push({ key: k, label: d.getDate(), ...(store.get().days[k] || { answered: 0, correct: 0, seconds: 0 }) });
  }
  return out;
}

export default async function stats() {
  const s = store.get();
  const bank = getBank();
  const wrap = el('div');

  const totals = Object.values(s.days).reduce(
    (a, d) => ({ answered: a.answered + d.answered, correct: a.correct + d.correct, seconds: a.seconds + d.seconds }),
    { answered: 0, correct: 0, seconds: 0 });

  wrap.append(el('h1', { text: '📈 ההתקדמות שלי' }));

  wrap.append(el('div', { class: 'grid g3' },
    box(totals.answered, 'שאלות נענו'),
    box(totals.answered ? pct(totals.correct, totals.answered) + '%' : '—', 'דיוק כולל'),
    box(Math.round(totals.seconds / 60) + "'", 'זמן תרגול'),
    box(store.liveStreak(), 'רצף ימים'),
  ));

  /* ---- 14-day activity chart ---- */
  const days = last14();
  const max = Math.max(10, ...days.map((d) => d.answered));
  const chart = el('div', { class: 'row', style: 'align-items:flex-end;gap:.3rem;height:120px;margin-top:.6rem' });
  for (const d of days) {
    const h = Math.round((d.answered / max) * 100);
    chart.append(el('div', { style: 'flex:1;display:flex;flex-direction:column;align-items:center;gap:.25rem' },
      el('div', {
        title: `${d.answered} שאלות`,
        style: `width:100%;height:${Math.max(3, h)}px;border-radius:6px 6px 2px 2px;background:${d.answered ? 'linear-gradient(180deg,var(--brand-2),var(--brand))' : 'var(--surface-2)'}`,
      }),
      el('small', { class: 'mute2', style: 'font-size:.65rem', text: d.label })));
  }
  wrap.append(el('section', { class: 'card mt' },
    el('h3', { text: 'פעילות ב-14 הימים האחרונים' }), chart));

  /* ---- score trend ---- */
  if (s.sims.length) {
    const sims = [...s.sims].reverse();
    const scores = sims.map((x) => x.score);
    const min = Math.min(...scores, 60), mx = Math.max(...scores, 140);
    const line = el('div', { class: 'row', style: 'align-items:flex-end;gap:.35rem;height:120px;margin-top:.6rem' });
    for (const sim of sims.slice(-14)) {
      const h = ((sim.score - min) / Math.max(1, mx - min)) * 90 + 10;
      line.append(el('div', { style: 'flex:1;display:flex;flex-direction:column;align-items:center;gap:.25rem' },
        el('small', { class: 'mute2', style: 'font-size:.65rem', text: sim.score }),
        el('div', {
          title: hebDate(sim.ts),
          style: `width:100%;height:${h}px;border-radius:6px 6px 2px 2px;background:linear-gradient(180deg,var(--ok),#1f8f58)`,
        })));
    }
    const best = Math.max(...scores);
    wrap.append(el('section', { class: 'card mt' },
      el('div', { class: 'between' },
        el('h3', { text: 'מגמת ציון בסימולציות' }),
        el('span', { class: 'chip ok', text: `שיא ${best} · ${bandFor(best).he}` })),
      line,
      el('p', { class: 'mute2', style: 'margin-top:.7rem' },
        'סיווג הרמה הוא הערכה בלבד. מאל״ו מפרסמת את הציון בסולם 50–150 אך לא טבלת רמות — '
        + 'כל מוסד לימודים קובע בעצמו אילו ציונים מזכים בפטור או בשיבוץ לרמה.')));
  }

  /* ---- per-section ---- */
  const secList = el('div', { class: 'list' });
  for (const sec of SECTIONS) {
    const pool = bank[sec];
    let n = 0, c = 0;
    for (const q of pool) { const v = s.seen[q.id]; if (v) { n += v.n; c += v.correct; } }
    const lvl = s.levels[sec];
    secList.append(el('div', { class: 'item' },
      el('div', { class: 'ti' },
        el('b', { text: `${SECTION_META[sec].icon} ${SECTION_META[sec].he}` }),
        el('small', { text: n ? `${c}/${n} נכונות · רמה ${lvl} (${LEVEL_HE[lvl]})` : 'עוד לא תורגל' })),
      el('div', { style: 'min-width:110px;text-align:center' },
        el('div', { class: 'bar ' + (n && c / n >= 0.7 ? 'ok' : n ? 'bad' : '') }, el('i', { style: `width:${pct(c, n)}%` })),
        el('small', { class: 'mute2', text: n ? pct(c, n) + '%' : '—' })),
    ));
  }
  wrap.append(el('h2', { class: 'mt2', text: 'לפי סוג שאלה' }), secList);

  /* ---- topics ---- */
  const topics = Object.entries(s.topics)
    .filter(([, t]) => t.n >= 3)
    .map(([k, t]) => ({ topic: k, ...t, acc: t.correct / t.n }))
    .sort((a, b) => a.acc - b.acc);

  if (topics.length) {
    wrap.append(el('h2', { class: 'mt2', text: 'לפי נושא' }));
    const grid = el('div', { class: 'list' });
    for (const t of topics) {
      grid.append(el('a', { class: 'item', href: `#/run?section=${t.section}&mode=practice&topic=${encodeURIComponent(t.topic)}&len=10` },
        el('div', { class: 'ti' },
          el('b', { text: topicHe(t.topic) }),
          el('small', { text: `${t.correct}/${t.n}` })),
        el('span', { class: 'chip ' + (t.acc >= 0.75 ? 'ok' : t.acc >= 0.5 ? '' : 'bad'), text: Math.round(t.acc * 100) + '%' })));
    }
    wrap.append(grid);
  }

  /* ---- vocabulary ---- */
  const vs = vocabStats(bank.vocab);
  wrap.append(el('section', { class: 'card mt2' },
    el('div', { class: 'between' }, el('h3', { text: '🧠 אוצר מילים' }), el('a', { class: 'btn sm ghost', href: '#/vocab' }, 'לתרגול')),
    el('div', { class: 'bar ok', style: 'margin:.5rem 0' }, el('i', { style: `width:${pct(vs.known, vs.total)}%` })),
    el('p', { class: 'mute2', text: `${vs.known} נרכשו · ${vs.learning} בלמידה · ${vs.due} לחזרה היום · מתוך ${vs.total}` }),
  ));

  /* ---- recent sessions ---- */
  if (s.sessions.length) {
    wrap.append(el('h2', { class: 'mt2', text: 'סשנים אחרונים' }));
    const list = el('div', { class: 'list' });
    for (const ses of s.sessions.slice(0, 12)) {
      list.append(el('div', { class: 'item' },
        el('div', { class: 'ti' },
          el('b', { text: ses.kind === 'sim' ? 'סימולציה מלאה' : `תרגול · ${ses.section === 'mix' ? 'מעורב' : SECTION_META[ses.section]?.he || ses.section}` }),
          el('small', { text: `${hebDate(ses.ts)} · ${mmss(ses.seconds)}` })),
        el('span', { class: 'chip ' + (ses.correct / ses.total >= 0.7 ? 'ok' : ''), text: `${ses.correct}/${ses.total}` })));
    }
    wrap.append(list);
  }

  return wrap;
}

const box = (v, label) => el('div', { class: 'stat' }, el('b', { text: v }), el('span', { text: label }));
