/**
 * Icons.js — ikon SVG bergaya game (solid, sudut membulat, dua warna).
 * Warna utama = currentColor, aksen = var(--ico-accent). Tidak ada emoji.
 */
const wrap = (body, cls = '') =>
  `<svg class="gi ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;

const A = 'var(--ico-accent, #facc15)';
const D = 'rgba(0,0,0,0.28)';

const PATHS = {
  home: `<path d="M2.8 11.4 12 3l9.2 8.4a1 1 0 0 1-.68 1.74H19V20a1.2 1.2 0 0 1-1.2 1.2H6.2A1.2 1.2 0 0 1 5 20v-6.86H3.48a1 1 0 0 1-.68-1.74Z" fill="currentColor"/>
         <rect x="9.9" y="13.4" width="4.2" height="7.8" rx="1.1" fill="${A}"/>
         <path d="M12 3 2.8 11.4a1 1 0 0 0 .68 1.74H5V11l7-6.3Z" fill="#fff" opacity=".18"/>`,
  club: `<path d="M12 2.4 20 5.4v6.2c0 4.6-3.1 8.2-8 10-4.9-1.8-8-5.4-8-10V5.4Z" fill="currentColor"/>
         <path d="M12 2.4v19.2c4.9-1.8 8-5.4 8-10V5.4Z" fill="${D}"/>
         <path d="m12 6.6 1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5Z" fill="${A}"/>`,
  squad: `<circle cx="8.2" cy="7.6" r="3.2" fill="currentColor"/>
          <path d="M2.2 19.6c.3-3.8 2.7-6 6-6s5.7 2.2 6 6a1 1 0 0 1-1 1.1H3.2a1 1 0 0 1-1-1.1Z" fill="currentColor"/>
          <circle cx="16.8" cy="8.4" r="2.8" fill="${A}"/>
          <path d="M15.4 13.9c3.4-.5 6 1.5 6.4 5.4a1 1 0 0 1-1 1.1h-4.3c0-2.6-.4-4.9-1.1-6.5Z" fill="${A}"/>`,
  tactics: `<rect x="2.6" y="4.4" width="18.8" height="15.2" rx="2.6" fill="currentColor"/>
            <path d="M12 4.4v15.2" stroke="${D}" stroke-width="1.6"/>
            <circle cx="12" cy="12" r="3" fill="none" stroke="${D}" stroke-width="1.6"/>
            <circle cx="7" cy="9" r="1.7" fill="${A}"/><circle cx="7" cy="15" r="1.7" fill="${A}"/>
            <circle cx="17" cy="12" r="1.7" fill="${A}"/>
            <path d="M8.8 9.4c2.2.4 3.2 1.1 4.2 2.3" fill="none" stroke="${A}" stroke-width="1.3" stroke-linecap="round"/>`,
  trophy: `<path d="M7 3.2h10v5.4a5 5 0 0 1-10 0Z" fill="currentColor"/>
           <path d="M7 5H3.6c-.4 2.9.9 5 3.6 5.5M17 5h3.4c.4 2.9-.9 5-3.6 5.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
           <rect x="10.7" y="12.8" width="2.6" height="4" fill="currentColor"/>
           <rect x="7.4" y="16.6" width="9.2" height="4" rx="1.4" fill="${A}"/>
           <path d="M9.2 4.6v4a2.8 2.8 0 0 0 1.5 2.4" stroke="#fff" stroke-width="1.3" stroke-linecap="round" fill="none" opacity=".35"/>`,
  profile: `<circle cx="12" cy="7.6" r="4.4" fill="currentColor"/>
            <path d="M3.6 20.2c.5-4.5 3.6-7 8.4-7s7.9 2.5 8.4 7a1 1 0 0 1-1 1.1H4.6a1 1 0 0 1-1-1.1Z" fill="currentColor"/>
            <path d="M8.4 19.6h7.2" stroke="${A}" stroke-width="1.8" stroke-linecap="round"/>`,
  rest: `<path d="M19.6 14.6A8.4 8.4 0 0 1 9.4 4.4a8.4 8.4 0 1 0 10.2 10.2Z" fill="currentColor"/>
         <path d="M14.2 3.6h4.6l-4.6 5.2h4.8" fill="none" stroke="${A}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`,
  bring: `<path d="M8.4 7.6V6.4A3.6 3.6 0 0 1 12 2.8a3.6 3.6 0 0 1 3.6 3.6v1.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
          <rect x="3.4" y="7.4" width="17.2" height="13.6" rx="3.4" fill="currentColor"/>
          <path d="M3.4 12.6h17.2" stroke="${D}" stroke-width="1.6"/>
          <path d="M12 10.2v5.6M9.2 13h5.6" stroke="${A}" stroke-width="2" stroke-linecap="round"/>`,
  sell: `<circle cx="12" cy="12" r="9.4" fill="${A}"/>
         <circle cx="12" cy="12" r="6.7" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="1.5"/>
         <path d="M14.6 9.2c-.5-1-1.4-1.5-2.6-1.5-1.5 0-2.6.8-2.6 2s1 1.7 2.6 2.1c1.6.4 2.6.9 2.6 2.1s-1.1 2-2.6 2c-1.3 0-2.2-.6-2.7-1.6M12 6.2v1.5M12 16.3v1.6" fill="none" stroke="#3b2a05" stroke-width="1.7" stroke-linecap="round"/>`,
  wallet: `<rect x="2.6" y="5.4" width="18.8" height="14.2" rx="3.2" fill="currentColor"/>
           <path d="M2.6 9.4h18.8" stroke="${D}" stroke-width="1.6"/>
           <rect x="14.4" y="12.2" width="7" height="4.2" rx="2" fill="${A}"/>
           <circle cx="16.9" cy="14.3" r="1" fill="#3b2a05"/>`,
  target: `<circle cx="12" cy="12" r="9.2" fill="currentColor"/><circle cx="12" cy="12" r="5.6" fill="rgba(0,0,0,.35)"/><circle cx="12" cy="12" r="2.6" fill="${A}"/>`,
  star: `<path d="m12 2.8 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8 6.6 19.7l1-6.1L3.2 9.3l6.1-.9Z" fill="currentColor"/>`
};

export function icon(name, cls = '') {
  return wrap(PATHS[name] || '', cls);
}

/** Ganti semua <i data-icon="nama"> di dalam root menjadi SVG. */
export function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach(el => {
    el.innerHTML = icon(el.dataset.icon);
    el.removeAttribute('data-icon');
  });
}
