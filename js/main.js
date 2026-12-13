/* Snir HaMiklat — bootstrap + hash router */
import { $, $$, toast } from './util.js';
import * as store from './store.js';
import { loadBank } from './bank.js';
import { face, startPeeks } from './snir.js';

import home from './views/home.js';
import practice from './views/practice.js';
import run from './views/run.js';
import simulation from './views/simulation.js';
import vocab from './views/vocab.js';
import mistakes from './views/mistakes.js';
import stats from './views/stats.js';
import plan from './views/plan.js';
import tips from './views/tips.js';
import settings from './views/settings.js';

const ROUTES = {
  '/': home,
  '/practice': practice,
  '/run': run,
  '/simulation': simulation,
  '/vocab': vocab,
  '/mistakes': mistakes,
  '/stats': stats,
  '/plan': plan,
  '/tips': tips,
  '/settings': settings,
};

/* ---------- theme ---------- */
export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = theme === 'light' ? '#f3f6fd' : '#0b1220';
}

/* ---------- router ---------- */
function parseHash() {
  const raw = location.hash.slice(1) || '/';
  const [path, qs = ''] = raw.split('?');
  const params = Object.fromEntries(new URLSearchParams(qs));
  return { path: path === '' ? '/' : path.replace(/\/$/, '') || '/', params };
}

export function navigate(path, params = {}) {
  const qs = new URLSearchParams(params).toString();
  location.hash = `#${path}${qs ? '?' + qs : ''}`;
}

/** Views register a teardown so timers never outlive their screen. */
let cleanup = null;
export function onLeave(fn) { cleanup = fn; }

let rendering = false;
async function render() {
  if (rendering) return;
  rendering = true;

  if (cleanup) { try { cleanup(); } catch { /* ignore */ } cleanup = null; }

  const { path, params } = parseHash();
  const view = ROUTES[path] || ROUTES['/'];
  const main = $('#main');

  try {
    const node = await view(params);
    main.replaceChildren(node);
  } catch (err) {
    console.error(err);
    const card = Object.assign(document.createElement('div'), {
      className: 'card center',
      innerHTML: `<h2>משהו השתבש — גם למלך זה קורה</h2><p class="muted"></p>
                  <a class="btn primary" href="#/">חזרה לבית</a>`,
    });
    card.querySelector('p').textContent = err.message;
    card.prepend(face('tongue', { size: 84 }));
    main.replaceChildren(card);
  }

  // Highlight the active nav entry for the top-level section.
  const top = '/' + (path.split('/')[1] || '');
  const active = path === '/run' ? (params.mode === 'sim' ? '/simulation' : '/practice') : top;
  $$('[data-route]').forEach((a) => a.classList.toggle('active', a.dataset.route === active));

  closeNav();
  main.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  refreshStreak();
  rendering = false;
}

export function refreshStreak() {
  const v = store.liveStreak();
  const el = $('#streakVal');
  if (el) el.textContent = v;
  const chip = $('#streakChip');
  if (chip) chip.style.opacity = v ? '1' : '.45';
}

/* ---------- mobile nav ---------- */
function openNav() {
  $('#sidenav').classList.add('open');
  $('#scrim').hidden = false;
  $('#navToggle').setAttribute('aria-expanded', 'true');
}
function closeNav() {
  $('#sidenav')?.classList.remove('open');
  const s = $('#scrim'); if (s) s.hidden = true;
  $('#navToggle')?.setAttribute('aria-expanded', 'false');
}

/* ---------- boot ---------- */
async function boot() {
  const s = store.get();
  applyTheme(s.settings.theme);

  try {
    await loadBank();
  } catch (err) {
    $('#boot').innerHTML =
      `<div class="card" style="max-width:420px"><h2>לא הצלחתי לטעון את מאגר השאלות</h2>
       <p class="muted">${err.message}</p>
       <p class="mute2">בדוק שיש חיבור לאינטרנט, ואז נסה לרענן את הדף.</p><button class="btn primary" onclick="location.reload()">נסה שוב</button></div>`;
    return;
  }

  $('#boot').remove();
  $('#app').hidden = false;

  $('#themeToggle').addEventListener('click', () => {
    const next = store.get().settings.theme === 'dark' ? 'light' : 'dark';
    store.update((st) => { st.settings.theme = next; });
    applyTheme(next);
  });
  $('#navToggle').addEventListener('click', () => {
    $('#sidenav').classList.contains('open') ? closeNav() : openNav();
  });
  $('#scrim').addEventListener('click', closeNav);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeNav(); });

  window.addEventListener('hashchange', render);
  await render();
  startPeeks();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* offline mode is optional */ });
  }

  window.addEventListener('online', () => toast('חזרת לרשת'));
  window.addEventListener('offline', () => toast('אין חיבור — האפליקציה ממשיכה לעבוד'));
}

boot();
