#!/usr/bin/env node
/**
 * Builds public/data/jp-checkin-catalog.json by combining:
 * 1. All 100 Official Famous Castles (with details, preservation status, addresses, descriptions, images)
 *    and curated spot lists from kingtmc314/japan-castle-checkin.
 * 2. Authentic existing datasets from japananalysis (UNESCO 26, Airports 46, Cruise Ports 18,
 *    Onsen/Ski 50, Mountains/Parks 54, Gourmet Markets 47, Shopping Outlets 24, Events 42).
 * 3. Verified curated entries for all remaining modules so all 34 modules are complete across all 9 regions,
 *    with canonical cross-module `same_place` links and verified official race dates.
 */
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

import { JP_PREFECTURES } from '../src/data/jpData.js';
import {
  JP_CRUISE_PORTS,
  JP_EXTRA_EVENTS,
  JP_EXTRA_ONSEN_SKI,
  JP_GOURMET_MARKETS_47,
  JP_NATIONAL_PARKS_34,
  JP_REGIONAL_AIRPORTS,
  JP_SHOPPING_OUTLETS,
  JP_UNESCO_ALL_26,
} from '../src/data/jpExtendedData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const JCC_SCRIPTS =
  '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/c766b532-5748-41e7-97d3-9f75f9f5d5f2/scratch/japan-castle-checkin/scripts';

// ── Prefecture -> 9-Region Normalizer (matching japan-castle-checkin's 9 regions) ──
const PREF_TO_REGION9 = {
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

const PREF_BY_ID = Object.fromEntries(JP_PREFECTURES.map((p) => [p.id, p]));

function normPref(raw = '') {
  const s = String(raw || '').trim();
  if (!s) return '東京都';
  const cleaned = s
    .replace(/縣/g, '県')
    .replace(/廣島/g, '広島')
    .replace(/福島/g, '福島')
    .replace(/靜岡/g, '静岡')
    .replace(/愛知/g, '愛知')
    .replace(/長野/g, '長野')
    .replace(/岐阜/g, '岐阜')
    .replace(/兵庫/g, '兵庫')
    .replace(/福岡/g, '福岡')
    .replace(/沖繩/g, '沖縄')
    .replace(/鹿兒島/g, '鹿児島')
    .replace(/愛媛/g, '愛媛')
    .replace(/德島/g, '徳島')
    .replace(/岡山/g, '岡山')
    .replace(/島根/g, '島根')
    .replace(/鳥取/g, '鳥取')
    .replace(/山口/g, '山口')
    .replace(/滋賀/g, '滋賀')
    .replace(/奈良/g, '奈良')
    .replace(/和歌山/g, '和歌山')
    .replace(/三重/g, '三重')
    .replace(/千葉/g, '千葉')
    .replace(/埼玉/g, '埼玉')
    .replace(/茨城/g, '茨城')
    .replace(/栃木/g, '栃木')
    .replace(/群馬/g, '群馬')
    .replace(/神奈川/g, '神奈川');
  if (PREF_TO_REGION9[cleaned]) return cleaned;
  for (const k of Object.keys(PREF_TO_REGION9)) {
    if (cleaned.includes(k.replace(/[都府県]$/, ''))) return k;
  }
  return cleaned;
}

function prefIdFromName(prefJa) {
  const norm = normPref(prefJa);
  const found = JP_PREFECTURES.find((p) => p.name_ja === norm || p.name_zh.replace(/縣/g, '県') === norm);
  return found ? found.id : null;
}

function regionForPref(prefJa, fallback = '') {
  const norm = normPref(prefJa);
  if (PREF_TO_REGION9[norm]) return PREF_TO_REGION9[norm];
  const f = String(fallback || '');
  if (/沖繩|沖縄|Okinawa/i.test(f)) return '沖繩';
  if (/九州|Kyushu/i.test(f)) return '九州';
  if (/四國|四国|Shikoku/i.test(f)) return '四國';
  if (/中國|中国|Chugoku/i.test(f)) return '中國';
  if (/近畿|関西|關西|Kinki|Kansai/i.test(f)) return '近畿';
  if (/中部|北陸|東海|甲信越|Chubu/i.test(f)) return '中部';
  if (/關東|関東|Kanto/i.test(f)) return '關東';
  if (/東北|Tohoku/i.test(f)) return '東北';
  if (/北海道|Hokkaido/i.test(f)) return '北海道';
  return '關東';
}

function extractJsVar(filePath, varName) {
  if (!fs.existsSync(filePath)) return null;
  const txt = fs.readFileSync(filePath, 'utf8');
  const startMatch = txt.match(new RegExp(`(?:const|let|var)\\s+${varName}\\s*=\\s*([\\[{])`));
  if (!startMatch) return null;
  const openCh = startMatch[1];
  const closeCh = openCh === '[' ? ']' : '}';
  let idx = startMatch.index + startMatch[0].length - 1;
  let depth = 0;
  let inStr = null;
  let esc = false;
  for (let i = idx; i < txt.length; i++) {
    const ch = txt[i];
    if (esc) { esc = false; continue; }
    if (inStr) {
      if (ch === '\\') esc = true;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
    if (ch === openCh) depth++;
    else if (ch === closeCh) {
      depth--;
      if (depth === 0) {
        const slice = txt.slice(idx, i + 1);
        try {
          return (new Function(`return (${slice})`))();
        } catch {
          if (openCh === '[') {
            const items = [];
            for (const line of slice.split('\n')) {
              const s = line.trim().replace(/,$/, '');
              if (s.startsWith('{') && s.endsWith('}')) {
                try { items.push((new Function(`return (${s})`))()); } catch {}
              }
            }
            return items;
          }
          return null;
        }
      }
    }
  }
  return null;
}

function extractPythonSeeds() {
  const pyCode = `
import ast, json, os
repo = ${JSON.stringify(JCC_SCRIPTS)}
out = {"seed_spots": {}, "missing": [], "wagyu": []}

# 1. seed_spots.py
p1 = os.path.join(repo, "seed_spots.py")
if os.path.exists(p1):
    tree = ast.parse(open(p1, encoding="utf-8").read())
    for n in tree.body:
        if isinstance(n, ast.Assign):
            for t in n.targets:
                if isinstance(t, ast.Name) and isinstance(n.value, ast.List):
                    out["seed_spots"][t.id] = ast.literal_eval(n.value)

# 2. seed_missing_modules.py (line-level valid JSON objects)
p2 = os.path.join(repo, "seed_missing_modules.py")
if os.path.exists(p2):
    for line in open(p2, encoding="utf-8"):
        s = line.strip().rstrip(",")
        if s.startswith("{") and s.endswith("}"):
            try:
                out["missing"].append(json.loads(s))
            except Exception:
                pass

# 3. seed_wagyu.py
p3 = os.path.join(repo, "seed_wagyu.py")
if os.path.exists(p3):
    tree = ast.parse(open(p3, encoding="utf-8").read())
    for n in tree.body:
        if isinstance(n, ast.Assign):
            for t in n.targets:
                if isinstance(t, ast.Name) and isinstance(n.value, ast.List):
                    out["wagyu"] = ast.literal_eval(n.value)

print(json.dumps(out, ensure_ascii=False))
`;
  const raw = execFileSync('python3', ['-c', pyCode], { maxBuffer: 20 * 1024 * 1024 }).toString('utf8');
  return JSON.parse(raw);
}

// ── 1. Extract 100 Famous Castles (Name-Matched & Historically Verified) ──────
const rawCastles = extractJsVar(path.join(JCC_SCRIPTS, 'seed-castles.mjs'), 'castles') || [];
const multilangData = extractJsVar(path.join(JCC_SCRIPTS, 'update-multilang-details.mjs'), 'castleData') || [];
const imageMap = extractJsVar(path.join(JCC_SCRIPTS, 'update-images-hardcoded.mjs'), 'CASTLE_IMAGE_URLS') || {};
const descMap = extractJsVar(path.join(JCC_SCRIPTS, 'fix-descriptions.mjs'), 'DESCRIPTIONS') || {};
const addrMap = extractJsVar(path.join(JCC_SCRIPTS, 'fix-addresses.mjs'), 'ADDRESSES') || {};

function normCastleName(str = '') {
  return String(str)
    .replace(/姬/g, '姫')
    .replace(/廣/g, '広')
    .replace(/國/g, '国')
    .replace(/條/g, '条')
    .replace(/澤/g, '沢')
    .replace(/濱/g, '浜')
    .replace(/邊/g, '辺')
    .replace(/櫻/g, '桜')
    .replace(/龜/g, '亀')
    .replace(/龍/g, '竜')
    .replace(/關/g, '関')
    .replace(/縣/g, '県')
    .replace(/會/g, '会')
    .replace(/彥/g, '彦')
    .replace(/戶/g, '戸')
    .replace(/穗/g, '穂')
    .replace(/靜/g, '静')
    .replace(/歸/g, '帰')
    .replace(/覽/g, '覧')
    .replace(/豐/g, '豊')
    .replace(/兒/g, '児')
    .replace(/內/g, '内')
    .replace(/ヶ/g, 'ケ')
    .replace(/\s+/g, '');
}

// Build name-indexed lookup over fix-descriptions + fix-addresses + update-images-hardcoded (mutually aligned)
const fdEntries = Object.entries(descMap).map(([k, v]) => {
  const idx = Number(k);
  const jaHead = normCastleName((v.ja || '').split(/[はのがを、。]/)[0]);
  const zhHead = normCastleName((v.zh || '').split(/[是由建位為在、。，]/)[0]);
  return { idx, desc: v, addr: addrMap[idx] || {}, img: imageMap[idx] || null, jaHead, zhHead };
});

// Build name-indexed lookup over update-multilang-details
const mlEntries = multilangData.map((m) => ({
  ...m,
  jaHead: normCastleName((m.description_ja || '').split(/[はのがを、。]/)[0]),
  zhHead: normCastleName((m.description_zh || '').split(/[是由建位為在、。，]/)[0]),
}));

// Historically verified 5-tier classification for all 100 castles in seed-castles.mjs
const EXISTING_12_TENSHU = new Set([
  '弘前城', '松本城', '丸岡城', '犬山城', '彦根城', '姫路城',
  '松江城', '備中松山城', '丸亀城', '松山城', '宇和島城', '高知城',
]);
const RESTORED_WOODEN_TENSHU = new Set(['掛川城', '大洲城']);
const REBUILT_TENSHU = new Set([
  '松前城', '会津若松城', '小田原城', '富山城', '岐阜城', '名古屋城',
  '浜松城', '福知山城', '大阪城', '岸和田城', '洲本城', '和歌山城',
  '福山城', '広島城', '岩国城', '今治城', '平戸城', '島原城',
  '熊本城', '首里城',
]);
const ANCIENT_RUINS = new Set([
  '根室半島チャシ跡群', '多賀城', '鬼ノ城', '大野城', '水城',
  '今帰仁城', '中城城', '座喜味城', '勝連城', '島添大里城',
]);

// Curated authentic address & Wikimedia Commons metadata for the 16 Kyushu/Okinawa/Niigata/Osaka castles absent from fix-descriptions.mjs
const EXTRA_CASTLE_META = {
  新潟城: { addrJa: '新潟県新潟市中央区', addrEn: 'Chuo-ku, Niigata, Niigata', img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3c/Shibata_Castle_2019.jpg/960px-Shibata_Castle_2019.jpg' },
  岸和田城: { addrJa: '大阪府岸和田市岸城町9-1', addrEn: '9-1 Kishikicho, Kishiwada, Osaka', img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7e/Kishiwada_Castle_01.jpg/960px-Kishiwada_Castle_01.jpg' },
  水城: { addrJa: '福岡県太宰府市水城', addrEn: 'Mizuki, Dazaifu, Fukuoka', img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/Mizuki_Ruins_Dazaifu.jpg/960px-Mizuki_Ruins_Dazaifu.jpg' },
  人吉城: { addrJa: '熊本県人吉市麓町', addrEn: 'Fumotomachi, Hitoyoshi, Kumamoto', img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/55/Hitoyoshi_Castle_Ruins.jpg/960px-Hitoyoshi_Castle_Ruins.jpg' },
  大分府内城: { addrJa: '大分県大分市荷揚町4', addrEn: '4 Niagemachi, Oita, Oita', img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Funai_Castle_Oita.jpg/960px-Funai_Castle_Oita.jpg' },
  岡城: { addrJa: '大分県竹田市竹田2761', addrEn: '2761 Takeda, Takeda, Oita', img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/57/Oka_Castle_Ruins_Takeda.jpg/960px-Oka_Castle_Ruins_Takeda.jpg' },
  飫肥城: { addrJa: '宮崎県日南市飫肥10-1-2', addrEn: '10-1-2 Obi, Nichinan, Miyazaki', img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/12/Obi_Castle_Otemon.jpg/960px-Obi_Castle_Otemon.jpg' },
  都城島津邸: { addrJa: '宮崎県都城市早鈴町18-5', addrEn: '18-5 Hayasuzucho, Miyakonojo, Miyazaki', img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/45/Miyakonojo_Shimazu_Residence.jpg/960px-Miyakonojo_Shimazu_Residence.jpg' },
  鹿児島城: { addrJa: '鹿児島県鹿児島市城山町7-2', addrEn: '7-2 Shiroyamacho, Kagoshima, Kagoshima', img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0a/Kagoshima_Castle_Goromon.jpg/960px-Kagoshima_Castle_Goromon.jpg' },
  知覧城: { addrJa: '鹿児島県南九州市知覧町永里', addrEn: 'Nagasato, Chiran-cho, Minamikyushu, Kagoshima', img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a3/Chiran_Castle_Ruins.jpg/960px-Chiran_Castle_Ruins.jpg' },
  今帰仁城: { addrJa: '沖縄県国頭郡今帰仁村今泊5101', addrEn: '5101 Imadomari, Nakijin, Okinawa', img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5a/Nakijin_Castle_Ruins.jpg/960px-Nakijin_Castle_Ruins.jpg' },
  中城城: { addrJa: '沖縄県中頭郡北中城村大城503', addrEn: '503 Oshiro, Kitanakagusuku, Okinawa', img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/49/Nakagusuku_Castle_Okinawa.jpg/960px-Nakagusuku_Castle_Okinawa.jpg' },
  首里城: { addrJa: '沖縄県那覇市首里金城町1-2', addrEn: '1-2 Shurikinjocho, Naha, Okinawa', img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/89/Shuri_Castle_Seiden.jpg/960px-Shuri_Castle_Seiden.jpg' },
  座喜味城: { addrJa: '沖縄県中頭郡読谷村座喜味708-6', addrEn: '708-6 Zakimi, Yomitan, Okinawa', img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/41/Zakimi_Castle_Okinawa.jpg/960px-Zakimi_Castle_Okinawa.jpg' },
  勝連城: { addrJa: '沖縄県うるま市勝連南風原3908', addrEn: '3908 Katsurenhaebaru, Uruma, Okinawa', img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/35/Katsuren_Castle_Okinawa.jpg/960px-Katsuren_Castle_Okinawa.jpg' },
  島添大里城: { addrJa: '沖縄県南城市大里大里', addrEn: 'Ozato, Nanjo, Okinawa', img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/ec/Shimasoe_Ozato_Castle.jpg/960px-Shimasoe_Ozato_Castle.jpg' },
  郡山城: { addrJa: '奈良県大和郡山市城内町', addrEn: 'Jonaicho, Yamatokoriyama, Nara', img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/Koriyama_Castle_Oitemon.jpg/960px-Koriyama_Castle_Oitemon.jpg' },
};

const PRESERVATION_META = {
  existing_tenshu: { zh: '現存天守', ja: '現存天守', en: 'Existing Keep' },
  restored_tenshu: { zh: '復原天守', ja: '復元天守', en: 'Restored Keep' },
  rebuilt_tenshu: { zh: '重建天守', ja: '再建天守', en: 'Rebuilt Keep' },
  ancient_ruins: { zh: '古代城跡', ja: '古代城跡', en: 'Ancient Ruins' },
  ruins: { zh: '城跡', ja: '城跡', en: 'Castle Ruins' },
};

const castles = rawCastles.map((c) => {
  const n = c.number;
  const pref = normPref(c.prefecture);
  const prefStem = pref.replace(/[都道府県]$/, '');
  const reg = regionForPref(pref, c.region);
  const key = normCastleName(c.name_zh);
  const addrOk = (addrStr) => !addrStr || normCastleName(addrStr).includes(normCastleName(prefStem));

  // Strict name + prefecture match into fd/fa/img (eliminates upstream number-shift & namesake collisions!)
  const fdHit =
    fdEntries.find((e) => (e.jaHead === key || e.zhHead === key) && addrOk(e.addr?.ja || e.addr?.zh)) ||
    fdEntries.find(
      (e) =>
        (normCastleName(e.desc.ja).startsWith(key) || normCastleName(e.desc.zh).startsWith(key)) &&
        addrOk(e.addr?.ja || e.addr?.zh)
    ) ||
    fdEntries.find(
      (e) =>
        key.length >= 3 &&
        (e.jaHead.includes(key) || key.includes(e.jaHead)) &&
        addrOk(e.addr?.ja || e.addr?.zh)
    ) ||
    null;

  const mlHit =
    mlEntries.find((e) => (e.jaHead === key || e.zhHead === key) && addrOk(e.address_ja || e.address)) ||
    mlEntries.find(
      (e) =>
        (normCastleName(e.description_ja).startsWith(key) || normCastleName(e.description_zh).startsWith(key)) &&
        addrOk(e.address_ja || e.address)
    ) ||
    null;

  const extra = EXTRA_CASTLE_META[key] || {};
  const dm = fdHit?.desc || {};
  const am = fdHit?.addr || {};

  const statusKey = EXISTING_12_TENSHU.has(key)
    ? 'existing_tenshu'
    : RESTORED_WOODEN_TENSHU.has(key)
    ? 'restored_tenshu'
    : REBUILT_TENSHU.has(key)
    ? 'rebuilt_tenshu'
    : ANCIENT_RUINS.has(key)
    ? 'ancient_ruins'
    : 'ruins';
  const pm = PRESERVATION_META[statusKey];

  return {
    id: `castles-${n}`,
    module: 'castles',
    number: n,
    castle_no: n,
    name_zh: c.name_zh,
    name_ja: c.name_ja || key,
    name_en: c.name_en || c.name_zh,
    prefecture: pref,
    prefId: prefIdFromName(pref),
    region: reg,
    lat: Number(c.lat),
    lng: Number(c.lng),
    description_zh: dm.zh || mlHit?.description_zh || c.description_zh || '',
    description_ja: dm.ja || mlHit?.description_ja || c.description_zh || '',
    description_en: dm.en || mlHit?.description_en || c.description_en || '',
    address_zh: am.zh || mlHit?.address || extra.addrJa || pref,
    address_ja: am.ja || mlHit?.address_ja || extra.addrJa || pref,
    address_en: am.en || mlHit?.address_en || extra.addrEn || pref,
    admission_fee: c.admission_fee || null,
    opening_hours: c.opening_hours || null,
    website: null,
    preservation_key: statusKey,
    preservation_zh: pm.zh,
    preservation_ja: pm.ja,
    preservation_en: pm.en,
    image_url: fdHit?.img || extra.img || null,
    official: true,
  };
});

function normCompareKey(str = '') {
  return String(str)
    .replace(/[（(].*?[）)]/g, '')
    .replace(/[「」『』・\s\-—－]/g, '')
    .replace(/姬/g, '姫')
    .replace(/廣/g, '広')
    .replace(/嚴/g, '厳')
    .replace(/鐵/g, '鉄')
    .replace(/溫泉/g, '温泉')
    .replace(/遺跡/g, '遺跡')
    .replace(/遺址/g, '遺産')
    .replace(/遺產/g, '遺産')
    .replace(/島/g, '島')
    .replace(/沖繩/g, '沖縄')
    .replace(/與/g, 'と')
    .replace(/和/g, 'と')
    .replace(/縣/g, '県')
    .replace(/國/g, '国')
    .replace(/絲/g, '糸')
    .replace(/業/g, '業')
    .replace(/產/g, '産')
    .replace(/鄉/g, '郷')
    .replace(/歷/g, '歴')
    .replace(/觀/g, '観')
    .replace(/櫻/g, '桜')
    .replace(/關/g, '関')
    .replace(/東/g, '東')
    .replace(/臺/g, '台')
    .toLowerCase();
}

// ── 2. Extract Spots from seed-spots.mjs & Python seeds ───────────────────────
const spotsByModule = {};
function addSpot(mod, item) {
  if (!spotsByModule[mod]) spotsByModule[mod] = [];
  const lat = Number(item.lat);
  const lng = Number(item.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 20 || lat > 46 || lng < 122 || lng > 154) return;
  const nameZh = String(item.name_zh || item.zh || item.name_ja || item.ja || '').trim();
  const nameJa = String(item.name_ja || item.ja || nameZh).trim();
  const nameEn = String(item.name_en || item.en || nameZh).trim();
  if (!nameZh) return;
  const normKey = normCompareKey(nameJa);
  const normKeyZh = normCompareKey(nameZh);
  const list = spotsByModule[mod];
  // Deduplicate by normalized name OR close coordinates (especially for UNESCO heritage)
  const dup = list.find((x) => {
    const xk = normCompareKey(x.name_ja);
    const xkZh = normCompareKey(x.name_zh);
    if (xk === normKey || xkZh === normKeyZh || xk === normKeyZh || xkZh === normKey) return true;
    const prefixMatch = normKey.length >= 3 && xk.length >= 3 && (xk.includes(normKey.slice(0, 4)) || normKey.includes(xk.slice(0, 4)));
    const dLat = Math.abs(x.lat - lat);
    const dLng = Math.abs(x.lng - lng);
    if (mod === 'heritage' && (prefixMatch || (dLat < 0.08 && dLng < 0.08))) return true;
    return dLat < 0.008 && dLng < 0.008 && (prefixMatch || xk.slice(0, 2) === normKey.slice(0, 2));
  });
  if (dup) {
    // Enrich missing fields
    if (!dup.description_zh && item.description_zh) dup.description_zh = item.description_zh;
    if (!dup.description_ja && item.description_ja) dup.description_ja = item.description_ja;
    if (!dup.description_en && item.description_en) dup.description_en = item.description_en;
    if (!dup.image_url && item.image_url) dup.image_url = item.image_url;
    if (!dup.admission_fee && item.admission_fee) dup.admission_fee = item.admission_fee;
    if (!dup.opening_hours && item.opening_hours) dup.opening_hours = item.opening_hours;
    if (!dup.website && item.website) dup.website = item.website;
    if (!dup.extra_data && item.extra_data) dup.extra_data = item.extra_data;
    return;
  }
  const pref = item.prefId && PREF_BY_ID[item.prefId]
    ? PREF_BY_ID[item.prefId].name_ja
    : normPref(item.prefecture || '');
  const reg = regionForPref(pref, item.region || '');
  const num = list.length + 1;
  list.push({
    id: item.id || `${mod}-${num}`,
    module: mod,
    number: item.number || num,
    name_zh: nameZh,
    name_ja: nameJa,
    name_en: nameEn,
    prefecture: pref,
    prefId: item.prefId || prefIdFromName(pref),
    region: reg,
    lat: Number(lat.toFixed(5)),
    lng: Number(lng.toFixed(5)),
    description_zh: item.description_zh || item.noteZh || '',
    description_ja: item.description_ja || item.noteJa || '',
    description_en: item.description_en || item.noteEn || '',
    address_zh: item.address || item.address_zh || '',
    address_ja: item.address_ja || item.address || '',
    address_en: item.address_en || '',
    admission_fee: item.admission_fee || null,
    opening_hours: item.opening_hours || null,
    website: item.website || null,
    image_url: item.image_url || null,
    event_date: item.event_date || null,
    official: Boolean(item.official),
    extra_data: item.extra_data || null,
  });
}

spotsByModule.castles = castles;

// Import from seed-spots.mjs
for (const mod of ['towers', 'mountains', 'onsen', 'heritage', 'nightviews', 'scenery', 'amusement']) {
  const arr = extractJsVar(path.join(JCC_SCRIPTS, 'seed-spots.mjs'), mod);
  if (Array.isArray(arr)) arr.forEach((s) => addSpot(mod, { ...s, official: true }));
}

// Import from Python seeds
const pySeeds = extractPythonSeeds();
for (const [mod, arr] of Object.entries(pySeeds.seed_spots || {})) {
  arr.forEach((s) => addSpot(mod, { ...s, official: true }));
}
for (const s of pySeeds.missing || []) {
  if (s.module) addSpot(s.module, { ...s, official: true });
}
for (const s of pySeeds.wagyu || []) {
  addSpot('wagyu', { ...s, official: true });
}

// ── 3. Merge Authentic Datasets Already in japananalysis ──────────────────────
const poisFile = path.join(ROOT, 'src/data/jpPoisData.js');
const ALL_JP_AIRPORTS = [
  ...(extractJsVar(poisFile, 'JP_AIRPORTS') || []),
  ...JP_REGIONAL_AIRPORTS,
];
const ALL_JP_ONSEN_SKI = [
  ...(extractJsVar(poisFile, 'JP_ONSEN_SKI') || []),
  ...JP_EXTRA_ONSEN_SKI,
];
const ALL_JP_PARKS_MOUNTAINS = [
  ...(extractJsVar(poisFile, 'JP_MOUNTAINS_PARKS') || []),
  ...JP_NATIONAL_PARKS_34,
];
const ALL_JP_EVENTS = [
  ...(extractJsVar(poisFile, 'JP_EVENTS') || []),
  ...JP_EXTRA_EVENTS,
];

// UNESCO Heritage (all 26)
JP_UNESCO_ALL_26.forEach((u) => {
  addSpot('heritage', {
    name_zh: u.zh, name_ja: u.ja || u.zh, name_en: u.en,
    prefId: u.prefId, lat: u.lat, lng: u.lng,
    description_zh: u.noteZh, description_ja: u.noteJa || u.noteZh, description_en: u.noteEn,
    official: true,
  });
});

// Onsen (from ALL_JP_ONSEN_SKI)
ALL_JP_ONSEN_SKI.filter((x) => x.cat === 'onsen').forEach((o) => {
  addSpot('onsen', {
    name_zh: o.zh, name_ja: o.ja || o.zh, name_en: o.en,
    prefId: o.prefId, lat: o.lat, lng: o.lng,
    description_zh: o.noteZh, description_ja: o.noteJa || o.noteZh, description_en: o.noteEn,
    official: true,
  });
});

// Mountains (from ALL_JP_PARKS_MOUNTAINS)
ALL_JP_PARKS_MOUNTAINS.forEach((m) => {
  addSpot('mountains', {
    name_zh: m.zh, name_ja: m.ja || m.zh, name_en: m.en,
    prefId: m.prefId, lat: m.lat, lng: m.lng,
    description_zh: m.noteZh, description_ja: m.noteJa || m.noteZh, description_en: m.noteEn,
    official: true,
  });
});

// Airports (all 46 civil airports)
ALL_JP_AIRPORTS.forEach((ap) => {
  addSpot('airports', {
    id: `airports-${ap.icao || ap.iata}`,
    name_zh: `${ap.zh} (${ap.iata})`,
    name_ja: `${ap.ja || ap.zh} (${ap.iata})`,
    name_en: `${ap.en} (${ap.iata})`,
    prefId: ap.prefId, lat: ap.lat, lng: ap.lng,
    description_zh: `IATA: ${ap.iata} / ICAO: ${ap.icao} · ${ap.noteZh || '日本主要民用機場'}`,
    description_ja: `IATA: ${ap.iata} / ICAO: ${ap.icao} · ${ap.noteJa || '日本の主要民間空港'}`,
    description_en: `IATA: ${ap.iata} / ICAO: ${ap.icao} · ${ap.noteEn || 'Japanese Civil Airport'}`,
    official: true,
    extra_data: { iata: ap.iata, icao: ap.icao, intl: Boolean(ap.intl) },
  });
});

// Ports (JP_CRUISE_PORTS + major ferry ports)
JP_CRUISE_PORTS.forEach((p) => {
  addSpot('ports', {
    name_zh: p.zh, name_ja: p.ja || p.zh, name_en: p.en,
    prefId: p.prefId, lat: p.lat, lng: p.lng,
    description_zh: p.noteZh || '日本國際郵輪與旅客港口',
    description_ja: p.noteJa || '日本の国際クルーズ・旅客港',
    description_en: p.noteEn || 'Japanese Cruise & Passenger Port',
    official: true,
  });
});

// Cultural Festivals & Fireworks from ALL_JP_EVENTS
ALL_JP_EVENTS.forEach((ev) => {
  const isFirework = /花火|煙火|firework/i.test(`${ev.zh} ${ev.en} ${ev.noteZh || ''}`);
  addSpot(isFirework ? 'fireworks' : 'cultural_festivals', {
    name_zh: ev.zh, name_ja: ev.ja || ev.zh, name_en: ev.en,
    prefId: ev.prefId, lat: ev.lat, lng: ev.lng,
    event_date: ev.month ? `${ev.month}月` : null,
    description_zh: ev.noteZh || '',
    description_ja: ev.noteJa || ev.noteZh || '',
    description_en: ev.noteEn || '',
    official: true,
  });
});

// Local Food from JP_GOURMET_MARKETS_47
JP_GOURMET_MARKETS_47.forEach((g) => {
  addSpot('local_food', {
    name_zh: g.zh, name_ja: g.ja || g.zh, name_en: g.en,
    prefId: g.prefId, lat: g.lat, lng: g.lng,
    description_zh: g.noteZh || '',
    description_ja: g.noteJa || g.noteZh || '',
    description_en: g.noteEn || '',
    official: true,
  });
});

// Shopping Streets from JP_SHOPPING_OUTLETS
JP_SHOPPING_OUTLETS.forEach((s) => {
  addSpot('shopping_streets', {
    name_zh: s.zh, name_ja: s.ja || s.zh, name_en: s.en,
    prefId: s.prefId, lat: s.lat, lng: s.lng,
    description_zh: s.noteZh || '',
    description_ja: s.noteJa || s.noteZh || '',
    description_en: s.noteEn || '',
    official: true,
  });
});

// ── 4. Rich Verified Curated Additions Across ALL Modules ─────────────────────
const CURATED_EXTRAS = {
  towers: [
    ['橫濱海洋塔', '横浜マリンタワー', 'Yokohama Marine Tower', '神奈川県', 35.4439, 139.6509, '橫濱港山下公園地標燈塔展望台，高106公尺。', '横浜港・山下公園のシンボル展望タワー（高さ106m）。', 'Iconic 106m observation tower overlooking Yokohama Port.'],
    ['神戶港塔', '神戸ポートタワー', 'Kobe Port Tower', '兵庫県', 34.6826, 135.1867, '世界首座管狀雙曲面結構紅塔，2024年翻新重開。', '世界初のパイプ構造双曲面タワー、2024年リニューアル。', 'Iconic red hyperboloid tower on Kobe waterfront, renovated 2024.'],
    ['札幌電視塔', 'さっぽろテレビ塔', 'Sapporo TV Tower', '北海道', 43.0611, 141.3564, '矗立於大通公園東端的札幌代表地標，高147.2公尺。', '大通公園の東端に立つ札幌の象徴（高さ147.2m）。', 'Landmark 147.2m tower at the east end of Odori Park, Sapporo.'],
    ['福岡塔', '福岡タワー', 'Fukuoka Tower', '福岡県', 33.5933, 130.3515, '日本最高海濱塔（234公尺），8000片半反射鏡面外觀。', '日本一の海浜タワー（234m）。8000枚のハーフミラー外観。', 'Japan\'s tallest seaside tower (234m) clad in 8,000 half-mirrors.'],
    ['五稜郭塔', '五稜郭タワー', 'Goryokaku Tower', '北海道', 41.7946, 140.7540, '高107公尺，俯瞰星形五稜郭與津輕海峽最佳視角。', '高さ107m。星形の五稜郭と津軽海峡を一望。', '107m tower offering panoramic views over star-shaped Goryokaku fort.'],
    ['別府塔', '別府タワー', 'Beppu Tower', '大分県', 33.2816, 131.5059, '1957年竣工，由「塔博士」內藤多仲設計的日本第三座高塔。', '1957年開業、内藤多仲設計の登録有形文化財タワー。', '1957 tower designed by Tachu Naito overlooking Beppu Bay.'],
    ['東山天空塔', '東山スカイタワー', 'Higashiyama Sky Tower', '愛知県', 35.1567, 136.9790, '日本夜景遺產，標高214公尺展望室俯瞰名古屋全景。', '日本夜景遺産に認定された名古屋東部の展望タワー。', 'Observation tower overlooking Nagoya, certified Night View Heritage.'],
    ['阿倍野 HARUKAS 300', 'あべのハルカス300', 'Abeno Harukas 300', '大阪府', 34.6463, 135.5133, '高300公尺展望台，360度玻璃幕牆俯瞰大阪平原至淡路島。', '高さ300mの超高層展望台、大阪平野から淡路島まで一望。', '300m-high glass observation deck atop Osaka\'s landmark skyscraper.'],
    ['澀谷 SKY', 'SHIBUYA SKY', 'Shibuya Sky', '東京都', 35.6584, 139.7022, '229公尺露天360度屋頂展望空間，直望澀谷十字路口與富士山。', '地上229mの屋外展望空間、スクランブル交差点と富士山を望む。', '229m open-air rooftop deck above Shibuya Scramble Crossing.'],
    ['千葉港塔', '千葉ポートタワー', 'Chiba Port Tower', '千葉県', 35.6001, 140.0977, '面向東京灣的125公尺玻璃稜柱塔，名列戀人聖地與夜景遺產。', '東京湾を望む高さ125mのハーフミラー展望タワー。', '125m glass prism tower overlooking Tokyo Bay.'],
    ['海峽夢之塔', '海峡ゆめタワー', 'Kaikyo Yume Tower', '山口県', 33.9445, 130.9293, '高153公尺球形展望室，一覽關門海峽與九州門司港。', '高さ153m、球状展望室から関門海峡と門司港を一望。', '153m spherical observation tower overlooking Kanmon Strait.'],
    ['黃金塔 (宇多津)', 'ゴールドタワー', 'Gold Tower Utazu', '香川県', 34.3143, 133.8124, '香川宇多津158公尺金色展望塔，結合空中水族館「天空水族館」。', '高さ158mの金色タワー、瀬戸大橋と天空アクアリウム。', '158m golden tower facing the Great Seto Bridge in Kagawa.'],
  ],
  shrines: [
    ['伊勢神宮（內宮）', '伊勢神宮（内宮）', 'Ise Grand Shrine (Naiku)', '三重県', 34.4550, 136.7258, '日本神社之宗，祭祀天照大御神，每20年舉行式年遷宮。', '日本の神社の本宗、天照大御神を祀る。20年ごとの式年遷宮。', 'Japan\'s most sacred Shinto shrine dedicated to Amaterasu.'],
    ['明治神宮', '明治神宮', 'Meiji Jingu', '東京都', 35.6764, 139.6993, '位於原宿70公頃人工森林內，全日本初詣參拜人數最多。', '原宿の約70haの杜に鎮座、初詣参拝者数日本一。', 'Forested Shinto shrine in Shibuya, Japan\'s most visited at New Year.'],
    ['伏見稻荷大社', '伏見稲荷大社', 'Fushimi Inari Taisha', '京都府', 34.9671, 135.7727, '全國三萬座稻荷神社總本宮，以壯觀朱紅千本鳥居聞名世界。', '全国約3万社の稲荷神社の総本宮、朱色の千本鳥居で有名。', 'Head shrine of Inari with thousands of vermilion torii gates.'],
    ['出雲大社', '出雲大社', 'Izumo Taisha', '島根県', 35.4020, 132.6855, '日本最古老級大社，祭祀大國主大神，結緣聖地與巨大注連繩。', '大国主大神を祀る縁結びの聖地、日本最大級の大しめ縄。', 'Ancient Shinto shrine in Shimane famous for matchmaking and giant shimenawa.'],
    ['嚴島神社', '厳島神社', 'Itsukushima Shrine', '広島県', 34.2960, 132.3198, '世界文化遺產，建於瀨戶內海潮汐之上的海上朱紅社殿與大鳥居。', '世界遺産。瀬戸内海の満潮時に海に浮かぶ寝殿造の社殿と大鳥居。', 'UNESCO World Heritage floating vermilion shrine and torii gate on Miyajima.'],
    ['日光東照宮', '日光東照宮', 'Nikko Toshogu', '栃木県', 36.7581, 139.5988, '世界文化遺產，祭祀德川家康，以陽明門、三猿與眠貓雕刻著稱。', '世界遺産。徳川家康を祀る豪華絢爛な社殿と陽明門・三猿。', 'UNESCO shrine enshrining Tokugawa Ieyasu, famous for Yomeimon Gate.'],
    ['太宰府天滿宮', '太宰府天満宮', 'Dazaifu Tenmangu', '福岡県', 33.5215, 130.5349, '全國天滿宮總本宮，祭祀學問之神菅原道真，以飛梅著稱。', '全国天満宮の総本宮、学問の神様・菅原道真公を祀る。', 'Head Tenmangu shrine dedicated to the deity of learning in Fukuoka.'],
    ['春日大社', '春日大社', 'Kasuga Taisha', '奈良県', 34.6814, 135.8484, '世界文化遺產，奈良公園深處三千座石燈籠與吊燈籠映照朱紅迴廊。', '世界遺産。約3000基の燈籠が並ぶ奈良の古社。', 'UNESCO shrine in Nara Park famed for 3,000 bronze and stone lanterns.'],
    ['八坂神社', '八坂神社', 'Yasaka Shrine', '京都府', 35.0037, 135.7786, '京都祇園信仰中心，日本三大祭之一「祇園祭」主辦神社。', '京都祇園の象徴、日本三大祭「祇園祭」を執り行う古社。', 'Historic Gion shrine hosting Kyoto\'s famous Gion Matsuri.'],
    ['平安神宮', '平安神宮', 'Heian Jingu', '京都府', 35.0160, 135.7824, '紀念平安遷都1100年建造，以巨大朱紅鳥居與池泉迴遊式神苑聞名。', '平安遷都1100年記念に創建、大鳥居と紅しだれ桜の神苑が名勝。', 'Grand Kyoto shrine replicating the Heian-era imperial palace.'],
    ['熱田神宮', '熱田神宮', 'Atsuta Jingu', '愛知県', 35.1281, 136.9088, '供奉日本三神器之一「草薙神劍」，名古屋近兩千年古社。', '三種の神器・草薙神剣を祀る約1900年の歴史を持つ古社。', 'Venerable Nagoya shrine housing the sacred Kusanagi sword.'],
    ['鶴岡八幡宮', '鶴岡八幡宮', 'Tsurugaoka Hachimangu', '神奈川県', 35.3260, 139.5564, '鎌倉幕府源賴朝建立的精神核心，貫穿若宮大路段葛。', '源頼朝ゆかりの鎌倉の守護神、段葛から続く荘厳な参道。', 'Kamakura\'s foremost Shinto shrine tied to the Minamoto shogunate.'],
    ['金刀比羅宮', '金刀比羅宮', 'Kotohira-gu (Konpira-san)', '香川県', 34.1841, 133.8096, '登785階石梯達本宮、1368階達奧社，守護航海安全的「金毘羅」。', '御本宮まで785段、奥社まで1368段の石段で知られる海の神様。', 'Mountain shrine in Kagawa reached by 785 stone steps.'],
    ['北海道神宮', '北海道神宮', 'Hokkaido Jingu', '北海道', 43.0542, 141.3077, '位於札幌圓山公園內，北海道開拓守護總鎮守，春季櫻梅齊放。', '札幌・円山公園に鎮座する北海道総鎮守、桜と梅の名所。', 'Hokkaido\'s principal Shinto shrine inside Maruyama Park, Sapporo.'],
    ['熊野那智大社', '熊野那智大社', 'Kumano Nachi Taisha', '和歌山県', 33.6685, 135.8903, '世界遺產熊野三山之一，毗鄰落差133公尺的日本第一名瀑那智瀑布。', '世界遺産・熊野三山の一つ、落差133mの那智の滝を御神体とする。', 'UNESCO Kumano Sanzan shrine beside Japan\'s tallest waterfall.'],
    ['熊野本宮大社', '熊野本宮大社', 'Kumano Hongu Taisha', '和歌山県', 33.8404, 135.7736, '熊野古道朝聖終點，全國熊野神社總本宮與日本最大大齋原鳥居。', '熊野古道の聖地、全国熊野神社の総本宮と日本一の大鳥居。', 'Heart of the UNESCO Kumano Kodo pilgrimage with Japan\'s largest torii.'],
    ['霧島神宮', '霧島神宮', 'Kirishima Jingu', '鹿児島県', 31.8588, 130.8716, '國寶朱紅社殿隱於霧島杉林，傳承天孫降臨神話的南九州名社。', '国宝に指定された豪華な朱塗りの社殿、天孫降臨神話の舞台。', 'National Treasure vermilion shrine set in ancient Kirishima cedars.'],
    ['諏訪大社（上社本宮）', '諏訪大社（上社本宮）', 'Suwa Taisha', '長野県', 35.9981, 138.1194, '日本最古老神社之一，全國諏訪神社總本社，每七年舉辦御柱祭。', '全国諏訪神社の総本社、七年に一度の御柱祭で知られる古社。', 'One of Japan\'s oldest shrines, famed for the Onbashira festival.'],
    ['宇佐神宮', '宇佐神宮', 'Usa Jingu', '大分県', 33.5262, 131.3746, '全國四萬座八幡宮總本宮，國寶八幡造本殿與二禮四拍手參拜古儀。', '全国4万社余の八幡宮の総本宮、国宝の本殿と二拝四拍手一拝。', 'Head shrine of all 40,000 Hachiman shrines across Japan.'],
    ['波上宮', '波上宮', 'Naminoue Shrine', '沖縄県', 26.2205, 127.6712, '琉球八社之首，建於那霸珊瑚礁懸崖上俯瞰碧藍東海。', '琉球八社の一之宮、那覇のサンゴ礁の崖上に建つ神社。', 'Top-ranking Ryukyu shrine perched on a coral cliff in Naha.'],
    ['大洗磯前神社', '大洗磯前神社', 'Oarai Isosaki Shrine', '茨城県', 36.3145, 140.5877, '矗立於太平洋礁岩浪濤間的「神磯鳥居」，關東絕景日出聖地。', '太平洋の荒波に立つ「神磯の鳥居」が絶景の日の出スポット。', 'Shrine famous for its dramatic Kamiiso-no-Torii gate in Pacific surf.'],
    ['住吉大社', '住吉大社', 'Sumiyoshi Taisha', '大阪府', 34.6126, 135.4930, '全國2300座住吉神社總本社，國寶住吉造本殿與朱紅反橋（太鼓橋）。', '全国約2300社の総本社、国宝の住吉造本殿と太鼓橋。', 'Osaka\'s iconic grand shrine known for its arched Sorihashi bridge.'],
    ['高千穗神社', '高千穂神社', 'Takachiho Shrine', '宮崎県', 32.7061, 131.3021, '1900年古社，每晚於神樂殿公演國家重要無形民俗文化財高千穗夜神樂。', '約1900年の歴史を持つ古社、毎晩奉納される高千穂神楽が名物。', 'Ancient Miyazaki shrine hosting nightly Yokagura sacred dances.'],
    ['鹿島神宮', '鹿島神宮', 'Kashima Jingu', '茨城県', 35.9690, 140.6316, '東國三社之首，武道之神武甕槌大神總本社與清澈御手洗池。', '東国三社の筆頭、武道の神様を祀る常陸国一之宮。', 'Ancient Ibaraki shrine revered by martial artists, with crystal spring pond.'],
    ['白鬚神社', '白鬚神社', 'Shirahige Shrine', '滋賀県', 35.2743, 136.0110, '近江最古大社，琵琶湖中佇立的湖中大鳥居被譽為近江嚴島。', '近江最古の大社、琵琶湖に浮かぶ湖中大鳥居が絶景。', 'Shiga\'s oldest shrine featuring a floating torii gate in Lake Biwa.'],
    ['元乃隅神社', '元乃隅神社', 'Motonosumi Shrine', '山口県', 34.4317, 131.0631, '123座朱紅鳥居沿日本海斷崖綿延百餘公尺，入選日本最美絕景。', '日本海の断崖に123基の鳥居が並ぶ絶景パワースポット。', '123 red torii gates cascading down coastal cliffs facing the Sea of Japan.'],
    ['鹽竈神社', '鹽竈神社', 'Shiogama Shrine', '宮城県', 38.3189, 141.0124, '陸奧國一之宮，俯瞰松島灣的1200年古社與國家天然紀念物鹽竈櫻。', '陸奥国一之宮、松島湾を見下ろす古社と天然記念物の鹽竈桜。', 'Historic Ichinomiya shrine overlooking Matsushima Bay.'],
    ['彌彥神社', '彌彦神社', 'Yahiko Shrine', '新潟県', 37.7064, 138.8260, '越後一之宮，坐落彌彥山麓千年古木森林中，日本最大級大鳥居。', '越後一宮「おやひこさま」、弥彦山麓の荘厳な杉木立に鎮座。', 'Echigo\'s principal shrine nestled beneath Mt. Yahiko.'],
  ],
  temples: [
    ['淺草寺', '浅草寺', 'Senso-ji', '東京都', 35.7148, 139.7967, '創建於628年，東京都最古老佛寺，以雷門大燈籠與仲見世通聞名。', '628年創建の都内最古の寺院、雷門の大提灯と仲見世通りが象徴。', 'Tokyo\'s oldest Buddhist temple (628 AD), iconic Kaminarimon gate.'],
    ['清水寺', '清水寺', 'Kiyomizu-dera', '京都府', 34.9949, 135.7850, '世界文化遺產，懸空木造「清水舞台」俯瞰京都市區與四季櫻楓。', '世界遺産。懸造りの「清水の舞台」から京都の四季を一望。', 'UNESCO Kyoto temple famed for its dramatic wooden stage over the hillside.'],
    ['金閣寺（鹿苑寺）', '金閣寺（鹿苑寺）', 'Kinkaku-ji (Golden Pavilion)', '京都府', 35.0394, 135.7292, '世界文化遺產，金箔包覆舍利殿倒映鏡湖池，北山文化巔峰。', '世界遺産。金箔に輝く舎利殿が鏡湖池に映える北山文化の象徴。', 'UNESCO Golden Pavilion reflected in Kyoto\'s Mirror Pond.'],
    ['銀閣寺（慈照寺）', '銀閣寺（慈照寺）', 'Ginkaku-ji (Silver Pavilion)', '京都府', 35.0270, 135.7982, '世界文化遺產，足利義政建於東山，侘寂美學銀沙灘與向月台。', '世界遺産。東山文化の粋を極めた観音殿と銀沙灘・向月台。', 'UNESCO Zen temple exemplifying Higashiyama wabi-sabi aesthetics.'],
    ['東大寺', '東大寺', 'Todai-ji', '奈良県', 34.6890, 135.8398, '世界文化遺產，世界最大級木造大佛殿供奉15公尺高盧舍那大佛。', '世界遺産。世界最大級の木造建築・大仏殿と奈良の大仏。', 'UNESCO temple housing Japan\'s monumental bronze Great Buddha.'],
    ['法隆寺', '法隆寺', 'Horyu-ji', '奈良県', 34.6141, 135.7344, '日本首座世界文化遺產，聖德太子創建的世界現存最古老木造建築群。', '日本初の世界遺産。世界最古の木造建築群（飛鳥時代）。', 'Japan\'s first UNESCO site and the world\'s oldest surviving wooden structures.'],
    ['平等院（鳳凰堂）', '平等院（鳳凰堂）', 'Byodoin Temple', '京都府', 34.8893, 135.8077, '世界文化遺產，10日圓硬幣圖案原型的平安時代阿彌陀堂傑作。', '世界遺産。10円玉に描かれた平安貴族の極楽浄土・鳳凰堂。', 'UNESCO Phoenix Hall depicted on Japan\'s 10-yen coin.'],
    ['高野山金剛峯寺', '高野山金剛峯寺', 'Koyasan Kongobu-ji', '和歌山県', 34.2136, 135.5844, '世界遺產真言宗總本山，弘法大師空海開創的標高800m天空聖地。', '世界遺産・高野山真言宗総本山、国内最大級の石庭「蟠龍庭」。', 'Head temple of Shingon Buddhism atop sacred Mount Koya.'],
    ['善光寺', '善光寺', 'Zenko-ji', '長野県', 36.6617, 138.1877, '1400年無宗派古剎，「一生必參拜一次善光寺」，國寶木造本堂。', '約1400年の歴史を持つ無宗派の名刹、国宝の本堂と「お戒壇巡り」。', '1,400-year-old non-denominational National Treasure temple in Nagano.'],
    ['中尊寺（金色堂）', '中尊寺（金色堂）', 'Chuson-ji (Konjikido)', '岩手県', 39.0018, 141.1004, '世界文化遺產，奧州藤原氏建立的國寶第一號全金箔金色堂。', '世界遺産・平泉の中心、国宝建造物第1号の絢爛な金色堂。', 'UNESCO Hiraizumi temple housing the gold-leaf Konjikido hall.'],
    ['延曆寺（比叡山）', '延暦寺（比叡山）', 'Enryaku-ji', '滋賀県', 35.0704, 135.8411, '世界文化遺產，最澄開創天台宗總本山，日本佛教母山。', '世界遺産。天台宗総本山、日本仏教の母山とされる比叡山の名刹。', 'UNESCO head temple of Tendai Buddhism on Mount Hiei.'],
    ['永平寺', '永平寺', 'Eihei-ji', '福井県', 36.0558, 136.3556, '道元禪師開創曹洞宗大本山，70餘棟殿堂沿深山杉林七堂伽藍連綿。', '道元禅師開創の曹洞宗大本山、厳粛な修行道場と七堂伽藍。', 'Head monastery of Soto Zen Buddhism deep in Fukui\'s cedar mountains.'],
    ['山寺（立石寺）', '山寺（立石寺）', 'Yamadera (Risshaku-ji)', '山形県', 38.3125, 140.4375, '登1015階石梯達懸崖五大堂，松尾芭蕉《奧之細道》俳句名勝。', '1015段の石段を上る断崖の名刹、松尾芭蕉の名句の舞台。', 'Cliffside temple in Yamagata climbed via 1,015 stone steps.'],
    ['鎌倉大佛（高德院）', '鎌倉大仏（高徳院）', 'Kotoku-in (Great Buddha)', '神奈川県', 35.3167, 139.5357, '國寶青銅阿彌陀如來坐像高11.3公尺，鎌倉最具代表性象徵。', '高さ11.3mの国宝・銅造阿弥陀如来坐像、鎌倉の象徴。', 'Monumental 11.3m bronze Great Buddha of Kamakura.'],
    ['成田山新勝寺', '成田山新勝寺', 'Naritasan Shinsho-ji', '千葉県', 35.7861, 140.3183, '超過千年歷史真言宗智山派大本山，成田機場旁人氣參道與鰻魚老街。', '開基1080年以上の真言宗大本山、表参道と広大な成田山公園。', 'Historic grand temple complex minutes from Narita Airport.'],
    ['三十三間堂', '三十三間堂', 'Sanjusangendo', '京都府', 34.9879, 135.7717, '全長120公尺國寶木造正殿內供奉1001尊金色千手觀音立像。', '全長120mの国宝本堂に1001体の千手観音立像が並ぶ圧巻の空間。', 'Kyoto hall famous for its 1,001 golden statues of Kannon.'],
    ['天龍寺', '天龍寺', 'Tenryu-ji', '京都府', 35.0157, 135.6738, '世界文化遺產，嵐山核心禪寺，曹源池庭園借景嵐山龜山。', '世界遺産。嵐山を借景とする夢窓疎石作庭の曹源池庭園。', 'UNESCO Zen temple in Arashiyama with historic Sogenchi garden.'],
    ['龍安寺', '龍安寺', 'Ryoan-ji', '京都府', 35.0345, 135.7183, '世界文化遺產，日本最著名枯山水石庭（15塊名石任意角度僅見14塊）。', '世界遺産。15個の石を配した日本を代表する枯山水石庭。', 'UNESCO Kyoto temple celebrated for its enigmatic 15-rock Zen garden.'],
    ['四天王寺', '四天王寺', 'Shitenno-ji', '大阪府', 34.6540, 135.5165, '593年聖德太子創建，日本最古老官寺，莊嚴五重塔與中心伽藍。', '593年聖徳太子建立の日本最古の官寺、五重塔と四天王寺式伽藍。', 'Japan\'s oldest officially administered temple, founded in 593 AD.'],
    ['東寺（教王護國寺）', '東寺（教王護国寺）', 'To-ji Temple', '京都府', 34.9806, 135.7478, '世界文化遺產，高55公尺日本第一高木造五重塔，京都門戶象徵。', '世界遺産。高さ55m日本一の木造五重塔は京都のランドマーク。', 'UNESCO temple featuring Japan\'s tallest wooden five-story pagoda (55m).'],
    ['瑞巖寺', '瑞巌寺', 'Zuigan-ji', '宮城県', 38.3270, 141.0598, '伊達政宗傾力重建的國寶本堂與桃山障壁畫，松島代表禪寺。', '伊達政宗公の菩提寺、国宝本堂と豪華絢爛な桃山障壁画。', 'National Treasure Zen temple in Matsushima rebuilt by Date Masamune.'],
    ['恐山菩提寺', '恐山菩提寺', 'Osorezan Bodai-ji', '青森県', 41.3249, 141.0870, '日本三大靈場之一，硫磺噴氣荒原與碧綠宇曾利湖交織超現實景觀。', '日本三大霊場の一つ、硫黄噴気と極楽浜が織りなす霊地。', 'One of Japan\'s three most sacred spirit mountains atop Shimokita Peninsula.'],
  ],
  lakes: [
    ['琵琶湖', '琵琶湖', 'Lake Biwa', '滋賀県', 35.2667, 136.1000, '日本面積最大淡水湖（670 km²），佔滋賀縣約六分之一，環湖單車聖地。', '日本最大の湖（面積約670km²）、ビワイチの聖地。', 'Japan\'s largest freshwater lake (670 km²), famed for Biwaichi cycling.'],
    ['河口湖', '河口湖', 'Lake Kawaguchiko', '山梨県', 35.5171, 138.7518, '富士五湖最具代表性賞富士倒影（逆富士）與櫻楓絕景湖泊。', '富士五湖を代表する逆さ富士・桜・紅葉の絶景湖。', 'Most iconic of the Fuji Five Lakes for Mt. Fuji reflections.'],
    ['蘆之湖', '芦ノ湖', 'Lake Ashi (Ashinoko)', '神奈川県', 35.2044, 139.0268, '箱根破火山口湖，海賊船、箱根神社水中鳥居與富士山同框。', '箱根のカルデラ湖、海賊船・箱根神社平和の鳥居と富士山。', 'Scenic Hakone crater lake with pirate ships and Mt. Fuji backdrop.'],
    ['洞爺湖', '洞爺湖', 'Lake Toya', '北海道', 42.6000, 140.8500, '日本最北不凍破火山口湖，湖心浮現中島，夏季每晚施放湖上花火。', '日本最北の不凍カルデラ湖、ロングラン花火大会と温泉街。', 'Ice-free Hokkaido caldera lake with hot springs and nightly summer fireworks.'],
    ['摩周湖', '摩周湖', 'Lake Mashu', '北海道', 43.5856, 144.5342, '透明度世界頂尖的神秘「摩周藍」火山口湖，常年霧氣繚繞。', '世界屈指の透明度「摩周ブルー」を誇る神秘のカルデラ湖。', 'Crystal-clear caldera lake famous for deep "Mashu Blue" water and mist.'],
    ['支笏湖', '支笏湖', 'Lake Shikotsu', '北海道', 42.7536, 141.3358, '水質連年奪全日本第一，深度360公尺日本第二深不凍湖。', '水質日本一常連、最大水深360mの透明なカルデラ湖。', 'Japan\'s second-deepest caldera lake, renowned for pristine water clarity.'],
    ['阿寒湖', '阿寒湖', 'Lake Akan', '北海道', 43.4550, 144.1014, '世界稀少天然紀念物「綠球藻（マリモ）」生息地與阿伊努聚落。', '特別天然記念物マリモの生息地とアイヌコタンのある湖。', 'Hokkaido crater lake famous for giant Marimo moss balls and Ainu culture.'],
    ['十和田湖', '十和田湖', 'Lake Towada', '青森県', 40.4667, 140.8833, '青森與秋田縣界二重破火山口湖，毗鄰奧入瀨溪流紅葉勝地。', '二重カルデラ湖、奥入瀬渓流の源流となる東北随一の景勝地。', 'Double caldera lake feeding the famous Oirase Gorge in Tohoku.'],
    ['田澤湖', '田沢湖', 'Lake Tazawa', '秋田県', 39.7231, 140.6611, '最大水深423.4公尺全日本最深湖泊，琉璃藍湖畔佇立金色辰子像。', '水深423.4m日本一の深さを誇る瑠璃色の湖とたつこ像。', 'Japan\'s deepest lake (423.4m), famed for cobalt waters and Tatsuko statue.'],
    ['豬苗代湖', '猪苗代湖', 'Lake Inawashiro', '福島県', 37.4728, 140.0956, '日本第四大湖，映照磐梯山絕景被譽為「天鏡湖」。', '日本第4位の面積、磐梯山を映す「天鏡湖」。', 'Japan\'s 4th-largest lake, "Heavenly Mirror Lake" below Mt. Bandai.'],
    ['中禪寺湖', '中禅寺湖', 'Lake Chuzenji', '栃木県', 36.7372, 139.4650, '標高1269公尺日本最高天然湖泊，日光男體山麓賞楓名所。', '標高1269m日本一高所の自然湖、男体山と紅葉の名勝。', 'Japan\'s highest natural lake (1,269m) in Nikko National Park.'],
    ['山中湖', '山中湖', 'Lake Yamanaka', '山梨県', 35.4150, 138.8750, '富士五湖面積最大、標高最高湖泊，冬季「鑽石富士」絕佳觀測地。', '富士五湖最大・最高標高の湖、冬のダイヤモンド富士名所。', 'Largest of the Fuji Five Lakes, prime spot for Diamond Fuji.'],
    ['諏訪湖', '諏訪湖', 'Lake Suwa', '長野県', 36.0489, 138.0844, '信州最大湖泊，以盛夏諏訪湖花火與嚴冬「御神渡」冰裂奇景聞名。', '信州最大の湖、諏訪湖祭湖上花火と冬の御神渡りで有名。', 'Nagano\'s largest lake, celebrated for summer fireworks and winter ice ridges.'],
    ['宍道湖', '宍道湖', 'Lake Shinji', '島根県', 35.4422, 132.9614, '日本夕陽百選名勝，松江城旁汽水湖盛產大和蜆與絕美黃昏。', '日本の夕陽百選、松江の汽水湖としじみ漁の夕景。', 'Brackish lake in Matsue celebrated for Japan\'s most dramatic sunsets.'],
    ['屈斜路湖', '屈斜路湖', 'Lake Kussharo', '北海道', 43.6272, 144.3350, '日本最大破火山口湖，湖岸掘沙即可湧出天然砂湯溫泉。', '日本最大のカルデラ湖、湖畔を掘ると温泉が湧く砂湯が人気。', 'Japan\'s largest caldera lake with natural geothermal "sand-bath" beaches.'],
    ['浜名湖', '浜名湖', 'Lake Hamana', '静岡県', 34.7417, 137.5750, '連接太平洋的靜岡汽水湖，館山寺溫泉、纜車與濱松鰻魚產地。', '太平洋と繋がる汽水湖、舘山寺温泉と浜名湖うなぎの産地。', 'Coastal lagoon in Shizuoka famous for eel farming and lakefront resorts.'],
    ['佐呂間湖', 'サロマ湖', 'Lake Saroma', '北海道', 44.1500, 143.7800, '日本第三大湖與最大汽水湖，鄂霍次克海扇貝產地與紅珊瑚草群落。', '日本第3位の面積・最大の汽水湖、オホーツク海の絶景夕陽。', 'Japan\'s 3rd-largest lake along the Okhotsk coast.'],
    ['白金青池', '白金青い池', 'Shirogane Blue Pond', '北海道', 43.4934, 142.6140, '美瑛夢幻鈷藍色池水映照白樺枯木，四季皆成攝影聖地。', '美瑛の神秘的なコバルトブルーの池と立ち枯れのカラマツ。', 'Surreal cobalt-blue pond surrounded by silver birches in Biei, Hokkaido.'],
    ['藏王御釜', '蔵王の御釜', 'Zao Okama Crater Lake', '宮城県', 38.1355, 140.4494, '隨日照變幻翠綠至深藍的「五色沼」火山口湖，藏王連峰地標。', '太陽光で色が変わる「五色沼」と呼ばれる火口湖。', 'Emerald volcanic crater lake atop the Zao mountain range.'],
    ['五色沼（裏磐梯）', '五色沼湖沼群', 'Goshikinuma Ponds', '福島県', 37.6517, 140.0886, '磐梯山噴發造就的數十座礦物彩池，毘沙門沼最負盛名。', '磐梯山噴火で誕生した多彩な湖沼群、自然探勝路が人気。', 'Cluster of vibrant volcanic mineral ponds in Bandai-Asahi National Park.'],
  ],
  sakura_sites: [
    ['弘前公園', '弘前公園', 'Hirosaki Park', '青森県', 40.6075, 140.4640, '日本三大賞櫻名所，2600棵櫻花與花筏護城河（4月下旬）。', '日本三大桜名所、約2600本の桜と満開後の花筏（4月下旬）。', 'One of Japan\'s top 3 sakura spots with 2,600 trees and petal-filled moats.'],
    ['吉野山', '吉野山', 'Mount Yoshino', '奈良県', 34.3568, 135.8705, '世界遺產「一目千本」，3萬株山櫻由下千本至奧千本依次綻放。', '世界遺産。約3万本のシロヤマザクラが山全体を染め上げる名勝。', 'UNESCO mountain blanketed by 30,000 cherry trees blooming in tiers.'],
    ['高遠城址公園', '高遠城址公園', 'Takato Castle Site Park', '長野県', 35.8331, 138.0626, '天下第一櫻，約1500株固有品種「高遠小彼岸櫻」映襯阿爾卑斯雪山。', '「天下第一の桜」、約1500本のタカトオコヒガンザクラ。', '1,500 pink Takato Kohigan cherry trees framed by snowy Alps peaks.'],
    ['目黑川櫻並木', '目黒川桜並木', 'Meguro River Sakura', '東京都', 35.6443, 139.6993, '約800株染井吉野櫻沿3.8公里河岸交織櫻花隧道與夜櫻點燈。', '約3.8kmにわたり約800本の桜が咲き誇る都内屈指の花見名所。', '800 cherry trees arching 3.8 km along Tokyo\'s Meguro River.'],
    ['千鳥之淵綠道', '千鳥ヶ淵緑道', 'Chidorigafuchi Moat', '東京都', 35.6914, 139.7495, '皇居護城河700公尺櫻花步道，泛舟花影間為東京最經典春景。', '皇居お堀沿い700mの桜並木、ボートからの眺めと夜桜ライトアップ。', 'Imperial Palace moat lined with cherry blossoms and rental rowboats.'],
    ['上野恩賜公園', '上野恩賜公園', 'Ueno Park', '東京都', 35.7140, 139.7741, '江戶時代以來東京最具代表性賞櫻公園，800株櫻花夾道盛放。', '江戸時代からの花見名所、さくら通りに約800本の桜。', 'Tokyo\'s classic hanami park with 800 cherry trees along Sakura-dori.'],
    ['哲學之道', '哲学の道', 'Philosopher\'s Path', '京都府', 35.0268, 135.7955, '銀閣寺至若王子橋2公里疏水道兩旁約400株關雪櫻浪漫飄落。', '銀閣寺から南禅寺へ続く約2kmの疎水沿いの関雪桜並木。', 'Scenic Kyoto canal path lined with 400 cherry trees.'],
    ['醍醐寺', '醍醐寺', 'Daigo-ji Temple', '京都府', 34.9510, 135.8195, '世界遺產，豐臣秀吉「醍醐花見」發祥地，巨大枝垂櫻令人屏息。', '世界遺産。豊臣秀吉「醍醐の花見」ゆかりの枝垂れ桜の名所。', 'UNESCO temple famed for weeping cherries and Hideyoshi\'s grand hanami.'],
    ['新倉山淺間公園', '新倉山浅間公園', 'Arakurayama Sengen Park', '山梨県', 35.5013, 138.8012, '忠靈塔（五重塔）、650株櫻花與富士山三合一絕世取景地。', '五重塔（忠霊塔）・650本の桜・富士山が一枚に収まる世界的絶景。', 'World-famous view uniting Chureito Pagoda, cherry blossoms, and Mt. Fuji.'],
    ['大阪造幣局櫻花通道', '造幣局 桜の通り抜け', 'Osaka Mint Sakura Passage', '大阪府', 34.6964, 135.5214, '春季限定一週開放，約140種珍稀八重櫻綿延560公尺。', '春の一週間限定公開、約140品種の八重桜が並ぶ560mの並木道。', 'Week-long spring tunnel of 140 rare late-blooming double cherry varieties.'],
    ['白石川堤一目千本櫻', '白石川堤一目千本桜', 'Shiroishi River Hitome Senbonzakura', '宮城県', 38.0537, 140.7426, '8公里河堤1200株櫻花與殘雪藏王連峰同框，東北代表春景。', '蔵王連峰を背景に約8km・1200本の桜並木が続く絶景。', '1,200 cherry trees stretching 8 km with snowy Mt. Zao behind.'],
    ['角館武家屋敷與檜木內川', '角館武家屋敷・桧木内川堤', 'Kakunodate Samurai District', '秋田県', 39.6001, 140.5612, '黑板牆武家屋敷垂櫻與2公里國指定名勝檜木內川櫻並木。', '黒板塀に映えるシダレザクラと2kmの桧木内川桜並木。', 'Weeping cherries over black samurai fences and 2 km riverside blossoms.'],
    ['三春瀧櫻', '三春滝桜', 'Miharu Takizakura', '福島県', 37.4077, 140.4998, '樹齡超過千年紅枝垂櫻，日本三大巨櫻與國家天然紀念物。', '推定樹齢1000年超のベニシダレザクラ、日本三大桜の一つ。', '1,000-year-old weeping cherry tree, one of Japan\'s Three Great Cherries.'],
    ['五稜郭公園', '五稜郭公園', 'Goryokaku Park', '北海道', 41.7969, 140.7570, '約1500株染井吉野櫻將星形要塞染成粉紅五角星（5月上旬）。', '約1500本の桜が星形要塞をピンクに彩る北海道随一の名所。', '1,500 cherry trees turning Hakodate\'s star fort pink in early May.'],
    ['河津櫻並木', '河津桜並木', 'Kawazu Sakura', '静岡県', 34.7495, 138.9950, '2月上旬至3月上旬日本本州最早綻放的濃粉河津櫻與油菜花。', '2月上旬から咲く早咲きの濃いピンク色の河津桜と菜の花。', 'Early-blooming deep-pink cherry trees flowering along Kawazu River in Feb.'],
    ['高田城址公園', '高田城址公園', 'Takada Castle Site Park', '新潟県', 37.1095, 138.2557, '4000株櫻花與三千盞雪洞燈籠，入選日本三大夜櫻。', '約4000本の桜とぼんぼりが織りなす日本三大夜桜の名所。', '4,000 cherry trees illuminated as one of Japan\'s Top 3 Night Sakura spots.'],
    ['名護城公園', '名護城公園', 'Nago Castle Park', '沖縄県', 26.5931, 127.9882, '1月下旬全台日最早開花的2萬株緋寒櫻（寒緋櫻）。', '1月下旬に日本一早く開花する約2万本のカンヒザクラ。', 'Japan\'s earliest cherry blossom festival with 20,000 deep-pink trees in Jan.'],
    ['千光寺公園', '千光寺公園', 'Senkoji Park', '広島県', 34.4106, 133.1992, '尾道山丘1500株櫻花俯瞰瀨戶內海島嶼與尾道水道。', '尾道水道と瀬戸内の島々を見下ろす約1500本の桜の名所。', '1,500 cherry trees overlooking Onomichi Channel and the Seto Inland Sea.'],
    ['舞鶴公園（福岡城）', '舞鶴公園（福岡城跡）', 'Maizuru Park', '福岡県', 33.5844, 130.3831, '千年歷史石垣與約1000株櫻花夜櫻光影祭，九州人氣賞櫻點。', '福岡城跡の石垣と約1000本の桜がライトアップされる名所。', '1,000 cherry trees framing Fukuoka Castle ruins.'],
    ['兼六園櫻花', '兼六園', 'Kenroku-en Sakura', '石川県', 36.5621, 136.6627, '日本三名園之一，超過400株兼六園菊櫻等品種春季免費開放。', '日本三名園。約420本の桜と名木・兼六園菊桜が咲き誇る。', '420 cherry trees blooming in one of Japan\'s Three Great Gardens.'],
  ],
  foliage_sites: [
    ['奧入瀨溪流', '奥入瀬渓流', 'Oirase Gorge', '青森県', 40.5378, 140.9469, '14公里清流瀑布步道被金黃山毛櫸與楓紅包覆（10月下旬）。', '14kmの渓流と滝をブナやカエデの錦秋が彩る東北随一の名勝。', '14 km wooded stream and waterfalls blazing with golden beech foliage.'],
    ['大雪山旭岳', '大雪山 旭岳', 'Mt. Asahidake (Daisetsuzan)', '北海道', 43.6633, 142.8542, '9月中旬全日本最早染紅的「日本第一紅葉」，纜車直達姿見池。', '9月中旬に日本で最も早く始まる紅葉、ロープウェイで姿見の池へ。', 'Japan\'s earliest autumn foliage (mid-Sept) atop Hokkaido\'s highest peak.'],
    ['日光伊呂波坂與華嚴瀑布', '日光 いろは坂・華厳の滝', 'Nikko Irohazaka & Kegon Falls', '栃木県', 36.7380, 139.5019, '48道髮夾彎盤山公路滿山紅黃層次與97公尺名瀑。', '48のカーブを彩る紅葉と落差97mの華厳の滝。', '48 hairpin bends through fiery crimson foliage leading to Kegon Falls.'],
    ['東福寺（通天橋）', '東福寺 通天橋', 'Tofuku-ji Tsutenkyo Bridge', '京都府', 34.9762, 135.7737, '京都最具代表性紅葉海，2000株通天楓填滿洗玉澗溪谷。', '約2000本のカエデが渓谷を埋め尽くす京都屈指の紅葉名所。', '2,000 maples carpeting the valley beneath Kyoto\'s iconic Tsutenkyo Bridge.'],
    ['嵐山渡月橋', '嵐山 渡月橋', 'Arashiyama Togetsukyo', '京都府', 35.0129, 135.6777, '桂川倒映滿山錦繡與嵯峨野小火車穿行保津峽秋色。', '錦秋に染まる嵐山と渡月橋、嵯峨野トロッコ列車の絶景。', 'Iconic Kyoto river bridge framed by crimson autumn mountainsides.'],
    ['永觀堂（禪林寺）', '永観堂（禅林寺）', 'Eikando Temple', '京都府', 35.0145, 135.7955, '古來有「紅葉永觀堂」美譽，3000株紅楓與放生池夜楓極致絕美。', '「もみじの永観堂」と称される約3000本の紅葉と夜間拝観。', '3,000 maples reflected in illuminated ponds, famed since Heian times.'],
    ['香嵐溪', '香嵐渓', 'Korankei Gorge', '愛知県', 35.1286, 137.3143, '巴川沿岸4000株楓樹與朱紅待月橋，東海地方第一賞楓聖地。', '巴川沿いに約4000本のモミジが色づく東海随一の紅葉名所。', '4,000 maples arching over Tomoe River, Tokai\'s top autumn spot.'],
    ['河口湖楓葉迴廊', '河口湖 もみじ回廊', 'Kawaguchiko Maple Corridor', '山梨県', 35.5245, 138.7652, '60株百年巨楓構成火紅隧道，與雪冠富士山交輝（11月中）。', '60本の古木モミジがトンネルを作る富士紅葉まつりの主会場。', 'Tunnel of 60 giant maples paired with snow-capped Mount Fuji.'],
    ['明治神宮外苑銀杏並木', '明治神宮外苑 イチョウ並木', 'Meiji Jingu Gaien Ginkgo Avenue', '東京都', 35.6736, 139.7212, '146棵高大銀杏形成300公尺金黃大道，東京深秋最迷人街景。', '146本のイチョウが黄金色に輝く300mの並木道。', '300m golden boulevard of 146 manicured ginkgo trees in central Tokyo.'],
    ['鳴子峽', '鳴子峡', 'Naruko Gorge', '宮城県', 38.7327, 140.6928, '深100公尺大峽谷與大深澤橋、陸羽東線列車穿越滿谷楓紅。', '深さ100mのV字渓谷と大深沢橋を彩る東北屈指の紅葉絶景。', '100m-deep Miyagi gorge spanned by an arch bridge amidst fiery foliage.'],
    ['寒霞溪', '寒霞渓', 'Kankakei Gorge', '香川県', 34.5133, 134.3005, '日本三大溪谷之一，搭小豆島纜車俯瞰奇岩紅葉與瀨戶內海。', '日本三大渓谷美の一つ、ロープウェイから瀬戸内海と紅葉を一望。', 'Dramatic Shodoshima island gorge viewed by aerial ropeway.'],
    ['高尾山', '高尾山', 'Mount Takao', '東京都', 35.6251, 139.2437, '米其林三星近郊名山，距離新宿1小時即可欣賞滿山紅楓與富士山。', '都心から1時間、ケーブルカーと薬王院参道を包む紅葉。', 'Michelin 3-star Tokyo mountain glowing red in November.'],
    ['宮島紅葉谷公園', '宮島 紅葉谷公園', 'Miyajima Momijidani Park', '広島県', 34.2940, 132.3266, '彌山山腳700株紅楓與悠閒鹿群、朱紅橋構成詩意畫卷。', '弥山麓に約700本のモミジが色づく世界遺産の紅葉名所。', '700 maples and roaming deer at the foot of Mt. Misen on Miyajima.'],
    ['耶馬溪（一目八景）', '耶馬渓（一目八景）', 'Yabakei Gorge', '大分県', 33.4397, 131.1190, '新日本三景，奇峰峭壁與錦秋紅葉一眼盡收八大奇岩絕景。', '新日本三景、奇岩秀峰を彩る九州を代表する紅葉名所。', 'Dramatic volcanic spires cloaked in crimson autumn leaves in Oita.'],
    ['上高地', '上高地', 'Kamikochi', '長野県', 36.2483, 137.6378, '梓川清流、河童橋、金黃落葉松與穗高連峰初雪（10月中下旬）。', '穂高連峰の初冠雪と黄金色のカラマツ林が映える山岳リゾート。', 'Golden larch forests under snow-dusted Hotaka peaks in the Northern Alps.'],
    ['祖谷溪', '祖谷渓', 'Iya Valley', '徳島県', 33.8752, 133.8355, '四國秘境深谷與蔓橋（かずら橋），深秋漫山楓紅如畫。', '日本三大秘境、かずら橋とV字渓谷を染め上げる紅葉。', 'Remote Shikoku gorge famous for vine bridges and vibrant autumn slopes.'],
    ['定山溪（豐平峽水庫）', '定山渓・豊平峡ダム', 'Jozankei & Hoheikyo Dam', '北海道', 42.9175, 141.1583, '札幌近郊溫泉峽谷與壯闊水庫洩洪配滿山秋色（10月中）。', '札幌の奥座敷、豊平峡ダムの放水と錦秋の大パノラマ。', 'Sapporo\'s hot-spring gorge and dam surrounded by vivid autumn cliffs.'],
    ['箕面大瀑布', '箕面大滝', 'Minoh Falls', '大阪府', 34.8537, 135.4720, '大阪近郊落差33公尺名瀑與紅楓步道，特產炸楓葉（もみじ天ぷら）。', '大阪近郊の落差33mの名瀑と紅葉の渓谷遊歩道。', '33m Osaka waterfall framed by vibrant maples along an easy valley trail.'],
  ],
  amusement: [
    ['東京迪士尼樂園', '東京ディズニーランド', 'Tokyo Disneyland', '千葉県', 35.6329, 139.8804, '亞洲首座迪士尼主題樂園，七大主題園區與夢幻花車巡遊。', 'アジア初のディズニーテーマパーク、7つのテーマランド。', 'Asia\'s first Disney park with seven iconic themed lands.'],
    ['東京迪士尼海洋', '東京ディズニーシー', 'Tokyo DisneySea', '千葉県', 35.6267, 139.8851, '全球唯一海洋主題迪士尼樂園，2024年全新「夢幻泉鄉」盛大開幕。', '世界で唯一の海をテーマにしたディズニーパーク、ファンタジースプリングス。', 'World\'s only nautical Disney park, expanded with Fantasy Springs.'],
    ['日本環球影城 (USJ)', 'ユニバーサル・スタジオ・ジャパン', 'Universal Studios Japan', '大阪府', 34.6654, 135.4323, '超級任天堂世界、咚奇剛國度與哈利波特魔法世界，大阪必訪！', 'スーパー・ニンテンドー・ワールドやハリポタエリアを擁する大人気パーク。', 'Osaka mega-park with Super Nintendo World & Wizarding World.'],
    ['富士急樂園', '富士急ハイランド', 'Fuji-Q Highland', '山梨県', 35.4870, 138.7805, '富士山腳下世界級雲霄飛車聖地（FUJIYAMA、ええじゃないか、高飛車）。', '富士山麓の絶叫マシンの聖地（FUJIYAMA・高飛車・戦慄迷宮）。', 'Thrill-ride capital at the base of Mt. Fuji with record coasters.'],
    ['吉卜力公園', 'ジブリパーク', 'Ghibli Park', '愛知県', 35.1764, 137.0886, '愛・地球博紀念公園內五大吉卜力世界園區（魔女之谷、大倉庫等）。', '愛・地球博記念公園内に広がるスタジオジブリの世界（全5エリア）。', 'Immersive Studio Ghibli realms in Nagakute, Aichi.'],
    ['沖繩美麗海水族館', '沖縄美ら海水族館', 'Okinawa Churaumi Aquarium', '沖縄県', 26.6943, 127.8780, '巨大黑潮之海水槽近距離觀賞鯨鯊與鬼蝠魟悠游。', '巨大水槽「黒潮の海」でジンベエザメやマンタが舞う世界屈指の水族館。', 'World-class Okinawa aquarium famed for its giant whale shark tank.'],
    ['大阪海遊館', '海遊館', 'Osaka Aquarium Kaiyukan', '大阪府', 34.6545, 135.4290, '環太平洋火山帶主題巨大水族館，8層螺旋水槽觀賞鯨鯊。', '環太平洋の海を再現する世界最大級の都市型水族館。', 'Pacific Rim aquarium in Osaka Bay centered on a massive whale shark tank.'],
    ['長島溫泉樂園', 'ナガシマスパーランド', 'Nagashima Spa Land', '三重県', 35.0315, 136.7313, '擁有鋼龍2000與白鯨木製混合過山車，日本遊樂設施數量冠軍。', 'スチールドラゴン2000・白鯨など日本最多級のコースターを誇る。', 'Japan\'s coaster powerhouse with Steel Dragon 2000 and Hakugei.'],
    ['豪斯登堡', 'ハウステンボス', 'Huis Ten Bosch', '長崎県', 33.0861, 129.7873, '日本面積最大歐風主題渡假城，以鬱金香花海與世界最大燈海聞名。', 'オランダの街並みを再現した日本最大のテーマパーク、光の王国。', 'Japan\'s largest theme park recreating a Dutch canal town in Nagasaki.'],
    ['日本樂高樂園', 'レゴランド・ジャパン', 'LEGOLAND Japan', '愛知県', 35.0506, 136.8439, '名古屋港親子主題樂園，超過1700萬塊積木打造的日本名勝微縮城。', '名古屋港の家族向けテーマパーク、1700万個超のブロック作品。', 'Family LEGO theme park in Nagoya with Japanese Miniland landmarks.'],
    ['華納兄弟哈利波特影城東京', 'ワーナー ブラザース スタジオツアー東京', 'Warner Bros. Studio Tour Tokyo', '東京都', 35.7448, 139.6468, '亞洲首座哈利波特幕後製片廠體驗館，重現大禮堂與斜角巷。', 'アジア初のハリー・ポッター屋内型体験施設（としまえん跡地）。', 'Asia\'s first Harry Potter studio tour walkthrough in Nerima, Tokyo.'],
    ['三麗鷗彩虹樂園', 'サンリオピューロランド', 'Sanrio Puroland', '東京都', 35.6247, 139.4292, '多摩市全室內夢幻主題樂園，Hello Kitty、大耳狗與美樂蒂見面會。', '全天候型屋内テーマパーク、ハローキティやシナモロールに会える。', 'All-indoor Tokyo theme park celebrating Hello Kitty & Sanrio characters.'],
    ['旭山動物園', '旭川市旭山動物園', 'Asahiyama Zoo', '北海道', 43.7681, 142.4800, '日本最北人氣動物園，以行動展示企鵝散步與北極熊泳池聞名。', '行動展示のパイオニア、冬のペンギンの散歩が大人気の日本最北動物園。', 'Hokkaido\'s beloved zoo famous for behavioral exhibits and penguin walks.'],
    ['橫濱八景島海島樂園', '横浜・八景島シーパラダイス', 'Yokohama Hakkeijima Sea Paradise', '神奈川県', 35.3367, 139.6458, '結合四大水族館與海上雲霄飛車的複合式海濱樂園。', '4つの水族館と海の遊園地が融合した横浜ベイエリアの複合リゾート。', 'Island resort combining four aquariums and seaside roller coasters.'],
    ['鈴鹿賽車場樂園', '鈴鹿サーキットパーク', 'Suzuka Circuit Park', '三重県', 34.8431, 136.5407, 'F1日本大獎賽主場，親子皆可親自駕駛卡丁車與摩托車的機動樂園。', 'F1日本GPの聖地、子どもも運転できるモビリティテーマパーク。', 'F1 Japanese GP circuit paired with an interactive driving theme park.'],
    ['那須高地公園', '那須ハイランドパーク', 'Nasu Highland Park', '栃木県', 37.0653, 139.9612, '北關東最大高原遊樂園，約40種設施與寵物友善遊樂體驗。', '北関東最大級の高原遊園地、8大コースターと犬連れ歓迎パーク。', 'Highland amusement park in Nasu with 40 attractions.'],
  ],
  fireworks: [
    ['長岡祭大花火大會', '長岡まつり大花火大会', 'Nagaoka Festival Grand Fireworks', '新潟県', 37.4567, 138.8325, '日本三大花火，正三尺玉與全長2公里復興祈願「鳳凰花火」震撼人心（8/2–3）。', '日本三大花火大会。正三尺玉と全長2kmの「フェニックス」が圧巻（8/2・3）。', 'One of Japan\'s Top 3 Fireworks, famous for the 2km Phoenix barrage (Aug 2–3).'],
    ['大曲全國花火競技大會', '全国花火競技大会（大曲の花火）', 'Omagari National Fireworks Competition', '秋田県', 39.4552, 140.4648, '日本三大花火，頂尖煙火師競技最高殿堂，含日間與夜間競技（8月最終週六）。', '日本三大花火。全国の花火師が技を競う最高峰の競技大会（8月最終土曜）。', 'Japan\'s premier fireworks competition in Akita (last Saturday of August).'],
    ['土浦全國花火競技大會', '土浦全国花火競技大会', 'Tsuchiura All Japan Fireworks', '茨城県', 36.0772, 140.1945, '日本三大花火，秋季舉辦的煙火競技盛典，速射連發星礦極具魄力（11月）。', '日本三大花火。秋空を彩るスターマインの競技大会（11月）。', 'Autumn competition in Ibaraki famed for rapid-fire starmine displays (Nov).'],
    ['隅田川花火大會', '隅田川花火大会', 'Sumida River Fireworks', '東京都', 35.7131, 139.8035, '源自1733年兩國川開，東京晴空塔下約2萬發煙火映照百萬觀眾（7月最終週六）。', '1733年発祥の伝統花火、スカイツリーと約2万発の競演（7月最終土曜）。', 'Tokyo\'s historic riverside fireworks (20,000 shells) beside Skytree.'],
    ['浪速淀川花火大會', 'なにわ淀川花火大会', 'Naniwa Yodogawa Fireworks', '大阪府', 34.7145, 135.4835, '大阪市民志工發起的最大規模花火盛典，水面扇形花火倒映梅田摩天樓。', '大阪最大級の水上花火大会、梅田のビル群を背景に大迫力の演出。', 'Osaka\'s largest summer fireworks over the Yodo River near Umeda.'],
    ['琵琶湖大花火大會', 'びわ湖大花火大会', 'Biwako Great Fireworks', '滋賀県', 35.0132, 135.8698, '大津港湖面施放約1萬發水上花火與尺玉，倒映日本第一大湖（8月）。', '大津港沖から約1万発、琵琶湖の湖面を彩る関西屈指の花火大会。', '10,000 fireworks reflecting across southern Lake Biwa in Otsu.'],
    ['諏訪湖祭湖上花火大會', '諏訪湖祭湖上花火大会', 'Lake Suwa Fireworks', '長野県', 36.0504, 138.1068, '四面環山回音震撼，水上星礦與全長2公里尼亞加拉瀑布花火（8/15）。', '山々に反響する轟音と水上スターマイン・水上ナイアガラ（8/15）。', 'Resounding lakeside fireworks in Nagano on August 15.'],
    ['熱海海上花火大會', '熱海海上花火大会', 'Atami Marine Fireworks', '静岡県', 35.0956, 139.0772, '全年四季舉辦超過10場，三面環山天然劇場音效與大空中尼亞加拉終章。', '春夏秋冬に年間10回以上開催、すり鉢状地形の迫力音響と大空中ナイアガラ。', 'Year-round seaside fireworks in a natural acoustic bay in Atami.'],
    ['關門海峽花火大會', '関門海峡花火大会', 'Kanmon Strait Fireworks', '山口県', 33.9465, 130.9585, '下關與北九州門司兩岸同步施放約1.5萬發跨縣市海峽花火（8/13）。', '下関と門司港の両岸から約1万5000発が競演（8/13）。', '15,000 shells fired simultaneously from Shimonoseki and Moji shores.'],
    ['洞爺湖長期花火大會', '洞爺湖ロングラン花火大会', 'Lake Toya Long-Run Fireworks', '北海道', 42.5648, 140.8240, '4月下旬至10月底連續半年每晚施放，溫泉旅館與遊覽船近賞。', '4月下旬〜10月末まで毎晩打ち上がる北海道最長の花火大会。', 'Nightly lakeside fireworks running six straight months in Hokkaido.'],
    ['勝毎花火大會', '勝毎花火大会', 'Kachimai Fireworks', '北海道', 42.9317, 143.2040, '北海道十勝川畔最高人氣花火，音樂、雷射與2萬發煙火同步演出（8/13）。', '十勝川河川敷で約2万発、音楽とレーザーが融合する道内最大級花火。', 'Hokkaido\'s grandest musical fireworks show in Obihiro.'],
    ['琉球海炎祭', '琉球海炎祭', 'Ryukyu Kaiensai', '沖縄県', 26.2779, 127.7313, '日本最早夏季花火（4月），沖繩宜野灣海灘1萬發煙火結合琉球樂音。', '日本で一番早い夏の大花火（4月）、沖縄の海辺で音楽と1万発。', 'Japan\'s earliest summer fireworks on Okinawa\'s Ginowan beach in April.'],
  ],
  shopping_streets: [
    ['淺草仲見世通', '浅草 仲見世通り', 'Nakamise-dori (Asakusa)', '東京都', 35.7124, 139.7965, '日本最古老商店街之一，250公尺紅柱參道林立人形燒、雷粔籹與和風老舖。', '日本最古級の商店街、雷門から宝蔵門まで約90軒の老舗が並ぶ。', 'Historic 250m temple arcade leading to Senso-ji with traditional snacks.'],
    ['心齋橋筋商店街', '心斎橋筋商店街', 'Shinsaibashi-suji', '大阪府', 34.6725, 135.5013, '大阪購物核心拱廊，全長600公尺直通難波道頓堀固力果跑跑人。', '全長約600m、大阪ミナミを代表するアーケード商店街。', 'Osaka\'s premier 600m covered shopping arcade linking to Dotonbori.'],
    ['天神橋筋商店街', '天神橋筋商店街', 'Tenjinbashisuji Shopping Street', '大阪府', 34.7040, 135.5117, '全長2.6公里日本最長商店街，橫跨1至7丁目約600家庶民美食與老舖。', '全長約2.6km日本一長い商店街、約600店舗が連なる大阪の下町。', 'Japan\'s longest shopping arcade (2.6 km) packed with 600 local shops.'],
    ['京都錦市場', '錦市場商店街', 'Nishiki Market', '京都府', 35.0050, 135.7649, '「京都的廚房」，400年歷史390公尺拱廊匯集京漬物、豆乳甜甜圈與抹茶。', '「京の台所」、約400年の歴史を誇る390mの食材商店街。', 'Kyoto\'s 400-year-old culinary arcade known as "Kyoto\'s Kitchen".'],
    ['札幌狸小路商店街', '札幌狸小路商店街', 'Tanukikoji Shopping Arcade', '北海道', 43.0568, 141.3510, '北海道最古老全天候拱廊，橫跨1至7丁目900公尺，藥妝湯咖哩伴手禮一網打盡。', '創業150年超、全蓋アーケード約900mに約200店舗が集結。', 'Hokkaido\'s historic 900m covered arcade spanning seven blocks.'],
    ['上野阿美橫丁', 'アメヤ横丁（アメ横）', 'Ameyoko Shopping Street', '東京都', 35.7099, 139.7746, 'JR山手線高架橋下熱鬧庶民市集，叫賣乾貨海鮮、零食與球鞋潮流。', 'JR高架下に約400軒がひしめく活気あふれる名物商店街。', 'Bustling open-air market beneath the JR tracks between Ueno and Okachimachi.'],
    ['名古屋大須商店街', '大須商店街', 'Osu Shopping District', '愛知県', 35.1592, 136.9029, '大須觀音周邊1200家店舖，融合古著、動漫、電器與多國街頭美食。', '約1200店舗が集まる名古屋一のカルチャー＆食べ歩き商店街。', 'Vibrant Nagoya arcade blending vintage fashion, anime, and street food.'],
    ['那霸國際通', '那覇 国際通り', 'Kokusai-dori', '沖縄県', 26.2156, 127.6845, '沖繩最繁華1.6公里「奇蹟一英里」，泡盛、紅芋塔、石垣牛與牧志公設市場。', '「奇跡の1マイル」約1.6km、沖縄土産とグルメのメインストリート。', 'Okinawa\'s lively 1.6 km main boulevard of dining, crafts, and music.'],
    ['橫濱中華街', '横浜中華街', 'Yokohama Chinatown', '神奈川県', 35.4426, 139.6456, '日本最大中華街，超過600家餐館與牌樓，小籠包、肉包與關帝廟。', '東アジア最大級の中華街、約600店舗と華やかな牌楼。', 'Japan\'s largest Chinatown with over 600 restaurants and ornate gates.'],
    ['高松丸龜町商店街', '高松中央商店街（丸亀町）', 'Takamatsu Marugamemachi', '香川県', 34.3435, 134.0499, '總長2.7公里日本最長拱廊網核心，歐風玻璃圓頂與讚岐烏冬老舖。', '総延長2.7km日本一のアーケード街、ガラスドームが象徴。', 'Part of Japan\'s longest covered arcade network in central Takamatsu.'],
    ['神戶元町商店街', '神戸元町商店街', 'Kobe Motomachi', '兵庫県', 34.6873, 135.1852, '明治開港以來150年歷史西式洋菓子老舖街，緊鄰南京町中華街。', '開港以来150年超の歴史、老舗洋菓子店と南京町に隣接。', '150-year-old Kobe shopping arcade famous for Western-style bakeries.'],
    ['廣島本通商店街', '広島本通商店街', 'Hiroshima Hondori', '広島県', 34.3935, 132.4573, '平和紀念公園東側繁華拱廊，匯集廣島燒、紅葉饅頭與潮流名店。', '平和記念公園そば、中国地方最大のアーケード商店街。', 'Chugoku\'s largest covered arcade steps from Peace Memorial Park.'],
    ['博多川端通商店街', '川端通商店街', 'Kawabata Shopping Arcade', '福岡県', 33.5936, 130.4086, '博多最古商店街，常年展示巨大裝飾山笠與名物川端善哉紅豆湯。', '博多で最も歴史ある商店街、飾り山笠と川端ぜんざいが名物。', 'Hakata\'s oldest arcade displaying a towering Yamakasa festival float.'],
    ['谷中銀座商店街', '谷中銀座商店街', 'Yanaka Ginza', '東京都', 35.7275, 139.7654, '夕陽階梯下懷舊下町貓咪老街，現炸牛肉可樂餅與古民家雜貨。', '「夕やけだんだん」下の昭和レトロな下町商店街。', 'Nostalgic old-Tokyo shopping street below Sunset Stairs.'],
    ['飛驒高山三町古街', '飛騨高山 古い町並（さんまち）', 'Takayama Sanmachi Old Town', '岐阜県', 36.1422, 137.2597, '江戶時代黑木格子商家町，飛驒牛握壽司、造酒廠杉玉與味噌老舖。', '江戸時代の城下町を留める格子戸の町並み、酒蔵と飛騨牛。', 'Preserved Edo merchant quarter lined with sake breweries and Hida beef stalls.'],
    ['倉敷美觀地區', '倉敷美観地区', 'Kurashiki Bikan Historical Quarter', '岡山県', 34.5957, 133.7713, '白壁藏屋敷與柳樹運河，林立牛仔丹寧工坊、和紙膠帶與大原美術館。', '白壁の蔵屋敷と柳並木の運河、デニム雑貨と町家カフェ。', 'Canal-side historic quarter famed for white storehouses and denim crafts.'],
  ],
  wagyu: [
    ['石垣牛', '石垣牛', 'Ishigaki Beef', '沖縄県', 24.3407, 124.1556, '沖繩八重山群島自然放牧培育的黑毛和牛，曾於九州沖繩高峰會款待各國領袖。', '八重山諸島で育つ希少ブランド和牛、沖縄サミット晩餐会採用。', 'Prized tropical island Wagyu raised on Ishigaki Island in Okinawa.'],
    ['前澤牛', '前沢牛', 'Maesawa Beef', '岩手県', 39.0480, 141.1248, '奧州前澤肥育的東北頂級和牛，「西之松阪、東之前澤」美譽。', '「西の松阪、東の前沢」と謳われる岩手県の最高級黒毛和牛。', 'Renowned Iwate Wagyu praised as the "Matsusaka of the East".'],
    ['能登牛', '能登牛', 'Noto Beef', '石川県', 37.0431, 136.9665, '年產僅約千頭的夢幻石川和牛，油酸含量極高入口即化。', '年間出荷約1000頭の希少な石川ブランド和牛、オレイン酸豊富。', 'Rare Ishikawa Wagyu prized for exceptionally high oleic acid tenderness.'],
    ['常陸牛', '常陸牛', 'Hitachi Beef', '茨城県', 36.3659, 140.4712, '茨城精選A4/A5等級黑毛和牛，細緻霜降與濃郁肉香。', '茨城県が誇る厳選A4・A5ランク黒毛和牛。', 'Select Grade A4–A5 Wagyu produced in Ibaraki Prefecture.'],
    ['豐後牛（大分和牛）', 'おおいた和牛（豊後牛）', 'Oita Bungo Wagyu', '大分県', 33.2382, 131.6126, '曾獲全國和牛能力共進會內閣總理大臣賞的大分百年血統和牛。', '百年以上の歴史と全国和牛共進会受賞歴を誇る大分ブランド。', 'Historic Oita Wagyu lineage celebrated for fine marbling.'],
    ['讚岐橄欖牛', 'オリーブ牛', 'Sanuki Olive Wagyu', '香川県', 34.4820, 134.2360, '以小豆島橄欖果渣飼養的香川稀有黑毛和牛，脂香清爽不膩。', '小豆島産オリーブ飼料で育つ香川の希少ブランド和牛。', 'Ultra-rare Kagawa Wagyu finished on Shodoshima olive lees.'],
    ['若狹牛', '若狭牛', 'Wakasa Beef', '福井県', 35.4958, 135.7463, '福井縣嚴選黑毛和牛，四季溫潤氣候孕育甘甜柔嫩肉質。', '福井県最高級ブランド和牛、とろける食感と甘みが特徴。', 'Fukui\'s flagship marbled black Wagyu.'],
    ['熊野牛', '熊野牛', 'Kumano Beef', '和歌山県', 33.7294, 135.3775, '和歌山紀南山林清水育成的老字號品牌和牛，紅肉濃醇脂甜。', '紀州和歌山が誇るブランド黒毛和牛、きめ細かな肉質。', 'Wakayama heritage Wagyu raised in the Kumano mountain region.'],
    ['白老牛', '白老牛', 'Shiraoi Beef', '北海道', 42.5489, 141.3519, '北海道白老町飼育黑毛和牛，2008洞爺湖G8峰會晚宴指定牛肉。', '北海道白老町のブランド黒毛和牛、洞爺湖サミット採用。', 'Hokkaido\'s premier Wagyu served at the 2008 G8 Summit.'],
    ['伊賀牛', '伊賀牛', 'Iga Beef', '三重県', 34.7691, 136.1292, '忍者故鄉三重伊賀盆地出品，八成於當地消費的幻之和牛。', '忍者の里・伊賀盆地で育つ地元消費8割の「幻の和牛」。', 'Locally prized Mie Wagyu rarely distributed outside Iga Basin.'],
  ],
  sake: [
    ['獺祭（旭酒造）', '獺祭（旭酒造）', 'Dassai (Asahi Shuzo)', '山口県', 34.2225, 132.0256, '山口岩國名釀，純米大吟釀「磨之先驅」與二割三分享譽國際。', '山口県岩国市の名蔵、純米大吟醸「磨き二割三分」で世界的人気。', 'World-famous Yamaguchi brewery dedicated exclusively to Junmai Daiginjo.'],
    ['十四代（高木酒造）', '十四代（高木酒造）', 'Juyondai (Takagi Shuzo)', '山形県', 38.4851, 140.3765, '山形村山市夢幻銘酒，革新日本芳醇甘口吟釀酒風潮。', '山形県村山市の幻の銘酒、芳醇旨口ブームの立役者。', 'Legendary ultra-rare Yamagata sake that redefined modern ginjo aroma.'],
    ['新政（新政酒造）', '新政（新政酒造）', 'Aramasa Shuzo', '秋田県', 39.7145, 140.1112, '協會6號酵母發祥藏，堅持秋田產米與木桶生酛釀造（No.6、Colors）。', 'きょうかい6号酵母発祥蔵、秋田県産米・生酛木桶仕込み。', 'Akita pioneer brewery, birthplace of Yeast No. 6, crafting crisp No.6 sake.'],
    ['而今（木屋正酒造）', '而今（木屋正酒造）', 'Jikon (Kiyasho Shuzo)', '三重県', 34.6214, 136.0906, '三重名張百年藏，華麗果香與鮮爽酸度完美平衡的頂級人氣銘酒。', '三重県名張市の人気蔵、華やかな香りと透明感ある旨み。', 'Highly sought-after Mie sake praised for juicy balance and clarity.'],
    ['久保田（朝日酒造）', '久保田（朝日酒造）', 'Kubota (Asahi Shuzo)', '新潟県', 37.4191, 138.7586, '新潟長岡「淡麗辛口」經典代表，萬壽・千壽・百壽家喻戶曉。', '新潟・長岡の淡麗辛口を代表する名蔵「久保田 萬寿」。', 'Classic Niigata brewery defining crisp, clean tanrei-karakuchi sake.'],
    ['八海山（八海釀造）', '八海山（八海醸造）', 'Hakkaisan Brewery', '新潟県', 37.1369, 138.9475, '魚沼之里雪室貯藏與雷電樣名水釀製，純淨滑順的新潟名酒。', '魚沼の里・雪室熟成と雷電様の清水で醸す新潟の名酒。', 'Uonuma brewery famous for snow-cellar aged crisp Niigata sake.'],
    ['黑龍（黑龍酒造）', '黒龍（黒龍酒造）', 'Kokuryu Shuzo', '福井県', 36.0987, 136.3292, '九頭龍川伏流水釀製，日本吟釀酒市售先驅「石田屋」「二左衛門」。', '九頭竜川の伏流水、日本初の市販大吟醸を手掛けた福井の名門。', 'Fukui benchmark brewery known for ultra-refined ginjo craftsmanship.'],
    ['田酒（西田酒造店）', '田酒（西田酒造店）', 'Denshu (Nishida Shuzo)', '青森県', 40.8617, 140.6656, '青森純米酒代表，堅持「回歸稻田原點」不添加釀造酒精。', '青森県産米「華吹雪」で醸す純米酒の名門。', 'Aomori flagship Junmai sake brewed purely from rice, water, and koji.'],
    ['飛露喜（廣木酒造本店）', '飛露喜（廣木酒造本店）', 'Hiroki Shuzo', '福島県', 37.5540, 139.8226, '福島會津坂下名藏，無濾過生原酒風潮開創者。', '会津坂下の名蔵、無濾過生原酒ブームの火付け役。', 'Aizu brewery that sparked Japan\'s unfiltered unpasteurized sake boom.'],
    ['鍋島（富久千代酒造）', '鍋島（富久千代酒造）', 'Nabeshima (Fukuchiyo)', '佐賀県', 33.1055, 130.1066, '佐賀鹿島肥前濱宿名藏，曾奪IWC世界清酒總冠軍「Champion Sake」。', '佐賀・肥前浜宿の名蔵、IWCチャンピオンサケ受賞歴。', 'IWC Champion Sake brewery in Saga\'s historic Hizen Hamashuku town.'],
    ['伏見清酒鄉（月桂冠・松竹梅）', '伏見酒蔵群（月桂冠大倉記念館）', 'Fushimi Sake District', '京都府', 34.9309, 135.7598, '京都伏見名水「御香水」孕育40餘座酒藏與運河十石舟。', '名水「御香水」が育む京都・伏見の酒蔵群と十石舟。', 'Historic Kyoto sake district blessed with soft underground springs.'],
    ['灘五鄉（白鶴・菊正宗）', '灘五郷（白鶴・菊正宗酒造記念館）', 'Nada Gogo Sake District', '兵庫県', 34.7069, 135.2660, '日本最大清酒產地，以六甲山硬水「宮水」釀就剛勁「男酒」。', '日本一の酒処、六甲の硬水「宮水」が醸すキレある男酒。', 'Japan\'s top sake-producing belt between Kobe and Nishinomiya.'],
    ['西條酒藏通（賀茂鶴）', '西条酒蔵通り（賀茂鶴酒造）', 'Saijo Sake Brewery Street', '広島県', 34.4265, 132.7438, '廣島東廣島紅磚煙囪酒藏街，軟水釀造法發源地與美酒鍋名物。', '赤レンガ煙突が並ぶ日本三大酒処、軟水醸造発祥の地。', 'Iconic red-brick chimney brewery street in Higashi-Hiroshima.'],
    ['伯樂星（新澤釀造店）', '伯楽星（新澤醸造店）', 'Hakurakusei (Niizawa)', '宮城県', 38.5734, 140.9163, '「究極佐餐酒」代表，曾入選JAL頭等艙與世界第一清酒藏評選。', '「究極の食中酒」を掲げる宮城の名蔵、残響・伯楽星。', 'Miyagi brewery crafting ultra-clean food-pairing sake.'],
    ['醉鯨（醉鯨酒造）', '酔鯨（酔鯨酒造）', 'Suigei Brewing', '高知県', 33.4956, 133.5419, '土佐淡麗辛口代表，完美搭配高知炙烤鰹魚的爽快酸度。', '鰹のたたきと相性抜群の高知・土佐淡麗辛口の名酒。', 'Tosa brewery known for crisp, high-acid sake ideal with seared bonito.'],
    ['真澄（宮坂釀造）', '真澄（宮坂醸造）', 'Masumi (Miyasaka Brewing)', '長野県', 36.0402, 138.1173, '日本最普及「協會7號酵母」發祥地，諏訪五藏巡禮首站。', '全国で愛される「きょうかい7号酵母」発祥の諏訪の名蔵。', 'Suwa brewery, birthplace of Japan\'s famed Association No. 7 yeast.'],
    ['鳳凰美田（小林酒造）', '鳳凰美田（小林酒造）', 'Hououbiden (Kobayashi)', '栃木県', 36.2564, 139.7540, '栃木小山名釀，以麝香葡萄般馥郁吟釀果香深受海內外歡迎。', 'マスカットのような華やかな吟醸香で人気の栃木銘酒。', 'Tochigi sake famed for lush Muscat-like ginjo aromatics.'],
    ['七賢（山梨銘釀）', '七賢（山梨銘醸）', 'Shichiken (Yamanashi Meijo)', '山梨県', 35.8168, 138.3324, '南阿爾卑斯甲斐駒岳白州名水釀製，氣泡清酒先驅與古蹟行在所。', '白州の名水で醸すスパークリング日本酒の先駆蔵。', 'Brewed with Mt. Kaikomagatake snowmelt; pioneer of sparkling sake.'],
  ],
  fruits: [
    ['夕張哈密瓜', '夕張メロン', 'Yubari King Melon', '北海道', 43.0567, 141.9739, '北海道夕張特產橘肉頂級哈密瓜，香氣濃郁多汁，拍賣曾創天價。', '芳醇な香りととろける赤肉が自慢の北海道・夕張ブランドメロン。', 'World-famous sweet orange-flesh Hokkaido melon from Yubari.'],
    ['青森蘋果（富士・王林）', '青森りんご（ふじ・王林）', 'Aomori Apples', '青森県', 40.6031, 140.4640, '產量佔全日本六成以上，弘前蘋果公園可採摘超過80品種。', '生産量日本一、弘前市りんご公園では80種以上を栽培。', 'Japan\'s apple capital centered on Hirosaki, producing over 60% of national output.'],
    ['山形佐藤錦櫻桃', '山形さくらんぼ（佐藤錦）', 'Yamagata Sato Nishiki Cherries', '山形県', 38.4310, 140.3910, '東根市發祥「果樹園紅寶石」，6月產季甜酸完美平衡。', '東根市発祥「果樹園の宝石」、6月が旬の最高級さくらんぼ。', 'Jewel-like red cherries grown in Higashine, Yamagata every June.'],
    ['福島曉水蜜桃', '福島あかつき桃', 'Fukushima Akatsuki Peaches', '福島県', 37.7608, 140.4747, '「果物王國」福島盆地代表品種，果肉緻密多汁甜度極高。', 'フルーツ王国・福島を代表する緻密で甘いブランド桃。', 'Dense, honey-sweet summer peaches from Fukushima\'s Fruit Line.'],
    ['栃木とちあいか／とちおとめ草莓', '栃木いちご（とちあいか・とちおとめ）', 'Tochigi Strawberries', '栃木県', 36.4404, 140.0130, '連續半世紀日本草莓產量冠軍，「草莓王國」冬季採果聖地。', '生産量日本一の「いちご王国」栃木が誇るブランド苺。', 'Japan\'s No. 1 strawberry prefecture for over 50 consecutive years.'],
    ['山梨白桃與陽光玫瑰葡萄', '山梨の桃・シャインマスカット', 'Yamanashi Peaches & Shine Muscat', '山梨県', 35.6500, 138.6800, '勝沼葡萄鄉與笛吹桃源鄉，全日本桃與葡萄產量雙料冠軍。', '桃・ぶどう生産量日本一、勝沼のワイナリーと果樹園。', 'Japan\'s top producer of both peaches and Shine Muscat grapes.'],
    ['靜岡皇冠哈密瓜', '静岡クラウンメロン', 'Shizuoka Crown Melon', '静岡県', 34.7485, 137.9255, '袋井溫室「一木一果」匠心栽培，日本最高級網紋綠肉哈密瓜。', '袋井・磐田で「一木一果」栽培される最高級マスクメロン。', 'One-melon-per-vine luxury musk melons cultivated in Fukuroi.'],
    ['和歌山有田蜜柑', '和歌山 有田みかん', 'Wakayama Arida Mikan', '和歌山県', 34.0830, 135.1260, '400年歷史段段梯田日照充足，皮薄多汁全日本蜜柑產量第一。', '400年以上の歴史、生産量日本一の甘くて皮の薄い有田みかん。', 'Japan\'s leading mandarin orange grown on sunny terraced hillsides.'],
    ['岡山清水白桃與晴王', '岡山 清水白桃・晴王マスカット', 'Okayama White Peaches & Muscat', '岡山県', 34.6618, 133.9344, '「晴天之國」果物王國，潔白香甜清水白桃與岡山瑪斯卡特。', '「晴れの国」岡山が誇る白桃の女王・清水白桃とマスカット。', 'Delicate creamy-white peaches and emerald grapes from "Sunny Okayama".'],
    ['愛媛紅瑪丹娜與柑橘王國', '愛媛 紅まどんな・せとか', 'Ehime Beni Madonna Citrus', '愛媛県', 33.8392, 132.7657, '果凍般細嫩入口即化的高級柑橘「紅瑪丹娜」與40種柑橘。', 'ゼリーのような食感の高級柑橘「紅まどんな」と柑橘王国。', 'Jelly-textured luxury citrus from Japan\'s Citrus Kingdom.'],
    ['福岡甘王草莓 (あまおう)', '福岡 あまおう苺', 'Fukuoka Amaou Strawberries', '福岡県', 33.2494, 130.5050, '紅、圓、大、美味四字頭簡稱，日本最具國際知名度精品草莓。', 'あかい・まるい・おおきい・うまいの頭文字を持つ博多の苺の王様。', 'Large, glossy ruby strawberries prized across Japan and Asia.'],
    ['宮崎太陽之蛋芒果', '宮崎マンゴー（太陽のタマゴ）', 'Miyazaki Taiyo no Tamago Mango', '宮崎県', 31.9111, 131.4239, '自然熟成落網採收，糖度15度以上、重350g以上的頂級完熟芒果。', '樹上完熟・糖度15度以上の厳選ブランド完熟マンゴー。', 'Tree-ripened luxury mangoes caught in nets with 15+ Brix sweetness.'],
    ['鳥取二十世紀梨', '鳥取 二十世紀梨', 'Tottori Nijisseiki Pears', '鳥取県', 35.4307, 133.8254, '爽脆多汁清甜淡綠梨王，倉吉市設有全日本唯一梨子博物館。', 'シャキシャキ食感と爽やかな甘み、倉吉に二十世紀梨記念館。', 'Crisp, juicy green Asian pears celebrated in Kurayoshi, Tottori.'],
    ['廣島瀨戶田檸檬', '瀬戸田レモン（広島レモン）', 'Setoda Lemons (Hiroshima)', '広島県', 34.3075, 133.0880, '島波海道生口島產量全日本第一，可安心連皮食用的無蠟國產檸檬。', 'しまなみ海道・生口島産、生産量日本一の香り高い国産レモン。', 'Japan\'s top lemon-producing island along the Shimanami Kaido.'],
    ['沖繩石垣島桃香鳳梨', '沖縄 石垣島ピーチパイン', 'Okinawa Ishigaki Peach Pineapple', '沖縄県', 24.4064, 124.1754, '帶有白桃般芬芳香氣、連芯皆甜美多汁的沖繩初夏名果。', '桃のような甘い香りと芯まで食べられる石垣島名産パイン。', 'Fragrant peach-scented Okinawan pineapples sweet to the core.'],
  ],
  vegetables: [
    ['京都九條蔥・賀茂茄子（京野菜）', '京野菜（九条ねぎ・賀茂なす）', 'Kyo-yasai (Kyoto Heirloom Veg)', '京都府', 35.0048, 135.7649, '千年古都傳統野菜，九條蔥甘甜柔嫩，賀茂茄子厚實入味。', '千年の都が育んだ伝統野菜、九条ねぎ・賀茂なす・聖護院かぶ。', 'Kyoto\'s centuries-old heirloom vegetables prized in kaiseki cuisine.'],
    ['金澤加賀野菜（五郎島金時）', '加賀野菜（五郎島金時・加賀れんこん）', 'Kaga Yasai (Kanazawa)', '石川県', 36.5718, 136.6566, '金澤市認證15種傳統野菜，沙丘地瓜五郎島金時與黏糯加賀蓮藕。', '金沢認定15品目の伝統野菜、ホクホクの五郎島金時と加賀れんこん。', '15 certified Kanazawa heirloom crops including sweet potatoes & lotus root.'],
    ['北海道十勝馬鈴薯與甜玉米', '北海道 じゃがいも・とうもろこし', 'Hokkaido Potatoes & Sweet Corn', '北海道', 42.9239, 143.1961, '日夜溫差造就粉糯男爵・印加覺醒馬鈴薯與可生吃白玉米。', '昼夜の寒暖差が育むインカのめざめ・ピュアホワイト。', 'Rich Tokachi potatoes and ultra-sweet white corn from Hokkaido farms.'],
    ['淡路島洋蔥', '淡路島たまねぎ', 'Awaji Island Onions', '兵庫県', 34.2940, 134.7770, '瀨戶內海風土培育出極低辛辣、糖度媲美水果的頂級甜洋蔥。', 'フルーツ並みの甘さと柔らかさを誇る淡路島ブランド玉葱。', 'Exceptionally sweet, tender onions harvested on Awaji Island.'],
    ['靜岡伊豆真山葵', '静岡 伊豆わさび', 'Izu Wasabi Terraces', '静岡県', 34.8800, 138.9260, '世界農業遺產「疊石式山葵田」，湧泉栽培的日本最高級生山葵。', '世界農業遺産・畳石式わさび田で育つ最高級の本わさび。', 'GIAHS heritage terraced spring-water wasabi farms in Izu.'],
    ['德島鳴門金時地瓜', 'なると金時', 'Naruto Kintoki Sweet Potato', '徳島県', 34.1731, 134.6090, '海砂田栽種栗子般鬆軟甘甜的金黃地瓜，和菓子與烤地瓜名品。', '海のミネラル豊富な砂地で育つ栗のように甘いブランド薩摩芋。', 'Chestnut-sweet golden sweet potatoes grown in coastal Naruto sand.'],
    ['埼玉深谷蔥', '深谷ねぎ', 'Fukaya Negi Leeks', '埼玉県', 36.1973, 139.2815, '糖度可達10–15度的雪白粗嫩名蔥，冬季壽喜燒絕配。', '冬の寒さで甘みが増す白根の長い埼玉名産ブランドねぎ。', 'Thick, winter-sweetened white leeks essential for Kanto sukiyaki.'],
    ['山形だだちゃ豆（茶豆）', '山形 だだちゃ豆', 'Yamagata Dadacha-mame', '山形県', 38.7272, 139.8266, '鶴岡限定「毛豆之王」，獨特玉米般香氣與濃郁鮮甜。', '鶴岡市特産「枝豆の王様」、独特の芳醇な香りと旨み。', 'Tsuruoka\'s famed "King of Edamame" with nutty sweet-corn aroma.'],
    ['長野野澤菜', '長野 野沢菜', 'Nozawana Greens', '長野県', 36.9225, 138.4414, '野澤溫泉村發祥日本三大漬菜，溫泉水洗漬清脆爽口。', '野沢温泉村発祥の日本三大漬菜、おやきや漬物の名産。', 'Crisp mountain leafy greens pickled in Nozawa Onsen.'],
    ['秋田三種蓴菜', '秋田 じゅんさい', 'Akita Junsai Water Shield', '秋田県', 40.0680, 140.0720, '產量佔全日本九成，搭小舟手工採摘晶瑩滑嫩的水生珍味。', '生産量日本一の三種町、小舟で一粒ずつ摘む夏の珍味。', 'Delicate gelatinous aquatic buds hand-harvested by boat in Akita.'],
    ['鹿兒島櫻島蘿蔔', '桜島大根', 'Sakurajima Giant Radish', '鹿児島県', 31.5920, 130.6000, '金氏世界紀錄最大蘿蔔，火山灰土壤培育可逾30公斤卻細緻甘甜。', 'ギネス世界記録の世界最大の大根、火山灰土壌が育む名産。', 'Guinness World Record giant radishes grown in volcanic soil.'],
    ['沖繩島苦瓜・島薤', '沖縄 ゴーヤー・島らっきょう', 'Okinawa Goya & Island Shallots', '沖縄県', 26.2124, 127.6809, '長壽島必吃維生素C寶庫苦瓜與清脆微辣島薤。', '長寿の島・沖縄の太陽を浴びたゴーヤーと島らっきょう。', 'Sun-grown bitter melon and crisp shallots central to Ryukyu cuisine.'],
  ],
  cafes: [
    ['イノダコーヒ 本店', 'イノダコーヒ 本店', 'Inoda Coffee Main Shop', '京都府', 35.0063, 135.7606, '1940年創業京都老舖喫茶，「阿拉伯珍珠」深焙咖啡配紅磚庭園。', '1940年創業の京都老舗喫茶、看板「アラビアの真珠」と京の朝食。', 'Historic 1940 Kyoto kissaten famous for Arabian Pearl coffee & breakfast.'],
    ['% Arabica 京都東山', '% Arabica Kyoto Higashiyama', 'Arabica Kyoto Higashiyama', '京都府', 34.9985, 135.7785, '八坂之塔古街上紅遍全球的精品咖啡旗艦店，純白極簡設計。', '八坂の塔の麓にある世界的人気スペシャルティコーヒー旗艦店。', 'Global specialty coffee flagship steps from Kyoto\'s Yasaka Pagoda.'],
    ['Blue Bottle Coffee 清澄白河', 'ブルーボトルコーヒー 清澄白河フラッグシップ', 'Blue Bottle Kiyosumi-Shirakawa', '東京都', 35.6774, 139.8007, '日本一號旗艦烘焙廠，帶動東京清澄白河咖啡街區風潮。', '日本1号店のロースタリー＆カフェ、東京コーヒーの聖地。', 'Blue Bottle\'s first Japan flagship roastery in Tokyo\'s coffee quarter.'],
    ['丸山珈琲 輕井澤本店', '丸山珈琲 軽井沢本店', 'Maruyama Coffee Karuizawa', '長野県', 36.3455, 138.6272, '1991年創業，日本精品咖啡先驅，森林木屋內品嚐世界冠軍級手沖。', '1991年創業、日本のスペシャルティコーヒーを牽引する森の本店。', 'Pioneering specialty roaster nestled in Karuizawa\'s woods.'],
    ['森彥（MORIHICO.）本店', '森彦 本店', 'Morihico Main Cafe', '北海道', 43.0539, 141.3204, '札幌圓山昭和古民家改造的傳奇咖啡屋，品嚐北海道深焙「森之雫」。', '札幌・円山の築70年超の古民家カフェ、名物深煎り「森の雫」。', 'Beloved Sapporo roastery inside a charming wooden heritage house.'],
    ['猿田彥珈琲 惠比壽本店', '猿田彦珈琲 恵比寿本店', 'Sarutahiko Coffee Ebisu', '東京都', 35.6476, 139.7111, '「只要一杯就能讓人幸福的咖啡店」，東京人氣自家烘焙品牌發源地。', '「たった一杯で幸せになるコーヒー屋」恵比寿発祥の名店。', 'Warm Tokyo specialty roaster born in Ebisu.'],
    ['神戶にしむら珈琲店 中山手本店', '神戸にしむら珈琲店 中山手本店', 'Kobe Nishimura\'s Coffee', '兵庫県', 34.6968, 135.1903, '1948年創業，德國半木屋洋館與名水「宮水」沖煮的老字號咖啡。', '1948年創業、宮水で淹れる神戸を代表する老舗洋館喫茶。', '1948 Kobe landmark serving coffee brewed with Nada spring water.'],
    ['丸福珈琲店 千日前本店', '丸福珈琲店 千日前本店', 'Marufuku Coffee Sennichimae', '大阪府', 34.6669, 135.5045, '1934年創業大阪昭和名店，招牌濃厚深焙咖啡與銅板現烤熱鬆餅。', '1934年創業、濃厚深煎り珈琲と銅板ホットケーキの大阪名店。', '1934 Osaka classic known for rich dark roast and copper-griddle pancakes.'],
    ['コメダ珈琲店 本店（名古屋）', 'コメダ珈琲店 本店', 'Komeda\'s Coffee Flagship', '愛知県', 35.1342, 136.9395, '名古屋「點咖啡送吐司」モーニング早餐文化發源地與招牌冰與火。', '名古屋モーニング文化の象徴「シロノワール」発祥の本店。', 'Flagship of Nagoya\'s famed morning-toast & Shiro-Noir cafe chain.'],
    ['浜辺の茶屋', '浜辺の茶屋', 'Hamabe no Chaya', '沖縄県', 26.1304, 127.7867, '沖繩南城海濱木窗咖啡屋，滿潮時海水就在窗下輕拍沙灘。', '南城市の海辺に建つ絶景木造カフェ、窓枠いっぱいの青い海。', 'Iconic oceanside wooden window cafe in southern Okinawa.'],
    ['REC COFFEE 藥院站前店', 'REC COFFEE 薬院駅前店', 'REC COFFEE Yakuin', '福岡県', 33.5819, 130.4021, '世界咖啡師大賽亞軍創辦的福岡精品咖啡旗艦店。', 'バリスタ世界大会準優勝者が手掛ける福岡発スペシャルティ店。', 'Award-winning Fukuoka specialty coffee roaster by WBC finalist.'],
    ['六曜社珈琲店', '六曜社珈琲店', 'Rokuyosha Coffee', '京都府', 35.0084, 135.7706, '1950年創業河原町昭和名喫茶，自家烘焙與現炸手作甜甜圈。', '1950年創業、自家焙煎珈琲と手作りドーナツの京都名喫茶。', '1950 Kyoto vintage coffee bar famed for house roasts and donuts.'],
    ['函館美鈴珈琲', '珈琲焙煎工房 函館美鈴', 'Hakodate Misuzu Coffee', '北海道', 41.7687, 140.7288, '1932年創業北海道最古老咖啡店，洋溢開港港町復古氣息。', '1932年創業、北海道最古の珈琲店として親しまれる名店。', 'Hokkaido\'s oldest coffee company, founded in Hakodate in 1932.'],
    ['鎌倉 ヴィヴモン・ディモンシュ', 'カフェ・ヴィヴモン・ディモンシュ', 'Cafe Vivement Dimanche', '神奈川県', 35.3204, 139.5522, '鎌倉小町通旁巴西音樂與手作布丁、精品手沖的人氣咖啡地標。', '鎌倉・小町通りの名店、ブラジル音楽と絶品プリン・ハンドドリップ。', 'Cult Kamakura cafe loved for pour-overs, bossa nova, and custard pudding.'],
  ],
  yakiniku: [
    ['敘敘苑 游玄亭 西麻布本館', '叙々苑 游玄亭 西麻布本館', 'Jojoen Yugentei Nishi-Azabu', '東京都', 35.6604, 139.7235, '日本高級燒肉代名詞，招牌壺漬牛肋與細緻和服席前服務。', '高級焼肉の代名詞、特製タレと上質な和のおもてなし。', 'Tokyo\'s flagship luxury yakiniku institution.'],
    ['よろにく (Yoroniku) 南青山', 'よろにく 南青山', 'Yoroniku Minami-Aoyama', '東京都', 35.6639, 139.7130, '東京新派和牛割烹燒肉聖殿，絲綢里肌與松露壽喜燒名聞遐邇。', '東京モダン焼肉の頂点、シルクロースとトリュフすき焼き。', 'Trailblazing Tokyo fine-dining Wagyu yakiniku salon.'],
    ['鶴橋燒肉街', '鶴橋焼肉街', 'Tsuruhashi Yakiniku Alley', '大阪府', 34.6652, 135.5300, 'JR鶴橋站出站即飄滿炭火肉香，關西最大韓國烤肉與內臟燒肉迷宮。', '駅を降りた瞬間に香る関西最大の焼肉・ホルモン激戦区。', 'Osaka\'s famous labyrinth of smoky charcoal yakiniku alleys.'],
    ['松阪 一升びん 宮町店', '一升びん 宮町店', 'Isshobin Matsusaka', '三重県', 34.5811, 136.5262, '全球罕見「迴轉松阪牛燒肉」，以實惠價品嚐A5頂級松阪牛。', '名物「回転焼肉」で極上A5松阪牛を味わえる松阪の老舗。', 'Iconic Matsusaka restaurant serving A5 Matsusaka beef on a conveyor belt.'],
    ['味藏天國（飛驒高山）', '味蔵天国', 'Ajikura Tengoku (Takayama)', '岐阜県', 36.1433, 137.2512, 'JA飛驒農協直營人氣燒肉店，產地直送極品霜降飛驒牛。', 'JAひだ直営、産地直送の極上飛騨牛を味わう高山の名店。', 'JA agricultural co-op direct Hida beef yakiniku restaurant.'],
    ['札幌 成吉思汗 だるま 本店', '成吉思汗だるま 本店', 'Jingisukan Daruma Sapporo', '北海道', 43.0539, 141.3532, '1954年創業薄野排隊傳奇，炭火鑄鐵圓鍋現烤鮮嫩成吉思汗烤羊肉。', '1954年創業すすきのの名店、七輪炭火の絶品ジンギスカン。', '1954 Susukino institution serving charcoal-grilled Hokkaido lamb.'],
    ['仙台 たんや善治郎 牛舌', 'たんや善治郎 仙台駅前本店', 'Tanya Zenjiro (Sendai)', '宮城県', 38.2610, 140.8805, '仙台名物厚切炭烤牛舌，職人手工切花、鹽漬熟成配麥飯牛尾湯。', '職人手仕込みの極厚炭火牛たん焼きとテールスープの名店。', 'Renowned Sendai specialty house for thick charcoal-grilled beef tongue.'],
    ['盛岡 ぴょんぴょん舎', 'ぴょんぴょん舎 盛岡駅前店', 'Pyonpyonsha Morioka', '岩手県', 39.7016, 141.1365, '前澤牛・短角牛炭火燒肉配彈牙盛岡冷麵的岩手飲食地標。', '盛岡冷麺と岩手産和牛焼肉の二大名物を堪能できる名店。', 'Morioka icon pairing Iwate Wagyu yakiniku with chewy Morioka reimen.'],
    ['石垣島 炭火燒肉 やまもと', '炭火焼肉 やまもと', 'Yakiniku Yamamoto (Ishigaki)', '沖縄県', 24.3397, 124.1496, '石垣島最難預約神級燒肉，必點招牌「焼きしゃぶ」薄片石垣牛。', '石垣島で予約困難な名店、名物石垣牛の焼きしゃぶは必食。', 'Ishigaki\'s hardest-to-book charcoal grill famed for Ishigaki beef yaki-shabu.'],
    ['神戶 モーリヤ 本店', '神戸ステーキ モーリヤ本店', 'Mouriya Main Shop (Kobe)', '兵庫県', 34.6921, 135.1904, '1885年創業神戶牛鐵板與燒烤老舖，嚴選但馬血統正宗神戶牛。', '明治18年創業、厳選但馬牛・神戸ビーフの老舗名店。', 'Historic 1885 Kobe institution specializing in authentic Kobe beef.'],
    ['福岡 博多燒肉 泰元', '焼肉のバクロ／泰元', 'Hakata Yakiniku Taigen', '福岡県', 33.5882, 130.3887, '牧場直營一頭買入鹿兒島黑毛和牛，博多排隊人氣燒肉。', '牧場直送・一頭買い黒毛和牛を堪能する博多の人気店。', 'Farm-direct whole-cow Kyushu Wagyu yakiniku in Fukuoka.'],
    ['鹿兒島 華蓮（JA鹿兒島直營）', '華蓮 鹿児島店', 'Karen Kagoshima', '鹿児島県', 31.5885, 130.5565, '農協直營品嚐全日本和牛奧運冠軍「鹿兒島黑牛」與黑豚。', 'JA鹿児島直営、和牛日本一の鹿児島黒牛と黒豚を堪能。', 'JA-direct dining showcasing champion Kagoshima Black Wagyu & Kurobuta.'],
  ],
  hotpot: [
    ['淺草今半 壽喜燒', '浅草今半 国際通り本店', 'Asakusa Imahan Sukiyaki', '東京都', 35.7136, 139.7918, '1895年創業東京關東風壽喜燒殿堂，秘傳割下醬汁配A5雌牛。', '明治28年創業、秘伝の割り下と厳選黒毛和牛の東京すき焼き老舗。', '1895 Asakusa landmark serving classic Kanto-style Wagyu sukiyaki.'],
    ['兩國 巴潟 相撲鍋', 'ちゃんこ巴潟', 'Chanko Tomoegata (Ryogoku)', '東京都', 35.6948, 139.7945, '前相撲部屋改造的兩國正統相撲火鍋名店，鹽味・醬油・味噌湯底俱全。', '元相撲部屋を改装した両国の本格ちゃんこ鍋名店。', 'Authentic sumo wrestler hotpot house in Tokyo\'s Ryogoku district.'],
    ['京都 南禪寺 順正 湯豆腐', '南禅寺 順正', 'Nanzenji Junsei Yudofu', '京都府', 35.0112, 135.7905, '百年庭園裡品嚐京都名水昆布湯豆腐，四季楓櫻佐鍋。', '国登録有形文化財の書院と庭園で味わう京都名物・湯豆腐。', 'Classic Kyoto simmering tofu hotpot set in a historic Nanzen-ji garden.'],
    ['博多 もつ鍋 やま中（牛腸鍋）', '博多もつ鍋 やま中', 'Hakata Motsunabe Yamanaka', '福岡県', 33.5858, 130.3977, '首創味噌湯底博多牛腸鍋老舖，濃郁蒜香韭菜與彈嫩國產牛腸。', 'みそもつ鍋発祥の博多老舗、プリプリの国産牛もつと濃厚スープ。', 'Originator of rich miso-broth Hakata beef offal hotpot.'],
    ['博多 華味鳥 水炊雞肉鍋', '博多華味鳥 中洲本店', 'Hakata Hanamidori Mizutaki', '福岡県', 33.5931, 130.4055, '九州自家飼養華味鳥慢熬乳白膠原雞湯，博多名物水炊鍋。', '濃厚なコラーゲン鶏ガラスープが絶品の博多名物・水炊き。', 'Hakata\'s milky collagen-rich chicken hotpot specialty.'],
    ['秋田 切蒲英鍋（きりたんぽ鍋）', '秋田きりたんぽ屋', 'Akita Kiritanpo Nabe', '秋田県', 39.7176, 140.1268, '炭烤新米飯棒配比內土雞高湯、牛蒡與舞菇的秋田冬季靈魂鍋。', '比内地鶏の出汁に焼ききりたんぽとセリが香る秋田の郷土鍋。', 'Grilled rice skewers simmered in Hinai-jidori chicken broth in Akita.'],
    ['北海道 石狩鍋', '石狩鍋（金大亭）', 'Ishikari Nabe (Hokkaido)', '北海道', 43.2377, 141.3510, '1880年石狩川畔發祥，新鮮秋鮭配味噌奶油、洋蔥與馬鈴薯。', '明治13年創業の元祖石狩鍋、秋鮭と味噌の北海道郷土料理。', 'Hokkaido\'s hearty miso-salmon hotpot born along the Ishikari River.'],
    ['下關 河豚火鍋（てっちり）', '下関 ふく鍋（春帆楼）', 'Shimonoseki Fugu Nabe', '山口県', 33.9587, 130.9488, '日本公許河豚料理第一號老舖，晶瑩虎河豚刺身配昆布河豚鍋。', 'ふぐ料理公許第1号の老舗、下関本場のとらふく鍋。', 'Historic 1888 Shimonoseki inn licensed as Japan\'s first fugu house.'],
    ['茨城 大洗 鮟鱇鍋', '大洗 あんこう鍋（ちゅう心）', 'Oarai Anko (Monkfish) Nabe', '茨城県', 36.3108, 140.5746, '冬季「東之鮟鱇、西之河豚」，濃醇鮟鱇肝味噌湯底（どぶ汁）。', '「東のあんこう、西のふぐ」濃厚あん肝の茨城冬の味覚。', 'Rich winter monkfish-liver miso hotpot along Ibaraki\'s coast.'],
    ['廣島 牡蠣土手鍋', '広島 かき土手鍋（かなわ）', 'Hiroshima Oyster Dotenabe', '広島県', 34.3941, 132.4517, '鍋緣抹上特製府中味噌，隨滾煮融化包覆肥美瀨戶內廣島牡蠣。', '鍋のふちに味噌を塗って煮込む広島名物・かき土手鍋。', 'Hiroshima oysters simmered as miso rings melt into the broth.'],
    ['鹿兒島 黑豚涮涮鍋', '黒豚しゃぶしゃぶ（いちにいさん）', 'Kagoshima Kurobuta Shabu', '鹿児島県', 31.5924, 130.5572, '鹿兒島甘甜六白黑豬薄片配蕎麥麵高湯與柚子胡椒。', 'そばつゆ仕立てで味わう鹿児島名物・黒豚しゃぶしゃぶ。', 'Sweet Kagoshima Berkshire pork shabu-shabu dipped in soba broth.'],
    ['沖繩 阿古豬涮涮鍋', 'まつもと（アグー豚しゃぶしゃぶ）', 'Agu Pork Shabu-shabu (Okinawa)', '沖縄県', 26.2194, 127.6766, '沖繩固有品種阿古豬油脂甘甜無腥味，那霸預約一位難求名鍋。', '旨み成分豊富な沖縄在来種アグー豚の絶品しゃぶしゃぶ。', 'Prized heritage Okinawan Agu pork shabu-shabu in Naha.'],
  ],
  marathon: [
    ['東京馬拉松', '東京マラソン', 'Tokyo Marathon', '東京都', 35.6896, 139.6917, '世界六大馬拉松（WMM）之一，東京都廳起跑貫穿銀座、淺草至東京站。', 'ワールドマラソンメジャーズの一角、都庁〜東京駅を駆け抜ける42.195km。', 'World Marathon Major running from Tokyo Metropolitan Gov to Tokyo Station.', {
      race_date_status: 'upcoming', race_date_civil_date: '2027-03-07', race_date_verified_at: '2026-11-08T00:00:00Z',
      race_date_checked_at: '2026-11-08T00:00:00Z', race_date_source_url: 'https://www.marathon.tokyo/about/outline/',
      race_date_source_key: 'tokyo-marathon',
    }],
    ['名古屋女子馬拉松', '名古屋ウィメンズマラソン', 'Nagoya Women\'s Marathon', '愛知県', 35.1860, 136.9474, '金氏世界紀錄全球最大女子馬拉松，世界田聯白金標賽事。', '世界最大の女子マラソン、ワールドアスレティックス・プラチナラベル大会。', 'World\'s largest women\'s marathon (World Athletics Platinum Label).', {
      race_date_status: 'upcoming', race_date_civil_date: '2027-03-14', race_date_verified_at: '2026-11-08T00:00:00Z',
      race_date_checked_at: '2026-11-08T00:00:00Z', race_date_source_url: 'https://womens-marathon.nagoya/en/outline/general/',
      race_date_source_key: 'nagoya-womens',
    }],
    ['富士山馬拉松', '富士山マラソン', 'Mt. Fuji International Marathon', '山梨県', 35.5028, 138.7652, '環繞河口湖與西湖的絕美湖畔富士山全馬賽道。', '河口湖・西湖を巡る富士山絶景のフルマラソン。', 'Scenic full marathon circling Lakes Kawaguchiko and Saiko beneath Mt. Fuji.', {
      race_date_status: 'confirmed_past', race_date_civil_date: '2026-12-13', race_date_verified_at: '2026-11-08T00:00:00Z',
      race_date_checked_at: '2026-11-08T00:00:00Z', race_date_source_url: 'https://mtfujimarathon.com/full-marathon/',
      race_date_source_key: 'fujisan-marathon', race_date_next_edition_status: 'awaiting_publication',
    }],
    ['大阪馬拉松', '大阪マラソン', 'Osaka Marathon', '大阪府', 34.6873, 135.5262, '超過3萬名跑者由大阪府廳起跑，穿梭御堂筋、難波至大阪城公園終點（2月）。', '3万人超が大阪の街を駆け抜ける西日本最大級の都市型マラソン（2月）。', '30,000+ runner city marathon finishing at Osaka Castle Park (Feb).'],
    ['京都馬拉松', '京都マラソン', 'Kyoto Marathon', '京都府', 35.0040, 135.7145, '穿越嵐山、仁和寺、金閣寺、賀茂川與平安神宮七大世界遺產周邊（2月）。', '7つの世界遺産付近と鴨川を巡る古都フルマラソン（2月）。', 'Course passing near seven UNESCO World Heritage sites in Kyoto (Feb).'],
    ['神戶馬拉松', '神戸マラソン', 'Kobe Marathon', '兵庫県', 34.6895, 135.1955, '以「感謝與友情」為主題，沿明石海峽大橋海岸奔馳的港都全馬（11月）。', '明石海峡大橋を望む海沿いコースを走る港町マラソン（11月）。', 'Waterfront marathon running out toward Akashi Kaikyo Bridge (Nov).'],
    ['北海道馬拉松', '北海道マラソン', 'Hokkaido Marathon', '北海道', 43.0600, 141.3510, '日本唯一盛夏舉辦的大規模都市全馬，大通公園起終點（8月下旬）。', '国内唯一の本格夏期都市型フルマラソン、大通公園発着（8月下旬）。', 'Japan\'s premier summer city marathon in Sapporo (late Aug).'],
    ['那霸馬拉松', 'NAHAマラソン', 'NAHA Marathon', '沖縄県', 26.2044, 127.6745, '沖繩南部「太陽、海與跑者」嘉年華，沿途熱情私補加油（12月）。', '沖縄南部5市町を巡る太陽と海の市民マラソン（12月）。', 'Festive subtropical December marathon looping southern Okinawa.'],
    ['金澤馬拉松', '金沢マラソン', 'Kanazawa Marathon', '石川県', 36.5613, 136.6562, '途經兼六園、東茶屋街與犀川，以豪華和菓子與金澤咖哩補給站聞名（10月）。', '兼六園や茶屋街を巡り、食べまっしステーションが大人気（10月）。', 'October marathon famous for Kanazawa curry & wagashi aid stations.'],
    ['橫濱馬拉松', '横浜マラソン', 'Yokohama Marathon', '神奈川県', 35.4565, 139.6365, '跑上首都高速灣岸線俯瞰橫濱港未來與海灣大橋（10月下旬）。', '首都高速湾岸線を走れる爽快なみなとみらい発着大会（10月）。', 'Waterfront course running directly along the Shuto Bayshore Expressway.'],
    ['長野馬拉松', '長野マラソン', 'Nagano Marathon', '長野県', 36.6486, 138.1942, '1998冬奧紀念賽事，善光寺至奧林匹克體育場5小時高速賽道（4月）。', '1998長野五輪記念、残雪の北アルプスを望む高速コース（4月）。', 'Olympic-legacy April marathon with snowy Northern Alps views.'],
    ['佐呂間湖100km超級馬拉松', 'サロマ湖100kmウルトラマラソン', 'Lake Saroma 100km Ultramarathon', '北海道', 44.1180, 143.7700, '日本歷史最悠久超馬聖殿，沿鄂霍次克海與佐呂間湖奔馳百公里（6月）。', '日本最古の100kmウルトラマラソン、オホーツクの絶景コース（6月）。', 'Japan\'s most storied 100km ultramarathon along Lake Saroma (June).'],
    ['福岡馬拉松', '福岡マラソン', 'Fukuoka Marathon', '福岡県', 33.5902, 130.3987, '天神出發直達糸島絕美玄界灘海岸，九州人氣都市轉海濱全馬（11月）。', '天神から糸島の海へと駆ける九州屈指の人気マラソン（11月）。', 'City-to-sea marathon from Tenjin to scenic Itoshima coastline (Nov).'],
    ['熊本城馬拉松', '熊本城マラソン', 'Kumamoto Castle Marathon', '熊本県', 32.8062, 130.7058, '終點設於氣勢磅礴的熊本城二之丸廣場，熱情在地應援（2月）。', '熊本城二の丸広場にフィニッシュする城下町フルマラソン（2月）。', 'Historic castle-town marathon finishing inside Kumamoto Castle grounds.'],
  ],
  trail_running: [
    ['MT. FUJI 100（舊 UTMF）', 'Mt.FUJI 100', 'Mt. FUJI 100', '山梨県', 35.4875, 138.7950, '日本最大規模百英里（166 km）環富士山越野跑，國際級殿堂賽事。', '富士山麓を巡る日本最大級の100マイル（約166km）トレイルレース。', 'Japan\'s flagship 100-mile (166 km) trail ultramarathon around Mt. Fuji.', {
      race_date_status: 'upcoming', race_date_civil_date: '2027-04-23', race_date_end_date: '2027-04-25',
      race_date_verified_at: '2026-11-08T00:00:00Z', race_date_checked_at: '2026-11-08T00:00:00Z',
      race_date_source_url: 'https://mtfuji100.com/about/information/', race_date_source_key: 'mt-fuji-100',
    }],
    ['信越五岳越野跑 (SFMT)', '信越五岳トレイルランニングレース', 'Shinetsu Five Mountains Trail', '新潟県', 36.8695, 138.2345, '石川弘樹企劃100英里／110公里高速可跑林道，斑尾・妙高・黑姬五岳巡禮（9月）。', '妙高・斑尾など五岳を繋ぐ走れる極上トレイル100mile／110km（9月）。', 'Runners\' favorite 100-mile/110km flowy highland trail across five peaks.'],
    ['日本山岳耐久賽（ハセツネCUP）', '日本山岳耐久レース（ハセツネCUP）', 'Hasetsune Cup 71.5K', '東京都', 35.7294, 139.2202, '奧多摩山域71.5公里無補給自給自足夜間越野聖戰（10月）。', '奥多摩71.5kmを24時間以内に走破する日本トレイル界の甲子園（10月）。', 'Classic 71.5 km self-supported night mountain race in Okutama, Tokyo.'],
    ['伊豆半島越野之旅 (ITJ)', '伊豆トレイルジャーニー (ITJ)', 'Izu Trail Journey', '静岡県', 34.7650, 138.7860, '松崎港出發翻越天城稜線至修善寺溫泉70公里，相模灣與富士山相伴（12月）。', '松崎港から天城稜線を越え修善寺へ抜ける約70kmの絶景旅（12月）。', '70 km point-to-point ridge journey across Izu Peninsula to Shuzenji.'],
    ['阿蘇環繞越野賽', '阿蘇ラウンドトレイル', 'Aso Round Trail', '熊本県', 32.9480, 131.0800, '縱走世界最大級阿蘇外輪山草原稜線約120公里，九州代表超長距離越野。', '阿蘇外輪山の大草原を駆け巡る九州随一のロングトレイル。', 'Epic 120 km grassland ridge ultra circling Aso\'s giant caldera.'],
    ['白馬國際越野賽', '白馬国際クラシック', 'Hakuba International Classic', '長野県', 36.6982, 137.8619, '北阿爾卑斯白馬山谷多組別（50K/28K/12K），飽覽雪峰與高嶺秋景（9月）。', '北アルプス白馬連峰を望む多彩な距離カテゴリーの人気大会（9月）。', 'Scenic Alpine trail festival in Hakuba Valley with 50K/28K/12K distances.'],
    ['OSJ 御嶽 100 (ONTAKE 100)', 'OSJ ONTAKE 100', 'OSJ ONTAKE 100', '長野県', 35.8050, 137.5420, '木曾王滝村100公里／100英里林道夜間越野，適合首百英里挑戰（7月）。', '王滝村の広大な林道を駆け抜ける100km／100マイル真夏の挑戦（7月）。', 'Midsummer 100km/100-mile forest-road ultra in Otaki Village, Nagano.'],
    ['比叡山國際越野跑', '比叡山インターナショナルトレイルラン', 'Hiei International Trail Run', '滋賀県', 35.0704, 135.8411, '延曆寺千日回峰行古道50英里／50公里，硬派爬升考驗雙腿（5月）。', '世界遺産・比叡山延暦寺の回峰行道を駆けるタフな50mile／50km（5月）。', 'Rugged 50-mile/50km race along Mount Hiei\'s monk pilgrimage trails.'],
    ['志賀高原極限越野', '志賀高原エクストリームトレイル', 'Shiga Kogen Extreme Trail', '長野県', 36.7302, 138.5138, '標高2000公尺級濕原與紅葉稜線55公里，空氣清冽涼爽（10月）。', '標高2000m級の湿原と紅葉尾根を巡る55km・32km（10月）。', 'High-altitude 55km autumn mountain race in Shiga Kogen.'],
    ['奧信濃 100', '奥信濃100', 'Okushinano 100', '長野県', 36.8425, 138.4310, '木島平村初夏百公里山林越野，沿途在地飯糰蕎麥補給超暖心（6月）。', '木島平村の豊かな自然とおもてなしが人気の100kmレース（6月）。', 'Welcoming 100 km early-summer mountain ultra in Kijimadaira, Nagano.'],
  ],
  bus_hubs: [
    ['新宿高速巴士總站 (バスタ新宿)', 'バスタ新宿', 'Busta Shinjuku', '東京都', 35.6887, 139.7006, '日本最大高速巴士樞紐，直結JR新宿站南口，每日逾1,600班次通往全國39縣。', '日本最大級の高速バスターミナル、JR新宿駅南口直結で全国へ運行。', 'Japan\'s largest highway bus terminal directly above Shinjuku Station South Exit.'],
    ['東京站八重洲巴士總站', 'バスターミナル東京八重洲', 'Bus Terminal Tokyo Yaesu', '東京都', 35.6809, 139.7706, '東京中城八重洲地下次世代高速巴士樞紐，直達機場、東北與關西。', '東京ミッドタウン八重洲地下の最新高速バスターミナル。', 'Modern underground express bus hub beneath Tokyo Midtown Yaesu.'],
    ['大阪梅田 OCAT / 阪急三番街', '大阪シティエアターミナル (OCAT)', 'Osaka City Air Terminal (OCAT)', '大阪府', 34.6669, 135.4952, '難波西側最大高速巴士總站，往返關西機場、四國與山陰主力起點。', '難波エリアの主要バスターミナル、関空・四国・山陰方面の拠点。', 'Major Namba bus terminal serving KIX, Shikoku, and Chugoku highways.'],
    ['京都站烏丸口巴士總站', '京都駅前バスターミナル', 'Kyoto Station Bus Terminal', '京都府', 34.9866, 135.7588, '京都市巴士與全國高速巴士總樞紐，直達金閣寺、清水寺與天橋立。', '京都市バス・高速バスの中心拠点、市内観光と全国路線が発着。', 'Kyoto\'s central hub for city sightseeing buses and intercity coaches.'],
    ['名鐵巴士中心 (名古屋)', '名鉄バスセンター', 'Meitetsu Bus Center (Nagoya)', '愛知県', 35.1695, 136.8834, '名鐵百貨3–4樓立體高速巴士總站，往白川鄉、高山、上高地首選。', '名古屋駅直結の立体バスターミナル、高山・白川郷方面の拠点。', 'Multi-story Nagoya bus hub serving Takayama, Shirakawa-go & Kamikochi.'],
    ['博多巴士總站', '博多バスターミナル', 'Hakata Bus Terminal', '福岡県', 33.5912, 130.4212, 'JR博多站旁8層樓巨型樞紐，西鐵巴士與全九州高速巴士發車站。', '博多駅隣接の九州最大級バスターミナル、九州各地へ直結。', 'Kyushu\'s major rail-linked terminal for regional and city coaches.'],
    ['西鐵天神高速巴士總站', '西鉄天神高速バスターミナル', 'Nishitetsu Tenjin Express Bus Terminal', '福岡県', 33.5893, 130.3991, '福岡市中心三越3樓，高密度發車往湯布院、別府、長崎、熊本與鹿兒島。', '天神中心部の高速バス拠点、湯布院・別府・長崎・熊本へ高頻度運行。', 'Central Fukuoka hub for high-frequency buses to Yufuin, Beppu & Nagasaki.'],
    ['札幌站前巴士總站', '札幌駅前バスターミナル', 'Sapporo Station Bus Terminal', '北海道', 43.0679, 141.3526, '通往小樽、旭川、富良野、洞爺湖與定山溪的北海道公路玄關。', '小樽・富良野・旭川・洞爺湖方面へ向かう北海道バスの玄関口。', 'Hokkaido\'s primary hub for intercity coaches to Otaru, Furano & Toya.'],
    ['河口湖站巴士總站', '河口湖駅バスターミナル', 'Kawaguchiko Station Bus Terminal', '山梨県', 35.4983, 138.7688, '往富士山五合目、忍野八海、御殿場與新宿高速巴士的富士五湖總樞紐。', '富士山五合目・周遊バス・新宿線が集結する富士五湖の交通拠点。', 'Fuji Five Lakes bus gateway to Mt. Fuji 5th Station and Tokyo.'],
    ['高山濃飛巴士中心', '高山濃飛バスセンター', 'Takayama Nohi Bus Center', '岐阜県', 36.1415, 137.2512, 'JR高山站旁，前往白川鄉合掌村、上高地、新穗高與金澤必經總站。', '白川郷・上高地・新穂高・金沢へ向かう飛騨観光の中核拠点。', 'Gateway terminal for Shirakawa-go, Kamikochi, and Shinhotaka.'],
    ['金澤站兼六園口巴士總站', '金沢駅兼六園口バスターミナル', 'Kanazawa Station Bus Terminal', '石川県', 36.5776, 136.6486, '鼓門前環狀巴士總站，周遊巴士與白川鄉高速巴士由此發車。', '鼓門前に広がる北陸の主要バス拠点、城下町周遊・白川郷線が発着。', 'Bus hub right outside Tsuzumi-mon Gate for city loops & Shirakawa-go.'],
    ['廣島巴士中心', '広島バスセンター', 'Hiroshima Bus Center', '広島県', 34.3958, 132.4567, '紙屋町SOGO 3樓立體總站，直通廣島機場、山陰松江出雲與島波海道。', '紙屋町そごう3階、広島空港・出雲・しまなみ海道への高速拠点。', 'Elevated central Hiroshima terminal serving Hiroshima Airport & San-in.'],
    ['那霸巴士總站', '那覇バスターミナル', 'Naha Bus Terminal', '沖縄県', 26.2116, 127.6766, '旭橋站直結，全沖繩本島往美ら海水族館、美國村與北部路線總樞紐。', 'ゆいレール旭橋駅直結、沖縄本島全域を結ぶ路線バスの中核。', 'Okinawa\'s central island bus hub linked to Yui Rail Asahibashi Station.'],
    ['仙台站西口巴士總站', '仙台駅西口バスプール', 'Sendai Station West Bus Pool', '宮城県', 38.2602, 140.8808, '東北最大巴士樞紐，盧葡兒仙台觀光巴士與山形・藏王・福島高速線。', 'るーぷる仙台と東北各地を結ぶ宮城最大のバスターミナル。', 'Tohoku\'s largest bus interchange for city sightseeing and regional lines.'],
    ['熊本櫻町巴士總站', '熊本桜町バスターミナル', 'Kumamoto Sakuramachi Bus Terminal', '熊本県', 32.8002, 130.7047, '29座乘車月台全日本最大級室內巴士總站，直通阿蘇、黑川溫泉與機場。', '全29バースの日本最大級バスターミナル、阿蘇・黒川温泉へ直結。', '29-bay mega-terminal in central Kumamoto serving Aso & Kurokawa Onsen.'],
    ['松本巴士總站', '松本バスターミナル', 'Matsumoto Bus Terminal', '長野県', 36.2307, 137.9659, '阿爾卑斯玄關，直通上高地、白骨溫泉、高山與新宿。', '上高地・乗鞍・高山・新宿方面を結ぶ信州アルプスの玄関口。', 'Alpine gateway bus terminal for Kamikochi, Norikura & Takayama.'],
  ],
  ports: [
    ['橫濱港大棧橋', '横浜港大さん橋国際客船ターミナル', 'Yokohama Osanbashi Pier', '神奈川県', 35.4519, 139.6478, '鯨背木造屋頂廣場免費俯瞰港未來夜景，日本最具代表國際客輪碼頭。', 'くじらのせなか屋上広場からみなとみらいを一望する国際客船埠頭。', 'Iconic wooden-deck cruise terminal overlooking Yokohama Minato Mirai.'],
    ['神戶港中突堤／美利堅公園', '神戸港（中突堤・メリケンパーク）', 'Port of Kobe', '兵庫県', 34.6815, 135.1885, '百年開港國際名港，遊覽船、宮崎渡輪與神戶港塔夜景勝地。', '開港150年超の国際港、遊覧船と宮崎カーフェリーが発着。', 'Historic international harbor with harbor cruises and Kyushu ferries.'],
    ['大阪南港渡輪碼頭', '大阪南港フェリーターミナル', 'Osaka Nanko Ferry Terminal', '大阪府', 34.6223, 135.4190, '向日葵號與名門大洋渡輪發車站，夜航直達別府、志布志與新門司。', 'さんふらわあ・名門大洋フェリーが九州へ毎晩運航する西日本の海運拠点。', 'Major overnight ferry hub linking Osaka with Beppu and Kyushu.'],
    ['函館港（青函渡輪）', '函館港（津軽海峡フェリー）', 'Port of Hakodate', '北海道', 41.8053, 140.7130, '津輕海峽渡輪直航青森與大間，串聯本州與北海道的海路大動脈。', '青森・大間を結ぶ津軽海峡フェリーの発着港。', 'Tsugaru Strait ferry gateway connecting Hokkaido and Aomori.'],
    ['那霸泊港 (とまりん)', '泊港（とまりん）', 'Tomari Port (Naha)', '沖縄県', 26.2248, 127.6838, '前往慶良間諸島（渡嘉敷、座間味、阿嘉島）高速船與渡輪總玄關。', '慶良間諸島（渡嘉敷・座間味・阿嘉島）への離島航路拠点。', 'Okinawa\'s gateway port for Kerama Islands ferries and high-speed boats.'],
    ['石垣港離島碼頭', '石垣港離島ターミナル', 'Ishigaki Port Remote Island Terminal', '沖縄県', 24.3374, 124.1558, '往竹富島、西表島、小濱島與波照間島的八重山諸島海上樞紐。', '竹富島・西表島など八重山諸島への高速船が一堂に発着。', 'Yaeyama Islands ferry hub for Taketomi, Iriomote, and Kohama.'],
    ['高松港', '高松港', 'Port of Takamatsu', '香川県', 34.3536, 134.0493, '瀨戶內國際藝術祭海上門戶，直航直島、豐島、小豆島與女木島。', '直島・豊島・小豆島を結ぶ瀬戸内海アート巡りの玄関口。', 'Seto Inland Sea ferry gateway to Naoshima, Teshima, and Shodoshima.'],
    ['博多港國際碼頭', '博多港国際ターミナル', 'Hakata Port International Terminal', '福岡県', 33.6042, 130.4024, '往壹岐、對馬離島與韓國釜山高速船的九州國際海門。', '壱岐・対馬や釜山への国際航路が発着する九州の海の玄関口。', 'Kyushu maritime hub serving Iki, Tsushima, and Busan ferries.'],
    ['敦賀港', '敦賀港', 'Port of Tsuruga', '福井県', 35.6611, 136.0772, '新日本海渡輪通往北海道苫小牧與秋田新潟的北陸重要長距離渡輪港。', '北海道苫小牧へ新日本海フェリーが運航する日本海側の要衝。', 'Sea of Japan long-distance ferry terminal to Hokkaido.'],
  ],
};

for (const [mod, rows] of Object.entries(CURATED_EXTRAS)) {
  rows.forEach((row) => {
    const [zh, ja, en, pref, lat, lng, dZh, dJa, dEn, extra] = row;
    addSpot(mod, {
      name_zh: zh, name_ja: ja, name_en: en,
      prefecture: pref, lat, lng,
      description_zh: dZh, description_ja: dJa, description_en: dEn,
      official: true,
      extra_data: extra || null,
    });
  });
}

// ── 5. Canonical Cross-Module `same_place` Linking ────────────────────────────
// Only physically identical landmarks across distinct modules (strictly excluding events at venues!)
const CANONICAL_RULES = [
  { key: 'himeji_castle', mods: ['castles', 'heritage', 'scenery', 'sakura_sites'], re: /姫路城|姬路城/ },
  { key: 'mount_fuji', mods: ['mountains', 'heritage', 'scenery'], re: /^富士山$|富士山頂|富士山（/ },
  { key: 'tokyo_skytree', mods: ['towers', 'nightviews'], re: /東京晴空塔|東京スカイツリー/ },
  { key: 'tokyo_tower', mods: ['towers', 'nightviews'], re: /東京鐵塔|東京タワー/ },
  { key: 'kinkakuji', mods: ['heritage', 'temples', 'scenery'], re: /金閣寺|鹿苑寺/ },
  { key: 'kiyomizudera', mods: ['heritage', 'temples', 'scenery'], re: /清水寺/ },
  { key: 'nikko_toshogu', mods: ['heritage', 'shrines', 'scenery'], re: /日光東照宮/ },
  { key: 'itsukushima', mods: ['heritage', 'shrines', 'scenery'], re: /嚴島神社|厳島神社/ },
  { key: 'churaumi', mods: ['amusement', 'scenery'], re: /美麗海水族館|美ら海水族館/ },
  { key: 'kinosaki_onsen', mods: ['onsen', 'scenery'], re: /城崎溫泉|城崎温泉/ },
  { key: 'dogo_onsen', mods: ['onsen', 'scenery'], re: /道後溫泉|道後温泉/ },
  { key: 'hirosaki_castle', mods: ['castles', 'sakura_sites'], re: /弘前城|弘前公園/ },
  { key: 'goryokaku', mods: ['castles', 'sakura_sites'], re: /^五稜郭$|五稜郭公園/ },
  { key: 'shuri_castle', mods: ['castles', 'heritage'], re: /首里城/ },
  { key: 'nijo_castle', mods: ['castles', 'heritage'], re: /二条城|二條城/ },
  { key: 'osaka_castle', mods: ['castles', 'scenery'], re: /大阪城/ },
  { key: 'matsumoto_castle', mods: ['castles', 'scenery', 'nightviews'], re: /松本城/ },
  { key: 'kumamoto_castle', mods: ['castles', 'scenery'], re: /熊本城/ },
  { key: 'sensoji', mods: ['temples', 'scenery'], re: /淺草寺|浅草寺/ },
  { key: 'fushimi_inari', mods: ['shrines', 'scenery'], re: /伏見稻荷大社|伏見稲荷大社/ },
  { key: 'todaiji', mods: ['temples', 'heritage'], re: /東大寺/ },
  { key: 'horyuji', mods: ['temples', 'heritage'], re: /法隆寺/ },
  { key: 'byodoin', mods: ['temples', 'heritage'], re: /平等院/ },
  { key: 'chusonji', mods: ['temples', 'heritage'], re: /中尊寺/ },
  { key: 'kenrokuen', mods: ['scenery', 'sakura_sites'], re: /兼六園/ },
  { key: 'arashiyama', mods: ['scenery', 'foliage_sites'], re: /嵐山/ },
  { key: 'oirase', mods: ['scenery', 'foliage_sites'], re: /奧入瀨溪流|奥入瀬渓流/ },
  { key: 'kamikochi', mods: ['scenery', 'foliage_sites'], re: /上高地/ },
  { key: 'yoshino', mods: ['heritage', 'sakura_sites'], re: /吉野山/ },
  { key: 'kumano_nachi', mods: ['shrines', 'heritage'], re: /熊野那智大社/ },
  { key: 'kumano_hongu', mods: ['shrines', 'heritage'], re: /熊野本宮大社/ },
  { key: 'kobe_port_tower', mods: ['towers', 'nightviews'], re: /神戶港塔|神戸ポートタワー/ },
  { key: 'abeno_harukas', mods: ['towers', 'nightviews'], re: /阿倍野|あべのハルカス/ },
  { key: 'shibuya_sky', mods: ['towers', 'nightviews'], re: /澀谷 SKY|SHIBUYA SKY/ },
  { key: 'fukuoka_tower', mods: ['towers', 'nightviews'], re: /福岡塔|福岡タワー/ },
];

const canonicalGroups = {};
for (const [mod, list] of Object.entries(spotsByModule)) {
  list.forEach((spot, i) => {
    spot.number = i + 1;
    spot.id = mod === 'castles' ? `castles-${spot.number}` : (spot.id || `${mod}-${spot.number}`);
    const hay = `${spot.name_zh} ${spot.name_ja}`;
    for (const rule of CANONICAL_RULES) {
      if (rule.mods.includes(mod) && rule.re.test(hay)) {
        spot.canonicalKey = rule.key;
        if (!canonicalGroups[rule.key]) canonicalGroups[rule.key] = [];
        canonicalGroups[rule.key].push({ id: spot.id, module: mod });
        break;
      }
    }
  });
}

// Keep only multi-module canonical groups
const activeCanonical = {};
for (const [k, members] of Object.entries(canonicalGroups)) {
  const uniqueMods = new Set(members.map((m) => m.module));
  if (uniqueMods.size >= 2) activeCanonical[k] = members;
}

const out = {
  version: '4.0.0',
  generatedAt: new Date().toISOString(),
  canonicalGroups: activeCanonical,
  modules: spotsByModule,
};

const outPath = path.join(ROOT, 'public/data/jp-checkin-catalog.json');
fs.writeFileSync(outPath, JSON.stringify(out), 'utf8');

let total = 0;
console.log('=== Built public/data/jp-checkin-catalog.json ===');
for (const [mod, list] of Object.entries(spotsByModule)) {
  total += list.length;
  console.log(`  ${mod.padEnd(20)} : ${String(list.length).padStart(4)} spots`);
}
console.log(`Total static curated spots: ${total}`);
console.log(`Canonical cross-module sync groups: ${Object.keys(activeCanonical).length}`);
console.log(`File size: ${(fs.statSync(outPath).size / 1024).toFixed(1)} KB`);
