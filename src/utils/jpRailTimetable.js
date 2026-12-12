import {
  ALL_SHINKANSEN_LINES,
  SHINKANSEN_LINE_BY_CODE,
  SHINKANSEN_STATIONS,
  SHINKANSEN_STATION_LIST,
  URBAN_RAIL_LINES,
  getShinkansenSegmentInfo,
} from '../data/shinkansenData';
import { JP_LIMITED_EXPRESS } from '../data/jpExtendedData';
import {
  LIMITED_EXPRESS_STOPS,
  URBAN_RAIL_BRANCHES,
  URBAN_RAIL_STOPS,
} from '../data/curatedRailStops';
import { normalizeLang, tr } from './i18n';
import { normalizeJpSearch } from './jpSearch';
import { haversineKm } from './metrics';

function normStationCmp(name) {
  const s = String(name || '').replace(/[（(][^（）()]*[）)]/g, '').trim();
  return normalizeJpSearch(s, { stripStationSuffix: true }).replace(/[ゕゖ]/g, (ch) => (ch === 'ゕ' ? 'か' : 'け'));
}

const URBAN_BY_CODE = Object.fromEntries(URBAN_RAIL_LINES.map((u) => [u.code, u]));
const LIMEXP_BY_ID = Object.fromEntries(JP_LIMITED_EXPRESS.map((lx) => [lx.id, lx]));

const CAT_FALLBACK_COLORS = {
  shinkansen: '#0066cc',
  jr: '#15803d',
  metro: '#2563eb',
  private: '#ea580c',
  third_sector: '#7c3aed',
  lrt_tram: '#ec4899',
  cable_ropeway: '#d97706',
  mono_other: '#0891b2',
};

const OFFICIAL_LINE_COLORS = [
  [/東海道新幹線/, '#0066cc'],
  [/山陽新幹線/, '#0284c7'],
  [/九州新幹線/, '#dc2626'],
  [/西九州新幹線/, '#e11d48'],
  [/東北新幹線/, '#16a34a'],
  [/北海道新幹線/, '#22c55e'],
  [/上越新幹線/, '#ea580c'],
  [/北陸新幹線/, '#7c3aed'],
  [/山形新幹線/, '#d97706'],
  [/秋田新幹線/, '#db2777'],
  [/成田エクスプレス|N'EX/, '#dc2626'],
  [/京成成田空港線|スカイライナー|成田スカイアクセス/, '#005aaa'],
  [/関西空港線|はるか/, '#0284c7'],
  [/南海.*空港|ラピート/, '#1d4ed8'],
  [/京浜急行|京急/, '#e60012'],
  [/仙台空港/, '#0284c7'],
  [/宮崎空港/, '#f97316'],
  [/山手線/, '#80c241'],
  [/京浜東北|根岸線/, '#00b2e5'],
  [/中央緩行|中央・総武|総武緩行|総武線各駅/, '#ffd400'],
  [/中央本線|中央線|中央特快/, '#f15a22'],
  [/総武本線|総武快速|横須賀線/, '#0067c0'],
  [/高崎線|宇都宮線|東海道本線|湘南電車/, '#f68b1e'],
  [/湘南新宿/, '#e21f26'],
  [/埼京線|川越線/, '#00ac9a'],
  [/京葉線/, '#c9252f'],
  [/常磐線/, '#00b261'],
  [/横浜線/, '#7fc342'],
  [/南武線/, '#ffd400'],
  [/武蔵野線/, '#f15a22'],
  [/銀座線/, '#ff9500'],
  [/丸ノ内線/, '#f62e36'],
  [/日比谷線/, '#9ca3af'],
  [/東京メトロ東西線|^東西線/, '#009bbf'],
  [/千代田線/, '#00bb85'],
  [/有楽町線/, '#c1a470'],
  [/半蔵門線/, '#8f76d6'],
  [/東京メトロ南北線/, '#00ac9b'],
  [/副都心線/, '#9c5e31'],
  [/浅草線/, '#e85298'],
  [/三田線/, '#0079c2'],
  [/都営.*新宿線/, '#6cbb5a'],
  [/大江戸線/, '#b6007a'],
  [/東横線/, '#da0442'],
  [/田園都市線/, '#20a288'],
  [/小田原線|小田急/, '#0d82c7'],
  [/京王線|京王新線/, '#dd0077'],
  [/井の頭線/, '#1d4ed8'],
  [/大阪環状線/, '#e60012'],
  [/御堂筋線/, '#e5171f'],
  [/谷町線/, '#522886'],
  [/四つ橋線/, '#0078ba'],
  [/中央線.*Osaka|Osaka.*中央線/, '#019a66'],
  [/烏丸線/, '#3cb371'],
  [/地下鉄空港線|福岡.*空港線/, '#ff4500'],
  [/七隈線/, '#008000'],
  [/鹿児島本線/, '#ee3d49'],
  [/上越線/, '#00a7e3'],
  [/信越本線/, '#7cb342'],
  [/名鉄名古屋|名古屋本線/, '#d12027'],
  [/あおなみ線|西名古屋港線/, '#1d4ed8'],
  [/仙石線/, '#00aaee'],
  [/仙山線/, '#008c45'],
];

export function getContrastTextColor(hex) {
  const m = String(hex || '').trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return '#ffffff';
  let raw = m[1];
  if (raw.length === 3) {
    raw = raw[0] + raw[0] + raw[1] + raw[1] + raw[2] + raw[2];
  }
  const r = parseInt(raw.slice(0, 2), 16);
  const g = parseInt(raw.slice(2, 4), 16);
  const b = parseInt(raw.slice(4, 6), 16);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return lum > 162 ? '#0f172a' : '#ffffff';
}

const LRT_MONO_OFFICIAL_COLORS = [
  [/札幌市電|市電.*一条|山鼻線|山鼻西線|都心線/, '#16a34a'],
  [/函館市電|大森線|宝来・谷地頭|湯の川線/, '#dc2626'],
  [/都電荒川線|さくらトラム|荒川線/, '#e11d48'],
  [/世田谷線/, '#f59e0b'],
  [/江ノ島電鉄|江ノ電/, '#059669'],
  [/宇都宮.*ライトレール|芳賀・宇都宮|ライトライン/, '#eab308'],
  [/富山港線|富山市内軌道線|富山都心線/, '#0284c7'],
  [/広島電鉄|宇品線|宮島線|江波線|横川線|白島線|皆実線/, '#16a34a'],
  [/長崎電軌|長崎電気軌道|大浦支線|桜町支線|蛍茶屋支線|赤迫支線/, '#0284c7'],
  [/熊本市電|上熊本線|健軍線|水前寺線|田崎線/, '#0d9488'],
  [/鹿児島市電|第一期線|第二期線|谷山線/, '#ea580c'],
  [/嵐電|嵐山本線|北野線|京福電気鉄道/, '#7e22ce'],
  [/阪堺|上町線|阪堺線/, '#ea580c'],
  [/とさでん|伊野線|後免線|桟橋線/, '#d97706'],
  [/岡山電軌|岡山電気軌道|東山本線|清輝橋線/, '#2563eb'],
  [/伊予鉄市電|伊予鉄道.*(?:城北|城南|本町|大手町|花園)/, '#ea580c'],
  [/ゆりかもめ|東京臨海新交通/, '#0284c7'],
  [/東京モノレール/, '#004098'],
  [/多摩都市モノレール/, '#ea580c'],
  [/湘南モノレール/, '#dc2626'],
  [/千葉都市モノレール/, '#0068b7'],
  [/大阪モノレール/, '#1d4ed8'],
  [/北九州モノレール|北九州高速鉄道|小倉線/, '#0891b2'],
  [/ゆいレール|沖縄都市モノレール/, '#dc2626'],
  [/ポートライナー|ポートアイランド線/, '#16a34a'],
  [/六甲ライナー|六甲アイランド線/, '#059669'],
  [/ニュートラム|南港ポートタウン線/, '#0284c7'],
  [/日暮里・舎人ライナー/, '#db2777'],
  [/シーサイドライン|金沢シーサイドライン/, '#0284c7'],
  [/東部丘陵線|リニモ/, '#2563eb'],
  [/広島新交通|アストラム/, '#ca8a04'],
];

export function resolveOfficialLineColor(lineName, osmColor, category = 'private', shkCode = '') {
  if (shkCode && SHINKANSEN_LINE_BY_CODE[shkCode]?.color) {
    return SHINKANSEN_LINE_BY_CODE[shkCode].color;
  }
  const nm = String(lineName || '');
  for (const [rx, col] of LRT_MONO_OFFICIAL_COLORS) {
    if (rx.test(nm)) return col;
  }
  for (const [rx, col] of OFFICIAL_LINE_COLORS) {
    if (rx.test(nm)) return col;
  }
  const c = String(osmColor || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(c) && !/^#(a8a39d|999999|808080|666666|64748b|000000)$/i.test(c)) {
    return c;
  }
  return CAT_FALLBACK_COLORS[category] || '#0b5cab';
}

const SHK_TRAIN_NUM_BASES = {
  のぞみ: 1,
  ひかり: 501,
  こだま: 701,
  みずほ: 601,
  さくら: 541,
  つばめ: 301,
  かもめ: 1,
  はやぶさ: 1,
  はやて: 91,
  やまびこ: 121,
  なすの: 251,
  とき: 301,
  たにがわ: 401,
  かがやき: 501,
  はくたか: 551,
  あさま: 601,
  つるぎ: 1,
  つばさ: 121,
  こまち: 1,
  レールスター: 591,
  キティ: 842,
};

export function generateTrainNumber({
  lineName = '',
  category = 'jr',
  serviceShort = '',
  direction = 'down',
  depMin = 540,
  slotIdx = 0,
}) {
  const isDown = direction === 'down' || direction === 'dirA';
  const wrapMin = ((Math.round(depMin) % 1440) + 1440) % 1440;
  const hh = Math.floor(wrapMin / 60);

  if (category === 'shinkansen') {
    const rawSvc = String(serviceShort || '').trim();
    if (/キティ/.test(rawSvc)) {
      return isDown ? '841号' : '842号';
    }
    if (/レール/.test(rawSvc)) {
      let num = 591 + (hh % 4) * 2 + slotIdx * 2;
      if ((num % 2 === 1) !== isDown) num += 1;
      return `${num}号`;
    }
    const isExtra = rawSvc.endsWith('臨');
    const cleanSvc = rawSvc.startsWith('はや')
      ? 'はやぶさ'
      : rawSvc.startsWith('やま')
      ? 'やまびこ'
      : rawSvc.replace(/[（(].*$/, '').replace(/臨$/, '').trim();
    const base = isExtra ? (cleanSvc === 'かがやき' ? 521 : 201) : (SHK_TRAIN_NUM_BASES[cleanSvc] ?? 1);
    let num = base + Math.max(0, hh - 6) * 2 + slotIdx * 2;
    if ((num % 2 === 1) !== isDown) num += 1;
    return `${num}号`;
  }

  if (category === 'cable_ropeway') {
    const tripNo = Math.max(1, Math.round((wrapMin - 500) / 15) * 2 + (isDown ? 1 : 2));
    return `第${tripNo}便`;
  }

  if (/特急|踊り子|サフィール|あずさ|かいじ|富士回遊|ひたち|ときわ|はるか|しらゆき|ロマンスカー|ライナー|スカイライナー|ミュースカイ|ラピート|特別特急|観光特急|N'EX|成田エクスプレス|エアポート|サンダーバード|くろしお|やくも|北斗|ソニック|ゆふいん|にちりん|ひゅうが/.test(serviceShort)) {
    let num = 1 + Math.max(0, hh - 6) * 2 + slotIdx * 2;
    if ((num % 2 === 1) !== isDown) num += 1;
    return `${num}号`;
  }

  const mmPart = 10 + ((slotIdx * 4 + (wrapMin % 10) * 2 + (isDown ? 1 : 2)) % 88);
  const adjustedMm = (mmPart % 2 === 1) === isDown ? mmPart : mmPart + 1;
  const twoMm = String(adjustedMm).padStart(2, '0');

  if (category === 'jr') {
    const nm = String(lineName);
    const suffix = /山手/.test(nm)
      ? 'G'
      : /中央/.test(nm)
      ? 'T'
      : /湘南新宿|宇都宮|高崎|東海道/.test(nm)
      ? 'E'
      : /京浜東北|根岸/.test(nm)
      ? 'A'
      : 'M';
    return `${hh}${twoMm}${suffix}`;
  }

  if (category === 'metro') {
    return `${isDown ? 'A' : 'B'}${hh}${twoMm}`;
  }

  return `${String(hh).padStart(2, '0')}${twoMm}`;
}

export const SHINKANSEN_FULL_CORRIDORS = {
  TOKAIDO: [...(SHINKANSEN_LINE_BY_CODE.TOKAIDO?.stationIds || [])],
  SANYO: [...(SHINKANSEN_LINE_BY_CODE.SANYO?.stationIds || [])],
  KYUSHU: [...(SHINKANSEN_LINE_BY_CODE.KYUSHU?.stationIds || [])],
  NISHIKYUSHU: [...(SHINKANSEN_LINE_BY_CODE.NISHIKYUSHU?.stationIds || [])],
  TOHOKU: [...(SHINKANSEN_LINE_BY_CODE.TOHOKU?.stationIds || [])],
  HOKKAIDO: [
    ...(SHINKANSEN_LINE_BY_CODE.TOHOKU?.stationIds || []).slice(0, -1),
    ...(SHINKANSEN_LINE_BY_CODE.HOKKAIDO?.stationIds || []),
  ],
  JOETSU: ['TOKYO', 'UENO', 'OMIYA', ...(SHINKANSEN_LINE_BY_CODE.JOETSU?.stationIds || []).slice(1)],
  HOKURIKU: ['TOKYO', 'UENO', 'OMIYA', 'KUMAGAYA', 'HONJOWASEDA', ...(SHINKANSEN_LINE_BY_CODE.HOKURIKU?.stationIds || [])],
  YAMAGATA: [
    ...(SHINKANSEN_LINE_BY_CODE.TOHOKU?.stationIds || []).slice(0, 8),
    ...(SHINKANSEN_LINE_BY_CODE.YAMAGATA?.stationIds || []),
  ],
  AKITA: [
    ...(SHINKANSEN_LINE_BY_CODE.TOHOKU?.stationIds || []).slice(0, 17),
    ...(SHINKANSEN_LINE_BY_CODE.AKITA?.stationIds || []),
  ],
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

export const SHINKANSEN_SERVICE_RULES = {
  TOKAIDO: [
    { name: 'のぞみ Nozomi', short: 'のぞみ', color: '#0066cc', tier: 'express', stopIds: ['TOKYO', 'SHINAGAWA', 'SHINYOKOHAMA', 'NAGOYA', 'KYOTO', 'SHINOSAKA'], terminiDown: ['SHINOSAKA', 'NAGOYA', { throughName: '博多 (山陽直通)', tag: '直通', kind: 'through' }, { throughName: '広島 (山陽直通)', tag: '直通', kind: 'through' }], terminiUp: ['TOKYO'] },
    { name: 'ひかり Hikari', short: 'ひかり', color: '#0284c7', tier: 'rapid', stopIds: ['TOKYO', 'SHINAGAWA', 'SHINYOKOHAMA', 'MISHIMA', 'SHIZUOKA', 'HAMAMATSU', 'NAGOYA', 'KYOTO', 'SHINOSAKA'], terminiDown: ['SHINOSAKA', 'NAGOYA', { throughName: '岡山 (山陽直通)', tag: '直通', kind: 'through' }], terminiUp: ['TOKYO'] },
    { name: 'ひかり (小田原・米原停車)', short: 'ひかり', color: '#0284c7', tier: 'rapid', stopIds: ['TOKYO', 'SHINAGAWA', 'SHINYOKOHAMA', 'ODAWARA', 'ATAMI', 'TOYOHASHI', 'NAGOYA', 'GIFUHASHIMA', 'MAIBARA', 'KYOTO', 'SHINOSAKA'], terminiDown: ['SHINOSAKA', { throughName: '岡山 (山陽直通)', tag: '直通', kind: 'through' }], terminiUp: ['TOKYO'] },
    { name: 'のぞみ (臨時)', short: 'のぞみ臨', color: '#1d4ed8', tier: 'express', isSpecial: true, specialTag: '臨時', specialKind: 'extra', stopIds: ['TOKYO', 'SHINAGAWA', 'SHINYOKOHAMA', 'NAGOYA', 'KYOTO', 'SHINOSAKA'], terminiDown: ['SHINOSAKA', 'NAGOYA'], terminiUp: ['TOKYO'] },
    { name: 'こだま Kodama', short: 'こだま', color: '#0ea5e9', tier: 'local', stopIds: 'ALL', terminiDown: ['SHIZUOKA', 'HAMAMATSU', 'NAGOYA', 'SHINOSAKA'], terminiUp: ['SHIZUOKA', 'NAGOYA', 'TOKYO'] },
  ],
  SANYO: [
    { name: 'のぞみ / みずほ', short: 'のぞみ', color: '#0284c7', tier: 'express', stopIds: ['SHINOSAKA', 'SHINKOBE', 'OKAYAMA', 'HIROSHIMA', 'KOKURA', 'HAKATA'], terminiDown: ['HAKATA', 'HIROSHIMA'], terminiUp: ['SHINOSAKA', { throughName: '東京 (東海道直通)', tag: '直通', kind: 'through' }] },
    { name: 'のぞみ (姫路・福山・新山口)', short: 'のぞみ', color: '#0284c7', tier: 'express', stopIds: ['SHINOSAKA', 'SHINKOBE', 'HIMEJI', 'OKAYAMA', 'FUKUYAMA', 'HIROSHIMA', 'TOKUYAMA', 'SHINYAMAGUCHI', 'KOKURA', 'HAKATA'], terminiDown: ['HAKATA', 'HIROSHIMA'], terminiUp: ['SHINOSAKA', { throughName: '東京 (東海道直通)', tag: '直通', kind: 'through' }] },
    { name: 'さくら Sakura', short: 'さくら', color: '#db2777', tier: 'rapid', stopIds: ['SHINOSAKA', 'SHINKOBE', 'HIMEJI', 'OKAYAMA', 'FUKUYAMA', 'HIROSHIMA', 'SHINYAMAGUCHI', 'KOKURA', 'HAKATA'], terminiDown: ['HAKATA', { throughName: '鹿児島中央 (九州直通)', tag: '直通', kind: 'through' }, { throughName: '熊本 (九州直通)', tag: '直通', kind: 'through' }], terminiUp: ['SHINOSAKA'] },
    { name: 'ひかりレールスター', short: 'レール★', color: '#0369a1', tier: 'rapid', isSpecial: true, specialTag: '特別', specialKind: 'special', stopIds: ['SHINOSAKA', 'SHINKOBE', 'HIMEJI', 'OKAYAMA', 'FUKUYAMA', 'HIROSHIMA', 'TOKUYAMA', 'SHINYAMAGUCHI', 'SHINSHIMONOSEKI', 'KOKURA', 'HAKATA'], terminiDown: ['HAKATA', 'HIROSHIMA'], terminiUp: ['OKAYAMA', 'SHINOSAKA'] },
    { name: 'ハローキティ新幹線', short: 'キティ', color: '#ec4899', tier: 'local', isSpecial: true, specialTag: '観光', specialKind: 'tourist', stopIds: 'ALL', terminiDown: ['HAKATA'], terminiUp: ['SHINOSAKA'] },
    { name: 'こだま Kodama', short: 'こだま', color: '#0ea5e9', tier: 'local', stopIds: 'ALL', terminiDown: ['OKAYAMA', 'HIROSHIMA', 'HAKATA'], terminiUp: ['HIROSHIMA', 'OKAYAMA', 'SHINOSAKA'] },
  ],
  KYUSHU: [
    { name: 'みずほ Mizuho', short: 'みずほ', color: '#b91c1c', tier: 'express', stopIds: ['HAKATA', 'KUMAMOTO', 'KAGOSHIMACHUO'], terminiDown: ['KAGOSHIMACHUO', 'KUMAMOTO'], terminiUp: ['HAKATA', { throughName: '新大阪 (山陽直通)', tag: '直通', kind: 'through' }] },
    { name: 'みずほ (臨時)', short: 'みずほ臨', color: '#991b1b', tier: 'express', isSpecial: true, specialTag: '臨時', specialKind: 'extra', stopIds: ['HAKATA', 'KUMAMOTO', 'KAGOSHIMACHUO'], terminiDown: ['KAGOSHIMACHUO'], terminiUp: ['HAKATA', { throughName: '新大阪 (山陽直通)', tag: '直通', kind: 'through' }] },
    { name: 'さくら Sakura', short: 'さくら', color: '#dc2626', tier: 'rapid', stopIds: ['HAKATA', 'SHINTOSU', 'KURUME', 'KUMAMOTO', 'SHINYATSUSHIRO', 'SENDAI_KYUSHU', 'KAGOSHIMACHUO'], terminiDown: ['KAGOSHIMACHUO', 'KUMAMOTO'], terminiUp: ['HAKATA', { throughName: '新大阪 (山陽直通)', tag: '直通', kind: 'through' }] },
    { name: 'さくら (各停系)', short: 'さくら', color: '#dc2626', tier: 'rapid', stopIds: 'ALL', terminiDown: ['KAGOSHIMACHUO', 'KUMAMOTO'], terminiUp: ['HAKATA', { throughName: '新大阪 (山陽直通)', tag: '直通', kind: 'through' }] },
    { name: 'つばめ Tsubame', short: 'つばめ', color: '#ea580c', tier: 'local', stopIds: 'ALL', terminiDown: ['KUMAMOTO', 'KAGOSHIMACHUO'], terminiUp: ['KUMAMOTO', 'HAKATA'] },
  ],
  NISHIKYUSHU: [
    { name: 'かもめ (速達)', short: 'かもめ', color: '#e11d48', tier: 'express', stopIds: ['TAKEOONSEN', 'ISAHAYA', 'NAGASAKI'], terminiDown: ['NAGASAKI'], terminiUp: ['TAKEOONSEN'] },
    { name: 'かもめ Kamome', short: 'かもめ', color: '#e11d48', tier: 'local', stopIds: 'ALL', terminiDown: ['NAGASAKI'], terminiUp: ['TAKEOONSEN'] },
  ],
  TOHOKU: [
    { name: 'はやぶさ Hayabusa', short: 'はやぶさ', color: '#16a34a', tier: 'express', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'SENDAI', 'MORIOKA', 'HACHINOHE', 'SHINAOMORI'], terminiDown: ['SHINAOMORI', 'SENDAI', 'MORIOKA', { throughName: '新函館北斗 (北海道直通)', tag: '直通', kind: 'through' }], terminiUp: ['TOKYO'] },
    { name: 'はやぶさ (盛岡以北各停)', short: 'はやぶさ', color: '#16a34a', tier: 'express', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'SENDAI', 'MORIOKA', 'IWATENUMAKUNAI', 'NINOHE', 'HACHINOHE', 'SHICHINOHE_TOWADA', 'SHINAOMORI'], terminiDown: ['SHINAOMORI', { throughName: '新函館北斗 (北海道直通)', tag: '直通', kind: 'through' }], terminiUp: ['TOKYO'] },
    { name: 'はやぶさ・こまち (併結)', short: 'はや・こま', color: '#db2777', tier: 'express', isSpecial: true, specialTag: '連結', specialKind: 'coupled', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'SENDAI', 'MORIOKA', 'HACHINOHE', 'SHINAOMORI'], terminiDown: ['MORIOKA', 'SHINAOMORI', { throughName: '秋田・新函館北斗', tag: '連結', kind: 'coupled' }], terminiUp: ['TOKYO'] },
    { name: 'はやぶさ (臨時)', short: 'はやぶさ臨', color: '#15803d', tier: 'express', isSpecial: true, specialTag: '臨時', specialKind: 'extra', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'SENDAI', 'MORIOKA', 'HACHINOHE', 'SHINAOMORI'], terminiDown: ['SENDAI', 'MORIOKA', 'SHINAOMORI'], terminiUp: ['TOKYO'] },
    { name: 'やまびこ・つばさ (併結)', short: 'やま・つば', color: '#f97316', tier: 'rapid', isSpecial: true, specialTag: '連結', specialKind: 'coupled', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'UTSUNOMIYA', 'KORIYAMA', 'FUKUSHIMA', 'SHIROISHIZAO', 'SENDAI'], terminiDown: ['SENDAI', { throughName: '新庄・山形 (連結)', tag: '連結', kind: 'coupled' }], terminiUp: ['TOKYO'] },
    { name: 'やまびこ Yamabiko', short: 'やまびこ', color: '#0d9488', tier: 'rapid', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'OYAMA', 'UTSUNOMIYA', 'NASUSHIOBARA', 'SHINSHIRAKAWA', 'KORIYAMA', 'FUKUSHIMA', 'SHIROISHIZAO', 'SENDAI', 'FURUKAWA', 'KURIKOMAKOGEN', 'ICHINOSEKI', 'MIZUSAWAESASHI', 'KITAKAMI', 'SHINHANAMAKI', 'MORIOKA'], terminiDown: ['SENDAI', 'MORIOKA'], terminiUp: ['TOKYO'] },
    { name: 'なすの Nasuno', short: 'なすの', color: '#65a30d', tier: 'local', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'OYAMA', 'UTSUNOMIYA', 'NASUSHIOBARA', 'SHINSHIRAKAWA', 'KORIYAMA'], terminiDown: ['KORIYAMA', 'NASUSHIOBARA', 'UTSUNOMIYA'], terminiUp: ['TOKYO'] },
  ],
  HOKKAIDO: [
    { name: 'はやぶさ Hayabusa', short: 'はやぶさ', color: '#16a34a', tier: 'express', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'SENDAI', 'MORIOKA', 'HACHINOHE', 'SHINAOMORI', 'KIKONAI', 'SHINHAKODATEHOKUTO'], terminiDown: ['SHINHAKODATEHOKUTO'], terminiUp: [{ throughName: '東京 (東北直通)', tag: '直通', kind: 'through' }] },
    { name: 'はやぶさ (奥津軽・木古内停車)', short: 'はやぶさ', color: '#16a34a', tier: 'express', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'SENDAI', 'MORIOKA', 'IWATENUMAKUNAI', 'NINOHE', 'HACHINOHE', 'SHICHINOHE_TOWADA', 'SHINAOMORI', 'OKUTSUGARUIMABETSU', 'KIKONAI', 'SHINHAKODATEHOKUTO'], terminiDown: ['SHINHAKODATEHOKUTO'], terminiUp: [{ throughName: '東京 (東北直通)', tag: '直通', kind: 'through' }] },
    { name: 'はやて Hayate', short: 'はやて', color: '#22c55e', tier: 'local', stopIds: ['MORIOKA', 'HACHINOHE', 'SHINAOMORI', 'OKUTSUGARUIMABETSU', 'KIKONAI', 'SHINHAKODATEHOKUTO'], terminiDown: ['SHINHAKODATEHOKUTO'], terminiUp: ['MORIOKA'] },
  ],
  JOETSU: [
    { name: 'とき Toki', short: 'とき', color: '#ea580c', tier: 'express', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'TAKASAKI', 'ECHIGOYUZAWA', 'NAGAOKA', 'TSUBAMESANJO', 'NIIGATA'], terminiDown: ['NIIGATA', 'ECHIGOYUZAWA', 'NAGAOKA'], terminiUp: ['TOKYO', 'TAKASAKI'] },
    { name: 'とき (臨時)', short: 'とき臨', color: '#c2410c', tier: 'express', isSpecial: true, specialTag: '臨時', specialKind: 'extra', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'TAKASAKI', 'ECHIGOYUZAWA', 'NAGAOKA', 'TSUBAMESANJO', 'NIIGATA'], terminiDown: ['NIIGATA', 'ECHIGOYUZAWA'], terminiUp: ['TOKYO'] },
    { name: 'たにがわ Tanigawa', short: 'たにがわ', color: '#f59e0b', tier: 'local', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'KUMAGAYA', 'HONJOWASEDA', 'TAKASAKI', 'JOMOKOGEN', 'ECHIGOYUZAWA'], terminiDown: ['ECHIGOYUZAWA', 'TAKASAKI'], terminiUp: ['TOKYO'] },
    { name: 'とき (各停)', short: 'とき', color: '#ea580c', tier: 'rapid', stopIds: 'ALL', terminiDown: ['NIIGATA', 'ECHIGOYUZAWA'], terminiUp: ['TOKYO'] },
  ],
  HOKURIKU: [
    { name: 'かがやき Kagayaki', short: 'かがやき', color: '#7c3aed', tier: 'express', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'NAGANO', 'TOYAMA', 'KANAZAWA', 'FUKUI', 'TSURUGA'], terminiDown: ['TSURUGA', 'KANAZAWA'], terminiUp: ['TOKYO'] },
    { name: 'かがやき (臨時)', short: 'かがやき臨', color: '#6d28d9', tier: 'express', isSpecial: true, specialTag: '臨時', specialKind: 'extra', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'NAGANO', 'TOYAMA', 'KANAZAWA', 'FUKUI', 'TSURUGA'], terminiDown: ['KANAZAWA', 'TSURUGA'], terminiUp: ['TOKYO'] },
    { name: 'はくたか Hakutaka', short: 'はくたか', color: '#6366f1', tier: 'rapid', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'TAKASAKI', 'KARUIZAWA', 'SAKUDARIA', 'UEDA', 'NAGANO', 'IIYAMA', 'JOETSUMYOKO', 'ITOIGAWA', 'KUROBEUNAZUKI', 'TOYAMA', 'SHINTAKAOKA', 'KANAZAWA', 'KOMATSU', 'KAGAONSEN', 'AWARAONSEN', 'FUKUI', 'ECHIZENTAKEFU', 'TSURUGA'], terminiDown: ['TSURUGA', 'KANAZAWA', 'TOYAMA'], terminiUp: ['TOKYO', 'NAGANO'] },
    { name: 'あさま Asama', short: 'あさま', color: '#0284c7', tier: 'local', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'KUMAGAYA', 'HONJOWASEDA', 'TAKASAKI', 'ANNAKAHARUNA', 'KARUIZAWA', 'SAKUDARIA', 'UEDA', 'NAGANO'], terminiDown: ['NAGANO', 'KARUIZAWA'], terminiUp: ['TOKYO'] },
    { name: 'つるぎ Tsurugi', short: 'つるぎ', color: '#0ea5e9', tier: 'local', stopIds: ['TOYAMA', 'SHINTAKAOKA', 'KANAZAWA', 'KOMATSU', 'KAGAONSEN', 'AWARAONSEN', 'FUKUI', 'ECHIZENTAKEFU', 'TSURUGA'], terminiDown: ['TSURUGA', 'KANAZAWA'], terminiUp: ['TOYAMA', 'KANAZAWA'] },
  ],
  YAMAGATA: [
    { name: 'つばさ Tsubasa', short: 'つばさ', color: '#f97316', tier: 'rapid', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'UTSUNOMIYA', 'KORIYAMA', 'FUKUSHIMA', 'YONEZAWA', 'TAKAHATA', 'AKAYU', 'KAMINOYAMAONSEN', 'YAMAGATA', 'TENDO', 'SAKURANBOHIGASHINE', 'MURAYAMA', 'OISHIDA', 'SHINJO'], terminiDown: ['SHINJO', 'YAMAGATA'], terminiUp: [{ throughName: '東京 (東北直通)', tag: '連結', kind: 'coupled' }] },
    { name: 'つばさ (臨時)', short: 'つばさ臨', color: '#ea580c', tier: 'express', isSpecial: true, specialTag: '臨時', specialKind: 'extra', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'UTSUNOMIYA', 'KORIYAMA', 'FUKUSHIMA', 'YONEZAWA', 'TAKAHATA', 'AKAYU', 'KAMINOYAMAONSEN', 'YAMAGATA', 'TENDO', 'SAKURANBOHIGASHINE', 'MURAYAMA', 'OISHIDA', 'SHINJO'], terminiDown: ['YAMAGATA', 'SHINJO'], terminiUp: [{ throughName: '東京 (東北直通)', tag: '直通', kind: 'through' }] },
  ],
  AKITA: [
    { name: 'こまち Komachi', short: 'こまち', color: '#ec4899', tier: 'rapid', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'SENDAI', 'MORIOKA', 'SHIZUKUISHI', 'TAZAWAKO', 'KAKUNODATE', 'OMAGARI', 'AKITA'], terminiDown: ['AKITA'], terminiUp: [{ throughName: '東京 (はやぶさ連結)', tag: '連結', kind: 'coupled' }] },
    { name: 'こまち (臨時)', short: 'こまち臨', color: '#db2777', tier: 'express', isSpecial: true, specialTag: '臨時', specialKind: 'extra', stopIds: ['TOKYO', 'UENO', 'OMIYA', 'SENDAI', 'MORIOKA', 'TAZAWAKO', 'KAKUNODATE', 'OMAGARI', 'AKITA'], terminiDown: ['AKITA'], terminiUp: [{ throughName: '東京 (東北直通)', tag: '直通', kind: 'through' }] },
  ],
};

function stationStopsOnShinkansen(code, sid) {
  if (!code || !sid || !SHINKANSEN_FULL_CORRIDORS[code]?.includes(sid)) return false;
  const rules = SHINKANSEN_SERVICE_RULES[code] || [];
  return rules.some((r) => r.stopIds === 'ALL' || (Array.isArray(r.stopIds) && r.stopIds.includes(sid)));
}

function normAirportStop(s) {
  return normStationCmp(String(s || '').replace(/^モノレール/, '').trim());
}

function matchCuratedStopIdx(stops, cleanSt, lat, lng) {
  if (!Array.isArray(stops) || !stops.length) return -1;
  const target = normAirportStop(cleanSt);
  if (target) {
    for (let i = 0; i < stops.length; i++) {
      const st = stops[i];
      if (normAirportStop(st.name) === target) {
        if (Number.isFinite(lat) && Number.isFinite(lng) && Number.isFinite(st.lat) && Number.isFinite(st.lng)) {
          if (haversineKm([lat, lng], [st.lat, st.lng]) <= 0.65) return i;
        } else {
          return i;
        }
      }
    }
  } else if (Number.isFinite(lat) && Number.isFinite(lng)) {
    let bestIdx = -1;
    let bestKm = 0.15;
    for (let i = 0; i < stops.length; i++) {
      const st = stops[i];
      if (!Number.isFinite(st.lat) || !Number.isFinite(st.lng)) continue;
      const d = haversineKm([lat, lng], [st.lat, st.lng]);
      if (d <= bestKm) {
        bestKm = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }
  return -1;
}

function filterCuratedServices(services, orderedStations, curIdx, direction) {
  if (!Array.isArray(services) || !services.length) return [];
  if (!Array.isArray(orderedStations) || curIdx < 0 || curIdx >= orderedStations.length) return services;
  const isRev = direction === 'up' || direction === 'dirB';
  const curSt = orderedStations[curIdx];
  const matched = services.filter((svc) => {
    if (svc.stopIds === 'ALL' || !Array.isArray(svc.stopIds)) {
      return isRev ? curIdx > 0 : curIdx < orderedStations.length - 1;
    }
    const set = new Set(svc.stopIds);
    if (!set.has(curSt.id)) return false;
    if (isRev) {
      for (let i = curIdx - 1; i >= 0; i--) {
        if (set.has(orderedStations[i].id)) return true;
      }
      return false;
    }
    for (let i = curIdx + 1; i < orderedStations.length; i++) {
      if (set.has(orderedStations[i].id)) return true;
    }
    return false;
  });
  return matched;
}

const NEX_YOK_CORE_IDS = ['nx_ofn', 'nx_tot', 'nx_yok', 'nx_mkg', 'nx_shg', 'nx_tok', 'nx_nrt2', 'nx_nrt1'];
const NEX_YOK_ALL_IDS = ['nx_ofn', 'nx_tot', 'nx_yok', 'nx_mkg', 'nx_shg', 'nx_tok', 'nx_chb', 'nx_ytk', 'nx_sak', 'nx_nar', 'nx_nrt2', 'nx_nrt1'];
const NEX_SHJ_CORE_IDS = ['nx_shj', 'nx_shb', 'nx_shg', 'nx_tok', 'nx_nrt2', 'nx_nrt1'];
const NEX_SHJ_ALL_IDS = ['nx_shj', 'nx_shb', 'nx_shg', 'nx_tok', 'nx_chb', 'nx_ytk', 'nx_sak', 'nx_nar', 'nx_nrt2', 'nx_nrt1'];

const CURATED_URBAN_RULES = {
  NARITA_EXP: {
    autoMatch: true,
    displayName: "成田エクスプレス (N'EX)",
    operator: 'JR 東日本',
    categoryKey: 'jr',
    color: '#dc2626',
    firstTrain: '06:00',
    lastTrain: '21:44',
    headwayPeakMin: 30,
    headwayOffMin: 30,
    maxSpeedKmh: 130,
    supersedesOsmNames: [],
    servicesYokohama: [
      {
        name: "成田エクスプレス (N'EX)",
        short: "N'EX",
        color: '#dc2626',
        tier: 'express',
        isSpecial: true,
        specialTag: '特急',
        specialKind: 'special',
        stopIds: NEX_YOK_CORE_IDS,
        terminiDown: ['nx_nrt1'],
        terminiUp: ['nx_ofn', 'nx_yok'],
      },
      {
        name: "成田エクスプレス (N'EX 千葉・四街道・佐倉・成田停車)",
        short: "N'EX",
        color: '#b91c1c',
        tier: 'express',
        isSpecial: true,
        specialTag: '特急',
        specialKind: 'special',
        stopIds: NEX_YOK_ALL_IDS,
        terminiDown: ['nx_nrt1'],
        terminiUp: ['nx_ofn', 'nx_yok'],
      },
    ],
    servicesShinjuku: [
      {
        name: "成田エクスプレス (N'EX 新宿)",
        short: "N'EX",
        color: '#dc2626',
        tier: 'express',
        isSpecial: true,
        specialTag: '特急',
        specialKind: 'special',
        stopIds: NEX_SHJ_CORE_IDS,
        terminiDown: ['nx_nrt1'],
        terminiUp: ['nx_shj'],
      },
      {
        name: "成田エクスプレス (N'EX 新宿・千葉方面停車)",
        short: "N'EX",
        color: '#b91c1c',
        tier: 'express',
        isSpecial: true,
        specialTag: '特急',
        specialKind: 'special',
        stopIds: NEX_SHJ_ALL_IDS,
        terminiDown: ['nx_nrt1'],
        terminiUp: ['nx_shj'],
      },
    ],
  },
  KEISEI_SKYLINER: {
    autoMatch: true,
    displayName: '京成スカイライナー・成田スカイアクセス線',
    resolveDisplayName: (activeSvcs) =>
      activeSvcs.some((s) => s.short === 'スカイライナー')
        ? '京成スカイライナー・成田スカイアクセス線'
        : '成田スカイアクセス線 (アクセス特急)',
    operator: '京成電鉄',
    categoryKey: 'private',
    color: '#005aaa',
    firstTrain: '05:40',
    lastTrain: '23:00',
    headwayPeakMin: 20,
    headwayOffMin: 20,
    maxSpeedKmh: 160,
    supersedesOsmNames: ['京成成田空港線'],
    services: [
      {
        name: 'スカイライナー',
        short: 'スカイライナー',
        color: '#005aaa',
        tier: 'express',
        isSpecial: true,
        specialTag: '特急',
        specialKind: 'special',
        stopIds: ['ks_00', 'ks_01', 'ks_02', 'ks_03'],
        terminiDown: ['ks_03'],
        terminiUp: ['ks_00'],
      },
      {
        name: 'スカイライナー (青砥・新鎌ヶ谷停車)',
        short: 'スカイライナー',
        color: '#005aaa',
        tier: 'express',
        isSpecial: true,
        specialTag: '特急',
        specialKind: 'special',
        stopIds: ['ks_00', 'ks_01', 'ks_aoto', 'ks_skm', 'ks_02', 'ks_03'],
        terminiDown: ['ks_03'],
        terminiUp: ['ks_00'],
      },
      {
        name: 'アクセス特急',
        short: 'アクセス特急',
        color: '#ea580c',
        tier: 'rapid',
        isSpecial: true,
        specialTag: '直通',
        specialKind: 'through',
        stopIds: URBAN_RAIL_STOPS.KEISEI_SKYLINER.map((s) => s.id),
        terminiDown: ['ks_03'],
        terminiUp: ['ks_00', { throughName: '押上・羽田空港 (都営浅草線・京急直通)', tag: '直通', kind: 'through' }],
      },
    ],
  },
  HARUKA: {
    autoMatch: true,
    displayName: '関空特急はるか・JR関西空港線',
    resolveDisplayName: (activeSvcs) => {
      const hasHaruka = activeSvcs.some((s) => s.short === 'はるか');
      const hasRapidOrLocal = activeSvcs.some((s) => s.short === '関空快速' || s.short === '普通');
      if (hasHaruka && hasRapidOrLocal) return '関空特急はるか・JR関西空港線';
      if (hasHaruka) return '関空特急 はるか';
      if (activeSvcs.some((s) => s.short === '普通')) return 'JR 関西空港線 (関空快速・普通)';
      return 'JR 関空快速 (阪和・関西空港線)';
    },
    operator: 'JR 西日本',
    categoryKey: 'jr',
    color: '#0284c7',
    firstTrain: '05:45',
    lastTrain: '23:10',
    headwayPeakMin: 15,
    headwayOffMin: 15,
    maxSpeedKmh: 130,
    supersedesOsmNames: ['関西空港線'],
    supersedesOnlyAt: ['関西空港', 'りんくうタウン', '日根野'],
    services: [
      {
        name: '関空特急 はるか',
        short: 'はるか',
        color: '#0284c7',
        tier: 'express',
        isSpecial: true,
        specialTag: '特急',
        specialKind: 'special',
        stopIds: ['hk_kyo', 'hk_sos', 'hk_osa', 'hk_ten', 'hk_kix'],
        terminiDown: ['hk_kix'],
        terminiUp: ['hk_kyo', 'hk_sos'],
      },
      {
        name: '関空特急 はるか (高槻・和泉府中・日根野停車)',
        short: 'はるか',
        color: '#0369a1',
        tier: 'express',
        isSpecial: true,
        specialTag: '特急',
        specialKind: 'special',
        stopIds: ['hk_kyo', 'hk_tkt', 'hk_sos', 'hk_osa', 'hk_ten', 'hk_izf', 'hk_hin', 'hk_kix'],
        terminiDown: ['hk_kix'],
        terminiUp: ['hk_kyo'],
      },
      {
        name: '関空快速',
        short: '関空快速',
        color: '#0b5cab',
        tier: 'rapid',
        isSpecial: true,
        specialTag: '直通',
        specialKind: 'through',
        stopIds: ['hk_osa', 'hk_ten', 'hk_sks', 'hk_mkg', 'hk_otr', 'hk_izf', 'hk_hkw', 'hk_kmt', 'hk_hin', 'hk_rnk', 'hk_kix'],
        terminiDown: ['hk_kix'],
        terminiUp: ['hk_osa', { throughName: '京橋・大阪 (大阪環状線直通)', tag: '直通', kind: 'through' }],
      },
      {
        name: '普通 (シャトル)',
        short: '普通',
        color: '#15803d',
        tier: 'local',
        stopIds: ['hk_hin', 'hk_rnk', 'hk_kix'],
        terminiDown: ['hk_kix'],
        terminiUp: ['hk_hin'],
      },
    ],
  },
  NANKAI_RAPIT: {
    autoMatch: true,
    displayName: '南海ラピート・南海空港線',
    resolveDisplayName: (activeSvcs) =>
      activeSvcs.some((s) => s.short === 'ラピート')
        ? '南海ラピート・南海空港線'
        : '南海空港線直通 (空港急行)',
    operator: '南海電気鉄道',
    categoryKey: 'private',
    color: '#1d4ed8',
    firstTrain: '05:15',
    lastTrain: '23:55',
    headwayPeakMin: 15,
    headwayOffMin: 15,
    maxSpeedKmh: 120,
    supersedesOsmNames: ['南海電気鉄道空港線'],
    services: [
      {
        name: '特急 ラピートβ',
        short: 'ラピート',
        color: '#4338ca',
        tier: 'express',
        isSpecial: true,
        specialTag: '特急',
        specialKind: 'special',
        stopIds: ['nk_00', 'nk_01', 'nk_02', 'nk_03', 'nk_04', 'nk_05', 'nk_06', 'nk_07'],
        terminiDown: ['nk_07'],
        terminiUp: ['nk_00'],
      },
      {
        name: '特急 ラピートα',
        short: 'ラピート',
        color: '#3730a3',
        tier: 'express',
        isSpecial: true,
        specialTag: '特急',
        specialKind: 'special',
        stopIds: ['nk_00', 'nk_01', 'nk_02', 'nk_05', 'nk_06', 'nk_07'],
        terminiDown: ['nk_07'],
        terminiUp: ['nk_00'],
      },
      {
        name: '空港急行',
        short: '空港急行',
        color: '#ea580c',
        tier: 'rapid',
        stopIds: 'ALL',
        terminiDown: ['nk_07'],
        terminiUp: ['nk_00'],
      },
      {
        name: '普通 (南海空港線)',
        short: '普通',
        color: '#475569',
        tier: 'local',
        stopIds: ['nk_05', 'nk_06', 'nk_07'],
        terminiDown: ['nk_07'],
        terminiUp: ['nk_05'],
      },
    ],
  },
  KEIKYU_AIR: {
    autoMatch: true,
    displayName: '京急空港線 (エアポート快特・快特)',
    resolveDisplayName: (activeSvcs) =>
      activeSvcs.some((s) => s.short === '空快特')
        ? '京急空港線 (エアポート快特・急行)'
        : '京急空港線 (急行・普通)',
    operator: '京浜急行電鉄',
    categoryKey: 'private',
    color: '#e60012',
    firstTrain: '05:15',
    lastTrain: '23:55',
    headwayPeakMin: 8,
    headwayOffMin: 10,
    maxSpeedKmh: 120,
    supersedesOsmNames: ['京浜急行電鉄空港線'],
    supersedesOnlyAt: ['羽田空港第1・第2ターミナル', '羽田空港第3ターミナル', '天空橋', '穴守稲荷', '大鳥居', '糀谷', '京急蒲田'],
    services: [
      {
        name: 'エアポート快特',
        short: '空快特',
        color: '#dc2626',
        tier: 'express',
        isSpecial: true,
        specialTag: '直通',
        specialKind: 'through',
        stopIds: ['kq_00', 'kq_01', 'kq_06', 'kq_07'],
        terminiDown: ['kq_07'],
        terminiUp: ['kq_00', { throughName: '押上・成田空港 (都営浅草線・京成直通)', tag: '直通', kind: 'through' }],
      },
      {
        name: 'エアポート急行',
        short: '急行',
        color: '#ea580c',
        tier: 'rapid',
        stopIds: 'ALL',
        terminiDown: ['kq_07'],
        terminiUp: ['kq_00'],
      },
    ],
  },
  TOKYO_MONO: {
    autoMatch: true,
    displayName: '東京モノレール羽田空港線',
    operator: '東京モノレール',
    categoryKey: 'mono_other',
    color: '#0284c7',
    firstTrain: '05:13',
    lastTrain: '23:45',
    headwayPeakMin: 4,
    headwayOffMin: 6,
    maxSpeedKmh: 80,
    supersedesOsmNames: ['東京モノレール'],
    services: [
      {
        name: '空港快速',
        short: '空港快速',
        color: '#dc2626',
        tier: 'express',
        stopIds: ['tm_00', 'tm_07', 'tm_09', 'tm_10'],
        terminiDown: ['tm_10'],
        terminiUp: ['tm_00'],
      },
      {
        name: '区間快速',
        short: '区快',
        color: '#ea580c',
        tier: 'rapid',
        stopIds: ['tm_00', 'tm_01', 'tm_02', 'tm_03', 'tm_07', 'tm_09', 'tm_10'],
        terminiDown: ['tm_10'],
        terminiUp: ['tm_00'],
      },
      {
        name: '普通',
        short: '普通',
        color: '#0284c7',
        tier: 'local',
        stopIds: 'ALL',
        terminiDown: ['tm_10'],
        terminiUp: ['tm_00'],
      },
    ],
  },
  SAPPORO_RAPID: {
    autoMatch: true,
    displayName: '快速エアポート (JR 千歳線)',
    operator: 'JR 北海道',
    categoryKey: 'jr',
    color: '#0b5cab',
    firstTrain: '05:50',
    lastTrain: '22:53',
    headwayPeakMin: 12,
    headwayOffMin: 12,
    maxSpeedKmh: 120,
    supersedesOsmNames: ['千歳線'],
    supersedesOnlyAt: ['新千歳空港'],
    services: [
      {
        name: '特別快速エアポート',
        short: '特快エアポート',
        color: '#dc2626',
        tier: 'express',
        isSpecial: true,
        specialTag: '特快',
        specialKind: 'special',
        stopIds: ['sr_sap', 'sr_ssp', 'sr_mch', 'sr_cts'],
        terminiDown: ['sr_cts'],
        terminiUp: ['sr_sap'],
      },
      {
        name: '快速エアポート',
        short: 'エアポート',
        color: '#0b5cab',
        tier: 'rapid',
        stopIds: 'ALL',
        terminiDown: ['sr_cts'],
        terminiUp: ['sr_sap', { throughName: '小樽 (函館本線直通)', tag: '直通', kind: 'through' }],
      },
    ],
  },
  MEITETSU_AIR: {
    autoMatch: true,
    displayName: '名鉄ミュースカイ・空港線',
    resolveDisplayName: (activeSvcs) => {
      if (activeSvcs.some((s) => s.short === 'ミュースカイ')) return '名鉄ミュースカイ・空港線';
      if (activeSvcs.some((s) => s.short === '特急')) return '名鉄空港線 (特急・準急)';
      return '名鉄空港線 (準急・普通)';
    },
    operator: '名古屋鉄道',
    categoryKey: 'private',
    color: '#005aaa',
    firstTrain: '05:24',
    lastTrain: '23:31',
    headwayPeakMin: 15,
    headwayOffMin: 15,
    maxSpeedKmh: 120,
    supersedesOsmNames: ['名古屋鉄道空港線'],
    services: [
      {
        name: 'ミュースカイ',
        short: 'ミュースカイ',
        color: '#005aaa',
        tier: 'express',
        isSpecial: true,
        specialTag: '特急',
        specialKind: 'special',
        stopIds: ['mt_nag', 'mt_kan', 'mt_jin', 'mt_ngo'],
        terminiDown: ['mt_ngo'],
        terminiUp: ['mt_nag'],
      },
      {
        name: '特急',
        short: '特急',
        color: '#dc2626',
        tier: 'express',
        stopIds: ['mt_nag', 'mt_kan', 'mt_jin', 'mt_otg', 'mt_tok', 'mt_ngo'],
        terminiDown: ['mt_ngo'],
        terminiUp: ['mt_nag'],
      },
      {
        name: '準急',
        short: '準急',
        color: '#16a34a',
        tier: 'rapid',
        stopIds: 'ALL',
        terminiDown: ['mt_ngo'],
        terminiUp: ['mt_nag'],
      },
    ],
  },
  SENDAI_AIR: {
    autoMatch: true,
    displayName: '仙台空港アクセス線',
    operator: '仙台空港鉄道・JR 東日本',
    categoryKey: 'third_sector',
    color: '#0284c7',
    firstTrain: '05:35',
    lastTrain: '23:18',
    headwayPeakMin: 20,
    headwayOffMin: 20,
    maxSpeedKmh: 110,
    supersedesOsmNames: ['仙台空港線'],
    services: [
      {
        name: '快速',
        short: '快速',
        color: '#dc2626',
        tier: 'rapid',
        stopIds: ['sa_00', 'sa_04', 'sa_07'],
        terminiDown: ['sa_07'],
        terminiUp: ['sa_00'],
      },
      {
        name: '普通',
        short: '普通',
        color: '#0284c7',
        tier: 'local',
        stopIds: 'ALL',
        terminiDown: ['sa_07'],
        terminiUp: ['sa_00'],
      },
    ],
  },
  KOBE_PORTLINER: {
    autoMatch: true,
    displayName: 'ポートライナー (神戸空港線)',
    operator: '神戸新交通',
    categoryKey: 'mono_other',
    color: '#0ea5e9',
    firstTrain: '05:40',
    lastTrain: '23:55',
    headwayPeakMin: 5,
    headwayOffMin: 8,
    maxSpeedKmh: 60,
    supersedesOsmNames: ['ポートライナー'],
    services: [
      {
        name: '快速',
        short: '快速',
        color: '#dc2626',
        tier: 'rapid',
        stopIds: ['pl_00', 'pl_01', 'pl_03', 'pl_05', 'pl_06', 'pl_07', 'pl_08'],
        terminiDown: ['pl_08'],
        terminiUp: ['pl_00'],
      },
      {
        name: '普通',
        short: '普通',
        color: '#0ea5e9',
        tier: 'local',
        stopIds: 'ALL',
        terminiDown: ['pl_08'],
        terminiUp: ['pl_00'],
      },
    ],
  },
  OSAKA_MONO: {
    autoMatch: true,
    displayName: '大阪モノレール本線',
    operator: '大阪モノレール',
    categoryKey: 'mono_other',
    color: '#0284c7',
    firstTrain: '05:28',
    lastTrain: '23:40',
    headwayPeakMin: 8,
    headwayOffMin: 10,
    maxSpeedKmh: 75,
    supersedesOsmNames: ['大阪モノレール本線'],
    services: [
      {
        name: '普通',
        short: '普通',
        color: '#0284c7',
        tier: 'local',
        stopIds: 'ALL',
        terminiDown: ['om_13'],
        terminiUp: ['om_00'],
      },
    ],
  },
  FUKUOKA_AIR: {
    autoMatch: true,
    displayName: '福岡市地下鉄空港線',
    operator: '福岡市交通局',
    categoryKey: 'metro',
    color: '#f97316',
    firstTrain: '05:30',
    lastTrain: '23:55',
    headwayPeakMin: 4,
    headwayOffMin: 7,
    maxSpeedKmh: 75,
    supersedesOsmNames: ['地下鉄空港線'],
    services: [
      {
        name: '普通',
        short: '普通',
        color: '#f97316',
        tier: 'local',
        stopIds: 'ALL',
        terminiDown: ['fa_12'],
        terminiUp: ['fa_00', { throughName: '筑前前原・西唐津 (JR筑肥線直通)', tag: '直通', kind: 'through' }],
      },
    ],
  },
  MIYAZAKI_AIR: {
    autoMatch: true,
    displayName: 'JR 宮崎空港線',
    operator: 'JR 九州',
    categoryKey: 'jr',
    color: '#f97316',
    firstTrain: '06:00',
    lastTrain: '22:30',
    headwayPeakMin: 20,
    headwayOffMin: 30,
    maxSpeedKmh: 95,
    supersedesOsmNames: ['宮崎空港線'],
    services: [
      {
        name: '特急 にちりん・ひゅうが',
        short: 'にちりん',
        color: '#dc2626',
        tier: 'express',
        isSpecial: true,
        specialTag: '特急',
        specialKind: 'special',
        stopIds: ['mz_00', 'mz_01', 'mz_03'],
        terminiDown: ['mz_03'],
        terminiUp: ['mz_00'],
      },
      {
        name: '普通',
        short: '普通',
        color: '#f97316',
        tier: 'local',
        stopIds: 'ALL',
        terminiDown: ['mz_03'],
        terminiUp: ['mz_00'],
      },
    ],
  },
  YUI_RAIL: {
    autoMatch: true,
    displayName: '沖縄都市モノレール (ゆいレール)',
    operator: '沖縄都市モノレール',
    categoryKey: 'mono_other',
    color: '#dc2626',
    firstTrain: '06:00',
    lastTrain: '23:30',
    headwayPeakMin: 6,
    headwayOffMin: 10,
    maxSpeedKmh: 65,
    supersedesOsmNames: ['沖縄都市モノレール線 (ゆいレール)'],
    services: [
      {
        name: '普通',
        short: '普通',
        color: '#dc2626',
        tier: 'local',
        stopIds: 'ALL',
        terminiDown: ['yr_tdk'],
        terminiUp: ['yr_oka'],
      },
    ],
  },
  YAMANOTE: {
    autoMatch: false,
    isCircle: true,
    displayName: 'JR 山手線',
    operator: 'JR 東日本',
    categoryKey: 'jr',
    color: '#80c241',
    firstTrain: '04:30',
    lastTrain: '00:50',
    headwayPeakMin: 3,
    headwayOffMin: 5,
    maxSpeedKmh: 90,
    supersedesOsmNames: ['山手線'],
    services: [
      {
        name: '普通',
        short: '普通',
        color: '#80c241',
        tier: 'local',
        stopIds: 'ALL',
      },
    ],
  },
  OSAKA_LOOP: {
    autoMatch: false,
    isCircle: true,
    displayName: 'JR 大阪環状線',
    operator: 'JR 西日本',
    categoryKey: 'jr',
    color: '#dc2626',
    firstTrain: '04:50',
    lastTrain: '00:30',
    headwayPeakMin: 4,
    headwayOffMin: 6,
    maxSpeedKmh: 95,
    supersedesOsmNames: ['大阪環状線'],
    services: [
      {
        name: '普通',
        short: '普通',
        color: '#dc2626',
        tier: 'local',
        stopIds: 'ALL',
      },
      {
        name: '大和路快速 / 関空快速',
        short: '快速',
        color: '#0b5cab',
        tier: 'rapid',
        stopIds: 'ALL',
      },
    ],
  },
};

const RAW_BYPASS_EXCLUSIONS = {
  有楽町: new Set(['東海道本線', '横須賀線']),
  浜松町: new Set(['東海道本線', '横須賀線']),
  田町: new Set(['東海道本線', '横須賀線']),
  高輪ゲートウェイ: new Set(['東海道本線', '横須賀線']),
  西大井: new Set(['東海道本線']),
  武蔵小杉: new Set(['東海道本線']),
  新川崎: new Set(['東海道本線']),
  保土ヶ谷: new Set(['東海道本線']),
  東戸塚: new Set(['東海道本線']),
  ハーバーランド: new Set(['東海道本線']),
  中崎町: new Set(['大阪環状線']),
  神田: new Set(['東北本線', '宇都宮線', '高崎線', '常磐線']),
  秋葉原: new Set(['東北本線', '宇都宮線', '高崎線', '常磐線']),
  御徒町: new Set(['東北本線', '宇都宮線', '高崎線', '常磐線', 'つくばエクスプレス']),
  上野御徒町: new Set(['つくばエクスプレス']),
  仲御徒町: new Set(['つくばエクスプレス']),
  上野: new Set(['つくばエクスプレス']),
  日暮里: new Set(['東北本線', '宇都宮線', '高崎線']),
  西日暮里: new Set(['東北本線', '宇都宮線', '高崎線']),
  田端: new Set(['東北本線', '宇都宮線', '高崎線']),
  上中里: new Set(['東北本線', '宇都宮線', '高崎線']),
  王子: new Set(['東北本線', '宇都宮線', '高崎線']),
  東十条: new Set(['東北本線', '宇都宮線', '高崎線']),
};

const BYPASS_LINE_EXCLUSIONS = Object.fromEntries(
  Object.entries(RAW_BYPASS_EXCLUSIONS).map(([k, v]) => [normStationCmp(k), v])
);

const SHARED_TRUNK_STATION_LINES = [
  { name: 'なんば', lat: 34.6645, lng: 135.5005, maxKm: 0.75, lines: ['南海本線', '高野線'] },
  { name: '新今宮', lat: 34.65, lng: 135.5012, maxKm: 0.65, lines: ['南海本線', '大和路線'] },
  { name: '天下茶屋', lat: 34.6374, lng: 135.4969, maxKm: 0.65, lines: ['南海本線'] },
  { name: '岸里玉出', lat: 34.6296, lng: 135.4948, maxKm: 0.65, lines: ['南海本線'] },
  { name: '和歌山市', lat: 34.2368, lng: 135.1668, maxKm: 0.65, lines: ['南海本線'] },
  { name: '東京', lat: 35.6806, lng: 139.7664, maxKm: 0.65, lines: ['総武本線'] },
  { name: '錦糸町', lat: 35.6965, lng: 139.8145, maxKm: 0.65, lines: ['総武本線'] },
  { name: '新小岩', lat: 35.7169, lng: 139.858, maxKm: 0.65, lines: ['総武本線'] },
  { name: '市川', lat: 35.7289, lng: 139.9082, maxKm: 0.65, lines: ['総武本線'] },
  { name: '船橋', lat: 35.7018, lng: 139.985, maxKm: 0.65, lines: ['総武本線'] },
  { name: '津田沼', lat: 35.6914, lng: 140.0202, maxKm: 0.65, lines: ['総武本線'] },
  { name: '稲毛', lat: 35.6371, lng: 140.0926, maxKm: 0.65, lines: ['総武本線'] },
  { name: '我孫子', lat: 35.8727, lng: 140.0108, maxKm: 0.65, lines: ['成田線'] },
];

function normStopNameSet(arr) {
  if (!Array.isArray(arr) && !(arr instanceof Set)) return null;
  const out = new Set();
  arr.forEach((n) => {
    const nn = normStationCmp(n);
    if (nn) out.add(nn);
  });
  return out;
}

function isBypassExcludedLine(stationName, lineName) {
  const ns = normStationCmp(stationName);
  const excl = BYPASS_LINE_EXCLUSIONS[ns];
  if (!excl) return false;
  const cleanLine = String(lineName || '').replace(/^JR\s*/i, '').trim();
  return excl.has(lineName) || excl.has(cleanLine);
}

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
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  const dom = d.getUTCDate();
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
    dateStr: `${year}/${String(month).padStart(2, '0')}/${String(dom).padStart(2, '0')}`,
    dayType,
    dayLabelZh: dayType === 'weekend' ? '週末/假日ダイヤ' : '平日ダイヤ',
    dayLabelJa: dayType === 'weekend' ? '土休日ダイヤ' : '平日ダイヤ',
    dayLabelEn: dayType === 'weekend' ? 'Weekend/Holiday' : 'Weekday',
    isServiceHours: hour >= 5 || (hour === 0 && minute <= 35),
  };
}

export function formatJmaValidTimeJst(validtime) {
  const digits = String(validtime || '').replace(/[^0-9]/g, '');
  if (digits.length < 12) return '';
  const y = Number(digits.slice(0, 4));
  const m = Number(digits.slice(4, 6));
  const d = Number(digits.slice(6, 8));
  const hh = Number(digits.slice(8, 10));
  const mm = Number(digits.slice(10, 12));
  const ss = digits.length >= 14 ? Number(digits.slice(12, 14)) : 0;
  const utcMs = Date.UTC(y, m - 1, d, hh, mm, ss);
  if (!Number.isFinite(utcMs)) return '';
  const jst = new Date(utcMs + 9 * 3600 * 1000);
  return `${String(jst.getUTCHours()).padStart(2, '0')}:${String(jst.getUTCMinutes()).padStart(2, '0')} JST`;
}

export function formatIsoToJst(input, { withDate = false, withSeconds = false, showSuffix = true } = {}) {
  if (input == null || input === '') return '';
  const raw = String(input).trim();
  if (!raw) return '';
  const suffix = showSuffix ? ' JST' : '';
  const hasExplicitTz = /([Zz]|[+-]\d{2}:?\d{2}|GMT|UTC)\s*$/.test(raw);
  if (!hasExplicitTz) {
    const m = raw.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) {
      const y = m[1];
      const mo = m[2].padStart(2, '0');
      const da = m[3].padStart(2, '0');
      const hh = (m[4] || '00').padStart(2, '0');
      const mm = (m[5] || '00').padStart(2, '0');
      const ss = (m[6] || '00').padStart(2, '0');
      const timePart = withSeconds ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
      return `${withDate ? `${y}/${mo}/${da} ` : ''}${timePart}${suffix}`;
    }
  }
  const dt = input instanceof Date ? input : new Date(input);
  const ms = dt.getTime();
  if (!Number.isFinite(ms)) return raw;
  const jst = new Date(ms + 9 * 3600 * 1000);
  const y = jst.getUTCFullYear();
  const mo = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const da = String(jst.getUTCDate()).padStart(2, '0');
  const hh = String(jst.getUTCHours()).padStart(2, '0');
  const mm = String(jst.getUTCMinutes()).padStart(2, '0');
  const ss = String(jst.getUTCSeconds()).padStart(2, '0');
  const timePart = withSeconds ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
  return `${withDate ? `${y}/${mo}/${da} ` : ''}${timePart}${suffix}`;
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
  const lineTargetName = line?.n || line?.zh || '';
  const urb =
    (line?.code && URBAN_BY_CODE[line.code]) ||
    URBAN_RAIL_LINES.find((u) => u.code === line?.code || (lineTargetName && u.zh === lineTargetName));
  if (urb || cat === 'urban_rail') {
    const name = urb?.zh || line?.zh || line?.n || '';
    const isLoop = urb ? urb.kind === 'loop' : /山手|大阪環状/.test(name);
    const isAirport = urb ? urb.kind === 'airport' : /N'EX|Haruka|Airport|空港|機場/i.test(name);
    const [hwPeak, hwOff] = urb?.hw || (isLoop ? [3, 5] : isAirport ? [15, 30] : [8, 12]);
    const catKey = urb?.cat || (isLoop ? 'jr' : 'metro');
    const isJrOp = /JR/.test(urb?.op || '');
    let jrPassZh;
    if (urb?.jrPass) jrPassZh = 'JR Pass 適用（全國版／區域 Pass 均可搭乘）';
    else if (isJrOp) jrPassZh = 'JR Pass 僅適用 JR 區間（第三部門區間需另付車資）';
    else jrPassZh = 'JR Pass 不適用（私鐵／單軌獨立計費，可用各社一日券或優惠套票）';
    return {
      categoryKey: catKey,
      categoryLabelZh: isAirport ? '機場聯絡鐵道' : '都心環狀線',
      categoryLabelEn: isAirport ? 'Airport Rail Link' : 'Urban Loop',
      operator: urb?.op || (isLoop ? 'JR東日本 / JR西日本' : '都心・空港聯絡鐵道'),
      color: urb?.color || line?.color || '#16a34a',
      routeZh: urb?.routeZh || line?.routeZh || line?.en || name,
      routeJa: urb?.routeJa || '',
      routeEn: urb?.routeEn || line?.en || '',
      iata: urb?.iata || '',
      firstTrain: isAirport ? '05:30' : '04:45',
      lastTrain: isAirport ? '23:30' : '00:25',
      headwayPeakMin: hwPeak,
      headwayOffMin: hwOff,
      headwayLabelZh: hwPeak === hwOff ? `約 ${hwPeak} 分/班` : `${hwPeak}–${hwOff} 分/班`,
      headwayLabelEn: hwPeak === hwOff ? `Every ~${hwPeak}m` : `Every ${hwPeak}–${hwOff}m`,
      maxSpeedKmh: urb?.maxKmh || (isAirport ? 130 : 95),
      services: urb?.services?.length
        ? urb.services.map((s, i) => ({ ...s, color: i === 0 ? urb.color : s.tier === 'local' ? '#64748b' : '#0ea5e9' }))
        : [{ name: '各駅停車 Local', short: '各停', color: urb?.color || '#80c342', tier: 'local' }],
      icCardZh: 'Suica / PASMO / ICOCA 等全國交通系 IC 通用（全車指定席特急需另購特急券）',
      jrPassZh,
    };
  }

  const lx =
    (line?.id && LIMEXP_BY_ID[line.id]) ||
    (lineTargetName && JP_LIMITED_EXPRESS.find((x) => x.zh === lineTargetName)) ||
    null;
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

  // OSM 1,068 lines detailed inference with special/tourist/liner & through-running services
  const name = line?.n || line?.zh || '';
  const op = line?.o || line?.operator || '鐵道事業者';
  const railCat = line?.c || 'private';
  const catMeta = CAT_LABELS[railCat] || CAT_LABELS.private;
  const km = Number(line?.km) || 0;
  const stCount = Number(line?.st) || 0;

  const baseProfile = (() => {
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
      const isCommuterCore = /山手|大阪環状|中央|京浜東北|総武|埼京|京葉|横浜|東海道|山陽|阪和|関西|千歳/.test(name) || (km >= 80 && stCount >= 18);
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
            { name: '特急 / 急行 Express', short: '急行', color: '#dc2626', tier: 'express' },
            { name: '各駅停車 Local', short: '各停', color: line?.col || '#ea580c', tier: 'local' },
          ]
        : [{ name: '普通 / 快速', short: '普通', color: line?.col || '#7c3aed', tier: 'local' }],
      icCardZh: railCat === 'third_sector' ? '多數幹線支援全國 IC（地方第三部門請留意站務公告）' : '全國交通系 IC 卡通用',
      jrPassZh: railCat === 'third_sector' ? 'JR Pass 原則不適用（僅北陸新幹線並走部分特例轉乘）' : 'JR Pass 不適用，可搭配各私鐵一日周遊券',
    };
  })();

  const SPECIAL_LINE_SERVICES = [
    {
      match: /湘南新宿/,
      opMatch: /東日本/,
      replaceServices: true,
      services: [
        {
          name: '特別快速',
          short: '特快',
          color: '#dc2626',
          tier: 'rapid',
          isSpecial: true,
          specialTag: '特快',
          specialKind: 'special',
          stopNames: ['大宮', '浦和', '赤羽', '池袋', '新宿', '渋谷', '大崎', '武蔵小杉', '横浜', '戸塚', '大船', '藤沢', '茅ケ崎', '平塚', '国府津', '小田原'],
        },
        {
          name: '快速',
          short: '快速',
          color: '#ea580c',
          tier: 'rapid',
          stopNames: ['大宮', '浦和', '赤羽', '池袋', '新宿', '渋谷', '恵比寿', '大崎', '武蔵小杉', '横浜', '戸塚', '大船', '藤沢', '辻堂', '茅ケ崎', '平塚', '大磯', '二宮', '国府津', '鴨宮', '小田原', '逗子'],
        },
        {
          name: '普通 Local',
          short: '普通',
          color: '#e21f26',
          tier: 'local',
        },
      ],
      throughTermini: [
        { name: '宇都宮 / 高崎 (宇都宮線・高崎線直通)', dir: 'up', tag: '直通' },
        { name: '小田原 / 逗子 (東海道線・横須賀線直通)', dir: 'down', tag: '直通' },
      ],
    },
    {
      match: /東海道線|東海道本線|上野東京/,
      opMatch: /東日本/,
      services: [
        {
          name: '特急 踊り子',
          short: '踊り子',
          color: '#0284c7',
          tier: 'express',
          isSpecial: true,
          specialTag: '特急',
          specialKind: 'special',
          stopNames: ['東京', '品川', '川崎', '横浜', '大船', '藤沢', '茅ケ崎', '平塚', '二宮', '国府津', '小田原', '湯河原', '熱海'],
        },
        {
          name: 'サフィール踊り子',
          short: 'サフィール',
          color: '#1d4ed8',
          tier: 'express',
          isSpecial: true,
          specialTag: '観光',
          specialKind: 'tourist',
          stopNames: ['東京', '品川', '横浜', '熱海'],
        },
        {
          name: '特急 湘南',
          short: '湘南',
          color: '#ea580c',
          tier: 'express',
          isSpecial: true,
          specialTag: '特別',
          specialKind: 'special',
          stopNames: ['東京', '品川', '大船', '藤沢', '辻堂', '茅ケ崎', '平塚', '二宮', '国府津', '小田原'],
        },
        {
          name: '臨時快速',
          short: '臨時快',
          color: '#dc2626',
          tier: 'rapid',
          isSpecial: true,
          specialTag: '臨時',
          specialKind: 'extra',
          stopNames: ['東京', '新橋', '品川', '川崎', '横浜', '戸塚', '大船', '藤沢', '茅ケ崎', '平塚', '国府津', '小田原', '熱海'],
        },
      ],
      throughTermini: [
        { name: '宇都宮 (宇都宮線直通)', dir: 'up', tag: '直通' },
        { name: '高崎 (高崎線直通)', dir: 'up', tag: '直通' },
        { name: '伊豆急下田 / 沼津', dir: 'down', tag: '直通' },
      ],
    },
    {
      match: /中央線|中央本線|中央東線|青梅/,
      opMatch: /東日本/,
      services: [
        { name: '特急 あずさ', short: 'あずさ', color: '#7c3aed', tier: 'express', isSpecial: true, specialTag: '特急', specialKind: 'special' },
        { name: '特急 かいじ', short: 'かいじ', color: '#6366f1', tier: 'express', isSpecial: true, specialTag: '特急', specialKind: 'special' },
        { name: '特急 富士回遊', short: '富士回遊', color: '#db2777', tier: 'express', isSpecial: true, specialTag: '観光', specialKind: 'tourist' },
        { name: '青梅ライナー / 臨時', short: '臨時快', color: '#dc2626', tier: 'rapid', isSpecial: true, specialTag: '臨時', specialKind: 'extra' },
      ],
      throughTermini: [
        { name: '河口湖 (富士急行直通)', dir: 'down', tag: '直通' },
        { name: '松本 / 白馬 (信州直通)', dir: 'down', tag: '直通' },
      ],
    },
    {
      match: /中央・総武緩行線|総武緩行線/,
      opMatch: /東日本|JR/,
      replaceServices: true,
      services: [
        { name: '各駅停車 Local', short: '各停', color: '#ffd400', tier: 'local' },
      ],
      throughTermini: [],
    },
    {
      match: /^横須賀線$/,
      opMatch: /東日本|JR/,
      replaceServices: true,
      services: [
        { name: '普通 Local', short: '普通', color: '#0067c0', tier: 'local' },
      ],
      throughTermini: [
        { name: '千葉・津田沼・成田空港 (総武快速線直通)', dir: 'up', tag: '直通' },
      ],
    },
    {
      match: /^成田線$/,
      opMatch: /東日本|JR/,
      replaceServices: true,
      services: [
        {
          name: '快速 成田空港行 (横須賀・総武快速線直通)',
          short: '快速',
          color: '#0b5cab',
          tier: 'rapid',
          isSpecial: true,
          specialTag: '直通',
          specialKind: 'through',
          stopNames: ['千葉', '都賀', '四街道', '物井', '佐倉', '酒々井', '成田', '空港第2ビル', '成田空港'],
        },
        { name: '普通 Local', short: '普通', color: '#16a34a', tier: 'local' },
      ],
      throughTermini: [
        {
          name: '東京・品川・久里浜 (横須賀・総武快速線直通)',
          dir: 'up',
          tag: '直通',
          tiers: ['rapid'],
          stopNames: ['都賀', '四街道', '物井', '佐倉', '酒々井', '成田', '空港第2ビル', '成田空港'],
        },
      ],
    },
    {
      match: /^総武本線$/,
      opMatch: /東日本|JR/,
      replaceServices: true,
      services: [
        {
          name: '特急 しおさい',
          short: 'しおさい',
          color: '#0284c7',
          tier: 'express',
          isSpecial: true,
          specialTag: '特急',
          specialKind: 'special',
          stopNames: ['東京', '錦糸町', '千葉', '佐倉', '八街', '成東', '横芝', '八日市場', '旭', '飯岡', '銚子'],
        },
        {
          name: '快速 (総武快速線)',
          short: '快速',
          color: '#0b5cab',
          tier: 'rapid',
          isSpecial: true,
          specialTag: '直通',
          specialKind: 'through',
          stopNames: ['東京', '新日本橋', '馬喰町', '錦糸町', '新小岩', '市川', '船橋', '津田沼', '稲毛', '千葉', '都賀', '四街道', '物井', '佐倉'],
        },
        {
          name: '普通 Local',
          short: '普通',
          color: '#ffd400',
          tier: 'local',
          stopNames: ['千葉', '東千葉', '都賀', '四街道', '物井', '佐倉', '南酒々井', '榎戸', '八街', '日向', '成東', '松尾', '横芝', '飯倉', '八日市場', '干潟', '旭', '飯岡', '倉橋', '猿田', '松岸', '銚子'],
        },
      ],
      throughTermini: [
        {
          name: '成田空港 (成田線直通)',
          dir: 'down',
          tag: '直通',
          tiers: ['rapid'],
          stopNames: ['東京', '新日本橋', '馬喰町', '錦糸町', '新小岩', '市川', '船橋', '津田沼', '稲毛', '千葉', '都賀', '四街道', '物井'],
        },
        {
          name: '品川・横浜・久里浜 (横須賀線直通)',
          dir: 'up',
          tag: '直通',
          tiers: ['rapid'],
          stopNames: ['新日本橋', '馬喰町', '錦糸町', '新小岩', '市川', '船橋', '津田沼', '稲毛', '千葉', '都賀', '四街道', '物井', '佐倉'],
        },
      ],
    },
    {
      match: /京浜東北|根岸/,
      services: [
        { name: '快速 Rapid', short: '快速', color: '#0284c7', tier: 'rapid' },
        { name: '臨時快速', short: '臨時快', color: '#dc2626', tier: 'rapid', isSpecial: true, specialTag: '臨時', specialKind: 'extra' },
      ],
      throughTermini: [
        { name: '大船 (根岸線直通)', dir: 'down', tag: '直通' },
        { name: '大宮 (京浜東北線)', dir: 'up', tag: '直通' },
      ],
    },
    {
      match: /常磐/,
      services: [
        { name: '特急 ひたち / ときわ', short: 'ひたち', color: '#16a34a', tier: 'express', isSpecial: true, specialTag: '特急', specialKind: 'special' },
        { name: '臨時快速', short: '臨時快', color: '#dc2626', tier: 'rapid', isSpecial: true, specialTag: '臨時', specialKind: 'extra' },
      ],
      throughTermini: [
        { name: '品川 (上野東京ライン直通)', dir: 'up', tag: '直通' },
        { name: '仙台 (常磐線全線直通)', dir: 'down', tag: '直通' },
      ],
    },
    {
      match: /高崎|宇都宮/,
      services: [
        { name: '特急 草津・四万 / 臨時特急', short: '特急', color: '#d97706', tier: 'express', isSpecial: true, specialTag: '特急', specialKind: 'special' },
        { name: '臨時快速', short: '臨時快', color: '#dc2626', tier: 'rapid', isSpecial: true, specialTag: '臨時', specialKind: 'extra' },
      ],
      throughTermini: [
        { name: '品川 / 熱海 (上野東京ライン直通)', dir: 'up', tag: '直通' },
        { name: '高崎 / 小山・黒磯', dir: 'down', tag: '直通' },
      ],
    },
    {
      match: /京葉/,
      services: [
        { name: '特急 わかしお / さざなみ', short: 'わかしお', color: '#db2777', tier: 'express', isSpecial: true, specialTag: '特急', specialKind: 'special' },
        { name: '臨時快速', short: '臨時快', color: '#dc2626', tier: 'rapid', isSpecial: true, specialTag: '臨時', specialKind: 'extra' },
      ],
      throughTermini: [
        { name: '蘇我 / 上総一ノ宮・君津 (外房・内房直通)', dir: 'down', tag: '直通' },
      ],
    },
    {
      match: /関西空港線/,
      opMatch: /西日本|JR/,
      replaceServices: true,
      services: [
        {
          name: '関空特急 はるか',
          short: 'はるか',
          color: '#0284c7',
          tier: 'express',
          isSpecial: true,
          specialTag: '特急',
          specialKind: 'special',
          stopNames: ['日根野', '関西空港'],
        },
        {
          name: '関空快速',
          short: '関空快速',
          color: '#0b5cab',
          tier: 'rapid',
          isSpecial: true,
          specialTag: '直通',
          specialKind: 'through',
        },
        { name: '普通 (シャトル)', short: '普通', color: '#15803d', tier: 'local' },
      ],
      throughTermini: [
        { name: '京橋 / 大阪 (大阪環状線直通)', dir: 'up', tag: '直通' },
      ],
    },
    {
      match: /阪和線東羽衣支線|羽衣線/,
      opMatch: /西日本|JR/,
      replaceServices: true,
      services: [
        { name: '普通 (羽衣線)', short: '普通', color: '#0072bc', tier: 'local' },
      ],
      throughTermini: [],
    },
    {
      match: /^阪和線$/,
      opMatch: /西日本|JR/,
      replaceServices: true,
      services: [
        {
          name: '特急 くろしお',
          short: 'くろしお',
          color: '#7c3aed',
          tier: 'express',
          isSpecial: true,
          specialTag: '特急',
          specialKind: 'special',
          stopNames: ['天王寺', '和泉府中', '日根野', '和泉砂川', '和歌山'],
        },
        {
          name: '紀州路快速 / 快速',
          short: '紀州路快速',
          color: '#0b5cab',
          tier: 'rapid',
          isSpecial: true,
          specialTag: '直通',
          specialKind: 'through',
          stopNames: ['天王寺', '堺市', '三国ケ丘', '鳳', '和泉府中', '東岸和田', '熊取', '日根野', '長滝', '新家', '和泉砂川', '和泉鳥取', '山中渓', '紀伊', '六十谷', '紀伊中ノ島', '和歌山'],
        },
        {
          name: '区間快速',
          short: '区間快速',
          color: '#ea580c',
          tier: 'rapid',
          stopNames: ['天王寺', '堺市', '三国ケ丘', '鳳', '富木', '北信太', '信太山', '和泉府中', '久米田', '下松', '東岸和田', '東貝塚', '和泉橋本', '東佐野', '熊取', '日根野', '長滝', '新家', '和泉砂川', '和泉鳥取', '山中渓', '紀伊', '六十谷', '紀伊中ノ島', '和歌山'],
        },
        { name: '普通 Local', short: '普通', color: '#0072bc', tier: 'local' },
      ],
      throughTermini: [
        {
          name: '白浜・新宮 (きのくに線直通)',
          dir: 'down',
          tag: '直通',
          svcShorts: ['くろしお'],
          stopNames: ['天王寺', '和泉府中', '日根野', '和泉砂川', '和歌山'],
        },
        {
          name: '京橋・大阪 (大阪環状線直通)',
          dir: 'up',
          tag: '直通',
          svcShorts: ['紀州路快速', '区間快速'],
          stopNames: ['堺市', '三国ケ丘', '鳳', '和泉府中', '東岸和田', '熊取', '日根野', '長滝', '新家', '和泉砂川', '和泉鳥取', '山中渓', '紀伊', '六十谷', '紀伊中ノ島', '和歌山'],
        },
      ],
    },
    {
      match: /大阪環状/,
      opMatch: /西日本|JR/,
      replaceServices: true,
      services: [
        {
          name: '関空快速 / 紀州路快速',
          short: '関空快速',
          color: '#0b5cab',
          tier: 'rapid',
          isSpecial: true,
          specialTag: '直通',
          specialKind: 'through',
          stopNames: ['大阪', '天満', '桜ノ宮', '京橋', '大阪城公園', '森ノ宮', '玉造', '鶴橋', '桃谷', '寺田町', '天王寺', '新今宮', '大正', '弁天町', '西九条', '福島'],
        },
        {
          name: '大和路快速',
          short: '大和路',
          color: '#16a34a',
          tier: 'rapid',
          isSpecial: true,
          specialTag: '直通',
          specialKind: 'through',
          stopNames: ['大阪', '天満', '桜ノ宮', '京橋', '大阪城公園', '森ノ宮', '玉造', '鶴橋', '桃谷', '寺田町', '天王寺', '新今宮', '大正', '弁天町', '西九条', '福島'],
        },
        { name: '普通 Local', short: '普通', color: '#dc2626', tier: 'local' },
      ],
      throughTermini: [
        {
          name: '関西空港 / 和歌山 (阪和線直通)',
          dir: 'down',
          tag: '直通',
          svcShorts: ['関空快速'],
          stopNames: ['大阪', '天満', '桜ノ宮', '京橋', '大阪城公園', '森ノ宮', '玉造', '鶴橋', '桃谷', '寺田町', '天王寺', '新今宮', '大正', '弁天町', '西九条', '福島'],
        },
        {
          name: '奈良 / 加茂 (大和路線直通)',
          dir: 'down',
          tag: '直通',
          svcShorts: ['大和路'],
          stopNames: ['大阪', '天満', '桜ノ宮', '京橋', '大阪城公園', '森ノ宮', '玉造', '鶴橋', '桃谷', '寺田町', '天王寺', '新今宮', '大正', '弁天町', '西九条', '福島'],
        },
      ],
    },
    {
      match: /京都線|神戸線|東海道本線|北陸本線|湖西線/,
      opMatch: /西日本/,
      replaceServices: true,
      services: [
        {
          name: '特急 サンダーバード',
          short: 'サンダーバード',
          color: '#7c3aed',
          tier: 'express',
          isSpecial: true,
          specialTag: '特急',
          specialKind: 'special',
          stopNames: ['大阪', '新大阪', '高槻', '京都', '堅田', '近江今津', '敦賀'],
        },
        {
          name: '新快速 Aシート',
          short: 'Aシート',
          color: '#0b5cab',
          tier: 'rapid',
          isSpecial: true,
          specialTag: '特別',
          specialKind: 'special',
          stopNames: ['米原', '彦根', '能登川', '近江八幡', '野洲', '守山', '草津', '南草津', '石山', '大津', '山科', '京都', '高槻', '新大阪', '大阪', '尼崎', '芦屋', '三ノ宮', '神戸'],
        },
        {
          name: '新快速 Special Rapid',
          short: '新快速',
          color: '#0072bc',
          tier: 'rapid',
          stopNames: ['米原', '彦根', '能登川', '近江八幡', '野洲', '守山', '草津', '南草津', '石山', '大津', '山科', '京都', '高槻', '新大阪', '大阪', '尼崎', '芦屋', '三ノ宮', '神戸'],
        },
        {
          name: '快速 Rapid',
          short: '快速',
          color: '#ea580c',
          tier: 'rapid',
          stopNames: ['米原', '彦根', '南彦根', '河瀬', '稲枝', '能登川', '安土', '近江八幡', '篠原', '野洲', '守山', '栗東', '草津', '南草津', '瀬田', '石山', '膳所', '大津', '山科', '京都', '長岡京', '高槻', '茨木', '新大阪', '大阪', '尼崎', '西宮', '芦屋', '住吉', '六甲道', '三ノ宮', '元町', '神戸'],
        },
        { name: '普通 Local', short: '普通', color: '#15803d', tier: 'local' },
      ],
      throughTermini: [
        {
          name: '敦賀 (北陸本線・湖西線直通)',
          dir: 'up',
          tag: '直通',
          tiers: ['express', 'rapid'],
          svcShorts: ['サンダーバード', '新快速', 'Aシート'],
          stopNames: ['神戸', '三ノ宮', '芦屋', '尼崎', '大阪', '新大阪', '高槻', '京都', '山科', '大津', '石山', '南草津', '草津', '守山', '野洲', '近江八幡', '能登川', '彦根', '米原', '堅田', '近江今津'],
        },
        {
          name: '明石・姫路・播州赤穂 (JR神戸線直通)',
          dir: 'down',
          tag: '直通',
          tiers: ['rapid', 'local'],
          stopNames: ['米原', '彦根', '能登川', '近江八幡', '野洲', '守山', '草津', '南草津', '石山', '大津', '山科', '京都', '長岡京', '高槻', '茨木', '新大阪', '大阪', '尼崎', '西宮', '芦屋', '住吉', '六甲道', '三ノ宮', '元町'],
        },
      ],
    },
    {
      match: /^大和路線$/,
      opMatch: /西日本|JR/,
      replaceServices: true,
      services: [
        {
          name: '大和路快速',
          short: '大和路快速',
          color: '#16a34a',
          tier: 'rapid',
          isSpecial: true,
          specialTag: '直通',
          specialKind: 'through',
          stopNames: ['新今宮', '天王寺', '久宝寺', '王寺', '法隆寺', '大和小泉', '郡山', '奈良', '平城山', '木津', '加茂'],
        },
        {
          name: '快速 Rapid',
          short: '快速',
          color: '#ea580c',
          tier: 'rapid',
          stopNames: ['JR難波', '新今宮', '天王寺', '久宝寺', '王寺', '法隆寺', '大和小泉', '郡山', '奈良', '平城山', '木津', '加茂'],
        },
        { name: '普通 Local', short: '普通', color: '#16a34a', tier: 'local' },
      ],
      throughTermini: [
        {
          name: '大阪・京橋 (大阪環状線直通)',
          dir: 'up',
          tag: '直通',
          svcShorts: ['大和路快速'],
          stopNames: ['新今宮', '天王寺', '久宝寺', '王寺', '法隆寺', '大和小泉', '郡山', '奈良', '平城山', '木津', '加茂'],
        },
      ],
    },
    {
      match: /妙高はねうま|日本海ひすい|トキめき|信越本線/,
      services: [
        { name: '特急 しらゆき', short: 'しらゆき', color: '#db2777', tier: 'express', isSpecial: true, specialTag: '特急', specialKind: 'special' },
        { name: '越乃Shu＊Kura / 雪月花', short: '雪月花', color: '#b45309', tier: 'express', isSpecial: true, specialTag: '観光', specialKind: 'tourist' },
        { name: '臨時快速', short: '臨時快', color: '#dc2626', tier: 'rapid', isSpecial: true, specialTag: '臨時', specialKind: 'extra' },
      ],
      throughTermini: [
        { name: '新潟 (信越本線直通)', dir: 'up', tag: '直通' },
        { name: '長野 (北しなの線直通)', dir: 'down', tag: '直通' },
      ],
    },
    {
      match: /小田急/,
      services: [
        { name: '特急ロマンスカー GSE/MSE', short: 'ロマンスカー', color: '#ea580c', tier: 'express', isSpecial: true, specialTag: '特急', specialKind: 'special' },
        { name: '快速急行', short: '快急', color: '#0284c7', tier: 'rapid' },
      ],
      throughTermini: [
        { name: '箱根湯本 (箱根登山線直通)', dir: 'down', tag: '直通' },
        { name: '北千住 / 綾瀬 (千代田線直通)', dir: 'up', tag: '直通' },
      ],
    },
    {
      match: /京王/,
      services: [
        { name: '京王ライナー Keio Liner', short: '京王ライナー', color: '#db2777', tier: 'express', isSpecial: true, specialTag: '特別', specialKind: 'special' },
        { name: '臨時京王ライナー', short: '臨時ライナー', color: '#dc2626', tier: 'express', isSpecial: true, specialTag: '臨時', specialKind: 'extra' },
      ],
      throughTermini: [
        { name: '本八幡 (都営新宿線直通)', dir: 'up', tag: '直通' },
      ],
    },
    {
      match: /東急|東横|田園都市|副都心|有楽町|半蔵門|南北|三田/,
      services: [
        { name: 'Fライナー特急', short: 'Fライナー', color: '#ea580c', tier: 'express', isSpecial: true, specialTag: '直通', specialKind: 'through' },
        { name: 'S-TRAIN (有料指定席)', short: 'S-TRAIN', color: '#16a34a', tier: 'express', isSpecial: true, specialTag: '特別', specialKind: 'special' },
      ],
      throughTermini: [
        { name: '元町・中華街 (みなとみらい直通)', dir: 'down', tag: '直通' },
        { name: '川越市 / 小川町 (東上線直通)', dir: 'up', tag: '直通' },
      ],
    },
    {
      match: /京急|京浜急行/,
      matchOp: true,
      services: [
        { name: 'エアポート快特', short: '空快特', color: '#dc2626', tier: 'express', isSpecial: true, specialTag: '直通', specialKind: 'through' },
        { name: 'モーニング・ウィング / イブニング・ウィング', short: 'ウィング', color: '#1d4ed8', tier: 'express', isSpecial: true, specialTag: '特別', specialKind: 'special' },
      ],
      throughTermini: [
        { name: '羽田空港第1・第2ターミナル', dir: 'down', tag: '直通' },
        { name: '押上 / 成田空港 (都営浅草線・京成直通)', dir: 'up', tag: '直通' },
      ],
    },
    {
      match: /京成成田空港線|成田スカイアクセス/,
      matchOp: true,
      replaceServices: true,
      services: [
        {
          name: 'スカイライナー (全車指定席)',
          short: 'スカイライナー',
          color: '#005aaa',
          tier: 'express',
          isSpecial: true,
          specialTag: '特急',
          specialKind: 'special',
          stopNames: ['京成上野', '日暮里', '青砥', '新鎌ヶ谷', '空港第2ビル', '成田空港'],
        },
        {
          name: 'アクセス特急',
          short: 'アクセス特急',
          color: '#ea580c',
          tier: 'rapid',
          isSpecial: true,
          specialTag: '直通',
          specialKind: 'through',
          stopNames: ['京成上野', '日暮里', '青砥', '京成高砂', '東松戸', '新鎌ヶ谷', '千葉ニュータウン中央', '印旛日本医大', '成田湯川', '空港第2ビル', '成田空港'],
        },
      ],
      throughTermini: [
        { name: '押上・羽田空港 (都営浅草線・京急直通)', dir: 'up', tag: '直通' },
      ],
    },
    {
      match: /^押上線$/,
      opMatch: /京成/,
      replaceServices: true,
      services: [
        {
          name: 'アクセス特急 (成田空港行)',
          short: 'アクセス特急',
          color: '#ea580c',
          tier: 'rapid',
          isSpecial: true,
          specialTag: '直通',
          specialKind: 'through',
          stopNames: ['押上', '青砥'],
        },
        {
          name: '快速特急 / 特急',
          short: '快特',
          color: '#dc2626',
          tier: 'rapid',
          isSpecial: true,
          specialTag: '快特',
          specialKind: 'special',
          stopNames: ['押上', '青砥'],
        },
        { name: '普通 Local', short: '普通', color: '#005aaa', tier: 'local' },
      ],
      throughTermini: [
        { name: '成田空港 (成田スカイアクセス・京成本線直通)', dir: 'down', tag: '直通', tiers: ['rapid'], stopNames: ['押上', '青砥'] },
        { name: '日本橋・品川・羽田空港 (都営浅草線・京急直通)', dir: 'up', tag: '直通' },
      ],
    },
    {
      match: /^京成本線$/,
      replaceServices: true,
      services: [
        {
          name: 'モーニングライナー / イブニングライナー',
          short: 'ライナー',
          color: '#1d4ed8',
          tier: 'express',
          isSpecial: true,
          specialTag: '特別',
          specialKind: 'special',
          stopNames: ['京成上野', '日暮里', '青砥', '京成船橋', '八千代台', '京成佐倉', '京成成田', '空港第2ビル', '成田空港'],
        },
        {
          name: '快速特急',
          short: '快特',
          color: '#dc2626',
          tier: 'rapid',
          isSpecial: true,
          specialTag: '快特',
          specialKind: 'special',
          stopNames: ['京成上野', '日暮里', '青砥', '京成高砂', '京成八幡', '京成船橋', '京成津田沼', '八千代台', '勝田台', '京成佐倉', '京成成田', '空港第2ビル', '成田空港'],
        },
        {
          name: '特急',
          short: '特急',
          color: '#ea580c',
          tier: 'rapid',
          stopNames: ['京成上野', '日暮里', '青砥', '京成高砂', '京成八幡', '京成船橋', '京成津田沼', '八千代台', '勝田台', '京成佐倉', '大佐倉', '京成酒々井', '宗吾参道', '公津の杜', '京成成田', '空港第2ビル', '成田空港'],
        },
        {
          name: '快速',
          short: '快速',
          color: '#ec4899',
          tier: 'rapid',
          stopNames: ['京成上野', '日暮里', '千住大橋', '青砥', '京成高砂', '京成小岩', '京成八幡', '東中山', '京成船橋', '船橋競馬場', '京成津田沼', '京成大久保', '実籾', '八千代台', '京成大和田', '勝田台', '志津', 'ユーカリが丘', '京成臼井', '京成佐倉', '大佐倉', '京成酒々井', '宗吾参道', '公津の杜', '京成成田', '空港第2ビル', '成田空港'],
        },
        { name: '普通 Local', short: '普通', color: '#005aaa', tier: 'local' },
      ],
      throughTermini: [],
    },
    {
      match: /^京成(金町|千葉|千原|松戸|東成田)線$/,
      replaceServices: true,
      services: [
        { name: '普通 Local', short: '普通', color: '#005aaa', tier: 'local' },
      ],
      throughTermini: [],
    },
    {
      match: /^北総線$/,
      replaceServices: true,
      services: [
        { name: '普通 Local', short: '普通', color: '#0284c7', tier: 'local' },
      ],
      throughTermini: [
        { name: '押上・日本橋・羽田空港 (京成・都営浅草線直通)', dir: 'up', tag: '直通' },
      ],
    },
    {
      match: /西武|東武/,
      services: [
        { name: '特急 Laview / スペーシアX', short: '特急SP', color: '#d97706', tier: 'express', isSpecial: true, specialTag: '特別', specialKind: 'special' },
        { name: 'TJライナー / S-TRAIN', short: 'ライナー', color: '#7c3aed', tier: 'express', isSpecial: true, specialTag: '特別', specialKind: 'special' },
      ],
      throughTermini: [
        { name: '東武日光 / 鬼怒川温泉', dir: 'down', tag: '直通' },
        { name: '渋谷・横浜 (直通)', dir: 'up', tag: '直通' },
      ],
    },
    {
      match: /近鉄|近畿日本鉄道/,
      matchOp: true,
      services: [
        { name: '名阪特急 ひのとり', short: 'ひのとり', color: '#be123c', tier: 'express', isSpecial: true, specialTag: '特急', specialKind: 'special' },
        { name: '観光特急 しまかぜ / あをによし', short: 'しまかぜ', color: '#db2777', tier: 'express', isSpecial: true, specialTag: '観光', specialKind: 'tourist' },
      ],
      throughTermini: [
        { name: '賢島 / 近鉄名古屋', dir: 'down', tag: '直通' },
        { name: '大阪難波 / 京都', dir: 'up', tag: '直通' },
      ],
    },
    {
      match: /名鉄|名古屋鉄道/,
      matchOp: true,
      services: [
        { name: '特急 ミュースカイ (全車特別車)', short: 'ミュースカイ', color: '#e11d48', tier: 'express', isSpecial: true, specialTag: '特急', specialKind: 'special' },
        { name: '快速特急 / 特急 (一部特別車)', short: '快特', color: '#dc2626', tier: 'rapid', isSpecial: true, specialTag: '特別', specialKind: 'special' },
      ],
      throughTermini: [
        { name: '中部国際空港', dir: 'down', tag: '直通' },
        { name: '名鉄岐阜 / 豊橋', dir: 'up', tag: '直通' },
      ],
    },
    {
      match: /南海電気鉄道空港線/,
      replaceServices: true,
      services: [
        {
          name: '特急 ラピート',
          short: 'ラピート',
          color: '#4338ca',
          tier: 'express',
          isSpecial: true,
          specialTag: '特急',
          specialKind: 'special',
          stopNames: ['泉佐野', 'りんくうタウン', '関西空港'],
        },
        { name: '空港急行', short: '空港急行', color: '#ea580c', tier: 'rapid' },
        { name: '普通 (南海空港線)', short: '普通', color: '#475569', tier: 'local' },
      ],
      throughTermini: [
        { name: 'なんば (南海本線直通)', dir: 'up', tag: '直通' },
      ],
    },
    {
      match: /^南海本線$/,
      replaceServices: true,
      services: [
        {
          name: '特急 サザン',
          short: 'サザン',
          color: '#16a34a',
          tier: 'express',
          isSpecial: true,
          specialTag: '特急',
          specialKind: 'special',
          stopNames: ['なんば', '新今宮', '天下茶屋', '堺', '岸和田', '泉佐野', '尾崎', 'みさき公園', '和歌山大学前', '和歌山市'],
        },
        {
          name: '急行',
          short: '急行',
          color: '#ea580c',
          tier: 'rapid',
          stopNames: ['なんば', '新今宮', '天下茶屋', '堺', '羽衣', '泉大津', '春木', '岸和田', '貝塚', '泉佐野', '尾崎', 'みさき公園', '和歌山大学前', '和歌山市'],
        },
        {
          name: '区間急行',
          short: '区急',
          color: '#0284c7',
          tier: 'rapid',
          stopNames: ['なんば', '新今宮', '天下茶屋', '堺', '羽衣', '泉大津', '春木', '岸和田', '貝塚', '泉佐野', '羽倉崎', '吉見ノ里', '岡田浦', '樽井', '尾崎', '鳥取ノ荘', '箱作', '淡輪', 'みさき公園', '孝子', '和歌山大学前', '紀ノ川', '和歌山市'],
        },
        { name: '普通 Local', short: '普通', color: '#0072bc', tier: 'local' },
      ],
      throughTermini: [
        {
          name: '和歌山港 (和歌山港線直通)',
          dir: 'down',
          tag: '直通',
          svcShorts: ['サザン'],
          stopNames: ['なんば', '新今宮', '天下茶屋', '堺', '岸和田', '泉佐野', '尾崎', 'みさき公園', '和歌山大学前', '和歌山市'],
        },
      ],
    },
    {
      match: /^高野線$/,
      opMatch: /南海/,
      replaceServices: true,
      services: [
        {
          name: '特急 こうや / りんかん',
          short: 'こうや',
          color: '#dc2626',
          tier: 'express',
          isSpecial: true,
          specialTag: '特急',
          specialKind: 'special',
          stopNames: ['なんば', '新今宮', '天下茶屋', '堺東', '金剛', '河内長野', '林間田園都市', '橋本', '極楽橋'],
        },
        {
          name: '急行',
          short: '急行',
          color: '#ea580c',
          tier: 'rapid',
          stopNames: ['なんば', '新今宮', '天下茶屋', '堺東', '北野田', '金剛', '滝谷', '千代田', '河内長野', '三日市町', '美加の台', '千早口', '天見', '紀見峠', '林間田園都市', '御幸辻', '橋本', '紀伊清水', '学文路', '九度山', '高野下', '下古沢', '上古沢', '紀伊細川', '紀伊神谷', '極楽橋'],
        },
        { name: '各駅停車 Local', short: '各停', color: '#16a34a', tier: 'local' },
      ],
      throughTermini: [
        { name: '極楽橋 / 橋本', dir: 'down', tag: '直通', tiers: ['express', 'rapid'], stopNames: ['なんば', '新今宮', '天下茶屋', '堺東', '金剛', '河内長野', '林間田園都市', '橋本'] },
      ],
    },
    {
      match: /^(高師浜線|多奈川線|加太線|汐見橋線|和歌山港線|南海泉北線|泉北高速鉄道線)$/,
      replaceServices: true,
      services: [
        { name: '普通 Local', short: '普通', color: '#16a34a', tier: 'local' },
      ],
      throughTermini: [],
    },
    {
      match: /阪急/,
      matchOp: true,
      services: [
        { name: '京とれいん 雅洛', short: '京とれいん', color: '#b45309', tier: 'express', isSpecial: true, specialTag: '観光', specialKind: 'tourist' },
        { name: 'PRiVACE (座席指定車)', short: 'PRiVACE', color: '#7c2d12', tier: 'express', isSpecial: true, specialTag: '特別', specialKind: 'special' },
      ],
      throughTermini: [
        { name: '京都河原町', dir: 'up', tag: '直通' },
        { name: '大阪梅田 / 神戸三宮', dir: 'down', tag: '直通' },
      ],
    },
    {
      match: /阪神/,
      matchOp: true,
      services: [
        { name: '直通特急', short: '直特', color: '#dc2626', tier: 'rapid', isSpecial: true, specialTag: '直通', specialKind: 'through' },
        { name: '快速急行 (阪神なんば線)', short: '快急', color: '#0284c7', tier: 'rapid', isSpecial: true, specialTag: '直通', specialKind: 'through' },
      ],
      throughTermini: [
        { name: '山陽姫路 (山陽電鉄直通)', dir: 'down', tag: '直通' },
        { name: '近鉄奈良 (近鉄直通)', dir: 'up', tag: '直通' },
      ],
    },
    {
      match: /京阪/,
      matchOp: true,
      services: [
        { name: 'ライナー (プレミアムカー)', short: 'ライナー', color: '#b45309', tier: 'express', isSpecial: true, specialTag: '特別', specialKind: 'special' },
        { name: '快速特急 洛楽', short: '洛楽', color: '#dc2626', tier: 'express', isSpecial: true, specialTag: '特急', specialKind: 'special' },
      ],
      throughTermini: [
        { name: '出町柳', dir: 'up', tag: '直通' },
        { name: '淀屋橋 / 中之島', dir: 'down', tag: '直通' },
      ],
    },
    {
      match: /西鉄|西日本鉄道/,
      matchOp: true,
      services: [
        { name: '特急 (天神大牟田線)', short: '特急', color: '#dc2626', tier: 'rapid', isSpecial: true, specialTag: '特急', specialKind: 'special' },
        { name: '観光列車 THE RAIL KITCHEN CHIKUGO', short: '観光', color: '#db2777', tier: 'express', isSpecial: true, specialTag: '観光', specialKind: 'tourist' },
      ],
      throughTermini: [
        { name: '大牟田', dir: 'down', tag: '直通' },
        { name: '西鉄福岡 (天神)', dir: 'up', tag: '直通' },
      ],
    },
  ];

  const matchedRule = SPECIAL_LINE_SERVICES.find(
    (r) => (r.matchOp ? r.match.test(`${op} ${name}`) : r.match.test(name)) && (!r.opMatch || r.opMatch.test(op))
  );
  if (matchedRule) {
    if (matchedRule.replaceServices) {
      return {
        ...baseProfile,
        services: matchedRule.services,
        throughTermini: matchedRule.throughTermini || [],
      };
    }
    const merged = [...(baseProfile.services || [])];
    matchedRule.services.forEach((sv) => {
      if (!merged.some((x) => x.short === sv.short)) {
        merged.unshift(sv);
      }
    });
    return {
      ...baseProfile,
      services: merged,
      throughTermini: matchedRule.throughTermini || [],
    };
  }

  if (
    ['jr', 'private', 'third_sector'].includes(baseProfile.categoryKey) &&
    !/山手線|大阪環状線|千歳線|空港線|北総線|高師浜線|東羽衣|緩行線|京成(金町|千葉|千原|松戸|東成田)線/.test(name) &&
    stCount >= 6
  ) {
    const merged = [...(baseProfile.services || [])];
    if (!merged.some((x) => x.isSpecial)) {
      merged.push({
        name: '臨時・区間快速 Extra',
        short: '臨時快',
        color: '#dc2626',
        tier: 'rapid',
        isSpecial: true,
        specialTag: '臨時',
        specialKind: 'extra',
      });
    }
    return {
      ...baseProfile,
      services: merged,
      throughTermini: [],
    };
  }

  return baseProfile;
}

function normLineKey(name) {
  return String(name || '')
    .split('[')[0]
    .replace(/\s*[（(][^()（）]*[）)]/g, '')
    .replace(/^(JR|東京メトロ|都営地下鉄|都営|Osaka\s*Metro|大阪市高速電気軌道|名古屋鉄道|名鉄|阪急電鉄|阪急|近畿日本鉄道|近鉄|京阪電気鉄道|京阪|阪神電気鉄道|阪神)\s*/i, '')
    .replace(/(地下鉄|電鉄|鉄道|本線|線)/g, '')
    .replace(/\s+/g, '')
    .trim();
}

function pointToSegmentsDistDeg(lat, lng, segs) {
  let best = Infinity;
  for (let si = 0; si < segs.length; si++) {
    const seg = segs[si];
    if (!Array.isArray(seg) || seg.length < 2) continue;
    for (let pi = 0; pi < seg.length - 1; pi++) {
      const a = seg[pi];
      const b = seg[pi + 1];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((lat - a[0]) * dx + (lng - a[1]) * dy) / l2)) : 0;
      const d = Math.hypot(lat - (a[0] + t * dx), lng - (a[1] + t * dy));
      if (d < best) best = d;
    }
  }
  return best;
}

const CANONICAL_MODE_B_CORRIDORS = {
  横須賀線: {
    op: '東日本',
    bb: [35.20, 139.48, 35.72, 139.80],
    names: ['東京', '新橋', '品川', '西大井', '武蔵小杉', '新川崎', '横浜', '保土ヶ谷', '東戸塚', '戸塚', '大船', '北鎌倉', '鎌倉', '逗子', '東逗子', '田浦', '横須賀', '衣笠', '久里浜'],
  },
  総武本線: {
    op: '東日本',
    bb: [35.58, 139.74, 35.78, 140.88],
    names: ['東京', '新日本橋', '馬喰町', '錦糸町', '新小岩', '市川', '船橋', '津田沼', '稲毛', '千葉', '東千葉', '都賀', '四街道', '物井', '佐倉', '南酒々井', '榎戸', '八街', '日向', '成東', '松尾', '横芝', '飯倉', '八日市場', '干潟', '旭', '飯岡', '倉橋', '猿田', '松岸', '銚子'],
  },
  '中央・総武緩行線': {
    op: '東日本',
    bb: [35.58, 139.54, 35.76, 140.16],
    names: ['三鷹', '吉祥寺', '西荻窪', '荻窪', '阿佐ケ谷', '高円寺', '中野', '東中野', '大久保', '新宿', '代々木', '千駄ケ谷', '信濃町', '四ツ谷', '市ケ谷', '飯田橋', '水道橋', '御茶ノ水', '秋葉原', '浅草橋', '両国', '錦糸町', '亀戸', '平井', '新小岩', '小岩', '市川', '本八幡', '下総中山', '西船橋', '船橋', '東船橋', '津田沼', '幕張本郷', '幕張', '新検見川', '稲毛', '西千葉', '千葉'],
  },
  押上線: {
    op: '京成',
    bb: [35.70, 139.80, 35.76, 139.87],
    names: ['押上', '京成曳舟', '八広', '四ツ木', '京成立石', '青砥'],
  },
  北総線: {
    op: '北総',
    bb: [35.74, 139.85, 35.82, 140.22],
    names: ['京成高砂', '新柴又', '矢切', '北国分', '秋山', '東松戸', '松飛台', '大町', '新鎌ヶ谷', '西白井', '白井', '小室', '千葉ニュータウン中央', '印西牧の原', '印旛日本医大'],
  },
  阪和線: {
    op: '西日本',
    bb: [34.20, 135.16, 34.67, 135.55],
    names: ['天王寺', '美章園', '南田辺', '鶴ヶ丘', '長居', '我孫子町', '杉本町', '浅香', '堺市', '三国ケ丘', '百舌鳥', '上野芝', '津久野', '鳳', '富木', '北信太', '信太山', '和泉府中', '久米田', '下松', '東岸和田', '東貝塚', '和泉橋本', '東佐野', '熊取', '日根野', '長滝', '新家', '和泉砂川', '和泉鳥取', '山中渓', '紀伊', '六十谷', '紀伊中ノ島', '和歌山'],
  },
  阪和線東羽衣支線: {
    op: '西日本',
    bb: [34.52, 135.43, 34.55, 135.47],
    names: ['鳳', '東羽衣'],
  },
  東海道本線: {
    op: '西日本',
    bb: [34.66, 135.15, 35.35, 136.32],
    names: ['米原', '彦根', '南彦根', '河瀬', '稲枝', '能登川', '安土', '近江八幡', '篠原', '野洲', '守山', '栗東', '草津', '南草津', '瀬田', '石山', '膳所', '大津', '山科', '京都', '西大路', '桂川', '向日町', '長岡京', '山崎', '島本', '高槻', '摂津富田', 'JR総持寺', '茨木', '千里丘', '岸辺', '吹田', '東淀川', '新大阪', '大阪', '塚本', '尼崎', '立花', '甲子園口', '西宮', 'さくら夙川', '芦屋', '甲南山手', '摂津本山', '住吉', '六甲道', '摩耶', '灘', '三ノ宮', '元町', '神戸'],
  },
  南海本線: {
    op: '南海',
    bb: [34.21, 135.13, 34.68, 135.52],
    names: ['なんば', '新今宮', '天下茶屋', '岸里玉出', '粉浜', '住吉大社', '住ノ江', '七道', '堺', '湊', '石津川', '諏訪ノ森', '浜寺公園', '羽衣', '高石', '北助松', '松ノ浜', '泉大津', '忠岡', '春木', '和泉大宮', '岸和田', '蛸地蔵', '貝塚', '二色浜', '鶴原', '井原里', '泉佐野', '羽倉崎', '吉見ノ里', '岡田浦', '樽井', '尾崎', '鳥取ノ荘', '箱作', '淡輪', 'みさき公園', '孝子', '和歌山大学前', '紀ノ川', '和歌山市'],
  },
  高野線: {
    op: '南海',
    bb: [34.21, 135.45, 34.68, 135.65],
    names: ['なんば', '今宮戎', '新今宮', '萩ノ茶屋', '天下茶屋', '岸里玉出', '帝塚山', '住吉東', '沢ノ町', '我孫子前', '浅香山', '堺東', '三国ケ丘', '百舌鳥八幡', '中百舌鳥', '白鷺', '初芝', '萩原天神', '北野田', '狭山', '大阪狭山市', '金剛', '滝谷', '千代田', '河内長野', '三日市町', '美加の台', '千早口', '天見', '紀見峠', '林間田園都市', '御幸辻', '橋本', '紀伊清水', '学文路', '九度山', '高野下', '下古沢', '上古沢', '紀伊細川', '紀伊神谷', '極楽橋'],
  },
  大和路線: {
    op: '西日本',
    bb: [34.55, 135.47, 34.78, 135.90],
    names: ['JR難波', '今宮', '新今宮', '天王寺', '東部市場前', '平野', '加美', '久宝寺', '八尾', '志紀', '柏原', '高井田', '河内堅上', '三郷', '王寺', '法隆寺', '大和小泉', '郡山', '奈良', '平城山', '木津', '加茂'],
  },
};

function resolveCanonicalStations(lineName, spec, allStationsData) {
  if (!spec || !allStationsData?.s?.length) return [];
  const { o: opsArr = [], l: linesArr = [], c: catsArr = [], s: stArr = [] } = allStationsData;
  const [minLa, minLn, maxLa, maxLn] = spec.bb;
  const candidatesByNorm = new Map();
  for (let idx = 0; idx < stArr.length; idx++) {
    const row = stArr[idx];
    const lat = row[1];
    const lng = row[2];
    if (lat < minLa || lat > maxLa || lng < minLn || lng > maxLn) continue;
    const nmNorm = normStationCmp(row[0]);
    if (!nmNorm) continue;
    if (!candidatesByNorm.has(nmNorm)) candidatesByNorm.set(nmNorm, []);
    candidatesByNorm.get(nmNorm).push({ row, idx });
  }
  const out = [];
  spec.names.forEach((targetName) => {
    const nn = normStationCmp(targetName);
    const list = candidatesByNorm.get(nn);
    if (!list?.length) return;
    let best = list[0];
    let bestScore = -999;
    list.forEach((item) => {
      const { row } = item;
      const stLines = (row[3] || []).map((li) => linesArr[li]).filter(Boolean);
      const stOps = (row[4] || []).map((oi) => opsArr[oi]).filter(Boolean);
      let sc = 0;
      if (stLines.includes(lineName)) sc += 10;
      if (spec.op && stOps.some((o) => o.includes(spec.op))) sc += 6;
      if (row[0] === targetName) sc += 3;
      sc -= stOps.length * 0.25;
      if (sc > bestScore) {
        bestScore = sc;
        best = item;
      }
    });
    const { row, idx } = best;
    const opNames = (row[4] || []).map((oi) => opsArr[oi]).filter(Boolean);
    const lineList = (row[3] || []).map((li) => linesArr[li]).filter(Boolean);
    if (!lineList.includes(lineName)) lineList.unshift(lineName);
    out.push({
      idx,
      id: `allst_${idx}`,
      name: targetName,
      nameEn: row[6] || '',
      lat: row[1],
      lng: row[2],
      lines: lineList,
      ops: opNames,
      cat: catsArr[row[5]] || 'private',
    });
  });
  return out;
}

export function getOrderedStationsForLine(line, allStationsData) {
  if (!line) return [];
  const lineName = line.n || line.zh;
  if (!lineName) return [];
  if (lineName === '東京モノレール') {
    return URBAN_RAIL_STOPS.TOKYO_MONO.map((st, idx) => ({ ...st, idx, lines: ['東京モノレール'], ops: ['東京モノレール'], cat: 'mono_other' }));
  }
  if (lineName === 'ポートライナー') {
    return URBAN_RAIL_STOPS.KOBE_PORTLINER.map((st, idx) => ({ ...st, idx, lines: ['ポートライナー'], ops: ['神戸新交通'], cat: 'mono_other' }));
  }
  const canonSpec = CANONICAL_MODE_B_CORRIDORS[lineName];
  if (canonSpec && allStationsData?.s?.length) {
    const lineOp = String(line.o || '');
    const opMatches = lineName === '東海道本線' ? lineOp.includes(canonSpec.op) : !lineOp || lineOp.includes(canonSpec.op);
    if (opMatches) {
      const canonStations = resolveCanonicalStations(lineName, canonSpec, allStationsData);
      if (canonStations.length >= Math.min(2, canonSpec.names.length)) {
        return canonStations;
      }
    }
  }
  const isShkLine = line.c === 'shinkansen' || /新幹線/.test(lineName);
  if (isShkLine) {
    const code = line.code || SHK_NAME_TO_CODE[lineName] || SHK_NAME_TO_CODE[line.zh];
    const corrIds = code ? SHINKANSEN_FULL_CORRIDORS[code] : null;
    if (corrIds?.length) {
      return corrIds
        .map((sid, idx) => {
          const st = SHINKANSEN_STATIONS[sid];
          if (!st) return null;
          return {
            idx,
            id: st.id,
            name: st.zh,
            nameJa: st.ja || st.zh,
            nameEn: st.en,
            lat: st.lat,
            lng: st.lng,
            isShk: true,
            major: Boolean(st.major),
            xfer: st.xfer || '',
            lines: st.lines || [],
            ops: [line.o || 'JR'],
            cat: 'shinkansen',
          };
        })
        .filter(Boolean);
    }
  }
  if (!allStationsData?.s?.length) return [];
  const { o: opsArr = [], l: linesArr = [], c: catsArr = [], s: stArr = [] } = allStationsData;
  const targetIdxs = new Set();
  const exactIdx = linesArr.indexOf(lineName);
  if (exactIdx >= 0) targetIdxs.add(exactIdx);
  let matchedByRaw = false;
  if (targetIdxs.size === 0 && line.rawName && line.rawName !== lineName) {
    const rawIdx = linesArr.indexOf(line.rawName);
    if (rawIdx >= 0) {
      targetIdxs.add(rawIdx);
      matchedByRaw = true;
    }
  }

  const bb = line.bb;
  const pad = 0.08;
  const pushRow = (arr, row, idx) => {
    const opNames = (row[4] || []).map((oi) => opsArr[oi]).filter(Boolean);
    arr.push({
      idx,
      id: `allst_${idx}`,
      name: row[0],
      nameEn: row[6] || '',
      lat: row[1],
      lng: row[2],
      lines: (row[3] || []).map((li) => linesArr[li]).filter(Boolean),
      ops: opNames,
      cat: catsArr[row[5]] || 'private',
    });
  };

  let cands = [];
  if (targetIdxs.size > 0) {
    for (let idx = 0; idx < stArr.length; idx++) {
      const row = stArr[idx];
      if (!row[3]?.some((li) => targetIdxs.has(li))) continue;
      if (/(ちんちん電車|のりば$)/.test(String(row[0] || ''))) continue;
      if (isBypassExcludedLine(row[0], lineName)) continue;
      const lat = row[1];
      const lng = row[2];
      if (bb && (lat < bb[0] - pad || lat > bb[2] + pad || lng < bb[1] - pad || lng > bb[3] + pad)) {
        continue;
      }
      pushRow(cands, row, idx);
    }

    if (cands.length === 0) {
      for (let idx = 0; idx < stArr.length; idx++) {
        const row = stArr[idx];
        if (!row[3]?.some((li) => targetIdxs.has(li))) continue;
        if (/(ちんちん電車|のりば$)/.test(String(row[0] || ''))) continue;
        if (isBypassExcludedLine(row[0], lineName)) continue;
        pushRow(cands, row, idx);
      }
    }
    if (matchedByRaw && line.o && cands.length > 0) {
      const opHint = String(line.o || '').slice(0, 4);
      const opMatched = cands.filter(
        (s) =>
          !s.ops.length ||
          s.ops.some((o) => o.includes(opHint) || (o && line.o.includes(o.slice(0, 3))))
      );
      if (opMatched.length > 0) cands = opMatched;
    }
  }

  // Normalized line-name fallback (e.g. 都営地下鉄三田線 <-> 都営三田線)
  const kmEst = line.km || 0;
  const expectedMin =
    line.c === 'metro'
      ? Math.max(4, Math.floor(kmEst / 1.8))
      : line.c === 'lrt_tram'
      ? Math.max(4, Math.floor(kmEst / 1.5))
      : Math.max(2, Math.floor(kmEst / 7));

  if (cands.length < expectedMin) {
    const coreTarget = normLineKey(lineName);
    if (coreTarget.length >= 2) {
      const normIdxs = [];
      linesArr.forEach((ln, li) => {
        if (!targetIdxs.has(li) && normLineKey(ln) === coreTarget) {
          normIdxs.push(li);
        }
      });
      if (normIdxs.length > 0) {
        const seenNames = new Set(cands.map((c) => c.name));
        const opHint = String(line.o || '').slice(0, 4);
        for (let idx = 0; idx < stArr.length; idx++) {
          const row = stArr[idx];
          if (!row[3]?.some((li) => normIdxs.includes(li))) continue;
          const nm = String(row[0] || '');
          if (!nm || seenNames.has(nm) || /(ちんちん電車|のりば$)/.test(nm)) continue;
          if (isBypassExcludedLine(nm, lineName)) continue;
          const lat = row[1];
          const lng = row[2];
          if (bb && (lat < bb[0] - pad || lat > bb[2] + pad || lng < bb[1] - pad || lng > bb[3] + pad)) continue;
          const stOps = (row[4] || []).map((oi) => opsArr[oi]).filter(Boolean);
          if (opHint && stOps.length > 0) {
            const opOk = stOps.some((o) => o.includes(opHint) || line.o.includes(o.slice(0, 3)));
            if (!opOk) continue;
          }
          seenNames.add(nm);
          pushRow(cands, row, idx);
        }
      }
    }
  }

  // Prune any station tagged with this line whose coordinates lie > ~250m from the actual track geometry
  if (cands.length >= 4 && Array.isArray(line.s) && line.s.length > 0 && (cands.length > expectedMin || /環状|山手/.test(lineName))) {
    const onTrack = cands.filter((c) => pointToSegmentsDistDeg(c.lat, c.lng, line.s) <= 0.0024);
    if (onTrack.length >= Math.max(2, Math.floor(cands.length * 0.75))) {
      cands = onTrack;
    }
  }

  // Spatial track-proximity enrichment when OSM relation tags missed station links (or joint JR/Metro hubs)
  if (!isShkLine && line.c !== 'shinkansen' && (cands.length < 2 || cands.length < expectedMin) && Array.isArray(line.s) && line.s.length > 0) {
    let minLa = bb ? bb[0] : Infinity;
    let minLn = bb ? bb[1] : Infinity;
    let maxLa = bb ? bb[2] : -Infinity;
    let maxLn = bb ? bb[3] : -Infinity;
    let segCount = 0;
    for (const seg of line.s) {
      if (!Array.isArray(seg) || seg.length < 2) continue;
      segCount += seg.length - 1;
      if (!bb) {
        for (const p of seg) {
          if (p[0] < minLa) minLa = p[0];
          if (p[0] > maxLa) maxLa = p[0];
          if (p[1] < minLn) minLn = p[1];
          if (p[1] > maxLn) maxLn = p[1];
        }
      }
    }
    if (segCount >= 1 && Number.isFinite(minLa)) {
      const isCableLine = line.c === 'cable_ropeway' || line.c === 'lrt_tram';
      const tol = isCableLine ? 0.0020 : line.c === 'jr' ? 0.00075 : 0.0014;
      const boxPad = 0.0035;
      const lineOp = String(line.o || '');
      const hasSpecificOp = Boolean(lineOp && !/^(日本鉄道|JR|観光ロープウェイ・纜車)$/.test(lineOp));
      const seenNames = new Set(cands.map((c) => c.name));
      for (let idx = 0; idx < stArr.length; idx++) {
        const row = stArr[idx];
        const lat = row[1];
        const lng = row[2];
        if (lat < minLa - boxPad || lat > maxLa + boxPad || lng < minLn - boxPad || lng > maxLn + boxPad) continue;
        const stCat = catsArr[row[5]] || 'private';
        if (line.c !== 'cable_ropeway' && stCat === 'cable_ropeway') continue;
        if (line.c === 'jr' && stCat === 'metro') continue;
        const stOps = (row[4] || []).map((oi) => opsArr[oi]).filter(Boolean);
        const opOk =
          !hasSpecificOp ||
          stOps.length === 0 ||
          stOps.some((o) => o === lineOp || o.includes(lineOp.slice(0, 4)) || lineOp.includes(o.slice(0, 4)));
        const nm = String(row[0] || '');
        if (!nm || seenNames.has(nm) || /(ちんちん電車|のりば$)/.test(nm)) continue;
        if (isBypassExcludedLine(nm, lineName)) continue;

        let minDist = Infinity;
        for (let si = 0; si < line.s.length; si++) {
          const seg = line.s[si];
          for (let pi = 0; pi < seg.length - 1; pi++) {
            const a = seg[pi];
            const b = seg[pi + 1];
            if (Math.max(a[0], b[0]) < lat - tol || Math.min(a[0], b[0]) > lat + tol) continue;
            if (Math.max(a[1], b[1]) < lng - tol || Math.min(a[1], b[1]) > lng + tol) continue;
            const dx = b[0] - a[0];
            const dy = b[1] - a[1];
            const l2 = dx * dx + dy * dy;
            const t = l2 > 0 ? Math.max(0, Math.min(1, ((lat - a[0]) * dx + (lng - a[1]) * dy) / l2)) : 0;
            const d = Math.hypot(lat - (a[0] + t * dx), lng - (a[1] + t * dy));
            if (d < minDist) minDist = d;
          }
        }
        if (line.c === 'jr') {
          if (!opOk) continue;
        } else if (line.c === 'metro' && stCat === 'jr') {
          if (!opOk && minDist > 0.00095) continue;
        } else if (!opOk) {
          if (!(cands.length < 2 && minDist <= 0.0009)) continue;
        }
        if (minDist > tol) continue;
        seenNames.add(nm);
        pushRow(cands, row, idx);
      }
    }
  }
  cands = cands.filter((c) => !isBypassExcludedLine(c.name, lineName));
  if (cands.length <= 2) return cands;

  // Prefer matching operator if > 1 operator runs separate sections with identical name (preserve empty ops)
  if (line.o && cands.length > 5) {
    const opFiltered = cands.filter((s) => !s.ops.length || s.ops.includes(line.o));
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

  // Single-track continuous line: order directly by projected arc-length along line.s[0]
  if (Array.isArray(line.s) && line.s.length === 1 && line.s[0]?.length >= 2) {
    const poly = line.s[0];
    const cum = [0];
    for (let i = 1; i < poly.length; i++) {
      cum.push(cum[i - 1] + haversineKm(poly[i - 1], poly[i]));
    }
    let covered = 0;
    const projected = cands.map((st) => {
      let bestArc = 0;
      let bestD = Infinity;
      for (let i = 0; i < poly.length - 1; i++) {
        const a = poly[i];
        const b = poly[i + 1];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const l2 = dx * dx + dy * dy;
        const t = l2 > 0 ? Math.max(0, Math.min(1, ((st.lat - a[0]) * dx + (st.lng - a[1]) * dy) / l2)) : 0;
        const d = haversineKm([st.lat, st.lng], [a[0] + t * dx, a[1] + t * dy]);
        if (d < bestD) {
          bestD = d;
          bestArc = cum[i] + t * (cum[i + 1] - cum[i]);
        }
      }
      if (bestD <= 2.0) covered += 1;
      return { st, arc: bestArc };
    });
    if (covered >= Math.ceil(cands.length * 0.8)) {
      projected.sort((a, b) => a.arc - b.arc);
      return projected.map((x) => x.st);
    }
  }

  // Axis + 3-pass nearest-neighbor ordering starting from a true line endpoint
  const minLat = Math.min(...cands.map((s) => s.lat));
  const maxLat = Math.max(...cands.map((s) => s.lat));
  const minLng = Math.min(...cands.map((s) => s.lng));
  const maxLng = Math.max(...cands.map((s) => s.lng));
  const dLat = maxLat - minLat;
  const dLng = maxLng - minLng;

  const sortedAxis = [...cands].sort((a, b) => (dLat >= dLng ? a.lat - b.lat : a.lng - b.lng));
  if (sortedAxis.length <= 4) return sortedAxis;

  const runGreedy = (startIdx) => {
    const remaining = new Set(sortedAxis.map((_, i) => i));
    const idxOrder = [startIdx];
    let cur = startIdx;
    remaining.delete(cur);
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
      idxOrder.push(best);
    }
    return idxOrder;
  };

  const pass1 = runGreedy(0);
  const tipStart = pass1[pass1.length - 1];
  const pass2 = runGreedy(tipStart);
  const pass3 = runGreedy(pass2[pass2.length - 1]);
  const pathLen = (arr) => {
    let tot = 0;
    for (let i = 1; i < arr.length; i++) {
      const a = sortedAxis[arr[i - 1]];
      const b = sortedAxis[arr[i]];
      tot += Math.hypot(b.lat - a.lat, b.lng - a.lng);
    }
    return tot;
  };
  const bestPass = pathLen(pass3) < pathLen(pass2) ? pass3 : pass2;
  const ordered = bestPass.map((i) => sortedAxis[i]);
  const first = ordered[0];
  const last = ordered[ordered.length - 1];
  const forwardOk = dLat >= dLng ? first.lat <= last.lat : first.lng <= last.lng;
  const result = forwardOk ? ordered : ordered.reverse();
  if (lineName === '京成本線' && result.length >= 2) {
    const nLen = result.length;
    if (result[nLen - 1]?.name === '空港第2ビル' && result[nLen - 2]?.name === '成田空港') {
      const tmp = result[nLen - 1];
      result[nLen - 1] = result[nLen - 2];
      result[nLen - 2] = tmp;
    } else if (result[0]?.name === '空港第2ビル' && result[1]?.name === '成田空港') {
      const tmp = result[0];
      result[0] = result[1];
      result[1] = tmp;
    }
  }
  return result;
}

export function findNearestStationOnLine(orderedStations, lat, lng) {
  if (!orderedStations?.length) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    const midIdx = Math.floor(orderedStations.length / 2);
    return { station: orderedStations[midIdx], idx: midIdx, distKm: null };
  }
  let bestIdx = -1;
  let bestKm = Infinity;
  for (let i = 0; i < orderedStations.length; i++) {
    const st = orderedStations[i];
    if (!Number.isFinite(st?.lat) || !Number.isFinite(st?.lng)) continue;
    const d = haversineKm([lat, lng], [st.lat, st.lng]);
    if (d < bestKm) {
      bestKm = d;
      bestIdx = i;
    }
  }
  if (bestIdx < 0) {
    const midIdx = Math.floor(orderedStations.length / 2);
    return { station: orderedStations[midIdx], idx: midIdx, distKm: null };
  }
  return {
    station: orderedStations[bestIdx],
    idx: bestIdx,
    distKm: Math.round(bestKm * 10) / 10,
  };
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
  customEndTravelIdx = null,
  throughDest = '',
  firstMin = 0,
  lastMin = 1500,
}) {
  if (!orderedStations?.length || orderedStations.length < 2 || currentIdx < 0 || currentIdx >= orderedStations.length) {
    return null;
  }

  const catKey = profile?.categoryKey || 'jr';
  const sinuosity = catKey === 'shinkansen' ? 1.14 : catKey === 'cable_ropeway' ? 1.05 : 1.16;
  const tier = service?.tier || 'local';
  let speedKmh = 48;
  let dwellMin = 0.55;
  let minLegMin = 1.6;

  if (catKey === 'shinkansen') {
    const baseMax = profile?.maxSpeedKmh || 260;
    speedKmh = tier === 'express' ? baseMax * 0.74 : tier === 'rapid' ? baseMax * 0.65 : baseMax * 0.56;
    dwellMin = 1.8;
    minLegMin = 2.5;
  } else if (catKey === 'cable_ropeway') {
    speedKmh = 14;
    dwellMin = 1.0;
    minLegMin = 3.0;
  } else if (catKey === 'lrt_tram') {
    speedKmh = 20;
    dwellMin = 0.5;
    minLegMin = 1.5;
  } else if (catKey === 'metro' || catKey === 'mono_other') {
    speedKmh = 38;
    dwellMin = 0.5;
    minLegMin = 1.5;
  } else {
    speedKmh =
      (profile?.maxSpeedKmh || 0) >= 150 && tier === 'express'
        ? 105
        : (profile?.maxSpeedKmh || 0) >= 130 && tier === 'express'
        ? 92
        : tier === 'express'
        ? 82
        : tier === 'rapid'
        ? 62
        : 48;
    dwellMin = tier === 'express' ? 1.0 : tier === 'rapid' ? 0.7 : 0.55;
    minLegMin = tier === 'express' ? 2.0 : tier === 'rapid' ? 1.8 : 1.6;
  }

  const calcLeg = (a, b) => {
    if (catKey === 'shinkansen') {
      const seg = getShinkansenSegmentInfo(a?.id, b?.id);
      if (seg) {
        return { distKm: seg.km, mins: seg.mins, isMini: Boolean(seg.mini) };
      }
    }
    const rawKm =
      Number.isFinite(a?.lat) && Number.isFinite(a?.lng) && Number.isFinite(b?.lat) && Number.isFinite(b?.lng)
        ? haversineKm([a.lat, a.lng], [b.lat, b.lng]) * sinuosity
        : 2.5;
    const distKm = Math.max(0.2, rawKm);
    const mins = Math.max(minLegMin, (distKm / Math.max(10, speedKmh)) * 60);
    return { distKm, mins, isMini: false };
  };

  const getShkStopPenalty = (isMini) => {
    if (isMini) return 1.5;
    if (tier === 'express') return 2.0;
    if (tier === 'rapid') return 3.0;
    return 4.5;
  };

  const isReverse = direction === 'up' || direction === 'dirB';

  if (isCircle && orderedStations.length >= 3) {
    const len = orderedStations.length;
    const maxSteps =
      customEndTravelIdx != null && customEndTravelIdx >= 2 && customEndTravelIdx < len
        ? customEndTravelIdx
        : len;
    const isFullLoop = maxSteps === len;
    const stops = [];
    let tFwd = 0;
    let cumKm = 0;
    let prevIntMin = 0;
    for (let step = 0; step <= maxSteps; step++) {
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
        if (step < maxSteps) tFwd += dwellMin;
      }
      stops.push({
        id: st.id || `c_${step}`,
        idx: st.idx,
        name: step === maxSteps && isFullLoop ? `${st.name} (環狀一周)` : st.name,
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
    const firstStop = stops[0];
    const lastStop = stops[stops.length - 1];
    return {
      originName: orderedStations[currentIdx].name,
      destinationName: isFullLoop
        ? (circleDestLabel || orderedStations[(currentIdx + (isReverse ? -Math.floor(len / 4) : Math.floor(len / 4)) + len) % len].name)
        : lastStop.name,
      throughDest: throughDest || '',
      stops,
      beforeCount: 0,
      beforeStopCount: 0,
      afterStopCount: stops.length,
      afterPassCount: 0,
      totalStopCount: stops.length,
      totalPassCount: 0,
      totalAfterMin: lastStop.offsetMin,
      totalAfterKm: lastStop.distKm,
      totalRunMin: lastStop.offsetMin - firstStop.offsetMin,
      originTimeStr: firstStop.timeStr,
      terminusTimeStr: lastStop.timeStr,
    };
  }

  const travelList = isReverse ? [...orderedStations].reverse() : orderedStations;
  const curPos = isReverse ? orderedStations.length - 1 - currentIdx : currentIdx;
  if (curPos < 0 || curPos >= travelList.length) return null;

  const stopSet = new Set();
  let spanStart = 0;
  let spanEnd = travelList.length - 1;

  const hasStopNamesWhitelist = !Array.isArray(service?.stopIds) && Array.isArray(service?.stopNames) && service.stopNames.length > 0;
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
  } else if (hasStopNamesWhitelist) {
    const allowedNames = normStopNameSet(service.stopNames);
    const idxs = [];
    travelList.forEach((st, i) => {
      if (allowedNames.has(normStationCmp(st.name))) {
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

  const isConvSpanCapped = !isCircle && catKey !== 'shinkansen' && !Array.isArray(service?.stopIds);
  if (isConvSpanCapped) {
    const maxSpan = tier === 'express' ? 75 : tier === 'rapid' ? 60 : 50;
    if (spanEnd - spanStart > maxSpan) {
      const half = Math.floor(maxSpan / 2);
      let newStart = Math.max(spanStart, curPos - half);
      let newEnd = Math.min(spanEnd, newStart + maxSpan);
      if (newEnd - newStart < maxSpan) {
        newStart = Math.max(spanStart, newEnd - maxSpan);
      }
      const snapHub = (target, lo, hi) => {
        if (target <= lo || target >= hi) return target;
        let best = target;
        let bestScore = -1;
        for (let k = Math.max(lo, target - 4); k <= Math.min(hi, target + 4); k++) {
          if (!stopSet.has(k)) continue;
          const st = travelList[k];
          const sc = (st?.major ? 10 : 0) + (st?.lines?.length || 0);
          if (sc > bestScore) {
            bestScore = sc;
            best = k;
          }
        }
        if (hasStopNamesWhitelist && !stopSet.has(best)) {
          let nearK = best;
          let nearD = Infinity;
          for (let k = lo; k <= hi; k++) {
            if (!stopSet.has(k)) continue;
            const d = Math.abs(k - target);
            if (d < nearD) {
              nearD = d;
              nearK = k;
            }
          }
          return nearK;
        }
        return best;
      };
      if (newStart > spanStart) {
        newStart = snapHub(newStart, spanStart, curPos);
        if (!hasStopNamesWhitelist) stopSet.add(newStart);
      }
      if (newEnd < spanEnd) {
        newEnd = snapHub(newEnd, curPos + 1, spanEnd);
        if (!hasStopNamesWhitelist) stopSet.add(newEnd);
      }
      spanStart = newStart;
      spanEnd = newEnd;
    }
  }

  if (customEndTravelIdx != null && customEndTravelIdx > curPos && customEndTravelIdx < travelList.length) {
    spanEnd = Math.min(spanEnd, customEndTravelIdx);
    if (!hasStopNamesWhitelist) stopSet.add(spanEnd);
    else if (!stopSet.has(spanEnd)) {
      let fallbackEnd = spanEnd;
      for (let k = spanEnd; k > curPos; k--) {
        if (stopSet.has(k)) {
          fallbackEnd = k;
          break;
        }
      }
      spanEnd = fallbackEnd;
    }
  }

  if (curPos >= spanEnd) return null;

  const offsetMap = new Map();
  const distMap = new Map();
  offsetMap.set(curPos, 0);
  distMap.set(curPos, 0);

  const convMaxRunMin = tier === 'express' ? 210 : tier === 'rapid' ? 155 : 145;
  const convMaxBackMin = Math.round(convMaxRunMin * 0.45);
  let tBack = 0;
  let prevBackInt = 0;
  let lastValidBackIdx = curPos;
  for (let i = curPos - 1; i >= spanStart; i--) {
    const leg = calcLeg(travelList[i + 1], travelList[i]);
    const stopPen =
      stopSet.has(i) && i > spanStart
        ? catKey === 'shinkansen'
          ? getShkStopPenalty(leg.isMini)
          : dwellMin
        : 0;
    const nextBack = tBack + leg.mins + stopPen;
    const nextBackInt = -Math.max(Math.abs(prevBackInt) + 1, Math.round(nextBack));
    if (firstMin > 0 && departureMin + nextBackInt < firstMin) break;
    if (isConvSpanCapped && Math.abs(nextBackInt) > convMaxBackMin) break;
    tBack = nextBack;
    prevBackInt = nextBackInt;
    offsetMap.set(i, nextBackInt);
    distMap.set(i, 0);
    lastValidBackIdx = i;
  }
  if (lastValidBackIdx > spanStart) {
    let clampedStart = curPos;
    for (let j = lastValidBackIdx; j <= curPos; j++) {
      if (stopSet.has(j)) {
        clampedStart = j;
        break;
      }
    }
    spanStart = clampedStart;
    stopSet.add(spanStart);
  }

  const backUsedMin = spanStart < curPos ? Math.abs(offsetMap.get(spanStart) || 0) : 0;
  const maxArrivalMin =
    catKey === 'shinkansen'
      ? 1445
      : Array.isArray(service?.stopIds) && lastMin < 1500
      ? lastMin + 135
      : lastMin < 1500
      ? lastMin + 45
      : 1600;
  let tFwd = 0;
  let cumKm = 0;
  let prevFwdInt = 0;
  let lastValidFwdStop = -1;
  for (let i = curPos + 1; i <= spanEnd; i++) {
    const leg = calcLeg(travelList[i - 1], travelList[i]);
    const nextCumKm = cumKm + leg.distKm;
    const nextFwdArr = tFwd + leg.mins;
    const intMin = Math.max(prevFwdInt + 1, Math.round(nextFwdArr));
    if (departureMin + intMin > maxArrivalMin) break;
    if (isConvSpanCapped && backUsedMin + intMin > convMaxRunMin && lastValidFwdStop > curPos) break;
    cumKm = nextCumKm;
    tFwd = nextFwdArr;
    prevFwdInt = intMin;
    offsetMap.set(i, intMin);
    distMap.set(i, Math.round(cumKm * 10) / 10);
    if (stopSet.has(i)) lastValidFwdStop = i;
    if (stopSet.has(i) && i < spanEnd) {
      tFwd += catKey === 'shinkansen' ? getShkStopPenalty(leg.isMini) : dwellMin;
    }
  }
  if (lastValidFwdStop <= curPos) return null;
  if (lastValidFwdStop < spanEnd) {
    spanEnd = lastValidFwdStop;
    stopSet.add(spanEnd);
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

  const beforeStopCount = stops.filter((s) => s.relPos === 'before' && s.isStop).length;
  const afterStops = stops.filter((s) => s.relPos === 'after' && s.isStop).length;
  const afterPassCount = stops.filter((s) => s.relPos === 'after' && !s.isStop).length;
  const totalStopCount = stops.filter((s) => s.isStop).length;
  const totalPassCount = stops.filter((s) => !s.isStop).length;
  const firstStop = stops[0];
  const lastStop = stops[stops.length - 1];
  if (catKey === 'shinkansen' && tier === 'express' && travelList.length >= 10) {
    if (afterStops <= 1 && lastStop.offsetMin < 15) return null;
  }
  return {
    originName: travelList[spanStart].name,
    destinationName: lastStop.name,
    throughDest: throughDest || '',
    stops,
    beforeCount: curPos - spanStart,
    beforeStopCount,
    afterStopCount: 1 + afterStops,
    afterPassCount,
    totalStopCount,
    totalPassCount,
    totalAfterMin: lastStop.offsetMin,
    totalAfterKm: lastStop.distKm,
    totalRunMin: lastStop.offsetMin - firstStop.offsetMin,
    originTimeStr: firstStop.timeStr,
    terminusTimeStr: lastStop.timeStr,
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
  lineName = '',
  category = 'jr',
  lineColor = '#0b5cab',
  lineTextColor = '#ffffff',
  direction = 'down',
  directionLabelZh = '',
  directionLabelEn = '',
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

  const isReverse = direction === 'up' || direction === 'dirB';
  const travelList =
    orderedStations?.length >= 2
      ? isReverse
        ? [...orderedStations].reverse()
        : orderedStations
      : [];
  const curPos =
    travelList.length && currentIdx >= 0
      ? isReverse
        ? orderedStations.length - 1 - currentIdx
        : currentIdx
      : -1;

  // Collect up to 3 real intermediate short-turn termini strictly ahead on longer corridors
  const modeBShortTargets = [];
  if (travelList.length >= 6 && curPos >= 0) {
    if (isCircle && travelList.length >= 8) {
      const steps = [
        Math.floor(travelList.length * 0.35),
        Math.floor(travelList.length * 0.6),
        Math.floor(travelList.length * 0.8),
      ];
      steps.forEach((step) => {
        if (step >= 2 && step < travelList.length) {
          const stIdx = isReverse
            ? ((currentIdx - step) % travelList.length + travelList.length) % travelList.length
            : (currentIdx + step) % travelList.length;
          const nm = orderedStations[stIdx]?.name;
          if (nm && !modeBShortTargets.some((x) => x.name === nm)) {
            modeBShortTargets.push({ travelIdx: step, name: nm });
          }
        }
      });
    } else if (!isCircle && curPos <= travelList.length - 4) {
      const seenNames = new Set([travelList[travelList.length - 1]?.name]);
      const hubCands = [];
      for (let i = curPos + 2; i <= travelList.length - 2; i++) {
        const st = travelList[i];
        if (!st?.name || seenNames.has(st.name)) continue;
        if (st.major || (st.lines?.length || 0) >= 2) {
          hubCands.push({ travelIdx: i, name: st.name });
        }
      }
      const chosenPool = hubCands.length >= 2
        ? [
            hubCands[0],
            hubCands[Math.floor(hubCands.length / 2)],
            hubCands[hubCands.length - 1],
          ]
        : [
            Math.floor(curPos + (travelList.length - 1 - curPos) * 0.45),
            Math.floor(curPos + (travelList.length - 1 - curPos) * 0.72),
          ]
            .filter((idx) => idx > curPos + 1 && idx < travelList.length - 1)
            .map((idx) => ({ travelIdx: idx, name: travelList[idx]?.name }));
      chosenPool.forEach((item) => {
        if (item?.name && !seenNames.has(item.name)) {
          seenNames.add(item.name);
          modeBShortTargets.push(item);
        }
      });
    }
  }

  const curStNorm = curPos >= 0 ? normStationCmp(travelList[curPos]?.name || '') : '';
  const passedStNorms = new Set(
    curPos > 0
      ? travelList
          .slice(0, curPos)
          .map((s) => normStationCmp(s?.name || ''))
          .filter((n) => n.length >= 3)
      : []
  );
  const throughOpts = (profile?.throughTermini || []).filter((t) => {
    if (t?.dir && t.dir !== 'both') {
      const dirOk = isReverse ? t.dir === 'up' || t.dir === 'dirB' : t.dir === 'down' || t.dir === 'dirA';
      if (!dirOk) return false;
    }
    const tMain = normStationCmp(String(t?.name || '').replace(/[（(][^（）()]*[）)]/g, ''));
    if (!tMain) return false;
    if (curStNorm && curStNorm.length >= 2 && tMain.includes(curStNorm)) return false;
    for (const pn of passedStNorms) {
      if (tMain.includes(pn)) return false;
    }
    return true;
  });

  const buildDep = (m, waitMin, isNextDay, kIdx, isTodayFirst = false) => {
    const svc = services[(kIdx + (seed % services.length)) % services.length];
    const svcShort = svc.short || svc.name;
    let customEndTravelIdx = null;
    let throughDest = '';
    let isShortTurn = false;
    let isSpecial = Boolean(svc.isSpecial);
    let specialTag = svc.specialTag || '';
    let specialKind = svc.specialKind || '';

    const ruleTargetsRaw = isReverse ? svc.terminiUp : svc.terminiDown;
    const validRuleTargets = [];
    let ruleNaturalEnd = travelList.length - 1;
    if (Array.isArray(svc.stopIds) && travelList.length >= 2) {
      const allowedSet = new Set(svc.stopIds);
      for (let j = travelList.length - 1; j >= 0; j--) {
        if (allowedSet.has(travelList[j].id)) {
          ruleNaturalEnd = j;
          break;
        }
      }
    }
    if (Array.isArray(ruleTargetsRaw) && travelList.length >= 2 && curPos >= 0) {
      ruleTargetsRaw.forEach((cand) => {
        if (typeof cand === 'string') {
          const idx = travelList.findIndex((s) => s.id === cand);
          if (idx > curPos && (!Array.isArray(svc.stopIds) || svc.stopIds.includes(cand))) {
            validRuleTargets.push({ kind: 'station', travelIdx: idx, isShort: idx < ruleNaturalEnd });
          }
        } else if (cand && cand.throughName) {
          validRuleTargets.push({
            kind: 'through',
            throughName: cand.throughName,
            tag: cand.tag || '直通',
            skind: cand.kind || 'through',
          });
        }
      });
    }

    const svcShortPool =
      Array.isArray(svc.stopNames) && svc.stopNames.length
        ? (() => {
            const allowedShort = normStopNameSet(svc.stopNames);
            return modeBShortTargets.filter((item) => allowedShort.has(normStationCmp(item.name)));
          })()
        : modeBShortTargets;
    const svcThroughPool = throughOpts.filter(
      (t) =>
        (!Array.isArray(t.tiers) || t.tiers.includes(svc.tier)) &&
        (!Array.isArray(t.svcShorts) || t.svcShorts.includes(svcShort))
    );

    if (validRuleTargets.length > 0 && (svc.alwaysAlternate || (kIdx + seed) % 2 === 1)) {
      const picked = validRuleTargets[(kIdx + seed) % validRuleTargets.length];
      if (picked.kind === 'station') {
        customEndTravelIdx = picked.travelIdx;
        if (picked.isShort) {
          isShortTurn = true;
          isSpecial = true;
          if (!specialTag) {
            specialTag = '区間';
            specialKind = 'short';
          }
        }
      } else if (picked.kind === 'through') {
        throughDest = picked.throughName;
        isSpecial = true;
        if (!specialTag) {
          specialTag = picked.tag || '直通';
          specialKind = picked.skind || 'through';
        }
      }
    } else if (!Array.isArray(ruleTargetsRaw) && svcShortPool.length > 0 && (kIdx + seed) % 4 === 1) {
      const picked = svcShortPool[(kIdx + seed) % svcShortPool.length];
      customEndTravelIdx = picked.travelIdx;
      isShortTurn = true;
      isSpecial = true;
      if (!specialTag) {
        specialTag = '区間';
        specialKind = 'short';
      }
    } else if (!Array.isArray(ruleTargetsRaw) && svcThroughPool.length > 0 && (kIdx + seed) % 5 === 2) {
      const picked = svcThroughPool[(kIdx + seed) % svcThroughPool.length];
      throughDest = picked.name;
      isSpecial = true;
      if (!specialTag) {
        specialTag = picked.tag || '直通';
        specialKind = 'through';
      }
    }

    const trainNo = generateTrainNumber({
      lineName,
      category,
      serviceShort: svcShort,
      direction,
      depMin: m,
      slotIdx: kIdx,
    });
    const trainLabel = trainNo.endsWith('号') ? `${svcShort}${trainNo}` : `${svcShort} ${trainNo}`;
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
            customEndTravelIdx,
            throughDest,
            firstMin,
            lastMin,
          })
        : null;
    const destLabel = route?.destinationName || destination;
    return {
      timeStr: fmtHm(m),
      depMin: m,
      waitMin,
      isNextDay,
      isTodayFirst,
      service: svcShort,
      serviceFull: svc.name,
      serviceColor: svc.color || lineColor || profile.color || '#0b5cab',
      trainNo,
      trainLabel,
      lineName,
      lineColor,
      lineTextColor,
      directionLabelZh: directionLabelZh || (destination ? `往 ${destination} 方向` : ''),
      directionLabelEn: directionLabelEn || (destination ? `For ${destination}` : ''),
      destination: destLabel,
      throughDest,
      isShortTurn,
      isSpecial,
      specialTag,
      specialKind,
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
      const dep = buildDep(m, waitMin, false, k, false);
      k += 1;
      if (orderedStations?.length >= 2 && currentIdx >= 0 && !dep.route) {
        continue;
      }
      rows.push(dep);
    }
  }

  // If late night / few remaining today, append morning departures from firstTrain.
  // Between 00:00 and firstTrain, the new calendar day has already started -> "今首班 / 本日始発".
  const isPostMidnightBeforeFirst = totalMin < firstMin;
  let mNext = firstMin + (offset % Math.min(headway, 10));
  let guard = 0;
  while (rows.length < limit && guard < limit * 6) {
    const waitM = isPostMidnightBeforeFirst ? Math.max(0, mNext - totalMin) : null;
    const dep = buildDep(mNext, waitM, true, k, isPostMidnightBeforeFirst);
    mNext += headway;
    k += 1;
    guard += 1;
    if (orderedStations?.length >= 2 && currentIdx >= 0 && !dep.route) {
      continue;
    }
    rows.push(dep);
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

function pointToSegDistM(lat, lng, a, b) {
  const kx = 111320 * Math.cos((lat * Math.PI) / 180);
  const ky = 110540;
  const ax = a[1] * kx;
  const ay = a[0] * ky;
  const bx = b[1] * kx;
  const by = b[0] * ky;
  const px = lng * kx;
  const py = lat * ky;
  const dx = bx - ax;
  const dy = by - ay;
  const den = dx * dx + dy * dy;
  const t = den === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / den));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function isGarbageTransferName(name) {
  const s = String(name || '').trim();
  if (!s) return true;
  if (/^(東京メトロ|JR|JR東日本|JR西日本|JR東海|JR九州|JR北海道|JR四国|都営地下鉄|Osaka Metro)$/.test(s)) return true;
  if (/(電鉄|鉄道|交通局|旅客鉄道|地下鉄)$/.test(s) && !/(線|ライン|レール|ライナー|ケーブル|ロープ|トラム|新幹線)/.test(s)) return true;
  if (/貨物|–/.test(s)) return true;
  return false;
}

const SHK_NAME_TO_CODE = {
  東海道新幹線: 'TOKAIDO',
  山陽新幹線: 'SANYO',
  九州新幹線: 'KYUSHU',
  西九州新幹線: 'NISHIKYUSHU',
  東北新幹線: 'TOHOKU',
  北海道新幹線: 'HOKKAIDO',
  上越新幹線: 'JOETSU',
  北陸新幹線: 'HOKURIKU',
  山形新幹線: 'YAMAGATA',
  秋田新幹線: 'AKITA',
};

export function discoverTransferHubLines({
  stationName = '',
  lat,
  lng,
  shinkansenCodes = [],
  baseLineNames = [],
  baseOperators = [],
  allRailwaysData = null,
  allStationsData = null,
}) {
  let effShkCodes = [...new Set(shinkansenCodes.filter(Boolean))];
  let shinkansenStationId = '';
  const cleanReqSt = normStationCmp(stationName);

  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    let bestShk = null;
    let bestD = cleanReqSt ? 0.45 : 0.12;
    for (const st of SHINKANSEN_STATION_LIST) {
      if (Math.abs(st.lat - lat) > 0.01 || Math.abs(st.lng - lng) > 0.01) continue;
      if (cleanReqSt) {
        const nameOk =
          normStationCmp(st.zh) === cleanReqSt ||
          normStationCmp(st.ja) === cleanReqSt ||
          normStationCmp(st.en) === cleanReqSt;
        if (!nameOk) continue;
      }
      const d = haversineKm([lat, lng], [st.lat, st.lng]);
      if (d <= bestD) {
        bestD = d;
        bestShk = st;
      }
    }
    if (bestShk) {
      shinkansenStationId = bestShk.id;
      bestShk.lines.forEach((c) => {
        if (stationStopsOnShinkansen(c, shinkansenStationId) && !effShkCodes.includes(c)) {
          effShkCodes.push(c);
        }
      });
    }
  }
  if (shinkansenStationId) {
    effShkCodes = effShkCodes.filter((c) => stationStopsOnShinkansen(c, shinkansenStationId));
  } else if (cleanReqSt) {
    effShkCodes = [];
  }

  const isOsakaKansaiArea = Number.isFinite(lat) && Number.isFinite(lng) && lat < 34.85 && lng < 136.0;
  const rewriteHubLineName = (nm) =>
    isOsakaKansaiArea && (nm === '関西本線' || nm === '関西線') ? '大和路線' : nm;

  const hubLines = new Set();
  const hubOps = new Set(baseOperators.filter(Boolean));
  const baseLineSet = new Set(
    baseLineNames
      .map(rewriteHubLineName)
      .filter((n) => !isGarbageTransferName(n) && !isBypassExcludedLine(stationName, n))
  );

  baseLineSet.forEach((n) => hubLines.add(n));

  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    SHARED_TRUNK_STATION_LINES.forEach((entry) => {
      if (cleanReqSt && normStationCmp(entry.name) !== cleanReqSt) return;
      if (haversineKm([lat, lng], [entry.lat, entry.lng]) <= entry.maxKm) {
        entry.lines.forEach((ln) => {
          if (!isBypassExcludedLine(stationName, ln)) {
            hubLines.add(ln);
            baseLineSet.add(ln);
          }
        });
      }
    });
  }

  if (allStationsData?.s?.length && Number.isFinite(lat) && Number.isFinite(lng)) {
    const { o: opsArr = [], l: linesArr = [], s: stArr = [] } = allStationsData;
    for (let i = 0; i < stArr.length; i++) {
      const row = stArr[i];
      if (Math.abs(row[1] - lat) > 0.004 || Math.abs(row[2] - lng) > 0.005) continue;
      const dKm = haversineKm([lat, lng], [row[1], row[2]]);
      const rowNorm = normStationCmp(row[0]);
      const sameStation = Boolean(
        cleanReqSt && rowNorm && (rowNorm === cleanReqSt || rowNorm.includes(cleanReqSt) || cleanReqSt.includes(rowNorm))
      );
      if (dKm > (sameStation ? 0.25 : 0.12)) continue;
      const rowLines = (row[3] || [])
        .map((li) => linesArr[li])
        .map((ln) => (row[1] < 34.85 && row[2] < 136.0 && (ln === '関西本線' || ln === '関西線') ? '大和路線' : ln))
        .filter((ln) => ln && !isGarbageTransferName(ln) && !isBypassExcludedLine(stationName, ln));
      const sharesLine = rowLines.some((ln) => baseLineSet.has(ln));
      if (cleanReqSt && !sameStation && !sharesLine && dKm > 0.12) continue;
      rowLines.forEach((ln) => hubLines.add(ln));
      (row[4] || []).forEach((oi) => {
        const op = opsArr[oi];
        if (op) hubOps.add(op);
      });
    }
  }

  const promoteShkName = (nm) => {
    const code = SHK_NAME_TO_CODE[nm];
    if (code && shinkansenStationId && stationStopsOnShinkansen(code, shinkansenStationId)) {
      if (!effShkCodes.includes(code)) effShkCodes.push(code);
    }
  };
  hubLines.forEach(promoteShkName);

  const candidates = new Map();
  const rawToNorm = new Map();

  if (allRailwaysData?.lines?.length && Number.isFinite(lat) && Number.isFinite(lng)) {
    for (const ln of allRailwaysData.lines) {
      if (!ln?.n || isGarbageTransferName(ln.n)) continue;
      if (isBypassExcludedLine(stationName, ln.n) || (ln.rawName && isBypassExcludedLine(stationName, ln.rawName))) {
        continue;
      }
      if (isOsakaKansaiArea && (ln.n === '関西本線' || ln.n === '関西線')) continue;
      const bb = ln.bb;
      if (bb && (lat < bb[0] - 0.006 || lat > bb[2] + 0.006 || lng < bb[1] - 0.006 || lng > bb[3] + 0.006)) {
        continue;
      }
      let bestM = Infinity;
      for (const seg of ln.s || []) {
        for (let i = 0; i < seg.length - 1; i++) {
          const d = pointToSegDistM(lat, lng, seg[i], seg[i + 1]);
          if (d < bestM) bestM = d;
        }
      }
      if (bestM <= 220) {
        if (ln.c === 'shinkansen' || ln.n.includes('新幹線')) {
          promoteShkName(ln.n);
          continue;
        }
        const inHubLines = hubLines.has(ln.n) || Boolean(ln.rawName && hubLines.has(ln.rawName));
        const eligible = inHubLines || (hubLines.size === 0 && bestM <= 90);
        if (eligible) {
          if (ln.rawName && ln.n !== ln.rawName) rawToNorm.set(ln.rawName, ln.n);
          const prev = candidates.get(ln.n);
          if (!prev || bestM < prev.distM) {
            candidates.set(ln.n, {
              name: ln.n,
              op: ln.o || '',
              cat: ln.c || 'private',
              distM: bestM,
              isBase: baseLineSet.has(ln.n) || Boolean(ln.rawName && baseLineSet.has(ln.rawName)),
            });
          }
        }
      }
    }
  }

  // Ensure explicit hubLines are preserved even if OSM geometry was distant
  const osmLinesList = allRailwaysData?.lines || [];
  hubLines.forEach((nm) => {
    const resolvedName = rawToNorm.get(nm) || nm;
    if (resolvedName.includes('新幹線') || isGarbageTransferName(resolvedName) || isBypassExcludedLine(stationName, resolvedName)) {
      return;
    }
    if (!candidates.has(resolvedName)) {
      const osmHit = osmLinesList.find((x) => x.n === resolvedName);
      candidates.set(resolvedName, {
        name: resolvedName,
        op: osmHit?.o || '',
        cat: osmHit?.c || 'jr',
        distM: baseLineSet.has(nm) || baseLineSet.has(resolvedName) ? 0 : 120,
        isBase: baseLineSet.has(nm) || baseLineSet.has(resolvedName),
      });
    }
  });

  // Deduplicate operator/paren/honsen aliases (e.g. 中央本線 vs 中央線, 名鉄名古屋本線 vs 名古屋本線)
  const candNames = new Set(candidates.keys());
  for (const nm of candNames) {
    if (nm.endsWith('本線')) {
      const shortAlias = nm.replace(/本線$/, '線');
      if (candNames.has(shortAlias)) candidates.delete(shortAlias);
    }
  }
  if (candNames.has('名鉄名古屋本線') && candNames.has('名古屋本線')) candidates.delete('名古屋本線');
  if (candNames.has('あおなみ線') && candNames.has('西名古屋港線 (あおなみ線)')) candidates.delete('西名古屋港線 (あおなみ線)');

  const CAT_RANK = {
    jr: 1,
    metro: 2,
    private: 3,
    third_sector: 4,
    lrt_tram: 5,
    mono_other: 6,
    cable_ropeway: 7,
  };

  const sorted = [...candidates.values()].sort((a, b) => {
    if (a.isBase !== b.isBase) return a.isBase ? -1 : 1;
    const ra = CAT_RANK[a.cat] || 9;
    const rb = CAT_RANK[b.cat] || 9;
    if (ra !== rb) return ra - rb;
    return a.distM - b.distM;
  });

  return {
    shinkansenCodes: effShkCodes,
    shinkansenStationId,
    osmLineNames: sorted.slice(0, 12).map((c) => c.name),
    osmOperators: [...hubOps],
  };
}

export function buildStationTimetable({
  stationName,
  stationId = '',
  lat = null,
  lng = null,
  lineNames = [],
  operators = [],
  allRailwaysData = null,
  allStationsData = null,
  shinkansenCodes = [],
  curatedUrbanCodes = [],
  curatedLexIds = [],
  railAlerts = [],
  nowDate = new Date(),
  limitPerDir = 6,
  includeTransfers = false,
}) {
  const jst = getJstNow(nowDate);
  const cleanSt = String(stationName || '').replace(/駅$/, '').trim();
  const isWeekend = jst.dayType === 'weekend';
  const linesOut = [];

  const origBaseSet = new Set((lineNames || []).filter(Boolean));
  let effShkCodes = [...(shinkansenCodes || [])];
  let effLineNames = [...(lineNames || [])].filter((n) => !isBypassExcludedLine(cleanSt, n));
  let effOperators = [...(operators || [])];
  let effShkStationId = stationId;

  const targetUrbanCodes = new Set(curatedUrbanCodes || []);
  const targetLexIds = new Set(curatedLexIds || []);
  const promotedInputNames = new Set();

  const promoteCuratedNames = (arr) => {
    (arr || []).forEach((nm) => {
      if (!nm) return;
      const uMatch = URBAN_RAIL_LINES.find((u) => u.zh === nm || u.code === nm);
      if (uMatch && CURATED_URBAN_RULES[uMatch.code]) {
        targetUrbanCodes.add(uMatch.code);
        promotedInputNames.add(nm);
        return;
      }
      const lxMatch = JP_LIMITED_EXPRESS.find((lx) => lx.zh === nm || lx.id === nm);
      if (lxMatch && LIMITED_EXPRESS_STOPS[lxMatch.id]?.length >= 2) {
        targetLexIds.add(lxMatch.id);
        promotedInputNames.add(nm);
      }
    });
  };
  promoteCuratedNames(effLineNames);

  if (includeTransfers && Number.isFinite(lat) && Number.isFinite(lng)) {
    const hub = discoverTransferHubLines({
      stationName,
      lat,
      lng,
      shinkansenCodes: effShkCodes,
      baseLineNames: effLineNames,
      baseOperators: effOperators,
      allRailwaysData,
      allStationsData,
    });
    effShkCodes = hub.shinkansenCodes;
    effLineNames = hub.osmLineNames;
    if (hub.osmOperators.length) effOperators = hub.osmOperators;
    if (!effShkStationId && hub.shinkansenStationId) effShkStationId = hub.shinkansenStationId;
    promoteCuratedNames(effLineNames);

    URBAN_RAIL_LINES.forEach((u) => {
      const rule = CURATED_URBAN_RULES[u.code];
      if (!rule || rule.autoMatch === false) return;
      const mainHit = matchCuratedStopIdx(URBAN_RAIL_STOPS[u.code], cleanSt, lat, lng) >= 0;
      const shjHit =
        u.code === 'NARITA_EXP' &&
        matchCuratedStopIdx(URBAN_RAIL_BRANCHES.NARITA_EXP_SHINJUKU, cleanSt, lat, lng) >= 0;
      if (mainHit || shjHit) {
        targetUrbanCodes.add(u.code);
      }
    });
  }

  // Mode A: Shinkansen lines
  if (effShkCodes.length > 0) {
    effShkCodes.forEach((code, lIdx) => {
      const line = SHINKANSEN_LINE_BY_CODE[code];
      if (!line) return;
      const profile = getRailLineProfile(line, 'shinkansen_line');
      const lineColor = resolveOfficialLineColor(line.zh, line.color, 'shinkansen', code);
      const lineTextColor = getContrastTextColor(lineColor);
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
        (s) => (effShkStationId && s.id === effShkStationId) || s.name === cleanSt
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

      const pDown = 11 + (lIdx * 2) % 8;
      const pUp = 12 + (lIdx * 2) % 8;
      const directions = [];
      if (!isAtLast && orderedStations.length >= 2) {
        const downServices = filterEligibleServices('down');
        const labelZh = `往 ${lastSt} 方向`;
        const labelEn = `Bound for ${orderedStations[orderedStations.length - 1]?.nameEn || lastSt}`;
        directions.push({
          dirId: 'down',
          destination: lastSt,
          labelZh,
          labelEn,
          platform: `${pDown}`,
          departures: generateDirectionDepartures({
            seedKey: `${cleanSt}_${line.zh}_down`,
            totalMin: jst.totalMin,
            isWeekend,
            profile,
            servicesOverride: downServices,
            orderedStations,
            currentIdx: curIdx,
            lineName: line.zh,
            category: 'shinkansen',
            lineColor,
            lineTextColor,
            direction: 'down',
            directionLabelZh: labelZh,
            directionLabelEn: labelEn,
            destination: lastSt,
            platformNum: pDown,
            alertStatus,
            limit: limitPerDir,
          }),
        });
      }
      if (!isAtFirst && orderedStations.length >= 2) {
        const upServices = filterEligibleServices('up');
        const labelZh = `往 ${firstSt} 方向`;
        const labelEn = `Bound for ${orderedStations[0]?.nameEn || firstSt}`;
        directions.push({
          dirId: 'up',
          destination: firstSt,
          labelZh,
          labelEn,
          platform: `${pUp}`,
          departures: generateDirectionDepartures({
            seedKey: `${cleanSt}_${line.zh}_up`,
            totalMin: jst.totalMin,
            isWeekend,
            profile,
            servicesOverride: upServices,
            orderedStations,
            currentIdx: curIdx,
            lineName: line.zh,
            category: 'shinkansen',
            lineColor,
            lineTextColor,
            direction: 'up',
            directionLabelZh: labelZh,
            directionLabelEn: labelEn,
            destination: firstSt,
            platformNum: pUp,
            alertStatus,
            limit: limitPerDir,
          }),
        });
      }

      linesOut.push({
        lineName: line.zh,
        code: line.code,
        color: lineColor,
        textColor: lineTextColor,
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
  }

  // Mode C: Curated Urban / Airport & Limited Express Corridors
  const suppressedOsmNames = new Set();
  const opPlatCounter = new Map();
  const normCleanSt = normAirportStop(cleanSt);

  targetUrbanCodes.forEach((uCode) => {
    const uLine = URBAN_BY_CODE[uCode];
    const rule = CURATED_URBAN_RULES[uCode];
    if (!uLine || !rule) return;

    if (Array.isArray(rule.supersedesOsmNames)) {
      const atAllowed =
        !Array.isArray(rule.supersedesOnlyAt) ||
        rule.supersedesOnlyAt.some((s) => normAirportStop(s) === normCleanSt);
      if (atAllowed) {
        rule.supersedesOsmNames.forEach((n) => suppressedOsmNames.add(n));
      }
    }

    const baseProf = getRailLineProfile(uLine, 'urban_rail');
    const profile = {
      ...baseProf,
      categoryKey: rule.categoryKey || baseProf.categoryKey,
      operator: rule.operator || baseProf.operator,
      color: rule.color || baseProf.color,
      firstTrain: rule.firstTrain || baseProf.firstTrain,
      lastTrain: rule.lastTrain || baseProf.lastTrain,
      headwayPeakMin: rule.headwayPeakMin || baseProf.headwayPeakMin,
      headwayOffMin: rule.headwayOffMin || baseProf.headwayOffMin,
      headwayLabelZh: `${rule.headwayPeakMin || 15}–${rule.headwayOffMin || 20} 分/班`,
      headwayLabelEn: `Every ${rule.headwayPeakMin || 15}–${rule.headwayOffMin || 20}m`,
      maxSpeedKmh: rule.maxSpeedKmh || baseProf.maxSpeedKmh,
      services: rule.services || baseProf.services,
    };
    const dispLineName = rule.displayName || uLine.zh;
    const lineColor = profile.color || resolveOfficialLineColor(dispLineName, uLine.color, profile.categoryKey);
    const lineTextColor = getContrastTextColor(lineColor);
    const alerts = matchRailAlertsForLine(dispLineName, railAlerts);
    const alertStatus = alerts.some((a) => a.severity === 'suspended')
      ? 'suspended'
      : alerts.length > 0
      ? 'delayed'
      : 'on_time';

    const opBucket = /旅客鉄道|JR/.test(profile.operator) ? 'JR' : profile.operator;
    const opSlot = opPlatCounter.get(opBucket) || 0;
    opPlatCounter.set(opBucket, opSlot + 1);
    const p1 = 1 + (opSlot * 2) % 10;
    const p2 = 2 + (opSlot * 2) % 10;

    if (uCode === 'NARITA_EXP') {
      const yokStops = (URBAN_RAIL_STOPS.NARITA_EXP || []).map((st, idx) => ({ ...st, idx }));
      const shjStops = (URBAN_RAIL_BRANCHES.NARITA_EXP_SHINJUKU || []).map((st, idx) => ({ ...st, idx }));
      let yokIdx = matchCuratedStopIdx(yokStops, cleanSt, lat, lng);
      let shjIdx = matchCuratedStopIdx(shjStops, cleanSt, lat, lng);
      if (yokIdx < 0 && shjIdx < 0) {
        yokIdx = 5;
        shjIdx = 3;
      }

      const directions = [];
      const addNexDir = ({ dirId, stopsList, curIdx, direction, destName, labelZh, labelEn, platform, svcList, seedSuffix }) => {
        const filteredSvcs = filterCuratedServices(svcList, stopsList, curIdx, direction);
        if (!filteredSvcs.length) return;
        const dirProf = { ...profile, services: filteredSvcs };
        directions.push({
          dirId,
          destination: destName,
          labelZh,
          labelEn,
          platform: String(platform),
          departures: generateDirectionDepartures({
            seedKey: `${cleanSt}_NARITA_EXP_${seedSuffix}`,
            totalMin: jst.totalMin,
            isWeekend,
            profile: dirProf,
            servicesOverride: filteredSvcs,
            orderedStations: stopsList,
            currentIdx: curIdx,
            lineName: dispLineName,
            category: 'jr',
            lineColor,
            lineTextColor,
            direction,
            directionLabelZh: labelZh,
            directionLabelEn: labelEn,
            isCircle: false,
            destination: destName,
            platformNum: platform,
            alertStatus,
            limit: limitPerDir,
          }),
        });
      };

      if (yokIdx >= 0 && yokIdx < yokStops.length - 1) {
        addNexDir({
          dirId: 'east_nrt',
          stopsList: yokStops,
          curIdx: yokIdx,
          direction: 'down',
          destName: '成田空港',
          labelZh: yokIdx <= 3 ? '往 品川・東京・成田空港 方面' : '往 成田空港 方面',
          labelEn: 'Bound for Narita Airport',
          platform: p1,
          svcList: rule.servicesYokohama,
          seedSuffix: 'east_yok',
        });
      } else if (shjIdx >= 0 && shjIdx < shjStops.length - 1) {
        addNexDir({
          dirId: 'east_nrt',
          stopsList: shjStops,
          curIdx: shjIdx,
          direction: 'down',
          destName: '成田空港',
          labelZh: '往 品川・東京・成田空港 方面',
          labelEn: 'Bound for Narita Airport',
          platform: p1,
          svcList: rule.servicesShinjuku,
          seedSuffix: 'east_shj',
        });
      }

      if (shjIdx > 0) {
        const shjDirLabel =
          shjIdx === 1
            ? '往 新宿 方面'
            : shjIdx === 2
            ? '往 渋谷・新宿 方面'
            : shjIdx === 3
            ? '往 品川・渋谷・新宿 方面'
            : '往 東京・品川・渋谷・新宿 方面';
        addNexDir({
          dirId: 'west_shj',
          stopsList: shjStops,
          curIdx: shjIdx,
          direction: 'up',
          destName: '新宿',
          labelZh: shjDirLabel,
          labelEn: 'Bound for Shinjuku (via Shibuya)',
          platform: p2,
          svcList: rule.servicesShinjuku,
          seedSuffix: 'west_shj',
        });
      }

      if (yokIdx > 0) {
        const yokDirLabel =
          yokIdx <= 2
            ? '往 大船 方面'
            : yokIdx === 3
            ? '往 横浜・戸塚・大船 方面'
            : yokIdx === 4
            ? '往 武蔵小杉・横浜・大船 方面'
            : yokIdx === 5
            ? '往 品川・横浜・大船 方面'
            : '往 東京・品川・横浜・大船 方面';
        addNexDir({
          dirId: 'west_yok',
          stopsList: yokStops,
          curIdx: yokIdx,
          direction: 'up',
          destName: '大船',
          labelZh: yokDirLabel,
          labelEn: 'Bound for Yokohama & Ofuna',
          platform: shjIdx > 0 ? p2 + 2 : p2,
          svcList: rule.servicesYokohama,
          seedSuffix: 'west_yok',
        });
      }

      if (!directions.length) return;
      const primStops = shjIdx >= 0 && yokIdx < 0 ? shjStops : yokStops;
      const primCurIdx = shjIdx >= 0 && yokIdx < 0 ? shjIdx : yokIdx;
      linesOut.push({
        lineName: dispLineName,
        urbanCode: 'NARITA_EXP',
        color: lineColor,
        textColor: lineTextColor,
        category: 'jr',
        operator: profile.operator,
        profile,
        terminiZh: '大船 / 新宿 ↔ 東京 ↔ 成田空港',
        orderedStations: primStops,
        currentIdx: primCurIdx,
        alerts,
        alertStatus,
        directions,
      });
      return;
    }

    let rawStops = (URBAN_RAIL_STOPS[uCode] || []).map((st, idx) => ({ ...st, idx }));
    if (rawStops.length < 2) return;
    const isCircle = Boolean(rule.isCircle);
    if (isCircle && rawStops.length >= 3 && normAirportStop(rawStops[0].name) === normAirportStop(rawStops[rawStops.length - 1].name)) {
      rawStops = rawStops.slice(0, -1);
    }
    let curIdx = matchCuratedStopIdx(rawStops, cleanSt, lat, lng);
    if (curIdx < 0) curIdx = 0;

    const directions = [];
    if (isCircle) {
      const lblA = uCode === 'YAMANOTE' ? '外回り (東京・品川・渋谷方面)' : '外回り (京橋・天王寺方面)';
      const lblB = uCode === 'YAMANOTE' ? '内回り (上野・池袋・新宿方面)' : '内回り (西九条・弁天町方面)';
      [
        { dirId: 'dirA', dir: 'dirA', labelZh: lblA, labelEn: 'Outer Loop', dest: lblA, platform: p1 },
        { dirId: 'dirB', dir: 'dirB', labelZh: lblB, labelEn: 'Inner Loop', dest: lblB, platform: p2 },
      ].forEach((cfg) => {
        directions.push({
          dirId: cfg.dirId,
          destination: cfg.dest,
          labelZh: cfg.labelZh,
          labelEn: cfg.labelEn,
          platform: String(cfg.platform),
          departures: generateDirectionDepartures({
            seedKey: `${cleanSt}_${uCode}_${cfg.dirId}`,
            totalMin: jst.totalMin,
            isWeekend,
            profile,
            servicesOverride: rule.services,
            orderedStations: rawStops,
            currentIdx: curIdx,
            lineName: dispLineName,
            category: profile.categoryKey,
            lineColor,
            lineTextColor,
            direction: cfg.dir,
            directionLabelZh: cfg.labelZh,
            directionLabelEn: cfg.labelEn,
            isCircle: true,
            destination: cfg.dest,
            platformNum: cfg.platform,
            alertStatus,
            limit: limitPerDir,
          }),
        });
      });
    } else {
      const downSvcs = curIdx < rawStops.length - 1 ? filterCuratedServices(rule.services, rawStops, curIdx, 'down') : [];
      const upSvcs = curIdx > 0 ? filterCuratedServices(rule.services, rawStops, curIdx, 'up') : [];
      const activeMap = new Map();
      [...downSvcs, ...upSvcs].forEach((sv) => {
        if (sv?.name && !activeMap.has(sv.name)) activeMap.set(sv.name, sv);
      });
      const activeSvcs = [...activeMap.values()];
      if (!activeSvcs.length) return;

      const resolvedLineName =
        typeof rule.resolveDisplayName === 'function'
          ? rule.resolveDisplayName(activeSvcs, rawStops[curIdx])
          : dispLineName;
      const resolvedProfile = { ...profile, services: activeSvcs };
      const resolvedAlerts =
        resolvedLineName !== dispLineName
          ? [...new Set([...alerts, ...matchRailAlertsForLine(resolvedLineName, railAlerts)])]
          : alerts;

      if (curIdx < rawStops.length - 1 && downSvcs.length) {
        let maxReachIdx = curIdx + 1;
        if (downSvcs.some((sv) => sv.stopIds === 'ALL' || !Array.isArray(sv.stopIds))) {
          maxReachIdx = rawStops.length - 1;
        } else {
          const idSet = new Set(downSvcs.flatMap((sv) => sv.stopIds));
          for (let i = rawStops.length - 1; i > curIdx; i--) {
            if (idSet.has(rawStops[i].id)) {
              maxReachIdx = i;
              break;
            }
          }
        }
        const destSt = rawStops[maxReachIdx] || rawStops[rawStops.length - 1];
        const dest = String(destSt.name || '').replace(/[（(][^（）()]*[）)]/g, '').trim();
        const labelZh = `往 ${dest} 方面`;
        directions.push({
          dirId: 'dirA',
          destination: dest,
          labelZh,
          labelEn: `For ${destSt.nameEn || dest}`,
          platform: String(p1),
          departures: generateDirectionDepartures({
            seedKey: `${cleanSt}_${uCode}_down`,
            totalMin: jst.totalMin,
            isWeekend,
            profile: { ...resolvedProfile, services: downSvcs },
            servicesOverride: downSvcs,
            orderedStations: rawStops,
            currentIdx: curIdx,
            lineName: resolvedLineName,
            category: profile.categoryKey,
            lineColor,
            lineTextColor,
            direction: 'down',
            directionLabelZh: labelZh,
            directionLabelEn: `For ${destSt.nameEn || dest}`,
            isCircle: false,
            destination: dest,
            platformNum: p1,
            alertStatus,
            limit: limitPerDir,
          }),
        });
      }
      if (curIdx > 0 && upSvcs.length) {
        let minReachIdx = curIdx - 1;
        if (upSvcs.some((sv) => sv.stopIds === 'ALL' || !Array.isArray(sv.stopIds))) {
          minReachIdx = 0;
        } else {
          const idSet = new Set(upSvcs.flatMap((sv) => sv.stopIds));
          for (let i = 0; i < curIdx; i++) {
            if (idSet.has(rawStops[i].id)) {
              minReachIdx = i;
              break;
            }
          }
        }
        const destSt = rawStops[minReachIdx] || rawStops[0];
        const dest = String(destSt.name || '').replace(/[（(][^（）()]*[）)]/g, '').trim();
        const labelZh = `往 ${dest} 方面`;
        directions.push({
          dirId: 'dirB',
          destination: dest,
          labelZh,
          labelEn: `For ${destSt.nameEn || dest}`,
          platform: String(p2),
          departures: generateDirectionDepartures({
            seedKey: `${cleanSt}_${uCode}_up`,
            totalMin: jst.totalMin,
            isWeekend,
            profile: { ...resolvedProfile, services: upSvcs },
            servicesOverride: upSvcs,
            orderedStations: rawStops,
            currentIdx: curIdx,
            lineName: resolvedLineName,
            category: profile.categoryKey,
            lineColor,
            lineTextColor,
            direction: 'up',
            directionLabelZh: labelZh,
            directionLabelEn: `For ${destSt.nameEn || dest}`,
            isCircle: false,
            destination: dest,
            platformNum: p2,
            alertStatus,
            limit: limitPerDir,
          }),
        });
      }

      if (!directions.length) return;
      linesOut.push({
        lineName: resolvedLineName,
        urbanCode: uCode,
        color: lineColor,
        textColor: lineTextColor,
        category: profile.categoryKey,
        operator: profile.operator,
        profile: resolvedProfile,
        terminiZh: `${rawStops[0].name} ↔ ${rawStops[rawStops.length - 1].name}`,
        orderedStations: rawStops,
        currentIdx: curIdx,
        alerts: resolvedAlerts,
        alertStatus,
        directions,
      });
      return;
    }

    if (!directions.length) return;
    linesOut.push({
      lineName: dispLineName,
      urbanCode: uCode,
      color: lineColor,
      textColor: lineTextColor,
      category: profile.categoryKey,
      operator: profile.operator,
      profile,
      terminiZh: `${rawStops[0].name} ↔ ${rawStops[rawStops.length - 1].name}`,
      orderedStations: rawStops,
      currentIdx: curIdx,
      alerts,
      alertStatus,
      directions,
    });
  });

  targetLexIds.forEach((lexId) => {
    const lx = LIMEXP_BY_ID[lexId];
    const stops = (LIMITED_EXPRESS_STOPS[lexId] || []).map((st, idx) => ({ ...st, idx }));
    if (!lx || stops.length < 2) return;

    const baseProf = getRailLineProfile(lx, 'limited_express');
    const lexServices = (baseProf.services || []).map((sv) => ({
      ...sv,
      stopIds: 'ALL',
      terminiDown: [stops[stops.length - 1].id],
      terminiUp: [stops[0].id],
    }));
    const profile = { ...baseProf, services: lexServices };
    const dispLineName = lx.zh;
    const lineColor = profile.color || lx.color || '#0284c7';
    const lineTextColor = getContrastTextColor(lineColor);
    const alerts = matchRailAlertsForLine(dispLineName, railAlerts);
    const alertStatus = alerts.some((a) => a.severity === 'suspended')
      ? 'suspended'
      : alerts.length > 0
      ? 'delayed'
      : 'on_time';

    let curIdx = matchCuratedStopIdx(stops, cleanSt, lat, lng);
    if (curIdx < 0) curIdx = 0;

    const opSlot = opPlatCounter.get('JR') || 0;
    opPlatCounter.set('JR', opSlot + 1);
    const p1 = 1 + (opSlot * 2) % 10;
    const p2 = 2 + (opSlot * 2) % 10;
    const directions = [];

    if (curIdx < stops.length - 1) {
      const dest = stops[stops.length - 1].name;
      const labelZh = `往 ${dest} 方向`;
      directions.push({
        dirId: 'dirA',
        destination: dest,
        labelZh,
        labelEn: `For ${stops[stops.length - 1].nameEn || dest}`,
        platform: String(p1),
        departures: generateDirectionDepartures({
          seedKey: `${cleanSt}_${lexId}_down`,
          totalMin: jst.totalMin,
          isWeekend,
          profile,
          servicesOverride: lexServices,
          orderedStations: stops,
          currentIdx: curIdx,
          lineName: dispLineName,
          category: 'jr',
          lineColor,
          lineTextColor,
          direction: 'down',
          directionLabelZh: labelZh,
          directionLabelEn: `For ${stops[stops.length - 1].nameEn || dest}`,
          isCircle: false,
          destination: dest,
          platformNum: p1,
          alertStatus,
          limit: limitPerDir,
        }),
      });
    }
    if (curIdx > 0) {
      const dest = stops[0].name;
      const labelZh = `往 ${dest} 方向`;
      directions.push({
        dirId: 'dirB',
        destination: dest,
        labelZh,
        labelEn: `For ${stops[0].nameEn || dest}`,
        platform: String(p2),
        departures: generateDirectionDepartures({
          seedKey: `${cleanSt}_${lexId}_up`,
          totalMin: jst.totalMin,
          isWeekend,
          profile,
          servicesOverride: lexServices,
          orderedStations: stops,
          currentIdx: curIdx,
          lineName: dispLineName,
          category: 'jr',
          lineColor,
          lineTextColor,
          direction: 'up',
          directionLabelZh: labelZh,
          directionLabelEn: `For ${stops[0].nameEn || dest}`,
          isCircle: false,
          destination: dest,
          platformNum: p2,
          alertStatus,
          limit: limitPerDir,
        }),
      });
    }

    if (!directions.length) return;
    linesOut.push({
      lineName: dispLineName,
      lexId: lx.id,
      color: lineColor,
      textColor: lineTextColor,
      category: 'jr',
      operator: profile.operator,
      profile,
      terminiZh: `${stops[0].name} ↔ ${stops[stops.length - 1].name}`,
      orderedStations: stops,
      currentIdx: curIdx,
      alerts,
      alertStatus,
      directions,
    });
  });

  // Mode B: OSM / General railway & transfer lines
  const osmLines = allRailwaysData?.lines || [];
  const seenNames = new Set(linesOut.map((l) => l.lineName));
  const isOsakaArea = Number.isFinite(lat) && Number.isFinite(lng) && lat < 34.85 && lng < 136.0;

  effLineNames.forEach((ln) => {
    const lookupLn = isOsakaArea && (ln === '関西本線' || ln === '関西線') ? '大和路線' : ln;
    if (
      !lookupLn ||
      lookupLn.includes('新幹線') ||
      isGarbageTransferName(lookupLn) ||
      isBypassExcludedLine(cleanSt, lookupLn) ||
      suppressedOsmNames.has(lookupLn) ||
      promotedInputNames.has(lookupLn) ||
      promotedInputNames.has(ln)
    ) {
      return;
    }

    const findOsmMatch = (field) => {
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        const bbHit = osmLines.find(
          (x) =>
            x[field] === lookupLn &&
            x.bb &&
            lat >= x.bb[0] - 0.05 &&
            lat <= x.bb[2] + 0.05 &&
            lng >= x.bb[1] - 0.05 &&
            lng <= x.bb[3] + 0.05
        );
        if (bbHit) return bbHit;
      }
      return (
        osmLines.find((x) => x[field] === lookupLn && (!effOperators.length || effOperators.includes(x.o))) ||
        osmLines.find((x) => x[field] === lookupLn) ||
        null
      );
    };

    const matchedLineObj =
      findOsmMatch('n') ||
      findOsmMatch('rawName') ||
      { n: lookupLn, o: effOperators[0] || '鐵道事業者', c: 'jr', st: 0, km: 0 };

    const dispLineName = matchedLineObj.n || lookupLn;
    if (
      !dispLineName ||
      dispLineName.includes('新幹線') ||
      isBypassExcludedLine(cleanSt, dispLineName) ||
      suppressedOsmNames.has(dispLineName) ||
      seenNames.has(dispLineName) ||
      seenNames.has(lookupLn)
    ) {
      return;
    }
    seenNames.add(dispLineName);
    seenNames.add(lookupLn);
    seenNames.add(ln);

    const profile = getRailLineProfile(matchedLineObj, 'all_railways');
    const lineCategory = matchedLineObj.c || profile.categoryKey || 'private';
    const lineOp = matchedLineObj.o || profile.operator || '鐵道事業者';
    const lineColor = resolveOfficialLineColor(dispLineName, matchedLineObj.col || profile.color, lineCategory);
    const lineTextColor = getContrastTextColor(lineColor);

    let ordered = allStationsData ? getOrderedStationsForLine(matchedLineObj, allStationsData) : [];
    const cleanNorm = normStationCmp(cleanSt);
    let nrtBranchOverride = null;
    if (dispLineName === '成田線' && allStationsData?.s?.length) {
      const NRT_ABIKO_ONLY = new Set(['我孫子', '東我孫子', '湖北', '新木', '布佐', '木下', '小林', '安食', '下総松崎'].map(normStationCmp));
      const NRT_CHOSHI_ONLY = new Set(['久住', '滑河', '下総神崎', '大戸', '佐原', '香取', '水郷', '小見川', '笹川', '下総橘', '下総豊里', '椎柴', '松岸', '銚子'].map(normStationCmp));
      let nrtSpec;
      if (NRT_ABIKO_ONLY.has(cleanNorm)) {
        nrtSpec = {
          op: '東日本',
          bb: [35.75, 139.98, 35.90, 140.35],
          names: ['我孫子', '東我孫子', '湖北', '新木', '布佐', '木下', '小林', '安食', '下総松崎', '成田'],
        };
        nrtBranchOverride = {
          services: [{ name: '普通 Local', short: '普通', color: lineColor || '#16a34a', tier: 'local' }],
          throughTermini: [{ name: '上野・品川 (常磐線直通)', dir: 'up', tag: '直通' }],
        };
      } else if (NRT_CHOSHI_ONLY.has(cleanNorm)) {
        nrtSpec = {
          op: '東日本',
          bb: [35.70, 140.28, 35.93, 140.88],
          names: ['成田', '久住', '滑河', '下総神崎', '大戸', '佐原', '香取', '水郷', '小見川', '笹川', '下総橘', '下総豊里', '椎柴', '松岸', '銚子'],
        };
        nrtBranchOverride = {
          services: [{ name: '普通 Local', short: '普通', color: lineColor || '#16a34a', tier: 'local' }],
          throughTermini: [],
        };
      } else {
        nrtSpec = {
          op: '東日本',
          bb: [35.59, 140.08, 35.81, 140.42],
          names: ['千葉', '東千葉', '都賀', '四街道', '物井', '佐倉', '酒々井', '成田', '空港第2ビル', '成田空港'],
        };
      }
      const branchOrdered = resolveCanonicalStations('成田線', nrtSpec, allStationsData);
      if (branchOrdered.length >= 4) ordered = branchOrdered;
    }
    if (ordered.length >= 2 && !/海峡線|石勝線|石北本線/.test(dispLineName)) {
      const components = [];
      let curComp = [ordered[0]];
      for (let i = 1; i < ordered.length; i++) {
        const prev = ordered[i - 1];
        const cur = ordered[i];
        const gapKm =
          Number.isFinite(prev?.lat) && Number.isFinite(prev?.lng) && Number.isFinite(cur?.lat) && Number.isFinite(cur?.lng)
            ? haversineKm([prev.lat, prev.lng], [cur.lat, cur.lng])
            : 0;
        if (gapKm > 28) {
          components.push(curComp);
          curComp = [cur];
        } else {
          curComp.push(cur);
        }
      }
      components.push(curComp);
      if (components.length > 1) {
        let picked = components.find((comp) =>
          comp.some(
            (s) =>
              s.name === cleanSt ||
              String(s.name || '').replace(/駅$/, '') === cleanSt ||
              (cleanNorm && normStationCmp(s.name) === cleanNorm)
          )
        );
        if (!picked && Number.isFinite(lat) && Number.isFinite(lng)) {
          let bestCompKm = Infinity;
          components.forEach((comp) => {
            comp.forEach((s) => {
              if (!Number.isFinite(s?.lat) || !Number.isFinite(s?.lng)) return;
              const d = haversineKm([lat, lng], [s.lat, s.lng]);
              if (d < bestCompKm) {
                bestCompKm = d;
                picked = comp;
              }
            });
          });
        }
        if (picked?.length) ordered = picked;
      }
    }

    let idxInOrdered = ordered.findIndex(
      (s) =>
        s.name === cleanSt ||
        String(s.name || '').replace(/駅$/, '') === cleanSt ||
        (cleanNorm && normStationCmp(s.name) === cleanNorm)
    );

    // Virtual snap / splice for transfer lines intersecting station outside exact name list
    if (idxInOrdered < 0 && ordered.length >= 2 && Number.isFinite(lat) && Number.isFinite(lng)) {
      let bestSnapIdx = -1;
      let bestSnapKm = 0.5;
      let minAnyKm = Infinity;
      for (let i = 0; i < ordered.length; i++) {
        const s = ordered[i];
        if (!Number.isFinite(s?.lat) || !Number.isFinite(s?.lng)) continue;
        const d = haversineKm([lat, lng], [s.lat, s.lng]);
        if (d < minAnyKm) minAnyKm = d;
        if (d <= bestSnapKm) {
          bestSnapKm = d;
          bestSnapIdx = i;
        }
      }
      if (bestSnapIdx >= 0) {
        idxInOrdered = bestSnapIdx;
      } else if (minAnyKm > 0.45 && !origBaseSet.has(ln) && !origBaseSet.has(dispLineName)) {
        seenNames.delete(dispLineName);
        seenNames.delete(lookupLn);
        seenNames.delete(ln);
        return;
      } else {
        const isLoop = /山手線|環状/.test(lookupLn);
        let bestPos = ordered.length;
        let bestScore = Infinity;
        if (!isLoop) {
          const dStart = haversineKm([lat, lng], [ordered[0].lat, ordered[0].lng]);
          if (dStart < bestScore) {
            bestScore = dStart;
            bestPos = 0;
          }
          const dEnd = haversineKm([lat, lng], [ordered[ordered.length - 1].lat, ordered[ordered.length - 1].lng]);
          if (dEnd < bestScore) {
            bestScore = dEnd;
            bestPos = ordered.length;
          }
        }
        for (let i = 0; i < ordered.length - 1; i++) {
          const a = ordered[i];
          const b = ordered[i + 1];
          const ab = haversineKm([a.lat, a.lng], [b.lat, b.lng]);
          const detour = haversineKm([a.lat, a.lng], [lat, lng]) + haversineKm([lat, lng], [b.lat, b.lng]) - ab;
          const score = detour + Math.min(haversineKm([a.lat, a.lng], [lat, lng]), haversineKm([b.lat, b.lng], [lat, lng])) * 0.25;
          if (score < bestScore) {
            bestScore = score;
            bestPos = i + 1;
          }
        }
        const vStation = {
          id: `hub_${cleanSt}_${seenNames.size}`,
          name: cleanSt,
          nameEn: '',
          lat,
          lng,
          isVirtualHub: true,
          lines: [dispLineName],
          ops: [lineOp],
          cat: lineCategory,
        };
        ordered = [...ordered.slice(0, bestPos), vStation, ...ordered.slice(bestPos)];
        idxInOrdered = bestPos;
      }
    }

    const curStNameNorm = normStationCmp(ordered[idxInOrdered]?.name || cleanSt);
    const baseBranchProfile = nrtBranchOverride ? { ...profile, ...nrtBranchOverride } : { ...profile };
    const filteredThrough = (baseBranchProfile.throughTermini || []).filter((t) => {
      if (!Array.isArray(t?.stopNames) || !t.stopNames.length) return true;
      return normStopNameSet(t.stopNames).has(curStNameNorm);
    });
    const effProfile = { ...baseBranchProfile, throughTermini: filteredThrough };

    const filterModeBServices = (rawSvcs, directionKey, isCircleLine) => {
      const list = Array.isArray(rawSvcs) ? rawSvcs : [];
      const isRev = directionKey === 'dirB' || directionKey === 'up';
      const filtered = list.filter((sv) => {
        if (!Array.isArray(sv?.stopNames) || !sv.stopNames.length) return true;
        const allowed = normStopNameSet(sv.stopNames);
        if (!allowed.has(curStNameNorm)) return false;
        if (isCircleLine || idxInOrdered < 0) return true;
        if (isRev) {
          for (let i = 0; i < idxInOrdered; i++) {
            if (allowed.has(normStationCmp(ordered[i]?.name))) return true;
          }
          return false;
        }
        for (let i = idxInOrdered + 1; i < ordered.length; i++) {
          if (allowed.has(normStationCmp(ordered[i]?.name))) return true;
        }
        return false;
      });
      if (filtered.length > 0) return filtered;
      return [{ name: '普通 Local', short: '普通', color: lineColor || '#0b5cab', tier: 'local' }];
    };

    const labels = buildLineDirectionLabels({
      lineName: dispLineName,
      routeZh: effProfile.routeZh,
      orderedStations: ordered,
    });
    const alerts = matchRailAlertsForLine(dispLineName, railAlerts);
    const alertStatus = alerts.some((a) => a.severity === 'suspended')
      ? 'suspended'
      : alerts.length > 0
      ? 'delayed'
      : 'on_time';

    const opBucket = /旅客鉄道|JR/.test(lineOp) ? 'JR' : lineOp;
    const opSlot = opPlatCounter.get(opBucket) || 0;
    opPlatCounter.set(opBucket, opSlot + 1);
    const p1 = 1 + (opSlot * 2) % 10;
    const p2 = 2 + (opSlot * 2) % 10;

    const isCircle = /山手線|環状/.test(dispLineName);
    const isAtStart = !isCircle && idxInOrdered === 0;
    const isAtEnd = !isCircle && ordered.length >= 2 && idxInOrdered === ordered.length - 1;

    const dirASvcs = !isAtEnd ? filterModeBServices(effProfile.services, 'dirA', isCircle) : [];
    const dirBSvcs = !isAtStart ? filterModeBServices(effProfile.services, 'dirB', isCircle) : [];
    const activeSvcsMap = new Map();
    [...dirASvcs, ...dirBSvcs].forEach((sv) => {
      if (sv?.name && !activeSvcsMap.has(sv.name)) activeSvcsMap.set(sv.name, sv);
    });
    const resolvedModeBProfile = {
      ...effProfile,
      services: activeSvcsMap.size > 0 ? [...activeSvcsMap.values()] : effProfile.services,
    };

    const directions = [];
    if (!isAtEnd) {
      const labelZh = isCircle ? labels.dirA : labels.dirA.endsWith('方面') ? `往 ${labels.dirA}` : `往 ${labels.dirA} 方面`;
      const labelEn = `For ${labels.dirA}`;
      directions.push({
        dirId: 'dirA',
        destination: labels.dirA,
        labelZh,
        labelEn,
        platform: String(p1),
        departures: generateDirectionDepartures({
          seedKey: `${cleanSt}_${dispLineName}_A`,
          totalMin: jst.totalMin,
          isWeekend,
          profile: { ...resolvedModeBProfile, services: dirASvcs },
          servicesOverride: dirASvcs,
          orderedStations: ordered,
          currentIdx: idxInOrdered,
          lineName: dispLineName,
          category: lineCategory,
          lineColor,
          lineTextColor,
          direction: 'dirA',
          directionLabelZh: labelZh,
          directionLabelEn: labelEn,
          isCircle,
          destination: labels.dirA,
          platformNum: p1,
          alertStatus,
          limit: limitPerDir,
        }),
      });
    }
    if (!isAtStart) {
      const labelZh = isCircle ? labels.dirB : labels.dirB.endsWith('方面') ? `往 ${labels.dirB}` : `往 ${labels.dirB} 方面`;
      const labelEn = `For ${labels.dirB}`;
      directions.push({
        dirId: 'dirB',
        destination: labels.dirB,
        labelZh,
        labelEn,
        platform: String(p2),
        departures: generateDirectionDepartures({
          seedKey: `${cleanSt}_${dispLineName}_B`,
          totalMin: jst.totalMin,
          isWeekend,
          profile: { ...resolvedModeBProfile, services: dirBSvcs },
          servicesOverride: dirBSvcs,
          orderedStations: ordered,
          currentIdx: idxInOrdered,
          lineName: dispLineName,
          category: lineCategory,
          lineColor,
          lineTextColor,
          direction: 'dirB',
          directionLabelZh: labelZh,
          directionLabelEn: labelEn,
          isCircle,
          destination: labels.dirB,
          platformNum: p2,
          alertStatus,
          limit: limitPerDir,
        }),
      });
    }

    linesOut.push({
      lineName: dispLineName,
      lineObj: matchedLineObj,
      color: lineColor,
      textColor: lineTextColor,
      category: lineCategory,
      operator: lineOp,
      profile: resolvedModeBProfile,
      terminiZh: labels.terminiZh,
      orderedStations: ordered,
      currentIdx: idxInOrdered,
      alerts,
      alertStatus,
      directions,
    });
  });

  // Build chronologically merged multi-line departure board guaranteeing every (line x direction) is represented
  const guaranteed = [];
  const extras = [];
  linesOut.forEach((ln) => {
    const lineKey = ln.code || ln.lineName;
    const lineShort = ln.code ? ln.lineName.replace('新幹線', '新') : ln.lineName;
    (ln.directions || []).forEach((dir) => {
      const deps = dir.departures || [];
      deps.forEach((dep, dIdx) => {
        const entry = {
          ...dep,
          lineKey,
          lineName: ln.lineName,
          lineShort,
          lineColor: ln.color,
          lineTextColor: ln.textColor || getContrastTextColor(ln.color),
          operator: ln.operator,
          category: ln.category,
          dirId: dir.dirId,
          dirLabelZh: dir.labelZh,
          dirLabelEn: dir.labelEn,
          alertStatus: ln.alertStatus,
          lineRef: ln,
        };
        if (dIdx === 0) guaranteed.push(entry);
        else if (dIdx <= 3) extras.push(entry);
      });
    });
  });

  const sortDeps = (a, b) => {
    const na = a.isNextDay ? 1 : 0;
    const nb = b.isNextDay ? 1 : 0;
    if (na !== nb) return na - nb;
    const wa = a.waitMin ?? a.depMin ?? 9999;
    const wb = b.waitMin ?? b.depMin ?? 9999;
    if (wa !== wb) return wa - wb;
    return (a.depMin ?? 9999) - (b.depMin ?? 9999);
  };

  guaranteed.sort(sortDeps);
  extras.sort(sortDeps);

  const unifiedDepartures = [...guaranteed];
  const remainSlots = Math.max(0, 32 - unifiedDepartures.length);
  unifiedDepartures.push(...extras.slice(0, remainSlots));
  unifiedDepartures.sort(sortDeps);

  return { jst, lines: linesOut, unifiedDepartures, suppressedOsmNames: [...suppressedOsmNames] };
}

function formatPopupDest(dest, langOrBool = 'zh') {
  const s = String(dest || '').trim();
  if (!s) return '';
  const L = normalizeLang(langOrBool);
  if (L === 'en') return s;
  if (/(方面|方向|外回り|内回り|）|\)|直通|行|行き)$/.test(s)) return s;
  return L === 'ja' ? `${s}行き` : `${s}行`;
}

export function collectPopupDepartures(timetable, limit = 4) {
  const lines = timetable?.lines || [];
  if (!lines.length) return [];
  const guaranteed = [];
  const extras = [];
  lines.forEach((ln) => {
    const cleanLn = (ln.lineName || '').replace('新幹線', '');
    (ln.directions || []).forEach((dir) => {
      const deps = dir.departures || [];
      deps.forEach((dep, dIdx) => {
        const entry = {
          ...dep,
          lineName: dep.lineName || ln.lineName,
          lineShort: dep.lineShort || cleanLn,
          lineColor: dep.lineColor || ln.color,
          alertStatus: dep.alertStatus || ln.alertStatus,
        };
        if (dIdx === 0) guaranteed.push(entry);
        else if (dIdx === 1) extras.push(entry);
      });
    });
  });

  const cmp = (a, b) => {
    const na = a.isNextDay ? 1 : 0;
    const nb = b.isNextDay ? 1 : 0;
    if (na !== nb) return na - nb;
    const wa = a.waitMin ?? a.depMin ?? 9999;
    const wb = b.waitMin ?? b.depMin ?? 9999;
    if (wa !== wb) return wa - wb;
    return (a.depMin ?? 9999) - (b.depMin ?? 9999);
  };

  guaranteed.sort(cmp);
  extras.sort(cmp);
  const picked = [...guaranteed, ...extras.slice(0, Math.max(0, limit - guaranteed.length))];
  picked.sort(cmp);
  return picked.slice(0, limit);
}

function renderPopupTimetableHtml({
  timetable,
  headerLabelZh = '最近班次預告',
  headerLabelJa = '直近の発車案内',
  headerLabelEn = 'Next Departures',
  lang,
  isZh = true,
  limit = 4,
}) {
  const lines = timetable?.lines || [];
  if (!lines.length) return '';
  const L = normalizeLang(lang ?? isZh);
  const jst = timetable?.jst || getJstNow();

  const cmp = (a, b) => {
    const na = a.isNextDay ? 1 : 0;
    const nb = b.isNextDay ? 1 : 0;
    if (na !== nb) return na - nb;
    const wa = a.waitMin ?? a.depMin ?? 9999;
    const wb = b.waitMin ?? b.depMin ?? 9999;
    if (wa !== wb) return wa - wb;
    return (a.depMin ?? 9999) - (b.depMin ?? 9999);
  };

  const dirGroups = [];
  lines.forEach((ln) => {
    const cleanLn = (ln.lineName || '').replace('新幹線', '');
    (ln.directions || []).forEach((dir) => {
      const deps = (dir.departures || []).map((dep) => ({
        ...dep,
        lineName: dep.lineName || ln.lineName,
        lineShort: dep.lineShort || cleanLn,
        lineColor: dep.lineColor || ln.color,
        alertStatus: dep.alertStatus || ln.alertStatus,
      }));
      deps.sort(cmp);
      if (!deps.length) return;
      const platNum = String(dir.platform || deps[0]?.platform || '').replace(/番線$/, '');
      const dirDest = formatPopupDest(dir.destination || deps[0]?.destination, L);
      const rawDir = String(dir.labelZh || '').trim();
      const dirTitle =
        L === 'en'
          ? dir.labelEn || `For ${dirDest}`
          : L === 'ja'
          ? rawDir
            ? rawDir.replace(/^往\s*/, '')
            : `${dirDest}方面`
          : rawDir
          ? rawDir.startsWith('往')
            ? rawDir
            : `往 ${rawDir}`
          : `往 ${dirDest}`;
      dirGroups.push({
        lineShort: cleanLn,
        lineColor: ln.color || '#0b5cab',
        platNum,
        dirTitle,
        soonest: deps[0],
        deps,
      });
    });
  });

  if (!dirGroups.length) return '';
  const isHub = lines.length > 1;
  const pickedGroups = isHub
    ? [...dirGroups].sort((a, b) => cmp(a.soonest, b.soonest)).slice(0, 3)
    : dirGroups;
  const maxPerDir = isHub ? (pickedGroups.length >= 3 && limit <= 4 ? 1 : 2) : 2;

  const groupsHtml = pickedGroups
    .map((grp) => {
      const dotHtml = `<span style="display:inline-block;width:6px;height:6px;border-radius:999px;background:${escHtml(grp.lineColor)};margin-right:4px;vertical-align:middle;"></span>`;
      const platTag = grp.platNum ? (L === 'en' ? ` · P${grp.platNum}` : ` · ${grp.platNum}番`) : '';
      const hdrText = `${isHub ? `${grp.lineShort} · ` : ''}${grp.dirTitle}${platTag}`;
      const rowsHtml = grp.deps
        .slice(0, maxPerDir)
        .map((dep) => {
          const rowColor = dep.lineColor || dep.serviceColor || '#0b5cab';
          const rowTextColor = getContrastTextColor(rowColor);
          const platTextColor = getContrastTextColor(rowColor) === '#0f172a' ? '#334155' : rowColor;
          const platNum = String(dep.platform || '').replace(/番線$/, '');
          const platLabel = platNum ? (L === 'en' ? `P${platNum}` : `${platNum}番`) : '';
          const isSusp = dep.alertStatus === 'suspended';
          const isDel = dep.alertStatus === 'delayed';
          const etaTxt = dep.isTodayFirst
            ? tr(L, '今首班', '本日始発', 'Today 1st')
            : dep.isNextDay
            ? tr(L, '明首班', '翌始発', 'Next')
            : isSusp
            ? tr(L, '停駛', '見合わせ', 'Susp.')
            : isDel
            ? tr(L, '延誤', '遅延', 'Delay')
            : dep.waitMin <= 1
            ? tr(L, '即將進站', 'まもなく', 'Due')
            : L === 'en'
            ? `${dep.waitMin}m`
            : `${dep.waitMin}分`;
          const rawDestStr = dep.throughDest
            ? (dep.throughDest.includes('直通') ? dep.throughDest : `${dep.destination} (${dep.throughDest}直通)`)
            : dep.destination;
          const destLabel = formatPopupDest(rawDestStr, L);
          const tagBadge = dep.specialTag
            ? `<span style="display:inline-block;margin-right:3px;padding:0 4px;border-radius:4px;font-size:9px;font-weight:800;background:${
                dep.specialKind === 'extra'
                  ? '#fef2f2;color:#dc2626'
                  : dep.specialKind === 'tourist'
                  ? '#fdf2f8;color:#db2777'
                  : dep.specialKind === 'coupled'
                  ? '#f5f3ff;color:#7c3aed'
                  : '#eff6ff;color:#1d4ed8'
              };border:1px solid rgba(15,23,42,0.12);">${escHtml(dep.specialTag)}</span>`
            : '';

          return `<div class="popup-tt-row">
        <span class="popup-tt-badge" style="background:${escHtml(rowColor)};color:${escHtml(rowTextColor)};" title="${escHtml(dep.lineName || '')}">${escHtml(dep.trainLabel || dep.service)}</span>
        <span class="popup-tt-dest" title="${escHtml(destLabel)}">${tagBadge}${escHtml(destLabel)}</span>
        ${platLabel ? `<span class="popup-tt-plat num" style="border-color:${escHtml(rowColor)};color:${escHtml(platTextColor)};">${escHtml(platLabel)}</span>` : '<span></span>'}
        <span class="popup-tt-time num">${escHtml(dep.timeStr)}</span>
        <span class="popup-tt-eta num${(isSusp || isDel) && !dep.isNextDay ? ' delayed' : ''}">${escHtml(etaTxt)}</span>
      </div>`;
        })
        .join('');

      return `<div class="popup-tt-dir-hdr">${dotHtml}<span>▸ ${escHtml(hdrText)}</span></div>${rowsHtml}`;
    })
    .join('');

  return `<div class="popup-tt-box">
    <div class="popup-tt-hdr">
      <span>🕐 ${escHtml(tr(L, headerLabelZh, headerLabelJa, headerLabelEn))}</span>
      <span class="num">JST ${escHtml(jst.timeStr)}</span>
    </div>
    ${groupsHtml}
  </div>`;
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
  timetable = null,
  nearestStation = null,
  lang,
  isZh = true,
}) {
  const L = normalizeLang(lang ?? isZh);
  const hasSuspended = alerts.some((a) => a.severity === 'suspended');
  const hasAlert = alerts.length > 0;
  const statusBadge = hasSuspended
    ? `<span style="background:#fef2f2;color:#dc2626;border:1px solid #fecaca;font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;">⚠ ${tr(L, '停駛/見合', '運転見合わせ', 'Suspended')}</span>`
    : hasAlert
    ? `<span style="background:#fff7ed;color:#ea580c;border:1px solid #fed7aa;font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;">● ${tr(L, '延誤中', '遅延あり', 'Delayed')}</span>`
    : `<span style="background:#ecfdf5;color:#059669;border:1px solid #a7f3d0;font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;">● ${tr(L, '正常運行', '平常運転', 'Normal')}</span>`;

  const svcNames = (profile?.services || []).slice(0, 3).map((s) => s.short).join('・');
  const textColor = getContrastTextColor(color);
  const nearName = nearestStation?.name
    ? String(nearestStation.name).endsWith('駅')
      ? nearestStation.name
      : `${nearestStation.name}駅`
    : '';
  const ttHtml = renderPopupTimetableHtml({
    timetable,
    headerLabelZh: nearName ? `最近班次 · ${nearName}` : '最近班次預告',
    headerLabelJa: nearName ? `直近の発車 · ${nearName}` : '直近の発車案内',
    headerLabelEn: nearestStation?.name ? `Next · ${nearestStation.nameEn || nearestStation.name}` : 'Next Departures',
    lang: L,
    limit: 6,
  });

  const headwayTxt = profile?.headwayLabelZh
    ? L === 'en'
      ? profile.headwayLabelEn
      : L === 'ja'
      ? String(profile.headwayLabelZh).replace(/班距/g, '間隔').replace(/尖峰/g, 'ラッシュ')
      : profile.headwayLabelZh
    : '';

  return `<div style="min-width:240px;max-width:295px;font-family:Inter,'Noto Sans TC','Noto Sans JP',sans-serif;">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:5px;margin-bottom:4px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:4px;min-width:0;">
        <span style="background:${escHtml(color)};color:${escHtml(textColor)};font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;white-space:nowrap;">${escHtml(categoryLabel)}</span>
        <span style="font-size:11px;color:#475569;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(operator)}</span>
      </div>
      ${statusBadge}
    </div>
    <div style="font-size:14px;font-weight:800;color:#0f172a;line-height:1.25;">🚆 ${escHtml(name)}</div>
    ${terminiZh ? `<div style="font-size:11px;color:#334155;font-weight:600;margin-top:2px;">${escHtml(terminiZh)}</div>` : ''}
    <div class="popup-spec-grid">
      ${stationCount > 0 ? `<span class="popup-spec-pill">🚉 ${stationCount}${tr(L, '站', '駅', ' stns')}</span>` : ''}
      ${km > 0 ? `<span class="popup-spec-pill">📏 ${km} km</span>` : ''}
      ${headwayTxt ? `<span class="popup-spec-pill">⏱ ${escHtml(headwayTxt)}</span>` : ''}
      ${profile?.maxSpeedKmh >= 120 ? `<span class="popup-spec-pill">⚡ ${profile.maxSpeedKmh}km/h</span>` : ''}
    </div>
    <div style="font-size:10.5px;color:#475569;margin-top:5px;line-height:1.45;">
      ${svcNames ? `<div><strong>${tr(L, '車種', '種別', 'Types')}：</strong>${escHtml(svcNames)}</div>` : ''}
      ${profile?.firstTrain ? `<div><strong>${tr(L, '營運', '運行時間', 'Hours')}：</strong>${escHtml(profile.firstTrain)} – ${escHtml(profile.lastTrain)}</div>` : ''}
    </div>
    ${ttHtml}
  </div>`;
}

export function buildStationPopupHtml({
  name,
  nameEn = '',
  operators = [],
  timetable,
  xfer = '',
  lang,
  isZh = true,
}) {
  const L = normalizeLang(lang ?? isZh);
  const lines = timetable?.lines || [];
  const cleanName = String(name || '').endsWith('駅') ? name : `${name}駅`;

  const hasSuspended = lines.some((l) => l.alertStatus === 'suspended');
  const hasDelayed = lines.some((l) => l.alertStatus === 'delayed');
  const statusBadge = hasSuspended
    ? `<span style="background:#fef2f2;color:#dc2626;border:1px solid #fecaca;font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;">⚠ ${tr(L, '部分停駛', '一部見合わせ', 'Disrupted')}</span>`
    : hasDelayed
    ? `<span style="background:#fff7ed;color:#ea580c;border:1px solid #fed7aa;font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;">● ${tr(L, '延誤影響', '一部遅延', 'Delayed')}</span>`
    : `<span style="background:#ecfdf5;color:#059669;border:1px solid #a7f3d0;font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;">● ${tr(L, '正常運行', '平常運転', 'Normal')}</span>`;

  const pills = lines
    .slice(0, 5)
    .map((ln) => {
      const tc = ln.textColor || getContrastTextColor(ln.color);
      return `<span style="background:${escHtml(ln.color)};color:${escHtml(tc)};font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;">${escHtml(ln.lineName.replace('新幹線', ''))}</span>`;
    })
    .join(' ');

  const ttHtml = renderPopupTimetableHtml({
    timetable,
    headerLabelZh: '最近班次預告',
    headerLabelJa: '直近の発車案内',
    headerLabelEn: 'Next Departures',
    lang: L,
    limit: 6,
  });

  return `<div style="min-width:240px;max-width:295px;font-family:Inter,'Noto Sans TC','Noto Sans JP',sans-serif;">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
      <div style="font-size:14px;font-weight:800;color:#0f172a;">🚉 ${escHtml(cleanName)}${nameEn ? ` <span style="font-size:11px;font-weight:500;color:#64748b;">${escHtml(nameEn)}</span>` : ''}</div>
      ${statusBadge}
    </div>
    ${pills ? `<div style="display:flex;flex-wrap:wrap;gap:3px;margin:5px 0;">${pills}${lines.length > 5 ? `<span style="font-size:10px;color:#64748b;">+${lines.length - 5}${tr(L, '線', '路線', ' lines')}</span>` : ''}</div>` : ''}
    ${operators.length > 0 ? `<div style="font-size:10.8px;color:#475569;">🏢 ${escHtml(operators.join(' · '))}</div>` : ''}
    ${xfer ? `<div style="font-size:10.8px;color:#334155;margin-top:2px;">🔄 ${escHtml(xfer)}</div>` : ''}
    ${ttHtml}
  </div>`;
}
