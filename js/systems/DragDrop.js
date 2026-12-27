/**
 * DragDrop.js
 * Drag & drop berbasis Pointer Events (mouse + touch) untuk tukar posisi pemain.
 *
 * - Mouse : tekan lalu geser sedikit -> mulai drag.
 * - Touch : tahan ~170ms lalu geser (geser langsung = scroll halaman seperti biasa).
 * - Ghost mengikuti jari (sedikit terangkat di atas jari agar tidak tertutup).
 * - Target "snap": cukup lepas di dekat pemain tujuan, tidak harus pas di tengah.
 * - Auto-scroll saat drag mendekati tepi atas / bawah layar.
 * - Petunjuk kecocokan posisi (hijau / kuning / merah) pada semua target selama drag.
 * - Ketuk biasa tetap dilaporkan lewat onTap (mode ketuk-lalu-ketuk).
 */
export class DragDrop {
  static attach(root, options = {}) {
    const cfg = {
      itemSelector: '[data-index]',
      getIndex: (el) => Number(el.dataset.index),
      holdMs: 170,
      moveTolerance: 8,
      snapRadius: 58,
      touchLift: 36,
      getFit: null,   // (fromIdx, toIdx) => 'good' | 'ok' | 'bad'
      onStart: null,  // (idx, el)
      onTap: null,    // (idx, el)
      onDrop: null,   // (fromIdx, toIdx)
      onEnd: null,    // ()
      ...options
    };

    let g = null;       // gesture aktif
    let scrollRaf = 0;

    const items = () => Array.from(root.querySelectorAll(cfg.itemSelector));
    const itemOf = (t) => {
      const el = t && t.closest ? t.closest(cfg.itemSelector) : null;
      return el && root.contains(el) ? el : null;
    };

    // Cegah menu long-press & drag gambar bawaan browser
    root.addEventListener('contextmenu', (e) => { if (itemOf(e.target)) e.preventDefault(); });
    root.addEventListener('dragstart', (e) => { if (itemOf(e.target)) e.preventDefault(); });
    // Blokir scroll halaman HANYA saat drag aktif (harus non-passive)
    document.addEventListener('touchmove', (e) => {
      if (g && g.started && e.cancelable) e.preventDefault();
    }, { passive: false });

    root.addEventListener('pointerdown', (e) => {
      if (g) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const el = itemOf(e.target);
      if (!el) return;

      g = {
        el, idx: cfg.getIndex(el), id: e.pointerId, type: e.pointerType,
        sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY,
        started: false, hover: null, ghost: null, timer: null, w: 0, h: 0
      };
      if (g.type !== 'mouse') g.timer = setTimeout(begin, cfg.holdMs);

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
      window.addEventListener('keydown', onKey);
    });

    function lift() { return g && g.type !== 'mouse' ? cfg.touchLift : 0; }

    function begin() {
      if (!g || g.started) return;
      g.started = true;
      clearTimeout(g.timer);

      const r = g.el.getBoundingClientRect();
      g.w = r.width; g.h = r.height;

      const ghost = g.el.cloneNode(true);
      ghost.classList.remove('selected', 'drag-source', 'drop-hover', 'just-swapped');
      ghost.removeAttribute('style');
      ghost.classList.add('drag-ghost');
      ghost.style.width = `${r.width}px`;
      const face = g.el.querySelector('.pc-face-wrap');
      if (face) ghost.style.setProperty('--face', `${face.getBoundingClientRect().width}px`);
      document.body.appendChild(ghost);
      g.ghost = ghost;

      g.el.classList.add('drag-source');
      root.classList.add('is-dragging');

      if (cfg.getFit) {
        items().forEach((el) => {
          if (el === g.el) return;
          const fit = cfg.getFit(g.idx, cfg.getIndex(el));
          if (fit) el.classList.add(`fit-${fit}`);
        });
      }

      if (navigator.vibrate) navigator.vibrate(12);
      if (cfg.onStart) cfg.onStart(g.idx, g.el);
      place();
      startScrollLoop();
    }

    function place() {
      if (!g || !g.ghost) return;
      g.ghost.style.transform =
        `translate3d(${g.x - g.w / 2}px, ${g.y - g.h / 2 - lift()}px, 0) scale(1.14)`;
    }

    function findTarget() {
      const cx = g.x;
      const cy = g.y - lift();
      let best = null, bestD = Infinity;
      for (const el of items()) {
        if (el === g.el) continue;
        const r = el.getBoundingClientRect();
        const ex = (r.left + r.right) / 2;
        const ey = (r.top + r.bottom) / 2;
        const inside = cx >= r.left - 6 && cx <= r.right + 6 && cy >= r.top - 6 && cy <= r.bottom + 6;
        const d = Math.hypot(cx - ex, cy - ey);
        if ((inside || d <= cfg.snapRadius) && d < bestD) { bestD = d; best = el; }
      }
      return best;
    }

    function updateHover() {
      if (!g || !g.started) return;
      const t = findTarget();
      if (t !== g.hover) {
        if (g.hover) g.hover.classList.remove('drop-hover');
        if (t) {
          t.classList.add('drop-hover');
          if (navigator.vibrate) navigator.vibrate(5);
        }
        g.hover = t;
      }
    }

    function startScrollLoop() {
      cancelAnimationFrame(scrollRaf);
      const tick = () => {
        if (!g || !g.started) return;
        const top = 90;
        const bottom = window.innerHeight - 130; // sisakan area nav bawah
        let dy = 0;
        if (g.y < top) dy = -Math.ceil((top - g.y) / 5);
        else if (g.y > bottom) dy = Math.ceil((g.y - bottom) / 5);
        if (dy) {
          window.scrollBy(0, Math.max(-20, Math.min(20, dy)));
          updateHover();
        }
        scrollRaf = requestAnimationFrame(tick);
      };
      scrollRaf = requestAnimationFrame(tick);
    }

    function onMove(e) {
      if (!g || e.pointerId !== g.id) return;
      g.x = e.clientX; g.y = e.clientY;

      if (!g.started) {
        const dist = Math.hypot(g.x - g.sx, g.y - g.sy);
        if (dist <= cfg.moveTolerance) return;
        if (g.type === 'mouse') begin();
        else { abort(); return; }   // jari bergeser sebelum "tahan" selesai = scroll biasa
      }
      place();
      updateHover();
    }

    function onUp(e) {
      if (!g || e.pointerId !== g.id) return;
      const gg = g;
      const moved = Math.hypot(gg.x - gg.sx, gg.y - gg.sy);

      if (gg.started) {
        const target = gg.hover;
        cleanup();
        if (target) cfg.onDrop && cfg.onDrop(gg.idx, cfg.getIndex(target));
        else if (moved < 10) cfg.onTap && cfg.onTap(gg.idx, gg.el);
      } else {
        cleanup();
        cfg.onTap && cfg.onTap(gg.idx, gg.el);
      }
    }

    function onCancel(e) {
      if (!g || (e && e.pointerId !== g.id)) return;
      cleanup();
    }

    function onKey(e) { if (e.key === 'Escape') cleanup(); }
    function abort() { cleanup(); }

    function cleanup() {
      if (!g) return;
      clearTimeout(g.timer);
      cancelAnimationFrame(scrollRaf);
      if (g.ghost) g.ghost.remove();
      if (g.el) g.el.classList.remove('drag-source');
      items().forEach((el) => el.classList.remove('fit-good', 'fit-ok', 'fit-bad', 'drop-hover'));
      root.classList.remove('is-dragging');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey);
      const wasStarted = g.started;
      g = null;
      if (wasStarted && cfg.onEnd) cfg.onEnd();
    }
  }
}
