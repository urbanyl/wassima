// Small DOM helpers, settings, side sheet, icons.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICONS = {
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>',
  pause: '<path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" fill="currentColor"/>',
  prev: '<path d="M6 5h2v14H6zM20 5v14L9 12z" fill="currentColor"/>',
  next: '<path d="M16 5h2v14h-2zM4 5v14l11-7z" fill="currentColor"/>',
  close: '<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.8" fill="none"/>',
  repeat: '<path d="M4 11V9a3 3 0 0 1 3-3h11m-3-3 3 3-3 3M20 13v2a3 3 0 0 1-3 3H6m3 3-3-3 3-3" stroke="currentColor" stroke-width="1.7" fill="none"/>',
  search: '<circle cx="10.5" cy="10.5" r="6" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M15 15l5 5" stroke="currentColor" stroke-width="1.8"/>',
  book: '<path d="M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z" stroke="currentColor" stroke-width="1.6" fill="none"/>',
  copy: '<rect x="8" y="8" width="11" height="11" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M5 15V5h10" stroke="currentColor" stroke-width="1.6" fill="none"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" stroke="currentColor" stroke-width="1.6" fill="none"/>',
  speaker: '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="1.6" fill="none"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" stroke="currentColor" stroke-width="1.6" fill="none"/>',
  arrow: '<path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="1.8" fill="none"/>',
  back: '<path d="M15 6l-6 6 6 6" stroke="currentColor" stroke-width="1.8" fill="none"/>',
};
export const icon = (name) => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">${ICONS[name]}</svg>`;

/* ---------- Settings (persisted) ---------- */
const DEFAULTS = {
  tr1: 'fra-muhammadhameedu',
  tr2: 'eng-ummmuhammad',
  reciter: 'ar.alafasy',
  tafsir: 169,
  arSize: 30,
  showTr2: true,
  theme: 'auto',
};
let settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('coran:settings') || '{}') };
export const get = (k) => settings[k];
export function set(k, v) {
  settings[k] = v;
  localStorage.setItem('coran:settings', JSON.stringify(settings));
  applySettings();
}
export function applySettings() {
  document.documentElement.style.setProperty('--ar-size', `${settings.arSize}px`);
  document.documentElement.dataset.theme = settings.theme;
}

/* ---------- Side sheet ---------- */
export function openSheet(title, html) {
  const sheet = $('#sheet');
  $('.sheet-title', sheet).textContent = title;
  $('.sheet-body', sheet).innerHTML = html;
  sheet.hidden = false;
  $('#scrim').hidden = false;
  requestAnimationFrame(() => sheet.classList.add('open'));
  return $('.sheet-body', sheet);
}
export function closeSheet() {
  const sheet = $('#sheet');
  sheet.classList.remove('open');
  $('#scrim').hidden = true;
  setTimeout(() => { if (!sheet.classList.contains('open')) sheet.hidden = true; }, 200);
}

export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.hidden = true; }, 2200);
}

/* ---------- HTML sanitiser for third-party rich text (tafsir) ---------- */
const ALLOWED = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'B', 'I', 'EM', 'STRONG', 'BR', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'SPAN', 'DIV']);
export function sanitize(html) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 1) {
        if (!ALLOWED.has(child.tagName)) {
          if (['SCRIPT', 'STYLE', 'IFRAME', 'SUP'].includes(child.tagName)) child.remove();
          else child.replaceWith(...child.childNodes);
          continue;
        }
        for (const a of [...child.attributes]) child.removeAttribute(a.name);
        walk(child);
      } else if (child.nodeType !== 3) child.remove();
    }
  };
  const root = doc.body.firstChild;
  walk(root);
  return root.innerHTML;
}
/** Keep only bare <em> highlight tags from search APIs. */
export const keepEm = (s) => esc(String(s ?? '').replace(/<(?!\/?em>)[^>]*>/g, '')).replace(/&lt;(\/?)em&gt;/g, '<$1mark>');

export const POS = {
  N: 'Nom', V: 'Verbe', P: 'Particule', PN: 'Nom propre', ADJ: 'Adjectif', PRON: 'Pronom',
  DEM: 'Démonstratif', REL: 'Pronom relatif', T: 'Adverbe de temps', LOC: 'Adverbe de lieu',
  ACT_PCPL: 'Participe actif', PASS_PCPL: 'Participe passif', VN: 'Nom verbal', NEG: 'Négation',
  ACC: 'Particule d’accusatif', COND: 'Condition', CONJ: 'Conjonction', SUB: 'Subordination',
  RES: 'Restriction', CERT: 'Certitude', INTG: 'Interrogation', PRO: 'Prohibition', RET: 'Rétraction',
  EXP: 'Exception', EXL: 'Explication', AMD: 'Correction', ANS: 'Réponse', INC: 'Commencement',
  INT: 'Interprétation', FUT: 'Futur', EXH: 'Exhortation', SUR: 'Surprise', ATT: 'Attention',
  AVR: 'Aversion', INL: 'Lettres initiales', SUP: 'Supplément', NV: 'Nom verbal', IMPN: 'Nom impératif',
};

export function loading(text = 'Chargement…') {
  return `<div class="loading"><span class="spinner"></span>${esc(text)}</div>`;
}
export function errorBox(e) {
  return `<div class="error"><strong>Impossible de charger.</strong><br>${esc(e?.message || e)}</div>`;
}
