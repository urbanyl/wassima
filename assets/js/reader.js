// Surah reader, word analysis sheet, tafsir sheet.
import * as api from './api.js';
import * as player from './player.js';
import { $, $$, esc, get, set, icon, loading, errorBox, openSheet, toast, sanitize, POS } from './ui.js';
import { editionSelect, arabicWordsHTML, verseEnd, isRTL, editionLabel, editionIso } from './common.js';
import { isMarkToken, spacedRoot, toArabicDigits } from './arabic.js';

const BASMALA = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';

export async function renderReader(el, s, focus) {
  s = Math.min(114, Math.max(1, s | 0));
  el.innerHTML = loading('Chargement de la sourate…');
  let chs, ar, m, tr1, tr2;
  try {
    [chs, ar, m, tr1, tr2] = await Promise.all([
      api.chapters(),
      api.arabicSurah(s),
      api.morph(s).catch(() => ({})),
      api.translation(get('tr1'), s).catch(() => ({})),
      get('showTr2') && get('tr2') ? api.translation(get('tr2'), s).catch(() => ({})) : {},
    ]);
  } catch (e) {
    el.innerHTML = errorBox(e);
    return;
  }
  const c = chs[s - 1];
  const prev = chs[s - 2], next = chs[s];
  const [l1, l2] = await Promise.all([editionLabel(get('tr1')), editionLabel(get('tr2'))]);

  el.innerHTML = `
  <section class="surah-head wrap">
    <div class="surah-head-text">
      <p class="eyebrow">Sourate ${c.id} · ${esc(c.place)} · ${c.verses} versets${c.order ? ` · ${c.order}<sup>e</sup> révélée` : ''}</p>
      <h1>${esc(c.name)}</h1>
      <p class="lead">${esc(c.fr)}</p>
      <div class="actions">
        <button class="btn primary" id="play-surah">${icon('play')} Écouter la sourate</button>
        ${prev ? `<a class="btn" href="#/sourate/${prev.id}">${icon('back')} ${esc(prev.name)}</a>` : ''}
        ${next ? `<a class="btn" href="#/sourate/${next.id}">${esc(next.name)} ${icon('arrow')}</a>` : ''}
      </div>
    </div>
    <div class="surah-head-ar" lang="ar" dir="rtl">${esc(c.arabic)}</div>
  </section>

  <div class="toolbar">
    <div class="wrap toolbar-inner">
      <label>Récitateur<select id="sel-reciter"><option>${esc(get('reciter'))}</option></select></label>
      <label>Traduction<select id="sel-tr1"></select></label>
      <label>Seconde langue<select id="sel-tr2"></select></label>
      <label class="size">Arabe
        <span class="seg"><button id="ar-minus" aria-label="Réduire">A−</button><button id="ar-plus" aria-label="Agrandir">A+</button></span>
      </label>
      <label class="jump">Verset<input id="jump" type="number" min="1" max="${c.verses}" placeholder="1–${c.verses}"></label>
    </div>
  </div>

  <section class="wrap verses" id="verses">
    ${s !== 1 && s !== 9 ? `<p class="basmala" lang="ar" dir="rtl">${BASMALA}</p>` : ''}
    ${ar.map((v) => verseHTML(s, v, m[v.n], tr1[v.n], tr2?.[v.n])).join('')}
  </section>
  <p class="wrap credits">Texte : Tanzil (via AlQuran.cloud) · Traductions : ${esc(l1)}${get('showTr2') && get('tr2') ? `, ${esc(l2)}` : ''} · Analyse : Quranic Arabic Corpus</p>`;

  // Pickers
  api.reciters().then((rs) => {
    const sel = $('#sel-reciter', el);
    if (!sel) return;
    sel.innerHTML = rs.map((r) => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('');
    sel.value = get('reciter');
  }).catch(() => {});
  editionSelect($('#sel-tr1', el), get('tr1'));
  editionSelect($('#sel-tr2', el), get('showTr2') ? get('tr2') : '', { none: true });
  $('#sel-reciter', el).onchange = (e) => { set('reciter', e.target.value); toast('Récitateur changé'); };
  $('#sel-tr1', el).onchange = (e) => { set('tr1', e.target.value); renderReader(el, s, currentVerse()); };
  $('#sel-tr2', el).onchange = (e) => {
    if (e.target.value) { set('tr2', e.target.value); set('showTr2', true); } else set('showTr2', false);
    renderReader(el, s, currentVerse());
  };
  $('#ar-minus', el).onclick = () => set('arSize', Math.max(20, get('arSize') - 2));
  $('#ar-plus', el).onclick = () => set('arSize', Math.min(56, get('arSize') + 2));
  $('#jump', el).onchange = (e) => { location.hash = `#/sourate/${s}/${e.target.value}`; };

  $('#play-surah', el).onclick = () => playFrom(s, 1, c);
  $('#verses', el).addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = +b.closest('.verse').dataset.a;
    const key = `${s}:${a}`;
    const act = b.dataset.act;
    if (act === 'play') {
      const cur = player.current();
      if (cur.key === key) player.toggle(); else playFrom(s, a, c);
    } else if (act === 'tafsir') openTafsir(key);
    else if (act === 'copy') {
      const v = ar.find((x) => x.n === a);
      const txt = `${v.text}\n\n${tr1[a] || ''}\n— Coran, ${c.name} (${key}) · Wassima`;
      navigator.clipboard?.writeText(txt).then(() => toast('Verset copié'));
    } else if (act === 'link') {
      const url = `${location.origin}${location.pathname}#/sourate/${s}/${a}`;
      navigator.clipboard?.writeText(url).then(() => toast('Lien copié'));
    }
  });

  syncPlaying();
  if (focus) {
    const v = $(`#v-${focus}`, el);
    if (v) {
      v.scrollIntoView({ block: 'center' });
      v.classList.add('flash');
    }
  } else window.scrollTo(0, 0);
}

function verseHTML(s, v, words, t1, t2) {
  // Map Uthmani tokens onto corpus words so each word is clickable;
  // fall back to the corpus forms if the tokenisation differs.
  let arHTML;
  const tokens = v.text.split(/\s+/).filter(Boolean);
  const real = tokens.filter((t) => !isMarkToken(t));
  if (words && real.length === words.length) {
    let i = 0;
    arHTML = tokens.map((t) => (isMarkToken(t) ? `<span class="mark">${esc(t)}</span>`
      : `<span class="w" data-loc="${s}:${v.n}:${++i}">${esc(t)}</span>`)).join(' ');
  } else if (words) {
    arHTML = arabicWordsHTML(words, null, s, v.n);
  } else arHTML = esc(v.text);
  return `
  <article class="verse" id="v-${v.n}" data-a="${v.n}">
    <div class="verse-side">
      <span class="verse-key">${s}:${v.n}</span>
      <div class="verse-actions">
        <button class="icon-btn" data-act="play" aria-label="Écouter">${icon('play')}</button>
        <button class="icon-btn" data-act="tafsir" aria-label="Tafsir" title="Tafsir">${icon('book')}</button>
        <button class="icon-btn" data-act="copy" aria-label="Copier" title="Copier">${icon('copy')}</button>
        <button class="icon-btn" data-act="link" aria-label="Lien" title="Copier le lien">${icon('link')}</button>
      </div>
    </div>
    <div class="verse-body">
      <p class="ar" lang="ar" dir="rtl">${arHTML} ${verseEnd(v.n)}${v.sajda ? ' <span class="sajda" title="Prosternation">۩</span>' : ''}</p>
      ${t1 ? `<p class="tr" ${isRTL(get('tr1')) ? 'dir="rtl"' : ''}>${esc(t1)}</p>` : ''}
      ${t2 ? `<p class="tr tr2" ${isRTL(get('tr2')) ? 'dir="rtl"' : ''}>${esc(t2)}</p>` : ''}
    </div>
  </article>`;
}

function currentVerse() {
  const vs = $$('.verse');
  const mid = window.innerHeight / 3;
  const v = vs.find((x) => x.getBoundingClientRect().bottom > mid);
  return v ? +v.dataset.a : null;
}

async function playFrom(s, a, c) {
  try {
    const items = await api.surahAudio(get('reciter'), s);
    const queue = items.map((it) => ({
      key: `${s}:${it.n}`, url: it.url, alt: it.alt,
      title: `${c.name} · ${s}:${it.n}`, subtitle: $('#sel-reciter')?.selectedOptions[0]?.textContent || get('reciter'),
    }));
    player.playQueue(queue, a - 1);
  } catch (e) {
    toast('Audio indisponible');
  }
}

function syncPlaying() {
  const { key, playing } = player.current();
  $$('.verse.playing').forEach((v) => v.classList.remove('playing'));
  $$('.verse [data-act="play"]').forEach((b) => { b.innerHTML = icon('play'); });
  if (!key) return;
  const [s, a] = key.split(':');
  const v = document.getElementById(`v-${a}`);
  if (!v || !location.hash.startsWith(`#/sourate/${s}`)) return;
  v.classList.add('playing');
  if (playing) $('[data-act="play"]', v).innerHTML = icon('pause');
}
document.addEventListener('player:change', (e) => {
  const before = $('.verse.playing')?.id;
  syncPlaying();
  const now = $('.verse.playing');
  if (now && now.id !== before && e.detail.playing) now.scrollIntoView({ block: 'center', behavior: 'smooth' });
});

/* ---------- Word analysis ---------- */
export async function openWord(loc) {
  const [s, a, w] = loc.split(':').map(Number);
  const body = openSheet(`Mot ${loc}`, loading());
  try {
    const lang = await editionIso(get('tr1'));
    const [m, roots, words] = await Promise.all([
      api.morph(s), api.roots().catch(() => ({})),
      (lang === 'ar' ? api.verseWords(`${s}:${a}`, 'en') : api.verseWordsIn(`${s}:${a}`, lang)).catch(() => []),
    ]);
    const [form, root, lemma, pos] = m[a][w - 1];
    const qc = words.find((x) => x.pos === w);
    // Same Tanzil spelling as the verse: Quran.com's encoding breaks some ligatures in Amiri Quran.
    const shown = document.querySelector(`.w[data-loc="${loc}"]`)?.textContent.trim() || form;
    const r = root ? roots[root] : null;
    body.innerHTML = `
      <p class="word-big" lang="ar" dir="rtl">${esc(shown)}</p>
      ${qc?.tl ? `<p class="word-tl">${esc(qc.tl)}</p>` : ''}
      ${qc?.tr ? `<p class="word-tr">« ${esc(qc.tr)} »</p>` : ''}
      <button class="btn" id="word-audio">${icon('speaker')} Écouter le mot</button>
      <dl class="kv">
        <div><dt>Racine</dt><dd>${root ? `<a href="#/racine/${encodeURIComponent(root)}" lang="ar">${esc(spacedRoot(root))}</a>` : '—'}</dd></div>
        <div><dt>Lemme</dt><dd>${lemma ? `<a href="#/lemme/${encodeURIComponent(lemma)}" lang="ar">${esc(lemma)}</a>` : '—'}</dd></div>
        <div><dt>Nature</dt><dd>${esc(POS[pos] || pos)}</dd></div>
        ${r ? `<div><dt>Occurrences de la racine</dt><dd>${r.n.toLocaleString('fr')}</dd></div>` : ''}
        ${r && lemma && r.l[lemma] ? `<div><dt>Occurrences du lemme</dt><dd>${r.l[lemma].toLocaleString('fr')}</dd></div>` : ''}
        <div><dt>Position</dt><dd>Sourate ${s}, verset ${a}, mot ${w}</dd></div>
      </dl>
      ${r ? `<p class="small">Autres mots de la même racine :</p><div class="chips">${Object.entries(r.l).sort((x, y) => y[1] - x[1])
        .map(([l, n]) => `<a class="chip" lang="ar" href="#/lemme/${encodeURIComponent(l)}">${esc(l)} <span>${n}</span></a>`).join('')}</div>` : ''}
      <p class="small muted">Analyse morphologique : Quranic Arabic Corpus. Traduction mot à mot : ${qc?.auto
        ? 'Quran.com (anglais), traduite automatiquement par Google Traduction.'
        : `Quran.com${qc?.lang && qc.lang !== 'en' ? '' : ' (anglais)'}.`}</p>`;
    $('#word-audio', body).onclick = () => player.playOnce(api.wordAudioUrl(s, a, w));
  } catch (e) {
    body.innerHTML = errorBox(e);
  }
}

/* ---------- Tafsir ---------- */
export async function openTafsir(key) {
  const body = openSheet(`Tafsir · ${key}`, `
    <label class="block">Exégèse<select id="sel-tafsir">${api.TAFSIRS.map((t) => `<option value="${t.id}">${esc(t.name)} (${t.lang})</option>`).join('')}</select></label>
    <div id="tafsir-body">${loading()}</div>`);
  const sel = $('#sel-tafsir', body);
  sel.value = String(get('tafsir'));
  const load = async () => {
    const box = $('#tafsir-body', body);
    box.innerHTML = loading();
    const meta = api.TAFSIRS.find((t) => t.id === +sel.value);
    try {
      const t = await api.tafsir(sel.value, key);
      box.innerHTML = `<div class="tafsir" ${meta?.lang === 'ar' ? 'dir="rtl" lang="ar"' : ''}>${sanitize(t.text || '') || '<p>Pas de commentaire pour ce verset.</p>'}</div>
        <p class="small muted">Source : Quran.com — ${esc(t.resource_name || meta?.name)}</p>`;
    } catch (e) { box.innerHTML = errorBox(e); }
  };
  sel.onchange = () => { set('tafsir', +sel.value); load(); };
  load();
}

export { toArabicDigits };
