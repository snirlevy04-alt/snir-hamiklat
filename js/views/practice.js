/* Practice menu — choose a drill */
import { el, pct } from '../util.js';
import * as store from '../store.js';
import { SECTION_META, SECTIONS } from '../store.js';
import { LEVEL_HE, windowAccuracy } from '../engine.js';
import { getBank, topicIndex, topicHe } from '../bank.js';

export default async function practice() {
  const s = store.get();
  const bank = getBank();
  const wrap = el('div');

  wrap.append(el('h1', { text: 'תרגול' }),
    el('p', { class: 'muted', text: 'המנוע בוחר לך שאלות לפי הרמה שלך בכל פרק, ומזיז אותך בין חמש רמות קושי לפי המגמה בתשובות האחרונות.' }));

  /* ---- mixed drill ---- */
  wrap.append(el('section', { class: 'card' },
    el('div', { class: 'between' },
      el('h3', { text: '🎯 תרגול מעורב (מומלץ)' }),
      el('span', { class: 'chip brand', text: 'אדפטיבי' })),
    el('p', { class: 'mute2', text: 'שאלות משלושת סוגי השאלות, ביחס שדומה למבחן עצמו. הדרך הטובה ביותר להתחמם.' }),
    el('div', { class: 'row' },
      lenBtn('mix', 10), lenBtn('mix', 20), lenBtn('mix', 0)),
  ));

  /* ---- per section ---- */
  wrap.append(el('h2', { class: 'mt2', text: 'לפי סוג שאלה' }));
  const grid = el('div', { class: 'grid g2' });
  for (const sec of SECTIONS) {
    const meta = SECTION_META[sec];
    const lvl = s.levels[sec];
    const acc = windowAccuracy(sec);
    const pool = bank[sec] || [];
    grid.append(el('section', { class: 'card' },
      el('div', { class: 'between' },
        el('h3', { text: `${meta.icon} ${meta.he}` }),
        el('span', { class: 'chip brand', text: `רמה ${lvl}` })),
      el('p', { class: 'mute2', text: `${pool.length} שאלות · רמה נוכחית: ${LEVEL_HE[lvl]}${acc === null ? '' : ` · דיוק אחרון ${Math.round(acc * 100)}%`}` }),
      el('div', { class: 'row' }, lenBtn(sec, 10), lenBtn(sec, 20), lenBtn(sec, 0)),
    ));
  }
  wrap.append(grid);

  /* ---- level-locked ---- */
  wrap.append(el('h2', { class: 'mt2', text: 'נעילת רמת קושי' }),
    el('p', { class: 'mute2', text: 'רוצה לעבוד על רמה מסוימת בלי שהמנוע יזיז אותך? בחר רמה קבועה.' }));
  const levelRow = el('div', { class: 'row' });
  for (let l = 1; l <= 5; l++) {
    levelRow.append(el('a', { class: 'btn sm', href: `#/run?section=mix&mode=practice&lock=${l}&len=10` },
      `רמה ${l} · ${LEVEL_HE[l]}`));
  }
  wrap.append(levelRow);

  /* ---- weak topics ---- */
  const topics = topicIndex()
    .map((t) => ({ ...t, stat: s.topics[t.topic] }))
    .filter((t) => t.stat && t.stat.n >= 3)
    .map((t) => ({ ...t, acc: t.stat.correct / t.stat.n }))
    .sort((a, b) => a.acc - b.acc);

  wrap.append(el('h2', { class: 'mt2', text: 'נושאים לחיזוק' }));
  if (!topics.length) {
    wrap.append(el('div', { class: 'empty' },
      el('div', { class: 'big', text: '🌱' }),
      el('p', { text: 'אחרי כמה עשרות שאלות נזהה בדיוק באילו נושאים כדאי להתמקד.' })));
  } else {
    const list = el('div', { class: 'list' });
    for (const t of topics.slice(0, 8)) {
      list.append(el('a', { class: 'item', href: `#/run?section=${t.section}&mode=practice&topic=${encodeURIComponent(t.topic)}&len=10` },
        el('div', { class: 'ti' },
          el('b', { text: topicHe(t.topic) }),
          el('small', { text: `${SECTION_META[t.section].he} · ${t.stat.correct}/${t.stat.n} נכונות` })),
        el('span', { class: 'chip ' + (t.acc < 0.5 ? 'bad' : t.acc < 0.75 ? '' : 'ok'), text: `${pct(t.stat.correct, t.stat.n)}%` }),
      ));
    }
    wrap.append(list);
  }

  /* ---- mistakes shortcut ---- */
  if (s.mistakes.length) {
    wrap.append(el('section', { class: 'card mt2' },
      el('div', { class: 'between' },
        el('h3', { text: '⚠️ חזרה על טעויות' }),
        el('span', { class: 'chip bad', text: `${s.mistakes.length} שאלות` })),
      el('p', { class: 'mute2', text: 'כל שאלה שטעית בה חוזרת לכאן עד שתענה עליה נכון.' }),
      el('a', { class: 'btn primary', href: '#/run?section=mistakes&mode=practice&len=10' }, 'תרגל את הטעויות'),
    ));
  }

  return wrap;
}

function lenBtn(section, len) {
  const label = len === 0 ? 'ללא הגבלה' : `${len} שאלות`;
  return el('a', { class: 'btn sm' + (len === 10 ? ' primary' : ''), href: `#/run?section=${section}&mode=practice&len=${len}` }, label);
}
