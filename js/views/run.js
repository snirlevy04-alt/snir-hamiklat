/* Question runner — adaptive practice and timed simulation */
import { el, $, mmss, pct, shuffle, toast, LETTERS, clamp } from '../util.js';
import * as store from '../store.js';
import { SECTION_META, SECTIONS } from '../store.js';
import {
  nextQuestion, presentOptions, retune, LEVEL_HE, estimateAbility,
  scoreItems, bandFor,
} from '../engine.js';
import { getBank, topicHe } from '../bank.js';
import { navigate, onLeave, refreshStreak } from '../main.js';
import { onAnswer, verdict } from '../snir.js';

/* Chapter layout for a full simulation.

   Mirrors the published AMIRNET (אמירנט) structure: six scored chapters,
   23 questions, 39 minutes of scored time, each chapter timed separately.
   The real exam adds one or two experimental chapters that carry at most
   one or two points, so the total sitting runs about 50 minutes. Those are
   not simulated here because they include listening and writing tasks.
   Source: מאל״ו / NITE, "מבנה הבחינה". */
export const SIM_BLUEPRINT = [
  { label: 'פרק 1 · השלמת משפטים', section: 'sentence', count: 4, minutes: 4 },
  { label: 'פרק 2 · השלמת משפטים', section: 'sentence', count: 4, minutes: 4 },
  { label: 'פרק 3 · הבנת הנקרא', section: 'reading', count: 5, minutes: 15 },
  { label: 'פרק 4 · ניסוח מחדש', section: 'restatement', count: 3, minutes: 6 },
  { label: 'פרק 5 · ניסוח מחדש', section: 'restatement', count: 3, minutes: 6 },
  { label: 'פרק 6 · השלמת משפטים', section: 'sentence', count: 4, minutes: 4 },
];

export const SIM_TOTALS = {
  questions: SIM_BLUEPRINT.reduce((a, b) => a + b.count, 0),
  minutes: SIM_BLUEPRINT.reduce((a, b) => a + b.minutes, 0),
};

export default async function run(params) {
  const mode = params.mode === 'sim' ? 'sim' : 'practice';
  return mode === 'sim' ? simRunner(params) : practiceRunner(params);
}

/* ============================================================
   Shared question rendering
   ============================================================ */
function sectionPool(section, topic) {
  const bank = getBank();
  let pool;
  if (section === 'mix' || !section) pool = bank.all;
  else if (section === 'mistakes') {
    const ids = new Set(store.get().mistakes.map((m) => m.id));
    pool = bank.all.filter((q) => ids.has(q.id));
  } else pool = bank[section] || [];
  if (topic) pool = pool.filter((q) => q.topic === topic);
  return pool;
}

function questionCard(q, view, { onPick, locked, chosen, showFeedback }) {
  const bank = getBank();
  const card = el('section', { class: 'card qwrap' });

  const meta = el('div', { class: 'qmeta' },
    el('span', { class: 'chip brand', text: SECTION_META[q.section].he }),
    el('span', { class: 'chip', text: topicHe(q.topic) }),
    el('span', { class: 'chip', text: `רמה ${q.level} · ${LEVEL_HE[q.level]}` }),
  );
  card.append(meta);

  if (q.section === 'reading' && q.passageId) {
    const p = bank.passageById[q.passageId];
    if (p) {
      card.append(el('div', { class: 'passage' },
        el('h4', { style: 'direction:ltr;text-align:left;margin-bottom:.6rem', text: p.title }),
        ...p.passage.map((para) => el('p', { text: para })),
      ));
    }
  }

  if (q.section === 'restatement') {
    card.append(el('div', { class: 'qlead', text: 'בחרו את המשפט שמנסח מחדש את המשפט הבא מבלי לשנות את משמעותו:' }));
  }

  card.append(el('div', { class: 'qtext', text: q.text }));

  const list = el('ul', { class: 'opts' });
  view.options.forEach((opt, i) => {
    const btn = el('button', {
      class: 'opt', type: 'button', disabled: locked,
      onclick: () => onPick(i),
    },
      el('span', { class: 'lt', text: LETTERS[i] }),
      el('span', { class: 'tx', text: opt }),
    );
    if (locked) {
      if (showFeedback && i === view.answer) btn.classList.add('correct');
      if (showFeedback && i === chosen && chosen !== view.answer) btn.classList.add('wrong');
      if (!showFeedback && i === chosen) btn.classList.add('picked');
    } else if (i === chosen) btn.classList.add('picked');
    list.append(el('li', null, btn));
  });
  card.append(list);
  return card;
}

function explanationBox(q, view, chosen) {
  const correct = chosen === view.answer;
  const box = el('div', { class: 'expl' },
    el('div', { class: 'verdict ' + (correct ? 'ok' : 'bad') },
      correct ? '✓ תשובה נכונה' : '✕ תשובה שגויה'),
    el('h4', { text: 'למה זו התשובה הנכונה' }),
    el('p', { class: 'why', text: q.explain }),
  );
  // Map shuffled positions back to the authored distractor notes.
  if (q.distractors && !correct && chosen != null) {
    const originalIndex = view.sourceIndex[chosen];
    const note = q.distractors[String(originalIndex)];
    if (note) {
      box.append(el('h4', { style: 'margin-top:.8rem', text: 'למה מה שבחרת נראה הגיוני — ואיפה זה נשבר' }),
        el('p', { class: 'why', text: note }));
    }
  }
  if (q.tip) box.append(el('p', { class: 'mute2', style: 'margin-top:.7rem', text: '💡 ' + q.tip }));
  return box;
}

/* ============================================================
   Practice mode
   ============================================================ */
async function practiceRunner(params) {
  const section = params.section || 'mix';
  const topic = params.topic ? decodeURIComponent(params.topic) : null;
  const lock = params.lock ? clamp(Number(params.lock), 1, 5) : null;
  const target = Number(params.len || 10);

  const pool = sectionPool(section, topic);
  const wrap = el('div');

  if (!pool.length) {
    return el('div', { class: 'empty' },
      el('div', { class: 'big', text: '🎉' }),
      el('h2', { text: 'אין כאן שאלות כרגע' }),
      el('p', { text: section === 'mistakes' ? 'יומן הטעויות ריק — כל הכבוד.' : 'נסה פרק אחר.' }),
      el('a', { class: 'btn primary mt', href: '#/practice' }, 'חזרה לתרגול'));
  }

  const ses = { answered: 0, correct: 0, startedAt: Date.now(), history: [], recent: [] };
  let q = null, view = null, chosen = null, locked = false, qStart = 0;

  const bar = el('div', { class: 'simbar' });
  const host = el('div');
  const foot = el('div', { class: 'row mt', style: 'justify-content:flex-end' });
  wrap.append(bar, host, foot);

  // Mixed sets take the section of the current question — which does not exist yet when the
  // first question is being picked.
  const sectionOf = () => (section === 'mix' || section === 'mistakes' ? q?.section : section);

  function level() {
    if (lock) return lock;
    const levels = store.get().levels;
    const sec = sectionOf();
    if (sec) return levels[sec] ?? 3;
    const all = SECTIONS.map((s) => levels[s]).filter(Number.isFinite);
    return all.length ? Math.round(all.reduce((a, b) => a + b, 0) / all.length) : 3;
  }

  function drawBar() {
    bar.replaceChildren(
      el('div', { class: 'row' },
        el('span', { class: 'chip brand', text: target ? `שאלה ${ses.answered + (locked ? 0 : 1)}/${target}` : `שאלה ${ses.answered + 1}` }),
        el('span', { class: 'chip ' + (ses.answered && ses.correct / ses.answered >= 0.7 ? 'ok' : ''), text: `${ses.correct}/${ses.answered} נכונות` }),
        lock ? el('span', { class: 'chip', text: `רמה נעולה ${lock}` })
             : el('span', { class: 'chip', text: `רמה ${level()}` }),
      ),
      el('button', { class: 'btn sm ghost', onclick: finish }, 'סיום וסיכום'),
    );
  }

  function nextItem() {
    chosen = null; locked = false;
    const exclude = ses.recent.slice(-6);
    q = nextQuestion(pool, { level: level(), excludeIds: exclude });
    if (!q) { finish(); return; }
    ses.recent.push(q.id);
    view = presentOptions(q, store.get().settings.shuffleOptions);
    qStart = Date.now();
    drawBar();
    host.replaceChildren(questionCard(q, view, { onPick, locked: false, chosen: null }));
    foot.replaceChildren();
  }

  function onPick(i) {
    if (locked) return;
    chosen = i;
    if (store.get().settings.instantFeedback) reveal();
    else {
      host.replaceChildren(questionCard(q, view, { onPick, locked: false, chosen }));
      foot.replaceChildren(el('button', { class: 'btn primary', onclick: reveal }, 'בדיקה'));
    }
  }

  function reveal() {
    if (locked) return;
    locked = true;
    const correct = chosen === view.answer;
    const seconds = (Date.now() - qStart) / 1000;

    ses.answered += 1;
    if (correct) ses.correct += 1;
    ses.history.push({ id: q.id, level: q.level, correct, section: q.section });

    store.recordAnswer({ q, correct, seconds, chosen: view.sourceIndex[chosen], mode: 'practice' });
    onAnswer(correct);
    const { changed } = lock ? { changed: 0 } : retune(sectionOf());
    refreshStreak();

    const card = questionCard(q, view, { onPick, locked: true, chosen, showFeedback: true });
    card.append(explanationBox(q, view, chosen));
    host.replaceChildren(card);
    drawBar();

    if (changed === 1) toast('🔼 עלית רמת קושי');
    if (changed === -1) toast('🔽 ירדת רמה — נחזק את היסודות');

    const isLast = target && ses.answered >= target;
    foot.replaceChildren(
      el('button', { class: 'btn primary', onclick: isLast ? finish : nextItem },
        isLast ? 'לסיכום' : 'לשאלה הבאה ←'),
    );
    foot.firstChild.focus();
  }

  function finish() {
    document.removeEventListener('keydown', keys);
    const seconds = (Date.now() - ses.startedAt) / 1000;
    if (ses.answered) {
      store.logSession({ kind: 'practice', section, total: ses.answered, correct: ses.correct, seconds });
    }
    wrap.replaceChildren(summary(ses, seconds, section));
  }

  function keys(e) {
    if (e.target.matches('input,textarea,select')) return;
    const n = Number(e.key);
    if (n >= 1 && n <= 4 && !locked) { e.preventDefault(); onPick(n - 1); return; }
    if ((e.key === 'Enter' || e.key === ' ') && locked) {
      e.preventDefault();
      foot.querySelector('button')?.click();
    }
  }
  document.addEventListener('keydown', keys);
  onLeave(() => document.removeEventListener('keydown', keys));

  nextItem();
  return wrap;
}

function summary(ses, seconds, section) {
  const acc = pct(ses.correct, ses.answered);
  const est = ses.history.length >= 4 ? scoreItems(ses.history) : null;
  const wrap = el('div', { class: 'qwrap' });

  wrap.append(el('section', { class: 'card center' },
    el('h1', { text: ses.answered ? 'סיימת 🎉' : 'יצאת מוקדם' }),
    ses.answered ? el('div', { class: 'ring', style: `--v:${acc}` },
      el('div', null, el('b', { text: acc + '%' }), el('span', { text: 'דיוק' }))) : null,
    ses.answered ? verdict(acc) : null,
    el('p', { class: 'muted', style: 'margin-top:.8rem', text: `${ses.correct} מתוך ${ses.answered} · ${mmss(seconds)}` }),
    est ? el('p', { class: 'chip brand', text: `ציון משוער לפי התרגול הזה: ${est}` }) : null,
  ));

  if (ses.answered) {
    const bySection = {};
    for (const h of ses.history) {
      const b = (bySection[h.section] ||= { n: 0, c: 0 });
      b.n += 1; if (h.correct) b.c += 1;
    }
    const list = el('div', { class: 'list' });
    for (const [sec, b] of Object.entries(bySection)) {
      list.append(el('div', { class: 'item' },
        el('div', { class: 'ti' }, el('b', { text: SECTION_META[sec].he }), el('small', { text: `${b.c}/${b.n}` })),
        el('span', { class: 'chip ' + (b.c / b.n >= 0.7 ? 'ok' : 'bad'), text: pct(b.c, b.n) + '%' })));
    }
    wrap.append(el('section', { class: 'card mt' }, el('h3', { text: 'פילוח לפי סוג שאלה' }), list));
  }

  wrap.append(el('div', { class: 'row mt', style: 'justify-content:center' },
    el('a', { class: 'btn primary', href: `#/run?section=${section}&mode=practice&len=10`, onclick: () => setTimeout(() => location.reload(), 0) }, 'סבב נוסף'),
    el('a', { class: 'btn', href: '#/practice' }, 'תפריט תרגול'),
    el('a', { class: 'btn ghost', href: '#/stats' }, 'ההתקדמות שלי'),
  ));
  return wrap;
}

/* ============================================================
   Simulation mode (stage-adaptive, timed)
   ============================================================ */
function buildChapter(bp, level, usedIds) {
  const bank = getBank();

  // A reading chapter is one passage plus the questions attached to it.
  if (bp.section === 'reading') {
    const fresh = bank.passages.filter((p) => !usedIds.has('passage:' + p.id));
    const pool = fresh.length ? fresh : bank.passages;
    const p = shuffle(pool).sort(
      (a, b) => Math.abs((a.level ?? 3) - level) - Math.abs((b.level ?? 3) - level)
    )[0];
    usedIds.add('passage:' + p.id);
    const qs = bank.reading.filter((q) => q.passageId === p.id).slice(0, bp.count);
    qs.forEach((q) => usedIds.add(q.id));
    return qs;
  }

  const pool = bank[bp.section].filter((q) => !usedIds.has(q.id));
  const picked = [];
  for (const lv of [level, level + 1, level - 1, level + 2, level - 2]) {
    if (picked.length >= bp.count) break;
    if (lv < 1 || lv > 5) continue;
    for (const q of shuffle(pool.filter((x) => x.level === lv))) {
      if (picked.length >= bp.count) break;
      if (usedIds.has(q.id)) continue;
      picked.push(q); usedIds.add(q.id);
    }
  }
  // Last resort: top up from anything left so a chapter is never short.
  for (const q of shuffle(pool)) {
    if (picked.length >= bp.count) break;
    if (usedIds.has(q.id)) continue;
    picked.push(q); usedIds.add(q.id);
  }
  return picked;
}

async function simRunner() {
  const wrap = el('div');
  const usedIds = new Set();
  const chapters = [];
  const answers = new Map(); // qid -> {chosen(original), correct, level, section}
  const views = new Map();
  const flagged = new Set();

  let ch = 0, idx = 0, tick = null, endsAt = 0;
  const startedAt = Date.now();

  // The real exam opens at medium difficulty. We start from the learner's own
  // level so the simulation is useful, but never below medium-minus-one.
  const s = store.get();
  const startLevel = clamp(Math.round(
    (s.levels.sentence + s.levels.restatement + s.levels.reading) / 3
  ) || 3, 2, 4);

  chapters.push({ ...SIM_BLUEPRINT[0], level: startLevel, items: buildChapter(SIM_BLUEPRINT[0], startLevel, usedIds) });

  const bar = el('div', { class: 'simbar' });
  const host = el('div');
  const foot = el('div', { class: 'row mt', style: 'justify-content:space-between' });
  wrap.append(bar, host, foot);

  function current() { return chapters[ch].items[idx]; }

  function viewFor(q) {
    if (!views.has(q.id)) views.set(q.id, presentOptions(q, store.get().settings.shuffleOptions));
    return views.get(q.id);
  }

  function startTimer() {
    endsAt = Date.now() + chapters[ch].minutes * 60000;
    clearInterval(tick);
    tick = setInterval(() => {
      const left = (endsAt - Date.now()) / 1000;
      const t = $('#simTimer');
      if (t) {
        t.textContent = mmss(left);
        t.classList.toggle('low', left <= 60);
      }
      if (left <= 0) { clearInterval(tick); toast('הזמן לפרק נגמר'); endChapter(); }
    }, 250);
  }

  function drawBar() {
    const items = chapters[ch].items;
    const dots = el('div', { class: 'dots' });
    items.forEach((q, i) => dots.append(el('button', {
      class: 'dot' + (i === idx ? ' cur' : answers.has(q.id) ? ' done' : '')
        + (flagged.has(q.id) ? ' flag' : ''),
      type: 'button',
      title: `שאלה ${i + 1}`,
      'aria-label': `מעבר לשאלה ${i + 1}`,
      onclick: () => { idx = i; draw(); },
    }, String(i + 1))));

    const steps = el('div', { class: 'steps' });
    SIM_BLUEPRINT.forEach((bp, i) => steps.append(el('i', {
      class: i === ch ? 'cur' : i < ch ? 'done' : '',
      title: bp.label,
    })));

    bar.replaceChildren(
      el('div', { class: 'row' },
        el('span', { class: 'chip brand', text: chapters[ch].label }),
        el('span', { class: 'chip', text: `רמה ${chapters[ch].level} · ${LEVEL_HE[chapters[ch].level]}` }),
        el('span', { class: 'chip', text: `${idx + 1}/${items.length}` }),
        el('span', { class: 'timer', id: 'simTimer', text: mmss((endsAt - Date.now()) / 1000) }),
        el('button', { class: 'btn sm danger', onclick: () => { if (confirm('לצאת מהסימולציה? התוצאות עד כה יחושבו.')) endAll(); } }, 'סיום'),
      ),
      steps,
      dots,
    );
  }

  function draw() {
    const q = current();
    const v = viewFor(q);
    const prev = answers.get(q.id);
    const items = chapters[ch].items;
    const allAnswered = items.every((x) => answers.has(x.id));
    const isLastChapter = ch === SIM_BLUEPRINT.length - 1;
    drawBar();

    const card = questionCard(q, v, {
      onPick: pickAnswer,
      locked: false,
      chosen: prev ? v.sourceIndex.indexOf(prev.chosen) : null,
      showFeedback: false,
    });
    card.append(el('div', { class: 'row', style: 'margin-top:.8rem' },
      el('button', {
        class: 'btn sm ghost' + (flagged.has(q.id) ? ' on' : ''),
        onclick: () => { flagged.has(q.id) ? flagged.delete(q.id) : flagged.add(q.id); draw(); },
      }, flagged.has(q.id) ? '🚩 מסומנת לחזרה' : '🏳️ סמן לחזרה')));
    host.replaceChildren(card);

    foot.replaceChildren(
      el('button', { class: 'btn', disabled: idx === 0, onclick: () => { idx -= 1; draw(); } }, '→ הקודמת'),
      el('button', {
        class: 'btn primary',
        // The real exam only lets you leave a chapter early once every
        // question in it has an answer.
        disabled: idx === items.length - 1 && !allAnswered,
        title: idx === items.length - 1 && !allAnswered
          ? 'אי אפשר לעבור לפרק הבא לפני שענית על כל השאלות בפרק' : '',
        onclick: advance,
      }, idx === items.length - 1
        ? (isLastChapter ? 'סיום הבחינה' : 'לפרק הבא ←')
        : 'הבאה ←'),
    );
  }

  function pickAnswer(i) {
    const q = current();
    const v = viewFor(q);
    answers.set(q.id, {
      chosen: v.sourceIndex[i],
      correct: i === v.answer,
      level: q.level,
      section: q.section,
    });
    draw();
  }

  function advance() {
    const items = chapters[ch].items;
    if (idx < items.length - 1) { idx += 1; draw(); return; }
    if (!items.every((q) => answers.has(q.id))) {
      toast('בבחינה האמיתית אפשר לעבור לפרק הבא רק אחרי מענה על כל השאלות');
      const miss = items.findIndex((q) => !answers.has(q.id));
      if (miss >= 0) { idx = miss; draw(); }
      return;
    }
    endChapter();
  }

  function endChapter() {
    clearInterval(tick);
    const items = chapters[ch].items;
    const got = items.filter((q) => answers.get(q.id)?.correct).length;

    if (ch === SIM_BLUEPRINT.length - 1) { endAll(); return; }

    // The exam re-estimates ability after every chapter and picks the next
    // chapter's difficulty from everything answered so far.
    const seen = chapters.flatMap((c) => c.items).map((q) => ({
      level: q.level,
      correct: !!answers.get(q.id)?.correct,
    }));
    const theta = estimateAbility(seen);
    const nextLevel = clamp(Math.round(theta + 3), 1, 5);

    const bp = SIM_BLUEPRINT[ch + 1];
    chapters.push({ ...bp, level: nextLevel, items: buildChapter(bp, nextLevel, usedIds) });

    const dir = nextLevel > chapters[ch].level ? '🔼 הפרק הבא קשה יותר'
      : nextLevel < chapters[ch].level ? '🔽 הפרק הבא קל יותר'
      : '➡️ הפרק הבא באותה רמה';

    host.replaceChildren(el('section', { class: 'card qwrap center' },
      el('h2', { text: `סיימת את ${chapters[ch].label}` }),
      el('p', { class: 'muted', text: `ענית נכון על ${got} מתוך ${items.length}.` }),
      el('p', { class: 'chip brand', style: 'margin-top:.6rem', text: `${dir} · רמה ${nextLevel} · ${LEVEL_HE[nextLevel]}` }),
      el('p', { class: 'mute2', style: 'margin-top:.8rem', text: `${bp.label} · ${bp.count} שאלות · ${bp.minutes} דקות. אין אפשרות לחזור לפרק שהסתיים.` }),
    ));
    bar.replaceChildren();
    foot.replaceChildren(el('button', {
      class: 'btn primary block', onclick: () => { ch += 1; idx = 0; startTimer(); draw(); },
    }, `התחל ${bp.label.split('·')[0].trim()} ←`));
  }

  function endAll() {
    clearInterval(tick);
    document.removeEventListener('keydown', keys);

    const all = chapters.flatMap((c) => c.items);
    const graded = all.map((q) => {
      const a = answers.get(q.id);
      return { id: q.id, level: q.level, section: q.section, correct: !!a?.correct, chosen: a?.chosen ?? null, answered: !!a };
    });
    const correct = graded.filter((g) => g.correct).length;
    const score = scoreItems(graded);

    const bySection = {};
    for (const g of graded) {
      const b = (bySection[g.section] ||= { n: 0, c: 0 });
      b.n += 1; if (g.correct) b.c += 1;
    }

    const seconds = (Date.now() - startedAt) / 1000;
    for (const g of graded) {
      const q = getBank().byId[g.id];
      if (q && g.answered) store.recordAnswer({ q, correct: g.correct, seconds: 0, chosen: g.chosen, mode: 'sim' });
    }
    store.logSim({ score, correct, total: graded.length, bySection, seconds });
    store.logSession({ kind: 'sim', section: 'mix', total: graded.length, correct, seconds });
    refreshStreak();

    wrap.replaceChildren(simResults({ score, correct, graded, bySection, seconds }));
  }

  function keys(e) {
    if (e.target.matches('input,textarea,select')) return;
    const n = Number(e.key);
    if (n >= 1 && n <= 4) { e.preventDefault(); pickAnswer(n - 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); advance(); }
    if (e.key === 'ArrowRight' && idx > 0) { e.preventDefault(); idx -= 1; draw(); }
  }
  document.addEventListener('keydown', keys);
  onLeave(() => { clearInterval(tick); document.removeEventListener('keydown', keys); });

  startTimer();
  draw();
  return wrap;
}

function simResults({ score, correct, graded, bySection, seconds }) {
  const band = bandFor(score);
  const target = store.get().profile.targetScore;
  const wrap = el('div', { class: 'qwrap' });

  wrap.append(el('section', { class: 'card center' },
    el('h1', { text: 'תוצאות הסימולציה' }),
    el('div', { class: 'ring', style: `--v:${((score - 50) / 100) * 100}` },
      el('div', null, el('b', { text: score }), el('span', { text: 'ציון משוער' }))),
    verdict(pct(correct, graded.length)),
    el('p', { class: 'chip brand', style: 'margin-top:.8rem', text: band.he + (band.note ? ` · ${band.note}` : '') }),
    el('p', { class: 'muted', style: 'margin-top:.6rem', text: `${correct}/${graded.length} נכונות · ${mmss(seconds)}` }),
    score >= target
      ? el('p', { class: 'chip ok', text: `עברת את היעד שלך (${target}) 🎯` })
      : el('p', { class: 'chip', text: `${target - score} נקודות מהיעד שהגדרת` }),
    el('p', { class: 'mute2', style: 'margin-top:.9rem' },
      'הציון הוא הערכה סטטיסטית מתוך התרגול שלך (מודל Rasch) ולא ציון רשמי של מאל״ו. '
      + 'סיווג הרמה הוא הערכה בלבד — כל מוסד לימודים קובע בעצמו אילו ציונים מזכים בפטור או ברמה.'),
  ));

  const list = el('div', { class: 'list' });
  for (const [sec, b] of Object.entries(bySection)) {
    list.append(el('div', { class: 'item' },
      el('div', { class: 'ti' }, el('b', { text: SECTION_META[sec].he }), el('small', { text: `${b.c}/${b.n} נכונות` })),
      el('span', { class: 'chip ' + (b.c / b.n >= 0.7 ? 'ok' : b.c / b.n >= 0.5 ? '' : 'bad'), text: pct(b.c, b.n) + '%' })));
  }
  const blank = graded.filter((g) => !g.answered).length;
  wrap.append(el('section', { class: 'card mt' },
    el('h3', { text: 'פילוח לפי סוג שאלה' }),
    list,
    blank
      ? el('p', { class: 'chip bad', style: 'margin-top:.7rem', text: `${blank} שאלות נשארו בלי תשובה — בבחינה זה נחשב טעות. תמיד נחש.` })
      : el('p', { class: 'chip ok', style: 'margin-top:.7rem', text: 'ענית על כל השאלות — בדיוק מה שצריך לעשות בבחינה 👌' }),
  ));

  /* full review */
  const review = el('section', { class: 'card mt' }, el('h3', { text: 'סקירת כל השאלות' }));
  graded.forEach((g, i) => {
    const q = getBank().byId[g.id];
    if (!q) return;
    const v = presentOptions(q, false);
    const mark = !g.answered ? '⃠' : g.correct ? '✓' : '✕';
    const det = el('details', { class: 'acc' },
      el('summary', { text: `${mark} שאלה ${i + 1} · ${SECTION_META[q.section].he} · ${topicHe(q.topic)}` }));
    const body = el('div');
    body.append(el('p', { class: 'qtext', style: 'font-size:1rem', text: q.text }));
    q.options.forEach((opt, oi) => {
      const cls = oi === q.answer ? 'chip ok' : oi === g.chosen ? 'chip bad' : 'chip';
      body.append(el('div', { style: 'margin-bottom:.3rem' },
        el('span', { class: cls, text: LETTERS[oi] }),
        el('span', { style: 'direction:ltr;display:inline-block;margin-inline-start:.4rem', text: opt })));
    });
    body.append(el('p', { class: 'why', style: 'margin-top:.6rem', text: q.explain }));
    det.append(body);
    review.append(det);
  });
  wrap.append(review);

  wrap.append(el('div', { class: 'row mt', style: 'justify-content:center' },
    el('button', { class: 'btn primary', onclick: () => location.reload() }, 'סימולציה נוספת'),
    el('a', { class: 'btn', href: '#/mistakes' }, 'יומן טעויות'),
    el('a', { class: 'btn ghost', href: '#/stats' }, 'ההתקדמות שלי'),
  ));
  return wrap;
}
