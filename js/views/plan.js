/* Personal study plan — what to do today, and the road to the exam */
import { el, pct, clamp } from '../util.js';
import * as store from '../store.js';
import { SECTION_META, SECTIONS } from '../store.js';
import { vocabStats, bandFor, LEVEL_HE } from '../engine.js';
import { getBank, topicHe } from '../bank.js';

function daysLeft(dateStr) {
  if (!dateStr) return null;
  const t = new Date(dateStr + 'T00:00:00');
  if (Number.isNaN(t.getTime())) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((t - today) / 86400000);
}

/** Phase is chosen from how much time is left and how much has been done. */
function phaseOf(left, answered, sims) {
  if (answered < 40 || sims === 0) return 0;
  if (left !== null && left <= 10) return 3;
  if (left !== null && left <= 25) return 2;
  return 1;
}

const PHASES = [
  { name: 'אבחון', desc: 'מגלים איפה אתה עומד: סימולציה אחת מלאה ועוד כ-40 שאלות מעורבות.' },
  { name: 'ביסוס', desc: 'עובדים לעומק על הנושאים החלשים, בלי לחץ זמן. בונים דיוק.' },
  { name: 'העמקה', desc: 'מעלים רמת קושי, מוסיפים אוצר מילים וסימולציה כל שבוע.' },
  { name: 'חידוד', desc: 'סימולציות בתנאי מבחן, חזרה על יומן הטעויות, ושינה טובה.' },
];

export default async function plan() {
  const s = store.get();
  const bank = getBank();
  const wrap = el('div');
  const left = daysLeft(s.profile.examDate);
  const totals = Object.values(s.days).reduce((a, d) => a + d.answered, 0);
  const phase = phaseOf(left, totals, s.sims.length);
  const today = store.todayStats();
  const vs = vocabStats(bank.vocab);

  wrap.append(el('h1', { text: '🗓️ תכנית הלימוד שלי' }));

  /* ---- setup ---- */
  const form = el('section', { class: 'card' },
    el('h3', { text: 'ההגדרות שלך' }),
    el('div', { class: 'grid g2' },
      field('תאריך הבחינה', el('input', {
        type: 'date', value: s.profile.examDate || '',
        onchange: (e) => { store.update((st) => { st.profile.examDate = e.target.value; }); location.reload(); },
      })),
      field('ציון יעד (50–150)', el('input', {
        type: 'number', min: 50, max: 150, value: s.profile.targetScore,
        onchange: (e) => { store.update((st) => { st.profile.targetScore = clamp(Number(e.target.value) || 120, 50, 150); }); location.reload(); },
      })),
      field('יעד שאלות ליום', el('input', {
        type: 'number', min: 5, max: 200, value: s.profile.dailyGoal,
        onchange: (e) => { store.update((st) => { st.profile.dailyGoal = clamp(Number(e.target.value) || 20, 5, 200); }); location.reload(); },
      })),
      field('השם שלך', el('input', {
        type: 'text', value: s.profile.name, placeholder: 'אופציונלי',
        onchange: (e) => { store.update((st) => { st.profile.name = e.target.value.slice(0, 30); }); },
      })),
    ));
  wrap.append(form);

  /* ---- phase ---- */
  wrap.append(el('section', { class: 'card mt' },
    el('div', { class: 'between' },
      el('h3', { text: `שלב ${phase + 1} מתוך 4 · ${PHASES[phase].name}` }),
      left === null ? el('span', { class: 'chip', text: 'ללא תאריך יעד' })
        : el('span', { class: 'chip brand', text: left > 0 ? `${left} ימים לבחינה` : left === 0 ? 'היום!' : 'הבחינה עברה' })),
    el('p', { class: 'mute2', text: PHASES[phase].desc }),
    el('div', { class: 'row', style: 'gap:.3rem;margin-top:.6rem' },
      ...PHASES.map((p, i) => el('div', {
        style: `flex:1;height:7px;border-radius:999px;background:${i <= phase ? 'var(--brand)' : 'var(--surface-2)'}`,
        title: p.name,
      }))),
    el('div', { class: 'row mute2', style: 'margin-top:.4rem' },
      ...PHASES.map((p) => el('small', { style: 'flex:1;text-align:center', text: p.name }))),
  ));

  /* ---- today's tasks ---- */
  const tasks = buildTasks({ s, bank, vs, today, phase, left });
  const done = tasks.filter((t) => t.done).length;
  const list = el('div', { class: 'list' });
  for (const t of tasks) {
    list.append(el('a', { class: 'item', href: t.href },
      el('div', { class: 'ti' },
        el('b', { text: `${t.done ? '✅' : '⬜'} ${t.title}` }),
        el('small', { text: t.sub })),
      el('span', { class: 'chip ' + (t.done ? 'ok' : 'brand'), text: t.done ? 'הושלם' : t.cta })));
  }
  wrap.append(el('section', { class: 'card mt' },
    el('div', { class: 'between' },
      el('h3', { text: 'מה לעשות היום' }),
      el('span', { class: 'chip ' + (done === tasks.length ? 'ok' : ''), text: `${done}/${tasks.length}` })),
    el('div', { class: 'bar ' + (done === tasks.length ? 'ok' : ''), style: 'margin:.4rem 0 .8rem' },
      el('i', { style: `width:${pct(done, tasks.length)}%` })),
    list));

  /* ---- weak spots ---- */
  const weak = Object.entries(s.topics)
    .filter(([, t]) => t.n >= 4)
    .map(([k, t]) => ({ topic: k, ...t, acc: t.correct / t.n }))
    .filter((t) => t.acc < 0.7)
    .sort((a, b) => a.acc - b.acc)
    .slice(0, 6);

  wrap.append(el('h2', { class: 'mt2', text: 'סדר העדיפויות שלך' }));
  if (!weak.length) {
    wrap.append(el('div', { class: 'card' },
      el('p', { class: 'mute2', text: totals < 40 ? 'עוד לא ענית מספיק שאלות כדי לבנות סדר עדיפויות אמין. תרגל כ-40 שאלות ונחזור לכאן.' : 'אין נושא שבולט לרעה. המשך לעלות ברמות הקושי.' }),
      el('a', { class: 'btn primary mt', href: '#/run?section=mix&mode=practice&len=20' }, 'תרגול מעורב')));
  } else {
    const g = el('div', { class: 'list' });
    weak.forEach((t, i) => {
      g.append(el('a', { class: 'item', href: `#/run?section=${t.section}&mode=practice&topic=${encodeURIComponent(t.topic)}&len=10` },
        el('div', { class: 'ti' },
          el('b', { text: `${i + 1}. ${topicHe(t.topic)}` }),
          el('small', { text: `${SECTION_META[t.section]?.he || ''} · ${t.correct}/${t.n} נכונות` })),
        el('span', { class: 'chip bad', text: Math.round(t.acc * 100) + '%' })));
    });
    wrap.append(g);
  }

  /* ---- weekly rhythm ---- */
  wrap.append(el('h2', { class: 'mt2', text: 'הקצב השבועי המומלץ' }));
  const rhythm = [
    ['א׳–ה׳', `${s.profile.dailyGoal} שאלות ביום + ${Math.min(25, Math.max(10, vs.due || 15))} מילים`],
    ['ו׳', 'חזרה על יומן הטעויות בלבד — בלי שאלות חדשות'],
    ['שבת', 'סימולציה מלאה בתנאי מבחן, ואז מנוחה'],
  ];
  const rl = el('div', { class: 'list' });
  for (const [d, what] of rhythm) {
    rl.append(el('div', { class: 'item' },
      el('div', { class: 'ti' }, el('b', { text: d }), el('small', { text: what }))));
  }
  wrap.append(rl);

  /* ---- target gap ---- */
  const lastScore = s.sims[0]?.score;
  if (lastScore) {
    const gap = s.profile.targetScore - lastScore;
    wrap.append(el('section', { class: 'card mt2' },
      el('h3', { text: 'המרחק ליעד' }),
      el('p', { class: 'muted' },
        gap <= 0
          ? `אתה כבר ב-${lastScore} — מעל היעד שהגדרת (${s.profile.targetScore}). שמור על הקצב ואל תפסיק לתרגל.`
          : `הסימולציה האחרונה: ${lastScore} (${bandFor(lastScore).he}). היעד: ${s.profile.targetScore}. פער של ${gap} נקודות.`),
      gap > 0 && left ? el('p', { class: 'mute2', text: `זה כ-${(gap / Math.max(1, left / 7)).toFixed(1)} נקודות לשבוע. ריאלי אם אתה עומד ביעד היומי.` }) : null,
    ));
  }

  return wrap;
}

function field(label, input) {
  return el('label', { class: 'fld' }, el('span', { text: label }), input);
}

function buildTasks({ s, bank, vs, today, phase, left }) {
  const goal = s.profile.dailyGoal || 20;
  const tasks = [];

  tasks.push({
    title: `${goal} שאלות תרגול`,
    sub: `ענית היום ${today.answered}`,
    href: '#/run?section=mix&mode=practice&len=10',
    cta: 'התחל',
    done: today.answered >= goal,
  });

  if (vs.due > 0 || vs.known < vs.total) {
    tasks.push({
      title: vs.due ? `${vs.due} מילים לחזרה` : 'מילים חדשות',
      sub: `${vs.known}/${vs.total} נרכשו`,
      href: '#/vocab?mode=cards',
      cta: 'לכרטיסיות',
      done: vs.due === 0,
    });
  }

  if (s.mistakes.length) {
    tasks.push({
      title: 'חזרה על יומן הטעויות',
      sub: `${s.mistakes.length} שאלות ממתינות`,
      href: '#/run?section=mistakes&mode=practice&len=10',
      cta: 'לתרגול',
      done: false,
    });
  }

  const lastSim = s.sims[0];
  const daysSinceSim = lastSim ? Math.floor((Date.now() - lastSim.ts) / 86400000) : 999;
  const needSim = !lastSim || daysSinceSim >= (phase >= 3 ? 2 : 7);
  if (needSim) {
    tasks.push({
      title: 'סימולציה מלאה',
      sub: lastSim ? `עברו ${daysSinceSim} ימים מהאחרונה` : 'עוד לא עשית אף אחת',
      href: '#/simulation',
      cta: 'להתחלה',
      done: false,
    });
  }

  // In the final stretch, add a weakest-section drill.
  if (phase >= 2) {
    const weakest = SECTIONS
      .map((sec) => {
        let n = 0, c = 0;
        for (const q of bank[sec]) { const v = s.seen[q.id]; if (v) { n += v.n; c += v.correct; } }
        return { sec, n, acc: n ? c / n : 1 };
      })
      .filter((x) => x.n >= 5)
      .sort((a, b) => a.acc - b.acc)[0];
    if (weakest) {
      tasks.push({
        title: `חיזוק ${SECTION_META[weakest.sec].he}`,
        sub: `הפרק החלש שלך · ${Math.round(weakest.acc * 100)}% · רמה ${s.levels[weakest.sec]} (${LEVEL_HE[s.levels[weakest.sec]]})`,
        href: `#/run?section=${weakest.sec}&mode=practice&len=10`,
        cta: 'לתרגול',
        done: false,
      });
    }
  }

  if (left !== null && left <= 1) {
    tasks.push({
      title: 'לקרוא את הטיפים ליום הבחינה',
      sub: 'חמש דקות שמחזירות נקודות',
      href: '#/tips',
      cta: 'לקריאה',
      done: false,
    });
  }

  return tasks;
}
