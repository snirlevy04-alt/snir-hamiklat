/* Strategy guide */
import { el } from '../util.js';
import { getBank } from '../bank.js';

export default async function tips(params) {
  const groups = getBank().tips;
  const wrap = el('div');

  wrap.append(el('h1', { text: '💡 טיפים ואסטרטגיה' }),
    el('p', { class: 'muted', text: 'לא כמה שאלות פתרת — מה למדת מהן. כל הסעיפים כאן מכוונים לאמירנט ספציפית.' }));

  wrap.append(el('section', { class: 'card', style: 'margin-bottom:1rem' },
    el('h3', { text: '📋 עובדות הבחינה (לפי מאל״ו)' }),
    el('div', { class: 'list' },
      ...[
        ['מבנה', '7–8 פרקים, כ-50 דקות. 23 שאלות מנוקדות ב-39 דקות + פרקי ניסוי'],
        ['סוגי שאלות', 'השלמת משפטים, ניסוח מחדש, הבנת הנקרא'],
        ['התאמה אישית', 'הפרק הראשון בינוני; אחרי כל פרק הרמה מוערכת מחדש'],
        ['ניווט', 'חופשי בתוך פרק, חד-כיווני בין פרקים. זמן לא נצבר'],
        ['ניקוד', 'סולם 50–150. שאלה ללא תשובה = טעות'],
        ['מועד נוסף', 'לפחות 35 יום בין בחינה לבחינה'],
        ['תוצאות', 'ציון זמני על המסך, ציון סופי תוך עד 10 ימי עבודה'],
      ].map(([k, v]) => el('div', { class: 'item' },
        el('div', { class: 'ti' }, el('b', { text: k }), el('small', { text: v })))),
    ),
    el('p', { class: 'mute2', style: 'margin-top:.8rem' },
      'כדאי לפתור גם את הבחינות לדוגמה הרשמיות והחינמיות של מאל״ו: '),
    el('a', {
      class: 'btn sm', href: 'https://amirnet-practice.nite.org.il/amirnet.html',
      target: '_blank', rel: 'noopener noreferrer',
    }, 'בחינות תרגול רשמיות ↗'),
  ));

  const nav = el('div', { class: 'row', style: 'margin-bottom:1rem' });
  for (const g of groups) {
    nav.append(el('a', { class: 'btn sm' + (params.g === g.id ? ' primary' : ''), href: `#/tips?g=${g.id}` }, `${g.icon} ${g.title}`));
  }
  nav.append(el('a', { class: 'btn sm' + (!params.g ? ' primary' : ''), href: '#/tips' }, 'הכול'));
  wrap.append(nav);

  const shown = params.g ? groups.filter((g) => g.id === params.g) : groups;
  for (const g of shown) {
    wrap.append(el('h2', { class: 'mt2', text: `${g.icon} ${g.title}` }));
    if (g.intro) wrap.append(el('p', { class: 'mute2', text: g.intro }));
    for (const item of g.items) {
      const det = el('details', { class: 'acc', open: shown.length === 1 });
      det.append(el('summary', { text: item.q }));
      const body = el('div');
      for (const p of item.a) {
        if (typeof p === 'string') body.append(el('p', { text: p }));
        else if (p.list) body.append(el('ul', { style: 'margin:.3rem 0 .6rem;padding-inline-start:1.1rem' },
          ...p.list.map((li) => el('li', { text: li, style: 'margin-bottom:.25rem' }))));
        else if (p.en) body.append(el('p', { class: 'why', style: 'background:var(--surface);padding:.6rem .8rem;border-radius:10px', text: p.en }));
      }
      det.append(body);
      wrap.append(det);
    }
  }

  return wrap;
}
