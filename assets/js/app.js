// Router and app shell.
import * as api from './api.js';
import { $, $$, applySettings, closeSheet, get, set, icon } from './ui.js';
import { initPlayer } from './player.js';
import { renderReader, openWord } from './reader.js';
import { renderSearch, renderRoot, renderRoots, renderLemma, smartSearch } from './search.js';
import { renderHome, renderLive, renderApi } from './pages.js';
import { initShare, updateShare } from './share.js';
import { renderSecret, SECRET_WORD } from './secret.js';

const isSecret = (q) => String(q || '').toLowerCase().replace(/\s+/g, '') === SECRET_WORD;

const app = $('#app');

const routes = [
  [/^\/?$/, () => renderHome(app), ''],
  [/^\/sourate\/(\d+)(?:\/(\d+))?$/, (m) => renderReader(app, +m[1], m[2] ? +m[2] : null), 'lire'],
  [/^\/recherche$/, (m, p) => renderSearch(app, p), 'recherche'],
  [/^\/racines$/, () => renderRoots(app), 'racines'],
  [/^\/racine\/(.+)$/, (m, p) => renderRoot(app, decodeURIComponent(m[1]), p), 'racines'],
  [/^\/lemme\/(.+)$/, (m) => renderLemma(app, decodeURIComponent(m[1])), 'recherche'],
  [/^\/direct$/, () => renderLive(app), 'direct'],
  [/^\/api$/, () => renderApi(app), 'api'],
  [/^\/pour-toi$/, () => renderSecret(app), 'secret'],
];

let lastPath = null;
async function route() {
  const raw = location.hash.slice(1) || '/';
  const [path, query = ''] = raw.split('?');
  const params = new URLSearchParams(query);
  if (path === '/recherche' && isSecret(params.get('q'))) { location.replace('#/pour-toi'); return; }
  closeSheet();
  for (const [re, fn, nav] of routes) {
    const m = path.match(re);
    if (!m) continue;
    $$('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.nav === nav));
    const sameSurah = lastPath && path.startsWith('/sourate/') && lastPath.split('/')[2] === path.split('/')[2] && $('#verses');
    lastPath = path;
    if (sameSurah && m[2]) {
      const v = document.getElementById(`v-${m[2]}`);
      if (v) { v.scrollIntoView({ block: 'center', behavior: 'smooth' }); v.classList.remove('flash'); void v.offsetWidth; v.classList.add('flash'); return; }
    }
    document.title = titleFor(nav);
    await fn(m, params);
    return;
  }
  location.replace('#/');
}

const titleFor = (nav) => ({ lire: 'Lire', recherche: 'Rechercher', racines: 'Racines', direct: 'En direct', api: 'Sources et API', secret: 'Pour toi' }[nav] || 'Le Coran') + ' — وسيمة Wassima';

window.addEventListener('hashchange', route);
window.addEventListener('hashchange', updateShare);

// Global delegated handlers
document.addEventListener('click', (e) => {
  const w = e.target.closest('.w[data-loc]');
  if (w) { openWord(w.dataset.loc); return; }
  if (e.target.closest('#scrim, .sheet-close')) closeSheet();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeSheet();
  if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) {
    e.preventDefault();
    $('#nav-q').focus();
  }
});

document.addEventListener('smart-search', async (e) => {
  const q = String(e.detail || '').trim();
  if (!q) return;
  if (isSecret(q)) { location.hash = '#/pour-toi'; return; }
  // Surah name typed in Latin script?
  try {
    const n = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/^(al|an|ar|as|at|ad|az|ash|adh)[-\s]/, '').replace(/[-'’\s]/g, '');
    const chs = await api.chapters();
    const hit = chs.find((c) => n(c.name) === n(q));
    if (hit) { location.hash = `#/sourate/${hit.id}`; return; }
  } catch { /* fall through */ }
  smartSearch(q);
});

$('#nav-search').onsubmit = (e) => {
  e.preventDefault();
  document.dispatchEvent(new CustomEvent('smart-search', { detail: $('#nav-q').value }));
  $('#nav-q').blur();
};

const THEMES = ['auto', 'light', 'dark'];
$('#theme').innerHTML = icon('moon');
$('#theme').onclick = () => {
  const next = THEMES[(THEMES.indexOf(get('theme')) + 1) % THEMES.length];
  set('theme', next);
  $('#theme').title = `Thème : ${{ auto: 'automatique', light: 'clair', dark: 'sombre' }[next]}`;
};

applySettings();
initPlayer();
initShare();
route();
