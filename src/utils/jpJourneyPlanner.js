// Multimodal Japan Journey & Fare Calculator:
// 1. Shinkansen Shortest-Path Graph across all 10 Shinkansen lines + local transfer
// 2. Domestic Flight Option (between nearest airports + airport rail access)
// 3. Highway / Expressway Driving & ETC Toll Estimate

import { JP_AIRPORTS } from '../data/jpPoisData';
import {
  ALL_SHINKANSEN_LINES,
  SHINKANSEN_LINE_BY_CODE,
  SHINKANSEN_STATION_LIST,
  SHINKANSEN_STATIONS,
} from '../data/shinkansenData';
import { haversineKm } from './metrics';

// Build bidirectional weighted graph of all Shinkansen stations
function buildShinkansenGraph() {
  const adj = {};
  const addEdge = (u, v, lineCode, distKm, mins) => {
    if (!adj[u]) adj[u] = [];
    adj[u].push({ to: v, lineCode, distKm, mins });
  };

  ALL_SHINKANSEN_LINES.forEach((line) => {
    const avgKmh = line.maxSpeedKmh >= 300 ? 225 : line.maxSpeedKmh >= 260 ? 195 : 110;
    for (let i = 0; i < line.stationIds.length - 1; i++) {
      const a = line.stationIds[i];
      const b = line.stationIds[i + 1];
      const stA = SHINKANSEN_STATIONS[a];
      const stB = SHINKANSEN_STATIONS[b];
      if (!stA || !stB) continue;
      const straight = haversineKm([stA.lat, stA.lng], [stB.lat, stB.lng]);
      const trackKm = Math.max(12, straight * 1.16);
      const mins = Math.max(8, (trackKm / avgKmh) * 60 + 2);
      addEdge(a, b, line.code, trackKm, mins);
      addEdge(b, a, line.code, trackKm, mins);
    }
  });

  // Note: Nishi-Kyushu Shinkansen connects to Hakata via Relay Kamome (Takeo-Onsen <-> Hakata ~58m)
  if (SHINKANSEN_STATIONS.TAKEOONSEN && SHINKANSEN_STATIONS.HAKATA) {
    const relayKm = haversineKm(
      [SHINKANSEN_STATIONS.TAKEOONSEN.lat, SHINKANSEN_STATIONS.TAKEOONSEN.lng],
      [SHINKANSEN_STATIONS.HAKATA.lat, SHINKANSEN_STATIONS.HAKATA.lng]
    ) * 1.25;
    addEdge('TAKEOONSEN', 'HAKATA', 'RELAY_KAMOME', relayKm, 58);
    addEdge('HAKATA', 'TAKEOONSEN', 'RELAY_KAMOME', relayKm, 58);
  }

  return adj;
}

const SHINKANSEN_GRAPH = buildShinkansenGraph();

function findNearestStations(point, count = 2) {
  return SHINKANSEN_STATION_LIST.map((st) => ({
    station: st,
    distKm: haversineKm([point.lat, point.lng], [st.lat, st.lng]),
  }))
    .sort((a, b) => a.distKm - b.distKm)
    .slice(0, count);
}

function findNearestAirport(point) {
  return JP_AIRPORTS.map((ap) => ({
    airport: ap,
    distKm: haversineKm([point.lat, point.lng], [ap.lat, ap.lng]),
  })).sort((a, b) => a.distKm - b.distKm)[0];
}

function shortestShinkansenPath(startId, endId) {
  const dist = {};
  const prev = {};
  const visited = new Set();
  Object.keys(SHINKANSEN_GRAPH).forEach((k) => {
    dist[k] = Infinity;
  });
  dist[startId] = 0;

  while (true) {
    let u = null;
    let best = Infinity;
    for (const k of Object.keys(dist)) {
      if (!visited.has(k) && dist[k] < best) {
        best = dist[k];
        u = k;
      }
    }
    if (!u || u === endId || best === Infinity) break;
    visited.add(u);

    const prevLine = prev[u]?.lineCode;
    for (const edge of SHINKANSEN_GRAPH[u] || []) {
      const transferPenalty = prevLine && prevLine !== edge.lineCode ? 14 : 0;
      const alt = dist[u] + edge.mins + transferPenalty;
      if (alt < (dist[edge.to] ?? Infinity)) {
        dist[edge.to] = alt;
        prev[edge.to] = { from: u, lineCode: edge.lineCode, distKm: edge.distKm, mins: edge.mins };
      }
    }
  }

  if (!Number.isFinite(dist[endId])) return null;
  const hops = [];
  let curr = endId;
  while (curr !== startId && prev[curr]) {
    const p = prev[curr];
    hops.unshift({ from: p.from, to: curr, lineCode: p.lineCode, distKm: p.distKm, mins: p.mins });
    curr = p.from;
  }
  return { totalMins: dist[endId], hops };
}

function estimateShinkansenFareJpy(trackKm, lineCodes = []) {
  // Approximate JR Shinkansen base fare + reserved limited express surcharge
  const base = Math.round(trackKm * 18.5 + 850);
  const express = Math.round(Math.min(12500, 1800 + trackKm * 8.2));
  const total = Math.round((base + express) / 100) * 100;
  const usesTokaidoNozomi = lineCodes.includes('TOKAIDO') || lineCodes.includes('SANYO');
  return {
    fareJpy: Math.max(1800, total),
    jrPassNoteZh: usesTokaidoNozomi
      ? 'JR Pass 全國版可搭 ひかり/さくら (のぞみ/みずほ需補加價)'
      : 'JR Pass 全國版及對應區域周遊券全線適用',
    jrPassNoteEn: usesTokaidoNozomi
      ? 'JR Pass covers Hikari/Sakura (Nozomi/Mizuho requires add-on)'
      : 'Fully covered by JR Pass & regional passes',
  };
}

export function planJapanJourney(origin, dest) {
  if (!origin || !dest) return [];

  const directKm = haversineKm([origin.lat, origin.lng], [dest.lat, dest.lng]);
  const options = [];

  // 1. Shinkansen / Rail Option
  const origNear = findNearestStations(origin, 2);
  const destNear = findNearestStations(dest, 2);
  let bestRail = null;

  for (const oCand of origNear) {
    for (const dCand of destNear) {
      if (oCand.station.id === dCand.station.id) continue;
      if (oCand.distKm > 140 || dCand.distKm > 140) continue; // e.g., Okinawa has no Shinkansen
      const path = shortestShinkansenPath(oCand.station.id, dCand.station.id);
      if (!path) continue;
      const accessMins = Math.round((oCand.distKm + dCand.distKm) * 1.45);
      const totalMins = Math.round(path.totalMins + accessMins);
      if (!bestRail || totalMins < bestRail.totalMins) {
        bestRail = { oCand, dCand, path, accessMins, totalMins };
      }
    }
  }

  if (bestRail) {
    const { oCand, dCand, path, accessMins, totalMins } = bestRail;
    const trackKm = path.hops.reduce((s, h) => s + h.distKm, 0);
    const linesUsed = [];
    path.hops.forEach((h) => {
      if (linesUsed[linesUsed.length - 1] !== h.lineCode) linesUsed.push(h.lineCode);
    });
    const fareInfo = estimateShinkansenFareJpy(trackKm, linesUsed);

    // Group hops into leg segments
    const segments = [];
    if (oCand.distKm > 1.2) {
      segments.push({
        mode: 'access',
        zh: `在來線 / 接駁往 ${oCand.station.zh}站`,
        en: `Local transit to ${oCand.station.en}`,
        mins: Math.round(oCand.distKm * 1.45),
        coords: [[origin.lat, origin.lng], [oCand.station.lat, oCand.station.lng]],
        color: '#64748b',
      });
    }

    let curSeg = null;
    path.hops.forEach((h) => {
      const fromSt = SHINKANSEN_STATIONS[h.from];
      const toSt = SHINKANSEN_STATIONS[h.to];
      const lineMeta = SHINKANSEN_LINE_BY_CODE[h.lineCode] || {
        zh: 'JR 特急接駁 (Relay Kamome)',
        en: 'JR Relay Limited Express',
        color: '#0f766e',
      };
      if (!curSeg || curSeg.lineCode !== h.lineCode) {
        if (curSeg) segments.push(curSeg);
        curSeg = {
          mode: 'shinkansen',
          lineCode: h.lineCode,
          zh: `${lineMeta.zh}（${fromSt.zh} → ${toSt.zh}）`,
          en: `${lineMeta.en} (${fromSt.en} → ${toSt.en})`,
          fromZh: fromSt.zh,
          toZh: toSt.zh,
          mins: h.mins,
          stops: 1,
          coords: [[fromSt.lat, fromSt.lng], [toSt.lat, toSt.lng]],
          color: lineMeta.color,
        };
      } else {
        curSeg.toZh = toSt.zh;
        curSeg.zh = `${lineMeta.zh}（${curSeg.fromZh} → ${toSt.zh}）`;
        curSeg.en = `${lineMeta.en} (${curSeg.en.split('(')[1].split('→')[0].trim()} → ${toSt.en})`;
        curSeg.mins += h.mins;
        curSeg.stops += 1;
        curSeg.coords.push([toSt.lat, toSt.lng]);
      }
    });
    if (curSeg) segments.push(curSeg);

    if (dCand.distKm > 1.2) {
      segments.push({
        mode: 'access',
        zh: `${dCand.station.zh}站轉乘往目的地`,
        en: `Transfer from ${dCand.station.en}`,
        mins: Math.round(dCand.distKm * 1.45),
        coords: [[dCand.station.lat, dCand.station.lng], [dest.lat, dest.lng]],
        color: '#64748b',
      });
    }

    options.push({
      id: 'shinkansen',
      mode: 'rail',
      badgeZh: '新幹線推薦',
      badgeEn: 'Shinkansen',
      titleZh: `${oCand.station.zh} → ${dCand.station.zh}`,
      titleEn: `${oCand.station.en} → ${dCand.station.en}`,
      totalMins,
      distanceKm: Math.round(trackKm + oCand.distKm + dCand.distKm),
      fareJpy: fareInfo.fareJpy,
      noteZh: fareInfo.jrPassNoteZh,
      noteEn: fareInfo.jrPassNoteEn,
      transfers: Math.max(0, linesUsed.length - 1),
      accessMins,
      segments,
      polyline: segments.flatMap((s) => s.coords),
      color: '#0066cc',
    });
  }

  // 2. Domestic Flight Option (recommended when directKm >= 260 km or involves Hokkaido/Okinawa)
  const oAp = findNearestAirport(origin);
  const dAp = findNearestAirport(dest);
  if (oAp && dAp && oAp.airport.icao !== dAp.airport.icao && directKm >= 220) {
    const airKm = haversineKm([oAp.airport.lat, oAp.airport.lng], [dAp.airport.lat, dAp.airport.lng]);
    const flightMins = Math.round(35 + (airKm / 780) * 60);
    const groundAccessMins = Math.round(oAp.distKm * 1.3 + dAp.distKm * 1.3 + 55); // check-in + security buffer
    const totalMins = flightMins + groundAccessMins;
    const fareJpy = Math.round((9500 + airKm * 16) / 500) * 500;
    const midLat = (oAp.airport.lat + dAp.airport.lat) / 2 + Math.min(2.2, airKm * 0.0012);
    const midLng = (oAp.airport.lng + dAp.airport.lng) / 2;

    options.push({
      id: 'flight',
      mode: 'flight',
      badgeZh: '日本國內航線',
      badgeEn: 'Domestic Flight',
      titleZh: `${oAp.airport.iata} ${oAp.airport.zh} → ${dAp.airport.iata} ${dAp.airport.zh}`,
      titleEn: `${oAp.airport.iata} → ${dAp.airport.iata} Air Corridor`,
      totalMins,
      distanceKm: Math.round(airKm),
      fareJpy,
      noteZh: `純飛行約 ${flightMins} 分（含機場安檢及接駁約 +${groundAccessMins} 分 · ANA/JAL/LCC）`,
      noteEn: `Flight ~${flightMins}m (+${groundAccessMins}m airport buffer & transit)`,
      transfers: 1,
      segments: [
        {
          mode: 'access',
          zh: `前往 ${oAp.airport.zh} (${oAp.airport.iata})`,
          en: `To ${oAp.airport.en}`,
          mins: Math.round(oAp.distKm * 1.3 + 40),
          coords: [[origin.lat, origin.lng], [oAp.airport.lat, oAp.airport.lng]],
          color: '#64748b',
        },
        {
          mode: 'flight',
          zh: `國內線航班 ${oAp.airport.iata} → ${dAp.airport.iata}`,
          en: `Flight ${oAp.airport.iata} → ${dAp.airport.iata}`,
          mins: flightMins,
          coords: [[oAp.airport.lat, oAp.airport.lng], [midLat, midLng], [dAp.airport.lat, dAp.airport.lng]],
          color: '#0284c7',
        },
        {
          mode: 'access',
          zh: `${dAp.airport.iata} 機場快線往目的地`,
          en: `From ${dAp.airport.en}`,
          mins: Math.round(dAp.distKm * 1.3 + 15),
          coords: [[dAp.airport.lat, dAp.airport.lng], [dest.lat, dest.lng]],
          color: '#64748b',
        },
      ],
      polyline: [
        [origin.lat, origin.lng],
        [oAp.airport.lat, oAp.airport.lng],
        [midLat, midLng],
        [dAp.airport.lat, dAp.airport.lng],
        [dest.lat, dest.lng],
      ],
      color: '#0284c7',
    });
  }

  // 3. Expressway Driving / Highway Bus Option (unless separated from Okinawa)
  const involvesOkinawa = (origin.lat < 28 && dest.lat > 29) || (dest.lat < 28 && origin.lat > 29);
  if (!involvesOkinawa) {
    const roadKm = Math.max(8, Math.round(directKm * 1.24));
    const driveMins = Math.round((roadKm / 76) * 60 + 10);
    const etcToll = Math.round((450 + roadKm * 23) / 50) * 50;

    options.push({
      id: 'drive',
      mode: 'drive',
      badgeZh: '高速公路 / 自駕・高速巴士',
      badgeEn: 'Expressway / Highway Bus',
      titleZh: `全國高速道路（ETC 預估）`,
      titleEn: `Expressway Drive (~${roadKm} km)`,
      totalMins: driveMins,
      distanceKm: roadKm,
      fareJpy: etcToll,
      noteZh: `ETC 過路費預估 ¥${etcToll.toLocaleString()}（未計油資；高速巴士約此價 65–85%）`,
      noteEn: `Est. ETC Toll ¥${etcToll.toLocaleString()} (Highway bus ~65–85%)`,
      transfers: 0,
      segments: [
        {
          mode: 'drive',
          zh: `NEXCO 高速道路直達估算 (${roadKm} km)`,
          en: `Expressway Route (${roadKm} km)`,
          mins: driveMins,
          coords: [[origin.lat, origin.lng], [dest.lat, dest.lng]],
          color: '#0d9488',
        },
      ],
      polyline: [[origin.lat, origin.lng], [dest.lat, dest.lng]],
      color: '#0d9488',
    });
  }

  return options.sort((a, b) => a.totalMins - b.totalMins);
}
