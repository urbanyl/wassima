// Arabic text utilities: normalisation, Buckwalter transliteration, Latin folding.

const BW = {
  "'": 'ء', '|': 'آ', '>': 'أ', '&': 'ؤ', '<': 'إ', '}': 'ئ', A: 'ا', b: 'ب', p: 'ة',
  t: 'ت', v: 'ث', j: 'ج', H: 'ح', x: 'خ', d: 'د', '*': 'ذ', r: 'ر', z: 'ز', s: 'س',
  $: 'ش', S: 'ص', D: 'ض', T: 'ط', Z: 'ظ', E: 'ع', g: 'غ', f: 'ف', q: 'ق', k: 'ك',
  l: 'ل', m: 'م', n: 'ن', h: 'ه', w: 'و', Y: 'ى', y: 'ي', '{': 'ٱ',
};

const ARABIC_RE = /[؀-ۿݐ-ݿࢠ-ࣿ]/;
const QURANIC_MARKS = /[ۖ-ࣰۭ-ࣳـ]/g;
const HARAKAT = /[ً-ٟ]/g;
const DAGGER = /ٰ/g;

export const isArabic = (s) => ARABIC_RE.test(s);

export function fromBuckwalter(s) {
  return [...s].map((c) => BW[c] ?? c).join('');
}

/** Interpret a root typed as Arabic, Buckwalter ("rHm") or with separators ("ر ح م", "r-H-m"). */
export function parseRootInput(raw) {
  const s = raw.trim().replace(/[\s\-_.·,]+/g, '');
  if (!s) return '';
  if (isArabic(s)) return s;
  if (/^[A-Za-z'|>&<}$*{]+$/.test(s)) return fromBuckwalter(s);
  return s;
}

/** Base normalisation: drop Quranic annotation marks, tatweel, unify alef wasla. */
function base(s) {
  return s.replace(QURANIC_MARKS, '').replace(/ٱ/g, 'ا');
}

/**
 * Normalise Arabic for matching.
 * keepVowels=false returns the consonantal skeleton with loose letter folding.
 * Returns up to two variants because Uthmani dagger alef may correspond to
 * either nothing (الرحمن) or a full alef (الكتاب) in modern spelling.
 */
export function variants(s, keepVowels = false) {
  let t = base(s);
  if (keepVowels) return [t.replace(DAGGER, '')];
  t = t.replace(HARAKAT, '');
  const fold = (x) =>
    x.replace(/ءا/g, 'ا').replace(/[أإآٲٳ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
  const a = fold(t.replace(DAGGER, ''));
  const b = fold(t.replace(DAGGER, 'ا')).replace(/اا/g, 'ا');
  return a === b ? [a] : [a, b];
}

export const normalize = (s, keepVowels = false) => variants(s, keepVowels)[0];

/** Loose root key: hamza seats folded so أمن == امن == ءمن. */
export function rootKey(s) {
  return base(s).replace(HARAKAT, '').replace(DAGGER, '').replace(/[أإآءؤئ]/g, 'ء').replace(/ى/g, 'ي');
}

/** Latin folding that keeps a 1:1 char mapping with the source, for highlighting. */
export function foldLatin(s) {
  let out = '';
  for (const c of s) {
    const n = c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const v = n.length === c.length ? n : c.toLowerCase().slice(0, c.length).padEnd(c.length, ' ');
    out += v.replace(/[’‘`]/g, "'");
  }
  return out;
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const toArabicDigits = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);

/** Verse tokens that carry no letters (stop/pause signs) */
export const isMarkToken = (t) => /^[ۖ-ࣰۭ-ࣳ\s]+$/.test(t);

export const spacedRoot = (r) => [...r].join(' ');
