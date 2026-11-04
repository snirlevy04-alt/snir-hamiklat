/* Snir HaMiklat — persistent state (localStorage, offline-first) */
import { dayKey, daysBetween, clamp } from './util.js';

const KEY = 'snir-hamiklat:v1';
export const SECTIONS = ['sentence', 'restatement', 'reading'];

export const SECTION_META = {
  sentence:    { he: 'השלמת משפטים', en: 'Sentence Completion', icon: '✍️' },
  restatement: { he: 'ניסוח מחדש',   en: 'Restatements',        icon: '🔁' },
  reading:     { he: 'הבנת הנקרא',   en: 'Reading Comprehension', icon: '📖' },
  vocab:       { he: 'אוצר מילים',   en: 'Vocabulary',          icon: '🧠' },
};

function fresh() {
  return {
    v: 1,
    profile: { name: '', targetScore: 120, examDate: '', dailyGoal: 20 },
    settings: { theme: 'dark', instantFeedback: true, shuffleOptions: true, showTimerInPractice: false },
    levels: { sentence: 3, restatement: 3, reading: 3 },
    windows: { sentence: [], restatement: [], reading: [] },
    seen: {},
    topics: {},
    mistakes: [],
    sessions: [],
    sims: [],
    vocab: {},
    days: {},
    streak: { current: 0, best: 0, lastDay: '' },
  };
}

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const parsed = JSON.parse(raw);
    return deepMerge(fresh(), parsed);
  } catch {
    return fresh();
  }
}

function deepMerge(base, over) {
  if (over === null || over === undefined) return base;
  if (Array.isArray(base)) return Array.isArray(over) ? over : base;
  if (typeof base !== 'object') return typeof over === typeof base ? over : base;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) {
    out[k] = k in base ? deepMerge(base[k], v) : v;
  }
  return out;
}

let saveTimer;
export function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch { /* quota exceeded — keep running in memory */ }
  }, 120);
}

export const get = () => state;

export function update(fn) {
  fn(state);
  save();
  return state;
}

export function resetAll() {
  state = fresh();
  localStorage.removeItem(KEY);
  save();
}

export function exportJSON() {
  return JSON.stringify(state, null, 2);
}

export function importJSON(text) {
  const parsed = JSON.parse(text);
  if (typeof parsed !== 'object' || parsed === null) throw new Error('bad file');
  state = deepMerge(fresh(), parsed);
  save();
}

/* ---------- daily activity + streak ---------- */
export function touchDay(answered = 0, correct = 0, seconds = 0) {
  const k = dayKey();
  const d = (state.days[k] ||= { answered: 0, correct: 0, seconds: 0 });
  d.answered += answered;
  d.correct += correct;
  d.seconds += seconds;

  const st = state.streak;
  if (st.lastDay !== k) {
    const gap = st.lastDay ? daysBetween(st.lastDay, k) : null;
    st.current = gap === 1 ? st.current + 1 : 1;
    st.lastDay = k;
    st.best = Math.max(st.best, st.current);
  }
  save();
}

/** Streak is stale if the user missed yesterday and today. */
export function liveStreak() {
  const st = state.streak;
  if (!st.lastDay) return 0;
  const gap = daysBetween(st.lastDay, dayKey());
  return gap <= 1 ? st.current : 0;
}

export function todayStats() {
  return state.days[dayKey()] || { answered: 0, correct: 0, seconds: 0 };
}

/* ---------- per-question history ---------- */
export function recordAnswer({ q, correct, seconds, chosen, mode }) {
  const s = (state.seen[q.id] ||= { n: 0, correct: 0, lastTs: 0, lastCorrect: null });
  s.n += 1;
  if (correct) s.correct += 1;
  s.lastTs = Date.now();
  s.lastCorrect = correct;

  const topic = q.topic || 'general';
  const t = (state.topics[topic] ||= { n: 0, correct: 0, section: q.section });
  t.n += 1;
  if (correct) t.correct += 1;
  t.section = q.section;

  if (correct) {
    const i = state.mistakes.findIndex((m) => m.id === q.id);
    if (i >= 0) state.mistakes.splice(i, 1);
  } else {
    const i = state.mistakes.findIndex((m) => m.id === q.id);
    const entry = { id: q.id, section: q.section, topic, ts: Date.now(), chosen, level: q.level };
    if (i >= 0) state.mistakes[i] = entry; else state.mistakes.unshift(entry);
    if (state.mistakes.length > 400) state.mistakes.length = 400;
  }

  if (mode !== 'sim' && SECTIONS.includes(q.section)) {
    const w = (state.windows[q.section] ||= []);
    w.push(correct ? 1 : 0);
    if (w.length > 12) w.shift();
  }
  touchDay(1, correct ? 1 : 0, seconds || 0);
  return state;
}

export function logSession(entry) {
  state.sessions.unshift({ ts: Date.now(), ...entry });
  if (state.sessions.length > 200) state.sessions.length = 200;
  save();
}

export function logSim(entry) {
  state.sims.unshift({ ts: Date.now(), ...entry });
  if (state.sims.length > 60) state.sims.length = 60;
  save();
}

export function setLevel(section, level) {
  state.levels[section] = clamp(level, 1, 5);
  save();
}
