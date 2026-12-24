// Unified Japan Travel Check-in & Rail Footprint Store
// Full parity with kingtmc314/japan-castle-checkin (34 modules, canonical same_place sync,
// 100 Famous Castles 5-tier breakdown, rail rides & favorite lines, achievements, CSV & JSON backup).
import { JP_PREFECTURES } from '../data/jpData';
import { haversineKm } from './metrics';

export const CHECKIN_STORAGE_KEY = 'jp_pulse_checkins_v1';
export const RAIL_TRAVEL_STORAGE_KEY = 'jp_pulse_rail_travel_v1';

// Official 9-region palette matching japan-castle-checkin
export const CHECKIN_REGIONS_9 = [
  { key: 'all', zh: '全日本', ja: '全国', en: 'All Japan', color: '#4f46e5' },
  { key: '北海道', zh: '北海道', ja: '北海道', en: 'Hokkaido', color: '#3b82f6' },
  { key: '東北', zh: '東北', ja: '東北', en: 'Tohoku', color: '#10b981' },
  { key: '關東', zh: '關東', ja: '関東', en: 'Kanto', color: '#f59e0b' },
  { key: '中部', zh: '中部', ja: '中部', en: 'Chubu', color: '#ef4444' },
  { key: '近畿', zh: '近畿', ja: '近畿', en: 'Kinki', color: '#8b5cf6' },
  { key: '中國', zh: '中國', ja: '中国', en: 'Chugoku', color: '#ec4899' },
  { key: '四國', zh: '四國', ja: '四国', en: 'Shikoku', color: '#14b8a6' },
  { key: '九州', zh: '九州', ja: '九州', en: 'Kyushu', color: '#f97316' },
  { key: '沖繩', zh: '沖繩', ja: '沖縄', en: 'Okinawa', color: '#06b6d4' },
];

export const PREF_TO_REGION9 = {
  北海道: '北海道',
  青森県: '東北', 岩手県: '東北', 宮城県: '東北', 秋田県: '東北', 山形県: '東北', 福島県: '東北',
  茨城県: '關東', 栃木県: '關東', 群馬県: '關東', 埼玉県: '關東', 千葉県: '關東', 東京都: '關東', 神奈川県: '關東',
  新潟県: '中部', 富山県: '中部', 石川県: '中部', 福井県: '中部', 山梨県: '中部', 長野県: '中部', 岐阜県: '中部', 静岡県: '中部', 愛知県: '中部',
  三重県: '近畿', 滋賀県: '近畿', 京都府: '近畿', 大阪府: '近畿', 兵庫県: '近畿', 奈良県: '近畿', 和歌山県: '近畿',
  鳥取県: '中國', 島根県: '中國', 岡山県: '中國', 広島県: '中國', 山口県: '中國',
  徳島県: '四國', 香川県: '四國', 愛媛県: '四國', 高知県: '四國',
  福岡県: '九州', 佐賀県: '九州', 長崎県: '九州', 熊本県: '九州', 大分県: '九州', 宮崎県: '九州', 鹿児島県: '九州',
  沖縄県: '沖繩',
};

export const CASTLE_PRESERVATION_TIERS = [
  { key: 'existing_tenshu', zh: '現存天守', ja: '現存天守', en: 'Existing Keep', color: '#d97706', bg: '#fef3c7' },
  { key: 'restored_tenshu', zh: '復原天守', ja: '復元天守', en: 'Restored Keep', color: '#2563eb', bg: '#dbeafe' },
  { key: 'rebuilt_tenshu', zh: '重建天守', ja: '再建天守', en: 'Rebuilt Keep', color: '#7c3aed', bg: '#ede9fe' },
  { key: 'ancient_ruins', zh: '古代城跡', ja: '古代城跡', en: 'Ancient Ruins', color: '#0d9488', bg: '#ccfbf1' },
  { key: 'ruins', zh: '城跡', ja: '城跡', en: 'Castle Ruins', color: '#64748b', bg: '#f1f5f9' },
];

export const CASTLE_PRESERVATION_BY_KEY = Object.fromEntries(
  CASTLE_PRESERVATION_TIERS.map((t) => [t.key, t])
);

// All 34 modules across 6 categories (1-to-1 with kingtmc314/japan-castle-checkin)
export const CHECKIN_CATEGORIES = [
  {
    key: 'history',
    emoji: '🏯',
    color: '#d97706',
    bg: '#fffbeb',
    border: '#fde68a',
    zh: '歷史與文化',
    ja: '歴史・文化',
    en: 'History & Culture',
    descZh: '日本100名城、名塔、世界遺產、神社、寺廟與文化祭',
    descJa: '日本100名城・塔・世界遺産・神社・寺院・文化祭を巡る',
    descEn: '100 Famous Castles, towers, UNESCO sites, shrines, temples & festivals',
    modules: [
      { key: 'castles', emoji: '🏯', zh: '日本100名城', ja: '日本100名城', en: '100 Famous Castles', photoCtx: 'architecture' },
      { key: 'towers', emoji: '🗼', zh: '日本塔', ja: '日本の塔', en: 'Japan Towers', photoCtx: 'architecture' },
      { key: 'heritage', emoji: '🏛️', zh: '日本世界遺產', ja: '世界遺産', en: 'UNESCO Heritage', photoCtx: 'culture' },
      { key: 'shrines', emoji: '⛩️', zh: '日本神社', ja: '日本の神社', en: 'Japanese Shrines', photoCtx: 'culture' },
      { key: 'temples', emoji: '🛕', zh: '日本寺廟', ja: '日本の寺院', en: 'Japanese Temples', photoCtx: 'culture' },
      { key: 'cultural_festivals', emoji: '🎎', zh: '各地文化祭', ja: '各地文化祭', en: 'Cultural Festivals', photoCtx: 'event' },
    ],
  },
  {
    key: 'nature',
    emoji: '🌿',
    color: '#059669',
    bg: '#ecfdf5',
    border: '#a7f3d0',
    zh: '自然與季節',
    ja: '自然・四季',
    en: 'Nature & Seasons',
    descZh: '日本百大景、夜景、名湯溫泉、百名山、湖泊、櫻楓與117活火山',
    descJa: '名景・夜景・温泉・名山・湖・桜・紅葉・117活火山を探索',
    descEn: 'Scenic views, nightscapes, onsen, peaks, lakes, sakura, foliage & volcanoes',
    modules: [
      { key: 'scenery', emoji: '🌄', zh: '日本100大景', ja: '日本100景', en: '100 Great Views', photoCtx: 'scenery' },
      { key: 'nightviews', emoji: '🌃', zh: '日本100大夜景', ja: '日本100夜景', en: '100 Night Views', photoCtx: 'scenery' },
      { key: 'onsen', emoji: '♨️', zh: '日本100名溫泉', ja: '日本100名湯', en: '100 Famous Onsen', photoCtx: 'wellness' },
      { key: 'mountains', emoji: '⛰️', zh: '日本100名山', ja: '日本100名山', en: '100 Famous Mountains', photoCtx: 'scenery' },
      { key: 'lakes', emoji: '🏞️', zh: '日本湖泊', ja: '日本の湖', en: 'Japanese Lakes', photoCtx: 'scenery' },
      { key: 'sakura_sites', emoji: '🌸', zh: '賞櫻地點', ja: '桜の名所', en: 'Cherry Blossom Sites', photoCtx: 'scenery' },
      { key: 'foliage_sites', emoji: '🍁', zh: '賞紅葉地點', ja: '紅葉の名所', en: 'Autumn Foliage Sites', photoCtx: 'scenery' },
      { key: 'volcanoes', emoji: '🌋', zh: '火山口與火山地形', ja: '火山・火口地形', en: 'Volcanoes & Craters', photoCtx: 'scenery', dynamicSource: 'volcanoes' },
    ],
  },
  {
    key: 'leisure',
    emoji: '🎆',
    color: '#c026d3',
    bg: '#fdf4ff',
    border: '#f5d0fe',
    zh: '休閒與活動',
    ja: 'レジャー・イベント',
    en: 'Leisure & Activities',
    descZh: '主題樂園、水族館、全國三大花火大會與特色商店街',
    descJa: 'テーマパーク・花火大会・各地商店街を巡る',
    descEn: 'Theme parks, aquariums, fireworks festivals & shopping arcades',
    modules: [
      { key: 'amusement', emoji: '🎡', zh: '日本100大樂園', ja: '日本100遊園地', en: 'Amusement Parks', photoCtx: 'sport' },
      { key: 'fireworks', emoji: '🎆', zh: '各地花火大會', ja: '各地花火大会', en: 'Fireworks Festivals', photoCtx: 'event' },
      { key: 'shopping_streets', emoji: '🛍️', zh: '各地商店通', ja: '各地商店街', en: 'Shopping Streets', photoCtx: 'event' },
    ],
  },
  {
    key: 'food',
    emoji: '🍜',
    color: '#e11d48',
    bg: '#fff1f2',
    border: '#fecdd3',
    zh: '深度美食與品飲',
    ja: 'グルメ・飲食',
    en: 'Food & Drink',
    descZh: '47縣名物料理、品牌和牛、名釀地酒、名果野菜、咖啡、燒肉與鍋物',
    descJa: '各地名物・和牛・地酒・果物・野菜・カフェ・焼肉・鍋料理',
    descEn: 'Local cuisine, Wagyu breeds, sake, fruit, heirloom veg, cafes, yakiniku & hotpot',
    modules: [
      { key: 'local_food', emoji: '🍱', zh: '各地名物', ja: '各地名物', en: 'Local Specialties', photoCtx: 'food' },
      { key: 'wagyu', emoji: '🥩', zh: '各地和牛品種', ja: '各地和牛', en: 'Wagyu Breeds', photoCtx: 'food' },
      { key: 'sake', emoji: '🍶', zh: '各地地酒', ja: '各地地酒', en: 'Local Sake', photoCtx: 'food' },
      { key: 'fruits', emoji: '🍎', zh: '各地水果', ja: '各地フルーツ', en: 'Local Fruits', photoCtx: 'food' },
      { key: 'vegetables', emoji: '🥦', zh: '各地蔬菜', ja: '各地野菜', en: 'Local Vegetables', photoCtx: 'food' },
      { key: 'cafes', emoji: '☕', zh: '各地咖啡廳', ja: '各地カフェ', en: 'Local Cafes', photoCtx: 'food' },
      { key: 'yakiniku', emoji: '🔥', zh: '各地燒肉店', ja: '各地焼肉店', en: 'Yakiniku', photoCtx: 'food' },
      { key: 'hotpot', emoji: '🍲', zh: '各地火鍋店', ja: '各地鍋料理', en: 'Hotpot', photoCtx: 'food' },
    ],
  },
  {
    key: 'sports',
    emoji: '🏃',
    color: '#2563eb',
    bg: '#eff6ff',
    border: '#bfdbfe',
    zh: '運動與賽事體驗',
    ja: 'スポーツ・イベント',
    en: 'Sports & Events',
    descZh: '日本各大馬拉松與百英里越野跑賽事，附官方核實賽期',
    descJa: '各地マラソン・トレイルラン大会（公式日程確認付き）',
    descEn: 'Japanese marathons & trail running races with verified official dates',
    modules: [
      { key: 'marathon', emoji: '🏃', zh: '各地馬拉松', ja: '各地マラソン', en: 'Marathons', photoCtx: 'sport', isRace: true },
      { key: 'trail_running', emoji: '🏔️', zh: '各地越野跑', ja: '各地トレイルラン', en: 'Trail Running', photoCtx: 'sport', isRace: true },
    ],
  },
  {
    key: 'transport',
    emoji: '🚄',
    color: '#4f46e5',
    bg: '#eef2ff',
    border: '#c7d2fe',
    zh: '交通與移動體驗',
    ja: '交通・移動体験',
    en: 'Transportation & Mobility',
    descZh: '全日本9,257鐵路車站、46機場、海港、巴士總站與17,000+自駕補給站',
    descJa: '全国9,257鉄道駅・46空港・港・バス拠点・道の駅・給油・EV充電',
    descEn: '9,257 rail stations, 46 airports, ports, bus hubs & 17,000+ road-trip stops',
    modules: [
      { key: 'railway_stations', emoji: '🚉', zh: '全日本鐵路車站', ja: '全国鉄道駅', en: 'Japan Rail Stations', photoCtx: 'architecture', dynamicSource: 'railway_stations' },
      { key: 'ports', emoji: '⚓', zh: '日本港', ja: '日本の港', en: 'Japanese Ports', photoCtx: 'architecture' },
      { key: 'airports', emoji: '✈️', zh: '日本民用機場', ja: '日本の民間空港', en: 'Civil Airports', photoCtx: 'architecture' },
      { key: 'bus_hubs', emoji: '🚌', zh: '公共巴士總站', ja: '公共バス拠点', en: 'Public Bus Hubs', photoCtx: 'architecture' },
      { key: 'michi_no_eki', emoji: '🛣️', zh: '全日本道之駅', ja: '全国の道の駅', en: 'Michi-no-Eki', photoCtx: 'architecture', dynamicSource: 'michi_no_eki', isDriving: true },
      { key: 'fuel_stations', emoji: '⛽', zh: '全日本油站', ja: '全国のガソリンスタンド', en: 'Fuel Stations', photoCtx: 'architecture', dynamicSource: 'fuel_stations', isDriving: true },
      { key: 'ev_charging', emoji: '🔌', zh: '全日本充電站', ja: '全国のEV充電スポット', en: 'EV Charging', photoCtx: 'architecture', dynamicSource: 'ev_chargers', isDriving: true },
    ],
  },
];

export const ALL_CHECKIN_MODULES = CHECKIN_CATEGORIES.flatMap((c) =>
  c.modules.map((m) => ({ ...m, categoryKey: c.key, catColor: c.color }))
);

export const CHECKIN_MODULE_BY_KEY = Object.fromEntries(
  ALL_CHECKIN_MODULES.map((m) => [m.key, m])
);

// ── Timezone helpers (HKT date key for exports + JST today) ───────────────────
export function getHongKongDateKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${d}`;
}

export function getJstDateKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${d}`;
}

// ── Persistence: Check-in Visits ──────────────────────────────────────────────
export function readCheckins() {
  try {
    const raw = localStorage.getItem(CHECKIN_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function writeCheckins(visits) {
  try {
    localStorage.setItem(CHECKIN_STORAGE_KEY, JSON.stringify(visits));
  } catch {
    // storage quota ignored
  }
}

export function createVisitWithCanonicalSync(existingVisits, payload, catalog) {
  const baseId = `v_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const nowIso = new Date().toISOString();
  const primaryVisit = {
    id: baseId,
    spotId: String(payload.spotId),
    module: String(payload.module),
    spotNameZh: payload.spotNameZh || '',
    spotNameJa: payload.spotNameJa || payload.spotNameZh || '',
    spotNameEn: payload.spotNameEn || payload.spotNameZh || '',
    prefecture: payload.prefecture || '',
    region: payload.region || PREF_TO_REGION9[payload.prefecture] || '',
    lat: Number.isFinite(Number(payload.lat)) ? Number(payload.lat) : null,
    lng: Number.isFinite(Number(payload.lng)) ? Number(payload.lng) : null,
    visitedDate: payload.visitedDate || null,
    companions: Array.isArray(payload.companions) ? payload.companions : [],
    notes: String(payload.notes || ''),
    rating: payload.rating != null ? Number(payload.rating) : null,
    photoId: payload.photoId || null,
    imageUrl: payload.imageUrl || null,
    canonicalKey: payload.canonicalKey || null,
    createdAt: nowIso,
  };

  const added = [primaryVisit];
  let syncedCount = 0;

  // Canonical same_place cross-module auto-sync (never overwrites already-visited target)
  const cKey = payload.canonicalKey;
  if (cKey && catalog?.canonicalGroups?.[cKey]) {
    const members = catalog.canonicalGroups[cKey];
    for (const mem of members) {
      if (mem.id === primaryVisit.spotId && mem.module === primaryVisit.module) continue;
      const alreadyVisited = existingVisits.some(
        (v) => v.spotId === mem.id && v.module === mem.module
      );
      if (alreadyVisited) continue;
      const targetSpot = catalog.modules?.[mem.module]?.find((s) => s.id === mem.id);
      added.push({
        ...primaryVisit,
        id: `${baseId}_sync_${mem.module}`,
        spotId: mem.id,
        module: mem.module,
        spotNameZh: targetSpot?.name_zh || primaryVisit.spotNameZh,
        spotNameJa: targetSpot?.name_ja || primaryVisit.spotNameJa,
        spotNameEn: targetSpot?.name_en || primaryVisit.spotNameEn,
        prefecture: targetSpot?.prefecture || primaryVisit.prefecture,
        region: targetSpot?.region || primaryVisit.region,
        lat: targetSpot?.lat ?? primaryVisit.lat,
        lng: targetSpot?.lng ?? primaryVisit.lng,
        imageUrl: targetSpot?.image_url || primaryVisit.imageUrl,
        syncedFrom: primaryVisit.id,
      });
      syncedCount += 1;
    }
  }

  return {
    nextVisits: [...added, ...existingVisits],
    primaryVisit,
    syncedCount,
  };
}

// ── Persistence: Rail Travel Footprint ────────────────────────────────────────
export function readRailTravel() {
  try {
    const raw = localStorage.getItem(RAIL_TRAVEL_STORAGE_KEY);
    if (!raw) return { rides: [], favorites: [] };
    const parsed = JSON.parse(raw);
    return {
      rides: Array.isArray(parsed.rides) ? parsed.rides : [],
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
    };
  } catch {
    return { rides: [], favorites: [] };
  }
}

export function writeRailTravel(data) {
  try {
    localStorage.setItem(RAIL_TRAVEL_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

// ── Nearest Prefecture helper for coordinates without prefecture metadata ─────
export function inferPrefectureFromCoords(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return JP_PREFECTURES[12]; // Tokyo
  let best = JP_PREFECTURES[12];
  let bestD = Infinity;
  for (const p of JP_PREFECTURES) {
    const d = haversineKm([lat, lng], [p.lat, p.lng]);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// ── Achievement Badges Engine ─────────────────────────────────────────────────
export function computeAchievements(visits = [], railTravel = { rides: [], favorites: [] }, catalog = null) {
  const uniqueSpots = new Set(visits.map((v) => `${v.module}:${v.spotId}`));
  const castleIds = new Set(visits.filter((v) => v.module === 'castles').map((v) => v.spotId));
  const visitedPrefs = new Set(visits.map((v) => v.prefecture).filter(Boolean));
  const onsenCount = new Set(visits.filter((v) => v.module === 'onsen').map((v) => v.spotId)).size;
  const foodCount = new Set(
    visits
      .filter((v) => ['local_food', 'wagyu', 'sake', 'fruits', 'vegetables', 'cafes', 'yakiniku', 'hotpot'].includes(v.module))
      .map((v) => `${v.module}:${v.spotId}`)
  ).size;
  const heritageCount = new Set(visits.filter((v) => v.module === 'heritage').map((v) => v.spotId)).size;
  const totalRailKm = (railTravel?.rides || []).reduce((acc, r) => acc + (Number(r.distanceKm) || 0), 0);

  // Existing 12 tenshu check
  const existing12 = (catalog?.modules?.castles || []).filter((c) => c.preservation_key === 'existing_tenshu');
  const visitedExisting = existing12.filter((c) => castleIds.has(c.id)).length;

  return [
    {
      id: 'first_step',
      icon: '🗾',
      zh: '初踏日本',
      ja: '最初の一歩',
      en: 'First Check-in',
      descZh: '完成第 1 次日本旅遊打卡',
      descJa: '最初のチェックインを達成',
      descEn: 'Complete your first Japan check-in',
      current: uniqueSpots.size,
      target: 1,
      unlocked: uniqueSpots.size >= 1,
    },
    {
      id: 'castle_10',
      icon: '🏯',
      zh: '名城巡禮者',
      ja: '名城めぐり',
      en: 'Castle Explorer',
      descZh: '登城 10 座日本100名城',
      descJa: '日本100名城を10城登城',
      descEn: 'Visit 10 of Japan\'s 100 Famous Castles',
      current: castleIds.size,
      target: 10,
      unlocked: castleIds.size >= 10,
    },
    {
      id: 'existing_12',
      icon: '👑',
      zh: '現存天守制霸',
      ja: '現存天守制覇',
      en: 'Original Keeps Master',
      descZh: '征服全部現存天守名城',
      descJa: '現存天守をすべて制覇',
      descEn: 'Conquer all original surviving castle keeps',
      current: visitedExisting,
      target: Math.max(12, existing12.length),
      unlocked: existing12.length > 0 && visitedExisting >= existing12.length,
    },
    {
      id: 'pref_10',
      icon: '📍',
      zh: '10 縣踏破',
      ja: '10都道府県制覇',
      en: '10 Prefectures',
      descZh: '在 10 個不同都道府縣留下足跡',
      descJa: '10都道府県でチェックイン',
      descEn: 'Check in across 10 different prefectures',
      current: visitedPrefs.size,
      target: 10,
      unlocked: visitedPrefs.size >= 10,
    },
    {
      id: 'pref_47',
      icon: '🏆',
      zh: '47 都道府縣完全制霸',
      ja: '47都道府県完全制覇',
      en: 'All 47 Prefectures',
      descZh: '走遍全日本 47 個都道府縣',
      descJa: '全国47都道府県を完全制覇',
      descEn: 'Visit all 47 prefectures of Japan',
      current: visitedPrefs.size,
      target: 47,
      unlocked: visitedPrefs.size >= 47,
    },
    {
      id: 'rail_500',
      icon: '🚄',
      zh: '鐵道縱斷旅人',
      ja: '鉄道旅人 500km',
      en: '500 km Rail Rider',
      descZh: '個人鐵路乘車累積 500 km',
      descJa: '鉄道乗車距離 500 km 達成',
      descEn: 'Log 500 km of Japan railway rides',
      current: Math.round(totalRailKm),
      target: 500,
      unlocked: totalRailKm >= 500,
    },
    {
      id: 'gourmet_10',
      icon: '🥩',
      zh: '日本美食家',
      ja: '日本グルメ通',
      en: 'Gourmet Connoisseur',
      descZh: '打卡 10 項名物／和牛／地酒／美食',
      descJa: 'グルメ系スポットを10件達成',
      descEn: 'Check in to 10 Japanese food & drink spots',
      current: foodCount,
      target: 10,
      unlocked: foodCount >= 10,
    },
    {
      id: 'onsen_5',
      icon: '♨️',
      zh: '名湯溫泉達人',
      ja: '名湯マスター',
      en: 'Onsen Aficionado',
      descZh: '造訪 5 座日本名湯溫泉',
      descJa: '名湯温泉を5ヶ所制覇',
      descEn: 'Soak in 5 famous Japanese hot springs',
      current: onsenCount,
      target: 5,
      unlocked: onsenCount >= 5,
    },
    {
      id: 'unesco_5',
      icon: '🏛️',
      zh: '世界遺產探索家',
      ja: '世界遺産ハンター',
      en: 'UNESCO Collector',
      descZh: '打卡 5 處日本世界遺產',
      descJa: '日本の世界遺産を5件訪問',
      descEn: 'Visit 5 Japanese UNESCO World Heritage sites',
      current: heritageCount,
      target: 5,
      unlocked: heritageCount >= 5,
    },
  ];
}
