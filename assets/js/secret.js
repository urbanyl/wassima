// Hidden page, reached by typing "18novembre" in any search box.
import * as api from './api.js';
import * as player from './player.js';
import { $, $$, esc, get, icon, loading, toast } from './ui.js';
import { verseEnd } from './common.js';

export const SECRET_WORD = '18novembre';
const HASH = 'd398b29d3dbbb9bf201d4c7e1c19ff9d43c15fd45a0cec46fbe9885ec3f6e97f';
const KEY = 'wassima:open';

const SECTIONS = [
  ['Amour et tendresse', ['30:21', '7:189', '2:187', '25:74', '19:96', '85:14']],
  ['Pour apaiser le cœur', ['13:28', '2:186', '9:40', '20:46', '93:3', '93:5', '2:286', '39:53']],
  ['La patience', ['2:153', '2:155', '2:156', '2:157', '12:18', '70:5', '39:10', '16:127', '8:46']],
  ['La victoire est proche', ['2:214', '94:5', '94:6', '65:7', '61:13', '3:139', '28:7', '28:13']],
  ['Douceur et espérance', ['93:4', '3:159', '21:87', '21:88', '12:87', '65:3', '89:27', '89:28', '89:29', '89:30']],
];

const POEM = [
  ['Je n’ai pas les mots des grands poètes,', 'j’ai que les miens, même s’ils sont pas parfaits.', 'Mais quand tu ris, le monde s’arrête,', 'et je voudrais qu’il reste à jamais.'],
  ['Si un jour ton cœur devient lourd,', 'si tu doutes de la lumière,', 'reviens ici, reviens toujours,', 'lire ces versets comme une prière.'],
  ['Après la peine vient la douceur,', 'c’est Allah qui nous l’a promis.', 'Et moi je reste, à chaque heure,', 'à tes côtés, toute ma vie.'],
];

async function sha256(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function renderSecret(el) {
  if (sessionStorage.getItem(KEY) === '1') return renderOpen(el);
  el.innerHTML = `
  <section class="wrap lock">
    <h1>Une page pour une seule personne.</h1>
    <form id="lock-form" class="lock-form">
      <input id="lock-pw" type="password" inputmode="numeric" autocomplete="off" placeholder="Mot de passe" aria-label="Mot de passe">
      <button class="btn primary" type="submit">Entrer</button>
    </form>
    <p class="lock-msg" id="lock-msg" role="status"></p>
  </section>`;
  $('#lock-pw', el).focus();
  $('#lock-form', el).onsubmit = async (e) => {
    e.preventDefault();
    const v = $('#lock-pw', el).value.trim();
    if (await sha256(v) === HASH) {
      sessionStorage.setItem(KEY, '1');
      renderOpen(el);
    } else {
      $('#lock-msg', el).textContent = 'Ce n’est pas le bon mot de passe.';
      $('#lock-pw', el).select();
    }
  };
}

async function renderOpen(el) {
  window.scrollTo(0, 0);
  el.innerHTML = `
  <section class="love-head">
    <div class="wrap">
      <div class="poem">${POEM.map((st) => `<p>${st.map(esc).join('<br>')}</p>`).join('')}</div>
      <p class="poem-end">Je t’aime, Wassima.</p>
      <p class="poem-sign">Jules</p>
    </div>
  </section>
  <div id="love-verses">${loading('Chargement des versets…')}</div>`;

  const keys = SECTIONS.flatMap(([, ks]) => ks);
  const surahs = [...new Set(keys.map((k) => +k.split(':')[0]))];
  const tr = get('tr1');
  const [chs, ars, trs] = await Promise.all([
    api.chapters().catch(() => []),
    Promise.all(surahs.map((s) => api.arabicSurah(s).catch(() => []))),
    Promise.all(surahs.map((s) => api.translation(tr, s).catch(() => ({})))),
  ]);
  const AR = Object.fromEntries(surahs.map((s, i) => [s, ars[i]]));
  const TR = Object.fromEntries(surahs.map((s, i) => [s, trs[i]]));

  $('#love-verses', el).innerHTML = SECTIONS.map(([title, ks]) => `
    <section class="wrap love-section">
      <h2 class="h2">${esc(title)}</h2>
      <ol class="results">${ks.map((k) => {
        const [s, a] = k.split(':').map(Number);
        const v = AR[s]?.find((x) => x.n === a);
        return `<li class="result love-verse">
          <div class="result-key">
            <a href="#/sourate/${s}/${a}"><span>${esc(chs[s - 1]?.name || `Sourate ${s}`)}</span> <strong>${k}</strong></a>
            <button class="icon-btn" data-play="${k}" aria-label="Écouter">${icon('play')}</button>
          </div>
          ${v ? `<p class="ar" lang="ar" dir="rtl">${esc(v.text)} ${verseEnd(a)}</p>` : ''}
          ${TR[s]?.[a] ? `<p class="tr">${esc(TR[s][a])}</p>` : ''}
        </li>`;
      }).join('')}</ol>
    </section>`).join('') + `<p class="wrap love-foot">— Jules, pour Wassima</p>`;

  $$('[data-play]', el).forEach((b) => {
    b.onclick = async () => {
      const [s, a] = b.dataset.play.split(':').map(Number);
      try {
        const items = await api.surahAudio(get('reciter'), s);
        const it = items.find((x) => x.n === a);
        player.playQueue([{ key: `${s}:${a}`, url: it.url, alt: it.alt, title: `${chs[s - 1]?.name || ''} · ${s}:${a}`, subtitle: 'Pour Wassima' }], 0);
      } catch { toast('Audio indisponible'); }
    };
  });
}
