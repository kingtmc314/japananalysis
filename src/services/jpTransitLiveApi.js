// Client-Side Live Japan Transit Telemetry Service
// Tier 1: /api/jp-transit-live (Vercel Serverless Aggregator: ADS-B live aircraft + JR West live trains + ODPT live trains/buses)
// Tier 2 (Static GitHub Pages fallback): Direct CORS-enabled ODPT Public API v4 (Toei Subway, Arakawa Tram, Nippori-Toneri, Toei Bus GPS)

import { ODPT_TOEI_STATIONS } from '../data/liveTransitStations';

const ODPT_RAILWAY_META = {
  'odpt.Railway:Toei.Asakusa': { name: '都営浅草線', color: '#e85298', modeKey: 'metro' },
  'odpt.Railway:Toei.Mita': { name: '都営三田線', color: '#0079c2', modeKey: 'metro' },
  'odpt.Railway:Toei.Shinjuku': { name: '都営新宿線', color: '#6cbb5a', modeKey: 'metro' },
  'odpt.Railway:Toei.Oedo': { name: '都営大江戸線', color: '#b6007a', modeKey: 'metro' },
  'odpt.Railway:Toei.Arakawa': { name: '東京さくらトラム（都電荒川線）', color: '#ec4899', modeKey: 'lrt_tram' },
  'odpt.Railway:Toei.NipporiToneri': { name: '日暮里・舎人ライナー', color: '#0891b2', modeKey: 'mono_other' },
};

async function fetchJsonTimeout(url, timeoutMs = 6000) {
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('json')) throw new Error('Non-JSON response');
    return await res.json();
  } finally {
    clearTimeout(tid);
  }
}

async function fetchDirectOdptFallback() {
  const [trainRes, busRes] = await Promise.allSettled([
    fetchJsonTimeout('https://api-public.odpt.org/api/v4/odpt:Train?odpt:operator=odpt.Operator:Toei', 6000),
    fetchJsonTimeout('https://api-public.odpt.org/api/v4/odpt:Bus?odpt:operator=odpt.Operator:Toei', 6000),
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
    for (const b of busRes.value.slice(0, 45)) {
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
    }
  }

  return {
    fetchedAtMs: Date.now(),
    mode: 'direct_cors',
    sources: {
      adsb: { ok: false, count: 0, label: 'ADS-B (Vercel Serverless)' },
      jrWest: { ok: false, count: 0, lines: 0, label: 'JR西日本公式API (Vercel Serverless)' },
      odpt: { ok, trainCount: trains.length, busCount: buses.length, keyActive: false, label: 'ODPT 都営公式API v4' },
    },
    aircraft: [],
    trains,
    buses,
  };
}

export async function fetchJpTransitLive() {
  // 1. Primary: Same-origin Vercel Serverless endpoint (/api/jp-transit-live)
  try {
    const data = await fetchJsonTimeout('/api/jp-transit-live', 7500);
    if (data && (Array.isArray(data.aircraft) || Array.isArray(data.trains))) {
      return { ...data, mode: 'vercel_api' };
    }
  } catch {
    // Expected on static GitHub Pages or local Vite dev without vercel dev
  }

  // 2. Fallback: Direct browser CORS ODPT Public API v4
  try {
    return await fetchDirectOdptFallback();
  } catch {
    return {
      fetchedAtMs: Date.now(),
      mode: 'offline',
      sources: {
        adsb: { ok: false, count: 0 },
        jrWest: { ok: false, count: 0 },
        odpt: { ok: false, trainCount: 0, busCount: 0 },
      },
      aircraft: [],
      trains: [],
      buses: [],
    };
  }
}
