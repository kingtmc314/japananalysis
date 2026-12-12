// Vercel Serverless Function: Real-Time Japan Transit Telemetry Aggregator
// Free Keyless Live APIs:
//   1. ADS-B Open Data (adsb.fi + adsb.lol) -> Genuine live aircraft over Japan (GPS, alt, speed, heading, callsign)
//   2. JR West Official Train Guide API v3 (train-guide.westjr.co.jp) -> Live Kansai train positions & delays
//   3. ODPT Public API v4 (api-public.odpt.org) -> Live Tokyo Toei Subway / Sakura Tram / Nippori-Toneri / Toei Bus GPS
// Optional Free-Key Upgrade:
//   - Set ODPT_API_KEY on Vercel to unlock live ODPT train telemetry for Tokyo Metro, JR East & Kanto private rails.

import { metric } from '@vercel/functions';
import { JRW_KINKI_STATIONS, ODPT_TOEI_STATIONS } from '../src/data/liveTransitStations.js';

const AIRLINE_PREFIXES = {
  ANA: 'ANA 全日空',
  JAL: 'JAL 日本航空',
  SKY: 'Skymark 天馬航空',
  APJ: 'Peach 樂桃航空',
  JJP: 'Jetstar Japan 捷星日本',
  ADO: 'AIRDO 北海道國際航空',
  SNJ: 'Solaseed Air 亞洲天網',
  SFJ: 'StarFlyer 星悅航空',
  FDA: 'Fuji Dream 富士夢幻航空',
  JTA: 'JTA 日本越洋航空',
  RAC: 'RAC 琉球空中通勤',
  JAC: 'JAC 日本空中通勤',
  IBX: 'IBEX 航空',
  ORC: 'ORC 東方空橋',
  SJO: 'Spring Japan 春秋日本',
  TZP: 'ZIPAIR Tokyo',
  AJX: 'Air Japan',
  NCA: 'NCA 日本貨物航空',
  CPA: 'Cathay Pacific 國泰航空',
  HKE: 'HK Express 香港快運',
  EVA: 'EVA Air 長榮航空',
  CAL: 'China Airlines 中華航空',
  SJX: 'STARLUX 星宇航空',
  TTW: 'Tigerair Taiwan 台灣虎航',
  KAL: 'Korean Air 大韓航空',
  AAR: 'Asiana 韓亞航空',
  JNA: 'Jin Air 真航空',
  TWB: 'T’way Air 德威航空',
  JJA: 'Jeju Air 濟州航空',
  CCA: 'Air China 中國國際航空',
  CES: 'China Eastern 中國東方航空',
  CSN: 'China Southern 中國南方航空',
  SIA: 'Singapore Airlines 新加坡航空',
  THA: 'Thai Airways 泰國國際航空',
  UAL: 'United Airlines 聯合航空',
  DAL: 'Delta Air Lines 達美航空',
  AAL: 'American Airlines 美國航空',
  FDX: 'FedEx Express 聯邦快遞',
  UPS: 'UPS Airlines',
  GTI: 'Atlas Air Cargo',
  CLX: 'Cargolux',
};

const JP_CARRIERS = new Set([
  'ANA', 'JAL', 'SKY', 'APJ', 'JJP', 'ADO', 'SNJ', 'SFJ', 'FDA',
  'JTA', 'RAC', 'JAC', 'IBX', 'ORC', 'SJO', 'TZP', 'AJX', 'NCA',
]);

const JRW_LINES = [
  { slug: 'kansaiairport', name: 'JR 関西空港線', color: '#0072bc', urbanCode: 'HARUKA' },
  { slug: 'osakaloop', name: 'JR 大阪環状線', color: '#e60012', urbanCode: 'OSAKA_LOOP' },
  { slug: 'kyoto', name: 'JR 京都線', color: '#0072bc' },
  { slug: 'kobesanyo', name: 'JR 神戸線', color: '#0072bc' },
  { slug: 'hanwahagoromo', name: 'JR 阪和線', color: '#f39800' },
  { slug: 'yamatoji', name: 'JR 大和路線', color: '#00a650' },
  { slug: 'takarazuka', name: 'JR 宝塚線', color: '#ffcb05' },
  { slug: 'nara', name: 'JR 奈良線', color: '#a5673f' },
  { slug: 'osakahigashi', name: 'JR おおさか東線', color: '#3b7396' },
  { slug: 'yumesaki', name: 'JR ゆめ咲線', color: '#003893' },
];

const ODPT_RAILWAY_META = {
  'odpt.Railway:Toei.Asakusa': { name: '都営浅草線', color: '#e85298', modeKey: 'metro' },
  'odpt.Railway:Toei.Mita': { name: '都営三田線', color: '#0079c2', modeKey: 'metro' },
  'odpt.Railway:Toei.Shinjuku': { name: '都営新宿線', color: '#6cbb5a', modeKey: 'metro' },
  'odpt.Railway:Toei.Oedo': { name: '都営大江戸線', color: '#b6007a', modeKey: 'metro' },
  'odpt.Railway:Toei.Arakawa': { name: '東京さくらトラム（都電荒川線）', color: '#ec4899', modeKey: 'lrt_tram' },
  'odpt.Railway:Toei.NipporiToneri': { name: '日暮里・舎人ライナー', color: '#0891b2', modeKey: 'mono_other' },
};

async function fetchJson(url, timeoutMs = 5500, headers = {}) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'JPPulse/3.1 (https://japananalysis.vercel.app)',
      Accept: 'application/json',
      ...headers,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchLiveAircraft() {
  const startedAt = performance.now();
  const [eastRes, westRes] = await Promise.allSettled([
    fetchJson('https://opendata.adsb.fi/api/v3/lat/35.8/lon/138.8/dist/250', 5000),
    fetchJson('https://api.adsb.lol/v2/point/33.5/131.5/250', 5500),
  ]);

  const byHex = new Map();
  let okCount = 0;
  for (const res of [eastRes, westRes]) {
    if (res.status === 'fulfilled' && Array.isArray(res.value?.ac)) {
      okCount += 1;
      for (const ac of res.value.ac) {
        const hex = String(ac?.hex || '').trim().toLowerCase();
        const lat = Number(ac?.lat);
        const lon = Number(ac?.lon);
        if (!hex || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        if (lat < 23.5 || lat > 46.5 || lon < 122.0 || lon > 150.5) continue;
        if (ac.alt_baro === 'ground') continue;
        const gsKt = Number(ac.gs ?? 0);
        const altFt = Number(ac.alt_baro ?? ac.alt_geom ?? 0);
        if (gsKt < 40 && altFt < 500) continue;
        if (!byHex.has(hex)) byHex.set(hex, ac);
      }
    }
  }

  metric('jp_transit.fetch', 1, { provider: 'adsb', outcome: okCount > 0 ? 'success' : 'error' });

  const list = [...byHex.values()]
    .map((ac) => {
      const flight = String(ac.flight || '').trim();
      const prefix = flight.slice(0, 3).toUpperCase();
      const operator = AIRLINE_PREFIXES[prefix] || (prefix ? `${prefix} Aviation` : 'ADS-B Aircraft');
      const gsKt = Number(ac.gs ?? 0);
      const altFt = Number.isFinite(Number(ac.alt_baro)) ? Math.round(Number(ac.alt_baro)) : 0;
      const track = Number.isFinite(Number(ac.track)) ? Math.round(Number(ac.track)) : 0;
      const baroRate = Number.isFinite(Number(ac.baro_rate)) ? Math.round(Number(ac.baro_rate)) : 0;
      return {
        id: `adsb_${String(ac.hex).trim().toLowerCase()}`,
        hex: String(ac.hex).trim().toLowerCase(),
        callsign: flight || ac.r || String(ac.hex).toUpperCase(),
        reg: ac.r || '',
        aircraftType: ac.t || '',
        aircraftDesc: ac.desc || ac.t || 'Aircraft',
        operator,
        isJpCarrier: JP_CARRIERS.has(prefix),
        lat: Number(Number(ac.lat).toFixed(4)),
        lng: Number(Number(ac.lon).toFixed(4)),
        altFt: Math.max(0, altFt),
        speedKmh: Math.round(gsKt * 1.852),
        speedKt: Math.round(gsKt),
        heading: track,
        vRateFpm: baroRate,
        squawk: ac.squawk || '',
        seenSec: Number.isFinite(Number(ac.seen_pos)) ? Math.round(Number(ac.seen_pos)) : 0,
      };
    })
    .sort((a, b) => Number(b.isJpCarrier) - Number(a.isJpCarrier) || b.altFt - a.altFt)
    .slice(0, 100);

  return {
    ok: okCount > 0,
    durationMs: Math.round(performance.now() - startedAt),
    items: list,
  };
}

function resolveJrWestPos(posStr) {
  if (!posStr || typeof posStr !== 'string') return null;
  const parts = posStr.split('_');
  if (parts.length !== 2) return null;
  const [c1, c2] = parts;
  const st1 = JRW_KINKI_STATIONS[c1];
  const st2 = c2 && c2 !== '####' ? JRW_KINKI_STATIONS[c2] : null;
  if (st1 && st2) {
    return {
      lat: Number(((st1[1] + st2[1]) / 2).toFixed(4)),
      lng: Number(((st1[2] + st2[2]) / 2).toFixed(4)),
      fromStation: st1[0],
      toStation: st2[0],
      atStation: false,
    };
  }
  if (st1) {
    return {
      lat: st1[1],
      lng: st1[2],
      fromStation: st1[0],
      toStation: st1[0],
      atStation: true,
    };
  }
  if (st2) {
    return {
      lat: st2[1],
      lng: st2[2],
      fromStation: st2[0],
      toStation: st2[0],
      atStation: true,
    };
  }
  return null;
}

async function fetchJrWestTrains() {
  const startedAt = performance.now();
  const results = await Promise.allSettled(
    JRW_LINES.map(async (cfg) => {
      const data = await fetchJson(`https://www.train-guide.westjr.co.jp/api/v3/${cfg.slug}.json`, 5000);
      return { cfg, data };
    })
  );

  const trains = [];
  const seenNo = new Set();
  let okLines = 0;

  for (const r of results) {
    if (r.status !== 'fulfilled' || !r.value?.data) continue;
    okLines += 1;
    const { cfg, data } = r.value;
    const updateMs = Date.parse(data.update || '') || Date.now();
    const rawList = Array.isArray(data.trains) ? data.trains : [];

    for (const tr of rawList) {
      // Filter out stale / parked trains after midnight service cutoff (>25 min since last movement/stopTime)
      if (tr.stopTime) {
        const stopMs = Date.parse(tr.stopTime);
        if (Number.isFinite(stopMs) && updateMs - stopMs > 25 * 60 * 1000) {
          continue;
        }
      }
      const loc = resolveJrWestPos(tr.pos);
      if (!loc) continue;
      const dedupeKey = `${tr.no || ''}_${cfg.slug}`;
      if (seenNo.has(dedupeKey)) continue;
      seenNo.add(dedupeKey);

      const destText = typeof tr.dest === 'object' ? tr.dest?.text || '' : String(tr.dest || '');
      const svcType = tr.nickname || tr.displayType || '普通';
      trains.push({
        id: `jrw_${cfg.slug}_${tr.no || trains.length}`,
        source: 'JR西日本公式API',
        operator: 'JR西日本',
        lineSlug: cfg.slug,
        lineName: cfg.name,
        urbanCode: cfg.urbanCode || null,
        modeKey: 'jr',
        color: cfg.color,
        trainNo: String(tr.no || ''),
        serviceType: svcType,
        dest: destText,
        delayMinutes: Number(tr.delayMinutes || 0),
        cars: Number(tr.numberOfCars || 0) || null,
        direction: tr.direction === 1 ? 'down' : 'up',
        lat: loc.lat,
        lng: loc.lng,
        fromStation: loc.fromStation,
        toStation: loc.toStation,
        atStation: loc.atStation,
      });
    }
  }

  metric('jp_transit.fetch', 1, { provider: 'jrwest', outcome: okLines > 0 ? 'success' : 'error' });

  return {
    ok: okLines > 0,
    linesChecked: okLines,
    durationMs: Math.round(performance.now() - startedAt),
    items: trains.slice(0, 90),
  };
}

async function fetchOdptPublicLive() {
  const startedAt = performance.now();
  const [trainRes, busRes] = await Promise.allSettled([
    fetchJson('https://api-public.odpt.org/api/v4/odpt:Train?odpt:operator=odpt.Operator:Toei', 5000),
    fetchJson('https://api-public.odpt.org/api/v4/odpt:Bus?odpt:operator=odpt.Operator:Toei', 5000),
  ]);

  const trains = [];
  const buses = [];
  let ok = false;

  if (trainRes.status === 'fulfilled' && Array.isArray(trainRes.value)) {
    ok = true;
    for (const tr of trainRes.value) {
      const rwId = tr['odpt:railway'] || '';
      const meta = ODPT_RAILWAY_META[rwId] || { name: rwId.split(':').pop() || '都営線', color: '#0079c2', modeKey: 'metro' };
      const fromSt = ODPT_TOEI_STATIONS[tr['odpt:fromStation']];
      const toSt = ODPT_TOEI_STATIONS[tr['odpt:toStation']];
      let lat = null;
      let lng = null;
      if (fromSt && toSt) {
        lat = Number(((fromSt[1] + toSt[1]) / 2).toFixed(4));
        lng = Number(((fromSt[2] + toSt[2]) / 2).toFixed(4));
      } else if (fromSt) {
        lat = fromSt[1];
        lng = fromSt[2];
      } else if (toSt) {
        lat = toSt[1];
        lng = toSt[2];
      }
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const destRaw = Array.isArray(tr['odpt:destinationStation']) ? tr['odpt:destinationStation'][0] : '';
      const destSt = ODPT_TOEI_STATIONS[destRaw];
      trains.push({
        id: `odpt_${tr['owl:sameAs'] || tr['odpt:trainNumber'] || trains.length}`,
        source: 'ODPT 都営公式API',
        operator: '東京都交通局',
        lineName: meta.name,
        modeKey: meta.modeKey,
        color: meta.color,
        trainNo: String(tr['odpt:trainNumber'] || ''),
        serviceType: String(tr['odpt:trainType'] || '').split('.').pop() || '普通',
        dest: destSt ? destSt[0] : String(destRaw || '').split('.').pop() || '',
        delayMinutes: Math.round(Number(tr['odpt:delay'] || 0) / 60),
        lat,
        lng,
        fromStation: fromSt ? fromSt[0] : '',
        toStation: toSt ? toSt[0] : fromSt ? fromSt[0] : '',
        atStation: !toSt,
      });
    }
  }

  if (busRes.status === 'fulfilled' && Array.isArray(busRes.value)) {
    ok = true;
    for (const b of busRes.value) {
      const lat = Number(b['geo:lat']);
      const lng = Number(b['geo:long']);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const routeCode = String(b['odpt:busroutePattern'] || '').split(':')[1] || '都営バス';
      buses.push({
        id: `odpt_bus_${b['odpt:busNumber'] || buses.length}`,
        source: 'ODPT 都営バスGPS',
        operator: '都営バス',
        lineName: routeCode.replace(/^Toei\./, '').split('.')[0] || '都営バス',
        busNo: String(b['odpt:busNumber'] || ''),
        lat: Number(lat.toFixed(5)),
        lng: Number(lng.toFixed(5)),
        heading: Number.isFinite(Number(b['odpt:azimuth'])) ? Math.round(Number(b['odpt:azimuth'])) : 0,
      });
      if (buses.length >= 45) break;
    }
  }

  // Optional free-key ODPT upgrade if ODPT_API_KEY env var is configured on Vercel
  const odptKey = process.env.ODPT_API_KEY;
  let odptKeyActive = false;
  if (odptKey) {
    try {
      const extraTrains = await fetchJson(
        `https://api.odpt.org/api/v4/odpt:Train?acl:consumerKey=${encodeURIComponent(odptKey)}`,
        5000
      );
      if (Array.isArray(extraTrains)) {
        odptKeyActive = true;
        // Count availability for UI telemetry; detailed station coords resolved via ODPT_TOEI_STATIONS when matched
        for (const tr of extraTrains.slice(0, 60)) {
          const fromSt = ODPT_TOEI_STATIONS[tr['odpt:fromStation']];
          if (!fromSt) continue;
          trains.push({
            id: `odptk_${tr['owl:sameAs'] || trains.length}`,
            source: 'ODPT API',
            operator: String(tr['odpt:operator'] || '').split(':').pop() || 'ODPT',
            lineName: String(tr['odpt:railway'] || '').split(':').pop() || 'ODPT',
            modeKey: 'metro',
            color: '#2563eb',
            trainNo: String(tr['odpt:trainNumber'] || ''),
            serviceType: String(tr['odpt:trainType'] || '').split('.').pop() || '普通',
            dest: String((tr['odpt:destinationStation'] || [])[0] || '').split('.').pop() || '',
            delayMinutes: Math.round(Number(tr['odpt:delay'] || 0) / 60),
            lat: fromSt[1],
            lng: fromSt[2],
            fromStation: fromSt[0],
            toStation: fromSt[0],
            atStation: true,
          });
        }
      }
    } catch {
      // ignore optional key failure
    }
  }

  metric('jp_transit.fetch', 1, { provider: 'odpt', outcome: ok ? 'success' : 'error' });

  return {
    ok,
    odptKeyActive,
    durationMs: Math.round(performance.now() - startedAt),
    trains: trains.slice(0, 80),
    buses,
  };
}

export default async function handler(req, res) {
  const startedAt = performance.now();
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');

  try {
    const [adsb, jrWest, odpt] = await Promise.all([
      fetchLiveAircraft(),
      fetchJrWestTrains(),
      fetchOdptPublicLive(),
    ]);

    const trains = [...jrWest.items, ...odpt.trains];
    const aircraft = adsb.items;
    const buses = odpt.buses;

    metric('jp_transit.vehicles_total', aircraft.length, { mode: 'aircraft' });
    metric('jp_transit.vehicles_total', trains.length, { mode: 'rail' });
    metric('jp_transit.vehicles_total', buses.length, { mode: 'bus' });
    metric('jp_transit.duration_ms', Math.round(performance.now() - startedAt), { outcome: 'success' });

    const jst = new Date(Date.now() + 9 * 3600 * 1000);
    const updatedAtJst = `${jst.getUTCFullYear()}-${String(jst.getUTCMonth() + 1).padStart(2, '0')}-${String(jst.getUTCDate()).padStart(2, '0')} ${String(jst.getUTCHours()).padStart(2, '0')}:${String(jst.getUTCMinutes()).padStart(2, '0')}:${String(jst.getUTCSeconds()).padStart(2, '0')} JST`;

    res.status(200).json({
      fetchedAtMs: Date.now(),
      updatedAtJst,
      sources: {
        adsb: { ok: adsb.ok, count: aircraft.length, label: 'ADS-B (adsb.fi / adsb.lol)' },
        jrWest: { ok: jrWest.ok, count: jrWest.items.length, lines: jrWest.linesChecked, label: 'JR西日本公式API v3' },
        odpt: { ok: odpt.ok, trainCount: odpt.trains.length, busCount: buses.length, keyActive: odpt.odptKeyActive, label: 'ODPT 都営公式API v4' },
      },
      aircraft,
      trains,
      buses,
    });
  } catch (err) {
    metric('jp_transit.duration_ms', Math.round(performance.now() - startedAt), { outcome: 'error' });
    res.status(500).json({ error: err?.message || 'Transit live fetch failed' });
  }
}
