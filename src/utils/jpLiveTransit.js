// All-System Real-Time Multi-Modal Japan Transit Telemetry Engine
// Supports: Shinkansen, JR, Metro, Private, 3rd-Sector, LRT/Tram, Monorail, Ropeway,
// Highway Express Buses, Ferries, Water Buses/Sightseeing Buses, and Domestic Trunk Flights.

import { JP_LIMITED_EXPRESS } from '../data/jpExtendedData';
import { JP_FERRIES } from '../data/jpPoisData';
import {
  JP_CITY_WATER_TRANSIT,
  JP_DOMESTIC_FLIGHTS,
  JP_HIGHWAY_BUSES,
  buildGeodesicArc,
} from '../data/jpTransitModesData';
import {
  ALL_SHINKANSEN_LINES,
  SHINKANSEN_STATIONS,
  URBAN_RAIL_LINES,
} from '../data/shinkansenData';
import {
  SHINKANSEN_FULL_CORRIDORS,
  generateTrainNumber,
  getContrastTextColor,
  getJstNow,
  getOrderedStationsForLine,
  getRailLineProfile,
  matchRailAlertsForLine,
  resolveOfficialLineColor,
} from './jpRailTimetable';
import { haversineKm } from './metrics';

function escHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtJstHm(totalMin) {
  const wrap = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrap / 60)).padStart(2, '0')}:${String(wrap % 60).padStart(2, '0')}`;
}

function parseHm(hm, fallback = 360) {
  const [h, m] = String(hm || '').split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : fallback;
}

export function sampleTrackAt(track, progress) {
  if (!track || track.length === 0) return [35.6812, 139.7671];
  if (track.length === 1) return track[0];
  const p = Math.max(0, Math.min(1, progress));
  const segLens = [];
  let total = 0;
  for (let i = 0; i < track.length - 1; i++) {
    const a = track[i];
    const b = track[i + 1];
    const d = Math.hypot((b[0] - a[0]) * 111, (b[1] - a[1]) * 91);
    segLens.push(d);
    total += d;
  }
  if (total <= 0) return track[0];
  let target = p * total;
  for (let i = 0; i < segLens.length; i++) {
    if (target <= segLens[i] || i === segLens.length - 1) {
      const ratio = segLens[i] > 0 ? Math.max(0, Math.min(1, target / segLens[i])) : 0;
      return [
        track[i][0] + (track[i + 1][0] - track[i][0]) * ratio,
        track[i][1] + (track[i + 1][1] - track[i][1]) * ratio,
      ];
    }
    target -= segLens[i];
  }
  return track[track.length - 1];
}

function sliceContinuousBetween(pts, startPt, endPt) {
  if (!pts?.length || pts.length < 2 || !startPt || !endPt) return null;
  let iA = 0;
  let iB = pts.length - 1;
  let dA = Infinity;
  let dB = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const da = Math.hypot(pts[i][0] - startPt[0], pts[i][1] - startPt[1]);
    if (da < dA) {
      dA = da;
      iA = i;
    }
    const db = Math.hypot(pts[i][0] - endPt[0], pts[i][1] - endPt[1]);
    if (db < dB) {
      dB = db;
      iB = i;
    }
  }
  if (iA === iB) return null;
  const lo = Math.min(iA, iB);
  const hi = Math.max(iA, iB);
  const sliced = pts.slice(lo, hi + 1);
  if (iA > iB) sliced.reverse();
  return sliced.length >= 2 ? sliced : null;
}

const SHK_ROLLING_STOCK = {
  TOKAIDO: 'N700S系 16両編成',
  SANYO: 'N700系 / さくら 8–16両',
  KYUSHU: '800系 / N700系 6–8両',
  NISHIKYUSHU: 'N700S かもめ 6両',
  TOHOKU: 'E5系 はやぶさ 10両',
  HOKKAIDO: 'H5系 / E5系 10両',
  JOETSU: 'E7系 12両編成',
  HOKURIKU: 'E7系 / W7系 12両',
  YAMAGATA: 'E8系 / E3系 つばさ 7両',
  AKITA: 'E6系 こまち 7両',
};

const SHK_TRUNK_JUNCTION = {
  HOKKAIDO: 'SHINAOMORI',
  JOETSU: 'OMIYA',
  HOKURIKU: 'TAKASAKI',
  YAMAGATA: 'FUKUSHIMA',
  AKITA: 'MORIOKA',
};

export const URBAN_RAIL_META = {
  YAMANOTE: { svc: '外回り', short: '山手線', op: 'JR東日本', model: 'E235系 11両', fare: 210, km: 34.5, tripMin: 60 },
  OSAKA_LOOP: { svc: '外回り', short: '環状線', op: 'JR西日本', model: '323系 8両', fare: 200, km: 21.7, tripMin: 42 },
  NARITA_EXP: { svc: '成田エクスプレス', short: "N'EX", op: 'JR東日本 / 京成', model: 'E259系 6-12両', fare: 3070, km: 79.2, tripMin: 53 },
  HARUKA: { svc: '関空特急 はるか', short: 'はるか', op: 'JR西日本', model: '281系/271系 6-9両', fare: 3110, km: 99.8, tripMin: 75 },
  SAPPORO_RAPID: { svc: '快速エアポート', short: 'エアポート', op: 'JR北海道', model: '733系 uシート 6両', fare: 1230, km: 46.6, tripMin: 37 },
  MEITETSU_AIR: { svc: '特急 ミュースカイ', short: 'μ-SKY', op: '名古屋鉄道', model: '2000系 全車特別車', fare: 1430, km: 39.8, tripMin: 28 },
  YUI_RAIL: { svc: '各停 ゆいレール', short: 'ゆいレール', op: '沖縄都市モノレール', model: '1000形 2-3両', fare: 370, km: 17.0, tripMin: 37 },
};

export const URBAN_RAIL_STOPS = {
  YAMANOTE: [
    { id: 'ym_tok', name: '東京', nameEn: 'Tokyo', lat: 35.6812, lng: 139.7671, isShk: true },
    { id: 'ym_aki', name: '秋葉原', nameEn: 'Akihabara', lat: 35.6984, lng: 139.7731 },
    { id: 'ym_uen', name: '上野', nameEn: 'Ueno', lat: 35.7138, lng: 139.7773, isShk: true },
    { id: 'ym_ike', name: '池袋', nameEn: 'Ikebukuro', lat: 35.7295, lng: 139.7109 },
    { id: 'ym_shj', name: '新宿', nameEn: 'Shinjuku', lat: 35.6896, lng: 139.7006 },
    { id: 'ym_shb', name: '渋谷', nameEn: 'Shibuya', lat: 35.6580, lng: 139.7016 },
    { id: 'ym_shg', name: '品川', nameEn: 'Shinagawa', lat: 35.6285, lng: 139.7388, isShk: true },
    { id: 'ym_tok2', name: '東京', nameEn: 'Tokyo', lat: 35.6812, lng: 139.7671, isShk: true },
  ],
  OSAKA_LOOP: [
    { id: 'ol_osa', name: '大阪', nameEn: 'Osaka', lat: 34.7025, lng: 135.4959 },
    { id: 'ol_kyo', name: '京橋', nameEn: 'Kyobashi', lat: 34.6962, lng: 135.5342 },
    { id: 'ol_tsr', name: '鶴橋', nameEn: 'Tsuruhashi', lat: 34.6652, lng: 135.5298 },
    { id: 'ol_ten', name: '天王寺', nameEn: 'Tennoji', lat: 34.6470, lng: 135.5137 },
    { id: 'ol_shin', name: '新今宮', nameEn: 'Shin-Imamiya', lat: 34.6500, lng: 135.5008 },
    { id: 'ol_ben', name: '弁天町', nameEn: 'Bentencho', lat: 34.6694, lng: 135.4622 },
    { id: 'ol_nis', name: '西九条', nameEn: 'Nishikujo', lat: 34.6828, lng: 135.4667 },
    { id: 'ol_osa2', name: '大阪', nameEn: 'Osaka', lat: 34.7025, lng: 135.4959 },
  ],
  NARITA_EXP: [
    { id: 'nx_tok', name: '東京', nameEn: 'Tokyo', lat: 35.6812, lng: 139.7671, isShk: true },
    { id: 'nx_fun', name: '船橋', nameEn: 'Funabashi', lat: 35.7017, lng: 139.9853 },
    { id: 'nx_chb', name: '千葉', nameEn: 'Chiba', lat: 35.6132, lng: 140.1134 },
    { id: 'nx_sak', name: '佐倉', nameEn: 'Sakura', lat: 35.7096, lng: 140.2259 },
    { id: 'nx_nrt2', name: '空港第2ビル', nameEn: 'Narita Terminal 2·3', lat: 35.7731, lng: 140.3875 },
    { id: 'nx_nrt1', name: '成田空港', nameEn: 'Narita Airport T1', lat: 35.7652, lng: 140.3863 },
  ],
  HARUKA: [
    { id: 'hk_kyo', name: '京都', nameEn: 'Kyoto', lat: 34.9858, lng: 135.7588, isShk: true },
    { id: 'hk_tkt', name: '高槻', nameEn: 'Takatsuki', lat: 34.8516, lng: 135.6177 },
    { id: 'hk_sos', name: '新大阪', nameEn: 'Shin-Osaka', lat: 34.7335, lng: 135.5003, isShk: true },
    { id: 'hk_osa', name: '大阪 (うめきた)', nameEn: 'Osaka', lat: 34.7040, lng: 135.4926 },
    { id: 'hk_ten', name: '天王寺', nameEn: 'Tennoji', lat: 34.6470, lng: 135.5137 },
    { id: 'hk_kix', name: '関西空港', nameEn: 'Kansai Airport', lat: 34.4342, lng: 135.2442 },
  ],
  SAPPORO_RAPID: [
    { id: 'sr_sap', name: '札幌', nameEn: 'Sapporo', lat: 43.0686, lng: 141.3508 },
    { id: 'sr_ssp', name: '新札幌', nameEn: 'Shin-Sapporo', lat: 43.0387, lng: 141.4725 },
    { id: 'sr_kth', name: '北広島', nameEn: 'Kitahiroshima', lat: 42.9810, lng: 141.5630 },
    { id: 'sr_enw', name: '恵庭', nameEn: 'Eniwa', lat: 42.8806, lng: 141.5778 },
    { id: 'sr_cht', name: '千歳', nameEn: 'Chitose', lat: 42.8286, lng: 141.6522 },
    { id: 'sr_mch', name: '南千歳', nameEn: 'Minami-Chitose', lat: 42.8058, lng: 141.6751 },
    { id: 'sr_cts', name: '新千歳空港', nameEn: 'New Chitose Airport', lat: 42.7875, lng: 141.6814 },
  ],
  MEITETSU_AIR: [
    { id: 'mt_nag', name: '名鉄名古屋', nameEn: 'Meitetsu Nagoya', lat: 35.1709, lng: 136.8815, isShk: true },
    { id: 'mt_kan', name: '金山', nameEn: 'Kanayama', lat: 35.1430, lng: 136.9012 },
    { id: 'mt_jin', name: '神宮前', nameEn: 'Jingumae', lat: 35.1257, lng: 136.9120 },
    { id: 'mt_otg', name: '太田川', nameEn: 'Otagawa', lat: 35.0195, lng: 136.8906 },
    { id: 'mt_tok', name: '常滑', nameEn: 'Tokoname', lat: 34.8906, lng: 136.8351 },
    { id: 'mt_ngo', name: '中部国際空港', nameEn: 'Chubu Centrair Airport', lat: 34.8584, lng: 136.8054 },
  ],
  YUI_RAIL: [
    { id: 'yr_oka', name: '那覇空港', nameEn: 'Naha Airport', lat: 26.2065, lng: 127.6522 },
    { id: 'yr_kbr', name: '県庁前', nameEn: 'Kenchomae', lat: 26.2144, lng: 127.6793 },
    { id: 'yr_mks', name: '牧志', nameEn: 'Makishi', lat: 26.2173, lng: 127.6924 },
    { id: 'yr_omr', name: 'おもろまち', nameEn: 'Omoromachi', lat: 26.2227, lng: 127.6984 },
    { id: 'yr_shr', name: '首里', nameEn: 'Shuri', lat: 26.2192, lng: 127.7254 },
    { id: 'yr_tdk', name: 'てだこ浦西', nameEn: 'Tedako-Uranishi', lat: 26.2416, lng: 127.7419 },
  ],
};

export const LIMITED_EXPRESS_META = {
  lex_thunderbird: { svc: 'サンダーバード', short: '雷鳥號', op: 'JR西日本', model: '683系 9-12両', fare: 4490, km: 136, tripMin: 84 },
  lex_azusa: { svc: 'あずさ', short: '梓號', op: 'JR東日本', model: 'E353系 9-12両', fare: 6620, km: 235, tripMin: 156 },
  lex_odoriko: { svc: 'サフィール踊り子', short: '踊り子', op: 'JR東日本 / 伊豆急', model: 'E261系 / E257系', fare: 4160, km: 167, tripMin: 145 },
  lex_kuroshio: { svc: 'くろしお', short: '黒潮號', op: 'JR西日本', model: '287系 / 283系', fare: 6820, km: 268, tripMin: 245 },
  lex_yakumo: { svc: 'やくも', short: '八雲號', op: 'JR西日本', model: '273系 新型振子', fare: 5720, km: 221, tripMin: 185 },
  lex_hokuto: { svc: '北斗', short: '北斗號', op: 'JR北海道', model: 'キハ261系 6-8両', fare: 9440, km: 318, tripMin: 220 },
  lex_sonic: { svc: 'ソニック', short: '音速號', op: 'JR九州', model: '883系 / 885系', fare: 5570, km: 199, tripMin: 130 },
  lex_yufuin: { svc: 'ゆふいんの森', short: '由布院森', op: 'JR九州', model: 'キハ71/72系 D&S', fare: 5690, km: 142, tripMin: 135 },
};

export const LIMITED_EXPRESS_STOPS = {
  lex_thunderbird: [
    { id: 'tb_osa', name: '大阪', nameEn: 'Osaka', lat: 34.7025, lng: 135.4959 },
    { id: 'tb_sos', name: '新大阪', nameEn: 'Shin-Osaka', lat: 34.7335, lng: 135.5003, isShk: true },
    { id: 'tb_tak', name: '高槻', nameEn: 'Takatsuki', lat: 34.8516, lng: 135.6177 },
    { id: 'tb_kyo', name: '京都', nameEn: 'Kyoto', lat: 34.9858, lng: 135.7588, isShk: true },
    { id: 'tb_kat', name: '堅田', nameEn: 'Katata', lat: 35.1180, lng: 135.9203 },
    { id: 'tb_omk', name: '近江今津', nameEn: 'Omi-Imazu', lat: 35.3991, lng: 136.0345 },
    { id: 'tb_tsu', name: '敦賀', nameEn: 'Tsuruga', lat: 35.6447, lng: 136.0764, isShk: true },
  ],
  lex_azusa: [
    { id: 'az_shj', name: '新宿', nameEn: 'Shinjuku', lat: 35.6896, lng: 139.7006 },
    { id: 'az_tac', name: '立川', nameEn: 'Tachikawa', lat: 35.6980, lng: 139.4137 },
    { id: 'az_hac', name: '八王子', nameEn: 'Hachioji', lat: 35.6556, lng: 139.3389 },
    { id: 'az_ots', name: '大月', nameEn: 'Otsuki', lat: 35.6132, lng: 138.9429 },
    { id: 'az_kof', name: '甲府', nameEn: 'Kofu', lat: 35.6672, lng: 138.5689 },
    { id: 'az_kob', name: '小淵沢', nameEn: 'Kobuchizawa', lat: 35.8644, lng: 138.3164 },
    { id: 'az_chs', name: '茅野', nameEn: 'Chino', lat: 35.9942, lng: 138.1520 },
    { id: 'az_kam', name: '上諏訪', nameEn: 'Kami-Suwa', lat: 36.0467, lng: 138.1167 },
    { id: 'az_shj2', name: '塩尻', nameEn: 'Shiojiri', lat: 36.1142, lng: 137.9481 },
    { id: 'az_mat', name: '松本', nameEn: 'Matsumoto', lat: 36.2308, lng: 137.9644 },
  ],
  lex_odoriko: [
    { id: 'od_tok', name: '東京', nameEn: 'Tokyo', lat: 35.6812, lng: 139.7671, isShk: true },
    { id: 'od_shg', name: '品川', nameEn: 'Shinagawa', lat: 35.6285, lng: 139.7388, isShk: true },
    { id: 'od_yok', name: '横浜', nameEn: 'Yokohama', lat: 35.4658, lng: 139.6223 },
    { id: 'od_oda', name: '小田原', nameEn: 'Odawara', lat: 35.2562, lng: 139.1556, isShk: true },
    { id: 'od_ata', name: '熱海', nameEn: 'Atami', lat: 35.1036, lng: 139.0777, isShk: true },
    { id: 'od_ito', name: '伊東', nameEn: 'Ito', lat: 34.9748, lng: 139.0921 },
    { id: 'od_izk', name: '伊豆高原', nameEn: 'Izu-Kogen', lat: 34.8777, lng: 139.1083 },
    { id: 'od_kaw', name: '河津', nameEn: 'Kawazu', lat: 34.7493, lng: 138.9959 },
    { id: 'od_izs', name: '伊豆急下田', nameEn: 'Izukyu-Shimoda', lat: 34.6789, lng: 138.9447 },
  ],
  lex_kuroshio: [
    { id: 'kr_sos', name: '新大阪', nameEn: 'Shin-Osaka', lat: 34.7335, lng: 135.5003, isShk: true },
    { id: 'kr_ten', name: '天王寺', nameEn: 'Tennoji', lat: 34.6470, lng: 135.5137 },
    { id: 'kr_hin', name: '日根野', nameEn: 'Hineno', lat: 34.3917, lng: 135.3311 },
    { id: 'kr_wak', name: '和歌山', nameEn: 'Wakayama', lat: 34.2325, lng: 135.1917 },
    { id: 'kr_gob', name: '御坊', nameEn: 'Gobo', lat: 33.8894, lng: 135.1617 },
    { id: 'kr_tan', name: '紀伊田辺', nameEn: 'Kii-Tanabe', lat: 33.7337, lng: 135.3831 },
    { id: 'kr_shh', name: '白浜', nameEn: 'Shirahama', lat: 33.6889, lng: 135.3447 },
    { id: 'kr_kus', name: '串本', nameEn: 'Kushimoto', lat: 33.4750, lng: 135.7806 },
    { id: 'kr_kkt', name: '紀伊勝浦', nameEn: 'Kii-Katsuura', lat: 33.6289, lng: 135.9414 },
    { id: 'kr_shg', name: '新宮', nameEn: 'Shingu', lat: 33.7267, lng: 135.9936 },
  ],
  lex_yakumo: [
    { id: 'yk_oka', name: '岡山', nameEn: 'Okayama', lat: 34.6665, lng: 133.9185, isShk: true },
    { id: 'yk_kur', name: '倉敷', nameEn: 'Kurashiki', lat: 34.6018, lng: 133.7654 },
    { id: 'yk_bic', name: '備中高梁', nameEn: 'Bitchu-Takahashi', lat: 34.7924, lng: 133.6186 },
    { id: 'yk_ni', name: '新見', nameEn: 'Niimi', lat: 34.9750, lng: 133.4577 },
    { id: 'yk_yon', name: '米子', nameEn: 'Yonago', lat: 35.4233, lng: 133.3367 },
    { id: 'yk_yas', name: '安来', nameEn: 'Yasugi', lat: 35.4267, lng: 133.2558 },
    { id: 'yk_mat', name: '松江', nameEn: 'Matsue', lat: 35.4642, lng: 133.0636 },
    { id: 'yk_shm', name: '宍道', nameEn: 'Shinji', lat: 35.4050, lng: 132.9058 },
    { id: 'yk_izm', name: '出雲市', nameEn: 'Izumoshi', lat: 35.3608, lng: 132.7556 },
  ],
  lex_hokuto: [
    { id: 'hkd_hkd', name: '函館', nameEn: 'Hakodate', lat: 41.7736, lng: 140.7264 },
    { id: 'hkd_gor', name: '五稜郭', nameEn: 'Goryokaku', lat: 41.8034, lng: 140.7336 },
    { id: 'hkd_shb', name: '新函館北斗', nameEn: 'Shin-Hakodate-Hokuto', lat: 41.9045, lng: 140.6482, isShk: true },
    { id: 'hkd_onm', name: '大沼公園', nameEn: 'Onuma-Koen', lat: 41.9817, lng: 140.6708 },
    { id: 'hkd_mor', name: '森', nameEn: 'Mori', lat: 42.1086, lng: 140.5736 },
    { id: 'hkd_yak', name: '八雲', nameEn: 'Yakumo', lat: 42.2533, lng: 140.2706 },
    { id: 'hkd_osh', name: '長万部', nameEn: 'Oshamambe', lat: 42.5127, lng: 140.3752 },
    { id: 'hkd_toy', name: '洞爺', nameEn: 'Toya', lat: 42.5536, lng: 140.8186 },
    { id: 'hkd_dat', name: '伊達紋別', nameEn: 'Date-Mombetsu', lat: 42.4733, lng: 140.8586 },
    { id: 'hkd_hig', name: '東室蘭', nameEn: 'Higashi-Muroran', lat: 42.3469, lng: 141.0319 },
    { id: 'hkd_nob', name: '登別', nameEn: 'Noboribetsu', lat: 42.4567, lng: 141.1167 },
    { id: 'hkd_tom', name: '苫小牧', nameEn: 'Tomakomai', lat: 42.6394, lng: 141.5967 },
    { id: 'hkd_mch', name: '南千歳', nameEn: 'Minami-Chitose', lat: 42.8058, lng: 141.6751 },
    { id: 'hkd_ssp', name: '新札幌', nameEn: 'Shin-Sapporo', lat: 43.0387, lng: 141.4725 },
    { id: 'hkd_sap', name: '札幌', nameEn: 'Sapporo', lat: 43.0686, lng: 141.3508 },
  ],
  lex_sonic: [
    { id: 'sn_hak', name: '博多', nameEn: 'Hakata', lat: 33.5902, lng: 130.4207, isShk: true },
    { id: 'sn_ori', name: '折尾', nameEn: 'Orio', lat: 33.8647, lng: 130.7131 },
    { id: 'sn_kur', name: '黒崎', nameEn: 'Kurosaki', lat: 33.8669, lng: 130.7664 },
    { id: 'sn_kok', name: '小倉', nameEn: 'Kokura', lat: 33.8868, lng: 130.8825, isShk: true },
    { id: 'sn_yuk', name: '行橋', nameEn: 'Yukuhashi', lat: 33.7294, lng: 130.9722 },
    { id: 'sn_nak', name: '中津', nameEn: 'Nakatsu', lat: 33.5976, lng: 131.1897 },
    { id: 'sn_usa', name: '宇佐', nameEn: 'Usa', lat: 33.5539, lng: 131.3489 },
    { id: 'sn_kit', name: '杵築', nameEn: 'Kitsuki', lat: 33.4281, lng: 131.5914 },
    { id: 'sn_bep', name: '別府', nameEn: 'Beppu', lat: 33.2794, lng: 131.5003 },
    { id: 'sn_oit', name: '大分', nameEn: 'Oita', lat: 33.2328, lng: 131.6064 },
  ],
  lex_yufuin: [
    { id: 'yf_hak', name: '博多', nameEn: 'Hakata', lat: 33.5902, lng: 130.4207, isShk: true },
    { id: 'yf_fut', name: '二日市', nameEn: 'Futsukaichi', lat: 33.4950, lng: 130.5172 },
    { id: 'yf_tos', name: '鳥栖', nameEn: 'Tosu', lat: 33.3712, lng: 130.5197 },
    { id: 'yf_kur', name: '久留米', nameEn: 'Kurume', lat: 33.3198, lng: 130.5015, isShk: true },
    { id: 'yf_hit', name: '日田', nameEn: 'Hita', lat: 33.3177, lng: 130.9383 },
    { id: 'yf_bun', name: '豊後森', nameEn: 'Bungo-Mori', lat: 33.2781, lng: 131.1558 },
    { id: 'yf_yuf', name: '由布院', nameEn: 'Yufuin', lat: 33.2625, lng: 131.3547 },
    { id: 'yf_bep', name: '別府', nameEn: 'Beppu', lat: 33.2794, lng: 131.5003 },
  ],
};

function computeStopFractions(stops) {
  if (!stops || stops.length < 2) return [0, 1];
  const cum = [0];
  let total = 0;
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    const d =
      Number.isFinite(a?.lat) && Number.isFinite(b?.lat)
        ? Math.max(0.4, haversineKm([a.lat, a.lng], [b.lat, b.lng]))
        : 5;
    total += d;
    cum.push(total);
  }
  return cum.map((x) => (total > 0 ? x / total : 0));
}

export function computeVehicleTelemetry(spec, nowMs = Date.now()) {
  const jst = getJstNow(new Date(nowMs));
  const nowSec = nowMs / 1000;
  const rawProg = ((nowSec / Math.max(30, spec.speedCycle || 180)) + (spec.offset || 0)) % 1;
  const normProg = rawProg < 0 ? rawProg + 1 : rawProg;
  const trackProg = spec.dir < 0 ? 1 - normProg : normProg;
  const [lat, lng] = sampleTrackAt(spec.track, trackProg);

  const dirStops =
    spec.stops?.length >= 2
      ? spec.dir < 0
        ? [...spec.stops].reverse()
        : spec.stops
      : [
          { name: spec.originFallback || '始發站', lat: spec.track[0][0], lng: spec.track[0][1] },
          {
            name: spec.destFallback || '終點站',
            lat: spec.track[spec.track.length - 1][0],
            lng: spec.track[spec.track.length - 1][1],
          },
        ];

  const stopFracs = computeStopFractions(dirStops);
  let segIdx = 0;
  for (let i = 0; i < stopFracs.length - 1; i++) {
    if (normProg >= stopFracs[i] && normProg <= stopFracs[i + 1]) {
      segIdx = i;
      break;
    }
    if (normProg > stopFracs[i + 1]) segIdx = i;
  }
  const fromStop = dirStops[segIdx] || dirStops[0];
  const toStop = dirStops[Math.min(dirStops.length - 1, segIdx + 1)] || dirStops[dirStops.length - 1];
  const span = Math.max(0.005, (stopFracs[segIdx + 1] ?? 1) - (stopFracs[segIdx] ?? 0));
  const segmentFrac = Math.max(0, Math.min(1, (normProg - (stopFracs[segIdx] ?? 0)) / span));
  const segmentPct = Math.round(segmentFrac * 100);
  const corridorPct = Math.round(normProg * 100);

  const realTripMin = Math.max(8, spec.realTripMin || 45);
  const remainTotalMin = Math.max(1, Math.round((1 - normProg) * realTripMin));
  const nextFrac = stopFracs[Math.min(stopFracs.length - 1, segIdx + 1)] ?? 1;
  const nextEtaMin = Math.max(1, Math.round((nextFrac - normProg) * realTripMin));

  const maxSpd = spec.maxSpeedKmh || 80;
  let liveSpeedKmh = maxSpd;
  if (spec.modeKey === 'flight') {
    const phase = normProg < 0.16 ? 0.55 + (normProg / 0.16) * 0.45 : normProg > 0.84 ? 0.55 + ((1 - normProg) / 0.16) * 0.45 : 1;
    liveSpeedKmh = Math.round(maxSpd * phase);
  } else if (spec.modeKey === 'ferry' || spec.modeKey === 'water_bus') {
    liveSpeedKmh = Math.round(maxSpd * (0.85 + 0.15 * Math.sin(segmentFrac * Math.PI)));
  } else {
    liveSpeedKmh = Math.round(maxSpd * (0.62 + 0.36 * Math.sin(segmentFrac * Math.PI)));
  }
  const knots =
    spec.modeKey === 'ferry' || spec.modeKey === 'water_bus'
      ? Number((liveSpeedKmh / 1.852).toFixed(1))
      : null;

  let altitudeFt = 0;
  if (spec.modeKey === 'flight' && spec.altitudeFt) {
    const climb =
      normProg < 0.22
        ? Math.sin((normProg / 0.22) * (Math.PI / 2))
        : normProg > 0.78
        ? Math.sin(((1 - normProg) / 0.22) * (Math.PI / 2))
        : 1;
    altitudeFt = Math.max(1200, Math.round((spec.altitudeFt * climb) / 100) * 100);
  }

  const remainingStops = [];
  for (let j = segIdx + 1; j < dirStops.length; j++) {
    const s = dirStops[j];
    const offMin = Math.max(1, Math.round((stopFracs[j] - normProg) * realTripMin));
    remainingStops.push({
      id: s.id || `${spec.id}_st_${j}`,
      idx: j,
      name: s.name,
      nameEn: s.nameEn || '',
      lat: s.lat,
      lng: s.lng,
      isShk: Boolean(s.isShk),
      lines: s.lines || [],
      isStop: true,
      isCurrent: false,
      relPos: 'after',
      offsetMin: offMin,
      distKm: Number(((stopFracs[j] - normProg) * (spec.totalKm || 50)).toFixed(1)),
      timeStr: fmtJstHm(jst.totalMin + offMin),
    });
  }

  return {
    ...spec,
    lat,
    lng,
    jst,
    originName: dirStops[0]?.name || '',
    destName: dirStops[dirStops.length - 1]?.name || '',
    fromStop,
    toStop,
    nextStop: toStop,
    segmentPct,
    corridorPct,
    liveSpeedKmh,
    knots,
    altitudeFt,
    altitudeM: altitudeFt ? Math.round(altitudeFt * 0.3048) : 0,
    nextEtaMin,
    nextArrTimeStr: fmtJstHm(jst.totalMin + nextEtaMin),
    destEtaMin: remainTotalMin,
    destArrTimeStr: fmtJstHm(jst.totalMin + remainTotalMin),
    remainingStops,
    trackProg,
  };
}

export function buildLiveVehiclePopupHtml(telemetry, isZh = true) {
  if (!telemetry) return '';
  const color = telemetry.color || '#0b5cab';
  const txtCol = telemetry.textColor || getContrastTextColor(color);
  const badgeText = isZh ? telemetry.modeBadgeZh : telemetry.modeBadgeEn;
  const isSusp = telemetry.alertStatus === 'suspended';
  const isDel = telemetry.alertStatus === 'delayed';
  const statusPill = isSusp
    ? `<span style="background:#fef2f2;color:#dc2626;border:1px solid #fecaca;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;">⚠ ${isZh ? '停駛注意' : 'Suspended'}</span>`
    : isDel
    ? `<span style="background:#fff7ed;color:#ea580c;border:1px solid #fed7aa;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;">● ${isZh ? '延誤影響' : 'Delayed'}</span>`
    : `<span style="background:#ecfdf5;color:#059669;border:1px solid #a7f3d0;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;">● ${isZh ? '準點運行' : 'On Time'}</span>`;

  const speedText =
    telemetry.modeKey === 'flight'
      ? `FL${Math.round((telemetry.altitudeFt || 32000) / 100)} · ${telemetry.liveSpeedKmh} km/h`
      : telemetry.knots != null
      ? `${telemetry.knots} kt (${telemetry.liveSpeedKmh} km/h)`
      : `${telemetry.liveSpeedKmh} km/h`;

  const nextPreview = (telemetry.remainingStops || []).slice(0, 3);
  const stopsHtml = nextPreview.length
    ? `<div class="popup-tt-box">
        <div class="popup-tt-hdr">
          <span>🧭 ${isZh ? '前方停靠站預告' : 'Upcoming Stops'}</span>
          <span class="num">${isZh ? `全線 ${telemetry.corridorPct}%` : `${telemetry.corridorPct}%`}</span>
        </div>
        ${nextPreview
          .map((st, idx) => {
            const isTerm = idx === nextPreview.length - 1 && telemetry.remainingStops.length <= 3;
            return `<div class="popup-tt-row" style="grid-template-columns:auto minmax(0,1fr) auto auto;">
              <span style="width:7px;height:7px;border-radius:999px;background:${escHtml(idx === 0 ? color : '#94a3b8')};display:inline-block;"></span>
              <span class="popup-tt-dest">${escHtml(st.name)}${isTerm ? ` (${isZh ? '終點' : 'End'})` : ''}</span>
              <span class="popup-tt-time num">${escHtml(st.timeStr)}</span>
              <span class="popup-tt-eta num">${idx === 0 ? `${st.offsetMin}分` : `+${st.offsetMin}分`}</span>
            </div>`;
          })
          .join('')}
      </div>`
    : '';

  return `<div style="min-width:245px;max-width:300px;font-family:Inter,'Noto Sans TC',sans-serif;">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:5px;margin-bottom:4px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:4px;min-width:0;">
        <span style="background:${escHtml(color)};color:${escHtml(txtCol)};font-size:9.8px;font-weight:800;padding:1px 6px;border-radius:999px;white-space:nowrap;">${escHtml(badgeText)}</span>
        <span style="font-size:10.5px;color:#475569;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(telemetry.operator || '')}</span>
      </div>
      ${statusPill}
    </div>
    <div style="font-size:13.8px;font-weight:800;color:#0f172a;line-height:1.25;">${escHtml(telemetry.lineName)} · ${escHtml(telemetry.serviceLabel)}</div>
    <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:3px;">
      ${telemetry.vehicleModel ? `<span class="popup-spec-pill">${escHtml(telemetry.vehicleModel)}</span>` : ''}
      ${telemetry.fareJpy ? `<span class="popup-spec-pill num">💴 ¥${telemetry.fareJpy.toLocaleString()}</span>` : ''}
      ${telemetry.platformHint ? `<span class="popup-spec-pill num">🚪 ${escHtml(telemetry.platformHint)}</span>` : ''}
    </div>
    <div style="margin-top:6px;padding:6px 8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:7px;">
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;font-weight:700;color:#0f172a;gap:6px;">
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(telemetry.fromStop?.name || telemetry.originName)}</span>
        <span style="font-size:10px;color:#64748b;flex-shrink:0;">▶ ${telemetry.segmentPct}% ▶</span>
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:right;">${escHtml(telemetry.toStop?.name || telemetry.destName)}</span>
      </div>
      <div style="height:5px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin-top:4px;">
        <div style="width:${telemetry.segmentPct}%;height:100%;background:${escHtml(color)};border-radius:999px;"></div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:10.3px;color:#475569;margin-top:4px;">
        <span class="num">⚡ ${escHtml(speedText)}</span>
        <span class="num">${isZh ? `終點 ${telemetry.destArrTimeStr}着` : `Dest ${telemetry.destArrTimeStr}`}</span>
      </div>
    </div>
    ${stopsHtml}
  </div>`;
}

export function buildTransportRoutePopupHtml({ item, mode, isZh = true, nowDate = new Date() }) {
  if (!item) return '';
  const jst = getJstNow(nowDate);
  const color = item.color || (mode === 'domestic_flights' ? '#0369a1' : mode === 'ferries' ? '#0284c7' : '#059669');
  const txtCol = getContrastTextColor(color);

  const badgeMap = {
    highway_buses: isZh ? '🚌 高速巴士' : '🚌 Highway Bus',
    domestic_flights: isZh ? '✈️ 國內航線' : '✈️ Domestic Flight',
    ferries: isZh ? '⛴️ 跨海渡輪' : '⛴️ Maritime Ferry',
    city_water_transit:
      item.subMode === 'water_bus'
        ? isZh
          ? '🛥️ 水上巴士'
          : '🛥️ Water Bus'
        : isZh
        ? '🚎 觀光循環巴士'
        : '🚎 Sightseeing Bus',
  };

  const titleEmoji =
    mode === 'domestic_flights'
      ? '✈️'
      : mode === 'ferries'
      ? '⛴️'
      : mode === 'city_water_transit' && item.subMode === 'water_bus'
      ? '🛥️'
      : '🚌';

  const durationText = item.durationMin
    ? item.durationMin >= 60
      ? `${Math.floor(item.durationMin / 60)}h ${item.durationMin % 60}m`
      : `${item.durationMin}m`
    : item.duration || '';

  // Compute upcoming 3 departures for this route
  const hw =
    item.headwayMin ||
    (mode === 'domestic_flights'
      ? Math.max(20, Math.round(960 / Math.max(4, item.dailyFlights || 12)))
      : mode === 'ferries'
      ? 60
      : 30);
  const firstMin = parseHm(item.firstBus || item.firstSvc, 360);
  const lastMin = parseHm(item.lastBus || item.lastSvc, 1380);
  const effNow = jst.totalMin < 240 ? jst.totalMin + 1440 : jst.totalMin;
  const startMin = Math.max(firstMin, effNow);
  const aligned = startMin + ((hw - (startMin % hw)) % hw);
  const dirList =
    mode === 'domestic_flights'
      ? [item.toZh || item.toIata, item.fromZh || item.fromIata].filter(Boolean)
      : item.stops?.length >= 2
      ? [item.stops[item.stops.length - 1].name, item.stops[0].name].filter(Boolean)
      : [item.zh];
  const uniqueDirs = [];
  dirList.forEach((d) => {
    if (d && !uniqueDirs.includes(d)) uniqueDirs.push(d);
  });
  if (!uniqueDirs.length) uniqueDirs.push(item.zh || '本線');

  const dirGroupsHtml = uniqueDirs
    .map((destName, dirIdx) => {
      const dirTitle = isZh ? `▸ 往 ${destName}` : `▸ For ${destName}`;
      const stagger = dirIdx === 0 ? 0 : Math.round(hw * 0.45);
      const dirStart = aligned + stagger;
      const dRows = [];
      for (let i = 0; i < 2; i++) {
        const depM = dirStart <= lastMin ? dirStart + i * hw : firstMin + stagger + i * hw;
        const isNextDay = depM > lastMin;
        const waitM = isNextDay ? null : depM - effNow;
        const seqNum = dirIdx + i * 2;
        const svcCode =
          mode === 'domestic_flights'
            ? `${item.flightPrefixes?.[seqNum % (item.flightPrefixes?.length || 1)] || 'NH'}${11 + seqNum}`
            : mode === 'ferries'
            ? `${seqNum + 1}便`
            : mode === 'highway_buses'
            ? `${101 + seqNum}号`
            : `#${seqNum + 1}`;
        dRows.push({
          svcCode,
          dest: `${destName}${isZh ? '行' : ''}`,
          timeStr: fmtJstHm(isNextDay ? firstMin + stagger + i * hw : depM),
          eta: isNextDay ? (isZh ? '明首班' : 'Next') : waitM <= 2 ? (isZh ? '即將開出' : 'Due') : `${waitM}分`,
        });
      }
      return `<div class="popup-tt-dir-hdr">${escHtml(dirTitle)}</div>${dRows
        .map(
          (r) => `<div class="popup-tt-row" style="grid-template-columns:auto minmax(0,1fr) auto auto;">
            <span class="popup-tt-badge" style="background:${escHtml(color)};color:${escHtml(txtCol)};">${escHtml(r.svcCode)}</span>
            <span class="popup-tt-dest">${escHtml(r.dest)}</span>
            <span class="popup-tt-time num">${escHtml(r.timeStr)}</span>
            <span class="popup-tt-eta num">${escHtml(r.eta)}</span>
          </div>`
        )
        .join('')}`;
    })
    .join('');

  return `<div style="min-width:240px;max-width:295px;font-family:Inter,'Noto Sans TC',sans-serif;">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:5px;margin-bottom:4px;flex-wrap:wrap;">
      <span style="background:${escHtml(color)};color:${escHtml(txtCol)};font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;">${escHtml(badgeMap[mode] || mode)}</span>
      <span style="font-size:10.8px;color:#475569;">${escHtml(item.operator || item.airlines || '')}</span>
    </div>
    <div style="font-size:13.8px;font-weight:800;color:#0f172a;line-height:1.25;">${titleEmoji} ${escHtml(isZh ? item.zh : item.en)}</div>
    <div class="popup-spec-grid">
      ${durationText ? `<span class="popup-spec-pill num">⏱ ${escHtml(durationText)}</span>` : ''}
      ${item.fareJpy ? `<span class="popup-spec-pill num">💴 ¥${item.fareJpy.toLocaleString()}</span>` : ''}
      ${item.dailyFlights ? `<span class="popup-spec-pill num">🛫 每日 ${item.dailyFlights}班</span>` : ''}
      ${item.busTypeZh || item.vesselOrBusZh || item.aircraft ? `<span class="popup-spec-pill">${escHtml(item.busTypeZh || item.vesselOrBusZh || item.aircraft)}</span>` : ''}
    </div>
    <div class="popup-tt-box">
      <div class="popup-tt-hdr">
        <span>🕐 ${isZh ? '最近班次預告（按方向）' : 'Next Departures (By Dir)'}</span>
        <span class="num">JST ${escHtml(jst.timeStr)}</span>
      </div>
      ${dirGroupsHtml}
    </div>
  </div>`;
}

export function buildLiveTransitSpecs({
  overlays = {},
  selectedShinkansen = [],
  selectedRailCats = [],
  railGeo = null,
  expresswaysGeo = null,
  allRailwaysData = null,
  allStationsData = null,
  bounds = null,
  zoom = 6,
  cityLive = null,
}) {
  if (!overlays.live_trains) return [];
  const specs = [];
  const alerts = cityLive?.railAlerts || [];
  const jst = getJstNow();

  const inBounds = (lat, lng, pad = 0.25) => {
    if (!bounds) return true;
    return (
      lat >= bounds.south - pad &&
      lat <= bounds.north + pad &&
      lng >= bounds.west - pad &&
      lng <= bounds.east + pad
    );
  };

  const boxIntersects = (bb) => {
    if (!bounds || !bb) return true;
    return !(bb[2] < bounds.south - 0.1 || bb[0] > bounds.north + 0.1 || bb[3] < bounds.west - 0.1 || bb[1] > bounds.east + 0.1);
  };

  // 1. Shinkansen Live Trains (always included when live_trains + shinkansen or no other transport mode on)
  const hasAnySubMode =
    overlays.shinkansen ||
    overlays.all_railways ||
    overlays.lrt_tram ||
    overlays.monorail_agt ||
    overlays.cable_lrt_other ||
    overlays.urban_rail ||
    overlays.limited_express ||
    overlays.highway_buses ||
    overlays.domestic_flights ||
    overlays.ferries ||
    overlays.city_water_transit;

  if (overlays.shinkansen || !hasAnySubMode) {
    const activeSet = new Set(selectedShinkansen || []);
    ALL_SHINKANSEN_LINES.filter((l) => activeSet.has(l.code)).forEach((line, lIdx) => {
      const corridorIds = SHINKANSEN_FULL_CORRIDORS[line.code] || line.stationIds || [];
      const sts = corridorIds
        .map((id) => SHINKANSEN_STATIONS[id])
        .filter(Boolean)
        .map((s) => ({ id: s.id, name: s.zh, nameEn: s.en, lat: s.lat, lng: s.lng, isShk: true, lines: s.lines }));
      if (sts.length < 2) return;

      // Join TOHOKU trunk slice if branch Shinkansen runs through Tokyo
      const branchCont = railGeo?.shinkansen?.[line.code]?.continuous;
      const tohokuCont = railGeo?.shinkansen?.TOHOKU?.continuous;
      const jId = SHK_TRUNK_JUNCTION[line.code];
      let track = null;
      if (jId && SHINKANSEN_STATIONS[jId] && SHINKANSEN_STATIONS.TOKYO && tohokuCont?.length && branchCont?.length) {
        const jSt = SHINKANSEN_STATIONS[jId];
        const tSt = SHINKANSEN_STATIONS.TOKYO;
        const trunkLeg = sliceContinuousBetween(tohokuCont, [tSt.lat, tSt.lng], [jSt.lat, jSt.lng]);
        if (trunkLeg?.length) {
          track = [...trunkLeg, ...branchCont.slice(1)];
        }
      }
      if (!track?.length) {
        track = branchCont?.length >= 2 ? branchCont : sts.map((s) => [s.lat, s.lng]);
      }

      const totalKm = Math.round(
        sts.reduce((acc, s, idx) => (idx === 0 ? 0 : acc + haversineKm([sts[idx - 1].lat, sts[idx - 1].lng], [s.lat, s.lng]) * 1.15), 0)
      );
      const count = sts.length >= 16 ? 4 : 2;
      const svcShort = line.trains.split(' ')[0];
      const lineAlerts = matchRailAlertsForLine(line.zh, alerts);
      const alertStatus = lineAlerts.some((a) => a.severity === 'suspended')
        ? 'suspended'
        : lineAlerts.length > 0
        ? 'delayed'
        : 'on_time';

      for (let t = 0; t < count; t++) {
        const dir = t % 2 === 0 ? 1 : -1;
        const trNo = generateTrainNumber({
          lineName: line.zh,
          category: 'shinkansen',
          serviceShort: svcShort,
          direction: dir > 0 ? 'down' : 'up',
          depMin: jst.totalMin,
          slotIdx: t,
        });
        const label = `${svcShort}${trNo.replace('号', '')}`;
        const realTripMin = Math.max(45, Math.round((totalKm / Math.max(160, (line.maxSpeedKmh || 270) * 0.72)) * 60));
        specs.push({
          id: `live_shk_${line.code}_${t}`,
          modeKey: 'shinkansen',
          modeBadgeZh: '🚄 新幹線',
          modeBadgeEn: '🚄 Shinkansen',
          pinType: 'train_live',
          pinSize: 20,
          shortLabel: label,
          lineName: line.zh,
          operator: line.operator,
          serviceLabel: `${svcShort} ${trNo}`,
          vehicleModel: SHK_ROLLING_STOCK[line.code] || '新幹線 16両',
          color: line.color,
          textColor: getContrastTextColor(line.color),
          maxSpeedKmh: line.maxSpeedKmh || 285,
          totalKm,
          fareJpy: Math.round((totalKm * 24) / 100) * 100,
          platformHint: `${11 + ((lIdx * 2 + (dir > 0 ? 0 : 1)) % 8)}番線`,
          alerts: lineAlerts,
          alertStatus,
          track,
          stops: sts,
          dir,
          speedCycle: Math.max(480, Math.round(realTripMin * 60)),
          realTripMin,
          offset: t / count + lIdx * 0.13,
        });
      }
    });
  }

  // 2. All-Japan OSM Railways + LRT/Tram + Monorail/AGT + Cableway (viewport-culled + quota diversity for 60fps!)
  if (
    (overlays.all_railways || overlays.lrt_tram || overlays.monorail_agt || overlays.cable_lrt_other) &&
    allRailwaysData?.lines?.length
  ) {
    const activeCatSet = new Set(selectedRailCats || []);
    const lrtSet = new Set(['lrt_tram', 'tram_mono']);
    const monoSet = new Set(['mono_other']);
    const cableSet = new Set(['cable_ropeway']);
    const cand = [];
    for (const ln of allRailwaysData.lines) {
      if (!ln?.s?.length) continue;
      const inAll = Boolean(overlays.all_railways && activeCatSet.has(ln.c) && !(overlays.shinkansen && ln.c === 'shinkansen'));
      const inLrt = Boolean(overlays.lrt_tram && lrtSet.has(ln.c));
      const inMono = Boolean(overlays.monorail_agt && monoSet.has(ln.c));
      const inCable = Boolean(overlays.cable_lrt_other && cableSet.has(ln.c));
      if (!inAll && !inLrt && !inMono && !inCable) continue;
      if (ln.c === 'shinkansen' && overlays.shinkansen) continue;
      if (!boxIntersects(ln.bb)) continue;
      cand.push(ln);
    }

    // Prioritize higher station count & longer lines, enforcing category quota diversity
    cand.sort((a, b) => (b.st || 0) - (a.st || 0) || (b.km || 0) - (a.km || 0));
    const maxOsmVehicles = zoom < 9 ? 16 : zoom < 12 ? 24 : 32;
    const picked = [];
    const seenIds = new Set();
    const quotas = [
      ['lrt_tram', 8],
      ['mono_other', 8],
      ['cable_ropeway', 6],
    ];
    quotas.forEach(([catKey, qCap]) => {
      let cCount = 0;
      for (const ln of cand) {
        if (picked.length >= maxOsmVehicles || cCount >= qCap) break;
        if (ln.c === catKey || (catKey === 'lrt_tram' && ln.c === 'tram_mono')) {
          const lid = ln.id || ln.n;
          if (!seenIds.has(lid)) {
            seenIds.add(lid);
            picked.push(ln);
            cCount += 1;
          }
        }
      }
    });
    for (const ln of cand) {
      if (picked.length >= maxOsmVehicles) break;
      const lid = ln.id || ln.n;
      if (!seenIds.has(lid)) {
        seenIds.add(lid);
        picked.push(ln);
      }
    }

    picked.forEach((ln, idx) => {
      let bestSeg = ln.s[0];
      for (const s of ln.s) {
        if (s.length > bestSeg.length) bestSeg = s;
      }
      if (!bestSeg || bestSeg.length < 2) return;

      const ordSt = allStationsData ? getOrderedStationsForLine(ln, allStationsData) : [];
      const fallbackPair = String(ln.n || '').match(/\(([^()↔–—-]+)[↔–—-]([^()]+)\)/);
      const isCable = ln.c === 'cable_ropeway';
      const stops =
        ordSt.length >= 2
          ? ordSt.map((s) => ({ id: s.id, name: s.name, nameEn: s.nameEn, lat: s.lat, lng: s.lng, lines: s.lines }))
          : fallbackPair
          ? [
              { name: fallbackPair[1].trim(), lat: bestSeg[0][0], lng: bestSeg[0][1] },
              { name: fallbackPair[2].trim(), lat: bestSeg[bestSeg.length - 1][0], lng: bestSeg[bestSeg.length - 1][1] },
            ]
          : isCable
          ? [
              { name: `${ln.n} 山麓駅`, lat: bestSeg[0][0], lng: bestSeg[0][1] },
              { name: `${ln.n} 山頂駅`, lat: bestSeg[bestSeg.length - 1][0], lng: bestSeg[bestSeg.length - 1][1] },
            ]
          : [
              { name: `${ln.n} 始発`, lat: bestSeg[0][0], lng: bestSeg[0][1] },
              { name: `${ln.n} 終着`, lat: bestSeg[bestSeg.length - 1][0], lng: bestSeg[bestSeg.length - 1][1] },
            ];

      const col = resolveOfficialLineColor(ln.n, ln.col, ln.c);
      const profile = getRailLineProfile(ln, 'all_railways');
      const isTram = ln.c === 'lrt_tram';
      const pinType = isCable ? 'cable_car' : isTram ? 'tram' : 'train_live';
      const badgeMap = {
        jr: ['🚆 JR在來線', '🚆 JR Line'],
        metro: ['🚇 地下鐵', '🚇 Subway'],
        private: ['🚆 私鐵', '🚆 Private'],
        third_sector: ['🚆 第三部門', '🚆 3rd-Sec'],
        lrt_tram: ['🚊 輕軌/市電', '🚊 LRT/Tram'],
        cable_ropeway: ['🚡 纜車', '🚡 Ropeway'],
        mono_other: ['🚝 單軌/新交通', '🚝 Monorail'],
      };
      const [bZh, bEn] = badgeMap[ln.c] || ['🚆 鐵道', '🚆 Rail'];
      const dir = idx % 2 === 0 ? 1 : -1;
      const trNo = generateTrainNumber({
        lineName: ln.n,
        category: ln.c,
        serviceShort: profile.services?.[0]?.short || '普通',
        direction: dir > 0 ? 'dirA' : 'dirB',
        depMin: jst.totalMin,
        slotIdx: idx,
      });
      const kmVal = ln.km || 24;
      const maxSpd = isCable ? 18 : isTram ? 38 : profile.maxSpeedKmh || 90;
      const lineAlerts = matchRailAlertsForLine(ln.n, alerts);
      const alertStatus = lineAlerts.some((a) => a.severity === 'suspended')
        ? 'suspended'
        : lineAlerts.length > 0
        ? 'delayed'
        : 'on_time';

      const realTripMin = Math.max(12, Math.round((kmVal / Math.max(15, maxSpd * 0.55)) * 60));
      specs.push({
        id: `live_osm_${ln.id || idx}`,
        modeKey: ln.c,
        modeBadgeZh: bZh,
        modeBadgeEn: bEn,
        pinType,
        pinSize: isCable || isTram ? 18 : 19,
        shortLabel: ln.n.replace(/(線|本線|東京メトロ|都営地下鉄)/g, '').slice(0, 5) || '列車',
        lineName: ln.n,
        operator: ln.o || profile.operator,
        serviceLabel: `${profile.services?.[0]?.short || '普通'} ${trNo}`,
        vehicleModel: isCable ? '空中纜車/登山纜車' : isTram ? '超低床LRT電車' : `${profile.categoryLabelZh}通勤編成`,
        color: col,
        textColor: getContrastTextColor(col),
        maxSpeedKmh: maxSpd,
        totalKm: kmVal,
        fareJpy: Math.min(2400, Math.max(180, Math.round((160 + kmVal * 15) / 10) * 10)),
        platformHint: `${1 + (idx % 6)}番線`,
        alerts: lineAlerts,
        alertStatus,
        track: bestSeg,
        stops,
        dir,
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
        offset: (idx * 0.19) % 1,
      });
    });
  }

  // 3. Curated Urban Rail & Limited Express when their layers are enabled (deduplicate against OSM specs)

  const osmCoveredNames = new Set(
    specs
      .filter((s) => s.id.startsWith('live_osm_'))
      .map((s) => String(s.lineName || '').replace(/\s+/g, ''))
  );
  const isUrbanCoveredByOsm = (line) => {
    const zh = String(line.zh || '');
    for (const nm of osmCoveredNames) {
      if (line.code === 'YUI_RAIL' && (nm.includes('沖縄都市モノレール') || nm.includes('ゆいレール'))) return true;
      if (line.code === 'YAMANOTE' && nm.includes('山手線')) return true;
      if (line.code === 'OSAKA_LOOP' && nm.includes('大阪環状線')) return true;
      if (line.code === 'NARITA_EXP' && (nm.includes('成田線') || nm.includes('成田空港線'))) return true;
      if (line.code === 'HARUKA' && nm.includes('関西空港線')) return true;
      if (line.code === 'SAPPORO_RAPID' && nm.includes('千歳線')) return true;
      if (line.code === 'MEITETSU_AIR' && (nm.includes('常滑線') || nm.includes('空港線'))) return true;
      if (nm && zh.includes(nm)) return true;
    }
    return false;
  };

  if (overlays.urban_rail) {
    URBAN_RAIL_LINES.forEach((line, idx) => {
      if (isUrbanCoveredByOsm(line)) return;
      const segs = railGeo?.urban?.[line.code]?.segments;
      const track = segs?.[0] || line.coords;
      if (!track?.length || track.length < 2) return;
      if (!inBounds(track[Math.floor(track.length / 2)][0], track[Math.floor(track.length / 2)][1], 1.5)) return;
      const profile = getRailLineProfile(line, 'urban_rail');
      const uMeta = URBAN_RAIL_META[line.code] || {};
      const uStops = URBAN_RAIL_STOPS[line.code] || [
        { name: `${uMeta.short || line.zh} 始発`, lat: track[0][0], lng: track[0][1] },
        { name: `${uMeta.short || line.zh} 終着`, lat: track[track.length - 1][0], lng: track[track.length - 1][1] },
      ];
      const col = resolveOfficialLineColor(line.zh, line.color, profile.categoryKey);
      const dir = idx % 2 === 0 ? 1 : -1;
      const trNo = generateTrainNumber({
        lineName: line.zh,
        category: profile.categoryKey || 'jr',
        serviceShort: uMeta.svc || '快速',
        direction: dir > 0 ? 'dirA' : 'dirB',
        depMin: jst.totalMin,
        slotIdx: idx,
      });
      const realTripMin = uMeta.tripMin || 42;
      specs.push({
        id: `live_urb_${line.code}`,
        modeKey: profile.categoryKey,
        modeBadgeZh: profile.categoryLabelZh,
        modeBadgeEn: profile.categoryLabelEn,
        pinType: line.code === 'YUI_RAIL' ? 'train_live' : 'train_live',
        pinSize: 20,
        shortLabel: uMeta.short || line.zh.replace(/(JR|電車|環狀線|特急)/g, '').trim().slice(0, 5),
        lineName: line.zh,
        operator: uMeta.op || profile.operator,
        serviceLabel: `${uMeta.svc || '快速'} ${trNo}`,
        vehicleModel: uMeta.model || '都心/機場聯絡編成',
        color: col,
        textColor: getContrastTextColor(col),
        maxSpeedKmh: profile.maxSpeedKmh || 105,
        totalKm: uMeta.km || 35,
        fareJpy: uMeta.fare || 500,
        platformHint: `${2 + (idx % 4)}番線`,
        alerts: matchRailAlertsForLine(line.zh, alerts),
        alertStatus: 'on_time',
        track,
        stops: uStops,
        dir,
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
        offset: (idx * 0.23) % 1,
      });
    });
  }

  if (overlays.limited_express) {
    JP_LIMITED_EXPRESS.forEach((line, idx) => {
      const segs = railGeo?.limited_express?.[line.id]?.segments;
      const track = segs?.[0] || line.coords;
      if (!track?.length || track.length < 2) return;
      const dir = idx % 2 === 0 ? 1 : -1;
      const lMeta = LIMITED_EXPRESS_META[line.id] || {};
      const lStops = LIMITED_EXPRESS_STOPS[line.id] || [
        { name: `${lMeta.short || line.zh} 始発`, lat: track[0][0], lng: track[0][1] },
        { name: `${lMeta.short || line.zh} 終着`, lat: track[track.length - 1][0], lng: track[track.length - 1][1] },
      ];
      const realTripMin = lMeta.tripMin || 135;
      specs.push({
        id: `live_lex_${line.id}`,
        modeKey: 'jr',
        modeBadgeZh: '🚆 JR觀光特急',
        modeBadgeEn: '🚆 JR Express',
        pinType: 'train_live',
        pinSize: 20,
        shortLabel: lMeta.short || line.zh.replace(/^JR\s*/, '').slice(0, 4),
        lineName: line.zh,
        operator: lMeta.op || 'JR 在來線特急',
        serviceLabel: `${lMeta.svc || '特急'} ${3 + idx * 2}号`,
        vehicleModel: lMeta.model || 'E353系 / 287系 特急',
        color: line.color || '#7c3aed',
        textColor: getContrastTextColor(line.color || '#7c3aed'),
        maxSpeedKmh: 130,
        totalKm: lMeta.km || 165,
        fareJpy: lMeta.fare || 4800,
        platformHint: `${3 + (idx % 5)}番線`,
        alerts: matchRailAlertsForLine(line.zh, alerts),
        alertStatus: 'on_time',
        track,
        stops: lStops,
        dir,
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
        offset: (idx * 0.17) % 1,
      });
    });
  }

  // 4. Highway Express Buses
  if (overlays.highway_buses) {
    JP_HIGHWAY_BUSES.forEach((bus, idx) => {
      const expSegs = expresswaysGeo?.[bus.expresswayId]?.segments;
      const track = expSegs?.[0]?.length >= 2 ? expSegs[0] : bus.coords;
      const dir = idx % 2 === 0 ? 1 : -1;
      const realTripMin = bus.durationMin || 180;
      specs.push({
        id: `live_bus_${bus.id}`,
        modeKey: 'highway_bus',
        modeBadgeZh: '🚌 高速巴士',
        modeBadgeEn: '🚌 Highway Bus',
        pinType: 'bus',
        pinSize: 19,
        shortLabel: bus.zh.split('(')[0].replace(/(高速|バス|号)/g, '').trim().slice(0, 4) || '高速',
        lineName: bus.zh,
        operator: bus.operator,
        serviceLabel: `${101 + idx * 2}便`,
        vehicleModel: bus.busTypeZh,
        color: bus.color || '#059669',
        textColor: getContrastTextColor(bus.color || '#059669'),
        maxSpeedKmh: 92,
        totalKm: Math.round((realTripMin / 60) * 76),
        fareJpy: bus.fareJpy,
        platformHint: '高速巴士總站',
        alerts: [],
        alertStatus: 'on_time',
        track,
        stops: bus.stops,
        dir,
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
        offset: (idx * 0.21) % 1,
      });
    });
  }

  // 5. Ferries (Cross-Sea Maritime Vessels)
  if (overlays.ferries) {
    JP_FERRIES.forEach((f, idx) => {
      const dir = idx % 2 === 0 ? 1 : -1;
      const realTripMin = 60;
      specs.push({
        id: `live_ferry_${f.id}`,
        modeKey: 'ferry',
        modeBadgeZh: '⛴️ 跨海渡輪',
        modeBadgeEn: '⛴️ Maritime Ferry',
        pinType: 'ferry',
        pinSize: 19,
        shortLabel: f.zh.split('(')[0].replace(/(渡輪|汽船|フェリー|高速船.*)/g, '').trim().slice(0, 4) || '渡輪',
        lineName: f.zh,
        operator: f.operator,
        serviceLabel: `第${(idx % 6) + 1}便`,
        vehicleModel: /高速船|Jetfoil/i.test(f.en) ? '噴射水翼船 (Jetfoil)' : '大型載車客輪',
        color: '#0284c7',
        textColor: '#ffffff',
        maxSpeedKmh: /Jetfoil/i.test(f.en) ? 74 : 38,
        totalKm: 65,
        fareJpy: f.fareJpy,
        platformHint: '渡輪碼頭',
        alerts: [],
        alertStatus: 'on_time',
        track: f.coords,
        stops: [
          { name: f.coords[0] ? `${f.zh.match(/\(([^–↔]+)/)?.[1]?.trim() || '出港埠'}` : '出港', lat: f.coords[0][0], lng: f.coords[0][1] },
          { name: f.zh.match(/[–↔]([^)]+)\)/)?.[1]?.trim() || '對岸港', lat: f.coords[f.coords.length - 1][0], lng: f.coords[f.coords.length - 1][1] },
        ],
        dir,
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
        offset: (idx * 0.27) % 1,
      });
    });
  }

  // 6. Water Buses & Sightseeing Loop Buses
  if (overlays.city_water_transit) {
    JP_CITY_WATER_TRANSIT.forEach((cw, idx) => {
      const isWater = cw.subMode === 'water_bus';
      const dir = idx % 2 === 0 ? 1 : -1;
      const realTripMin = cw.durationMin || 40;
      specs.push({
        id: `live_cw_${cw.id}`,
        modeKey: cw.subMode,
        modeBadgeZh: isWater ? '🛥️ 水上巴士' : '🚎 觀光巴士',
        modeBadgeEn: isWater ? '🛥️ Water Bus' : '🚎 City Bus',
        pinType: isWater ? 'water_bus' : 'bus',
        pinSize: 18,
        shortLabel: cw.zh.split('(')[0].replace(/(東京都觀光汽船|都市|觀光特急|周遊)/g, '').trim().slice(0, 4) || (isWater ? '水上' : '巴士'),
        lineName: cw.zh,
        operator: cw.operator,
        serviceLabel: isWater ? `クルーズ ${12 + idx}便` : `觀光循環 #${idx + 1}`,
        vehicleModel: cw.vesselOrBusZh,
        color: cw.color || (isWater ? '#06b6d4' : '#ea580c'),
        textColor: getContrastTextColor(cw.color || '#06b6d4'),
        maxSpeedKmh: isWater ? 26 : 36,
        totalKm: 18,
        fareJpy: cw.fareJpy,
        platformHint: isWater ? '水陸棧橋' : '觀光停靠站',
        alerts: [],
        alertStatus: 'on_time',
        track: cw.coords,
        stops: cw.stops,
        dir,
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
        offset: (idx * 0.19) % 1,
      });
    });
  }

  // 7. Domestic Trunk Flights (along smooth geodesic arcs!)
  if (overlays.domestic_flights) {
    JP_DOMESTIC_FLIGHTS.forEach((fl, idx) => {
      const arc = buildGeodesicArc(fl.fromCoords, fl.toCoords, 28);
      const dir = idx % 2 === 0 ? 1 : -1;
      const prefix = fl.flightPrefixes?.[0] || 'NH';
      const flNum = `${prefix}${51 + idx * 2}`;
      const realTripMin = fl.durationMin || 90;
      specs.push({
        id: `live_fl_${fl.id}`,
        modeKey: 'flight',
        modeBadgeZh: '✈️ 國內航班',
        modeBadgeEn: '✈️ Flight',
        pinType: 'airport',
        pinSize: 20,
        shortLabel: flNum,
        lineName: fl.zh,
        operator: fl.airlines,
        serviceLabel: `${flNum}便`,
        vehicleModel: fl.aircraft,
        color: fl.color || '#0369a1',
        textColor: '#ffffff',
        maxSpeedKmh: fl.cruiseKmh || 835,
        altitudeFt: fl.cruiseAltFt || 36000,
        totalKm: Math.round(haversineKm(fl.fromCoords, fl.toCoords)),
        fareJpy: fl.fareJpy,
        platformHint: `${fl.fromIata} 國內線航廈`,
        alerts: [],
        alertStatus: 'on_time',
        track: arc,
        stops: [
          { name: `${fl.fromZh} (${fl.fromIata})`, lat: fl.fromCoords[0], lng: fl.fromCoords[1] },
          { name: `${fl.toZh} (${fl.toIata})`, lat: fl.toCoords[0], lng: fl.toCoords[1] },
        ],
        dir,
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
        offset: (idx * 0.24) % 1,
      });
    });
  }

  return specs.slice(0, 88);
}
