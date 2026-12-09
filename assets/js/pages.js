// Home, live radio, sources/API pages.
import * as api from './api.js';
import * as player from './player.js';
import { $, $$, esc, get, icon, loading, errorBox } from './ui.js';
import { verseEnd } from './common.js';

/* ---------- Home ---------- */
export async function renderHome(el) {
  el.innerHTML = `
  <section class="hero">
    <div class="wrap">
      <p class="eyebrow"><span lang="ar">وسيمة</span> Wassima · Le Coran</p>
      <h1>Écouter. Lire.<br>Comprendre.</h1>
      <p class="lead">Les 6 236 versets en arabe, en français et dans plus de 90 langues. Récitations et radios en direct. Recherche par mot, racine, lemme et sens.</p>
      <form class="search-row hero-search" id="hero-search">
        <input name="q" type="search" placeholder="رحمة, patience, 2:255, Al-Kahf…" dir="auto" autocomplete="off" aria-label="Rechercher">
        <button class="btn primary" type="submit">${icon('search')} Rechercher</button>
      </form>
      <div class="hero-links">
        <a href="#/sourate/1">Commencer la lecture ${icon('arrow')}</a>
        <a href="#/direct">Écouter en direct ${icon('arrow')}</a>
        <a href="#/racines">Explorer les racines ${icon('arrow')}</a>
      </div>
    </div>
  </section>

  <section class="dedication" aria-label="Dédicace">
    <div class="wrap">
      <p class="dedication-ar" lang="ar" dir="rtl">وَقْفٌ لِوَسِيمَةَ مِنْ أَبِي جَنَّةَ</p>
      <p class="dedication-fr">Ce site est un waqf qu’Abu Jannah offre à Wassima, avec toute sa tendresse. Chaque verset lu ici, chaque récitation écoutée, chaque mot compris est pour elle&nbsp;: qu’Allah lui en destine toutes les récompenses, aujourd’hui et pour longtemps.</p>
    </div>
  </section>

  <section class="band">
    <div class="wrap two-col">
      <div>
        <p class="eyebrow">Verset du jour</p>
        <div id="votd">${loading()}</div>
      </div>
      <div>
        <p class="eyebrow">En direct</p>
        <div id="live-teaser">${loading()}</div>
      </div>
    </div>
  </section>

  <section class="wrap">
    <div class="section-head">
      <h2 class="h2">Les 114 sourates</h2>
      <input id="sf" type="search" placeholder="Filtrer par nom ou numéro" dir="auto" aria-label="Filtrer les sourates">
    </div>
    <div id="surahs">${loading()}</div>
  </section>`;

  $('#hero-search', el).onsubmit = (e) => {
    e.preventDefault();
    document.dispatchEvent(new CustomEvent('smart-search', { detail: new FormData(e.target).get('q') }));
  };

  try {
    const chs = await api.chapters();
    const grid = $('#surahs', el);
    const draw = (f = '') => {
      const n = f.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[-'’\s]/g, '');
      const list = chs.filter((c) => !n || String(c.id) === n
        || c.name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[-'’\s]/g, '').includes(n)
        || c.fr.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').includes(n) || c.arabic.includes(f));
      grid.innerHTML = `<div class="surah-grid">${list.map((c) => `
        <a class="surah-card" href="#/sourate/${c.id}">
          <span class="num">${c.id}</span>
          <span class="names"><strong>${esc(c.name)}</strong><small>${esc(c.fr)} · ${c.verses} v.</small></span>
          <span class="ar" lang="ar">${esc(c.arabic)}</span>
        </a>`).join('')}</div>`;
    };
    draw();
    $('#sf', el).oninput = (e) => draw(e.target.value.trim());
    verseOfTheDay($('#votd', el), chs);
  } catch (e) {
    $('#surahs', el).innerHTML = errorBox(e);
  }
  liveTeaser($('#live-teaser', el));
}

async function verseOfTheDay(box, chs) {
  const d = new Date();
  let seed = d.getFullYear() * 1000 + Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
  seed = (seed * 9301 + 49297) % 233280;
  let g = (seed % 6236) + 1;
  let s = 0;
  while (g > chs[s].verses) { g -= chs[s].verses; s++; }
  const sn = s + 1, a = g;
  try {
    const [ar, tr] = await Promise.all([api.arabicSurah(sn), api.translation(get('tr1'), sn)]);
    const v = ar.find((x) => x.n === a);
    box.innerHTML = `
      <p class="ar votd-ar" lang="ar" dir="rtl">${esc(v.text)} ${verseEnd(a)}</p>
      <p class="tr">${esc(tr[a] || '')}</p>
      <a class="more" href="#/sourate/${sn}/${a}">${esc(chs[s].name)} ${sn}:${a} ${icon('arrow')}</a>`;
  } catch (e) { box.innerHTML = errorBox(e); }
}

const FEATURED = ['alafasy', 'abdulbasit', 'sudais', 'husary', 'minshawi', 'shuraym', 'maher', 'ajamy', 'ajmy'];
async function liveTeaser(box) {
  try {
    const rs = await api.radios();
    const pick = [];
    for (const f of FEATURED) {
      const r = rs.find((x) => x.url.toLowerCase().includes(f) && !pick.includes(x));
      if (r) pick.push(r);
      if (pick.length === 4) break;
    }
    const list = pick.length ? pick : rs.slice(0, 4);
    box.innerHTML = `<ul class="radio-list compact">${list.map(radioItem).join('')}</ul>
      <a class="more" href="#/direct">${rs.length} radios en direct ${icon('arrow')}</a>`;
    bindRadios(box, rs);
  } catch (e) { box.innerHTML = errorBox(e); }
}

const radioItem = (r) => `<li><button class="radio" data-url="${esc(r.url)}" data-name="${esc(r.name)}">
  <span class="radio-icon">${icon('play')}</span><span class="radio-name">${esc(r.name)}</span><span class="live-dot" aria-hidden="true"></span></button></li>`;

function bindRadios(root) {
  $$('.radio', root).forEach((b) => {
    b.onclick = () => {
      const cur = player.current();
      if (cur.live && cur.key === `live:${b.dataset.url}`) player.toggle();
      else player.playLive(b.dataset.url, b.dataset.name);
    };
  });
  syncRadios();
}
function syncRadios() {
  const { key, playing, live } = player.current();
  $$('.radio').forEach((b) => {
    const on = live && key === `live:${b.dataset.url}`;
    b.classList.toggle('on', on);
    $('.radio-icon', b).innerHTML = icon(on && playing ? 'pause' : 'play');
  });
}
document.addEventListener('player:change', syncRadios);

/* ---------- Live ---------- */
export async function renderLive(el) {
  el.innerHTML = `
  <section class="wrap page-head">
    <h1>En direct.</h1>
    <p class="lead">Des radios de récitation diffusées en continu, 24 h/24. Choisissez un récitateur, l’écoute démarre immédiatement et continue pendant que vous lisez.</p>
  </section>
  <section class="wrap">
    <div class="search-row"><input id="rf" type="search" placeholder="Filtrer les radios" aria-label="Filtrer les radios"></div>
    <div id="radios">${loading('Connexion à mp3quran.net…')}</div>
    <p class="small muted">Flux fournis par mp3quran.net.</p>
  </section>`;
  try {
    const rs = (await api.radios()).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    const box = $('#radios', el);
    const draw = (f = '') => {
      const n = f.toLowerCase();
      box.innerHTML = `<ul class="radio-list">${rs.filter((r) => r.name.toLowerCase().includes(n)).map(radioItem).join('')}</ul>`;
      bindRadios(box);
    };
    draw();
    $('#rf', el).oninput = (e) => draw(e.target.value.trim());
  } catch (e) { $('#radios', el).innerHTML = errorBox(e); }
}

/* ---------- Sources & API ---------- */
export async function renderApi(el) {
  const base = new URL('data/', location.href.split('#')[0]).href;
  el.innerHTML = `
  <section class="wrap page-head">
    <h1>Sources et API.</h1>
    <p class="lead">Le site ne dépend d’aucun serveur à lui : tout est chargé depuis des API publiques, avec une source de secours pour chaque donnée essentielle. Il expose aussi sa propre API statique.</p>
  </section>
  <section class="wrap">
    <h2 class="h2">État des sources</h2>
    <table class="table" id="status">
      <thead><tr><th>Source</th><th>Utilisée pour</th><th>État</th></tr></thead>
      <tbody>${SOURCE_ROWS.map(([n, use]) => `<tr data-src="${esc(n)}"><td>${esc(n)}</td><td>${esc(use)}</td><td class="st"><span class="dot"></span>Test…</td></tr>`).join('')}</tbody>
    </table>

    <h2 class="h2">API statique de ce site</h2>
    <p>Générée à partir du Quranic Arabic Corpus par <code>scripts/build_morphology.py</code>. Fichiers JSON, CORS ouvert, sans clé.</p>
    <table class="table api-table">
      <thead><tr><th>Point d’accès</th><th>Contenu</th></tr></thead>
      <tbody>
        <tr><td><a href="${base}roots.json"><code>GET /data/roots.json</code></a></td><td>Les 1 651 racines : <code>{ "رحم": { "n": 339, "l": { lemme: nombre }, "v": "1:1:3 1:1:4 …" } }</code></td></tr>
        <tr><td><a href="${base}lemmas.json"><code>GET /data/lemmas.json</code></a></td><td>Les 4 769 lemmes : <code>{ lemme: { "r": racine, "p": nature, "v": "s:v:m …" } }</code></td></tr>
        <tr><td><a href="${base}morph/1.json"><code>GET /data/morph/{1-114}.json</code></a></td><td>Chaque mot de chaque verset : <code>{ "1": [[forme, racine, lemme, nature], …] }</code></td></tr>
      </tbody>
    </table>
    <pre class="code">fetch('${base}roots.json')
  .then(r =&gt; r.json())
  .then(roots =&gt; console.log(roots['صبر'].n)); // 103</pre>

    <h2 class="h2">Licences</h2>
    <p class="small">Texte coranique : Tanzil Project (CC BY 3.0). Morphologie : Quranic Arabic Corpus, Kais Dukes (GNU GPL). Traductions : collection fawazahmed0/quran-api (domaine public pour la compilation, chaque traduction conserve ses droits). Récitations : Islamic Network, EveryAyah, Quran.com. Radios : mp3quran.net.</p>
  </section>`;

  const rows = Object.fromEntries(SOURCE_ROWS.map(([n]) => [n, $(`tr[data-src="${CSS.escape(n)}"] .st`, el)]));
  await Promise.all(api.PROBES.map(async ([name, url]) => {
    const r = await api.probe(url);
    const cell = rows[name];
    if (!cell) return;
    cell.innerHTML = `<span class="dot ${r.ok ? 'ok' : 'down'}"></span>${r.ok ? `En ligne · ${r.ms} ms` : 'Indisponible'}`;
  }));
}

const SOURCE_ROWS = [
  ['AlQuran.cloud', 'Texte uthmani, récitations verset par verset, secours des traductions'],
  ['Quran.com', 'Sourates, mot à mot, tafsirs, recherche par le sens, secours du texte'],
  ['fawazahmed0 (jsDelivr)', '490+ traductions dans 90+ langues, recherche exacte'],
  ['fawazahmed0 (GitHub)', 'Miroir de secours des traductions'],
  ['mp3quran.net', 'Radios de récitation en direct'],
  ['Google Traduction', 'Mot à mot dans les langues que Quran.com ne couvre pas (dont le français)'],
  ['Données locales', 'Racines, lemmes, morphologie (API statique du site)'],
];
