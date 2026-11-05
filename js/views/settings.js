/* Settings, backup, install */
import { el, toast } from '../util.js';
import * as store from '../store.js';
import { applyTheme } from '../main.js';
import { getBank } from '../bank.js';
import { face, peek } from '../snir.js';

let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; });

export default async function settings() {
  const s = store.get();
  const bank = getBank();
  const wrap = el('div');

  wrap.append(el('h1', { text: '⚙️ הגדרות' }));

  /* ---- preferences ---- */
  wrap.append(el('section', { class: 'card' },
    el('h3', { text: 'תצוגה ותרגול' }),
    toggle('מצב כהה', s.settings.theme === 'dark', (on) => {
      const theme = on ? 'dark' : 'light';
      store.update((st) => { st.settings.theme = theme; });
      applyTheme(theme);
    }),
    toggle('משוב מיידי בתרגול', s.settings.instantFeedback, (on) => {
      store.update((st) => { st.settings.instantFeedback = on; });
    }, 'כבוי = קודם בוחרים, אחר כך לוחצים "בדיקה" — קרוב יותר לתחושת המבחן.'),
    toggle('ערבוב סדר התשובות', s.settings.shuffleOptions, (on) => {
      store.update((st) => { st.settings.shuffleOptions = on; });
    }, 'מונע שינון של מיקום התשובה הנכונה.'),
  ));

  /* ---- the king ---- */
  wrap.append(el('section', { class: 'card mt' },
    el('div', { class: 'king' },
      face('ferry', { size: 64, crown: true }),
      el('div', null,
        el('h3', { text: '👑 המלך' }),
        el('p', { class: 'mute2', text: 'שניר, מלך האנגלית של המזרח התיכון, מלווה אותך באפליקציה.' }))),
    toggle('שניר מגיב לתשובות', s.settings.snirReacts, (on) => {
      store.update((st) => { st.settings.snirReacts = on; });
    }, 'אחרי כל תשובה — בפינה העליונה, לשנייה וחצי, בלי להסתיר את השאלה.'),
    toggle('שניר מציץ מדי פעם', s.settings.snirPeeks, (on) => {
      store.update((st) => { st.settings.snirPeeks = on; });
      if (on) setTimeout(peek, 300);
    }, 'מקצה המסך, פעם בכמה דקות. אפשר ללחוץ עליו. לא מופיע בזמן סימולציה.'),
  ));

  /* ---- install ---- */
  wrap.append(el('section', { class: 'card mt' },
    el('h3', { text: '📲 התקנה על המכשיר' }),
    el('p', { class: 'mute2', text: 'אפשר להתקין את שניר מלך המקלט כאפליקציה — היא תעבוד גם בלי אינטרנט, במסך מלא, מכל מכשיר.' }),
    el('button', {
      class: 'btn primary', onclick: async () => {
        if (!deferredPrompt) {
          toast('באייפון: שיתוף ← הוספה למסך הבית');
          return;
        }
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        deferredPrompt = null;
        toast(outcome === 'accepted' ? 'הותקן! 🎉' : 'אפשר תמיד להתקין בהמשך');
      },
    }, 'התקן עכשיו'),
    el('p', { class: 'mute2', style: 'margin-top:.6rem' },
      'אייפון/אייפד: פתח בספארי ← כפתור שיתוף ← "הוספה למסך הבית". אנדרואיד/מחשב: תפריט הדפדפן ← "התקנת אפליקציה".'),
  ));

  /* ---- data ---- */
  wrap.append(el('section', { class: 'card mt' },
    el('h3', { text: '💾 הנתונים שלך' }),
    el('p', { class: 'mute2', text: 'הכול נשמר מקומית במכשיר הזה בלבד — אין שרת ואין חשבון. כדי לעבור למכשיר אחר, ייצא קובץ וייבא אותו שם.' }),
    el('div', { class: 'row' },
      el('button', {
        class: 'btn', onclick: () => {
          const blob = new Blob([store.exportJSON()], { type: 'application/json' });
          const a = el('a', {
            href: URL.createObjectURL(blob),
            download: `snir-hamiklat-${new Date().toISOString().slice(0, 10)}.json`,
          });
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 2000);
          toast('הקובץ ירד');
        },
      }, '⬇️ ייצוא גיבוי'),
      el('label', { class: 'btn', style: 'cursor:pointer' }, '⬆️ ייבוא גיבוי',
        el('input', {
          type: 'file', accept: 'application/json', style: 'display:none',
          onchange: async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              store.importJSON(await f.text());
              toast('יובא בהצלחה');
              setTimeout(() => location.reload(), 600);
            } catch { toast('קובץ לא תקין'); }
          },
        })),
    ),
    el('div', { class: 'row mt' },
      el('button', {
        class: 'btn danger', onclick: () => {
          if (!confirm('לאפס את כל ההתקדמות? אי אפשר לבטל.')) return;
          if (!confirm('בטוח? כל הסטטיסטיקות, הטעויות והמילים יימחקו.')) return;
          store.resetAll();
          location.hash = '#/';
          location.reload();
        },
      }, '🗑️ איפוס כל ההתקדמות')),
  ));

  /* ---- about ---- */
  const counts = {
    sentence: bank.sentence.length,
    restatement: bank.restatement.length,
    reading: bank.reading.length,
    passages: bank.passages.length,
    vocab: bank.vocab.length,
  };
  wrap.append(el('section', { class: 'card mt' },
    el('h3', { text: 'על האפליקציה' }),
    el('p', { class: 'mute2', text: `שניר מלך המקלט · מאגר נוכחי: ${counts.sentence} השלמת משפטים · ${counts.restatement} ניסוח מחדש · ${counts.reading} שאלות הבנת הנקרא על ${counts.passages} קטעים · ${counts.vocab} מילים.` }),
    el('p', { class: 'mute2', text: 'כל השאלות, הקטעים וההסברים נכתבו במיוחד לאפליקציה הזו בהשראת הסגנון ורמות הקושי של הבחינה. הן אינן שאלות רשמיות של מאל״ו, והציון המוצג הוא הערכה סטטיסטית בלבד.' }),
  ));

  return wrap;
}

function toggle(label, checked, onChange, hint) {
  const input = el('input', {
    type: 'checkbox', role: 'switch', checked,
    onchange: (e) => onChange(e.target.checked),
  });
  return el('div', { class: 'switch' },
    el('div', null, el('div', { text: label, style: 'font-weight:600' }),
      hint ? el('small', { class: 'mute2', text: hint }) : null),
    input);
}
