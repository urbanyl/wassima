// Every external source goes through here. Each call tries its sources in
// order and falls back to the next one, so the site keeps working if one API is down.

export const SOURCES = {
  alquran: 'https://api.alquran.cloud/v1',
  qurancom: 'https://api.quran.com/api/v4',
  fawaz: 'https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1',
  fawazRaw: 'https://raw.githubusercontent.com/fawazahmed0/quran-api/1',
  mp3quran: 'https://www.mp3quran.net/api/v3',
  wbwAudio: 'https://audio.qurancdn.com/',
  everyayah: 'https://everyayah.com/data',
  gtranslate: 'https://translate.googleapis.com/translate_a/single',
  local: new URL('../../data/', import.meta.url).href,
};

const memo = new Map();
const health = {};
export const sourceHealth = () => ({ ...health });

async function fetchJSON(url, { timeout = 15000 } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** Try each [name, fn] in order; memoise the first success under `key`. */
function chain(key, attempts) {
  if (memo.has(key)) return memo.get(key);
  const p = (async () => {
    const errors = [];
    for (const [name, fn] of attempts) {
      try {
        const v = await fn();
        health[name] = 'ok';
        return v;
      } catch (e) {
        health[name] = 'down';
        errors.push(`${name}: ${e.message}`);
      }
    }
    throw new Error(`Toutes les sources ont échoué — ${errors.join(' | ')}`);
  })();
  memo.set(key, p);
  p.catch(() => memo.delete(key));
  return p;
}

const pad3 = (n) => String(n).padStart(3, '0');

/* ---------- Chapters ---------- */
export function chapters() {
  return chain('chapters', [
    ['Quran.com', async () => {
      const d = await fetchJSON(`${SOURCES.qurancom}/chapters?language=fr`);
      return d.chapters.map((c) => ({
        id: c.id, arabic: c.name_arabic, name: c.name_simple, fr: c.translated_name.name,
        verses: c.verses_count, place: c.revelation_place === 'makkah' ? 'Mecquoise' : 'Médinoise',
        order: c.revelation_order, pages: c.pages,
      }));
    }],
    ['AlQuran.cloud', async () => {
      const d = await fetchJSON(`${SOURCES.alquran}/surah`);
      return d.data.map((c) => ({
        id: c.number, arabic: c.name.replace(/^سُورَةُ\s*/, ''), name: c.englishName, fr: c.englishNameTranslation,
        verses: c.numberOfAyahs, place: c.revelationType === 'Meccan' ? 'Mecquoise' : 'Médinoise', order: null,
      }));
    }],
  ]);
}

/* ---------- Arabic text (Uthmani) ---------- */
export function arabicSurah(n) {
  return chain(`ar:${n}`, [
    ['AlQuran.cloud', async () => {
      const d = await fetchJSON(`${SOURCES.alquran}/surah/${n}/quran-uthmani`);
      return d.data.ayahs.map((a, i) => {
        let t = a.text.replace(/^﻿/, '');
        // AlQuran.cloud prefixes verse 1 with the basmala; the reader shows it separately.
        if (i === 0 && n !== 1) {
          const tok = t.split(' ');
          if (tok.length > 4 && tok[0].replace(/[^بسم]/g, '') === 'بسم') t = tok.slice(4).join(' ');
        }
        return { n: a.numberInSurah, text: t, global: a.number, juz: a.juz, page: a.page, sajda: !!a.sajda };
      });
    }],
    ['Quran.com', async () => {
      const d = await fetchJSON(`${SOURCES.qurancom}/quran/verses/uthmani?chapter_number=${n}`);
      return d.verses.map((v) => ({ n: +v.verse_key.split(':')[1], text: v.text_uthmani }));
    }],
    ['Données locales', async () => {
      const m = await morph(n);
      return Object.entries(m).map(([a, ws]) => ({ n: +a, text: ws.map((w) => w[0]).join(' ') }));
    }],
  ]);
}

/* ---------- Translations (fawazahmed0: 490+ editions, 90+ languages) ---------- */
export function editions() {
  return chain('editions', [
    ['fawazahmed0 (jsDelivr)', () => fetchJSON(`${SOURCES.fawaz}/editions.min.json`)],
    ['fawazahmed0 (GitHub)', () => fetchJSON(`${SOURCES.fawazRaw}/editions.min.json`)],
  ]).then((d) => Object.values(d).map((e) => ({ id: e.name, author: e.author, language: e.language, dir: e.direction })));
}

const ALQURAN_FALLBACK = { 'fra-muhammadhamidul': 'fr.hamidullah', 'fra-muhammadhameedu': 'fr.hamidullah', 'eng-ummmuhammad': 'en.sahih' };

export function translation(ed, n) {
  const fb = ALQURAN_FALLBACK[ed];
  return chain(`tr:${ed}:${n}`, [
    ['fawazahmed0 (jsDelivr)', () => fetchJSON(`${SOURCES.fawaz}/editions/${ed}/${n}.min.json`)],
    ['fawazahmed0 (GitHub)', () => fetchJSON(`${SOURCES.fawazRaw}/editions/${ed}/${n}.min.json`)],
    ...(fb ? [['AlQuran.cloud', async () => {
      const d = await fetchJSON(`${SOURCES.alquran}/surah/${n}/${fb}`);
      return { chapter: d.data.ayahs.map((a) => ({ verse: a.numberInSurah, text: a.text })) };
    }]] : []),
  ]).then((d) => Object.fromEntries(d.chapter.map((v) => [v.verse, v.text])));
}

/** Whole edition as {"s:a": text}; ~1 MB, used for client-side translation search. */
export function translationFull(ed) {
  return chain(`trfull:${ed}`, [
    ['fawazahmed0 (jsDelivr)', () => fetchJSON(`${SOURCES.fawaz}/editions/${ed}.min.json`, { timeout: 60000 })],
    ['fawazahmed0 (GitHub)', () => fetchJSON(`${SOURCES.fawazRaw}/editions/${ed}.min.json`, { timeout: 60000 })],
  ]).then((d) => {
    const m = new Map();
    for (const v of d.quran) m.set(`${v.chapter}:${v.verse}`, v.text);
    return m;
  });
}

/* ---------- Audio ---------- */
export function reciters() {
  return chain('reciters', [
    ['AlQuran.cloud', async () => {
      const d = await fetchJSON(`${SOURCES.alquran}/edition?format=audio&type=versebyverse`);
      return d.data.filter((e) => e.language === 'ar').map((e) => ({ id: e.identifier, name: e.englishName, ar: e.name }));
    }],
    ['Liste intégrée', async () => [{ id: 'ar.alafasy', name: 'Mishary Rashid Alafasy', ar: 'مشاري العفاسي' }]],
  ]);
}

export function surahAudio(reciter, n) {
  return chain(`audio:${reciter}:${n}`, [
    ['AlQuran.cloud', async () => {
      const d = await fetchJSON(`${SOURCES.alquran}/surah/${n}/${reciter}`);
      return d.data.ayahs.map((a) => ({ n: a.numberInSurah, url: a.audio, alt: a.audioSecondary || [] }));
    }],
    ['EveryAyah', async () => {
      const c = await chapters();
      const count = c[n - 1].verses;
      return Array.from({ length: count }, (_, i) => ({
        n: i + 1, url: `${SOURCES.everyayah}/Alafasy_128kbps/${pad3(n)}${pad3(i + 1)}.mp3`, alt: [],
      }));
    }],
  ]);
}

export const wordAudioUrl = (s, a, w) => `${SOURCES.wbwAudio}wbw/${pad3(s)}_${pad3(a)}_${pad3(w)}.mp3`;

export function radios() {
  return chain('radios', [
    ['mp3quran.net', async () => {
      const d = await fetchJSON(`${SOURCES.mp3quran}/radios?language=fr`);
      return d.radios.map((r) => ({ id: r.id, name: r.name.replace(/^[-\s]+|[-\s]+$/g, ''), url: r.url }));
    }],
    ['mp3quran.net (eng)', async () => {
      const d = await fetchJSON(`${SOURCES.mp3quran}/radios?language=eng`);
      return d.radios.map((r) => ({ id: r.id, name: r.name.replace(/^[-\s]+|[-\s]+$/g, ''), url: r.url }));
    }],
  ]);
}

/* ---------- Word by word, tafsir, search (Quran.com) ---------- */
// Languages for which Quran.com has a human word-by-word translation.
const WBW_NATIVE = new Set(['en', 'ur', 'id', 'bn', 'tr', 'fa', 'hi']);

export function verseWords(key, lang = 'en') {
  const l = WBW_NATIVE.has(lang) ? lang : 'en';
  return chain(`words:${l}:${key}`, [
    ['Quran.com', async () => {
      const d = await fetchJSON(`${SOURCES.qurancom}/verses/by_key/${key}?words=true&language=${l}&word_fields=text_uthmani,location`);
      return d.verse.words.filter((w) => w.char_type_name === 'word').map((w) => ({
        pos: w.position, text: w.text_uthmani, tr: w.translation?.text, tl: w.transliteration?.text,
        lang: w.translation?.language_name === 'english' ? 'en' : l, auto: false,
      }));
    }],
  ]);
}

async function gtranslate(lines, lang) {
  const src = lines.map((s) => (s || '').replace(/\n/g, ' ')).join('\n');
  const d = await fetchJSON(`${SOURCES.gtranslate}?client=gtx&sl=en&tl=${encodeURIComponent(lang)}&dt=t&q=${encodeURIComponent(src)}`);
  const out = d[0].map((seg) => seg[0]).join('').split('\n').map((s) => s.trim());
  if (out.length !== lines.length) throw new Error('segmentation');
  return out;
}

/**
 * Word-by-word glosses in `lang`. Quran.com's human translation where it exists;
 * every gloss still in English (whole verse for French, Spanish…, the gaps for
 * Turkish or Hindi) is machine-translated in one request. English is kept if that fails.
 */
export function verseWordsIn(key, lang) {
  if (!lang || lang === 'en') return verseWords(key, 'en');
  return chain(`words:${lang}:${key}`, [
    ['Quran.com + Google Translate', async () => {
      const words = (await verseWords(key, lang)).map((w) => ({ ...w })); // don't touch the cached copy
      const missing = words.filter((w) => w.lang === 'en');
      if (!missing.length) return words;
      try {
        const out = await gtranslate(missing.map((w) => w.tr), lang);
        missing.forEach((w, i) => { w.tr = out[i] || w.tr; w.lang = lang; w.auto = true; });
      } catch { /* keep English for those words */ }
      return words;
    }],
  ]);
}

export const TAFSIRS = [
  { id: 169, name: 'Ibn Kathir (abrégé)', lang: 'en' },
  { id: 16, name: 'Tafsir Muyassar', lang: 'ar' },
  { id: 91, name: 'Tafsir As-Sa‘di', lang: 'ar' },
  { id: 14, name: 'Tafsir Ibn Kathir', lang: 'ar' },
  { id: 15, name: 'Tafsir At-Tabari', lang: 'ar' },
  { id: 90, name: 'Tafsir Al-Qurtubi', lang: 'ar' },
  { id: 168, name: 'Ma‘arif al-Qur’an', lang: 'en' },
  { id: 817, name: 'Tazkirul Quran', lang: 'en' },
];

export function tafsir(id, key) {
  return chain(`tafsir:${id}:${key}`, [
    ['Quran.com', async () => {
      const d = await fetchJSON(`${SOURCES.qurancom}/tafsirs/${id}/by_ayah/${key}`);
      return d.tafsir;
    }],
  ]);
}

export function quranComSearch(q, page = 1, language = 'fr') {
  return chain(`qcs:${language}:${page}:${q}`, [
    ['Quran.com', async () => {
      const d = await fetchJSON(`${SOURCES.qurancom}/search?q=${encodeURIComponent(q)}&size=20&page=${page}&language=${language}`);
      return d.search;
    }],
  ]);
}

export function alquranSearch(q, edition) {
  return chain(`aqs:${edition}:${q}`, [
    ['AlQuran.cloud', async () => {
      const d = await fetchJSON(`${SOURCES.alquran}/search/${encodeURIComponent(q)}/all/${edition}`);
      return d.data?.matches ?? [];
    }],
  ]);
}

/* ---------- Local static API (this repository, /data) ---------- */
export function morph(n) {
  return chain(`morph:${n}`, [['Données locales', () => fetchJSON(`${SOURCES.local}morph/${n}.json`)]]);
}
export function roots() {
  return chain('roots', [['Données locales', () => fetchJSON(`${SOURCES.local}roots.json`)]]);
}
export function lemmas() {
  return chain('lemmas', [['Données locales', () => fetchJSON(`${SOURCES.local}lemmas.json`)]]);
}
export async function allMorph(onProgress) {
  let done = 0;
  const parts = await Promise.all(
    Array.from({ length: 114 }, (_, i) => morph(i + 1).then((m) => { onProgress?.(++done / 114); return m; })),
  );
  return parts;
}

/* ---------- Health check, used by the API page ---------- */
export const PROBES = [
  ['AlQuran.cloud', `${SOURCES.alquran}/ayah/1:1`],
  ['Quran.com', `${SOURCES.qurancom}/chapters/1`],
  ['fawazahmed0 (jsDelivr)', `${SOURCES.fawaz}/editions/fra-muhammadhameedu/1/1.min.json`],
  ['fawazahmed0 (GitHub)', `${SOURCES.fawazRaw}/editions/fra-muhammadhameedu/1/1.min.json`],
  ['mp3quran.net', `${SOURCES.mp3quran}/radios?language=fr`],
  ['Google Traduction', `${SOURCES.gtranslate}?client=gtx&sl=en&tl=fr&dt=t&q=mercy`],
  ['Données locales', `${SOURCES.local}morph/1.json`],
];
export async function probe(url) {
  const t = performance.now();
  try {
    await fetchJSON(url, { timeout: 10000 });
    return { ok: true, ms: Math.round(performance.now() - t) };
  } catch {
    return { ok: false, ms: Math.round(performance.now() - t) };
  }
}
