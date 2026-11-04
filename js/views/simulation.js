/* Simulation intro + history */
import { el, pct, mmss, hebDate } from '../util.js';
import * as store from '../store.js';
import { bandFor } from '../engine.js';
import { SIM_BLUEPRINT, SIM_TOTALS } from './run.js';

export default async function simulation() {
  const s = store.get();
  const wrap = el('div');
  const totalQ = SIM_TOTALS.questions;
  const totalM = SIM_TOTALS.minutes;

  wrap.append(el('section', { class: 'hero' },
    el('h1', { text: '⏱️ סימולציה בתנאי מבחן' }),
    el('p', { text: `${SIM_BLUEPRINT.length} פרקים · ${totalQ} שאלות · ${totalM} דקות — בדיוק כמו החלק המנוקד של אמירנט. רמת כל פרק נקבעת לפי איך שהלך לך בפרקים הקודמים.` }),
    el('a', { class: 'btn primary', href: '#/run?mode=sim' }, 'התחל סימולציה'),
  ));

  wrap.append(el('section', { class: 'card mt' },
    el('h3', { text: 'איך זה עובד' }),
    el('ul', { style: 'margin:0;padding-inline-start:1.1rem;color:var(--txt-dim)' },
      ...[
        'אין משוב במהלך הפרק — בדיוק כמו בבחינה. כל ההסברים מחכים לך בסוף.',
        'בתוך פרק אפשר לדלג, לחזור אחורה, לסמן שאלה בדגל ולשנות תשובה. בין פרקים — אי אפשר לחזור.',
        'לכל פרק טיימר נפרד. אפשר לסיים פרק מוקדם רק אחרי שענית על כל השאלות בו, והזמן שנשאר לא עובר לפרק הבא.',
        'אין ניקוד שלילי, ושאלה בלי תשובה נחשבת טעות — אז תמיד תנחש.',
        'אחרי כל פרק הרמה מתעדכנת: ענית טוב — הפרק הבא קשה יותר. זה בסדר, זה סימן טוב.',
        'בסוף תקבל ציון משוער בסולם 50–150, פילוח לפי סוג שאלה וסקירה של כל שאלה.',
      ].map((t) => el('li', { text: t, style: 'margin-bottom:.35rem' })),
    ),
  ));

  wrap.append(el('section', { class: 'card mt' },
    el('h3', { text: 'מבנה הסימולציה' }),
    ...SIM_BLUEPRINT.map((c, i) => el('div', { class: 'item', style: 'margin-bottom:.5rem' },
      el('div', { class: 'ti' },
        el('b', { text: `${c.label}` }),
        el('small', { text: `${c.count} שאלות · ${c.minutes} דקות` })),
      el('span', { class: 'chip', text: i === 0 ? 'רמת פתיחה' : 'רמה אדפטיבית' }),
    )),
    el('p', { class: 'mute2', style: 'margin-top:.8rem' },
      `בבחינה עצמה יש בנוסף פרק או שני פרקי ניסוי (7–8 פרקים בסך הכול, כ-50 דקות). `
      + `הם לא נספרים לרעה — טעות בהם לא מורידה, ותשובות נכונות יכולות להוסיף עד 2 נקודות. `
      + `הם כוללים גם האזנה וכתיבה ולכן לא נכללים כאן.`),
  ));

  /* ---- history ---- */
  wrap.append(el('h2', { class: 'mt2', text: 'סימולציות קודמות' }));
  if (!s.sims.length) {
    wrap.append(el('div', { class: 'empty' },
      el('div', { class: 'big', text: '📊' }),
      el('p', { text: 'עוד לא עשית סימולציה. זו הדרך הכי טובה לדעת איפה אתה באמת עומד.' })));
  } else {
    const best = Math.max(...s.sims.map((x) => x.score));
    const list = el('div', { class: 'list' });
    for (const sim of s.sims.slice(0, 15)) {
      const band = bandFor(sim.score);
      list.append(el('div', { class: 'item' },
        el('div', { class: 'ti' },
          el('b', { text: `ציון ${sim.score}${sim.score === best ? ' 🏆' : ''}` }),
          el('small', { text: `${hebDate(sim.ts)} · ${sim.correct}/${sim.total} · ${mmss(sim.seconds)}` })),
        el('span', { class: 'chip brand', text: band.he }),
      ));
    }
    wrap.append(list);

    // Trend line between the oldest and newest run.
    if (s.sims.length >= 2) {
      const first = s.sims[s.sims.length - 1].score;
      const last = s.sims[0].score;
      const diff = last - first;
      wrap.append(el('p', {
        class: 'chip ' + (diff > 0 ? 'ok' : diff < 0 ? 'bad' : ''),
        style: 'margin-top:.8rem',
        text: diff > 0 ? `עלית ${diff} נקודות מאז הסימולציה הראשונה 📈`
          : diff < 0 ? `ירדת ${Math.abs(diff)} נקודות מאז הסימולציה הראשונה`
            : 'הציון יציב מאז הסימולציה הראשונה',
      }));
    }
  }

  return wrap;
}
