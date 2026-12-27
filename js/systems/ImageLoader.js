/**
 * ImageLoader.js
 * Mengelola pemuatan gambar berbasis URL eksternal (Wikimedia Commons / Public CDN)
 * dengan lazy-loading, caching memori, dan fallback SVG URI dinamis tanpa Base64.
 */
export class ImageLoader {
  static cache = new Map();

  /**
   * Membuat URL SVG data-utf8 on-the-fly (bukan Base64) sebagai fallback ringan
   * jika URL internet gagal dimuat atau sedang offline.
   */
  static createFallbackSVG(label = 'UFM', bgColor = '#1e293b', isCircle = false) {
    const initials = label
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map(w => w[0].toUpperCase())
      .join('');

    const shape = isCircle
      ? `<circle cx="40" cy="40" r="38" fill="${bgColor}" stroke="#3b82f6" stroke-width="3"/>`
      : `<rect x="4" y="4" width="72" height="72" rx="14" fill="${bgColor}" stroke="#10b981" stroke-width="3"/>`;

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">${shape}<text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-weight="bold" font-size="24">${initials}</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }

  /**
   * Menerapkan URL gambar ke elemen <img> dengan atribut lazy loading & fallback otomatis.
   */
  static applyImage(imgElement, url, fallbackLabel = 'UFM', type = 'club') {
    if (!imgElement) return;
    imgElement.loading = 'lazy';
    imgElement.decoding = 'async';

    const fallbackColor = type === 'player' ? '#1e3a8a' : '#0f172a';
    const fallbackUrl = this.createFallbackSVG(fallbackLabel, fallbackColor, type === 'player');

    if (!url || typeof url !== 'string' || !url.startsWith('http')) {
      imgElement.src = fallbackUrl;
      return;
    }

    imgElement.onerror = () => {
      imgElement.onerror = null;
      imgElement.src = fallbackUrl;
    };

    imgElement.src = url;
  }
}