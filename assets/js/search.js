// Search: Arabic words, roots, lemmas, translations (any of 490+ editions), meaning (Quran.com).
import * as api from './api.js';
import { $, $$, esc, get, loading, errorBox, keepEm, POS } from './ui.js';
import { editionSelect, renderVerseList, groupPositions, distributionHTML, statsHTML, isRTL } from './common.js';
import { variants, parseRootInput, rootKey, isArabic, foldLatin, spacedRoot, normalize } from './arabic.js';

const MODES = [
  ['mot', 'Mot arabe'],
  ['racine', 'Racine'],
  ['lemme', 'Lemme'],
  ['traduction', 'Traduction'],
  ['sens', 'Sens'],
];

const HINTS = {
  mot: 'Un mot ou une expression en arabe, avec ou sans voyelles. Ex. : رحمة · الصبر · يا أيها الذين آمنوا',
  racine: 'Une racine en arabe ou en translittération Buckwalter. Ex. : رحم · ر ح م · rHm · Sbr',
  lemme: 'La forme de dictionnaire d’un mot. Ex. : كتاب · رحيم · قال',
  traduction: 'Recherche exacte dans la traduction choisie (n’importe quelle langue). Ex. : patience · miséricorde',
  sens: 'Recherche par le sens, multilingue, via Quran.com. Ex. : le paradis · prière du vendredi · Moïse',
};

export async function renderSearch(el, params) {
  const mode = params.get('mode') || 'mot';
  const q = params.get('q') || '';
  el.innerHTML = `
  <section class="wrap page-head">
    <h1>Rechercher.</h1>
    <p class="lead">Mot exact, racine trilitère, lemme, traduction ou sens. Tout le Coran, dans plus de 90 langues.</p>
  </section>
  <section class="wrap">
    <div class="tabs" role="tablist">${MODES.map(([m, l]) => `<button role="tab" data-mode="${m}" aria-selected="${m === mode}">${l}</button>`).join('')}</div>
    <form class="search-form" id="sf">
      <div class="search-row">
        <input id="q" name="q" type="search" autocomplete="off" value="${esc(q)}" placeholder="Rechercher…" ${['mot', 'racine', 'lemme'].includes(mode) ? 'dir="auto"' : ''}>
        <button class="btn primary" type="submit">Rechercher</button>
      </div>
      <div class="opts" id="opts"></div>
      <p class="hint">${esc(HINTS[mode])}</p>
    </form>
    <div id="summary"></div>
    <div id="results"></div>
  </section>`;

  const opts = $('#opts', el);
  if (mode === 'mot') {
    opts.innerHTML = `
      <label>Correspondance<select name="match">
        <option value="exact">Mot exact</option><option value="start">Commence par</option><option value="contains">Contient</option>
      </select></label>
      <label class="check"><input type="checkbox" name="vowels"> Respecter les voyelles</label>`;
    opts.querySelector('[name=match]').value = params.get('match') || 'exact';
    opts.querySelector('[name=vowels]').checked = params.get('vowels') === '1';
  } else if (mode === 'traduction') {
    opts.innerHTML = `
      <label>Traduction<select name="ed"></select></label>
      <label class="check"><input type="checkbox" name="whole"> Mot entier</label>
      <label class="check"><input type="checkbox" name="accents"> Respecter les accents</label>`;
    await editionSelect(opts.querySelector('[name=ed]'), params.get('ed') || get('tr1'));
    opts.querySelector('[name=whole]').checked = params.get('whole') !== '0';
    opts.querySelector('[name=accents]').checked = params.get('accents') === '1';
  } else if (mode === 'sens') {
    opts.innerHTML = `<label>Langue des résultats<select name="lang">
      ${[['fr', 'Français'], ['en', 'Anglais'], ['ar', 'Arabe'], ['es', 'Espagnol'], ['de', 'Allemand'], ['tr', 'Turc'], ['id', 'Indonésien'], ['ur', 'Ourdou'], ['ru', 'Russe'], ['it', 'Italien']]
        .map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>`;
    opts.querySelector('[name=lang]').value = params.get('lang') || 'fr';
  }

  $$('.tabs button', el).forEach((b) => {
    b.onclick = () => {
      const p = new URLSearchParams({ mode: b.dataset.mode });
      const v = $('#q', el).value.trim();
      if (v) p.set('q', v);
      location.hash = `#/recherche?${p}`;
    };
  });
  $('#sf', el).onsubmit = (e) => {
    e.preventDefault();
    const p = new URLSearchParams({ mode });
    for (const [k, v] of new FormData(e.target)) if (v !== '') p.set(k, v);
    for (const cb of $$('input[type=checkbox]', e.target)) p.set(cb.name, cb.checked ? '1' : '0');
    location.hash = `#/recherche?${p}`;
  };
  if (!q) { $('#q', el).focus(); return; }

  const summary = $('#summary', el), results = $('#results', el);
  try {
    if (mode === 'mot') await searchWord(q, params, summary, results);
    else if (mode === 'racine') await searchRoot(q, summary, results);
    else if (mode === 'lemme') await searchLemma(q, summary, results);
    else if (mode === 'traduction') await searchTranslation(q, params, summary, results);
    else await searchMeaning(q, params, summary, results);
  } catch (e) {
    results.innerHTML = errorBox(e);
  }
}

/* ---------- Arabic word / phrase ---------- */
let corpus = null; // [{s,a,words:[[variant...]...], forms:[...]}]
async function loadCorpus(onProgress) {
  if (corpus) return corpus;
  const parts = await api.allMorph(onProgress);
  corpus = { loose: [], vowels: [] };
  parts.forEach((m, i) => {
    for (const [a, ws] of Object.entries(m)) {
      corpus.loose.push({ s: i + 1, a: +a, forms: ws.map((w) => w[0]), n: ws.map((w) => variants(w[0])) });
      corpus.vowels.push({ s: i + 1, a: +a, n: ws.map((w) => variants(w[0], true)) });
    }
  });
  return corpus;
}

async function searchWord(q, params, summary, results) {
  results.innerHTML = loading('Indexation du texte coranique…');
  await loadCorpus((p) => { const l = $('.loading', results); if (l) l.lastChild.textContent = `Indexation du texte coranique… ${Math.round(p * 100)} %`; });
  const vowels = params.get('vowels') === '1';
  const match = params.get('match') || 'exact';
  const qWords = q.trim().split(/\s+/).map((w) => normalize(w, vowels));
  const test = (vs, t) => vs.some((v) => (match === 'exact' ? v === t : match === 'start' ? v.startsWith(t) : v.includes(t)));
  const positions = [];
  const forms = new Map();
  const list = vowels ? corpus.vowels : corpus.loose;
  let occ = 0;
  if (qWords.length === 1) {
    list.forEach((verse, idx) => {
      verse.n.forEach((vs, i) => {
        if (!test(vs, qWords[0])) return;
        positions.push(`${verse.s}:${verse.a}:${i + 1}`);
        const f = corpus.loose[idx].forms[i];
        forms.set(f, (forms.get(f) || 0) + 1);
      });
    });
    occ = positions.length;
  } else {
    // Phrases are matched with spaces removed, because Uthmani script joins some
    // words that modern spelling separates (يَٰٓأَيُّهَا = يا أيها).
    // Where one word ends in alef and the next starts with one (يا + أيها), Uthmani
    // writing may merge them: try both the separate and the merged spelling.
    let needles = [qWords[0]];
    for (const w of qWords.slice(1)) {
      needles = needles.flatMap((n) => (n.endsWith('ا') && w.startsWith('ا') ? [n + w, n + w.slice(1)] : [n + w]));
    }
    needles = needles.slice(0, 16);
    list.forEach((verse) => {
      for (const [pick, needle] of [0, 1].flatMap((p) => needles.map((nd) => [p, nd]))) {
        const parts = verse.n.map((vs) => vs[Math.min(pick, vs.length - 1)]);
        const starts = [];
        let joined = '';
        for (const p of parts) { starts.push(joined.length); joined += p; }
        const wordAt = (off) => { let i = 0; while (i + 1 < starts.length && starts[i + 1] <= off) i++; return i; };
        let from = 0, hit = false;
        for (;;) {
          const at = joined.indexOf(needle, from);
          if (at < 0) break;
          from = at + 1;
          const end = at + needle.length;
          const wStart = wordAt(at), wEnd = wordAt(end - 1);
          if (match !== 'contains' && starts[wStart] !== at) continue;
          if (match === 'exact' && (starts[wEnd + 1] ?? joined.length) !== end) continue;
          for (let w = wStart; w <= wEnd; w++) positions.push(`${verse.s}:${verse.a}:${w + 1}`);
          occ++;
          hit = true;
        }
        if (hit) break;
      }
    });
  }
  const items = groupPositions([...new Set(positions)]);
  const chs = await api.chapters().catch(() => []);
  summary.innerHTML = statsHTML([
    ['Occurrences', occ.toLocaleString('fr')],
    ['Versets', items.length.toLocaleString('fr')],
    ['Sourates', new Set(items.map((i) => i.key.split(':')[0])).size],
  ]) + (forms.size > 1 ? `<p class="small">Formes trouvées :</p><div class="chips">${[...forms].sort((a, b) => b[1] - a[1]).slice(0, 60)
    .map(([f, n]) => `<a class="chip" lang="ar" href="#/recherche?mode=mot&match=exact&vowels=1&q=${encodeURIComponent(f)}">${esc(f)} <span>${n}</span></a>`).join('')}</div>` : '')
    + (positions.length ? distributionHTML(positions, chs) : '');
  await renderVerseList(results, items);
}

/* ---------- Roots ---------- */
function findRoots(rootsObj, q) {
  const key = rootKey(parseRootInput(q));
  if (!key) return [];
  const all = Object.keys(rootsObj);
  const exact = all.filter((r) => rootKey(r) === key);
  const partial = all.filter((r) => !exact.includes(r) && rootKey(r).includes(key));
  return [...exact, ...partial.sort((a, b) => rootsObj[b].n - rootsObj[a].n)];
}

async function searchRoot(q, summary, results) {
  results.innerHTML = loading();
  const roots = await api.roots();
  const found = findRoots(roots, q);
  if (found.length && rootKey(found[0]) === rootKey(parseRootInput(q))) {
    location.replace(`#/racine/${encodeURIComponent(found[0])}`);
    return;
  }
  summary.innerHTML = '';
  results.innerHTML = found.length
    ? `<p class="small">Racines proches de « ${esc(parseRootInput(q))} » :</p>${rootGrid(found.slice(0, 120), roots)}`
    : `<p class="empty">Aucune racine ne correspond. <a href="#/racines">Parcourir les ${Object.keys(roots).length.toLocaleString('fr')} racines</a>.</p>`;
}

export const rootGrid = (list, roots) => `<div class="root-grid">${list.map((r) =>
  `<a href="#/racine/${encodeURIComponent(r)}"><span lang="ar">${esc(spacedRoot(r))}</span><small>${roots[r].n.toLocaleString('fr')}</small></a>`).join('')}</div>`;

export async function renderRoot(el, root, params) {
  el.innerHTML = loading();
  try {
    const [roots, chs] = await Promise.all([api.roots(), api.chapters().catch(() => [])]);
    const r = roots[root];
    if (!r) {
      el.innerHTML = `<section class="wrap page-head"><h1>Racine introuvable.</h1><p class="lead"><a href="#/recherche?mode=racine&q=${encodeURIComponent(root)}">Chercher des racines proches</a></p></section>`;
      return;
    }
    const lemmaFilter = params.get('lemme');
    let positions = r.v.split(' ');
    let lemmaPos = null;
    if (lemmaFilter) {
      const lem = (await api.lemmas())[lemmaFilter];
      lemmaPos = new Set(lem ? lem.v.split(' ') : []);
      positions = positions.filter((p) => lemmaPos.has(p));
    }
    const items = groupPositions(positions);
    el.innerHTML = `
    <section class="wrap page-head root-head">
      <p class="eyebrow">Racine</p>
      <h1 class="root-title" lang="ar" dir="rtl">${esc(spacedRoot(root))}</h1>
      ${statsHTML([
        ['Occurrences', r.n.toLocaleString('fr')],
        ['Versets', groupPositions(r.v.split(' ')).length.toLocaleString('fr')],
        ['Lemmes', Object.keys(r.l).length],
        ['Sourates', new Set(r.v.split(' ').map((p) => p.split(':')[0])).size],
      ])}
    </section>
    <section class="wrap">
      <h2 class="h2">Lemmes dérivés</h2>
      <div class="chips">
        <a class="chip ${lemmaFilter ? '' : 'on'}" href="#/racine/${encodeURIComponent(root)}">Tous <span>${r.n}</span></a>
        ${Object.entries(r.l).sort((a, b) => b[1] - a[1]).map(([l, n]) =>
          `<a class="chip ${l === lemmaFilter ? 'on' : ''}" lang="ar" href="#/racine/${encodeURIComponent(root)}?lemme=${encodeURIComponent(l)}">${esc(l)} <span>${n}</span></a>`).join('')}
      </div>
      <h2 class="h2">Répartition dans le Coran${lemmaFilter ? ` — <span lang="ar">${esc(lemmaFilter)}</span>` : ''}</h2>
      ${distributionHTML(positions, chs)}
      <h2 class="h2">${items.length.toLocaleString('fr')} versets</h2>
      <div id="results"></div>
    </section>`;
    await renderVerseList($('#results', el), items);
  } catch (e) {
    el.innerHTML = errorBox(e);
  }
}

/* ---------- Lemmas ---------- */
async function searchLemma(q, summary, results) {
  results.innerHTML = loading();
  const lemmas = await api.lemmas();
  const key = normalize(q);
  const all = Object.keys(lemmas);
  const exact = all.filter((l) => variants(l).includes(key));
  const partial = all.filter((l) => !exact.includes(l) && variants(l).some((v) => v.includes(key)));
  const list = [...exact, ...partial.sort((a, b) => lemmas[b].v.length - lemmas[a].v.length)].slice(0, 150);
  summary.innerHTML = '';
  if (exact.length === 1) { location.replace(`#/lemme/${encodeURIComponent(exact[0])}`); return; }
  results.innerHTML = list.length ? `<div class="lemma-list">${list.map((l) => {
    const x = lemmas[l];
    return `<a href="#/lemme/${encodeURIComponent(l)}"><span lang="ar">${esc(l)}</span>
      <small>${esc(POS[x.p] || x.p)}${x.r ? ` · racine <span lang="ar">${esc(x.r)}</span>` : ''} · ${x.v.split(' ').length}</small></a>`;
  }).join('')}</div>` : '<p class="empty">Aucun lemme trouvé.</p>';
}

export async function renderLemma(el, lemma) {
  el.innerHTML = loading();
  try {
    const [lemmas, chs] = await Promise.all([api.lemmas(), api.chapters().catch(() => [])]);
    const x = lemmas[lemma];
    if (!x) { el.innerHTML = `<section class="wrap page-head"><h1>Lemme introuvable.</h1></section>`; return; }
    const positions = x.v.split(' ');
    const items = groupPositions(positions);
    el.innerHTML = `
    <section class="wrap page-head root-head">
      <p class="eyebrow">Lemme · ${esc(POS[x.p] || x.p)}</p>
      <h1 class="root-title" lang="ar" dir="rtl">${esc(lemma)}</h1>
      ${statsHTML([['Occurrences', positions.length.toLocaleString('fr')], ['Versets', items.length.toLocaleString('fr')],
        ['Racine', x.r ? spacedRoot(x.r) : '—']])}
      ${x.r ? `<p><a class="btn" href="#/racine/${encodeURIComponent(x.r)}">Voir toute la racine <span lang="ar">${esc(spacedRoot(x.r))}</span></a></p>` : ''}
    </section>
    <section class="wrap">
      <h2 class="h2">Répartition</h2>
      ${distributionHTML(positions, chs)}
      <h2 class="h2">${items.length.toLocaleString('fr')} versets</h2>
      <div id="results"></div>
    </section>`;
    await renderVerseList($('#results', el), items);
  } catch (e) { el.innerHTML = errorBox(e); }
}

export async function renderRoots(el) {
  el.innerHTML = loading();
  try {
    const roots = await api.roots();
    const list = Object.keys(roots).sort((a, b) => roots[b].n - roots[a].n);
    el.innerHTML = `
    <section class="wrap page-head">
      <h1>Racines.</h1>
      <p class="lead">${list.length.toLocaleString('fr')} racines arabes, classées par fréquence. Chaque racine ouvre ses lemmes, sa répartition et tous ses versets.</p>
    </section>
    <section class="wrap">
      <div class="search-row"><input id="rf" type="search" placeholder="Filtrer : رحم, ر ح م, rHm…" dir="auto"></div>
      <div id="rg">${rootGrid(list, roots)}</div>
    </section>`;
    $('#rf', el).oninput = (e) => {
      const v = e.target.value.trim();
      $('#rg', el).innerHTML = rootGrid(v ? findRoots(roots, v) : list, roots);
    };
  } catch (e) { el.innerHTML = errorBox(e); }
}

/* ---------- Translation (client-side, exact) ---------- */
async function searchTranslation(q, params, summary, results) {
  const ed = params.get('ed') || get('tr1');
  const whole = params.get('whole') !== '0';
  const accents = params.get('accents') === '1';
  results.innerHTML = loading('Téléchargement de la traduction…');
  const full = await api.translationFull(ed);
  const prep = (s) => (accents ? s.toLowerCase().replace(/[’‘`]/g, "'") : foldLatin(s));
  const needle = prep(q.trim()).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  const re = new RegExp(whole ? `(?<![\\p{L}\\p{N}])${needle}(?![\\p{L}\\p{N}])` : needle, 'gu');
  const items = [];
  let occ = 0;
  for (const [key, text] of full) {
    const m = prep(text).match(re);
    if (m) { items.push({ key, words: null }); occ += m.length; }
  }
  const highlight = (text) => {
    const folded = prep(text);
    let out = '', last = 0;
    for (const m of folded.matchAll(re)) {
      out += esc(text.slice(last, m.index)) + `<mark>${esc(text.slice(m.index, m.index + m[0].length))}</mark>`;
      last = m.index + m[0].length;
    }
    return out + esc(text.slice(last));
  };
  const chs = await api.chapters().catch(() => []);
  summary.innerHTML = statsHTML([
    ['Occurrences', occ.toLocaleString('fr')],
    ['Versets', items.length.toLocaleString('fr')],
    ['Sourates', new Set(items.map((i) => i.key.split(':')[0])).size],
  ]) + (items.length ? distributionHTML(items.map((i) => `${i.key}:1`), chs) : '');
  await renderVerseList(results, items, { trFull: full, edition: ed, trHighlight: highlight });
}

/* ---------- Meaning (Quran.com) ---------- */
async function searchMeaning(q, params, summary, results) {
  const lang = params.get('lang') || 'fr';
  let page = 1;
  const chs = await api.chapters().catch(() => []);
  const draw = async () => {
    results.innerHTML = loading();
    const r = await api.quranComSearch(q, page, lang);
    summary.innerHTML = statsHTML([['Résultats', (r.total_results ?? 0).toLocaleString('fr')], ['Source', 'Quran.com']]);
    if (!r.results?.length) { results.innerHTML = '<p class="empty">Aucun résultat.</p>'; return; }
    results.innerHTML = `<ol class="results">${r.results.map((x) => {
      const [s, a] = x.verse_key.split(':');
      return `<li class="result">
        <a class="result-key" href="#/sourate/${s}/${a}"><span>${esc(chs[s - 1]?.name || '')}</span><strong>${esc(x.verse_key)}</strong></a>
        <p class="ar" dir="rtl" lang="ar">${keepEm(x.text)}</p>
        ${(x.translations || []).map((t) => `<p class="tr" ${['ar', 'ur'].includes(lang) ? 'dir="rtl"' : ''}>${keepEm(t.text)}<span class="tr-src">${esc(t.name || '')}</span></p>`).join('')}
      </li>`;
    }).join('')}</ol>
    ${r.total_pages > 1 ? `<nav class="pager"><button class="btn" data-p="-1" ${page <= 1 ? 'disabled' : ''}>Précédent</button>
      <span>Page ${page} / ${r.total_pages}</span><button class="btn" data-p="1" ${page >= r.total_pages ? 'disabled' : ''}>Suivant</button></nav>` : ''}`;
    $$('[data-p]', results).forEach((b) => { b.onclick = () => { page += +b.dataset.p; draw().catch((e) => { results.innerHTML = errorBox(e); }); }; });
  };
  await draw();
}

/** Smart global search: verse refs, surah numbers, Arabic, or translation text. */
export function smartSearch(raw) {
  const q = raw.trim();
  if (!q) return;
  let m = q.match(/^(\d{1,3})\s*[:.\s]\s*(\d{1,3})$/);
  if (m) { location.hash = `#/sourate/${m[1]}/${m[2]}`; return; }
  if (/^\d{1,3}$/.test(q)) { location.hash = `#/sourate/${q}`; return; }
  if (isArabic(q)) { location.hash = `#/recherche?mode=mot&match=contains&q=${encodeURIComponent(q)}`; return; }
  location.hash = `#/recherche?mode=traduction&q=${encodeURIComponent(q)}&ed=${encodeURIComponent(get('tr1'))}`;
}

export { isRTL };
