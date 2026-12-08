// Unified Decoder & Stage-1 Popup Builders for Dense OSM Amenities
// Supports: michi_no_eki, fuel_stations, ev_chargers, public_toilets, water_stations

import { PREF_BY_ID } from '../data/jpData';
import { REGIONAL_FUEL_PRICES } from '../data/jpExtendedData';
import { normalizeLang, pickName, tr, zhToJaText } from './i18n';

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

export function getMallBrandColor(brand = '', tIdx = 0) {
  if (/AEON|イオン/i.test(brand)) return '#a21caf';
  if (/高島屋|伊勢丹|三越|大丸|松坂屋|阪急|阪神|SOGO|そごう|西武|東武|小田急|京王|PARCO|マルイ|LUMINE/i.test(brand) || tIdx === 1) return '#be185d';
  if (/Outlet|アウトレット/i.test(brand) || tIdx === 2) return '#9333ea';
  if (/Yodobashi|ヨドバシ|Bic|ビック|YAMADA|ヤマダ|EDION|家電/i.test(brand) || tIdx === 3) return '#0369a1';
  if (/ドン|Don|Costco|コストコ|IKEA/i.test(brand) || tIdx === 4) return '#1d4ed8';
  return '#db2777';
}

export function getHotelBrandColor(brand = '', tIdx = 0) {
  if (/APA|アパ/i.test(brand)) return '#c2410c';
  if (/東横|Toyoko/i.test(brand)) return '#0284c7';
  if (/Dormy|ドーミー|野乃|大江戸|湯快|伊東園/i.test(brand) || tIdx === 2) return '#b45309';
  if (/星野|Hoshino|Marriott|Hilton|Hyatt|IHG|Okura|Nikko|三井|Prince/i.test(brand) || tIdx === 3) return '#7c3aed';
  if (tIdx === 4 || tIdx === 5) return '#0d9488';
  return '#4f46e5';
}

export function getKonbiniBrandColor(brand = '') {
  if (/セブン|7-?Eleven/i.test(brand)) return '#dc2626';
  if (/ファミリーマート|FamilyMart/i.test(brand)) return '#16a34a';
  if (/ローソン|Lawson/i.test(brand)) return '#0284c7';
  if (/ミニストップ|Ministop/i.test(brand)) return '#1d4ed8';
  if (/セイコーマート|Seicomart/i.test(brand)) return '#ea580c';
  if (/NewDays/i.test(brand)) return '#059669';
  if (/デイリーヤマザキ/i.test(brand)) return '#e11d48';
  return '#0f766e';
}

export function getRestaurantColor(cuisine = '', tIdx = 0) {
  if (tIdx === 2 || /居酒屋|酒場|焼鳥/.test(cuisine)) return '#7c3aed';
  if (tIdx === 4) return '#6d28d9';
  if (tIdx === 1 || /漢堡|牛丼|速食/.test(cuisine)) return '#dc2626';
  if (/壽司|海鮮|魚介/.test(cuisine)) return '#0284c7';
  if (/拉麵|烏龍|蕎麥/.test(cuisine)) return '#d97706';
  if (/燒肉|牛排|炸豬排/.test(cuisine)) return '#b91c1c';
  if (/和食|日本料理|定食|鰻/.test(cuisine)) return '#0f766e';
  if (/義式|法式/.test(cuisine)) return '#059669';
  return '#ea580c';
}

export function getCafeBrandColor(brand = '', tIdx = 0) {
  if (/Starbucks|スターバックス/i.test(brand)) return '#15803d';
  if (/ドトール|Doutor|エクセルシオール/i.test(brand)) return '#92400e';
  if (/コメダ|Komeda|星乃/i.test(brand)) return '#b45309';
  if (/Blue Bottle/i.test(brand)) return '#0284c7';
  if (tIdx === 1) return '#d97706';
  if (tIdx === 2 || tIdx === 3) return '#db2777';
  return '#78350f';
}

export function getSuperDrugColor(brand = '', tIdx = 0) {
  if (/ダイソー|DAISO|セリア|Seria|キャンドゥ|3COINS/i.test(brand) || tIdx === 2) return '#db2777';
  if (/マツモトキヨシ|ウエルシア|ツルハ|サンドラッグ|ココカラ|スギ|コスモス|ダイコク/i.test(brand) || tIdx === 1) return '#0284c7';
  if (tIdx === 3) return '#0d9488';
  return '#16a34a';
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

  if (layerKey === 'shopping_malls') {
    const [latI5, lngI5, tIdx = 0, bIdx = 0, flags = 0, prefId = 0, levels = 0, name = '', hours = '', phone = '', website = '', enName = ''] = row;
    const subType = dataset?.t?.[tIdx] || '購物商場';
    const brand = dataset?.b?.[bIdx] || '地方商場/百貨';
    const disp = name || brand;
    return {
      id: `mall_${idx}`,
      category: 'shopping_malls',
      zh: disp,
      en: enName || disp,
      subType,
      brand,
      tIdx,
      levels,
      prefId: prefId || null,
      lat: latI5 / 1e5,
      lng: lngI5 / 1e5,
      flags,
      hours,
      phone,
      website: normalizeUrl(website),
      isLateOr24h: Boolean(flags & 1),
      hasWheelchair: Boolean(flags & 2),
      hasWifi: Boolean(flags & 4),
      hasParking: Boolean(flags & 8),
      hasToilets: Boolean(flags & 16),
      hasCardIc: Boolean(flags & 32),
      isTaxFree: Boolean(flags & 64),
      hasFoodCourt: Boolean(flags & 128),
    };
  }

  if (layerKey === 'hotels_stays') {
    const [latI5, lngI5, tIdx = 0, bIdx = 0, flags = 0, stars = 0, prefId = 0, name = '', phone = '', website = '', enName = ''] = row;
    const subType = dataset?.t?.[tIdx] || '酒店 / 飯店';
    const brand = dataset?.b?.[bIdx] || '獨立酒店/旅館';
    const disp = name || brand;
    return {
      id: `hotel_${idx}`,
      category: 'hotels_stays',
      zh: disp,
      en: enName || disp,
      subType,
      brand,
      tIdx,
      stars,
      prefId: prefId || null,
      lat: latI5 / 1e5,
      lng: lngI5 / 1e5,
      flags,
      phone,
      website: normalizeUrl(website),
      hasWifi: Boolean(flags & 1),
      hasWheelchair: Boolean(flags & 2),
      hasParking: Boolean(flags & 4),
      hasOnsenBath: Boolean(flags & 8),
      hasRestaurant: Boolean(flags & 16),
      isNonSmoking: Boolean(flags & 32),
      hasCardIc: Boolean(flags & 64),
      has24hDesk: Boolean(flags & 128),
    };
  }

  if (layerKey === 'convenience_stores') {
    const [latI5, lngI5, bIdx = 0, flags = 0, branch = '', hours = ''] = row;
    const brand = dataset?.b?.[bIdx] || '便利店';
    const shortBrand = brand.replace(/\s*\([^)]*\)$/, '').trim();
    const disp = branch ? (branch.startsWith(shortBrand) ? branch : `${shortBrand} ${branch}`) : brand;
    return {
      id: `konbini_${idx}`,
      category: 'convenience_stores',
      zh: disp,
      en: branch ? `${brand} ${branch}` : brand,
      brand,
      branch,
      bIdx,
      lat: latI5 / 1e5,
      lng: lngI5 / 1e5,
      flags,
      hours: hours || (flags & 1 ? '24/7' : ''),
      is24h: Boolean(flags & 1),
      hasAtm: Boolean(flags & 2),
      hasToilets: Boolean(flags & 4),
      hasEatIn: Boolean(flags & 8),
      hasParking: Boolean(flags & 16),
      hasWifi: Boolean(flags & 32),
      hasWheelchair: Boolean(flags & 64),
      hasCardIc: Boolean(flags & 128),
    };
  }

  if (layerKey === 'restaurants_dining') {
    const [latI5, lngI5, tIdx = 0, cIdx = 0, bIdx = 0, flags = 0, name = '', hours = '', phone = '', website = ''] = row;
    const subType = dataset?.t?.[tIdx] || '餐廳';
    const cuisine = dataset?.c?.[cIdx] || '綜合餐飲';
    const brand = dataset?.b?.[bIdx] || '';
    const disp = name || brand || cuisine;
    return {
      id: `rest_${idx}`,
      category: 'restaurants_dining',
      zh: disp,
      en: disp,
      subType,
      cuisine,
      brand,
      tIdx,
      lat: latI5 / 1e5,
      lng: lngI5 / 1e5,
      flags,
      hours,
      phone,
      website: normalizeUrl(website),
      isLateOr24h: Boolean(flags & 1),
      hasTakeaway: Boolean(flags & 2),
      hasDelivery: Boolean(flags & 4),
      isNonSmoking: Boolean(flags & 8),
      hasWheelchair: Boolean(flags & 16),
      hasWifi: Boolean(flags & 32),
      hasCardIc: Boolean(flags & 64),
      hasVeg: Boolean(flags & 128),
    };
  }

  if (layerKey === 'cafes_sweets') {
    const [latI5, lngI5, tIdx = 0, bIdx = 0, flags = 0, name = '', hours = '', phone = '', website = ''] = row;
    const subType = dataset?.t?.[tIdx] || '咖啡廳 / 喫茶';
    const brand = dataset?.b?.[bIdx] || '';
    const disp = name || brand || subType;
    return {
      id: `cafe_${idx}`,
      category: 'cafes_sweets',
      zh: disp,
      en: disp,
      subType,
      brand,
      tIdx,
      lat: latI5 / 1e5,
      lng: lngI5 / 1e5,
      flags,
      hours,
      phone,
      website: normalizeUrl(website),
      isEarlyOr24h: Boolean(flags & 1),
      hasTakeaway: Boolean(flags & 2),
      hasSeating: Boolean(flags & 4),
      isNonSmoking: Boolean(flags & 8),
      hasWheelchair: Boolean(flags & 16),
      hasWifi: Boolean(flags & 32),
      hasCardIc: Boolean(flags & 64),
      hasOutdoor: Boolean(flags & 128),
    };
  }

  if (layerKey === 'supermarkets_drugs') {
    const [latI5, lngI5, tIdx = 0, bIdx = 0, flags = 0, name = '', hours = '', phone = '', website = ''] = row;
    const subType = dataset?.t?.[tIdx] || '超級市場';
    const brand = dataset?.b?.[bIdx] || '';
    const disp = name || brand || subType;
    return {
      id: `sd_${idx}`,
      category: 'supermarkets_drugs',
      zh: disp,
      en: disp,
      subType,
      brand,
      tIdx,
      lat: latI5 / 1e5,
      lng: lngI5 / 1e5,
      flags,
      hours,
      phone,
      website: normalizeUrl(website),
      isLateOr24h: Boolean(flags & 1),
      hasParking: Boolean(flags & 2),
      hasWheelchair: Boolean(flags & 4),
      hasCardIc: Boolean(flags & 8),
      isTaxFree: Boolean(flags & 16),
      hasDispensing: Boolean(flags & 32),
      hasWifi: Boolean(flags & 64),
      hasToilets: Boolean(flags & 128),
    };
  }

  return null;
}

export function buildAmenityPopupHtml(poi, langOrBool = 'zh') {
  if (!poi) return '';
  const L = normalizeLang(langOrBool);
  const pills = [];
  let badge = '';
  let subBadge = '';
  let badgeColor = '#0b5cab';
  let subline = '';

  if (poi.category === 'michi_no_eki') {
    badge = tr(L, '道之駅 Michi-no-Eki', '道の駅', 'Michi-no-Eki');
    badgeColor = '#d97706';
    const pref = poi.prefId ? PREF_BY_ID[poi.prefId] : null;
    if (pref) pills.push(pickName(pref, L));
    if (poi.has24hParking) pills.push(tr(L, '🅿 24h停車', '🅿 24h駐車場', '24h Parking'));
    if (poi.hasToilets) pills.push(tr(L, '🚻 廁所', '🚻 トイレ', 'Toilets'));
    if (poi.hasEv) pills.push(tr(L, '⚡ EV充電', '⚡ EV充電', '⚡ EV Charge'));
    if (poi.hasOnsen) pills.push(tr(L, '♨ 溫泉', '♨ 温泉', 'Onsen'));
    if (poi.hasShopFood) pills.push(tr(L, '🍱 農產餐飲', '🍱 直売・食事', 'Food & Market'));
    if (poi.hasWheelchair) pills.push(tr(L, '♿ 無障礙', '♿ バリアフリー', '♿ Accessible'));
    if (poi.hours) subline = `🕐 ${poi.hours}`;
  } else if (poi.category === 'fuel_stations') {
    badge = poi.brand || tr(L, '油站', 'ガソリンスタンド', 'Fuel');
    badgeColor = getFuelBrandColor(poi.brand);
    if (poi.is24h) pills.push('🕐 24H');
    if (poi.isSelf) pills.push(tr(L, '⛽ セルフ自助', '⛽ セルフ', 'Self-Service'));
    if (poi.hasDiesel) pills.push(tr(L, '🛢 輕油', '🛢 軽油', 'Diesel'));
    if (poi.hasHighOct) pills.push('⚡ ハイオク');
    if (poi.hasKerosene) pills.push(tr(L, '🔥 燈油', '🔥 灯油', 'Kerosene'));
    if (poi.hasWash) pills.push(tr(L, '🚿 洗車', '🚿 洗車', 'Car Wash'));
    if (poi.regionalFuel) {
      subline = tr(
        L,
        `參考油價：普通 ¥${poi.regionalFuel.reg}/L · 輕油 ¥${poi.regionalFuel.diesel}/L`,
        `参考価格：レギュラー ¥${poi.regionalFuel.reg}/L · 軽油 ¥${poi.regionalFuel.diesel}/L`,
        `Avg Price: Reg ¥${poi.regionalFuel.reg}/L · Diesel ¥${poi.regionalFuel.diesel}/L`
      );
    } else if (poi.hours) {
      subline = `🕐 ${poi.hours}`;
    }
  } else if (poi.category === 'ev_chargers') {
    badge = poi.operator || tr(L, 'EV 充電站', 'EV充電器', 'EV Charger');
    badgeColor = getEvOpColor(poi.operator);
    if (poi.hasChademo) pills.push(tr(L, '⚡ CHAdeMO 快充', '⚡ CHAdeMO 急速', '⚡ CHAdeMO Fast'));
    if (poi.hasTesla) pills.push('TESLA');
    if (poi.hasAc) pills.push(tr(L, '🔌 200V 普通充電', '🔌 200V 普通充電', '🔌 200V Normal'));
    if (poi.kw > 0) pills.push(`${poi.kw} kW`);
    if (poi.cap > 0) pills.push(tr(L, `${poi.cap}台車位`, `${poi.cap}基`, `${poi.cap} bays`));
    if (poi.is24h) pills.push('🕐 24H');
    if (poi.isFree) pills.push(tr(L, '🆓 免費', '🆓 無料', 'Free'));
    if (poi.hours && !poi.is24h) subline = `🕐 ${poi.hours}`;
  } else if (poi.category === 'public_toilets') {
    badge = tr(L, '公眾廁所', '公衆トイレ', 'Public Toilet');
    badgeColor = '#0284c7';
    pills.push(poi.isPaid ? tr(L, '🪙 付費清潔', '🪙 有料', 'Paid') : tr(L, '🆓 免費開放', '🆓 無料', 'Free'));
    if (poi.hasWheelchair) pills.push(tr(L, '♿ 多功能無障礙', '♿ 多目的トイレ', 'Wheelchair'));
    if (poi.hasDiaper) pills.push(tr(L, '👶 尿布台', '👶 オムツ交換台', 'Baby Changing'));
    if (poi.is24h) pills.push('🕐 24H');
    if (poi.isIndoor) pills.push(tr(L, '🏠 室內', '🏠 屋内', 'Indoor'));
    if (poi.hours && !poi.is24h) subline = `🕐 ${poi.hours}`;
  } else if (poi.category === 'water_stations') {
    badge = poi.isSpring
      ? tr(L, '天然湧泉水站', '天然湧水', 'Spring Water')
      : tr(L, '免費飲水站', '給水スポット', 'Drinking Water');
    badgeColor = '#06b6d4';
    pills.push(tr(L, '💧 可免費取水', '💧 無料給水可', 'Free Potable'));
    if (poi.hasBottle) pills.push(tr(L, '🧴 支援自帶水壺', '🧴 マイボトル可', 'Bottle Refill'));
    if (poi.isSpring) pills.push(tr(L, '⛰ 天然名水', '⛰ 名水', 'Natural Spring'));
    if (poi.hasWheelchair) pills.push(tr(L, '♿ 無障礙', '♿ バリアフリー', '♿ Accessible'));
    if (poi.is24h) pills.push('🕐 24H');
    if (poi.hours) subline = `🕐 ${poi.hours}`;
  } else if (poi.category === 'shopping_malls') {
    badge = tr(L, poi.subType || '購物商場', zhToJaText(poi.subType || 'ショッピングモール'), poi.subType || 'Shopping Mall');
    badgeColor = getMallBrandColor(poi.brand, poi.tIdx);
    if (poi.brand && poi.brand !== '地方商場/百貨') subBadge = poi.brand;
    const pref = poi.prefId ? PREF_BY_ID[poi.prefId] : null;
    if (pref) pills.push(pickName(pref, L));
    if (poi.levels > 0) pills.push(`🏢 ${poi.levels}F`);
    if (poi.isTaxFree) pills.push(tr(L, '🛂 免稅', '🛂 免税', '🛂 Tax-Free'));
    if (poi.hasFoodCourt) pills.push(tr(L, '🍽 美食/超市', '🍽 飲食・食品', '🍽 Dining/Food'));
    if (poi.hasToilets) pills.push(tr(L, '🚻 廁所', '🚻 トイレ', '🚻 Toilets'));
    if (poi.hasParking) pills.push(tr(L, '🅿 停車', '🅿 駐車場', '🅿 Parking'));
    if (poi.hasWifi) pills.push('📶 Wi-Fi');
    if (poi.hasWheelchair) pills.push(tr(L, '♿ 無障礙', '♿ バリアフリー', '♿ Accessible'));
    subline = poi.hours ? `🕐 ${poi.hours}` : poi.phone ? `📞 ${poi.phone}` : '';
  } else if (poi.category === 'hotels_stays') {
    badge = tr(L, poi.subType || '酒店/旅館', zhToJaText(poi.subType || 'ホテル・旅館'), poi.subType || 'Hotel/Ryokan');
    badgeColor = getHotelBrandColor(poi.brand, poi.tIdx);
    if (poi.stars > 0) subBadge = `${'★'.repeat(poi.stars)}`;
    else if (poi.brand && poi.brand !== '獨立酒店/旅館') subBadge = poi.brand;
    const pref = poi.prefId ? PREF_BY_ID[poi.prefId] : null;
    if (pref) pills.push(pickName(pref, L));
    if (poi.hasOnsenBath) pills.push(tr(L, '♨ 溫泉/大浴場', '♨ 温泉・大浴場', '♨ Onsen/Bath'));
    if (poi.hasWifi) pills.push('📶 Wi-Fi');
    if (poi.hasRestaurant) pills.push(tr(L, '🍳 餐飲', '🍳 レストラン', '🍳 Dining'));
    if (poi.hasParking) pills.push(tr(L, '🅿 停車', '🅿 駐車場', '🅿 Parking'));
    if (poi.hasWheelchair) pills.push(tr(L, '♿ 無障礙', '♿ バリアフリー', '♿ Accessible'));
    if (poi.has24hDesk) pills.push(tr(L, '🛎 24H櫃檯', '🛎 24Hフロント', '🛎 24h Desk'));
    subline = poi.phone ? `📞 ${poi.phone}` : '';
  } else if (poi.category === 'convenience_stores') {
    badge = poi.brand || tr(L, '便利店', 'コンビニ', 'Konbini');
    badgeColor = getKonbiniBrandColor(poi.brand);
    if (poi.is24h) pills.push('🕐 24H');
    if (poi.hasAtm) pills.push('🏧 ATM');
    if (poi.hasToilets) pills.push(tr(L, '🚻 廁所', '🚻 トイレ', '🚻 Toilets'));
    if (poi.hasEatIn) pills.push(tr(L, '🪑 內用座', '🪑 イートイン', '🪑 Eat-in'));
    if (poi.hasCardIc) pills.push(tr(L, '💳 IC/電子支付', '💳 IC/電子決済', '💳 IC/Card'));
    if (poi.hasParking) pills.push(tr(L, '🅿 停車', '🅿 駐車場', '🅿 Parking'));
    if (poi.hasWifi) pills.push('📶 Wi-Fi');
    if (poi.hours && !poi.is24h) subline = `🕐 ${poi.hours}`;
  } else if (poi.category === 'restaurants_dining') {
    badge = tr(L, poi.cuisine || poi.subType || '餐飲', zhToJaText(poi.cuisine || poi.subType || '飲食店'), poi.cuisine || poi.subType || 'Dining');
    badgeColor = getRestaurantColor(poi.cuisine, poi.tIdx);
    if (poi.brand) subBadge = poi.brand;
    else if (poi.subType && poi.subType !== poi.cuisine) subBadge = tr(L, poi.subType, zhToJaText(poi.subType), poi.subType);
    if (poi.hasTakeaway) pills.push(tr(L, '🥡 外帶', '🥡 テイクアウト', '🥡 Takeaway'));
    if (poi.hasCardIc) pills.push(tr(L, '💳 刷卡/IC', '💳 カード/IC', '💳 Card/IC'));
    if (poi.isNonSmoking) pills.push(tr(L, '🚭 禁菸', '🚭 禁煙', '🚭 Non-Smoking'));
    if (poi.hasWheelchair) pills.push(tr(L, '♿ 無障礙', '♿ バリアフリー', '♿ Accessible'));
    if (poi.hasWifi) pills.push('📶 Wi-Fi');
    if (poi.isLateOr24h) pills.push(tr(L, '🌙 24H/深夜', '🌙 24H/深夜', '🌙 Late/24h'));
    if (poi.hasVeg) pills.push(tr(L, '🥗 素食友善', '🥗 ベジタリアン対応', '🥗 Veg-Friendly'));
    subline = poi.hours ? `🕐 ${poi.hours}` : poi.phone ? `📞 ${poi.phone}` : '';
  } else if (poi.category === 'cafes_sweets') {
    badge = tr(L, poi.subType || '咖啡/甜點', zhToJaText(poi.subType || 'カフェ・スイーツ'), poi.subType || 'Cafe/Sweets');
    badgeColor = getCafeBrandColor(poi.brand, poi.tIdx);
    if (poi.brand) subBadge = poi.brand;
    if (poi.hasSeating) pills.push(tr(L, '☕ 內用座位', '☕ イートイン', '☕ Seating'));
    if (poi.hasTakeaway) pills.push(tr(L, '🥤 外帶', '🥤 テイクアウト', '🥤 Takeaway'));
    if (poi.hasWifi) pills.push('📶 Wi-Fi');
    if (poi.isNonSmoking) pills.push(tr(L, '🚭 禁菸', '🚭 禁煙', '🚭 Non-Smoking'));
    if (poi.hasOutdoor) pills.push(tr(L, '🌿 露天座', '🌿 テラス席', '🌿 Outdoor'));
    if (poi.hasCardIc) pills.push(tr(L, '💳 刷卡/IC', '💳 カード/IC', '💳 Card/IC'));
    subline = poi.hours ? `🕐 ${poi.hours}` : poi.phone ? `📞 ${poi.phone}` : '';
  } else if (poi.category === 'supermarkets_drugs') {
    badge = tr(L, poi.subType || '超市/藥妝', zhToJaText(poi.subType || 'スーパー・ドラッグストア'), poi.subType || 'Supermarket');
    badgeColor = getSuperDrugColor(poi.brand, poi.tIdx);
    if (poi.brand) subBadge = poi.brand;
    if (poi.isTaxFree) pills.push(tr(L, '🛂 免稅 Tax-Free', '🛂 免税対応', '🛂 Tax-Free'));
    if (poi.hasDispensing) pills.push(tr(L, '💊 調劑藥局', '💊 調剤薬局', '💊 Pharmacy'));
    if (poi.hasCardIc) pills.push(tr(L, '💳 刷卡/IC', '💳 カード/IC', '💳 Card/IC'));
    if (poi.hasParking) pills.push(tr(L, '🅿 停車', '🅿 駐車場', '🅿 Parking'));
    if (poi.hasWheelchair) pills.push(tr(L, '♿ 無障礙', '♿ バリアフリー', '♿ Accessible'));
    if (poi.isLateOr24h) pills.push(tr(L, '🌙 深夜/24H', '🌙 深夜/24H', '🌙 Late/24h'));
    subline = poi.hours ? `🕐 ${poi.hours}` : poi.phone ? `📞 ${poi.phone}` : '';
  }

  const pillsHtml = pills
    .slice(0, 5)
    .map((p) => `<span class="popup-spec-pill">${escHtml(p)}</span>`)
    .join('');

  return `<div style="min-width:210px;max-width:268px;font-family:Inter,'Noto Sans TC','Noto Sans JP',sans-serif;">
    <div style="display:flex;align-items:center;gap:5px;margin-bottom:4px;flex-wrap:wrap;">
      <span style="background:${escHtml(badgeColor)};color:#fff;font-size:10px;font-weight:800;padding:1px 7px;border-radius:999px;">${escHtml(badge)}</span>
      ${subBadge ? `<span class="popup-spec-pill">${escHtml(subBadge)}</span>` : ''}
    </div>
    <div style="font-size:13.5px;font-weight:800;color:#0f172a;line-height:1.3;">${escHtml(pickName(poi, L))}</div>
    ${pillsHtml ? `<div class="popup-spec-grid">${pillsHtml}</div>` : ''}
    ${subline ? `<div style="font-size:10.8px;color:#475569;margin-top:5px;">${escHtml(subline)}</div>` : ''}
  </div>`;
}
