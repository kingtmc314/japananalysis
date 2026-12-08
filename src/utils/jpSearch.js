// Traditional Chinese <-> Japanese Shinjitai Kanji & Travel Alias Search Normalizer

export const KANJI_TRAD_TO_JA = {
  '廣': '広',
  '橫': '横',
  '濱': '浜',
  '澀': '渋',
  '澁': '渋',
  '淺': '浅',
  '關': '関',
  '繩': '縄',
  '澤': '沢',
  '輕': '軽',
  '豐': '豊',
  '黑': '黒',
  '櫻': '桜',
  '靜': '静',
  '鹽': '塩',
  '龜': '亀',
  '寶': '宝',
  '榮': '栄',
  '國': '国',
  '藥': '薬',
  '鐵': '鉄',
  '臺': '台',
  '灣': '湾',
  '邊': '辺',
  '溫': '温',
  '樂': '楽',
  '學': '学',
  '圓': '円',
  '萬': '万',
  '號': '号',
  '廳': '庁',
  '區': '区',
  '縣': '県',
  '龍': '竜',
  '雙': '双',
  '舊': '旧',
  '實': '実',
  '當': '当',
  '氣': '気',
  '壓': '圧',
  '齋': '斎',
  '齊': '斉',
  '齒': '歯',
  '絲': '糸',
  '卷': '巻',
  '內': '内',
  '巖': '厳',
  '嶽': '岳',
  '峽': '峡',
  '彌': '弥',
  '德': '徳',
  '兒': '児',
  '狹': '狭',
  '姬': '姫',
  '奧': '奥',
  '戶': '戸',
  '稻': '稲',
  '條': '条',
  '藏': '蔵',
  '藝': '芸',
  '醫': '医',
  '總': '総',
  '經': '経',
  '讀': '読',
  '賣': '売',
  '佛': '仏',
  '傳': '伝',
  '兩': '両',
  '寫': '写',
  '歸': '帰',
  '滿': '満',
  '瀧': '滝',
  '瀨': '瀬',
  '燒': '焼',
  '營': '営',
  '獨': '独',
  '畫': '画',
  '發': '発',
  '禮': '礼',
  '穩': '穏',
  '穗': '穂',
  '繼': '継',
  '聲': '声',
  '聽': '聴',
  '觀': '観',
  '覽': '覧',
  '譯': '訳',
  '證': '証',
  '變': '変',
  '讚': '讃',
  '貓': '猫',
  '轉': '転',
  '遲': '遅',
  '錢': '銭',
  '險': '険',
  '隱': '隠',
  '雜': '雑',
  '靈': '霊',
  '顯': '顕',
  '驛': '駅',
  '驅': '駆',
  '驗': '験',
  '體': '体',
  '點': '点',
  '黨': '党',
  '會': '会',
  '與': '与',
  '圖': '図',
  '館': '館',
  '那': '那',
  '覇': '覇',
  '飛': '飛',
  '驒': '騨',
  '鷗': '鴎',
  '鶴': '鶴',
  '鷹': '鷹',
};

const ALIAS_REPLACEMENTS = [
  [/新幹線高鐵|新幹線高铁|高鐵|新幹線電車/g, '新幹線'],
  [/單軌電車|單軌/g, 'ものれーる'],
  [/輕軌/g, 'らいとれーる'],
  [/地下鐵|地鐵/g, '地下鉄'],
  [/機場/g, '空港'],
  [/唐吉訶德|驚安殿堂|驚安/g, 'どん'],
  [/全家便利店|全家/g, 'ふぁみりーまーと'],
  [/羅森/g, 'ろーそん'],
  [/711|7eleven/gi, 'せぶん'],
  [/星巴克/g, 'すたーばっくす'],
  [/道之駅|道の駅/g, '道の駅'],
  [/晴空塔/g, 'すかいつりー'],
  [/淺草寺/g, '浅草'],
  [/関空|関西国際空港/g, '関西空港'],
  [/しぶや/g, '渋谷'],
  [/しんじゅく/g, '新宿'],
  [/しんおおさか/g, '新大阪'],
  [/とうきょう/g, '東京'],
  [/おおさか/g, '大阪'],
  [/きょうと/g, '京都'],
  [/はかた/g, '博多'],
  [/さっぽろ/g, '札幌'],
  [/よこはま/g, '横浜'],
  [/なごや/g, '名古屋'],
  [/ひろしま/g, '広島'],
  [/かなざわ/g, '金沢'],
  [/あさくさ/g, '浅草'],
  [/うめだ/g, '梅田'],
  [/なんば/g, '難波'],
  [/もじこう/g, '門司港'],
  [/(?<![ぁ-ゖー])なは(?![ぁ-ゖー])/g, '那覇'],
  [/(?<![ぁ-ゖー])うさ(?![ぁ-ゖー])/g, '宇佐'],
  [/やまのて/g, '山手'],
  [/しんかんせん/g, '新幹線'],
  [/とうめい/g, '東名'],
  [/みちのえき/g, '道の駅'],
  [/ふじさん/g, '富士山'],
  [/はねだ/g, '羽田'],
  [/なりた/g, '成田'],
  [/かんくう/g, '関西空港'],
  [/しんちとせ|ちとせ/g, '新千歳'],
  [/音速/g, 'そにっく'],
  [/おんせん/g, '温泉'],
  [/くうこう/g, '空港'],
  [/こんびに/g, 'こんびに'],
  [/らーめん/g, 'らーめん'],
  [/(?<![ぁ-ゖー])すし(?![ぁ-ゖー])/g, '寿司'],
];

const KANJI_REGEX = new RegExp(`[${Object.keys(KANJI_TRAD_TO_JA).join('')}]`, 'g');

export function normalizeJpSearch(str, { stripStationSuffix = false } = {}) {
  if (str == null) return '';
  let s = String(str)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\u3000·・\-‐–—()（）[\]【】'’"`]/g, '')
    .replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
  s = s.replace(KANJI_REGEX, (ch) => KANJI_TRAD_TO_JA[ch] || ch);
  if (stripStationSuffix) {
    s = s.replace(/(駅|站|えき|station|stn)$/gi, '');
  }
  for (const [re, rep] of ALIAS_REPLACEMENTS) {
    s = s.replace(re, rep);
  }
  if (stripStationSuffix) {
    s = s.replace(/(駅|站|station|stn)$/gi, '');
  }
  return s;
}

export function jpSearchIncludes(haystack, query) {
  const nq = normalizeJpSearch(query, { stripStationSuffix: true });
  if (!nq) return false;
  return normalizeJpSearch(haystack).includes(nq);
}

export function jpStationMatchRank(candidateNames, query) {
  const nq = normalizeJpSearch(query, { stripStationSuffix: true });
  if (!nq) return -1;
  let best = 99;
  const list = Array.isArray(candidateNames) ? candidateNames : [candidateNames];
  for (const nm of list) {
    if (!nm) continue;
    const nn = normalizeJpSearch(nm, { stripStationSuffix: true });
    if (!nn) continue;
    if (nn === nq) return 0;
    if (nn.startsWith(nq)) {
      if (best > 1) best = 1;
    } else if (nn.includes(nq)) {
      if (best > 2) best = 2;
    }
  }
  return best <= 2 ? best : -1;
}
