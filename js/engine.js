/* Snir HaMiklat — adaptive engine, scoring, spaced repetition */
import { clamp, shuffle } from './util.js';
import * as store from './store.js';

/* =========================================================
   1. Adaptive difficulty (5 levels, rolling-window driven)
   ========================================================= */
export const LEVELS = [1, 2, 3, 4, 5];
export const LEVEL_HE = { 1: 'קל', 2: 'קל-בינוני', 3: 'בינוני', 4: 'מאתגר', 5: 'קשה' };

const WINDOW_MIN = 5;   // minimum answers before the level may move
const UP_AT = 0.8;      // accuracy that promotes
const DOWN_AT = 0.4;    // accuracy that demotes

/**
 * Re-evaluate a section's difficulty from its rolling window.
 * Mirrors the behaviour of a stage-adaptive engine: it reacts to a trend,
 * never to a single answer.
 * @returns {{level:number, changed:-1|0|1}}
 */
export function retune(section) {
  const s = store.get();
  const w = s.windows[section] || [];
  let level = s.levels[section] ?? 3;
  let changed = 0;

  if (w.length >= WINDOW_MIN) {
    const acc = w.reduce((a, b) => a + b, 0) / w.length;
    if (acc >= UP_AT && level < 5) { level += 1; changed = 1; }
    else if (acc <= DOWN_AT && level > 1) { level -= 1; changed = -1; }
    if (changed) s.windows[section] = [];
  }
  store.setLevel(section, level);
  return { level, changed };
}

export function windowAccuracy(section) {
  const w = store.get().windows[section] || [];
  if (!w.length) return null;
  return w.reduce((a, b) => a + b, 0) / w.length;
}

/* =========================================================
   2. Question selection
   ========================================================= */

/**
 * Pick the next question for practice.
 * Priority: unseen at the target level → unseen at a neighbouring level →
 * least-recently-answered (weakest first). Never repeats the previous item.
 */
export function nextQuestion(pool, { level, excludeIds = [] } = {}) {
  const seen = store.get().seen;
  const avail = pool.filter((q) => !excludeIds.includes(q.id));
  if (!avail.length) return null;

  const byDistance = (lv) => avail.filter((q) => q.level === lv);
  const order = [level, level + 1, level - 1, level + 2, level - 2]
    .filter((l) => l >= 1 && l <= 5);

  for (const lv of order) {
    const bucket = byDistance(lv);
    const unseen = bucket.filter((q) => !seen[q.id]);
    if (unseen.length) return shuffle(unseen)[0];
  }

  // Everything seen: resurface the weakest / oldest items.
  const scored = avail.map((q) => {
    const s = seen[q.id] || { n: 0, correct: 0, lastTs: 0 };
    const accuracy = s.n ? s.correct / s.n : 0;
    const ageHours = (Date.now() - (s.lastTs || 0)) / 3600000;
    const levelGap = Math.abs((q.level ?? 3) - level);
    return { q, weight: (1 - accuracy) * 3 + Math.min(ageHours / 24, 5) - levelGap };
  }).sort((a, b) => b.weight - a.weight);

  const top = scored.slice(0, Math.max(3, Math.ceil(scored.length * 0.2)));
  return shuffle(top)[0].q;
}

/** Shuffle answer options while keeping the correct index aligned. */
export function presentOptions(q, doShuffle = true) {
  const idx = q.options.map((_, i) => i);
  const order = doShuffle ? shuffle(idx) : idx;
  return {
    options: order.map((i) => q.options[i]),
    answer: order.indexOf(q.answer),
    sourceIndex: order,
  };
}

/* =========================================================
   3. Scoring — Rasch (1PL) ability estimate mapped to 50–150
   ========================================================= */

/** Item difficulty on the logit scale: level 1 → -2, level 5 → +2. */
const bOf = (level) => ((clamp(level ?? 3, 1, 5) - 3) * 1.0);

/**
 * Maximum-likelihood ability estimate via Newton–Raphson.
 * @param {{level:number, correct:boolean}[]} items
 */
export function estimateAbility(items) {
  if (!items.length) return 0;
  const n = items.length;
  const right = items.filter((i) => i.correct).length;

  // All-right / all-wrong have no finite MLE — clamp to the scale edges.
  if (right === 0) return -2.6;
  if (right === n) return 2.6;

  let theta = 0;
  for (let iter = 0; iter < 40; iter++) {
    let num = 0, den = 0;
    for (const it of items) {
      const p = 1 / (1 + Math.exp(-(theta - bOf(it.level))));
      num += (it.correct ? 1 : 0) - p;
      den += p * (1 - p);
    }
    if (den < 1e-6) break;
    const step = clamp(num / den, -1, 1);
    theta += step;
    if (Math.abs(step) < 1e-4) break;
  }
  return clamp(theta, -2.6, 2.6);
}

/** Amiram-style 50–150 band. Centre 100 ≈ average ability. */
export function abilityToScore(theta) {
  return clamp(Math.round(100 + theta * 19), 50, 150);
}

export function scoreItems(items) {
  return abilityToScore(estimateAbility(items));
}

/**
 * University English levels. מאל״ו publishes the 50–150 score but deliberately
 * does not publish a score→level table, because every institution sets its own
 * cutoffs. These bands are the ranges published by several universities
 * (תל אביב, העברית, בן גוריון) and are shown as an estimate only.
 */
export const BANDS = [
  { min: 134, he: 'פטור מלא',              note: 'ברוב המוסדות' },
  { min: 120, he: 'מתקדמים ב׳',            note: '120–133' },
  { min: 100, he: 'מתקדמים א׳',            note: '100–119' },
  { min: 85,  he: 'בסיסי',                 note: '85–99' },
  { min: 70,  he: 'טרום בסיסי ב׳',         note: '70–84' },
  { min: 50,  he: 'טרום בסיסי א׳',         note: '50–69' },
];

export const bandFor = (score) => BANDS.find((b) => score >= b.min) || BANDS[BANDS.length - 1];

/* =========================================================
   4. Vocabulary spaced repetition (SM-2 variant)
   ========================================================= */
export const GRADES = { again: 0, hard: 3, good: 4, easy: 5 };
const DAY = 86400000;

export function reviewWord(wordId, grade) {
  const s = store.get();
  const card = schedule(s.vocab[wordId] || newCard(), grade);
  s.vocab[wordId] = card;
  store.save();
  return card;
}

/** What reviewWord would do for this grade, without saving — used to label the buttons. */
export function previewReview(wordId, grade) {
  return schedule(store.get().vocab[wordId] || newCard(), grade);
}

const newCard = () => ({ ease: 2.5, interval: 0, reps: 0, lapses: 0, due: 0, seen: 0 });

/**
 * Pure scheduling step. "again" brings the word back in ~8 minutes; hard / good / easy
 * always give strictly increasing day intervals so the three answers mean different things
 * (first success: 1 / 2 / 4 days, afterwards scaled by the previous interval and the ease).
 */
function schedule(prev, grade, now = Date.now()) {
  const card = { ...prev, seen: prev.seen + 1 };

  if (grade < GRADES.hard) {
    card.reps = 0;
    card.lapses += 1;
    card.ease = clamp(card.ease - 0.2, 1.3, 2.8);
    card.interval = 0;
    card.due = now + 8 * 60000;
    return card;
  }

  card.reps += 1;
  card.ease = clamp(card.ease + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)), 1.3, 2.8);

  let hard, good, easy;
  if (card.reps === 1) {
    [hard, good, easy] = [1, 2, 4];
  } else {
    const last = Math.max(1, prev.interval);
    hard = Math.max(last + 1, Math.round(last * 1.2));
    good = Math.max(hard + 1, Math.round(last * prev.ease));
    easy = Math.max(good + 1, Math.round(last * prev.ease * 1.3));
  }
  const days = grade === GRADES.hard ? hard : grade === GRADES.easy ? easy : good;
  card.interval = clamp(days, 1, 365);
  card.due = now + card.interval * DAY;
  return card;
}

export function dueWords(words, limit = 20) {
  const v = store.get().vocab;
  const now = Date.now();
  const due = words.filter((w) => v[w.id] && v[w.id].due <= now);
  const fresh = words.filter((w) => !v[w.id]);
  return [...due, ...shuffle(fresh)].slice(0, limit);
}

export function vocabStats(words) {
  const v = store.get().vocab;
  const now = Date.now();
  let learning = 0, known = 0, due = 0;
  for (const w of words) {
    const c = v[w.id];
    if (!c) continue;
    if (c.interval >= 21) known += 1; else learning += 1;
    if (c.due <= now) due += 1;
  }
  return { total: words.length, learning, known, due, untouched: words.length - learning - known };
}
