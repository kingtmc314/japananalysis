// Google Encoded Polyline5 codec (factor 1e5 ≈ 1.1 m precision)
export function decodePolyline(str, factor = 1e5) {
  if (!str || typeof str !== 'string') return [];
  const coords = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  const len = str.length;

  while (index < len) {
    let result = 0;
    let shift = 0;
    let b;
    do {
      b = str.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < len);
    lat += (result & 1) !== 0 ? ~(result >> 1) : result >> 1;

    if (index >= len) break;
    result = 0;
    shift = 0;
    do {
      b = str.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < len);
    lng += (result & 1) !== 0 ? ~(result >> 1) : result >> 1;

    coords.push([lat / factor, lng / factor]);
  }
  return coords;
}

export function decodeRailGeo(raw) {
  if (!raw) return raw;
  const out = { shinkansen: {}, urban: {}, limited_express: {}, highway_buses: {} };

  if (raw.shinkansen) {
    Object.entries(raw.shinkansen).forEach(([k, v]) => {
      out.shinkansen[k] = {
        segments: v.p ? v.p.map((s) => decodePolyline(s)) : v.segments || [],
        continuous: v.cp ? decodePolyline(v.cp) : v.continuous || [],
      };
    });
  }
  if (raw.urban) {
    Object.entries(raw.urban).forEach(([k, v]) => {
      const continuous = v.cp ? decodePolyline(v.cp) : v.continuous || [];
      out.urban[k] = {
        segments: v.p ? v.p.map((s) => decodePolyline(s)) : v.segments || (continuous.length ? [continuous] : []),
        continuous,
      };
    });
  }
  if (raw.limited_express) {
    Object.entries(raw.limited_express).forEach(([k, v]) => {
      const continuous = v.cp ? decodePolyline(v.cp) : v.continuous || [];
      out.limited_express[k] = {
        segments: v.p ? v.p.map((s) => decodePolyline(s)) : v.segments || (continuous.length ? [continuous] : []),
        continuous,
      };
    });
  }
  if (raw.highway_buses) {
    Object.entries(raw.highway_buses).forEach(([k, v]) => {
      const continuous = v.cp ? decodePolyline(v.cp) : v.continuous || [];
      out.highway_buses[k] = {
        segments: v.p ? v.p.map((s) => decodePolyline(s)) : v.segments || (continuous.length ? [continuous] : []),
        continuous,
      };
    });
  }
  return out;
}

export function decodeExpresswaysGeo(raw) {
  if (!raw) return raw;
  const out = {};
  Object.entries(raw).forEach(([k, v]) => {
    out[k] = {
      segments: v.p ? v.p.map((s) => decodePolyline(s)) : v.segments || [],
    };
  });
  return out;
}

// 16 Japanese city tram lines whose leading "市" was stripped during OSM extract
export const TRAM_PREFIX_FIX = {
  '電一条線': '札幌市電 一条線',
  '電山鼻線': '札幌市電 山鼻線',
  '電山鼻西線': '札幌市電 山鼻西線',
  '電都心線': '札幌市電 都心線',
  '電大森線': '函館市電 大森線',
  '電宝来・谷地頭線': '函館市電 宝来・谷地頭線',
  '電本線': '函館市電 本線',
  '電湯の川線': '函館市電 湯の川線',
  '電上熊本線': '熊本市電 上熊本線',
  '電健軍線': '熊本市電 健軍線',
  '電幹線': '熊本市電 幹線',
  '電水前寺線': '熊本市電 水前寺線',
  '電田崎線': '熊本市電 田崎線',
  '電第一期線': '鹿児島市電 第一期線',
  '電第二期線': '鹿児島市電 第二期線',
  '電谷山線': '鹿児島市電 谷山線',
};

export const AMUSEMENT_KW = /(?:遊園地|ジェットコースター|コースター|キッズ|こども鉄道|こども汽車|子供汽車|ミニ鉄道|ミニSL|ミニ電車|豆汽車|園内|サファリ|ゴーカート|ウエスタンリバー|動植物園|動物園|植物園|新幹線さくら|サイクルカー|サイクルモノレール|スカイサイクル|チャレンジサイクル|プテラサイクル|ビジーバギー|ルンルンバルーン|スカイパンダ|メルヘン号|ポッポちゃん|おとぎ列車|フライングシップ|スペースジェット|てんとう虫のモノレール|でんでんむし|あぷとくん|Hospital|KATO Railway|むさしの村|グラスゴートレイン|池島炭鉱|人車軌道|小林家住宅|あじさいモノレール|ディズニーシー・エレクトリック|トロッコ列車ライン|ロムニー鉄道|桜谷軽便|スカイビュートレイン|空輸便スカイフィッシュ|赤沢森林鉄道|茶臼山モノレール|面不動モノレール|船岡城址公園モノレール|亀山モノレール|入山モノレール|小型モノレール|奥祖谷観光周遊モノレール|モノレールカート)/;

const OP_AMBIGUOUS_LINES = [
  { match: '広島電鉄', prefix: '広島電鉄', lines: new Set(['1号線', '2号線', '3号線', '5号線', '6号線', '7号線', '8号線', '9号線', '宇品線', '宮島線', '江波線', '横川線', '白島線', '皆実線', '循環線', '本線']) },
  { match: '千葉都市モノレール', prefix: '千葉都市モノレール', lines: new Set(['1号線', '2号線']) },
  { match: '湘南モノレール', prefix: '湘南モノレール', lines: new Set(['江の島線']) },
  { match: '北九州高速鉄道', prefix: '北九州モノレール', lines: new Set(['小倉線']) },
  { match: '長崎電気軌道', prefix: '長崎電気軌道', lines: new Set(['大浦支線', '桜町支線', '蛍茶屋支線', '赤迫支線', '本線']) },
  { match: 'とさでん', prefix: 'とさでん交通', lines: new Set(['伊野線', '後免線', '桟橋線', '駅前線']) },
  { match: '岡山電気軌道', prefix: '岡山電気軌道', lines: new Set(['東山本線', '清輝橋線']) },
  { match: '伊予鉄道', prefix: '伊予鉄道', lines: new Set(['城北線', '城南線', '本町線', '大手町線', '花園線']) },
  { match: '京福電気鉄道', prefix: '京福電気鉄道', lines: new Set(['嵐山本線', '北野線']) },
];

const LINE_ALIAS_RULES = [
  { test: (n, o) => n.includes('東部丘陵線') || o.includes('愛知高速交通'), alias: 'リニモ Linimo 愛知高速交通' },
  { test: (n, o) => n.includes('広島新交通') || o.includes('広島高速交通'), alias: 'アストラムライン Astram Line' },
  { test: (n, o) => n.includes('江ノ島電鉄') || o.includes('江ノ島電鉄'), alias: '江ノ電 Enoden' },
  { test: (n, o) => n.includes('嵐山本線') || n.includes('北野線') || o.includes('京福電気鉄道'), alias: '嵐電 Randen 京福電車' },
  { test: (n, o) => n.includes('沖縄都市モノレール') || o.includes('沖縄都市モノレール'), alias: 'ゆいレール Yui Rail' },
  { test: (n, o) => n.includes('宇都宮') || n.includes('芳賀') || o.includes('宇都宮ライトレール'), alias: '宇都宮LRT ライトライン Lightline' },
  { test: (n) => n.includes('荒川線'), alias: '東京さくらトラム 都電荒川線 Tokyo Sakura Tram' },
  { test: (n, o) => n.includes('富山港') || n.includes('富山市内軌道') || n.includes('富山都心') || o.includes('富山地方鉄道'), alias: '富山LRT ポートラム セントラム' },
  { test: (n, o) => n.includes('伊奈線') || o.includes('埼玉新都市交通'), alias: 'ニューシャトル New Shuttle' },
  { test: (n, o) => n.includes('臨海線') || n.includes('ゆりかもめ') || o.includes('ゆりかもめ'), alias: 'ゆりかもめ Yurikamome' },
  { test: (n) => n.includes('札幌市電') || n.includes('函館市電') || n.includes('熊本市電') || n.includes('鹿児島市電'), alias: '市電 路面電車 Tram' },
  { test: (n) => n.includes('広島電鉄'), alias: '広電 ひろでん 市電 路面電車' },
  { test: (n) => n.includes('北九州モノレール'), alias: '北九州高速鉄道 Monorail' },
  { test: (n) => n.includes('阪堺'), alias: '阪堺電車 チンチン電車' },
  { test: (n) => n.includes('多摩都市モノレール'), alias: '多摩モノレール' },
  { test: (n) => n.includes('金沢シーサイドライン'), alias: 'シーサイドライン Seaside Line' },
  { test: (n) => n.includes('ポートアイランド線'), alias: 'ポートライナー Port Liner' },
  { test: (n) => n.includes('六甲アイランド線'), alias: '六甲ライナー Rokko Liner' },
  { test: (n) => n.includes('南港ポートタウン線'), alias: 'ニュートラム New Tram' },
];

export function isAmusementRideLine(ln) {
  if (!ln) return false;
  if (ln.c === 'mono_other' && ln.o === '日本鉄道' && (ln.st || 0) <= 2 && !/あすなろう|モノレール|ライナー|ニュートラム|ゆりかもめ|シーサイド/.test(ln.n || '')) {
    return true;
  }
  if (ln.n && AMUSEMENT_KW.test(ln.n)) return true;
  if (ln.o && AMUSEMENT_KW.test(ln.o)) return true;
  return false;
}

export function normalizeJpLineName(name, operator = '') {
  if (!name) return '';
  if (TRAM_PREFIX_FIX[name]) return TRAM_PREFIX_FIX[name];
  const op = String(operator || '');
  for (const rule of OP_AMBIGUOUS_LINES) {
    if (op.includes(rule.match) && rule.lines.has(name) && !name.startsWith(rule.prefix)) {
      return `${rule.prefix} ${name}`;
    }
  }
  return name;
}

export function getLineSearchAlias(name, operator = '') {
  const n = String(name || '');
  const o = String(operator || '');
  const parts = [];
  for (const r of LINE_ALIAS_RULES) {
    if (r.test(n, o)) parts.push(r.alias);
  }
  return parts.join(' ');
}

export function normalizeAllStations(raw) {
  if (!raw || !Array.isArray(raw.l)) return raw;
  return {
    ...raw,
    l: raw.l.map((name) => TRAM_PREFIX_FIX[name] || name),
  };
}

export function decodeAllRailways(raw) {
  if (!raw || !Array.isArray(raw.lines)) return raw;
  return {
    ...raw,
    lines: raw.lines
      .filter((ln) => !isAmusementRideLine(ln))
      .map((ln) => {
        const rawName = ln.n || '';
        const normName = normalizeJpLineName(rawName, ln.o);
        const alias = getLineSearchAlias(normName, ln.o) || ln.alias || '';
        return {
          ...ln,
          rawName,
          n: normName,
          alias,
          s: ln.p ? ln.p.map((str) => decodePolyline(str)) : ln.s || [],
        };
      }),
  };
}

export function sliceTrackBetween(pts, startPt, endPt) {
  if (!pts || pts.length < 2 || !startPt || !endPt) return null;
  let i0 = 0;
  let d0 = Infinity;
  let i1 = 0;
  let d1 = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = Math.hypot(pts[i][0] - startPt[0], pts[i][1] - startPt[1]);
    if (a < d0) {
      d0 = a;
      i0 = i;
    }
    const b = Math.hypot(pts[i][0] - endPt[0], pts[i][1] - endPt[1]);
    if (b < d1) {
      d1 = b;
      i1 = i;
    }
  }
  if (d0 > 0.25 || d1 > 0.25) return null;
  const sliced = i0 <= i1 ? pts.slice(i0, i1 + 1) : pts.slice(i1, i0 + 1).reverse();
  if (sliced.length < 2) return [startPt, endPt];
  return [startPt, ...sliced, endPt];
}

export function decodeFutureInfra(raw) {
  if (!raw || typeof raw !== 'object') return raw;
  const decodeList = (arr) =>
    (Array.isArray(arr) ? arr : []).map((item) => ({
      ...item,
      s: item.p ? item.p.map((str) => decodePolyline(str)) : item.s || [],
    }));
  return {
    meta: raw.meta || {},
    rail_construction: decodeList(raw.rail_construction),
    rail_planned: decodeList(raw.rail_planned),
    road_construction: decodeList(raw.road_construction),
    road_planned: decodeList(raw.road_planned),
  };
}

