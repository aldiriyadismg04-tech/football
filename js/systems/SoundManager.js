/**
 * SoundManager.js
 * Procedural Web Audio API SFX (Tanpa file MP3 eksternal, 0 KB asset weight).
 */
export class SoundManager {
  static ctx = null;
  static muted = false;

  static init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  static toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  static playTone(freq, type = 'sine', duration = 0.1, delay = 0, vol = 0.12) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration);
  }

  static click() {
    this.playTone(680, 'triangle', 0.05, 0, 0.08);
  }

  static swap() {
    this.playTone(440, 'sine', 0.06, 0, 0.1);
    this.playTone(660, 'sine', 0.08, 0.05, 0.1);
  }

  static whistle() {
    this.playTone(2650, 'sine', 0.18, 0, 0.12);
    this.playTone(2780, 'sine', 0.35, 0.22, 0.14);
  }

  static goal() {
    // Chord kemenangan + gemuruh singkat
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this.playTone(f, 'sawtooth', 0.45, idx * 0.06, 0.08);
    });
  }

  static card() {
    this.playTone(300, 'square', 0.14, 0, 0.09);
  }

  static coin() {
    this.playTone(987.77, 'sine', 0.09, 0, 0.12);
    this.playTone(1318.51, 'sine', 0.25, 0.09, 0.12);
  }

  static takeoverFanfare() {
    [440, 554.37, 659.25, 880].forEach((f, idx) => {
      this.playTone(f, 'triangle', 0.3, idx * 0.1, 0.14);
    });
  }
}