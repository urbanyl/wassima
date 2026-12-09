// Global audio player: verse-by-verse queues and live radio streams.
import { $, icon } from './ui.js';

const audio = new Audio();
audio.preload = 'auto';
const state = { queue: [], index: -1, live: false, repeat: false, title: '', subtitle: '' };
const bar = () => $('#player');

function emit() {
  const item = state.queue[state.index];
  document.dispatchEvent(new CustomEvent('player:change', {
    detail: { key: item?.key ?? null, playing: !audio.paused, live: state.live },
  }));
}

function render() {
  const el = bar();
  const item = state.queue[state.index];
  if (!item) { el.hidden = true; document.body.classList.remove('has-player'); return; }
  el.hidden = false;
  document.body.classList.add('has-player');
  $('.pl-title', el).textContent = item.title || state.title;
  $('.pl-sub', el).textContent = state.live ? 'En direct' : item.subtitle || state.subtitle;
  $('.pl-live', el).hidden = !state.live;
  $('.pl-toggle', el).innerHTML = icon(audio.paused ? 'play' : 'pause');
  $('.pl-toggle', el).setAttribute('aria-label', audio.paused ? 'Lecture' : 'Pause');
  $('.pl-prev', el).disabled = state.live || state.index <= 0;
  $('.pl-next', el).disabled = state.live || state.index >= state.queue.length - 1;
  $('.pl-repeat', el).hidden = state.live;
  $('.pl-repeat', el).classList.toggle('on', state.repeat);
  $('.pl-progress', el).hidden = state.live;
  emit();
}

function load(i) {
  const item = state.queue[i];
  if (!item) return;
  state.index = i;
  item._try = 0;
  audio.src = item.url;
  audio.play().catch(() => {});
  render();
}

audio.addEventListener('ended', () => {
  if (state.live) return;
  if (state.repeat) { audio.currentTime = 0; audio.play(); return; }
  if (state.index < state.queue.length - 1) load(state.index + 1);
  else render();
});
audio.addEventListener('error', () => {
  const item = state.queue[state.index];
  if (item?.alt?.length && item._try < item.alt.length) {
    audio.src = item.alt[item._try++];
    audio.play().catch(() => {});
  } else if (item && !state.live) {
    if (state.index < state.queue.length - 1) load(state.index + 1);
  } else if (item && state.live && (item._retry = (item._retry || 0) + 1) <= 4) {
    // Shoutcast relays sometimes answer 500 on the first connection: reconnect.
    $('.pl-sub', bar()).textContent = 'Connexion…';
    setTimeout(() => {
      if (state.queue[0] !== item) return;
      audio.src = `${item.url}${item.url.includes('?') ? '&' : '?'}r=${Date.now()}`;
      audio.play().catch(() => {});
    }, 800 * item._retry);
  } else {
    $('.pl-sub', bar()).textContent = 'Flux indisponible, essayez une autre radio';
  }
});
audio.addEventListener('playing', () => {
  if (state.live) $('.pl-sub', bar()).textContent = 'En direct';
});
['play', 'pause'].forEach((e) => audio.addEventListener(e, render));
audio.addEventListener('timeupdate', () => {
  if (state.live || !audio.duration) return;
  $('.pl-progress span', bar()).style.width = `${(audio.currentTime / audio.duration) * 100}%`;
});

export function playQueue(queue, start = 0, meta = {}) {
  state.queue = queue;
  state.live = false;
  state.title = meta.title || '';
  state.subtitle = meta.subtitle || '';
  load(start);
}

export function playLive(url, title) {
  state.queue = [{ url, title, key: `live:${url}` }];
  state.live = true;
  load(0);
}

export function playOnce(url) {
  const a = new Audio(url);
  a.play().catch(() => {});
}

export const current = () => ({ key: state.queue[state.index]?.key, playing: !audio.paused, live: state.live });
export function toggle() { if (audio.paused) audio.play().catch(() => {}); else audio.pause(); }
export function stop() { audio.pause(); audio.removeAttribute('src'); state.queue = []; state.index = -1; render(); }

export function initPlayer() {
  const el = bar();
  el.innerHTML = `
    <div class="pl-progress"><span></span></div>
    <div class="pl-inner">
      <div class="pl-meta"><div class="pl-title"></div><div class="pl-sub"><span></span></div></div>
      <span class="pl-live" hidden>LIVE</span>
      <div class="pl-controls">
        <button class="icon-btn pl-repeat" aria-label="Répéter le verset" title="Répéter le verset">${icon('repeat')}</button>
        <button class="icon-btn pl-prev" aria-label="Précédent">${icon('prev')}</button>
        <button class="icon-btn pl-toggle primary" aria-label="Lecture">${icon('play')}</button>
        <button class="icon-btn pl-next" aria-label="Suivant">${icon('next')}</button>
        <button class="icon-btn pl-close" aria-label="Fermer">${icon('close')}</button>
      </div>
    </div>`;
  $('.pl-toggle', el).onclick = toggle;
  $('.pl-prev', el).onclick = () => load(state.index - 1);
  $('.pl-next', el).onclick = () => load(state.index + 1);
  $('.pl-repeat', el).onclick = () => { state.repeat = !state.repeat; render(); };
  $('.pl-close', el).onclick = stop;
  $('.pl-progress', el).onclick = (e) => {
    if (!audio.duration) return;
    const r = e.currentTarget.getBoundingClientRect();
    audio.currentTime = ((e.clientX - r.left) / r.width) * audio.duration;
  };
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || /INPUT|SELECT|TEXTAREA|BUTTON/.test(document.activeElement.tagName)) return;
    if (!state.queue.length) return;
    e.preventDefault();
    toggle();
  });
  if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('previoustrack', () => load(state.index - 1));
    navigator.mediaSession.setActionHandler('nexttrack', () => load(state.index + 1));
  }
  render();
}
