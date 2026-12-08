// Unified Decoder & Stage-1 Popup Builders for Dense OSM Amenities
// Supports: michi_no_eki, fuel_stations, ev_chargers, public_toilets, water_stations

import { PREF_BY_ID } from '../data/jpData';
import { REGIONAL_FUEL_PRICES } from '../data/jpExtendedData';

function escHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function normalizeUrl(url) {
  if (!url) return '';
  const u = String(url).trim();
  if (!u) return '';
  if (/^https?:\/\//i.test(u)) return u;
  return `https://${u}`;
}

export function getFuelBrandColor(brand = '') {
  if (/ENEOS/i.test(brand)) return '#ea580c';
  if (/apollo|出光/i.test(brand)) return '#dc2626';
  if (/コスモ|Cosmo/i.test(brand)) return '#0284c7';
  if (/JA-SS/i.test(brand)) return '#15803d';
  if (/宇佐美|Usami/i.test(brand)) return '#2563eb';
  if (/SOLATO|太陽/i.test(brand)) return '#0d9488';
  if (/キグナス|Kygnus/i.test(brand)) return '#7c3aed';
  if (/昭和シェル|Shell/i.test(brand)) return '#d97706';
  return '#b45309';
}

export function getEvOpColor(op = '') {
  if (/Tesla/i.test(op)) return '#dc2626';
  if (/CHAdeMO/i.test(op)) return '#059669';
  if (/e-Mobility|NCS/i.test(op)) return '#0284c7';
  if (/日産|Nissan/i.test(op)) return '#1e40af';
  if (/イオン|AEON/i.test(op)) return '#9333ea';
  if (/トヨタ|Toyota|Lexus/i.test(op)) return '#0d9488';
  return '#10b981';
}

export function parseAmenityRow(layerKey, row, dataset, idx) {
  if (!row) return null;

  if (layerKey === 'michi_no_eki') {
    const [name, lat, lng, prefId = 0, flags = 0, hours = '', phone = '', website = '', enName = ''] = row;
    const pref = prefId ? PREF_BY_ID[prefId] : null;
    const fuel = pref ? REGIONAL_FUEL_PRICES[pref.regionId] : null;
    return {
      id: `michi_${idx}`,
      category: 'michi_no_eki',
      zh: name,
      en: enName || name,
      lat,
      lng,
      prefId: prefId || null,
      flags,
      hours,
      phone,
      website: normalizeUrl(website),
      has24hParking: Boolean(flags & 1),
      hasToilets: Boolean(flags & 2),
      hasEv: Boolean(flags & 4),
      hasOnsen: Boolean(flags & 8),
      hasShopFood: Boolean(flags & 16),
      hasWheelchair: Boolean(flags & 32),
      hasWifi: Boolean(flags & 64),
      regionalFuel: fuel,
    };
  }

  if (layerKey === 'fuel_stations') {
    const [latI5, lngI5, bIdx, flags = 0, prefId = 0, name = '', hours = ''] = row;
    const brand = dataset?.b?.[bIdx] || '加油站';
    const lat = latI5 / 1e5;
    const lng = lngI5 / 1e5;
    const pref = prefId ? PREF_BY_ID[prefId] : null;
    const fuel = pref ? REGIONAL_FUEL_PRICES[pref.regionId] : null;
    const displayName = name ? (name === brand ? `${brand} 加油站` : name) : `${brand} 加油站`;
    return {
      id: `fuel_${idx}`,
      category: 'fuel_stations',
      zh: displayName,
      en: `${brand} Service Station`,
      brand,
      lat,
      lng,
      prefId: prefId || null,
      flags,
      hours,
      is24h: Boolean(flags & 1),
      isSelf: Boolean(flags & 2),
      hasDiesel: Boolean(flags & 4),
      hasHighOct: Boolean(flags & 8),
      hasKerosene: Boolean(flags & 16),
      hasWash: Boolean(flags & 32),
      hasShop: Boolean(flags & 64),
      hasLpg: Boolean(flags & 128),
      regionalFuel: fuel,
    };
  }

  if (layerKey === 'ev_chargers') {
    const [latI5, lngI5, oIdx, flags = 0, cap = 0, kw = 0, prefId = 0, name = '', hours = ''] = row;
    const operator = dataset?.o?.[oIdx] || 'EV 充電站';
    const lat = latI5 / 1e5;
    const lng = lngI5 / 1e5;
    const pref = prefId ? PREF_BY_ID[prefId] : null;
    const displayName = name || `${operator} EV 充電點`;
    return {
      id: `ev_${idx}`,
      category: 'ev_chargers',
      zh: displayName,
      en: `${operator} EV Charger`,
      operator,
      lat,
      lng,
      prefId: prefId || null,
      flags,
      cap,
      kw,
      hours,
      hasChademo: Boolean(flags & 1),
      hasAc: Boolean(flags & 2),
      hasTesla: Boolean(flags & 4),
      is24h: Boolean(flags & 8),
      isFree: Boolean(flags & 16),
      isPaid: Boolean(flags & 32),
      gridFreq: pref ? (pref.id <= 15 || pref.id === 19 || (pref.id === 22 && lng >= 138.6) ? '50 Hz (東日本)' : '60 Hz (西日本)') : null,
    };
  }

  if (layerKey === 'public_toilets') {
    const [latI5, lngI5, flags = 0, name = '', hours = ''] = row;
    const lat = latI5 / 1e5;
    const lng = lngI5 / 1e5;
    return {
      id: `wc_${idx}`,
      category: 'public_toilets',
      zh: name || '公眾洗手間 (Public Restroom)',
      en: name || 'Public Restroom',
      lat,
      lng,
      flags,
      hours,
      isFree: Boolean(flags & 1) || !Boolean(flags & 2),
      isPaid: Boolean(flags & 2),
      hasWheelchair: Boolean(flags & 4),
      hasDiaper: Boolean(flags & 8),
      is24h: Boolean(flags & 16),
      isUnisex: Boolean(flags & 32),
      isTransitOrPark: Boolean(flags & 64),
      isIndoor: Boolean(flags & 128),
    };
  }

  if (layerKey === 'water_stations') {
    const [latI5, lngI5, flags = 0, name = '', hours = ''] = row;
    const lat = latI5 / 1e5;
    const lng = lngI5 / 1e5;
    const isSpring = Boolean(flags & 2);
    return {
      id: `wat_${idx}`,
      category: 'water_stations',
      zh: name || (isSpring ? '天然湧水・名水給水點' : '免費飲水機・裝水站'),
      en: name || (isSpring ? 'Natural Spring Water Point' : 'Free Drinking Water Refill'),
      lat,
      lng,
      flags,
      hours,
      hasBottle: Boolean(flags & 1),
      isSpring,
      hasWheelchair: Boolean(flags & 4),
      isIndoor: Boolean(flags & 8),
      is24h: Boolean(flags & 16),
      isFree: true,
    };
  }

  return null;
}

export function buildAmenityPopupHtml(poi, isZh = true) {
  if (!poi) return '';
  const pills = [];
  let badge = '';
  let badgeColor = '#0b5cab';
  let subline = '';

  if (poi.category === 'michi_no_eki') {
    badge = isZh ? '道之駅 Michi-no-Eki' : 'Michi-no-Eki';
    badgeColor = '#d97706';
    const pref = poi.prefId ? PREF_BY_ID[poi.prefId] : null;
    if (pref) pills.push(isZh ? pref.name_zh : pref.name_en);
    if (poi.has24hParking) pills.push(isZh ? '🅿 24h停車' : '24h Parking');
    if (poi.hasToilets) pills.push(isZh ? '🚻 廁所' : 'Toilets');
    if (poi.hasEv) pills.push('⚡ EV充電');
    if (poi.hasOnsen) pills.push(isZh ? '♨ 溫泉' : 'Onsen');
    if (poi.hasShopFood) pills.push(isZh ? '🍱 農產餐飲' : 'Food & Market');
    if (poi.hasWheelchair) pills.push('♿ 無障礙');
    if (poi.hours) subline = `🕐 ${poi.hours}`;
  } else if (poi.category === 'fuel_stations') {
    badge = poi.brand || (isZh ? '油站' : 'Fuel');
    badgeColor = getFuelBrandColor(poi.brand);
    if (poi.is24h) pills.push('🕐 24H');
    if (poi.isSelf) pills.push(isZh ? '⛽ セルフ自助' : 'Self-Service');
    if (poi.hasDiesel) pills.push(isZh ? '🛢 輕油' : 'Diesel');
    if (poi.hasHighOct) pills.push('⚡ ハイオク');
    if (poi.hasKerosene) pills.push(isZh ? '🔥 燈油' : 'Kerosene');
    if (poi.hasWash) pills.push(isZh ? '🚿 洗車' : 'Car Wash');
    if (poi.regionalFuel) {
      subline = isZh
        ? `參考油價：普通 ¥${poi.regionalFuel.reg}/L · 輕油 ¥${poi.regionalFuel.diesel}/L`
        : `Avg Price: Reg ¥${poi.regionalFuel.reg}/L · Diesel ¥${poi.regionalFuel.diesel}/L`;
    } else if (poi.hours) {
      subline = `🕐 ${poi.hours}`;
    }
  } else if (poi.category === 'ev_chargers') {
    badge = poi.operator || 'EV Charger';
    badgeColor = getEvOpColor(poi.operator);
    if (poi.hasChademo) pills.push('⚡ CHAdeMO 快充');
    if (poi.hasTesla) pills.push('TESLA');
    if (poi.hasAc) pills.push('🔌 200V 普通充電');
    if (poi.kw > 0) pills.push(`${poi.kw} kW`);
    if (poi.cap > 0) pills.push(`${poi.cap}${isZh ? '台車位' : ' bays'}`);
    if (poi.is24h) pills.push('🕐 24H');
    if (poi.isFree) pills.push(isZh ? '🆓 免費' : 'Free');
    if (poi.hours && !poi.is24h) subline = `🕐 ${poi.hours}`;
  } else if (poi.category === 'public_toilets') {
    badge = isZh ? '公眾廁所' : 'Public Toilet';
    badgeColor = '#0284c7';
    pills.push(poi.isPaid ? (isZh ? '🪙 付費清潔' : 'Paid') : (isZh ? '🆓 免費開放' : 'Free'));
    if (poi.hasWheelchair) pills.push(isZh ? '♿ 多功能無障礙' : 'Wheelchair');
    if (poi.hasDiaper) pills.push(isZh ? '👶 尿布台' : 'Baby Changing');
    if (poi.is24h) pills.push('🕐 24H');
    if (poi.isIndoor) pills.push(isZh ? '🏠 室內' : 'Indoor');
    if (poi.hours && !poi.is24h) subline = `🕐 ${poi.hours}`;
  } else if (poi.category === 'water_stations') {
    badge = poi.isSpring ? (isZh ? '天然湧泉水站' : 'Spring Water') : (isZh ? '免費飲水站' : 'Drinking Water');
    badgeColor = '#06b6d4';
    pills.push(isZh ? '💧 可免費取水' : 'Free Potable');
    if (poi.hasBottle) pills.push(isZh ? '🧴 支援自帶水壺' : 'Bottle Refill');
    if (poi.isSpring) pills.push(isZh ? '⛰ 天然名水' : 'Natural Spring');
    if (poi.hasWheelchair) pills.push('♿ 無障礙');
    if (poi.is24h) pills.push('🕐 24H');
    if (poi.hours) subline = `🕐 ${poi.hours}`;
  }

  const pillsHtml = pills
    .slice(0, 5)
    .map((p) => `<span class="popup-spec-pill">${escHtml(p)}</span>`)
    .join('');

  return `<div style="min-width:210px;max-width:265px;font-family:Inter,'Noto Sans TC',sans-serif;">
    <div style="display:flex;align-items:center;gap:5px;margin-bottom:4px;flex-wrap:wrap;">
      <span style="background:${escHtml(badgeColor)};color:#fff;font-size:10px;font-weight:800;padding:1px 7px;border-radius:999px;">${escHtml(badge)}</span>
    </div>
    <div style="font-size:13.5px;font-weight:800;color:#0f172a;line-height:1.3;">${escHtml(isZh ? poi.zh : poi.en)}</div>
    ${pillsHtml ? `<div class="popup-spec-grid">${pillsHtml}</div>` : ''}
    ${subline ? `<div style="font-size:10.8px;color:#475569;margin-top:5px;">${escHtml(subline)}</div>` : ''}
  </div>`;
}
