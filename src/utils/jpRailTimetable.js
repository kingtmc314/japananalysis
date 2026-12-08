import {
  ALL_SHINKANSEN_LINES,
  SHINKANSEN_LINE_BY_CODE,
  SHINKANSEN_STATIONS,
  URBAN_RAIL_LINES,
} from '../data/shinkansenData';
import { JP_LIMITED_EXPRESS } from '../data/jpExtendedData';
import { haversineKm } from './metrics';

const URBAN_BY_CODE = Object.fromEntries(URBAN_RAIL_LINES.map((u) => [u.code, u]));
const LIMEXP_BY_ID = Object.fromEntries(JP_LIMITED_EXPRESS.map((lx) => [lx.id, lx]));

export const SHINKANSEN_FULL_CORRIDORS = {
  TOKAIDO: [...(SHINKANSEN_LINE_BY_CODE.TOKAIDO?.stationIds || [])],
  SANYO: [...(SHINKANSEN_LINE_BY_CODE.SANYO?.stationIds || [])],
  KYUSHU: [...(SHINKANSEN_LINE_BY_CODE.KYUSHU?.stationIds || [])],
  NISHIKYUSHU: [...(SHINKANSEN_LINE_BY_CODE.NISHIKYUSHU?.stationIds || [])],
  TOHOKU: [...(SHINKANSEN_LINE_BY_CODE.TOHOKU?.stationIds || [])],
  HOKKAIDO: ['TOKYO', 'UENO', 'OMIYA', 'SENDAI', 'MORIOKA', 'HACHINOHE', ...(SHINKANSEN_LINE_BY_CODE.HOKKAIDO?.stationIds || [])],
  JOETSU: ['TOKYO', 'UENO', 'OMIYA', ...(SHINKANSEN_LINE_BY_CODE.JOETSU?.stationIds || []).slice(1)],
  HOKURIKU: ['TOKYO', 'UENO', 'OMIYA', ...(SHINKANSEN_LINE_BY_CODE.HOKURIKU?.stationIds || [])],
  YAMAGATA: ['TOKYO', 'UENO', 'OMIYA', 'UTSUNOMIYA', 'KORIYAMA', ...(SHINKANSEN_LINE_BY_CODE.YAMAGATA?.stationIds || [])],
  AKITA: ['TOKYO', 'UENO', 'OMIYA', 'SENDAI', ...(SHINKANSEN_LINE_BY_CODE.AKITA?.stationIds || [])],
};

export const SHINKANSEN_CORRIDOR_LEGS = {
  TOKAIDO: ['TOKAIDO'],
  SANYO: ['SANYO'],
  KYUSHU: ['KYUSHU'],
  NISHIKYUSHU: ['NISHIKYUSHU'],
  TOHOKU: ['TOHOKU'],
  HOKKAIDO: ['TOHOKU', 'HOKKAIDO'],
  JOETSU: ['TOHOKU', 'JOETSU'],
  HOKURIKU: ['TOHOKU', 'JOETSU', 'HOKURIKU'],
  YAMAGATA: ['TOHOKU', 'YAMAGATA'],
  AKITA: ['TOHOKU', 'AKITA'],
};

const SHINKANSEN_SERVICE_RULES = {
  TOKAIDO: [
    { name: 'のぞみ Nozomi', short: 'のぞみ', color: '#0066cc', tier: 'express', stopIds: ['TOKYO', 'SHINAGAWA', 'SHINYOKOHAMA', 'NAGOYA', 'KYOTO', 'SHINOSAKA'] },
    { name: 'ひかり Hikari', short: 'ひかり', color: '#0284c7', tier: 'rapid', stopIds: ['TOKYO', 'SHINAGAWA', 'SHINYOKOHAMA', 'ODAWARA', 'SHIZUOKA', 'HAMAMATSU', 'NAGOYA', 'MAIBARA', 'KYOTO', 'SHINOSAKA'] },
    { name: 'こだま Kodama', short: 'こだま', color: '#0ea5e9', tier: 'local', stopIds: 'ALL' },
  ],
  SANYO: [
    { name: 'のぞみ / みずほ', short: 'のぞみ', color: '#0284c7', tier: 'express', stopIds: ['SHINOSAKA', 'SHINKOBE', 'OKAYAMA', 'HIROSHIMA', 'KOKURA', 'HAKATA'] },
    { name: 'さくら Sakura', short: 'さくら', color: '#db2777', tier: 'rapid', stopIds: ['SHINOSAKA', 'SHINKOBE', 'HIMEJI', 'OKAYAMA', 'FUKUYAMA', 'HIROSHIMA', 'SHINYAMAGUCHI', 'KOKURA', 'HAKATA'] },
    { name: 'こだま Kodama', short: 'こだま', color: '#0ea5e9', tier: 'local', stopIds: 'ALL' },
  ],
  KYUSHU: [
    { name: 'みずほ Mizuho', short: 'みずほ', color: '#b91c1c', tier: 'express', stopIds: ['HAKATA', 'KUMAMOTO', 'KAGOSHIMACHUO'] },
    { name: 'さくら Sakura', short: 'さくら', color: '#dc2626', tier: 'rapid', stopIds: ['HAKATA', 'SHINTOSU', 'KURUME', 'KUMAMOTO', 'SHINYATSUSHIRO', 'SENDAI_KYUSHU', 'KAGOSHIMACHUO'] },
    { name: 'つばめ Tsubame', short: 'つばめ', color: '#ea580c', tier: 'local', stopIds: 'ALL' },
  ],
  NISHIKYUSHU: [
    { name: 'かもめ Kamome', short: 'かもめ', color: '#e11d48', tier: 'local', stopIds: 'ALL' },
  ],
  TOHOKU: [
    { name: 'はやぶさ Hayabusa', short: 'はやぶさ', color: '#16a34a', tier: 'express', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'SENDAI', 'MORIOKA', 'HACHINOHE', 'SHINAOMORI'] },
    { name: 'はやぶさ Hayabusa', short: 'はやぶさ', color: '#15803d', tier: 'rapid', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'SENDAI', 'MORIOKA', 'IWATENUMAKUNAI', 'NINOHE', 'HACHINOHE', 'SHICHINOHE_TOWADA', 'SHINAOMORI'] },
    { name: 'やまびこ Yamabiko', short: 'やまびこ', color: '#0d9488', tier: 'rapid', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'UTSUNOMIYA', 'KORIYAMA', 'FUKUSHIMA', 'SHIROISHIZAO', 'SENDAI', 'FURUKAWA', 'KURIKOMAKOGEN', 'ICHINOSEKI', 'MIZUSAWAESASHI', 'KITAKAMI', 'SHINHANAMAKI', 'MORIOKA'] },
    { name: 'なすの Nasuno', short: 'なすの', color: '#65a30d', tier: 'local', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'OYAMA', 'UTSUNOMIYA', 'NASUSHIOBARA', 'SHINSHIRAKAWA', 'KORIYAMA'] },
  ],
  HOKKAIDO: [
    { name: 'はやぶさ Hayabusa', short: 'はやぶさ', color: '#16a34a', tier: 'express', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'SENDAI', 'MORIOKA', 'HACHINOHE', 'SHINAOMORI', 'KIKONAI', 'SHINHAKODATEHOKUTO'] },
    { name: 'はやて Hayate', short: 'はやて', color: '#22c55e', tier: 'local', stopIds: ['MORIOKA', 'HACHINOHE', 'SHINAOMORI', 'OKUTSUGARUIMABETSU', 'KIKONAI', 'SHINHAKODATEHOKUTO'] },
  ],
  JOETSU: [
    { name: 'とき Toki', short: 'とき', color: '#ea580c', tier: 'express', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'TAKASAKI', 'ECHIGOYUZAWA', 'NAGAOKA', 'TSUBAMESANJO', 'NIIGATA'] },
    { name: 'たにがわ Tanigawa', short: 'たにがわ', color: '#f59e0b', tier: 'local', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'KUMAGAYA', 'HONJOWASEDA', 'TAKASAKI', 'JOMOKOGEN', 'ECHIGOYUZAWA'] },
    { name: 'とき (各停)', short: 'とき', color: '#ea580c', tier: 'rapid', stopIds: 'ALL' },
  ],
  HOKURIKU: [
    { name: 'かがやき Kagayaki', short: 'かがやき', color: '#7c3aed', tier: 'express', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'NAGANO', 'TOYAMA', 'KANAZAWA', 'FUKUI', 'TSURUGA'] },
    { name: 'はくたか Hakutaka', short: 'はくたか', color: '#6366f1', tier: 'rapid', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'TAKASAKI', 'KARUIZAWA', 'SAKUDARIA', 'UEDA', 'NAGANO', 'IIYAMA', 'JOETSUMYOKO', 'ITOIGAWA', 'KUROBEUNAZUKI', 'TOYAMA', 'SHINTAKAOKA', 'KANAZAWA', 'KOMATSU', 'KAGAONSEN', 'AWARAONSEN', 'FUKUI', 'ECHIZENTAKEFU', 'TSURUGA'] },
    { name: 'あさま Asama', short: 'あさま', color: '#0284c7', tier: 'local', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'TAKASAKI', 'ANNAKAHARUNA', 'KARUIZAWA', 'SAKUDARIA', 'UEDA', 'NAGANO'] },
    { name: 'つるぎ Tsurugi', short: 'つるぎ', color: '#0ea5e9', tier: 'local', stopIds: ['TOYAMA', 'SHINTAKAOKA', 'KANAZAWA', 'KOMATSU', 'KAGAONSEN', 'AWARAONSEN', 'FUKUI', 'ECHIZENTAKEFU', 'TSURUGA'] },
  ],
  YAMAGATA: [
    { name: 'つばさ Tsubasa', short: 'つばさ', color: '#f97316', tier: 'rapid', stopIds: 'ALL' },
  ],
  AKITA: [
    { name: 'こまち Komachi', short: 'こまち', color: '#ec4899', tier: 'rapid', stopIds: 'ALL' },
  ],
};

function escHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function parseHm(hm) {
  const [h, m] = String(hm || '06:00').split(':').map(Number);
  return (Number.isFinite(h) ? h : 6) * 60 + (Number.isFinite(m) ? m : 0);
}

function fmtHm(totalMin) {
  const wrap = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(wrap / 60)).padStart(2, '0');
  const mm = String(wrap % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getJstNow(nowDate = new Date()) {
  const jstMs = nowDate.getTime() + 9 * 3600 * 1000;
  const d = new Date(jstMs);
  const hour = d.getUTCHours();
  const minute = d.getUTCMinutes();
  const second = d.getUTCSeconds();
  const day = d.getUTCDay();
  const dayType = day === 0 || day === 6 ? 'weekend' : 'weekday';
  return {
    hour,
    minute,
    second,
    totalMin: hour * 60 + minute,
    timeStr: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    dayType,
    dayLabelZh: dayType === 'weekend' ? '週末/假日ダイヤ' : '平日ダイヤ',
    dayLabelEn: dayType === 'weekend' ? 'Weekend/Holiday' : 'Weekday',
    isServiceHours: hour >= 5 || (hour === 0 && minute <= 35),
  };
}

function coreLineName(name) {
  return String(name || '')
    .split('[')[0]
    .replace(/^JR\s*/i, '')
    .replace(/\s*[（(][^()（）]*[）)]/g, '')
    .replace(/\s+/g, '')
    .trim();
}

export function matchRailAlertsForLine(lineName, railAlerts = []) {
  if (!lineName || !Array.isArray(railAlerts) || !railAlerts.length) return [];
  const raw = String(lineName);
  const isShk = raw.includes('新幹線');
  const core = coreLineName(raw);
  const stripped = core.replace(/(新幹線|本線|線)$/, '');
  if (stripped.length < 2) return [];

  return railAlerts.filter((a) => {
    const alRaw = String(a?.line || '');
    const alIsShk = alRaw.includes('新幹線');
    if (isShk !== alIsShk) return false;
    const alCore = coreLineName(alRaw);
    const alStripped = alCore.replace(/(新幹線|本線|線)$/, '');
    if (alStripped.length < 2) return false;
    return alCore === core || alStripped === stripped || alStripped.includes(stripped) || stripped.includes(alStripped);
  });
}

const CAT_LABELS = {
  shinkansen: { zh: '新幹線', en: 'Shinkansen' },
  jr: { zh: 'JR在來線', en: 'JR Conventional' },
  metro: { zh: '地鐵 / 地下鐵', en: 'Subway / Metro' },
  private: { zh: '私鐵', en: 'Private Rail' },
  third_sector: { zh: '第三部門鐵道', en: 'Third-Sector' },
  lrt_tram: { zh: '輕軌 / 路面電車', en: 'LRT / Tram' },
  cable_ropeway: { zh: '纜車 / 登山車', en: 'Ropeway / Cable' },
  mono_other: { zh: '單軌 / 新交通 / 觀光鐵道', en: 'Monorail / AGT' },
  tram_mono: { zh: '路面 / 單軌 / 纜車', en: 'Tram / Monorail' },
};

const CURATED_LINE_PROFILES = {
  TOKAIDO: {
    firstTrain: '06:00',
    lastTrain: '23:24',
    headwayPeakMin: 5,
    headwayOffMin: 10,
    maxSpeedKmh: 285,
    services: [
      { name: 'のぞみ Nozomi', short: 'のぞみ', color: '#0066cc', tier: 'express' },
      { name: 'ひかり Hikari', short: 'ひかり', color: '#0284c7', tier: 'rapid' },
      { name: 'こだま Kodama', short: 'こだま', color: '#0ea5e9', tier: 'local' },
    ],
    icCardZh: 'Smart EX / EX-IC · 全國交通系 IC 綁定直通',
    jrPassZh: 'JR Pass 可搭 ひかり・こだま（のぞみ需加購特別券）',
  },
  SANYO: {
    firstTrain: '06:00',
    lastTrain: '23:25',
    headwayPeakMin: 8,
    headwayOffMin: 15,
    maxSpeedKmh: 300,
    services: [
      { name: 'のぞみ / みずほ', short: 'のぞみ', color: '#0284c7', tier: 'express' },
      { name: 'さくら Sakura', short: 'さくら', color: '#db2777', tier: 'rapid' },
      { name: 'こだま Kodama', short: 'こだま', color: '#0ea5e9', tier: 'local' },
    ],
    icCardZh: 'Smart EX / EX-IC / ICOCA',
    jrPassZh: 'JR Pass 含 さくら・ひかり・こだま；關西&廣島Pass全適用',
  },
  KYUSHU: {
    firstTrain: '06:10',
    lastTrain: '23:15',
    headwayPeakMin: 15,
    headwayOffMin: 25,
    maxSpeedKmh: 260,
    services: [
      { name: 'みずほ Mizuho', short: 'みずほ', color: '#b91c1c', tier: 'express' },
      { name: 'さくら Sakura', short: 'さくら', color: '#dc2626', tier: 'rapid' },
      { name: 'つばめ Tsubame', short: 'つばめ', color: '#ea580c', tier: 'local' },
    ],
    icCardZh: 'Smart EX / SUGOCA',
    jrPassZh: 'JR Pass / 全九州・北九州鐵路周遊券完全適用',
  },
  NISHIKYUSHU: {
    firstTrain: '06:17',
    lastTrain: '22:45',
    headwayPeakMin: 30,
    headwayOffMin: 55,
    maxSpeedKmh: 260,
    services: [{ name: 'かもめ Kamome', short: 'かもめ', color: '#e11d48', tier: 'local' }],
    icCardZh: '線上劃位 / 武雄溫泉站同月台轉乘',
    jrPassZh: 'JR Pass / 全九州・北九州 Pass 完全適用',
  },
  TOHOKU: {
    firstTrain: '06:04',
    lastTrain: '23:18',
    headwayPeakMin: 8,
    headwayOffMin: 18,
    maxSpeedKmh: 320,
    services: [
      { name: 'はやぶさ Hayabusa', short: 'はやぶさ', color: '#16a34a', tier: 'express' },
      { name: 'やまびこ Yamabiko', short: 'やまびこ', color: '#0d9488', tier: 'rapid' },
      { name: 'なすの Nasuno', short: 'なすの', color: '#65a30d', tier: 'local' },
    ],
    icCardZh: '新幹線 e-ticket (Suica/PASMO 直感搭乘)',
    jrPassZh: 'JR Pass / JR 東日本東北地區周遊券完全適用',
  },
  HOKKAIDO: {
    firstTrain: '06:35',
    lastTrain: '21:58',
    headwayPeakMin: 45,
    headwayOffMin: 75,
    maxSpeedKmh: 260,
    services: [
      { name: 'はやぶさ Hayabusa', short: 'はやぶさ', color: '#16a34a', tier: 'express' },
      { name: 'はやて Hayate', short: 'はやて', color: '#22c55e', tier: 'local' },
    ],
    icCardZh: '新幹線 e-ticket (Suica/Kitaca) · 經青函海底隧道',
    jrPassZh: 'JR Pass / JR 東日本・南北海道周遊券完全適用',
  },
  JOETSU: {
    firstTrain: '06:08',
    lastTrain: '23:15',
    headwayPeakMin: 20,
    headwayOffMin: 35,
    maxSpeedKmh: 275,
    services: [
      { name: 'とき Toki', short: 'とき', color: '#ea580c', tier: 'express' },
      { name: 'たにがわ Tanigawa', short: 'たにがわ', color: '#f59e0b', tier: 'local' },
    ],
    icCardZh: '新幹線 e-ticket (Suica/PASMO 直感搭乘)',
    jrPassZh: 'JR Pass / JR 東京廣域周遊券 (至越後湯澤/GALA) 適用',
  },
  HOKURIKU: {
    firstTrain: '06:16',
    lastTrain: '23:05',
    headwayPeakMin: 18,
    headwayOffMin: 30,
    maxSpeedKmh: 260,
    services: [
      { name: 'かがやき Kagayaki', short: 'かがやき', color: '#7c3aed', tier: 'express' },
      { name: 'はくたか Hakutaka', short: 'はくたか', color: '#6366f1', tier: 'rapid' },
      { name: 'あさま・つるぎ', short: 'つるぎ', color: '#0284c7', tier: 'local' },
    ],
    icCardZh: '新幹線 e-ticket / e5489',
    jrPassZh: 'JR Pass / 北陸拱型鐵路周遊券完全適用',
  },
  YAMAGATA: {
    firstTrain: '06:12',
    lastTrain: '22:45',
    headwayPeakMin: 40,
    headwayOffMin: 60,
    maxSpeedKmh: 130,
    services: [{ name: 'つばさ Tsubasa', short: 'つばさ', color: '#f97316', tier: 'rapid' }],
    icCardZh: '新幹線 e-ticket (全車指定席)',
    jrPassZh: 'JR Pass / JR 東日本東北地區周遊券完全適用',
  },
  AKITA: {
    firstTrain: '06:06',
    lastTrain: '22:30',
    headwayPeakMin: 45,
    headwayOffMin: 60,
    maxSpeedKmh: 130,
    services: [{ name: 'こまち Komachi', short: 'こまち', color: '#ec4899', tier: 'rapid' }],
    icCardZh: '新幹線 e-ticket (全車指定席)',
    jrPassZh: 'JR Pass / JR 東日本東北地區周遊券完全適用',
  },
};

export function getRailLineProfile(line, explicitCategory = null) {
  const cat = explicitCategory || line?.category || line?.c || 'all_railways';

  // Match Shinkansen by code or name
  const shkMatch =
    (line?.code && SHINKANSEN_LINE_BY_CODE[line.code]) ||
    ALL_SHINKANSEN_LINES.find((s) => s.zh === (line?.n || line?.zh));

  if (shkMatch || cat === 'shinkansen_line' || line?.c === 'shinkansen') {
    const shk = shkMatch || SHINKANSEN_LINE_BY_CODE.TOKAIDO;
    const cur = CURATED_LINE_PROFILES[shk.code] || CURATED_LINE_PROFILES.TOKAIDO;
    return {
      categoryKey: 'shinkansen',
      categoryLabelZh: '新幹線',
      categoryLabelEn: 'Shinkansen',
      operator: shk.operator,
      color: shk.color,
      routeZh: shk.routeZh,
      firstTrain: cur.firstTrain,
      lastTrain: cur.lastTrain,
      headwayPeakMin: cur.headwayPeakMin,
      headwayOffMin: cur.headwayOffMin,
      headwayLabelZh: `${cur.headwayPeakMin}–${cur.headwayOffMin} 分/班`,
      headwayLabelEn: `Every ${cur.headwayPeakMin}–${cur.headwayOffMin}m`,
      maxSpeedKmh: shk.maxSpeedKmh || cur.maxSpeedKmh,
      services: cur.services,
      icCardZh: cur.icCardZh,
      jrPassZh: cur.jrPassZh,
    };
  }

  // Curated Urban / Limited Express lines
  const urb = (line?.code && URBAN_BY_CODE[line.code]) || URBAN_RAIL_LINES.find((u) => u.code === line?.code);
  if (urb || cat === 'urban_rail') {
    const name = urb?.zh || line?.zh || line?.n || '';
    const isAirport = /N'EX|Haruka|Airport|空港/i.test(name);
    const isLoop = /山手|大阪環状/.test(name);
    return {
      categoryKey: isLoop ? 'jr' : 'metro',
      categoryLabelZh: isAirport ? '機場特急/快速' : '都心環狀線',
      categoryLabelEn: isAirport ? 'Airport Express' : 'Urban Loop',
      operator: isLoop ? 'JR東日本 / JR西日本' : '都心・空港聯絡鐵道',
      color: urb?.color || line?.color || '#16a34a',
      routeZh: line?.routeZh || line?.en || name,
      firstTrain: isAirport ? '05:50' : '04:45',
      lastTrain: isAirport ? '23:15' : '00:25',
      headwayPeakMin: isLoop ? 3 : isAirport ? 15 : 8,
      headwayOffMin: isLoop ? 4 : isAirport ? 30 : 12,
      headwayLabelZh: isLoop ? '3–4 分/班' : isAirport ? '15–30 分/班' : '8–12 分/班',
      headwayLabelEn: isLoop ? 'Every 3–4m' : isAirport ? 'Every 15–30m' : 'Every 8–12m',
      maxSpeedKmh: isAirport ? 130 : 95,
      services: isAirport
        ? [
            { name: '特急 Express', short: '特急', color: urb?.color || '#0284c7', tier: 'express' },
            { name: '快速空港線', short: '快速', color: '#0ea5e9', tier: 'rapid' },
          ]
        : [{ name: '各駅停車 Local Loop', short: '各停', color: urb?.color || '#80c342', tier: 'local' }],
      icCardZh: 'Suica / PASMO / ICOCA 等全國交通系 IC 通用',
      jrPassZh: /名鐵|Yui/i.test(name) ? '私鐵獨立計費（部分都市一日券適用）' : 'JR Pass / 東京廣域・關西廣域 Pass 適用',
    };
  }

  const lx = (line?.id && LIMEXP_BY_ID[line.id]) || null;
  if (lx || cat === 'limited_express') {
    return {
      categoryKey: 'jr',
      categoryLabelZh: 'JR 觀光特急走廊',
      categoryLabelEn: 'JR Limited Express',
      operator: 'JR 各社特急運行幹線',
      color: lx?.color || line?.color || '#7c3aed',
      routeZh: (lx?.zh || line?.zh || '').match(/\(([^)]+)\)/)?.[1] || line?.en || '',
      firstTrain: '06:30',
      lastTrain: '21:45',
      headwayPeakMin: 30,
      headwayOffMin: 60,
      headwayLabelZh: '30–60 分/班',
      headwayLabelEn: 'Every 30–60m',
      maxSpeedKmh: 130,
      services: [{ name: '特急 Limited Express', short: '特急', color: lx?.color || '#7c3aed', tier: 'express' }],
      icCardZh: '乘車券+特急券 (支援全國交通系 IC ＋ e5489/eki-net)',
      jrPassZh: '全國 JR Pass 與各區域周遊券適用',
    };
  }

  // OSM 1,068 lines detailed inference
  const name = line?.n || line?.zh || '';
  const op = line?.o || line?.operator || '鐵道事業者';
  const railCat = line?.c || 'private';
  const catMeta = CAT_LABELS[railCat] || CAT_LABELS.private;
  const km = Number(line?.km) || 0;
  const stCount = Number(line?.st) || 0;

  if (railCat === 'metro') {
    const isCircle = /山手|環状|大江戸|名城/.test(name);
    return {
      categoryKey: 'metro',
      categoryLabelZh: catMeta.zh,
      categoryLabelEn: catMeta.en,
      operator: op,
      color: line?.col || '#2563eb',
      firstTrain: '05:00',
      lastTrain: '00:15',
      headwayPeakMin: 3,
      headwayOffMin: 6,
      headwayLabelZh: '3–6 分/班',
      headwayLabelEn: 'Every 3–6m',
      maxSpeedKmh: 80,
      services: isCircle
        ? [{ name: '各駅停車', short: '各停', color: line?.col || '#2563eb', tier: 'local' }]
        : [
            { name: '各駅停車 Local', short: '各停', color: line?.col || '#2563eb', tier: 'local' },
            ...(km >= 18 ? [{ name: '急行 / 快速 Express', short: '急行', color: '#ea580c', tier: 'rapid' }] : []),
          ],
      icCardZh: '全國 10 大交通系 IC 卡通用 (PASMO / Suica / ICOCA)',
      jrPassZh: '需另購車票，或使用 Tokyo Subway Ticket / 大阪周遊券',
    };
  }

  if (railCat === 'jr') {
    const isFukuchiyama = /福知山|宝塚/.test(name);
    const isCommuterCore = /山手|大阪環状|中央|京浜東北|総武|埼京|京葉|横浜|東海道|山陽|阪和|関西/.test(name) || km >= 80 && stCount >= 18;
    const isLocalRural = km > 0 && stCount > 0 && stCount / Math.max(1, km) < 0.25 && km < 120 && !isCommuterCore;
    let services;
    if (/山手線/.test(name)) {
      services = [{ name: '各駅停車 Local Loop', short: '各停', color: line?.col || '#80c241', tier: 'local' }];
    } else if (isFukuchiyama) {
      services = [
        { name: '丹波路快速 / 快速', short: '丹波路快速', color: '#d97706', tier: 'rapid' },
        { name: '特急 こうのとり', short: '特急', color: '#dc2626', tier: 'express' },
        { name: '普通 Local', short: '普通', color: '#0284c7', tier: 'local' },
      ];
    } else if (/東海道|山陽|京都|神戸/.test(name) && op.includes('西日本')) {
      services = [
        { name: '新快速 Special Rapid', short: '新快速', color: '#0072bc', tier: 'rapid' },
        { name: '快速 Rapid', short: '快速', color: '#ea580c', tier: 'rapid' },
        { name: '普通 Local', short: '普通', color: '#15803d', tier: 'local' },
      ];
    } else if (isCommuterCore) {
      services = [
        { name: '快速 Rapid', short: '快速', color: '#ea580c', tier: 'rapid' },
        { name: '普通 / 各駅停車', short: '普通', color: line?.col || '#15803d', tier: 'local' },
      ];
    } else {
      services = [{ name: '普通 Local', short: '普通', color: line?.col || '#15803d', tier: 'local' }];
    }

    const peak = /山手|中央|京浜東北|大阪環状/.test(name) ? 3 : isLocalRural ? 45 : isCommuterCore ? 6 : 18;
    const off = /山手|中央|京浜東北|大阪環状/.test(name) ? 5 : isLocalRural ? 90 : isCommuterCore ? 12 : 30;
    return {
      categoryKey: 'jr',
      categoryLabelZh: catMeta.zh,
      categoryLabelEn: catMeta.en,
      operator: op,
      color: line?.col || '#15803d',
      firstTrain: isLocalRural ? '05:45' : '04:50',
      lastTrain: isLocalRural ? '22:55' : '00:20',
      headwayPeakMin: peak,
      headwayOffMin: off,
      headwayLabelZh: `${peak}–${off} 分/班`,
      headwayLabelEn: `Every ${peak}–${off}m`,
      maxSpeedKmh: isCommuterCore ? 130 : 95,
      services,
      icCardZh: isLocalRural ? '部分幹線車站支援 IC（地方小站建議備妥現金）' : 'Suica / ICOCA / TOICA / SUGOCA / Kitaca 等 JR IC 通用',
      jrPassZh: 'JR Pass 與對應地區 JR 周遊券適用（指定席/特急另依票種規定）',
    };
  }

  if (railCat === 'cable_ropeway' || (railCat === 'tram_mono' && /鋼索|ケーブル|ロープウェイ|ロープウェー|ゴンドラ|リフト/.test(name))) {
    const isFunicular = /鋼索|ケーブル/.test(name);
    const metaC = CAT_LABELS.cable_ropeway;
    return {
      categoryKey: 'cable_ropeway',
      categoryLabelZh: metaC.zh,
      categoryLabelEn: metaC.en,
      operator: op,
      color: line?.col || '#d97706',
      firstTrain: '08:30',
      lastTrain: '17:30',
      headwayPeakMin: 15,
      headwayOffMin: 20,
      headwayLabelZh: '15–20 分/班',
      headwayLabelEn: 'Every 15–20m',
      maxSpeedKmh: 18,
      services: [
        {
          name: isFunicular ? '登山纜車 Cable Car' : '空中纜車 Ropeway',
          short: isFunicular ? '纜車' : 'ロープウェイ',
          color: line?.col || '#d97706',
          tier: 'local',
        },
      ],
      icCardZh: '現場售票或地區周遊券（部分觀光纜車支援交通系 IC）',
      jrPassZh: 'JR Pass 不適用（建議搭配箱根/立山/地方周遊券）',
    };
  }

  if (railCat === 'lrt_tram' || railCat === 'tram_mono') {
    const metaL = CAT_LABELS.lrt_tram;
    return {
      categoryKey: 'lrt_tram',
      categoryLabelZh: metaL.zh,
      categoryLabelEn: metaL.en,
      operator: op,
      color: line?.col || '#ec4899',
      firstTrain: '05:45',
      lastTrain: '23:15',
      headwayPeakMin: 6,
      headwayOffMin: 10,
      headwayLabelZh: '6–10 分/班',
      headwayLabelEn: 'Every 6–10m',
      maxSpeedKmh: 45,
      services: [{ name: '各駅停車 Tram / LRT', short: '各停', color: line?.col || '#ec4899', tier: 'local' }],
      icCardZh: '交通系 IC 通用（部分地方路面電車下車感應/投現）',
      jrPassZh: 'JR Pass 不適用（建議搭配當地路面電車一日券）',
    };
  }

  if (railCat === 'mono_other') {
    const isScenic = /トロッコ|観光/.test(name);
    const metaM = CAT_LABELS.mono_other;
    return {
      categoryKey: 'mono_other',
      categoryLabelZh: metaM.zh,
      categoryLabelEn: metaM.en,
      operator: op,
      color: line?.col || '#0891b2',
      firstTrain: isScenic ? '09:00' : '05:15',
      lastTrain: isScenic ? '17:30' : '23:55',
      headwayPeakMin: isScenic ? 60 : 5,
      headwayOffMin: isScenic ? 60 : 10,
      headwayLabelZh: isScenic ? '約 60 分/班' : '5–10 分/班',
      headwayLabelEn: isScenic ? 'Hourly' : 'Every 5–10m',
      maxSpeedKmh: isScenic ? 25 : 75,
      services: [
        {
          name: isScenic ? '觀光列車 Scenic' : '各駅停車 Monorail / AGT',
          short: isScenic ? '觀光' : '各停',
          color: line?.col || '#0891b2',
          tier: 'local',
        },
      ],
      icCardZh: '全國交通系 IC 通用（觀光小火車多採全車指定席購票）',
      jrPassZh: '東京單軌電車適用 JR Pass；其餘單軌/新交通另購車票或一日券',
    };
  }

  // Private & Third Sector
  const isMajorPriv = /東武|西武|京王|小田急|東急|京急|京浜急行|京成|相模鉄道|名鉄|名古屋鉄道|近鉄|近畿日本鉄道|南海|京阪|阪急|阪神|西鉄/.test(
    `${op}${name}`
  );
  const peak = isMajorPriv ? 5 : 15;
  const off = isMajorPriv ? 10 : 30;
  return {
    categoryKey: railCat,
    categoryLabelZh: catMeta.zh,
    categoryLabelEn: catMeta.en,
    operator: op,
    color: line?.col || (railCat === 'third_sector' ? '#7c3aed' : '#ea580c'),
    firstTrain: isMajorPriv ? '05:00' : '05:35',
    lastTrain: isMajorPriv ? '00:10' : '23:15',
    headwayPeakMin: peak,
    headwayOffMin: off,
    headwayLabelZh: `${peak}–${off} 分/班`,
    headwayLabelEn: `Every ${peak}–${off}m`,
    maxSpeedKmh: isMajorPriv ? 110 : 90,
    services: isMajorPriv
      ? [
          { name: '特急 / 急行 Express', short: '特急/急行', color: '#dc2626', tier: 'express' },
          { name: '各駅停車 Local', short: '各停', color: line?.col || '#ea580c', tier: 'local' },
        ]
      : [{ name: '普通 / 快速', short: '普通', color: line?.col || '#7c3aed', tier: 'local' }],
    icCardZh: railCat === 'third_sector' ? '多數幹線支援全國 IC（地方第三部門請留意站務公告）' : '全國交通系 IC 卡通用',
    jrPassZh: railCat === 'third_sector' ? 'JR Pass 原則不適用（僅北陸新幹線並走部分特例轉乘）' : 'JR Pass 不適用，可搭配各私鐵一日周遊券',
  };
}

export function getOrderedStationsForLine(line, allStationsData) {
  if (!line || !allStationsData?.s?.length) return [];
  const lineName = line.n || line.zh;
  if (!lineName) return [];
  const { o: opsArr = [], l: linesArr = [], c: catsArr = [], s: stArr = [] } = allStationsData;
  const targetIdx = linesArr.indexOf(lineName);
  if (targetIdx < 0) return [];

  const bb = line.bb;
  const pad = 0.08;
  let cands = [];
  for (let idx = 0; idx < stArr.length; idx++) {
    const row = stArr[idx];
    if (!row[3]?.includes(targetIdx)) continue;
    const lat = row[1];
    const lng = row[2];
    if (bb && (lat < bb[0] - pad || lat > bb[2] + pad || lng < bb[1] - pad || lng > bb[3] + pad)) {
      continue;
    }
    const opNames = (row[4] || []).map((oi) => opsArr[oi]).filter(Boolean);
    cands.push({
      idx,
      id: `allst_${idx}`,
      name: row[0],
      nameEn: row[6] || '',
      lat,
      lng,
      lines: (row[3] || []).map((li) => linesArr[li]).filter(Boolean),
      ops: opNames,
      cat: catsArr[row[5]] || 'private',
    });
  }

  if (cands.length === 0) {
    for (let idx = 0; idx < stArr.length; idx++) {
      const row = stArr[idx];
      if (!row[3]?.includes(targetIdx)) continue;
      cands.push({
        idx,
        id: `allst_${idx}`,
        name: row[0],
        nameEn: row[6] || '',
        lat: row[1],
        lng: row[2],
        lines: (row[3] || []).map((li) => linesArr[li]).filter(Boolean),
        ops: (row[4] || []).map((oi) => opsArr[oi]).filter(Boolean),
        cat: catsArr[row[5]] || 'private',
      });
    }
  }
  if (cands.length <= 2) return cands;

  // Prefer matching operator if > 1 operator runs separate sections with identical name
  if (line.o && cands.length > 5) {
    const opFiltered = cands.filter((s) => s.ops.includes(line.o));
    if (opFiltered.length >= Math.max(3, Math.floor(cands.length * 0.45))) {
      cands = opFiltered;
    }
  }

  // Handle circular loops clockwise from northmost station
  if (/山手線|環状/.test(lineName)) {
    const cLat = cands.reduce((a, s) => a + s.lat, 0) / cands.length;
    const cLng = cands.reduce((a, s) => a + s.lng, 0) / cands.length;
    return [...cands].sort((a, b) => {
      const aa = (Math.atan2(a.lng - cLng, a.lat - cLat) + 2 * Math.PI) % (2 * Math.PI);
      const ab = (Math.atan2(b.lng - cLng, b.lat - cLat) + 2 * Math.PI) % (2 * Math.PI);
      return aa - ab;
    });
  }

  // Axis + nearest-neighbor ordering starting from principal endpoint
  const minLat = Math.min(...cands.map((s) => s.lat));
  const maxLat = Math.max(...cands.map((s) => s.lat));
  const minLng = Math.min(...cands.map((s) => s.lng));
  const maxLng = Math.max(...cands.map((s) => s.lng));
  const dLat = maxLat - minLat;
  const dLng = maxLng - minLng;

  const sortedAxis = [...cands].sort((a, b) => (dLat >= dLng ? a.lat - b.lat : a.lng - b.lng));
  if (sortedAxis.length <= 4) return sortedAxis;

  // Greedy nearest-neighbor chain starting from extreme axis point
  const remaining = new Set(sortedAxis.map((_, i) => i));
  const ordered = [];
  let cur = 0;
  remaining.delete(cur);
  ordered.push(sortedAxis[cur]);
  while (remaining.size > 0) {
    const last = sortedAxis[cur];
    let best = -1;
    let bestD = Infinity;
    for (const ni of remaining) {
      const cand = sortedAxis[ni];
      const d = Math.hypot(cand.lat - last.lat, cand.lng - last.lng);
      if (d < bestD) {
        bestD = d;
        best = ni;
      }
    }
    remaining.delete(best);
    cur = best;
    ordered.push(sortedAxis[best]);
  }
  return ordered;
}

export function buildTrainRouteStops({
  orderedStations = [],
  currentIdx = -1,
  direction = 'down',
  departureMin = 540,
  service = null,
  profile = null,
  isCircle = false,
  circleDestLabel = '',
}) {
  if (!orderedStations?.length || orderedStations.length < 2 || currentIdx < 0 || currentIdx >= orderedStations.length) {
    return null;
  }

  const catKey = profile?.categoryKey || 'jr';
  const sinuosity = catKey === 'shinkansen' ? 1.14 : catKey === 'cable_ropeway' ? 1.05 : 1.16;
  const tier = service?.tier || 'local';
  let speedKmh = 42;
  let dwellMin = 0.8;
  let minLegMin = 2.0;

  if (catKey === 'shinkansen') {
    const baseMax = profile?.maxSpeedKmh || 260;
    speedKmh = tier === 'express' ? baseMax * 0.74 : tier === 'rapid' ? baseMax * 0.65 : baseMax * 0.56;
    dwellMin = 1.8;
    minLegMin = 2.5;
  } else if (catKey === 'cable_ropeway') {
    speedKmh = 14;
    dwellMin = 1.0;
    minLegMin = 4.0;
  } else if (catKey === 'lrt_tram') {
    speedKmh = 22;
    dwellMin = 0.6;
    minLegMin = 2.0;
  } else if (catKey === 'metro' || catKey === 'mono_other') {
    speedKmh = 36;
    dwellMin = 0.6;
    minLegMin = 2.0;
  } else {
    speedKmh = tier === 'express' ? 78 : tier === 'rapid' ? 56 : 42;
    dwellMin = 0.8;
    minLegMin = 2.0;
  }

  const calcLeg = (a, b) => {
    const rawKm =
      Number.isFinite(a?.lat) && Number.isFinite(a?.lng) && Number.isFinite(b?.lat) && Number.isFinite(b?.lng)
        ? haversineKm([a.lat, a.lng], [b.lat, b.lng]) * sinuosity
        : 2.5;
    const distKm = Math.max(0.2, rawKm);
    const mins = Math.max(minLegMin, (distKm / Math.max(10, speedKmh)) * 60);
    return { distKm, mins };
  };

  const isReverse = direction === 'up' || direction === 'dirB';

  if (isCircle && orderedStations.length >= 3) {
    const len = orderedStations.length;
    const stops = [];
    let tFwd = 0;
    let cumKm = 0;
    let prevIntMin = 0;
    for (let step = 0; step <= len; step++) {
      const idx = isReverse ? ((currentIdx - step) % len + len) % len : (currentIdx + step) % len;
      const st = orderedStations[idx];
      let offsetMin = 0;
      if (step > 0) {
        const prevSt = stops[stops.length - 1];
        const { distKm, mins } = calcLeg(prevSt, st);
        cumKm += distKm;
        tFwd += mins;
        offsetMin = Math.max(prevIntMin + 1, Math.round(tFwd));
        prevIntMin = offsetMin;
        if (step < len) tFwd += dwellMin;
      }
      stops.push({
        id: st.id || `c_${step}`,
        idx: st.idx,
        name: step === len ? `${st.name} (環狀一周)` : st.name,
        nameEn: st.nameEn || '',
        lat: st.lat,
        lng: st.lng,
        isShk: Boolean(st.isShk),
        major: Boolean(st.major),
        xfer: st.xfer || '',
        lines: st.lines || [],
        ops: st.ops || [],
        cat: st.cat,
        isStop: true,
        isCurrent: step === 0,
        relPos: step === 0 ? 'current' : 'after',
        offsetMin,
        distKm: Math.round(cumKm * 10) / 10,
        timeStr: fmtHm(departureMin + offsetMin),
      });
    }
    const lastStop = stops[stops.length - 1];
    return {
      originName: orderedStations[currentIdx].name,
      destinationName: circleDestLabel || orderedStations[(currentIdx + (isReverse ? -Math.floor(len / 4) : Math.floor(len / 4)) + len) % len].name,
      stops,
      beforeCount: 0,
      afterStopCount: stops.length,
      afterPassCount: 0,
      totalAfterMin: lastStop.offsetMin,
      totalAfterKm: lastStop.distKm,
    };
  }

  const travelList = isReverse ? [...orderedStations].reverse() : orderedStations;
  const curPos = isReverse ? orderedStations.length - 1 - currentIdx : currentIdx;
  if (curPos < 0 || curPos >= travelList.length) return null;

  const stopSet = new Set();
  let spanStart = 0;
  let spanEnd = travelList.length - 1;

  if (Array.isArray(service?.stopIds)) {
    const allowed = new Set(service.stopIds);
    const idxs = [];
    travelList.forEach((st, i) => {
      if (allowed.has(st.id)) {
        stopSet.add(i);
        idxs.push(i);
      }
    });
    if (!idxs.length || !stopSet.has(curPos)) return null;
    spanStart = idxs[0];
    spanEnd = idxs[idxs.length - 1];
    if (curPos >= spanEnd) return null;
  } else if (service?.stopIds === 'ALL' || tier === 'local' || travelList.length <= 6) {
    for (let i = 0; i < travelList.length; i++) stopSet.add(i);
  } else if (tier === 'rapid') {
    stopSet.add(0);
    stopSet.add(curPos);
    stopSet.add(travelList.length - 1);
    let lastStop = 0;
    for (let i = 1; i < travelList.length - 1; i++) {
      if (i === curPos || (travelList[i].lines?.length || 0) >= 2 || i - lastStop >= 3) {
        stopSet.add(i);
        lastStop = i;
      }
    }
  } else {
    // express tier for Mode B lines
    stopSet.add(0);
    stopSet.add(curPos);
    stopSet.add(travelList.length - 1);
    let lastStop = 0;
    for (let i = 1; i < travelList.length - 1; i++) {
      if (i === curPos || travelList[i].major || (travelList[i].lines?.length || 0) >= 3 || i - lastStop >= 4) {
        stopSet.add(i);
        lastStop = i;
      }
    }
  }

  if (curPos >= spanEnd) return null;

  const offsetMap = new Map();
  const distMap = new Map();
  offsetMap.set(curPos, 0);
  distMap.set(curPos, 0);

  let tBack = 0;
  let prevBackInt = 0;
  for (let i = curPos - 1; i >= spanStart; i--) {
    const { mins } = calcLeg(travelList[i + 1], travelList[i]);
    const dwell = stopSet.has(i) && i > spanStart ? dwellMin : 0;
    tBack += mins + dwell;
    const intMin = -Math.max(Math.abs(prevBackInt) + 1, Math.round(tBack));
    prevBackInt = intMin;
    offsetMap.set(i, intMin);
    distMap.set(i, 0);
  }

  let tFwd = 0;
  let cumKm = 0;
  let prevFwdInt = 0;
  for (let i = curPos + 1; i <= spanEnd; i++) {
    const { distKm, mins } = calcLeg(travelList[i - 1], travelList[i]);
    cumKm += distKm;
    tFwd += mins;
    const intMin = Math.max(prevFwdInt + 1, Math.round(tFwd));
    prevFwdInt = intMin;
    offsetMap.set(i, intMin);
    distMap.set(i, Math.round(cumKm * 10) / 10);
    if (stopSet.has(i) && i < spanEnd) tFwd += dwellMin;
  }

  const stops = [];
  for (let i = spanStart; i <= spanEnd; i++) {
    const st = travelList[i];
    const offsetMin = offsetMap.get(i) ?? 0;
    stops.push({
      id: st.id || `s_${i}`,
      idx: st.idx,
      name: st.name,
      nameEn: st.nameEn || '',
      lat: st.lat,
      lng: st.lng,
      isShk: Boolean(st.isShk),
      major: Boolean(st.major),
      xfer: st.xfer || '',
      lines: st.lines || [],
      ops: st.ops || [],
      cat: st.cat,
      isStop: stopSet.has(i),
      isCurrent: i === curPos,
      relPos: i < curPos ? 'before' : i === curPos ? 'current' : 'after',
      offsetMin,
      distKm: distMap.get(i) ?? 0,
      timeStr: fmtHm(departureMin + offsetMin),
    });
  }

  const afterStops = stops.filter((s) => s.relPos === 'after' && s.isStop).length;
  const afterPassCount = stops.filter((s) => s.relPos === 'after' && !s.isStop).length;
  const lastStop = stops[stops.length - 1];
  return {
    originName: travelList[spanStart].name,
    destinationName: lastStop.name,
    stops,
    beforeCount: curPos - spanStart,
    afterStopCount: 1 + afterStops,
    afterPassCount,
    totalAfterMin: lastStop.offsetMin,
    totalAfterKm: lastStop.distKm,
  };
}

function generateDirectionDepartures({
  seedKey,
  totalMin,
  isWeekend,
  profile,
  servicesOverride = null,
  orderedStations = null,
  currentIdx = -1,
  direction = 'down',
  isCircle = false,
  destination,
  platformNum,
  alertStatus,
  limit = 6,
}) {
  const firstMin = parseHm(profile.firstTrain);
  const lastMinRaw = parseHm(profile.lastTrain);
  const lastMin = lastMinRaw < firstMin ? lastMinRaw + 1440 : lastMinRaw;

  const peakBase = profile.headwayPeakMin || 10;
  const offBase = profile.headwayOffMin || 15;
  const effectiveNow = totalMin < 240 ? totalMin + 1440 : totalMin;
  const isPeak = !isWeekend && ((effectiveNow >= 435 && effectiveNow <= 570) || (effectiveNow >= 1050 && effectiveNow <= 1200));
  const headway = isWeekend ? Math.max(peakBase, Math.round((peakBase + offBase) * 0.55)) : isPeak ? peakBase : offBase;

  const seed = hashSeed(seedKey);
  const offset = seed % Math.max(1, headway);
  const services =
    servicesOverride?.length
      ? servicesOverride
      : profile.services?.length
      ? profile.services
      : [{ name: '普通', short: '普通', color: profile.color || '#0b5cab', tier: 'local' }];

  const buildDep = (m, waitMin, isNextDay, kIdx) => {
    const svc = services[(kIdx + (seed % services.length)) % services.length];
    const route =
      orderedStations?.length >= 2 && currentIdx >= 0
        ? buildTrainRouteStops({
            orderedStations,
            currentIdx,
            direction,
            departureMin: m,
            service: svc,
            profile,
            isCircle,
            circleDestLabel: destination,
          })
        : null;
    const destLabel = route?.destinationName || destination;
    return {
      timeStr: fmtHm(m),
      depMin: m,
      waitMin,
      isNextDay,
      service: svc.short || svc.name,
      serviceFull: svc.name,
      serviceColor: svc.color || profile.color || '#0b5cab',
      destination: destLabel,
      platform: `${platformNum}番線`,
      status: alertStatus || 'on_time',
      route,
    };
  };

  const rows = [];
  let k = 0;
  // Find first slot >= effectiveNow
  if (effectiveNow <= lastMin) {
    const startSlot = Math.max(firstMin + (offset % Math.min(headway, 12)), effectiveNow);
    const alignedFirst =
      startSlot === effectiveNow
        ? effectiveNow + ((offset - (effectiveNow % headway) + headway) % headway)
        : startSlot;
    for (let m = alignedFirst; m <= lastMin && rows.length < limit; m += headway) {
      const waitMin = m - effectiveNow;
      if (waitMin < 0) continue;
      rows.push(buildDep(m, waitMin, false, k));
      k += 1;
    }
  }

  // If late night / few remaining today, append next morning departures from firstTrain
  let mNext = firstMin + (offset % Math.min(headway, 10));
  while (rows.length < limit) {
    rows.push(buildDep(mNext, null, true, k));
    mNext += headway;
    k += 1;
  }
  return rows;
}

export function buildLineDirectionLabels({ lineName, routeZh, orderedStations }) {
  if (orderedStations?.length >= 2) {
    const a = orderedStations[0].name;
    const b = orderedStations[orderedStations.length - 1].name;
    if (/山手線|環状/.test(lineName)) {
      const midA = orderedStations[Math.floor(orderedStations.length * 0.25)].name;
      const midB = orderedStations[Math.floor(orderedStations.length * 0.75)].name;
      return {
        terminiZh: `${a} ↻ 環狀線（${midA}・${midB}）`,
        dirA: `${midA} 方面（外回り）`,
        dirB: `${midB} 方面（内回り）`,
      };
    }
    if (a !== b) {
      return {
        terminiZh: `${a} ↔ ${b}`,
        dirA: b,
        dirB: a,
      };
    }
  }
  if (routeZh && routeZh.includes('↔')) {
    const parts = routeZh.split('↔').map((p) => p.trim());
    return {
      terminiZh: routeZh,
      dirA: parts[parts.length - 1],
      dirB: parts[0],
    };
  }
  return {
    terminiZh: routeZh || lineName,
    dirA: `${lineName} 上行方面`,
    dirB: `${lineName} 下行方面`,
  };
}

export function buildStationTimetable({
  stationName,
  stationId = '',
  lineNames = [],
  operators = [],
  allRailwaysData = null,
  allStationsData = null,
  shinkansenCodes = [],
  railAlerts = [],
  nowDate = new Date(),
  limitPerDir = 6,
}) {
  const jst = getJstNow(nowDate);
  const cleanSt = String(stationName || '').replace(/駅$/, '').trim();
  const isWeekend = jst.dayType === 'weekend';
  const linesOut = [];

  // Mode A: Shinkansen station (via shinkansenCodes)
  if (shinkansenCodes.length > 0) {
    shinkansenCodes.forEach((code, lIdx) => {
      const line = SHINKANSEN_LINE_BY_CODE[code];
      if (!line) return;
      const profile = getRailLineProfile(line, 'shinkansen_line');
      const alerts = matchRailAlertsForLine(line.zh, railAlerts);
      const alertStatus = alerts.some((a) => a.severity === 'suspended')
        ? 'suspended'
        : alerts.length > 0
        ? 'delayed'
        : 'on_time';

      const corridorIds = SHINKANSEN_FULL_CORRIDORS[code] || line.stationIds || [];
      const orderedStations = corridorIds
        .map((sid, idx) => {
          const st = SHINKANSEN_STATIONS[sid];
          if (!st) return null;
          return {
            idx,
            id: st.id,
            name: st.zh,
            nameEn: st.en,
            lat: st.lat,
            lng: st.lng,
            isShk: true,
            major: Boolean(st.major),
            xfer: st.xfer || '',
            lines: st.lines || [],
          };
        })
        .filter(Boolean);

      const curIdx = orderedStations.findIndex(
        (s) => (stationId && s.id === stationId) || s.name === cleanSt
      );
      const curStObj = curIdx >= 0 ? orderedStations[curIdx] : null;
      const firstSt = orderedStations[0]?.name || line.routeZh.split('↔')[0].trim();
      const lastSt = orderedStations[orderedStations.length - 1]?.name || line.routeZh.split('↔').slice(-1)[0].trim();
      const isAtFirst = curIdx === 0;
      const isAtLast = curIdx === orderedStations.length - 1;

      const allRules = SHINKANSEN_SERVICE_RULES[code] || profile.services || [];
      const filterEligibleServices = (dir) => {
        if (!curStObj || curIdx < 0) return allRules;
        const travelIds =
          dir === 'down'
            ? orderedStations.map((s) => s.id)
            : [...orderedStations].reverse().map((s) => s.id);
        const pos = travelIds.indexOf(curStObj.id);
        if (pos < 0) return [];
        const matched = allRules.filter((rule) => {
          if (rule.stopIds === 'ALL') return pos < travelIds.length - 1;
          if (!Array.isArray(rule.stopIds)) return pos < travelIds.length - 1;
          const set = new Set(rule.stopIds);
          if (!set.has(curStObj.id)) return false;
          return travelIds.slice(pos + 1).some((id) => set.has(id));
        });
        if (matched.length > 0) return matched;
        const fallback = profile.services?.[profile.services.length - 1] || allRules[0];
        return fallback ? [{ ...fallback, stopIds: 'ALL' }] : [];
      };

      const directions = [];
      if (!isAtLast && orderedStations.length >= 2) {
        const downServices = filterEligibleServices('down');
        directions.push({
          dirId: 'down',
          destination: lastSt,
          labelZh: `往 ${lastSt} 方向`,
          labelEn: `Bound for ${orderedStations[orderedStations.length - 1]?.nameEn || lastSt}`,
          platform: `${11 + (lIdx * 2) % 8}`,
          departures: generateDirectionDepartures({
            seedKey: `${cleanSt}_${line.zh}_down`,
            totalMin: jst.totalMin,
            isWeekend,
            profile,
            servicesOverride: downServices,
            orderedStations,
            currentIdx: curIdx,
            direction: 'down',
            destination: lastSt,
            platformNum: 11 + (lIdx * 2) % 8,
            alertStatus,
            limit: limitPerDir,
          }),
        });
      }
      if (!isAtFirst && orderedStations.length >= 2) {
        const upServices = filterEligibleServices('up');
        directions.push({
          dirId: 'up',
          destination: firstSt,
          labelZh: `往 ${firstSt} 方向`,
          labelEn: `Bound for ${orderedStations[0]?.nameEn || firstSt}`,
          platform: `${12 + (lIdx * 2) % 8}`,
          departures: generateDirectionDepartures({
            seedKey: `${cleanSt}_${line.zh}_up`,
            totalMin: jst.totalMin,
            isWeekend,
            profile,
            servicesOverride: upServices,
            orderedStations,
            currentIdx: curIdx,
            direction: 'up',
            destination: firstSt,
            platformNum: 12 + (lIdx * 2) % 8,
            alertStatus,
            limit: limitPerDir,
          }),
        });
      }

      linesOut.push({
        lineName: line.zh,
        code: line.code,
        color: line.color,
        category: 'shinkansen',
        operator: line.operator,
        orderedStations,
        currentIdx: curIdx,
        corridorLineCodes: SHINKANSEN_CORRIDOR_LEGS[code] || [code],
        profile,
        alerts,
        alertStatus,
        directions,
      });
    });
    return { jst, lines: linesOut };
  }

  // Mode B: OSM / General station line list
  const osmLines = allRailwaysData?.lines || [];
  const seenNames = new Set();

  lineNames.forEach((ln, lIdx) => {
    if (!ln || seenNames.has(ln)) return;
    seenNames.add(ln);

    const matchedLineObj =
      osmLines.find((x) => x.n === ln && (!operators.length || operators.includes(x.o))) ||
      osmLines.find((x) => x.n === ln) ||
      { n: ln, o: operators[0] || '鐵道事業者', c: ln.includes('新幹線') ? 'shinkansen' : 'jr', st: 0, km: 0 };

    const profile = getRailLineProfile(matchedLineObj, 'all_railways');
    const ordered = allStationsData ? getOrderedStationsForLine(matchedLineObj, allStationsData) : [];
    const labels = buildLineDirectionLabels({
      lineName: ln,
      routeZh: profile.routeZh,
      orderedStations: ordered,
    });
    const alerts = matchRailAlertsForLine(ln, railAlerts);
    const alertStatus = alerts.some((a) => a.severity === 'suspended')
      ? 'suspended'
      : alerts.length > 0
      ? 'delayed'
      : 'on_time';

    const idxInOrdered = ordered.findIndex(
      (s) => s.name === cleanSt || String(s.name || '').replace(/駅$/, '') === cleanSt
    );
    const isCircle = /山手線|環状/.test(ln);
    const isAtStart = !isCircle && idxInOrdered === 0;
    const isAtEnd = !isCircle && ordered.length >= 2 && idxInOrdered === ordered.length - 1;

    const directions = [];
    if (!isAtEnd) {
      const p1 = 1 + (lIdx * 2) % 6;
      directions.push({
        dirId: 'dirA',
        destination: labels.dirA,
        labelZh: isCircle ? labels.dirA : `往 ${labels.dirA} 方面`,
        labelEn: `For ${labels.dirA}`,
        platform: String(p1),
        departures: generateDirectionDepartures({
          seedKey: `${cleanSt}_${ln}_A`,
          totalMin: jst.totalMin,
          isWeekend,
          profile,
          orderedStations: ordered,
          currentIdx: idxInOrdered,
          direction: 'dirA',
          isCircle,
          destination: labels.dirA,
          platformNum: p1,
          alertStatus,
          limit: limitPerDir,
        }),
      });
    }
    if (!isAtStart) {
      const p2 = 2 + (lIdx * 2) % 6;
      directions.push({
        dirId: 'dirB',
        destination: labels.dirB,
        labelZh: isCircle ? labels.dirB : `往 ${labels.dirB} 方面`,
        labelEn: `For ${labels.dirB}`,
        platform: String(p2),
        departures: generateDirectionDepartures({
          seedKey: `${cleanSt}_${ln}_B`,
          totalMin: jst.totalMin,
          isWeekend,
          profile,
          orderedStations: ordered,
          currentIdx: idxInOrdered,
          direction: 'dirB',
          isCircle,
          destination: labels.dirB,
          platformNum: p2,
          alertStatus,
          limit: limitPerDir,
        }),
      });
    }

    linesOut.push({
      lineName: ln,
      lineObj: matchedLineObj,
      color: matchedLineObj.col || profile.color || '#0b5cab',
      category: matchedLineObj.c || profile.categoryKey,
      operator: matchedLineObj.o || profile.operator,
      profile,
      terminiZh: labels.terminiZh,
      orderedStations: ordered,
      currentIdx: idxInOrdered,
      alerts,
      alertStatus,
      directions,
    });
  });

  return { jst, lines: linesOut };
}

export function buildLinePopupHtml({
  name,
  operator,
  categoryLabel,
  color = '#0b5cab',
  stationCount = 0,
  km = 0,
  profile,
  terminiZh = '',
  alerts = [],
  isZh = true,
}) {
  const hasSuspended = alerts.some((a) => a.severity === 'suspended');
  const hasAlert = alerts.length > 0;
  const statusBadge = hasSuspended
    ? `<span style="background:#fef2f2;color:#dc2626;border:1px solid #fecaca;font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;">⚠ ${isZh ? '停駛/見合' : 'Suspended'}</span>`
    : hasAlert
    ? `<span style="background:#fff7ed;color:#ea580c;border:1px solid #fed7aa;font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;">● ${isZh ? '延誤中' : 'Delayed'}</span>`
    : `<span style="background:#ecfdf5;color:#059669;border:1px solid #a7f3d0;font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;">● ${isZh ? '正常運行' : 'Normal'}</span>`;

  const svcNames = (profile?.services || []).slice(0, 3).map((s) => s.short).join('・');

  return `<div style="min-width:230px;max-width:275px;font-family:Inter,'Noto Sans TC',sans-serif;">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:5px;margin-bottom:4px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:4px;min-width:0;">
        <span style="background:${escHtml(color)};color:#fff;font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;white-space:nowrap;">${escHtml(categoryLabel)}</span>
        <span style="font-size:11px;color:#475569;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(operator)}</span>
      </div>
      ${statusBadge}
    </div>
    <div style="font-size:14px;font-weight:800;color:#0f172a;line-height:1.25;">🚆 ${escHtml(name)}</div>
    ${terminiZh ? `<div style="font-size:11px;color:#334155;font-weight:600;margin-top:2px;">${escHtml(terminiZh)}</div>` : ''}
    <div class="popup-spec-grid">
      ${stationCount > 0 ? `<span class="popup-spec-pill">🚉 ${stationCount}${isZh ? '站' : ' stns'}</span>` : ''}
      ${km > 0 ? `<span class="popup-spec-pill">📏 ${km} km</span>` : ''}
      ${profile?.headwayLabelZh ? `<span class="popup-spec-pill">⏱ ${escHtml(isZh ? profile.headwayLabelZh : profile.headwayLabelEn)}</span>` : ''}
      ${profile?.maxSpeedKmh >= 120 ? `<span class="popup-spec-pill">⚡ ${profile.maxSpeedKmh}km/h</span>` : ''}
    </div>
    <div style="font-size:10.5px;color:#475569;margin-top:5px;line-height:1.45;">
      ${svcNames ? `<div><strong>${isZh ? '車種' : 'Types'}：</strong>${escHtml(svcNames)}</div>` : ''}
      ${profile?.firstTrain ? `<div><strong>${isZh ? '營運' : 'Hours'}：</strong>${escHtml(profile.firstTrain)} – ${escHtml(profile.lastTrain)}</div>` : ''}
    </div>
  </div>`;
}

export function buildStationPopupHtml({
  name,
  nameEn = '',
  operators = [],
  timetable,
  xfer = '',
  isZh = true,
}) {
  const jst = timetable?.jst || getJstNow();
  const lines = timetable?.lines || [];
  const cleanName = String(name || '').endsWith('駅') ? name : `${name}駅`;

  const hasSuspended = lines.some((l) => l.alertStatus === 'suspended');
  const hasDelayed = lines.some((l) => l.alertStatus === 'delayed');
  const statusBadge = hasSuspended
    ? `<span style="background:#fef2f2;color:#dc2626;border:1px solid #fecaca;font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;">⚠ ${isZh ? '部分停駛' : 'Disrupted'}</span>`
    : hasDelayed
    ? `<span style="background:#fff7ed;color:#ea580c;border:1px solid #fed7aa;font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;">● ${isZh ? '延誤影響' : 'Delayed'}</span>`
    : `<span style="background:#ecfdf5;color:#059669;border:1px solid #a7f3d0;font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;">● ${isZh ? '正常運行' : 'Normal'}</span>`;

  const pills = lines
    .slice(0, 5)
    .map(
      (ln) =>
        `<span style="background:${escHtml(ln.color)};color:#fff;font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;">${escHtml(ln.lineName.replace('新幹線', ''))}</span>`
    )
    .join(' ');

  // Collect next 3 imminent departures across served lines/directions
  const imminent = [];
  lines.forEach((ln) => {
    ln.directions.forEach((dir) => {
      const nextDep = dir.departures?.[0];
      if (!nextDep) return;
      imminent.push({
        lineName: ln.lineName.replace('新幹線', ''),
        lineColor: ln.color,
        ...nextDep,
      });
    });
  });
  imminent.sort((a, b) => (a.waitMin ?? 9999) - (b.waitMin ?? 9999));
  const topDeps = imminent.slice(0, 3);

  const ttRowsHtml = topDeps
    .map((dep) => {
      const etaTxt =
        dep.isNextDay
          ? isZh
            ? '明首班'
            : 'Next'
          : dep.waitMin <= 1
          ? isZh
            ? '即將進站'
            : 'Due'
          : `${dep.waitMin}分`;
      return `<div class="popup-tt-row">
        <span class="popup-tt-badge" style="background:${escHtml(dep.serviceColor)};">${escHtml(dep.service)}</span>
        <span class="popup-tt-dest">${escHtml(dep.destination)}</span>
        <span class="popup-tt-time num">${escHtml(dep.timeStr)}</span>
        <span class="popup-tt-eta num">${escHtml(etaTxt)}</span>
      </div>`;
    })
    .join('');

  return `<div style="min-width:235px;max-width:280px;font-family:Inter,'Noto Sans TC',sans-serif;">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
      <div style="font-size:14px;font-weight:800;color:#0f172a;">🚉 ${escHtml(cleanName)}${nameEn ? ` <span style="font-size:11px;font-weight:500;color:#64748b;">${escHtml(nameEn)}</span>` : ''}</div>
      ${statusBadge}
    </div>
    ${pills ? `<div style="display:flex;flex-wrap:wrap;gap:3px;margin:5px 0;">${pills}${lines.length > 5 ? `<span style="font-size:10px;color:#64748b;">+${lines.length - 5}線</span>` : ''}</div>` : ''}
    ${operators.length > 0 ? `<div style="font-size:10.8px;color:#475569;">🏢 ${escHtml(operators.join(' · '))}</div>` : ''}
    ${xfer ? `<div style="font-size:10.8px;color:#334155;margin-top:2px;">🔄 ${escHtml(xfer)}</div>` : ''}
    ${
      topDeps.length > 0
        ? `<div class="popup-tt-box">
            <div class="popup-tt-hdr">
              <span>🕐 ${isZh ? '即時發車預告' : 'Next Departures'}</span>
              <span class="num">JST ${escHtml(jst.timeStr)}</span>
            </div>
            ${ttRowsHtml}
          </div>`
        : ''
    }
  </div>`;
}
