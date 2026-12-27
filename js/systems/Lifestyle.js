const ASSETS = [
  { id: 'phone', name: 'Ponsel premium', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.2"/><path d="M10 5h4M11 18.5h2"/></svg>', price: 500, charisma: 4, exposure: 6, description: 'Membuka koneksi media dan mengangkat citra profesional.' },
  { id: 'smartwatch', name: 'Jam pintar', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="7" width="12" height="10" rx="3"/><path d="m9 7-1-4h8l-1 4m-6 10-1 4h8l-1-4M12 10v2l1.5 1"/></svg>', price: 800, charisma: 4, exposure: 2, description: 'Perlengkapan latihan yang memberi kesan disiplin dan profesional.' },
  { id: 'signature-boots', name: 'Sepatu bola signature', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 15.5 7 13l3-5 3 2 2 3 5 2.5 1 3.5H4a2 2 0 0 1-1-3.5Z"/><path d="m8 13 3 1m2-2 2 2M6 21v1m6-1v1m6-1v1"/></svg>', price: 1200, charisma: 5, exposure: 3, description: 'Sepatu personal yang menarik perhatian suporter dan sponsor.' },
  { id: 'motorcycle', name: 'Motor harian', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="m6 17 4-7h4l4 7m-8-7-2-3H5m7 3 2 4h4m-5-4h3l2 2"/></svg>', price: 2500, charisma: 7, exposure: 2, description: 'Kendaraan praktis untuk perjalanan latihan dan kegiatan harian.' },
  { id: 'apartment', name: 'Apartemen', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21V4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v17M2 21h20"/><path d="M8 6h2m4 0h2M8 10h2m4 0h2M8 14h2m4 0h2m-5 7v-4h2v4"/></svg>', price: 4500, charisma: 9, exposure: 3, description: 'Tempat tinggal sendiri dengan biaya rutin yang lebih ringan dari sewa.' },
  { id: 'house', name: 'Rumah', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/><path d="M9 21v-7h6v7M3 10h18"/></svg>', price: 6000, charisma: 12, exposure: 2, description: 'Aset jangka panjang yang memberi status dan ketenangan.' },
  { id: 'family-car', name: 'Mobil keluarga', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 14 2-6h14l2 6v5H3Z"/><path d="m6 8 2-4h8l2 4M3 14h18"/><circle cx="7" cy="18" r="1.5"/><circle cx="17" cy="18" r="1.5"/></svg>', price: 8500, charisma: 12, exposure: 4, description: 'Kendaraan nyaman untuk perjalanan dan membangun citra profesional.' },
  { id: 'training-studio', name: 'Studio latihan pribadi', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10v4m3-7v10m12-10v10m3-7v4M6 12h12"/><path d="M9 4h6m-3 0v3m-3 10v3m6-3v3"/></svg>', price: 10000, charisma: 14, exposure: 4, description: 'Ruang latihan pribadi yang memperkuat citra atlet serius.' },
  { id: 'sports-car', name: 'Mobil sport', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 15 2-5 5-1 3-4h5l3 4 2 2v6H2Z"/><path d="M8 9h9m-14 5h19"/><circle cx="7" cy="17" r="2"/><circle cx="18" cy="17" r="2"/></svg>', price: 15000, charisma: 18, exposure: 10, description: 'Simbol status yang membuat nama lebih mudah dilirik.' }
];

const DONATIONS = [
  { amount: 100, charisma: 1 },
  { amount: 500, charisma: 4 },
  { amount: 2000, charisma: 12 }
];

export class Lifestyle {
  static ASSETS = ASSETS;
  static DONATIONS = DONATIONS;

  static ensure(state, mode = state?.mode) {
    if (!state) return state;
    if (!Array.isArray(state.ownedAssets)) state.ownedAssets = [];
    state.charisma = Math.max(0, Number(state.charisma) || 0);
    state.charityTotal = Math.max(0, Number(state.charityTotal) || 0);
    if (!Array.isArray(state.lifestyleHistory)) state.lifestyleHistory = [];
    if (mode !== 'BE_A_STAR') state.personalCash = Math.max(0, Number(state.personalCash) || 0);
    return state;
  }

  static balance(state, mode = state?.mode) {
    this.ensure(state, mode);
    return mode === 'BE_A_STAR' ? Math.max(0, Number(state?.cash) || 0) : Math.max(0, Number(state?.personalCash) || 0);
  }

  static spend(state, amount, mode = state?.mode) {
    if (mode === 'BE_A_STAR') state.cash = Math.max(0, (Number(state.cash) || 0) - amount);
    else state.personalCash = Math.max(0, (Number(state.personalCash) || 0) - amount);
  }

  static buy(state, assetId, mode = state?.mode) {
    this.ensure(state, mode);
    const asset = ASSETS.find(item => item.id === assetId);
    if (!asset) return { ok: false, text: 'Aset tidak ditemukan.' };
    if (state.ownedAssets.includes(asset.id)) return { ok: false, text: `${asset.name} sudah dimiliki.` };
    if (this.balance(state, mode) < asset.price) return { ok: false, text: `Uang pribadi belum cukup untuk membeli ${asset.name}.` };
    this.spend(state, asset.price, mode);
    state.ownedAssets.push(asset.id);
    state.charisma += asset.charisma;
    if (mode === 'BE_A_STAR') state.mediaExposure = Math.min(100, (Number(state.mediaExposure) || 0) + asset.exposure);
    state.lifestyleHistory.unshift({ type: 'asset', id: asset.id, name: asset.name, price: asset.price, season: state.season || '' });
    return { ok: true, text: `${asset.name} berhasil dibeli. Kharisma +${asset.charisma}.` };
  }

  static donate(state, amount, mode = state?.mode) {
    this.ensure(state, mode);
    const donation = DONATIONS.find(item => item.amount === Number(amount));
    if (!donation) return { ok: false, text: 'Nominal amal tidak tersedia.' };
    if (this.balance(state, mode) < donation.amount) return { ok: false, text: 'Uang pribadi belum cukup untuk amal ini.' };
    this.spend(state, donation.amount, mode);
    state.charityTotal += donation.amount;
    state.charisma += donation.charisma;
    if (mode === 'BE_A_STAR') state.mediaExposure = Math.min(100, (Number(state.mediaExposure) || 0) + Math.ceil(donation.charisma / 2));
    state.lifestyleHistory.unshift({ type: 'charity', amount: donation.amount, charisma: donation.charisma, season: state.season || '' });
    return { ok: true, text: `Donasi €${donation.amount.toLocaleString('id-ID')} tersalurkan. Kharisma +${donation.charisma}.` };
  }
}
