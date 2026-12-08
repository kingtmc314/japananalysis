// Vercel Serverless Function: Live Japan Aggregator (NHK News RSS, Yahoo Transit Alerts, Airport METAR, JMA Radar Timestamps)

const JP_GEO_ANCHORS = [
  [['羽田空港', '羽田機場', 'Haneda'], '東京・羽田空港', 13, 35.5494, 139.7798, true],
  [['成田空港', '成田機場', 'Narita'], '千葉・成田國際機場', 12, 35.772, 140.3929, true],
  [['関西空港', '関西国際空港', '関空', 'Kansai'], '大阪・關西國際機場', 27, 34.4342, 135.2442, true],
  [['新千歳空港', 'New Chitose'], '北海道・新千歲機場', 1, 42.7752, 141.6923, true],
  [['中部国際空港', 'セントレア'], '愛知・中部國際機場', 23, 34.8584, 136.8054, true],
  [['福岡空港'], '福岡機場', 40, 33.5859, 130.4507, true],
  [['那覇空港'], '沖繩・那霸機場', 47, 26.1958, 127.6459, true],
  [['東京駅', '新宿', '渋谷', '品川', '銀座', '池袋', '浅草', '秋葉原', '上野', '六本木'], '東京都心', 13, 35.6812, 139.7671, true],
  [['富士山'], '富士山', 19, 35.3606, 138.7274, true],
  [['能登半島', '輪島', '珠洲', '七尾'], '石川・能登半島', 17, 37.3905, 136.8992, true],
  [['福島第一', '福島第二', '双葉', '大熊'], '福島・雙葉/浜通', 7, 37.4211, 141.0328, true],
  [['桜島', '櫻島'], '鹿兒島・櫻島', 46, 31.5858, 130.6567, true],
  [['阿蘇山', '阿蘇'], '熊本・阿蘇', 43, 32.8842, 131.104, true],
  [['横浜', '川崎', '鎌倉', '横須賀'], '神奈川・橫濱', 14, 35.4437, 139.638, true],
  [['札幌', '小樽', '函館', '旭川', '釧路', '帯広', '稚内', 'ニセコ'], '北海道・札幌', 1, 43.0618, 141.3545, false],
  [['仙台', '気仙沼', '石巻'], '宮城・仙台', 4, 38.2682, 140.8694, false],
  [['金沢', '金澤'], '石川・金澤', 17, 36.5613, 136.6562, true],
  [['名古屋', '豊田'], '愛知・名古屋', 23, 35.1815, 136.9066, false],
  [['梅田', '難波', '新大阪', '堺'], '大阪市', 27, 34.6937, 135.5023, true],
  [['京都駅', '祇園', '嵐山', '宇治'], '京都', 26, 35.0116, 135.7681, true],
  [['神戸', '姫路', '淡路島'], '兵庫・神戶', 28, 34.6901, 135.1956, true],
  [['博多', '天神', '北九州'], '福岡・博多', 40, 33.5902, 130.4017, true],
  [['那覇', '石垣', '宮古島'], '沖繩・那霸', 47, 26.2124, 127.6809, true],
  [['北海道'], '北海道', 1, 43.0642, 141.3469, false],
  [['青森'], '青森縣', 2, 40.8244, 140.74, false],
  [['岩手', '盛岡'], '岩手縣', 3, 39.7036, 141.1527, false],
  [['宮城'], '宮城縣', 4, 38.2688, 140.8721, false],
  [['秋田'], '秋田縣', 5, 39.7186, 140.1024, false],
  [['山形'], '山形縣', 6, 38.2404, 140.3633, false],
  [['福島', '郡山', 'いわき'], '福島縣', 7, 37.7503, 140.4676, false],
  [['茨城', '水戸', 'つくば'], '茨城縣', 8, 36.3418, 140.4468, false],
  [['栃木', '宇都宮', '日光'], '栃木縣', 9, 36.5657, 139.8836, false],
  [['群馬', '前橋', '高崎'], '群馬縣', 10, 36.3907, 139.0604, false],
  [['埼玉', '大宮', '浦和'], '埼玉縣', 11, 35.8574, 139.6489, false],
  [['千葉', '幕張', '船橋'], '千葉縣', 12, 35.6051, 140.1233, false],
  [['東京', '都内'], '東京都', 13, 35.6895, 139.6917, false],
  [['神奈川'], '神奈川縣', 14, 35.4475, 139.6423, false],
  [['新潟', '長岡'], '新潟縣', 15, 37.9026, 139.0232, false],
  [['富山'], '富山縣', 16, 36.6953, 137.2113, false],
  [['石川'], '石川縣', 17, 36.5947, 136.6256, false],
  [['福井'], '福井縣', 18, 36.0652, 136.2216, false],
  [['山梨', '甲府'], '山梨縣', 19, 35.6642, 138.5684, false],
  [['長野', '松本'], '長野縣', 20, 36.6513, 138.181, false],
  [['岐阜', '高山'], '岐阜縣', 21, 35.3912, 136.7223, false],
  [['静岡', '浜松', '熱海'], '靜岡縣', 22, 34.9769, 138.3831, false],
  [['愛知'], '愛知縣', 23, 35.1802, 136.9066, false],
  [['三重', '津', '伊勢'], '三重縣', 24, 34.7303, 136.5086, false],
  [['滋賀', '大津'], '滋賀縣', 25, 35.0045, 135.8686, false],
  [['京都'], '京都府', 26, 35.0212, 135.7556, false],
  [['大阪'], '大阪府', 27, 34.6863, 135.52, false],
  [['兵庫'], '兵庫縣', 28, 34.6913, 135.183, false],
  [['奈良'], '奈良縣', 29, 34.6851, 135.8327, false],
  [['和歌山'], '和歌山縣', 30, 34.226, 135.1675, false],
  [['鳥取', '米子'], '鳥取縣', 31, 35.5039, 134.2377, false],
  [['島根', '松江'], '島根縣', 32, 35.4723, 133.0505, false],
  [['岡山', '倉敷'], '岡山縣', 33, 34.6618, 133.9344, false],
  [['広島'], '廣島縣', 34, 34.3966, 132.4596, false],
  [['山口', '下関'], '山口縣', 35, 34.1859, 131.4706, false],
  [['徳島'], '德島縣', 36, 34.0658, 134.5593, false],
  [['香川', '高松'], '香川縣', 37, 34.3401, 134.0434, false],
  [['愛媛', '松山'], '愛媛縣', 38, 33.8416, 132.7657, false],
  [['高知'], '高知縣', 39, 33.5597, 133.5311, false],
  [['福岡'], '福岡縣', 40, 33.6064, 130.4183, false],
  [['佐賀'], '佐賀縣', 41, 33.2494, 130.2988, false],
  [['長崎'], '長崎縣', 42, 32.7448, 129.8737, false],
  [['熊本'], '熊本縣', 43, 32.7898, 130.7417, false],
  [['大分', '別府'], '大分縣', 44, 33.2382, 131.6126, false],
  [['宮崎'], '宮崎縣', 45, 31.9111, 131.4239, false],
  [['鹿児島'], '鹿兒島縣', 46, 31.5602, 130.5581, false],
  [['沖縄'], '沖繩縣', 47, 26.2124, 127.6809, false],
];

function jitter(seed = '', fine = false) {
  let h1 = 0;
  let h2 = 0;
  for (let i = 0; i < seed.length; i++) {
    h1 = (h1 * 31 + seed.charCodeAt(i)) % 997;
    h2 = (h2 * 37 + seed.charCodeAt(i) * (i + 1)) % 991;
  }
  const span = fine ? 0.0005 : 0.0025;
  return [((h1 / 997) - 0.5) * 2 * span, ((h2 / 991) - 0.5) * 2 * span];
}

function geocodeText(text, seed = '') {
  for (const [keys, locZh, prefId, lat, lng, isFine] of JP_GEO_ANCHORS) {
    if (keys.some((k) => text.includes(k))) {
      const [dlat, dlng] = jitter(seed || text, isFine);
      return {
        locationZh: locZh,
        prefId,
        lat: Number((lat + dlat).toFixed(5)),
        lng: Number((lng + dlng).toFixed(5)),
        hasLocation: true,
      };
    }
  }
  return { locationZh: null, prefId: null, lat: null, lng: null, hasLocation: false };
}

function parseRssItems(xml, sourceLabel) {
  const items = [];
  const blocks = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
  const getTag = (blk, tag) => {
    const m = blk.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
    if (!m) return '';
    return m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').trim();
  };
  for (const blk of blocks) {
    const title = getTag(blk, 'title');
    const link = getTag(blk, 'link');
    const pubDate = getTag(blk, 'pubDate');
    const desc = getTag(blk, 'description');
    if (!title) continue;
    const t = `${title} ${desc}`;
    let cat = 'civic';
    if (/地震|津波|震度|火山|噴火|避難|土砂|火災|停電|断水/.test(t)) cat = 'disaster';
    else if (/台風|大雨|大雪|暴風|警報|寒波|猛暑/.test(t)) cat = 'weather';
    else if (/新幹線|JR|電車|運転見合わせ|空港|欠航|高速道路|通行止め/.test(t)) cat = 'transit';
    else if (/円相場|日経|株|物価|日銀|観光|インバウンド/.test(t)) cat = 'economy';
    const geo = geocodeText(t, link || title);
    items.push({
      id: Buffer.from(link || title).toString('base64').slice(0, 12),
      title,
      desc: desc.slice(0, 200),
      link,
      pubDate,
      source: sourceLabel,
      cat,
      ...geo,
    });
  }
  return items;
}

const YAHOO_AREAS = [
  ['shinkansen', 'https://transit.yahoo.co.jp/diainfo', '新幹線', 35.6812, 139.7671, 13],
  ['hokkaido', 'https://transit.yahoo.co.jp/diainfo/area/2', '北海道', 43.0642, 141.3469, 1],
  ['tohoku', 'https://transit.yahoo.co.jp/diainfo/area/3', '東北', 38.2688, 140.8721, 4],
  ['kanto', 'https://transit.yahoo.co.jp/diainfo/area/4', '関東', 35.6812, 139.7671, 13],
  ['chubu', 'https://transit.yahoo.co.jp/diainfo/area/5', '中部', 35.1709, 136.8815, 23],
  ['kinki', 'https://transit.yahoo.co.jp/diainfo/area/6', '近畿', 34.7025, 135.4959, 27],
  ['chugoku', 'https://transit.yahoo.co.jp/diainfo/area/7', '中国', 34.3977, 132.4754, 34],
  ['shikoku', 'https://transit.yahoo.co.jp/diainfo/area/8', '四国', 34.3507, 134.0466, 37],
  ['kyushu', 'https://transit.yahoo.co.jp/diainfo/area/9', '九州', 33.5902, 130.4207, 40],
];

async function fetchYahooArea([areaId, url, areaName, baseLat, baseLng, basePref]) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(7000) });
    const html = await res.text();
    const blocks = html.match(/<div[^>]*class="[^"]*elmTblLstLine[^"]*trouble[^"]*"[^>]*>[\s\S]*?<\/div>/g) || [];
    const items = [];
    for (const blk of blocks) {
      const rows = blk.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) || [];
      for (const row of rows) {
        if (row.includes('<th')) continue;
        const cols = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
        if (cols.length < 2) continue;
        const strip = (s) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        const line = strip(cols[0]);
        const status = strip(cols[1]);
        const detail = cols[2] ? strip(cols[2]) : '';
        if (!line) continue;
        const hrefM = cols[0].match(/href="([^"]+)"/);
        const link = hrefM ? (hrefM[1].startsWith('/') ? `https://transit.yahoo.co.jp${hrefM[1]}` : hrefM[1]) : url;
        const geo = geocodeText(`${line} ${detail}`, line);
        const [dlat, dlng] = jitter(line, false);
        items.push({
          id: `rail_${Buffer.from(line).toString('hex').slice(0, 10)}`,
          line,
          status,
          severity: /見合わせ|運休|不通/.test(status) ? 'suspended' : 'delayed',
          detail: detail.slice(0, 220),
          area: areaName,
          areaId,
          prefId: geo.hasLocation ? geo.prefId : basePref,
          lat: geo.hasLocation ? geo.lat : Number((baseLat + dlat * 6).toFixed(5)),
          lng: geo.hasLocation ? geo.lng : Number((baseLng + dlng * 6).toFixed(5)),
          link,
        });
      }
    }
    return { areaSummary: { areaId, area: areaName, troubleCount: items.length }, items };
  } catch {
    return { areaSummary: { areaId, area: areaName, troubleCount: 0, error: true }, items: [] };
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=120, stale-while-revalidate=300');

  const icaos = 'RJTT,RJAA,RJBB,RJCC,RJFF,RJGG,ROAH,RJOO,RJOA,RJSS,RJFK,RJNK,RJFO,RJFT,RJNS,RJOT,RJOM,RJCH,RJEC,RJSA,RJFM,RJOK';

  const [cat0, cat1, cat5, cat3, metarRes, radarRes, radarFcRes, himawariRes, tepcoRes, fxRes, ...yahooRes] = await Promise.allSettled([
    fetch('https://www3.nhk.or.jp/rss/news/cat0.xml', { signal: AbortSignal.timeout(7000) }).then((r) => r.text()),
    fetch('https://www3.nhk.or.jp/rss/news/cat1.xml', { signal: AbortSignal.timeout(7000) }).then((r) => r.text()),
    fetch('https://www3.nhk.or.jp/rss/news/cat5.xml', { signal: AbortSignal.timeout(7000) }).then((r) => r.text()),
    fetch('https://www3.nhk.or.jp/rss/news/cat3.xml', { signal: AbortSignal.timeout(7000) }).then((r) => r.text()),
    fetch(`https://aviationweather.gov/api/data/metar?ids=${icaos}&format=json`, { signal: AbortSignal.timeout(8000) }).then((r) => r.json()),
    fetch('https://www.jma.go.jp/bosai/jmatile/data/nowc/targetTimes_N1.json', { signal: AbortSignal.timeout(7000) }).then((r) => r.json()),
    fetch('https://www.jma.go.jp/bosai/jmatile/data/nowc/targetTimes_N2.json', { signal: AbortSignal.timeout(7000) }).then((r) => r.json()),
    fetch('https://www.jma.go.jp/bosai/himawari/data/satimg/targetTimes_fd.json', { signal: AbortSignal.timeout(7000) }).then((r) => r.json()),
    fetch('https://www.tepco.co.jp/forecast/html/images/juyo-d1-j.csv', { signal: AbortSignal.timeout(7000) }).then((r) => r.arrayBuffer()),
    fetch('https://open.er-api.com/v6/latest/JPY', { signal: AbortSignal.timeout(7000) }).then((r) => r.json()),
    ...YAHOO_AREAS.map(fetchYahooArea),
  ]);

  const seenNews = new Set();
  const liveNews = [];
  for (const [resItem, label] of [
    [cat0, 'NHK 綜合'],
    [cat1, 'NHK 社會防災'],
    [cat5, 'NHK 經濟'],
    [cat3, 'NHK 科學文化'],
  ]) {
    if (resItem.status === 'fulfilled' && resItem.value) {
      for (const n of parseRssItems(resItem.value, label)) {
        if (!seenNews.has(n.title)) {
          seenNews.add(n.title);
          liveNews.push(n);
        }
      }
    }
  }

  const railAlerts = [];
  const railSummary = [];
  const seenLines = new Set();
  for (const yr of yahooRes) {
    if (yr.status === 'fulfilled' && yr.value) {
      railSummary.push(yr.value.areaSummary);
      for (const item of yr.value.items) {
        if (!seenLines.has(item.line)) {
          seenLines.add(item.line);
          railAlerts.push(item);
        }
      }
    }
  }

  const airportsMetar = {};
  if (metarRes.status === 'fulfilled' && Array.isArray(metarRes.value)) {
    for (const r of metarRes.value) {
      if (r?.icaoId) {
        airportsMetar[r.icaoId] = {
          icao: r.icaoId,
          temp: r.temp,
          dewp: r.dewp,
          wdir: r.wdir,
          wspd: r.wspd,
          visib: r.visib,
          fltCat: r.fltCat,
          wxString: r.wxString || '',
          rawOb: r.rawOb || '',
          reportTime: r.reportTime || '',
        };
      }
    }
  }

  const radarTimes = radarRes.status === 'fulfilled' && Array.isArray(radarRes.value) ? radarRes.value.slice(0, 6) : [];
  const radarForecastTimes =
    radarFcRes.status === 'fulfilled' && Array.isArray(radarFcRes.value) ? radarFcRes.value.slice(0, 12) : [];
  const himawariLatest =
    himawariRes.status === 'fulfilled' && Array.isArray(himawariRes.value) && himawariRes.value.length > 0
      ? himawariRes.value[himawariRes.value.length - 1]
      : null;

  let tepcoPower = null;
  if (tepcoRes.status === 'fulfilled' && tepcoRes.value) {
    try {
      const csvText = new TextDecoder('shift-jis').decode(tepcoRes.value);
      const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const updatedAt = (lines[0] || '').replace(' UPDATE', '').trim();
      const peakSupplyCols = (lines[2] || '').split(',');
      const peakDemandCols = (lines[4] || '').split(',');
      const peakSupplyManKw = Number(peakSupplyCols[0]);
      const reservePct = Number(peakSupplyCols[4]);
      const usagePct = Number(peakSupplyCols[5]);
      const peakDemandManKw = Number(peakDemandCols[0]);
      if (Number.isFinite(peakSupplyManKw) && Number.isFinite(peakDemandManKw)) {
        tepcoPower = {
          updatedAt,
          peakSupplyManKw,
          peakDemandManKw,
          reservePct: Number.isFinite(reservePct) ? reservePct : null,
          usagePct: Number.isFinite(usagePct) ? usagePct : null,
        };
      }
    } catch {
      tepcoPower = null;
    }
  }

  let jpyRates = null;
  if (fxRes.status === 'fulfilled' && fxRes.value?.rates) {
    const r = fxRes.value.rates;
    jpyRates = {
      updatedAt: fxRes.value.time_last_update_utc || '',
      rates: {
        HKD: r.HKD,
        TWD: r.TWD,
        USD: r.USD,
        CNY: r.CNY,
        EUR: r.EUR,
        GBP: r.GBP,
        KRW: r.KRW,
        SGD: r.SGD,
        AUD: r.AUD,
      },
    };
  }

  const jst = new Date(Date.now() + 9 * 3600 * 1000);
  const updatedAtJst = `${jst.getUTCFullYear()}-${String(jst.getUTCMonth() + 1).padStart(2, '0')}-${String(jst.getUTCDate()).padStart(2, '0')} ${String(jst.getUTCHours()).padStart(2, '0')}:${String(jst.getUTCMinutes()).padStart(2, '0')} JST`;

  res.status(200).json({
    updatedAtUtc: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
    updatedAtJst,
    liveNews: liveNews.slice(0, 60),
    railAlerts: railAlerts.slice(0, 80),
    railSummary,
    airportsMetar,
    radarTimes,
    radarForecastTimes,
    himawariLatest,
    tepcoPower,
    jpyRates,
  });
}
