/* Snir HaMiklat — question bank loader */

const FILES = {
  sentence: 'data/sentence.json',
  restatement: 'data/restatement.json',
  reading: 'data/reading.json',
  vocab: 'data/vocab.json',
  tips: 'data/tips.json',
};

/**
 * Vocabulary difficulty tiers. Each word in vocab.json has a 1–5 `level`;
 * levels 1–2 are easy, 3–4 are medium, 5 is hard (C1–C2 / top-band exam words).
 * A word may set an explicit `"diff": "easy" | "medium" | "hard"` to override that mapping.
 */
export const DIFFS = ['easy', 'medium', 'hard'];
export const DIFF_HE = { easy: 'קל', medium: 'בינוני', hard: 'קשה' };
export const DIFF_CLS = { easy: 'ok', medium: 'warn', hard: 'bad' };
const diffOf = (w) => (DIFFS.includes(w.diff) ? w.diff
  : (w.level ?? 3) <= 2 ? 'easy' : (w.level ?? 3) <= 4 ? 'medium' : 'hard');

let cache = null;
let loading = null;

async function fetchJSON(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

export async function loadBank() {
  if (cache) return cache;
  if (loading) return loading;

  loading = (async () => {
    const [sentence, restatement, reading, vocab, tips] = await Promise.all(
      Object.values(FILES).map(fetchJSON)
    );

    const sentenceQs = sentence.map((q) => ({ ...q, section: 'sentence' }));
    const restatementQs = restatement.map((q) => ({ ...q, section: 'restatement' }));

    // Flatten passages into individually selectable questions that keep a
    // back-reference to their passage.
    const passages = reading;
    const readingQs = [];
    for (const p of passages) {
      for (const q of p.questions) {
        readingQs.push({
          ...q,
          section: 'reading',
          level: q.level ?? p.level,
          topic: q.type ? `reading:${q.type}` : 'reading:general',
          passageId: p.id,
        });
      }
    }

    cache = {
      sentence: sentenceQs,
      restatement: restatementQs,
      reading: readingQs,
      passages,
      passageById: Object.fromEntries(passages.map((p) => [p.id, p])),
      vocab: vocab.map((w) => ({ ...w, diff: diffOf(w) })),
      tips,
      all: [...sentenceQs, ...restatementQs, ...readingQs],
      byId: {},
    };
    for (const q of cache.all) cache.byId[q.id] = q;
    return cache;
  })();

  return loading;
}

export const getBank = () => cache;

export function poolFor(section) {
  if (!cache) return [];
  if (section === 'all') return cache.all;
  return cache[section] || [];
}

/** Every distinct topic tag, with its section and item count. */
export function topicIndex() {
  const map = new Map();
  for (const q of cache?.all || []) {
    const key = q.topic || 'general';
    const e = map.get(key) || { topic: key, section: q.section, count: 0 };
    e.count += 1;
    map.set(key, e);
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

export const TOPIC_HE = {
  'grammar:tense': 'זמנים',
  'grammar:conditional': 'משפטי תנאי',
  'grammar:preposition': 'מילות יחס',
  'grammar:connector': 'מילות קישור',
  'grammar:relative': 'פסוקיות זיקה',
  'grammar:passive': 'קול סביל',
  'grammar:comparative': 'השוואה',
  'grammar:word-form': 'צורת המילה',
  'grammar:modal': 'פעלים מודאליים',
  'grammar:agreement': 'התאם',
  'grammar:inversion': 'היפוך תחבירי',
  'grammar:subjunctive': 'צורת ה-subjunctive',
  'vocab:context': 'אוצר מילים בהקשר',
  'vocab:collocation': 'צירופי מילים',
  'vocab:phrasal': 'פעלים מורכבים',
  'logic:cause': 'סיבה ותוצאה',
  'logic:contrast': 'ניגוד',
  'logic:condition': 'תנאי',
  'logic:concession': 'ויתור',
  'logic:scope': 'היקף והסתייגות',
  'logic:paraphrase': 'ניסוח מחדש',
  'reading:main-idea': 'רעיון מרכזי',
  'reading:detail': 'פרט מפורש',
  'reading:inference': 'הסקה',
  'reading:vocabulary': 'מילה בהקשר',
  'reading:purpose': 'מטרת הכותב',
  'reading:tone': 'נימת הכותב',
  'reading:structure': 'מבנה הקטע',
  'reading:general': 'הבנת הנקרא',
};

export const topicHe = (t) => TOPIC_HE[t] || t;

export const POS_HE = { verb: 'פועל', noun: 'שם עצם', 'adj.': 'שם תואר', 'adv.': 'תואר הפועל' };
export const posHe = (p) => POS_HE[p] || p;
