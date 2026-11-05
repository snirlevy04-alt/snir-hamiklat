/* Home dashboard */
import { el, pct, mmss } from '../util.js';
import * as store from '../store.js';
import { LEVEL_HE, bandFor } from '../engine.js';
import { getBank } from '../bank.js';
import { SECTION_META, SECTIONS } from '../store.js';
import { face } from '../snir.js';

function daysToExam(dateStr) {
  if (!dateStr) return null;
  const target = new Date(dateStr + 'T00:00:00');
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((target - today) / 86400000);
}

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'לילה טוב';
  if (h < 12) return 'בוקר טוב';
  if (h < 17) return 'צהריים טובים';
  if (h < 21) return 'ערב טוב';
  return 'לילה טוב';
}

export default async function home() {
  const s = store.get();
  const bank = getBank();
  const today = store.todayStats();
  const goal = s.profile.dailyGoal || 20;
  const dte = daysToExam(s.profile.examDate);
  const lastSim = s.sims[0];

  const wrap = el('div');

  /* ---- hero ---- */
  const name = s.profile.name?.trim();
  wrap.append(el('section', { class: 'hero' },
    el('div', { class: 'hero-title' },
      face('coffee', { size: 60, crown: true }),
      el('h1', { text: 'שניר מלך האנגלית של המזרח התיכון' })),
    el('h2', { class: 'hero-hi', text: `${greeting()}${name ? ', ' + name : ''} 👋` }),
    el('p', {
      text: dte === null
        ? 'אין תאריך בחינה מוגדר — אפשר להוסיף אותו בתכנית הלימוד.'
        : dte > 0 ? `נשארו ${dte} ימים לאמירנט. בוא נתקדם.`
          : dte === 0 ? 'היום הבחינה. בהצלחה! 💪'
            : 'הבחינה עברה — אפשר לעדכן תאריך חדש בתכנית הלימוד.',
    }),
    el('div', { class: 'row' },
      el('a', { class: 'btn primary', href: '#/run?section=mix&mode=practice' }, '▶︎ המשך תרגול'),
      el('a', { class: 'btn ghost', href: '#/simulation', style: 'color:#fff;border-color:rgba(255,255,255,.35)' }, 'סימולציה מלאה'),
    ),
    face('tank', { size: 92, cls: 'hero-bomb' }), // photobombs the banner from below
  ));

  /* ---- daily goal ---- */
  const done = today.answered;
  wrap.append(el('section', { class: 'card mt' },
    el('div', { class: 'between' },
      el('h3', { text: 'היעד היומי' }),
      el('span', { class: 'chip ' + (done >= goal ? 'ok' : ''), text: `${done}/${goal} שאלות` }),
    ),
    el('div', { class: 'bar ' + (done >= goal ? 'ok' : ''), style: 'margin:.5rem 0' },
      el('i', { style: `width:${Math.min(100, pct(done, goal))}%` })),
    el('div', { class: 'row mute2' },
      el('span', { text: `דיוק היום: ${today.answered ? pct(today.correct, today.answered) + '%' : '—'}` }),
      el('span', { text: '·' }),
      el('span', { text: `זמן: ${mmss(today.seconds)}` }),
      el('span', { text: '·' }),
      el('span', { text: `רצף: ${store.liveStreak()} ימים (שיא ${s.streak.best})` }),
    ),
  ));

  /* ---- last estimated score ---- */
  if (lastSim) {
    const band = bandFor(lastSim.score);
    wrap.append(el('section', { class: 'card mt' },
      el('div', { class: 'between' },
        el('h3', { text: 'הציון המשוער האחרון' }),
        el('a', { class: 'btn sm ghost', href: '#/stats' }, 'כל הנתונים'),
      ),
      el('div', { class: 'row', style: 'gap:1.2rem;align-items:center' },
        el('div', { class: 'ring', style: `--v:${((lastSim.score - 50) / 100) * 100}` },
          el('div', null, el('b', { text: lastSim.score }), el('span', { text: '50–150' }))),
        el('div', null,
          el('div', { class: 'chip brand', text: band.he + (band.note ? ` · ${band.note}` : '') }),
          el('p', { class: 'mute2', style: 'margin-top:.5rem' },
            `${lastSim.correct}/${lastSim.total} נכונות · יעד: ${s.profile.targetScore}`),
          lastSim.score >= s.profile.targetScore
            ? el('div', { class: 'chip ok', text: 'עברת את היעד שלך 🎯' })
            : el('div', { class: 'chip', text: `עוד ${s.profile.targetScore - lastSim.score} נקודות ליעד` }),
        ),
      ),
    ));
  }

  /* ---- per-section levels ---- */
  const grid = el('div', { class: 'grid g2 mt' });
  for (const sec of SECTIONS) {
    const meta = SECTION_META[sec];
    const lvl = s.levels[sec];
    const pool = bank[sec] || [];
    const seenCount = pool.filter((q) => s.seen[q.id]).length;
    grid.append(el('a', { class: 'card', href: `#/run?section=${sec}&mode=practice`, style: 'display:block' },
      el('div', { class: 'between' },
        el('h3', { text: `${meta.icon} ${meta.he}` }),
        el('span', { class: 'chip brand', text: `רמה ${lvl} · ${LEVEL_HE[lvl]}` }),
      ),
      el('div', { class: 'bar', style: 'margin:.6rem 0 .35rem' },
        el('i', { style: `width:${pct(seenCount, pool.length)}%` })),
      el('div', { class: 'mute2', text: `${seenCount}/${pool.length} שאלות נפגשו` }),
    ));
  }
  wrap.append(el('h2', { class: 'mt2', text: 'סוגי השאלות שלך' }), grid);

  /* ---- quick links ---- */
  wrap.append(el('h2', { class: 'mt2', text: 'קיצורי דרך' }),
    el('div', { class: 'grid g3' },
      quick('🧠', 'אוצר מילים', `${store.get().vocab ? Object.keys(s.vocab).length : 0} מילים בלמידה`, '#/vocab'),
      quick('⚠️', 'יומן טעויות', s.vocabMistakes.length ? `${s.mistakes.length} שאלות · ${s.vocabMistakes.length} מילים לחזרה` : `${s.mistakes.length} שאלות לחזרה`, '#/mistakes'),
      quick('🗓️', 'תכנית לימוד', 'המסלול עד הבחינה', '#/plan'),
      quick('💡', 'טיפים', 'אסטרטגיות לבחינה', '#/tips'),
    ));

  return wrap;
}

function quick(icon, title, sub, href) {
  return el('a', { class: 'stat', href, style: 'display:block' },
    el('div', { style: 'font-size:1.5rem', text: icon }),
    el('b', { style: 'font-size:1rem', text: title }),
    el('span', { text: sub }),
  );
}
