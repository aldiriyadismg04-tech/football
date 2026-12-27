/**
 * PlayerAttributes.js — atribut pemain untuk Player Life System.
 * 6 atribut (sama dengan pilihan fokus latihan). OVR = rata-rata berbobot menurut posisi,
 * sehingga OVR lama tetap konsisten: atribut awal dibentuk agar rata-rata berbobotnya == OVR.
 */
export const ATTRS = ['finishing', 'pace', 'dribbling', 'passing', 'physical', 'defending'];

export const ATTR_LABEL = {
  finishing: 'Finishing', pace: 'Pace', dribbling: 'Dribbling',
  passing: 'Passing', physical: 'Physical', defending: 'Defending'
};

// Bobot kontribusi tiap atribut terhadap OVR, per posisi (jumlah = 1).
export const POS_WEIGHTS = {
  GK: { finishing: 0.02, pace: 0.10, dribbling: 0.03, passing: 0.15, physical: 0.15, defending: 0.55 },
  CB: { finishing: 0.03, pace: 0.10, dribbling: 0.05, passing: 0.12, physical: 0.25, defending: 0.45 },
  FB: { finishing: 0.05, pace: 0.22, dribbling: 0.13, passing: 0.15, physical: 0.15, defending: 0.30 },
  M:  { finishing: 0.12, pace: 0.10, dribbling: 0.20, passing: 0.30, physical: 0.15, defending: 0.13 },
  F:  { finishing: 0.34, pace: 0.18, dribbling: 0.20, passing: 0.10, physical: 0.13, defending: 0.05 }
};

// Profil bawaan (offset relatif terhadap OVR) agar tiap posisi punya "bentuk" yang masuk akal.
const SHAPE = {
  GK: { finishing: -30, pace: -12, dribbling: -25, passing: -6, physical: -4, defending: 6 },
  CB: { finishing: -24, pace: -6, dribbling: -14, passing: -4, physical: 3, defending: 7 },
  FB: { finishing: -16, pace: 4, dribbling: -2, passing: -2, physical: -2, defending: 2 },
  M:  { finishing: -6, pace: -3, dribbling: 2, passing: 5, physical: -2, defending: -5 },
  F:  { finishing: 6, pace: 3, dribbling: 3, passing: -6, physical: -4, defending: -22 }
};

export const DEFAULT_FOCUS = { GK: 'defending', CB: 'defending', FB: 'pace', M: 'passing', F: 'finishing' };

export function posKey(pos) { return POS_WEIGHTS[pos] ? pos : 'M'; }

export function overallFromAttrs(attrs, pos) {
  const w = POS_WEIGHTS[posKey(pos)];
  return Math.round(ATTRS.reduce((s, a) => s + (attrs[a] ?? 50) * w[a], 0));
}

export function weightedAvg(attrs, pos) {
  const w = POS_WEIGHTS[posKey(pos)];
  return ATTRS.reduce((s, a) => s + (attrs[a] ?? 50) * w[a], 0);
}

/** Hash deterministik 0..1 (tanpa Math.random) supaya atribut/umur estimasi tidak berubah-ubah. */
export function hash01(str, salt = 0) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return ((h >>> 0) % 100000) / 100000;
}

/** Bentuk atribut dari OVR + posisi; rata-rata berbobot dipaksa == OVR. */
export function buildAttributes(name, pos, overall) {
  const key = posKey(pos);
  const raw = {};
  ATTRS.forEach((a, i) => {
    raw[a] = overall + SHAPE[key][a] + (hash01(name, 31 + i) - 0.5) * 6;
  });
  const shift = overall - weightedAvg(raw, key);
  const out = {};
  ATTRS.forEach(a => { out[a] = Math.max(25, Math.min(99, Math.round((raw[a] + shift) * 10) / 10)); });
  return out;
}
