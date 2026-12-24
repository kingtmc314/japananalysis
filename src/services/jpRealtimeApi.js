// Live Japan Official Data Service (Direct Browser CORS-Enabled Fetches + Fallback)
// Sources:
// 1. P2PQuake API (Earthquake Shindo & Tsunami)
// 2. JMA Volcano List & Active Warnings
// 3. JMA Prefectural Weather Warnings Map (Special Warnings / Warnings / Advisories)
// 4. JMA AMeDAS Live Weather Observation Network (Temp, Rain, Wind, Snow across 47 prefectures)
// 5. JMA Typhoon Target Feed
// 6. Open-Meteo Batched Air Quality (PM2.5, US AQI, UV Index across all 47 capitals)
// 7. JMA 7-Day Forecast per Prefecture (with Open-Meteo 7-day fallback)

import { JP_PREFECTURES, PREF_BY_ID } from '../data/jpData';
import { haversineKm } from '../utils/metrics';

// JMA Area / Office code to JIS Prefecture ID mapping (includes Hokkaido regional sub-offices)
const JMA_OFFICE_TO_PREF = {};
JP_PREFECTURES.forEach((p) => {
  JMA_OFFICE_TO_PREF[p.jmaOfficeCode] = p.id;
});
// Additional Hokkaido, Kagoshima, Okinawa sub-offices in JMA warning map
const EXTRA_JMA_OFFICES = {
  '011000': 1, '012000': 1, '013000': 1, '014030': 1, '014100': 1, '015000': 1, '017000': 1,
  '460040': 46, '472000': 47, '473000': 47, '474000': 47,
};
Object.assign(JMA_OFFICE_TO_PREF, EXTRA_JMA_OFFICES);

// JMA Official Warning Codes
export const JMA_WARNING_CODES = {
  '02': { label: '暴風雪警報', en: 'Blizzard Warning', sev: 2 },
  '03': { label: '大雨警報', en: 'Heavy Rain Warning', sev: 2 },
  '04': { label: '洪水警報', en: 'Flood Warning', sev: 2 },
  '05': { label: '暴風警報', en: 'Storm Warning', sev: 2 },
  '06': { label: '大雪警報', en: 'Heavy Snow Warning', sev: 2 },
  '07': { label: '波浪警報', en: 'High Wave Warning', sev: 2 },
  '08': { label: '高潮警報', en: 'Storm Surge Warning', sev: 2 },
  '10': { label: '大雨注意報', en: 'Heavy Rain Advisory', sev: 1 },
  '12': { label: '大雪注意報', en: 'Heavy Snow Advisory', sev: 1 },
  '13': { label: '風雪注意報', en: 'Gale & Snow Advisory', sev: 1 },
  '14': { label: '雷注意報', en: 'Thunderstorm Advisory', sev: 1 },
  '15': { label: '強風注意報', en: 'Strong Wind Advisory', sev: 1 },
  '16': { label: '波浪注意報', en: 'High Wave Advisory', sev: 1 },
  '17': { label: '融雪注意報', en: 'Snowmelt Advisory', sev: 1 },
  '18': { label: '洪水注意報', en: 'Flood Advisory', sev: 1 },
  '19': { label: '高潮注意報', en: 'Storm Surge Advisory', sev: 1 },
  '20': { label: '濃霧注意報', en: 'Dense Fog Advisory', sev: 1 },
  '21': { label: '乾燥注意報', en: 'Dry Air Advisory', sev: 1 },
  '22': { label: 'なだれ注意報', en: 'Avalanche Advisory', sev: 1 },
  '23': { label: '低温注意報', en: 'Low Temp Advisory', sev: 1 },
  '24': { label: '霜注意報', en: 'Frost Advisory', sev: 1 },
  '25': { label: '着氷注意報', en: 'Ice Accretion Advisory', sev: 1 },
  '26': { label: '着雪注意報', en: 'Snow Accretion Advisory', sev: 1 },
  '32': { label: '暴風雪特別警報', en: 'Blizzard Emergency', sev: 3 },
  '33': { label: '大雨特別警報', en: 'Heavy Rain Emergency', sev: 3 },
  '35': { label: '暴風特別警報', en: 'Storm Emergency', sev: 3 },
  '36': { label: '大雪特別警報', en: 'Heavy Snow Emergency', sev: 3 },
  '37': { label: '波浪特別警報', en: 'High Wave Emergency', sev: 3 },
  '38': { label: '高潮特別警報', en: 'Storm Surge Emergency', sev: 3 },
};

const PREF_NAME_MATCH = JP_PREFECTURES.map((p) => ({
  id: p.id,
  short: p.name_ja.replace(/[都府県]$/, ''),
  full: p.name_ja,
}));

function matchPrefIdsFromText(text = '') {
  const matched = [];
  for (const item of PREF_NAME_MATCH) {
    if (text.includes(item.short) || text.includes(item.full)) {
      matched.push(item.id);
    }
  }
  return matched;
}

async function fetchJsonSafe(url, timeoutMs = 9000) {
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(tid);
  }
}

async function fetchTextSafe(url, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(tid);
  }
}

export function normalizeP2PQuakes(rawList = []) {
  return (rawList || [])
    .filter((item) => item?.earthquake?.hypocenter && Number(item.earthquake.hypocenter.latitude) > 0)
    .map((item) => {
      const eq = item.earthquake;
      const hyp = eq.hypocenter;
      const pts = (item.points || []).slice(0, 18);
      const prefSet = new Set(matchPrefIdsFromText(hyp.name || ''));
      pts.forEach((pt) => {
        matchPrefIdsFromText(pt.pref || '').forEach((id) => prefSet.add(id));
      });
      return {
        id: item.id || `${item.time}_${hyp.name}`,
        time: item.time,
        hypocenter: hyp.name || '日本周邊海域',
        lat: Number(hyp.latitude),
        lng: Number(hyp.longitude),
        depthKm: Number(hyp.depth ?? 0),
        magnitude: Number(hyp.magnitude ?? 0),
        maxScale: Number(eq.maxScale ?? 0),
        tsunami: eq.domesticTsunami || 'None',
        prefIds: [...prefSet],
        points: pts.map((p) => ({
          pref: p.pref,
          addr: p.addr,
          scale: p.scale,
          isArea: p.isArea,
        })),
      };
    });
}

function parseVolcanoes(baseList = [], warningList = []) {
  const activeMap = {};
  (warningList || []).forEach((w) => {
    const eid = String(w.eventId || '');
    const infos = w.volcanoInfos || [];
    let level = 2;
    let statusName = '噴火警報';
    let condition = '發表';
    infos.forEach((info) => {
      (info.items || []).forEach((it) => {
        if (it.name) statusName = it.name;
        if (it.condition) condition = it.condition;
        if (/レベル５|避難/.test(it.name || '')) level = 5;
        else if (/レベル４|高齢者/.test(it.name || '')) level = 4;
        else if (/レベル３|入山規制/.test(it.name || '')) level = 3;
        else if (/レベル２|火口周辺/.test(it.name || '')) level = 2;
        else if (/噴火警報|火口周辺危険/.test(it.name || '')) level = Math.max(level, 2);
      });
    });
    if (eid) {
      activeMap[eid] = {
        level,
        statusName,
        condition,
        reportDatetime: w.reportDatetime,
      };
    }
  });

  return (baseList || [])
    .map((v) => {
      const code = String(v.code || '');
      const lat = v.lat != null ? Number(v.lat) : Number(v.latlon?.[0]);
      const lng = v.lng != null ? Number(v.lng) : Number(v.latlon?.[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const active = activeMap[code];
      return {
        id: `volc_${code}`,
        code,
        zh: v.name_ja || v.name_jp || '',
        en: v.name_en || '',
        lat,
        lng,
        alertLevel: active ? active.level : 1,
        statusName: active ? active.statusName : '活火山留意 (平常)',
        condition: active ? active.condition : '平常',
        reportDatetime: active ? active.reportDatetime : null,
        isElevated: Boolean(active),
      };
    })
    .filter(Boolean);
}

function parseJmaWarningMap(rawMap = []) {
  const byPref = {};
  (rawMap || []).forEach((block) => {
    (block.areaTypes || []).forEach((at) => {
      (at.areas || []).forEach((area) => {
        const code = String(area.code || '');
        const prefCodePrefix = code.slice(0, 2);
        const prefId =
          JMA_OFFICE_TO_PREF[code] ||
          (prefCodePrefix === '01' ? 1 : Number(prefCodePrefix) >= 1 && Number(prefCodePrefix) <= 47 ? Number(prefCodePrefix) : null);
        if (!prefId || !PREF_BY_ID[prefId]) return;
        if (!byPref[prefId]) {
          byPref[prefId] = { prefId, special: [], warnings: [], advisories: [], maxSev: 0 };
        }
        (area.warnings || []).forEach((w) => {
          if (w.status === '解除') return;
          const meta = JMA_WARNING_CODES[String(w.code)] || { label: `警報#${w.code}`, en: `Alert #${w.code}`, sev: 1 };
          const entry = { code: w.code, label: meta.label, en: meta.en, status: w.status, sev: meta.sev };
          if (meta.sev === 3 && !byPref[prefId].special.some((x) => x.code === w.code)) {
            byPref[prefId].special.push(entry);
          } else if (meta.sev === 2 && !byPref[prefId].warnings.some((x) => x.code === w.code)) {
            byPref[prefId].warnings.push(entry);
          } else if (meta.sev === 1 && !byPref[prefId].advisories.some((x) => x.code === w.code)) {
            byPref[prefId].advisories.push(entry);
          }
          if (meta.sev > byPref[prefId].maxSev) byPref[prefId].maxSev = meta.sev;
        });
      });
    });
  });
  return byPref;
}

function processAmedasData(table, mapData) {
  const stations = [];
  const prefStations = {};

  Object.entries(table || {}).forEach(([sid, meta]) => {
    const obs = mapData?.[sid];
    if (!obs) return;
    const lat = Number(meta.lat?.[0] || 0) + Number(meta.lat?.[1] || 0) / 60;
    const lng = Number(meta.lon?.[0] || 0) + Number(meta.lon?.[1] || 0) / 60;
    if (!lat || !lng) return;

    const temp = Array.isArray(obs.temp) && obs.temp[1] === 0 ? obs.temp[0] : null;
    const rain1h = Array.isArray(obs.precipitation1h) && obs.precipitation1h[1] === 0 ? obs.precipitation1h[0] : null;
    const wind = Array.isArray(obs.wind) && obs.wind[1] === 0 ? obs.wind[0] : null;
    const snow = Array.isArray(obs.snow) && obs.snow[1] === 0 ? obs.snow[0] : null;
    const humidity = Array.isArray(obs.humidity) && obs.humidity[1] === 0 ? obs.humidity[0] : null;

    if (temp == null && rain1h == null && wind == null && snow == null) return;

    const st = {
      id: sid,
      kjName: meta.kjName || sid,
      enName: meta.enName || sid,
      lat: Number(lat.toFixed(4)),
      lng: Number(lng.toFixed(4)),
      altM: meta.alt ?? 0,
      temp,
      rain1h,
      wind,
      snow,
      humidity,
    };
    stations.push(st);
  });

  // Match every prefecture to its official amedasId (or nearest station with valid temp)
  JP_PREFECTURES.forEach((p) => {
    const direct = stations.find((s) => s.id === p.amedasId && s.temp != null);
    if (direct) {
      prefStations[p.id] = { ...direct, prefId: p.id };
      return;
    }
    let best = null;
    let bestDist = Infinity;
    for (const s of stations) {
      if (s.temp == null) continue;
      const d = haversineKm([p.lat, p.lng], [s.lat, s.lng]);
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    if (best) prefStations[p.id] = { ...best, prefId: p.id };
  });

  // Curated representative stations (47 capitals + extremes + evenly sampled nationwide grid up to ~250 stations)
  const repIds = new Set(Object.values(prefStations).map((s) => s.id));
  const byTempDesc = [...stations].filter((s) => s.temp != null).sort((a, b) => b.temp - a.temp);
  const byTempAsc = [...stations].filter((s) => s.temp != null).sort((a, b) => a.temp - b.temp);
  const byRainDesc = [...stations].filter((s) => (s.rain1h || 0) > 0).sort((a, b) => b.rain1h - a.rain1h);
  const bySnowDesc = [...stations].filter((s) => (s.snow || 0) > 0).sort((a, b) => b.snow - a.snow);
  const byWindDesc = [...stations].filter((s) => (s.wind || 0) > 0).sort((a, b) => b.wind - a.wind);

  [...byTempDesc.slice(0, 10), ...byTempAsc.slice(0, 10), ...byRainDesc.slice(0, 10), ...bySnowDesc.slice(0, 10), ...byWindDesc.slice(0, 10)].forEach(
    (s) => repIds.add(s.id)
  );

  // Evenly sample additional stations nationwide so map zoom shows dense coverage (~250 total)
  const step = Math.max(1, Math.floor(stations.length / 190));
  for (let i = 0; i < stations.length && repIds.size < 250; i += step) {
    repIds.add(stations[i].id);
  }

  const mapStations = stations.filter((s) => repIds.has(s.id));

  return {
    totalStations: stations.length,
    mapStations,
    byPref: prefStations,
    extremes: {
      hottest: byTempDesc.slice(0, 5),
      coldest: byTempAsc.slice(0, 5),
      wettest: byRainDesc.slice(0, 5),
      snowiest: bySnowDesc.slice(0, 5),
      windiest: byWindDesc.slice(0, 5),
    },
  };
}

export async function fetchJapanMarineLive(marinePoints = []) {
  if (!marinePoints.length) return {};
  const lats = marinePoints.map((m) => m.lat.toFixed(2)).join(',');
  const lngs = marinePoints.map((m) => m.lng.toFixed(2)).join(',');
  const url = `https://marine-api.open-meteo.com/v1/marine?latitude=${lats}&longitude=${lngs}&current=wave_height,wave_period,sea_surface_temperature&timezone=Asia%2FTokyo`;
  try {
    const res = await fetchJsonSafe(url, 9000);
    const arr = Array.isArray(res) ? res : [res];
    const out = {};
    arr.forEach((entry, i) => {
      const pt = marinePoints[i];
      if (!pt || !entry?.current) return;
      out[pt.id] = {
        ...pt,
        waveHeightM: entry.current.wave_height ?? null,
        wavePeriodS: entry.current.wave_period ?? null,
        seaTempC: entry.current.sea_surface_temperature ?? null,
      };
    });
    return out;
  } catch {
    return {};
  }
}

export async function fetchJapanSkiSnowLive(skiResorts = []) {
  if (!skiResorts.length) return {};
  const lats = skiResorts.map((s) => s.lat.toFixed(2)).join(',');
  const lngs = skiResorts.map((s) => s.lng.toFixed(2)).join(',');
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lngs}&daily=snowfall_sum,temperature_2m_min,temperature_2m_max&timezone=Asia%2FTokyo&forecast_days=3`;
  try {
    const res = await fetchJsonSafe(url, 9000);
    const arr = Array.isArray(res) ? res : [res];
    const out = {};
    arr.forEach((entry, i) => {
      const sk = skiResorts[i];
      if (!sk || !entry?.daily) return;
      const sums = entry.daily.snowfall_sum || [];
      const snow24h = sums[0] ?? 0;
      const snow72h = sums.reduce((a, b) => a + (b || 0), 0);
      out[sk.id] = {
        snow24h: Number(snow24h.toFixed(1)),
        snow72h: Number(snow72h.toFixed(1)),
        minTempC: entry.daily.temperature_2m_min?.[0] ?? null,
        maxTempC: entry.daily.temperature_2m_max?.[0] ?? null,
      };
    });
    return out;
  } catch {
    return {};
  }
}

export async function fetchLiveJpyRates(fallback = null) {
  try {
    const data = await fetchJsonSafe('https://open.er-api.com/v6/latest/JPY', 7000);
    if (data?.rates) {
      return { updatedAt: data.time_last_update_utc || '', rates: data.rates };
    }
  } catch {
    // fallback
  }
  return fallback || null;
}

export async function fetchAllJpRealtimeData(snapshotFallback = null) {
  const latList = JP_PREFECTURES.map((p) => p.lat.toFixed(2)).join(',');
  const lngList = JP_PREFECTURES.map((p) => p.lng.toFixed(2)).join(',');
  const aqiUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latList}&longitude=${lngList}&current=pm2_5,us_aqi,uv_index&timezone=Asia%2FTokyo`;

  const [
    quakesRes,
    tsunamiRes,
    volListRes,
    volWarnRes,
    warnMapRes,
    typhoonRes,
    amedasTimeRes,
    amedasTableRes,
    aqiRes,
    himawariRes,
    radarN2Res,
  ] = await Promise.allSettled([
    fetchJsonSafe('https://api.p2pquake.net/v2/history?codes=551&limit=30', 9000),
    fetchJsonSafe('https://api.p2pquake.net/v2/history?codes=552&limit=5', 8000),
    fetchJsonSafe('https://www.jma.go.jp/bosai/volcano/const/volcano_list.json', 9000).catch(() =>
      fetchJsonSafe('./data/jp-volcanoes-base.json', 5000).then((d) => d.volcanoes || [])
    ),
    fetchJsonSafe('https://www.jma.go.jp/bosai/volcano/data/warning.json', 8000),
    fetchJsonSafe('https://www.jma.go.jp/bosai/warning/data/warning/map.json', 9000),
    fetchJsonSafe('https://www.jma.go.jp/bosai/typhoon/data/targetTc.json', 7000),
    fetchTextSafe('https://www.jma.go.jp/bosai/amedas/data/latest_time.txt', 7000),
    fetchJsonSafe('https://www.jma.go.jp/bosai/amedas/const/amedastable.json', 10000),
    fetchJsonSafe(aqiUrl, 9000),
    fetchJsonSafe('https://www.jma.go.jp/bosai/himawari/data/satimg/targetTimes_fd.json', 7000),
    fetchJsonSafe('https://www.jma.go.jp/bosai/jmatile/data/nowc/targetTimes_N2.json', 7000),
  ]);

  let quakes =
    quakesRes.status === 'fulfilled' && Array.isArray(quakesRes.value)
      ? normalizeP2PQuakes(quakesRes.value)
      : normalizeP2PQuakes(snapshotFallback?.quakesSnapshot || []);

  const tsunamis = tsunamiRes.status === 'fulfilled' && Array.isArray(tsunamiRes.value) ? tsunamiRes.value : [];

  let baseVolc = volListRes.status === 'fulfilled' ? volListRes.value : [];
  if (!baseVolc?.length) {
    try {
      const fb = await fetchJsonSafe('./data/jp-volcanoes-base.json', 5000);
      baseVolc = fb?.volcanoes || [];
    } catch {
      baseVolc = [];
    }
  }
  const warnVolc =
    volWarnRes.status === 'fulfilled' && Array.isArray(volWarnRes.value)
      ? volWarnRes.value
      : snapshotFallback?.volcanoWarningsSnapshot || [];
  const volcanoes = parseVolcanoes(baseVolc, warnVolc);

  const warningsByPref =
    warnMapRes.status === 'fulfilled' && Array.isArray(warnMapRes.value)
      ? parseJmaWarningMap(warnMapRes.value)
      : {};

  const typhoons = typhoonRes.status === 'fulfilled' && Array.isArray(typhoonRes.value) ? typhoonRes.value : [];

  let amedas = null;
  let amedasTimeStr = null;
  if (amedasTimeRes.status === 'fulfilled' && amedasTableRes.status === 'fulfilled') {
    amedasTimeStr = amedasTimeRes.value.trim();
    const digits = amedasTimeStr.replace(/[^0-9]/g, '').slice(0, 14);
    if (digits.length >= 12) {
      try {
        const mapData = await fetchJsonSafe(`https://www.jma.go.jp/bosai/amedas/data/map/${digits}.json`, 10000);
        amedas = processAmedasData(amedasTableRes.value, mapData);
      } catch {
        amedas = null;
      }
    }
  }

  const aqiByPref = {};
  if (aqiRes.status === 'fulfilled') {
    const arr = Array.isArray(aqiRes.value) ? aqiRes.value : [aqiRes.value];
    arr.forEach((entry, idx) => {
      const pref = JP_PREFECTURES[idx];
      if (!pref || !entry?.current) return;
      aqiByPref[pref.id] = {
        usAqi: entry.current.us_aqi,
        pm25: entry.current.pm2_5,
        uvIndex: entry.current.uv_index,
      };
    });
  }

  const himawariLatest =
    himawariRes.status === 'fulfilled' && Array.isArray(himawariRes.value) && himawariRes.value.length > 0
      ? himawariRes.value[himawariRes.value.length - 1]
      : snapshotFallback?.himawariLatest || null;

  const radarForecastTimes =
    radarN2Res.status === 'fulfilled' && Array.isArray(radarN2Res.value)
      ? radarN2Res.value.slice(0, 12)
      : snapshotFallback?.radarForecastTimes || [];

  return {
    status: {
      fetchedAt: new Date().toISOString(),
      amedasTime: amedasTimeStr,
      p2pquake: quakes.length > 0,
      jmaWarnings: warnMapRes.status === 'fulfilled',
      jmaVolcano: volcanoes.length > 0,
      jmaAmedas: Boolean(amedas),
      openMeteoAqi: Object.keys(aqiByPref).length > 0,
      himawari: Boolean(himawariLatest),
    },
    quakes,
    tsunamis,
    volcanoes,
    warningsByPref,
    typhoons,
    amedas,
    aqiByPref,
    himawariLatest,
    radarForecastTimes,
  };
}

// Fetch 9-day forecast + past 7-day history for a specific prefecture (Open-Meteo + JMA summary)
export async function fetchPrefectureForecast(prefId) {
  const pref = PREF_BY_ID[prefId] || PREF_BY_ID[13];
  const [omRes, jmaRes] = await Promise.allSettled([
    fetchJsonSafe(
      `https://api.open-meteo.com/v1/forecast?latitude=${pref.lat}&longitude=${pref.lng}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max&timezone=Asia%2FTokyo&past_days=7&forecast_days=9`,
      8000
    ),
    fetchJsonSafe(`https://www.jma.go.jp/bosai/forecast/data/forecast/${pref.jmaOfficeCode}.json`, 7000),
  ]);

  let jmaHeadline = '';
  let jmaPopToday = null;
  if (jmaRes.status === 'fulfilled' && Array.isArray(jmaRes.value) && jmaRes.value[0]?.timeSeries) {
    const ts0 = jmaRes.value[0].timeSeries[0]?.areas?.[0];
    if (ts0?.weathers?.[0]) jmaHeadline = ts0.weathers[0];
    const ts1 = jmaRes.value[0].timeSeries[1]?.areas?.[0];
    if (ts1?.pops?.[0] != null) jmaPopToday = ts1.pops[0];
  }

  const todayJst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(new Date());
  const daily = [];
  const history = [];
  if (omRes.status === 'fulfilled' && omRes.value?.daily?.time) {
    const d = omRes.value.daily;
    for (let i = 0; i < d.time.length; i++) {
      const row = {
        date: d.time[i],
        weatherCode: d.weather_code?.[i] ?? 0,
        tMax: d.temperature_2m_max?.[i] ?? null,
        tMin: d.temperature_2m_min?.[i] ?? null,
        rainSum: d.precipitation_sum?.[i] ?? null,
        popMax: d.precipitation_probability_max?.[i] ?? null,
        windMax: d.wind_speed_10m_max?.[i] ?? null,
      };
      if (row.date < todayJst) history.push(row);
      else daily.push(row);
    }
  }

  return {
    prefId: pref.id,
    jmaOfficeCode: pref.jmaOfficeCode,
    jmaHeadline,
    jmaPopToday,
    daily,
    history: history.reverse(),
  };
}

// Fetch USGS Japan-region historical earthquakes (7d or 30d, M>=2.5, up to 200 events)
export async function fetchUsgsJapanEarthquakes(days = 7) {
  const safeDays = Math.min(31, Math.max(1, Number(days) || 7));
  const end = new Date();
  const start = new Date(end.getTime() - safeDays * 86400 * 1000);
  const url =
    `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson` +
    `&starttime=${start.toISOString()}&endtime=${end.toISOString()}` +
    `&minlatitude=20&maxlatitude=46&minlongitude=122&maxlongitude=154` +
    `&minmagnitude=2.5&limit=150&orderby=time`;
  const data = await fetchJsonSafe(url, 9000);
  const feats = Array.isArray(data?.features) ? data.features : [];
  return feats.map((f) => {
    const p = f.properties || {};
    const c = f.geometry?.coordinates || [];
    return {
      id: `usgs_${f.id}`,
      time: p.time ? new Date(p.time).toISOString() : null,
      hypocenter: p.place || 'Japan Region',
      lat: Number(c[1]),
      lng: Number(c[0]),
      depthKm: Number.isFinite(Number(c[2])) ? Math.round(Number(c[2])) : 0,
      magnitude: Number(p.mag ?? 0),
      url: p.url || 'https://earthquake.usgs.gov/earthquakes/map/',
      source: 'USGS',
    };
  });
}

export function wmoCodeLabel(code) {
  if (code === 0) return { icon: '☀️', zh: '晴朗', ja: '晴れ', en: 'Clear' };
  if (code <= 3) return { icon: '⛅', zh: '晴時多雲', ja: '晴れ時々曇り', en: 'Partly Cloudy' };
  if (code <= 48) return { icon: '🌫️', zh: '霧 / 陰', ja: '霧・曇り', en: 'Foggy / Overcast' };
  if (code <= 67) return { icon: '🌧️', zh: '降雨', ja: '雨', en: 'Rain' };
  if (code <= 77) return { icon: '❄️', zh: '降雪', ja: '雪', en: 'Snow' };
  if (code <= 86) return { icon: '🌨️', zh: '陣雨 / 陣雪', ja: 'にわか雨・雪', en: 'Showers / Snow' };
  return { icon: '⛈️', zh: '雷暴', ja: '雷雨', en: 'Thunderstorm' };
}
