// "Partager" block in the footer of every page: QR codes for the site and the current page.
import { $, $$, toast } from './ui.js';

const QR_SOURCES = [
  (url) => `https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=0&format=svg&data=${encodeURIComponent(url)}`,
  (url) => `https://quickchart.io/qr?size=320&margin=0&format=svg&text=${encodeURIComponent(url)}`,
];

const siteUrl = () => `${location.origin}${location.pathname}`;
const pageUrl = () => location.href;

function setQR(img, url) {
  if (img.dataset.url === url) return;
  img.dataset.url = url;
  let i = 0;
  img.onerror = () => { if (++i < QR_SOURCES.length) img.src = QR_SOURCES[i](url); };
  img.src = QR_SOURCES[0](url);
}

function urlFor(card) {
  return card.dataset.share === 'site' ? siteUrl() : pageUrl();
}

export function updateShare() {
  for (const card of $$('.share-card')) {
    const url = urlFor(card);
    setQR($('.qr', card), url);
    $('.share-url', card).textContent = decodeURI(url).replace(/^https?:\/\//, '');
  }
}

async function copy(url) {
  try {
    await navigator.clipboard.writeText(url);
    toast('Lien copié');
  } catch {
    prompt('Copiez ce lien :', url);
  }
}

export function initShare() {
  for (const card of $$('.share-card')) {
    $('[data-act="copy"]', card).onclick = () => copy(urlFor(card));
    $('[data-act="share"]', card).onclick = async () => {
      const url = urlFor(card);
      const title = card.dataset.share === 'site' ? 'وسيمة Wassima — Le Coran' : document.title;
      if (navigator.share) {
        try { await navigator.share({ title, url }); } catch { /* cancelled */ }
      } else copy(url);
    };
  }
  updateShare();
}
