// Shared renderers: edition pickers, Arabic word rendering, paginated verse lists.
import * as api from './api.js';
import { esc, get, loading, errorBox, $, $$ } from './ui.js';
import { toArabicDigits } from './arabic.js';

const LANG_FR = {
  French: 'Français', English: 'Anglais', Arabic: 'Arabe', Spanish: 'Espagnol', German: 'Allemand',
  Turkish: 'Turc', Urdu: 'Ourdou', Indonesian: 'Indonésien', Italian: 'Italien', Portuguese: 'Portugais',
  Russian: 'Russe', Persian: 'Persan', Dutch: 'Néerlandais', Bengali: 'Bengali', Chinese: 'Chinois',
  Japanese: 'Japonais', Malay: 'Malais', Swahili: 'Swahili', Albanian: 'Albanais', Bosnian: 'Bosniaque',
  Hindi: 'Hindi', Korean: 'Coréen', Polish: 'Polonais', Swedish: 'Suédois', Somali: 'Somali',
  Hausa: 'Haoussa', Amazigh: 'Amazigh', Berber: 'Berbère', Kurdish: 'Kurde', Uzbek: 'Ouzbek',
  Tamil: 'Tamoul', Thai: 'Thaï', Vietnamese: 'Vietnamien', Romanian: 'Roumain', Czech: 'Tchèque',
};
export const langName = (l) => LANG_FR[l] || l;

const LANG_ISO = {
  French: 'fr', English: 'en', Arabic: 'ar', Spanish: 'es', German: 'de', Turkish: 'tr', Urdu: 'ur',
  Indonesian: 'id', Italian: 'it', Portuguese: 'pt', Russian: 'ru', Persian: 'fa', Dutch: 'nl', Bengali: 'bn',
  Chinese: 'zh-CN', Japanese: 'ja', Malay: 'ms', Swahili: 'sw', Albanian: 'sq', Bosnian: 'bs', Hindi: 'hi',
  Korean: 'ko', Polish: 'pl', Swedish: 'sv', Somali: 'so', Hausa: 'ha', Kurdish: 'ku', Uzbek: 'uz', Tamil: 'ta',
  Thai: 'th', Vietnamese: 'vi', Romanian: 'ro', Czech: 'cs', Norwegian: 'no', Finnish: 'fi', Ukrainian: 'uk',
  Azerbaijani: 'az', Kazakh: 'kk', Tajik: 'tg', Pashto: 'ps', Sindhi: 'sd', Amharic: 'am', Yoruba: 'yo',
  Bulgarian: 'bg', Macedonian: 'mk', Hungarian: 'hu', Greek: 'el', Hebrew: 'iw', Tagalog: 'tl', Malayalam: 'ml',
  Gujarati: 'gu', Marathi: 'mr', Telugu: 'te', Kannada: 'kn', Sinhala: 'si', Nepali: 'ne', Punjabi: 'pa',
  Uyghur: 'ug', Tatar: 'tt', Chechen: 'ce', Georgian: 'ka', Croatian: 'hr', Serbian: 'sr', Slovak: 'sk',
};
/** ISO code of an edition's language, e.g. "fra-muhammadhameedu" -> "fr". */
export async function editionIso(id) {
  try {
    const e = (await api.editions()).find((x) => x.id === id);
    if (e && LANG_ISO[e.language]) return LANG_ISO[e.language];
  } catch { /* fall through */ }
  return { fra: 'fr', eng: 'en', spa: 'es', deu: 'de', tur: 'tr', urd: 'ur', ind: 'id', ita: 'it', por: 'pt', rus: 'ru' }[id.slice(0, 3)] || 'en';
}

let editionOptions = null;
export async function editionOptionsHTML() {
  if (editionOptions) return editionOptions;
  const eds = await api.editions();
  const groups = new Map();
  for (const e of eds) {
    if (!groups.has(e.language)) groups.set(e.language, []);
    groups.get(e.language).push(e);
  }
  const order = ['French', 'English', 'Arabic', 'Spanish', 'German', 'Turkish', 'Italian', 'Portuguese', 'Urdu', 'Indonesian'];
  const langs = [...groups.keys()].sort((a, b) => {
    const ia = order.indexOf(a), ib = order.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return langName(a).localeCompare(langName(b), 'fr');
  });
  editionOptions = langs.map((l) => `<optgroup label="${esc(langName(l))}">${groups.get(l)
    .sort((a, b) => a.author.localeCompare(b.author))
    .map((e) => `<option value="${esc(e.id)}">${esc(e.author)}${e.id.endsWith('-la') || e.id.endsWith('-lad') ? ' (latin)' : ''}</option>`).join('')}</optgroup>`).join('');
  return editionOptions;
}

export async function editionSelect(el, value, { none = false } = {}) {
  try {
    el.innerHTML = (none ? '<option value="">Aucune</option>' : '') + await editionOptionsHTML();
  } catch {
    el.innerHTML = `<option value="fra-muhammadhameedu">Hamidullah (français)</option><option value="eng-ummmuhammad">Saheeh International</option>`;
  }
  el.value = value || '';
}

export async function editionLabel(id) {
  try {
    const e = (await api.editions()).find((x) => x.id === id);
    return e ? `${e.author} · ${langName(e.language)}` : id;
  } catch { return id; }
}

export const isRTL = (id) => /^(ara|urd|fas|per|kur|pus|uig|div|heb|snd)/.test(id);

export function surahTitle(c) {
  return `${c.id}. ${c.name}`;
}

export function arabicWordsHTML(words, highlight = null, s = 0, a = 0) {
  return words.map((w, i) => {
    const pos = i + 1;
    const hl = highlight?.has(pos) ? ' hl' : '';
    return `<span class="w${hl}" data-loc="${s}:${a}:${pos}">${esc(w[0] ?? w)}</span>`;
  }).join(' ');
}

export const verseEnd = (n) => `<span class="ayah-no" aria-label="verset ${n}">${toArabicDigits(n)}</span>`;

/**
 * Paginated list of verses.
 * items: [{ key: "s:a", words: Set<int>|null }]
 * opts.trHighlight(text) -> html, opts.edition, opts.pageSize
 */
export async function renderVerseList(container, items, opts = {}) {
  const size = opts.pageSize || 20;
  let page = 0;
  const pages = Math.max(1, Math.ceil(items.length / size));
  const edition = opts.edition || get('tr1');
  const chs = await api.chapters().catch(() => []);

  async function draw() {
    const slice = items.slice(page * size, page * size + size);
    container.innerHTML = loading();
    try {
      const surahs = [...new Set(slice.map((it) => +it.key.split(':')[0]))];
      const [morphs, trs] = await Promise.all([
        Promise.all(surahs.map((s) => api.morph(s))),
        opts.trFull ? null : Promise.all(surahs.map((s) => api.translation(edition, s).catch(() => ({})))),
      ]);
      const M = Object.fromEntries(surahs.map((s, i) => [s, morphs[i]]));
      const T = opts.trFull ? null : Object.fromEntries(surahs.map((s, i) => [s, trs[i]]));
      const rtl = isRTL(edition);
      container.innerHTML = `
        <ol class="results">${slice.map((it) => {
          const [s, a] = it.key.split(':').map(Number);
          const words = M[s]?.[a] || [];
          const tr = opts.trFull ? opts.trFull.get(it.key) : T[s]?.[a];
          const name = chs[s - 1] ? `${chs[s - 1].name}` : `Sourate ${s}`;
          return `<li class="result">
            <a class="result-key" href="#/sourate/${s}/${a}"><span>${esc(name)}</span><strong>${s}:${a}</strong></a>
            <p class="ar" dir="rtl" lang="ar">${arabicWordsHTML(words, it.words, s, a)} ${verseEnd(a)}</p>
            ${tr ? `<p class="tr" ${rtl ? 'dir="rtl"' : ''}>${opts.trHighlight ? opts.trHighlight(tr) : esc(tr)}</p>` : ''}
          </li>`;
        }).join('')}</ol>
        ${pages > 1 ? `<nav class="pager">
          <button class="btn" data-p="prev" ${page === 0 ? 'disabled' : ''}>Précédent</button>
          <span>Page ${page + 1} / ${pages}</span>
          <button class="btn" data-p="next" ${page >= pages - 1 ? 'disabled' : ''}>Suivant</button>
        </nav>` : ''}`;
      $$('[data-p]', container).forEach((b) => {
        b.onclick = () => {
          page += b.dataset.p === 'next' ? 1 : -1;
          draw();
          container.scrollIntoView({ block: 'start', behavior: 'smooth' });
        };
      });
    } catch (e) {
      container.innerHTML = errorBox(e);
    }
  }
  if (!items.length) {
    container.innerHTML = '<p class="empty">Aucun résultat.</p>';
    return;
  }
  await draw();
}

/** Group "s:a:w" positions into verse items with highlighted word sets. */
export function groupPositions(positions) {
  const map = new Map();
  for (const p of positions) {
    const [s, a, w] = p.split(':');
    const k = `${s}:${a}`;
    if (!map.has(k)) map.set(k, new Set());
    map.get(k).add(+w);
  }
  return [...map].map(([key, words]) => ({ key, words }));
}

/** 114-bar distribution chart. */
export function distributionHTML(positions, chs = []) {
  const counts = new Array(114).fill(0);
  for (const p of positions) counts[+p.split(':')[0] - 1]++;
  const max = Math.max(...counts, 1);
  return `<div class="dist" role="img" aria-label="Répartition par sourate">${counts.map((c, i) =>
    `<a href="#/sourate/${i + 1}" class="bar" style="--h:${(c / max) * 100}%" title="${esc(chs[i]?.name || `Sourate ${i + 1}`)} : ${c}"></a>`).join('')}</div>
    <div class="dist-axis"><span>1</span><span>114</span></div>`;
}

export function statsHTML(stats) {
  return `<dl class="stats">${stats.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
}
