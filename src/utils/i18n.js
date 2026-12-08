import { KANJI_TRAD_TO_JA } from './jpSearch';

export const SUPPORTED_LANGS = ['zh', 'ja', 'en'];

const PHRASE_TRAD_TO_JA = [
  ['高速巴士總站', '高速バスターミナル'],
  ['購物商場', 'ショッピングモール'],
  ['便利商店', 'コンビニ'],
  ['公眾洗手間', '公衆トイレ'],
  ['公眾廁所', '公衆トイレ'],
  ['免費飲水站', '無料給水所'],
  ['調劑藥局', '調剤薬局'],
  ['烘焙麵包', 'ベーカリー'],
  ['酒店/旅館', 'ホテル・旅館'],
  ['商務飯店', 'ビジネスホテル'],
  ['素食友善', 'ベジタリアン対応'],
  ['電子支付', '電子マネー'],
  ['觀光周遊巴士', '観光周遊バス'],
  ['國土地理院', '国土地理院'],
  ['由布院之森', 'ゆふいんの森'],
  ['名鐵機場特急', '名鉄空港特急'],
  ['快速機場', '快速エアポート'],
  ['成田特快', '成田エクスプレス'],
  ['關空特急', '関空特急'],
  ['關西國際', '関西国際'],
  ['正常運行', '平常運転'],
  ['便利店', 'コンビニ'],
  ['洗手間', 'トイレ'],
  ['飲水站', '給水所'],
  ['道之駅', '道の駅'],
  ['加油站', 'ガソリンスタンド'],
  ['充電站', '充電スポット'],
  ['充電點', '充電スポット'],
  ['咖啡廳', 'カフェ'],
  ['藥妝店', 'ドラッグストア'],
  ['百元店', '100円ショップ'],
  ['內用座位', 'イートイン'],
  ['內用座', 'イートイン'],
  ['刷卡/IC', 'カード/IC'],
  ['無障礙', 'バリアフリー'],
  ['尿布台', 'おむつ交換台'],
  ['露天座', 'テラス席'],
  ['高速巴士', '高速バス'],
  ['夜行巴士', '夜行バス'],
  ['水上巴士', '水上バス'],
  ['國內航線', '国内線'],
  ['單軌電車', 'モノレール'],
  ['索道纜車', 'ロープウェイ'],
  ['地下鐵', '地下鉄'],
  ['滑雪場', 'スキー場'],
  ['氣象廳', '気象庁'],
  ['土石流', '土砂災害'],
  ['核電廠', '原子力発電所'],
  ['延誤中', '遅延あり'],
  ['音速號', 'ソニック'],
  ['雷鳥號', 'サンダーバード'],
  ['舞孃號', '踊り子'],
  ['黑潮號', 'くろしお'],
  ['八雲號', 'やくも'],
  ['北斗號', '北斗'],
  ['梓號', 'あずさ'],
  ['輕井澤', '軽井沢'],
  ['新千歲', '新千歳'],
  ['餐廳', 'レストラン'],
  ['甜點', 'スイーツ'],
  ['超市', 'スーパー'],
  ['藥妝', 'ドラッグストア'],
  ['免稅', '免税'],
  ['外帶', 'テイクアウト'],
  ['禁菸', '禁煙'],
  ['停車', '駐車場'],
  ['廁所', 'トイレ'],
  ['櫃檯', 'フロント'],
  ['油站', 'ガソリンスタンド'],
  ['酒店', 'ホテル'],
  ['巴士', 'バス'],
  ['渡輪', 'フェリー'],
  ['郵輪', 'クルーズ'],
  ['機場', '空港'],
  ['輕軌', 'LRT'],
  ['單軌', 'モノレール'],
  ['纜車', 'ロープウェイ'],
  ['地鐵', '地下鉄'],
  ['私鐵', '私鉄'],
  ['鐵路', '鉄道'],
  ['鐵道', '鉄道'],
  ['車站', '駅'],
  ['關西', '関西'],
  ['關東', '関東'],
  ['橫濱', '横浜'],
  ['廣島', '広島'],
  ['澀谷', '渋谷'],
  ['淺草', '浅草'],
  ['金澤', '金沢'],
  ['豐洲', '豊洲'],
  ['沖繩', '沖縄'],
  ['那霸', '那覇'],
  ['櫻花', '桜'],
  ['溫泉', '温泉'],
  ['滑雪', 'スキー'],
  ['海嘯', '津波'],
  ['實時', 'リアルタイム'],
  ['即時', '速報'],
  ['停駛', '運転見合わせ'],
  ['小時', '時間'],
  ['分鐘', '分'],
  ['萬円', '万円'],
  ['萬', '万'],
  ['縣', '県'],
  ['區', '区'],
  ['號', '号'],
  ['站', '駅'],
];

const KANJI_CHARS_REGEX = new RegExp(`[${Object.keys(KANJI_TRAD_TO_JA).join('')}]`, 'g');

export function normalizeLang(langOrBool) {
  if (langOrBool === 'zh' || langOrBool === 'ja' || langOrBool === 'en') return langOrBool;
  if (langOrBool === true) return 'zh';
  if (langOrBool === false) return 'en';
  return 'zh';
}

export function isCjkLang(langOrBool) {
  const lang = normalizeLang(langOrBool);
  return lang === 'zh' || lang === 'ja';
}

export function zhToJaText(text) {
  if (text == null) return '';
  let out = String(text);
  for (const [src, dst] of PHRASE_TRAD_TO_JA) {
    if (out.includes(src)) {
      out = out.split(src).join(dst);
    }
  }
  return out.replace(KANJI_CHARS_REGEX, (ch) => KANJI_TRAD_TO_JA[ch] || ch);
}

export function tr(langOrBool, zh, ja, en) {
  const lang = normalizeLang(langOrBool);
  if (lang === 'ja') return ja ?? zhToJaText(zh ?? '');
  if (lang === 'en') return en ?? zh ?? '';
  return zh ?? ja ?? en ?? '';
}

export function pickName(item, langOrBool) {
  if (!item) return '';
  if (typeof item === 'string') {
    return normalizeLang(langOrBool) === 'ja' ? zhToJaText(item) : item;
  }
  const lang = normalizeLang(langOrBool);
  if (lang === 'ja') {
    if (item.name_ja) return item.name_ja;
    if (item.ja) return item.ja;
    if (item.n) return item.n;
    return zhToJaText(item.name_zh || item.zh || item.name_en || item.en || '');
  }
  if (lang === 'en') {
    return item.name_en || item.en || item.name_zh || item.zh || item.n || item.name_ja || item.ja || '';
  }
  return item.name_zh || item.zh || item.n || item.name_ja || item.ja || item.name_en || item.en || '';
}

export function pickLocaleObj(obj, langOrBool) {
  if (!obj) return '';
  const lang = normalizeLang(langOrBool);
  if (lang === 'ja') return obj.ja ?? obj.name_ja ?? zhToJaText(obj.zh ?? obj.name_zh ?? '');
  if (lang === 'en') return obj.en ?? obj.name_en ?? obj.zh ?? obj.name_zh ?? '';
  return obj.zh ?? obj.name_zh ?? obj.ja ?? obj.name_ja ?? obj.en ?? '';
}
