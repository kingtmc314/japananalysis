// Japan Norikae Annai Pro (乗換案内) Multi-Modal Routing Engine
// Supports:
// - 9,500+ OSM Station Graph (Local Rail, Metro, Private, LRT, Monorail)
// - All 10 Shinkansen Corridors + JR Limited Express / Relay Services
// - Intercity Highway Express & Night Buses (高速バス)
// - Domestic Trunk Flights + Airport Rail Access
// - Maritime Ferries & Expressway ETC Drive
// - Depart/Arrive/First/Last timing, Early/Cheap/Easy (早/安/楽) ranking,
//   IC vs Cash fares, Non-Reserved / Reserved / Green Car, JR Pass (Nozomi/Mizuho toggle),
//   Via Waypoint stitching, Train shift (-/+), Commuter Pass estimates, and Yahoo! Live Alerts.

import { ALL_JP_AIRPORTS, JP_FERRIES } from '../data/jpPoisData';
import { JP_MAJOR_CITIES } from '../data/jpData';
import { JP_DOMESTIC_FLIGHTS, JP_HIGHWAY_BUSES, buildGeodesicArc } from '../data/jpTransitModesData';
import {
  ALL_SHINKANSEN_LINES,
  SHINKANSEN_LINE_BY_CODE,
  SHINKANSEN_STATION_LIST,
  SHINKANSEN_STATIONS,
  getShinkansenSegmentInfo,
} from '../data/shinkansenData';
import {
  generateTrainNumber,
  getContrastTextColor,
  getJstNow,
  matchRailAlertsForLine,
  resolveOfficialLineColor,
} from './jpRailTimetable';
import { jpSearchIncludes, jpStationMatchRank, normalizeJpSearch } from './jpSearch';
import { haversineKm } from './metrics';

function fmtHm(totalMin) {
  const wrap = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrap / 60)).padStart(2, '0')}:${String(wrap % 60).padStart(2, '0')}`;
}

class MinHeap {
  constructor() {
    this.h = [];
  }
  get size() {
    return this.h.length;
  }
  push(item) {
    this.h.push(item);
    let i = this.h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.h[p].w <= this.h[i].w) break;
      [this.h[p], this.h[i]] = [this.h[i], this.h[p]];
      i = p;
    }
  }
  pop() {
    if (!this.h.length) return null;
    const top = this.h[0];
    const last = this.h.pop();
    if (this.h.length) {
      this.h[0] = last;
      let i = 0;
      const n = this.h.length;
      while (true) {
        let best = i;
        const l = i * 2 + 1;
        const r = l + 1;
        if (l < n && this.h[l].w < this.h[best].w) best = l;
        if (r < n && this.h[r].w < this.h[best].w) best = r;
        if (best === i) break;
        [this.h[i], this.h[best]] = [this.h[best], this.h[i]];
        i = best;
      }
    }
    return top;
  }
}

export function buildPlaceIndex(allStationsData = null) {
  const out = [];
  const nameGrid = new Map();

  const register = (place) => {
    const clean = String(place.zh || '').replace(/(駅|站| \(.*\))$/g, '').trim();
    const cellLat = Math.round(place.lat * 200);
    const cellLng = Math.round(place.lng * 200);
    const key = `${clean}_${cellLat}_${cellLng}`;
    if (nameGrid.has(key)) return;
    nameGrid.set(key, true);
    const searchRaw = `${place.zh} ${place.en || ''} ${place.iata || ''} ${place.sub || ''}`;
    out.push({
      ...place,
      searchKey: searchRaw.toLowerCase(),
      searchKeyNorm: normalizeJpSearch(searchRaw),
    });
  };

  SHINKANSEN_STATION_LIST.forEach((s) => {
    register({
      id: `st_${s.id}`,
      stId: s.id,
      type: 'shk',
      zh: `${s.zh}駅`,
      en: `${s.en} Stn`,
      sub: '新幹線',
      lat: s.lat,
      lng: s.lng,
      lines: (s.lines || []).map((c) => SHINKANSEN_LINE_BY_CODE[c]?.zh || c),
    });
  });

  JP_MAJOR_CITIES.forEach((c) => {
    register({
      id: c.id,
      type: 'city',
      zh: c.zh,
      en: c.en,
      sub: '主要都市',
      lat: c.lat,
      lng: c.lng,
    });
  });

  ALL_JP_AIRPORTS.forEach((ap) => {
    register({
      id: `ap_${ap.icao}`,
      iata: ap.iata,
      type: 'airport',
      zh: `${ap.iata} ${ap.zh}`,
      en: `${ap.iata} ${ap.en}`,
      sub: '空港',
      lat: ap.lat,
      lng: ap.lng,
    });
  });

  if (allStationsData?.s?.length) {
    const { l: linesArr = [], s: stArr = [] } = allStationsData;
    for (let i = 0; i < stArr.length; i++) {
      const row = stArr[i];
      const nm = row[0];
      if (!nm) continue;
      const lineList = (row[3] || []).map((li) => linesArr[li]).filter(Boolean);
      register({
        id: `allst_${i}`,
        osmIdx: i,
        type: 'osm',
        zh: nm.endsWith('駅') ? nm : `${nm}駅`,
        en: row[6] ? `${row[6]} Station` : `${nm} Station`,
        sub: lineList.slice(0, 2).join('・') || '車站',
        lat: row[1],
        lng: row[2],
        lines: lineList,
      });
    }
  }

  return out;
}

export function searchPlaces(placeIndex, query, limit = 14) {
  const nq = normalizeJpSearch(query, { stripStationSuffix: true });
  if (!nq) return placeIndex.slice(0, limit);
  const buckets = [[], [], []];
  for (let i = 0; i < placeIndex.length; i++) {
    const p = placeIndex[i];
    const r = jpStationMatchRank([p.zh, p.en, p.iata], nq);
    if (r >= 0) {
      buckets[r].push(p);
    } else if (p.searchKeyNorm ? p.searchKeyNorm.includes(nq) : jpSearchIncludes(p.searchKey, nq)) {
      buckets[2].push(p);
    }
    if (buckets[0].length + buckets[1].length >= limit * 3) break;
  }
  const typeBoost = { shk: 0, city: 1, airport: 2, osm: 3 };
  const cmp = (a, b) => (typeBoost[a.type] ?? 9) - (typeBoost[b.type] ?? 9) || (b.lines?.length || 0) - (a.lines?.length || 0);
  buckets[0].sort(cmp);
  buckets[1].sort(cmp);
  buckets[2].sort(cmp);
  return [...buckets[0], ...buckets[1], ...buckets[2]].slice(0, limit);
}

// Lazy cached Shinkansen Shortest-Path Graph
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
      const seg = getShinkansenSegmentInfo(a, b);
      const straight = haversineKm([stA.lat, stA.lng], [stB.lat, stB.lng]);
      const trackKm = seg ? seg.km : Math.max(12, straight * 1.16);
      const mins = seg ? seg.mins + (seg.mini ? 1.0 : 0.5) : Math.max(8, (trackKm / avgKmh) * 60 + 2);
      addEdge(a, b, line.code, trackKm, mins);
      addEdge(b, a, line.code, trackKm, mins);
    }
  });

  if (SHINKANSEN_STATIONS.TAKEOONSEN && SHINKANSEN_STATIONS.HAKATA) {
    const relayKm =
      haversineKm(
        [SHINKANSEN_STATIONS.TAKEOONSEN.lat, SHINKANSEN_STATIONS.TAKEOONSEN.lng],
        [SHINKANSEN_STATIONS.HAKATA.lat, SHINKANSEN_STATIONS.HAKATA.lng]
      ) * 1.25;
    addEdge('TAKEOONSEN', 'HAKATA', 'RELAY_KAMOME', relayKm, 58);
    addEdge('HAKATA', 'TAKEOONSEN', 'RELAY_KAMOME', relayKm, 58);
  }

  return adj;
}

const SHINKANSEN_GRAPH = buildShinkansenGraph();

// Lazy cached OSM Rail Graph across all 9,500+ stations (O(N) construction via spatial grid)
const OSM_GRAPH_CACHE = new WeakMap();

export function getOsmRailGraph(allStationsData, allRailwaysData = null) {
  if (!allStationsData?.s?.length) return null;
  if (OSM_GRAPH_CACHE.has(allStationsData)) return OSM_GRAPH_CACHE.get(allStationsData);

  const { o: opsArr = [], l: linesArr = [], c: catsArr = [], s: stArr = [] } = allStationsData;
  const lineMetaMap = new Map();
  (allRailwaysData?.lines || []).forEach((ln) => {
    if (ln?.n && !lineMetaMap.has(ln.n)) lineMetaMap.set(ln.n, ln);
  });

  const nodes = stArr.map((row, idx) => ({
    idx,
    name: row[0],
    lat: row[1],
    lng: row[2],
    lineIds: row[3] || [],
    cat: catsArr[row[5]] || 'private',
    op: opsArr[row[4]?.[0]] || '',
  }));

  const byLine = new Map();
  for (let i = 0; i < nodes.length; i++) {
    for (const li of nodes[i].lineIds) {
      if (!byLine.has(li)) byLine.set(li, []);
      byLine.get(li).push(i);
    }
  }

  // Adjacency: edge = { to, lineName, cat, km, mins, color }
  const adj = Array.from({ length: nodes.length }, () => []);

  for (const [li, list] of byLine.entries()) {
    if (list.length < 2) continue;
    const lineName = linesArr[li] || '';
    if (!lineName || /新幹線/.test(lineName)) continue;
    const meta = lineMetaMap.get(lineName);
    const cat = meta?.c || nodes[list[0]].cat || 'private';
    const col = resolveOfficialLineColor(lineName, meta?.col, cat);
    const spdKmh = cat === 'lrt_tram' ? 24 : cat === 'cable_ropeway' ? 14 : cat === 'metro' ? 38 : cat === 'jr' ? 56 : 48;

    // Order stations roughly cleanly using nearest-neighbor chain on axis-sorted array
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    for (const ni of list) {
      const n = nodes[ni];
      if (n.lat < minLat) minLat = n.lat;
      if (n.lat > maxLat) maxLat = n.lat;
      if (n.lng < minLng) minLng = n.lng;
      if (n.lng > maxLng) maxLng = n.lng;
    }
    const useLat = maxLat - minLat >= maxLng - minLng;
    const axis = [...list].sort((a, b) => (useLat ? nodes[a].lat - nodes[b].lat : nodes[a].lng - nodes[b].lng));

    const chain = [];
    if (axis.length <= 85) {
      const rem = new Set(axis);
      let cur = axis[0];
      rem.delete(cur);
      chain.push(cur);
      while (rem.size > 0) {
        const cNode = nodes[cur];
        let best = -1;
        let bestD = Infinity;
        for (const cand of rem) {
          const cn = nodes[cand];
          const d = Math.hypot(cn.lat - cNode.lat, cn.lng - cNode.lng);
          if (d < bestD) {
            bestD = d;
            best = cand;
          }
        }
        rem.delete(best);
        cur = best;
        chain.push(best);
      }
    } else {
      chain.push(...axis);
    }

    for (let i = 0; i < chain.length - 1; i++) {
      const u = chain[i];
      const v = chain[i + 1];
      const km = haversineKm([nodes[u].lat, nodes[u].lng], [nodes[v].lat, nodes[v].lng]) * 1.15;
      if (km > 32) continue; // skip cross-region split jump on shared line names
      const edgeKm = Math.max(0.4, km);
      const mins = Math.max(2, (edgeKm / spdKmh) * 60 + 0.6);
      adj[u].push({ to: v, lineName, cat, col, km: edgeKm, mins });
      adj[v].push({ to: u, lineName, cat, col, km: edgeKm, mins });
    }
  }

  // Build spatial grid buckets for hub & inter-line station transfers
  const buckets = new Map();
  const cellKey = (la, ln) => `${Math.floor(la * 200)}_${Math.floor(ln * 200)}`;
  for (let i = 0; i < nodes.length; i++) {
    const k = cellKey(nodes[i].lat, nodes[i].lng);
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(i);
  }

  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    const cLa = Math.floor(a.lat * 200);
    const cLn = Math.floor(a.lng * 200);
    for (let dLa = -1; dLa <= 1; dLa++) {
      for (let dLn = -1; dLn <= 1; dLn++) {
        const list = buckets.get(`${cLa + dLa}_${cLn + dLn}`);
        if (!list) continue;
        for (const j of list) {
          if (j <= i) continue;
          const b = nodes[j];
          const km = haversineKm([a.lat, a.lng], [b.lat, b.lng]);
          if (km <= 0.42) {
            const walkMin = Math.max(3, Math.round(km * 14 + 3));
            adj[i].push({ to: j, isTransfer: true, lineName: '轉乘徒歩', cat: 'transfer', col: '#64748b', km, mins: walkMin });
            adj[j].push({ to: i, isTransfer: true, lineName: '轉乘徒歩', cat: 'transfer', col: '#64748b', km, mins: walkMin });
          }
        }
      }
    }
  }

  const graph = { nodes, adj, buckets, lineMetaMap };
  OSM_GRAPH_CACHE.set(allStationsData, graph);
  return graph;
}

function findOsmNearest(graph, point, maxKm = 5.5, limit = 6) {
  if (!graph || !point) return [];
  const { nodes, buckets } = graph;
  const cLa = Math.floor(point.lat * 200);
  const cLn = Math.floor(point.lng * 200);
  const hits = [];
  for (let dLa = -2; dLa <= 2; dLa++) {
    for (let dLn = -2; dLn <= 2; dLn++) {
      const list = buckets.get(`${cLa + dLa}_${cLn + dLn}`);
      if (!list) continue;
      for (const idx of list) {
        const n = nodes[idx];
        const km = haversineKm([point.lat, point.lng], [n.lat, n.lng]);
        if (km <= maxKm) hits.push({ idx, node: n, distKm: km });
      }
    }
  }
  hits.sort((a, b) => a.distKm - b.distKm);
  return hits.slice(0, limit);
}

function findOsmRailRoute(graph, origin, dest, options = {}) {
  if (!graph || !origin || !dest) return null;
  const starts = findOsmNearest(graph, origin, 5.5, 10);
  const ends = findOsmNearest(graph, dest, 5.5, 10);
  if (!starts.length || !ends.length) return null;

  const endMap = new Map(ends.map((e) => [e.idx, e]));
  const { sortBy = 'fast', walkSpeed = 'normal', allowLrtCable = true } = options;
  const xferPenalty = sortBy === 'easy' ? 18 : 6.5;
  const walkMul = walkSpeed === 'fast' ? 0.78 : walkSpeed === 'slow' ? 1.35 : 1.0;

  const N = graph.nodes.length;
  const bestCost = new Float64Array(N).fill(Infinity);
  const prevNode = new Int32Array(N).fill(-1);
  const prevEdge = new Array(N);
  const heap = new MinHeap();

  starts.forEach((s) => {
    const initWalk = s.distKm > 0.25 ? s.distKm * 12 * walkMul : 0;
    bestCost[s.idx] = initWalk;
    heap.push({ w: initWalk, u: s.idx, line: '' });
  });

  let hitEnd = -1;
  let bestEndTotal = Infinity;
  let expansions = 0;

  while (heap.size > 0 && expansions < 7500) {
    const cur = heap.pop();
    if (!cur || cur.w > bestCost[cur.u] + 0.001) continue;
    if (cur.w > bestEndTotal) break;
    expansions += 1;

    if (endMap.has(cur.u)) {
      const endWalk = endMap.get(cur.u).distKm > 0.25 ? endMap.get(cur.u).distKm * 12 * walkMul : 0;
      const tot = cur.w + endWalk;
      if (tot < bestEndTotal) {
        bestEndTotal = tot;
        hitEnd = cur.u;
      }
      if (endWalk === 0) break;
    }

    for (const edge of graph.adj[cur.u]) {
      if (
        !allowLrtCable &&
        !edge.isTransfer &&
        (edge.cat === 'lrt_tram' || edge.cat === 'mono_other' || edge.cat === 'cable_ropeway')
      ) {
        continue;
      }
      const dur = edge.isTransfer ? edge.mins * walkMul : edge.mins;
      const xfer = cur.line && edge.lineName !== cur.line && !edge.isTransfer ? xferPenalty : 0;
      const nxtW = cur.w + dur + xfer;
      if (nxtW < bestCost[edge.to]) {
        bestCost[edge.to] = nxtW;
        prevNode[edge.to] = cur.u;
        prevEdge[edge.to] = edge;
        heap.push({ w: nxtW, u: edge.to, line: edge.isTransfer ? '' : edge.lineName });
      }
    }
  }

  if (hitEnd < 0) return null;

  // Reconstruct hops
  const hops = [];
  let c = hitEnd;
  while (prevNode[c] >= 0 && prevEdge[c]) {
    hops.unshift({ from: prevNode[c], to: c, edge: prevEdge[c] });
    c = prevNode[c];
  }
  if (!hops.length) return null;

  const startInfo = starts.find((s) => s.idx === c) || starts[0];
  const endInfo = endMap.get(hitEnd);
  const segments = [];

  if (startInfo.distKm > 0.28) {
    const wMin = Math.max(3, Math.round(startInfo.distKm * 12 * walkMul));
    segments.push({
      mode: 'walk',
      zh: `步行前往 ${startInfo.node.name}駅`,
      en: `Walk to ${startInfo.node.name}`,
      fromName: origin.zh,
      toName: `${startInfo.node.name}駅`,
      mins: wMin,
      distKm: Math.round(startInfo.distKm * 10) / 10,
      coords: [[origin.lat, origin.lng], [startInfo.node.lat, startInfo.node.lng]],
      color: '#64748b',
    });
  }

  let curSeg = null;
  let totalRailKm = 0;
  let realMins = segments.reduce((a, s) => a + s.mins, 0);

  hops.forEach((h) => {
    const uNode = graph.nodes[h.from];
    const vNode = graph.nodes[h.to];
    const ed = h.edge;
    totalRailKm += ed.km;
    if (ed.isTransfer) {
      if (curSeg) {
        curSeg.mins = Math.max(1, Math.round(curSeg.mins));
        curSeg.distKm = Math.round(curSeg.distKm * 10) / 10;
        segments.push(curSeg);
        curSeg = null;
      }
      const wMin = Math.max(3, Math.round(ed.mins * walkMul));
      realMins += wMin;
      segments.push({
        mode: 'walk',
        zh: `駅內徒歩轉乘 (${uNode.name} → ${vNode.name})`,
        en: `Transfer walk (${uNode.name} → ${vNode.name})`,
        fromName: `${uNode.name}駅`,
        toName: `${vNode.name}駅`,
        mins: wMin,
        distKm: Math.round(ed.km * 10) / 10,
        coords: [[uNode.lat, uNode.lng], [vNode.lat, vNode.lng]],
        color: '#64748b',
      });
      return;
    }

    if (!curSeg || curSeg.lineName !== ed.lineName) {
      if (curSeg) {
        curSeg.mins = Math.max(1, Math.round(curSeg.mins));
        curSeg.distKm = Math.round(curSeg.distKm * 10) / 10;
        segments.push(curSeg);
      }
      const trNo = generateTrainNumber({
        lineName: ed.lineName,
        category: ed.cat,
        serviceShort: '各停',
        direction: 'dirA',
        depMin: 540,
        slotIdx: segments.length,
      });
      curSeg = {
        mode: 'local_rail',
        lineName: ed.lineName,
        lineCategory: ed.cat,
        trainLabel: `${ed.lineName} ${trNo}`,
        fromName: `${uNode.name}駅`,
        toName: `${vNode.name}駅`,
        zh: `${ed.lineName}（${uNode.name} → ${vNode.name}）`,
        en: `${ed.lineName} (${uNode.name} → ${vNode.name})`,
        mins: ed.mins,
        distKm: ed.km,
        stops: 1,
        stopNames: [uNode.name, vNode.name],
        coords: [[uNode.lat, uNode.lng], [vNode.lat, vNode.lng]],
        color: ed.col,
        textColor: getContrastTextColor(ed.col),
        platformHint: `${1 + (segments.length % 6)}番線發`,
        carHint: '建議 4–6 號車近轉乘樓梯',
      };
    } else {
      curSeg.toName = `${vNode.name}駅`;
      curSeg.zh = `${ed.lineName}（${curSeg.stopNames[0]} → ${vNode.name}）`;
      curSeg.en = `${ed.lineName} (${curSeg.stopNames[0]} → ${vNode.name})`;
      curSeg.mins += ed.mins;
      curSeg.distKm += ed.km;
      curSeg.stops += 1;
      curSeg.stopNames.push(vNode.name);
      curSeg.coords.push([vNode.lat, vNode.lng]);
    }
    realMins += ed.mins;
  });
  if (curSeg) {
    curSeg.mins = Math.max(1, Math.round(curSeg.mins));
    curSeg.distKm = Math.round(curSeg.distKm * 10) / 10;
    segments.push(curSeg);
  }

  if (endInfo.distKm > 0.28) {
    const wMin = Math.max(3, Math.round(endInfo.distKm * 12 * walkMul));
    realMins += wMin;
    segments.push({
      mode: 'walk',
      zh: `由 ${endInfo.node.name}駅 步行往目的地`,
      en: `Walk from ${endInfo.node.name}`,
      fromName: `${endInfo.node.name}駅`,
      toName: dest.zh,
      mins: wMin,
      distKm: Math.round(endInfo.distKm * 10) / 10,
      coords: [[endInfo.node.lat, endInfo.node.lng], [dest.lat, dest.lng]],
      color: '#64748b',
    });
  }

  const railSegs = segments.filter((s) => s.mode === 'local_rail');
  if (!railSegs.length) return null;

  const isCash = options.fareType === 'cash';
  const rawFare = Math.max(150, Math.round((150 + totalRailKm * 16.5) / (isCash ? 10 : 1)) * (isCash ? 10 : 1));
  const fareJpy = isCash ? Math.ceil(rawFare / 10) * 10 : rawFare;

  return {
    id: 'local_rail',
    mode: 'rail',
    badgeZh: '在來線・地下鐵・私鐵',
    badgeEn: 'Local Rail / Metro',
    titleZh: railSegs.map((s) => s.lineName).join(' → '),
    titleEn: railSegs.map((s) => s.lineName).join(' → '),
    totalMins: Math.max(5, Math.round(realMins)),
    distanceKm: Math.max(1, Math.round(totalRailKm * 10) / 10),
    fareJpy,
    baseFareJpy: fareJpy,
    expressFareJpy: 0,
    transfers: Math.max(0, railSegs.length - 1),
    headwayMin: 8,
    noteZh: `${railSegs.length > 1 ? `換乘 ${railSegs.length - 1} 次` : '直達無換乘'} · ${isCash ? '現金切符' : '交通系 IC 卡精算'}`,
    noteEn: `${Math.max(0, railSegs.length - 1)} transfer(s) · ${isCash ? 'Cash ticket' : 'IC Card'}`,
    segments,
    polyline: segments.flatMap((s) => s.coords),
    color: railSegs[0].color || '#16a34a',
    commuterPass: {
      m1: Math.round((fareJpy * 34) / 10) * 10,
      m3: Math.round((fareJpy * 96) / 10) * 10,
      m6: Math.round((fareJpy * 182) / 10) * 10,
    },
  };
}

function findNearestStations(point, count = 2) {
  return SHINKANSEN_STATION_LIST.map((st) => ({
    station: st,
    distKm: haversineKm([point.lat, point.lng], [st.lat, st.lng]),
  }))
    .sort((a, b) => a.distKm - b.distKm)
    .slice(0, count);
}

function findNearestAirport(point) {
  return ALL_JP_AIRPORTS.map((ap) => ({
    airport: ap,
    distKm: haversineKm([point.lat, point.lng], [ap.lat, ap.lng]),
  })).sort((a, b) => a.distKm - b.distKm)[0];
}

function shortestShinkansenPath(startId, endId, allowNozomi = true) {
  const dist = {};
  const prev = {};
  const visited = new Set();
  Object.keys(SHINKANSEN_GRAPH).forEach((k) => {
    dist[k] = Infinity;
  });
  dist[startId] = 0;

  const speedFactor = allowNozomi ? 1.0 : 1.15; // Hikari/Sakura adds modest extra stop minutes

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
      const alt = dist[u] + edge.mins * speedFactor + transferPenalty;
      if (alt < (dist[edge.to] ?? Infinity)) {
        dist[edge.to] = alt;
        prev[edge.to] = { from: u, lineCode: edge.lineCode, distKm: edge.distKm, mins: edge.mins * speedFactor };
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

function estimateShinkansenFare(trackKm, lineCodes = [], options = {}) {
  const { seatType = 'reserved', fareType = 'ic', jrPass = false, allowNozomi = true } = options;
  const rawBase = Math.round((trackKm * 18.2 + 820) / 10) * 10;
  const baseFareJpy = fareType === 'cash' ? Math.ceil(rawBase / 10) * 10 : rawBase;
  let expressBase = Math.min(12600, 1780 + trackKm * 8.1);
  if (seatType === 'non_reserved') expressBase *= 0.86;
  else if (seatType === 'green') expressBase += Math.min(6200, 2100 + trackKm * 7.5);
  const expressFareJpy = Math.max(870, Math.round(expressBase / 10) * 10);

  const usesTokaidoNozomi = lineCodes.includes('TOKAIDO') || lineCodes.includes('SANYO');
  let netFare = Math.max(1680, Math.round((baseFareJpy + expressFareJpy) / 10) * 10);
  if (jrPass) {
    netFare = usesTokaidoNozomi && allowNozomi ? Math.round((Math.min(8200, 1400 + trackKm * 9.5)) / 10) * 10 : 0;
  }

  return {
    fareJpy: netFare,
    baseFareJpy: jrPass ? 0 : baseFareJpy,
    expressFareJpy: jrPass ? netFare : expressFareJpy,
    jrPassNoteZh: jrPass
      ? usesTokaidoNozomi && allowNozomi
        ? `含 のぞみ/みずほ JR Pass 特別加價券 ¥${netFare.toLocaleString()}`
        : 'JR Pass ¥0 完全適用（避開 のぞみ/みずほ）'
      : `運賃 ¥${baseFareJpy.toLocaleString()} ＋ 特急券(${seatType === 'green' ? 'Green' : seatType === 'non_reserved' ? '自由席' : '指定席'}) ¥${expressFareJpy.toLocaleString()}`,
    jrPassNoteEn: jrPass
      ? usesTokaidoNozomi && allowNozomi
        ? `JR Pass + Nozomi/Mizuho add-on ¥${netFare.toLocaleString()}`
        : 'JR Pass ¥0 (Covered fully)'
      : `Base ¥${baseFareJpy.toLocaleString()} + Exp ¥${expressFareJpy.toLocaleString()}`,
  };
}

function buildCoreOptions(origin, dest, options = {}) {
  if (!origin || !dest) return [];
  const {
    sortBy = 'fast',
    seatType = 'reserved',
    fareType = 'ic',
    walkSpeed = 'normal',
    jrPass = false,
    allowModes = {},
    allStationsData = null,
    allRailwaysData = null,
  } = options;
  const modes = {
    shinkansen: true,
    nozomi: true,
    limitedExpress: true,
    localRail: true,
    lrtCable: true,
    bus: true,
    flight: true,
    ferry: true,
    drive: true,
    ...allowModes,
  };

  const walkMul = walkSpeed === 'fast' ? 0.8 : walkSpeed === 'slow' ? 1.3 : 1.0;
  const directKm = haversineKm([origin.lat, origin.lng], [dest.lat, dest.lng]);
  const optionsOut = [];

  // 1. Shinkansen / High-Speed Rail Option
  if (modes.shinkansen && directKm >= 12) {
    const origNear = findNearestStations(origin, 2);
    const destNear = findNearestStations(dest, 2);
    let bestRail = null;

    for (const oCand of origNear) {
      for (const dCand of destNear) {
        if (oCand.station.id === dCand.station.id) continue;
        if (oCand.distKm > 140 || dCand.distKm > 140) continue;
        const path = shortestShinkansenPath(oCand.station.id, dCand.station.id, modes.nozomi);
        if (!path) continue;
        const accessMins = Math.round((oCand.distKm + dCand.distKm) * 1.45 * walkMul);
        const totalMins = Math.round(path.totalMins + accessMins);
        if (!bestRail || totalMins < bestRail.totalMins) {
          bestRail = { oCand, dCand, path, accessMins, totalMins };
        }
      }
    }

    if (bestRail) {
      const { oCand, dCand, path, totalMins } = bestRail;
      const trackKm = path.hops.reduce((s, h) => s + h.distKm, 0);
      const linesUsed = [];
      path.hops.forEach((h) => {
        if (linesUsed[linesUsed.length - 1] !== h.lineCode) linesUsed.push(h.lineCode);
      });
      const fareInfo = estimateShinkansenFare(trackKm, linesUsed, {
        seatType,
        fareType,
        jrPass,
        allowNozomi: modes.nozomi,
      });

      const segments = [];
      if (oCand.distKm > 0.7) {
        segments.push({
          mode: 'access',
          zh: `在來線 / 接駁往 ${oCand.station.zh}駅`,
          en: `Local transit to ${oCand.station.en}`,
          fromName: origin.zh,
          toName: `${oCand.station.zh}駅`,
          mins: Math.max(4, Math.round(oCand.distKm * 1.45 * walkMul)),
          coords: [[origin.lat, origin.lng], [oCand.station.lat, oCand.station.lng]],
          color: '#64748b',
        });
      }

      let curSeg = null;
      path.hops.forEach((h) => {
        const fromSt = SHINKANSEN_STATIONS[h.from];
        const toSt = SHINKANSEN_STATIONS[h.to];
        const lineMeta = SHINKANSEN_LINE_BY_CODE[h.lineCode] || {
          zh: 'JR 特急リレーかもめ',
          en: 'JR Relay Limited Express',
          color: '#0f766e',
        };
        if (!curSeg || curSeg.lineCode !== h.lineCode) {
          if (curSeg) segments.push(curSeg);
          const svcShort = lineMeta.trains
            ? !modes.nozomi && lineMeta.trains.includes('ひかり')
              ? 'ひかり'
              : !modes.nozomi && lineMeta.trains.includes('さくら')
              ? 'さくら'
              : lineMeta.trains.split(' ')[0]
            : '特急';
          const trNo = generateTrainNumber({
            lineName: lineMeta.zh,
            category: 'shinkansen',
            serviceShort: svcShort,
            direction: 'down',
            depMin: 540,
            slotIdx: segments.length,
          });
          curSeg = {
            mode: 'shinkansen',
            lineCode: h.lineCode,
            lineName: lineMeta.zh,
            trainLabel: `${svcShort} ${trNo}`,
            zh: `${lineMeta.zh}（${fromSt.zh} → ${toSt.zh}）`,
            en: `${lineMeta.en} (${fromSt.en} → ${toSt.en})`,
            fromName: `${fromSt.zh}駅`,
            toName: `${toSt.zh}駅`,
            fromZh: fromSt.zh,
            toZh: toSt.zh,
            mins: h.mins,
            stops: 1,
            stopNames: [fromSt.zh, toSt.zh],
            coords: [[fromSt.lat, fromSt.lng], [toSt.lat, toSt.lng]],
            color: lineMeta.color,
            textColor: getContrastTextColor(lineMeta.color),
            platformHint: `${11 + (segments.length % 8)}番線`,
            carHint: seatType === 'green' ? '建議 8–10 號車 (Green)' : seatType === 'non_reserved' ? '建議 1–3 號車 (自由席)' : '建議 6・11 號車 (近轉乘梯)',
          };
        } else {
          curSeg.toName = `${toSt.zh}駅`;
          curSeg.toZh = toSt.zh;
          curSeg.zh = `${lineMeta.zh}（${curSeg.fromZh} → ${toSt.zh}）`;
          curSeg.en = `${lineMeta.en} (${curSeg.en.split('(')[1].split('→')[0].trim()} → ${toSt.en})`;
          curSeg.mins += h.mins;
          curSeg.stops += 1;
          curSeg.stopNames.push(toSt.zh);
          curSeg.coords.push([toSt.lat, toSt.lng]);
        }
      });
      if (curSeg) {
        curSeg.mins = Math.max(1, Math.round(curSeg.mins));
        segments.push(curSeg);
      }

      if (dCand.distKm > 0.7) {
        segments.push({
          mode: 'access',
          zh: `${dCand.station.zh}駅轉乘往目的地`,
          en: `Transfer from ${dCand.station.en}`,
          fromName: `${dCand.station.zh}駅`,
          toName: dest.zh,
          mins: Math.max(4, Math.round(dCand.distKm * 1.45 * walkMul)),
          coords: [[dCand.station.lat, dCand.station.lng], [dest.lat, dest.lng]],
          color: '#64748b',
        });
      }

      optionsOut.push({
        id: 'shinkansen',
        mode: 'rail',
        badgeZh: jrPass && !modes.nozomi ? '新幹線 (JR Pass 適用)' : '新幹線直達/轉乘',
        badgeEn: 'Shinkansen',
        titleZh: `${oCand.station.zh} → ${dCand.station.zh}`,
        titleEn: `${oCand.station.en} → ${dCand.station.en}`,
        totalMins,
        distanceKm: Math.round(trackKm + oCand.distKm + dCand.distKm),
        fareJpy: fareInfo.fareJpy,
        baseFareJpy: fareInfo.baseFareJpy,
        expressFareJpy: fareInfo.expressFareJpy,
        noteZh: fareInfo.jrPassNoteZh,
        noteEn: fareInfo.jrPassNoteEn,
        transfers: Math.max(0, linesUsed.length - 1 + (oCand.distKm > 0.7 ? 1 : 0)),
        headwayMin: 12,
        segments,
        polyline: segments.flatMap((s) => s.coords),
        color: '#0066cc',
        commuterPass: {
          m1: Math.round((fareInfo.fareJpy * 24) / 100) * 100,
          m3: Math.round((fareInfo.fareJpy * 68) / 100) * 100,
          m6: Math.round((fareInfo.fareJpy * 128) / 100) * 100,
        },
      });
    }
  }

  // 2. OSM Local Rail / Metro / Private / Conventional Budget Rail Option
  if (modes.localRail) {
    let localOpt = null;
    if (allStationsData?.s?.length && directKm <= 260) {
      const graph = getOsmRailGraph(allStationsData, allRailwaysData);
      localOpt = findOsmRailRoute(graph, origin, dest, {
        sortBy,
        walkSpeed,
        fareType,
        allowLrtCable: modes.lrtCable,
      });
    }
    if (!localOpt && directKm >= 25 && directKm <= 650) {
      // Fallback conventional JR Rapid/Express corridor estimate
      const railKm = Math.max(12, Math.round(directKm * 1.22));
      const convMins = Math.round((railKm / 62) * 60 + 18);
      const rawFare = Math.round((railKm * 18.2 + 400) / 10) * 10;
      const fareJpy = jrPass ? 0 : rawFare;
      localOpt = {
        id: 'local_rail',
        mode: 'rail',
        badgeZh: 'JR 在來線快速・急行',
        badgeEn: 'JR Conventional Rapid',
        titleZh: `${origin.zh} → ${dest.zh}（在來線節約經由）`,
        titleEn: `Conventional JR (${origin.en} → ${dest.en})`,
        totalMins: convMins,
        distanceKm: railKm,
        fareJpy,
        baseFareJpy: fareJpy,
        expressFareJpy: 0,
        transfers: directKm > 140 ? 2 : 1,
        headwayMin: 15,
        noteZh: jrPass ? 'JR Pass ¥0 全適用 · 青春18/在來線省錢提案' : `不用新幹線省錢在來線 · 預估 ¥${fareJpy.toLocaleString()}`,
        noteEn: `Conventional JR budget option (${railKm} km)`,
        segments: [
          {
            mode: 'local_rail',
            lineName: 'JR 在來線快速',
            trainLabel: '快速 1221M',
            fromName: origin.zh,
            toName: dest.zh,
            zh: `JR 在來線快速・区間乗換 (${railKm} km)`,
            en: `JR Conventional Line (${railKm} km)`,
            mins: convMins,
            stops: Math.max(4, Math.round(railKm / 12)),
            coords: [[origin.lat, origin.lng], [dest.lat, dest.lng]],
            color: '#15803d',
            platformHint: '在來線 4番線',
          },
        ],
        polyline: [[origin.lat, origin.lng], [dest.lat, dest.lng]],
        color: '#15803d',
      };
    }
    if (localOpt) optionsOut.push(localOpt);
  }

  // 3. Highway Express / Overnight Bus Option
  const involvesOkinawa = (origin.lat < 28 && dest.lat > 29) || (dest.lat < 28 && origin.lat > 29);
  if (modes.bus && !involvesOkinawa && directKm >= 22) {
    let matchedBus = null;
    let bestScore = Infinity;
    for (const bus of JP_HIGHWAY_BUSES) {
      const a = bus.stops[0];
      const b = bus.stops[bus.stops.length - 1];
      const dFwd = haversineKm([origin.lat, origin.lng], [a.lat, a.lng]) + haversineKm([dest.lat, dest.lng], [b.lat, b.lng]);
      const dRev = haversineKm([origin.lat, origin.lng], [b.lat, b.lng]) + haversineKm([dest.lat, dest.lng], [a.lat, a.lng]);
      const score = Math.min(dFwd, dRev);
      if (dFwd <= 85 || dRev <= 85) {
        if (score < bestScore) {
          bestScore = score;
          matchedBus = { bus, reversed: dRev < dFwd };
        }
      }
    }
    const roadKm = Math.max(15, Math.round(directKm * 1.24));
    const busMeta = matchedBus?.bus;
    const busMins = busMeta ? busMeta.durationMin : Math.round((roadKm / 68) * 60 + 25);
    const busFare = busMeta ? busMeta.fareJpy : Math.max(950, Math.round((850 + roadKm * 12.5) / 100) * 100);
    const coords = busMeta ? (matchedBus.reversed ? [...busMeta.coords].reverse() : busMeta.coords) : [[origin.lat, origin.lng], [dest.lat, dest.lng]];
    optionsOut.push({
      id: 'highway_bus',
      mode: 'bus',
      badgeZh: '高速巴士 / 夜行便',
      badgeEn: 'Highway Express Bus',
      titleZh: busMeta ? busMeta.zh : `全國高速巴士直達便 (~${roadKm} km)`,
      titleEn: busMeta ? busMeta.en : `Highway Express Coach (~${roadKm} km)`,
      totalMins: busMins,
      distanceKm: roadKm,
      fareJpy: busFare,
      baseFareJpy: busFare,
      expressFareJpy: 0,
      transfers: 0,
      headwayMin: busMeta?.headwayMin || 40,
      noteZh: busMeta ? `${busMeta.operator} · ${busMeta.busTypeZh}` : `高速道路都市間直達巴士 · 最省錢移動方案`,
      noteEn: busMeta ? `${busMeta.operator} · ${busMeta.busTypeEn}` : 'Direct intercity coach (Lowest fare)',
      segments: [
        {
          mode: 'bus',
          lineName: busMeta ? busMeta.zh.split('(')[0].trim() : '高速バス',
          trainLabel: busMeta ? '預約便 105号' : '高速直達便',
          fromName: busMeta ? (matchedBus.reversed ? busMeta.stops[busMeta.stops.length - 1].name : busMeta.stops[0].name) : origin.zh,
          toName: busMeta ? (matchedBus.reversed ? busMeta.stops[0].name : busMeta.stops[busMeta.stops.length - 1].name) : dest.zh,
          zh: busMeta ? `${busMeta.zh} (${busMeta.busTypeZh})` : `高速巴士直通 (${roadKm} km)`,
          en: busMeta ? busMeta.en : `Highway Bus (${roadKm} km)`,
          mins: busMins,
          stops: busMeta?.stops?.length || 3,
          coords,
          color: busMeta?.color || '#059669',
          platformHint: '高速巴士總站',
          carHint: '預留座位 · 大件行李可託運',
        },
      ],
      polyline: coords,
      color: busMeta?.color || '#059669',
    });
  }

  // 4. Domestic Flight Option
  if (modes.flight && directKm >= 220) {
    const oAp = findNearestAirport(origin);
    const dAp = findNearestAirport(dest);
    if (oAp && dAp && oAp.airport.icao !== dAp.airport.icao) {
      const airKm = haversineKm([oAp.airport.lat, oAp.airport.lng], [dAp.airport.lat, dAp.airport.lng]);
      const matchedFlight = JP_DOMESTIC_FLIGHTS.find(
        (f) =>
          (f.fromIata === oAp.airport.iata && f.toIata === dAp.airport.iata) ||
          (f.fromIata === dAp.airport.iata && f.toIata === oAp.airport.iata)
      );
      const flightMins = matchedFlight?.durationMin || Math.round(35 + (airKm / 780) * 60);
      const oAccessMins = Math.max(15, Math.round(oAp.distKm * 1.25 * walkMul + 35));
      const dAccessMins = Math.max(15, Math.round(dAp.distKm * 1.25 * walkMul + 15));
      const totalMins = flightMins + oAccessMins + dAccessMins;
      const fareJpy = matchedFlight?.fareJpy || Math.round((9500 + airKm * 16) / 500) * 500;
      const arc = buildGeodesicArc([oAp.airport.lat, oAp.airport.lng], [dAp.airport.lat, dAp.airport.lng], 22);

      optionsOut.push({
        id: 'flight',
        mode: 'flight',
        badgeZh: '日本國內航線',
        badgeEn: 'Domestic Flight',
        titleZh: `${oAp.airport.iata} ${oAp.airport.zh} → ${dAp.airport.iata} ${dAp.airport.zh}`,
        titleEn: `${oAp.airport.iata} → ${dAp.airport.iata} Flight`,
        totalMins,
        distanceKm: Math.round(airKm),
        fareJpy,
        baseFareJpy: fareJpy,
        expressFareJpy: 0,
        transfers: 1,
        headwayMin: 45,
        noteZh: `${matchedFlight?.airlines || 'ANA / JAL'} · 純飛行約 ${flightMins} 分（含保安檢查接駁）`,
        noteEn: `Flight ~${flightMins}m (+security & airport transit)`,
        segments: [
          {
            mode: 'access',
            lineName: '空港鐵道 / 利木津',
            fromName: origin.zh,
            toName: `${oAp.airport.iata} ${oAp.airport.zh}`,
            zh: `空港アクセス往 ${oAp.airport.zh} (${oAp.airport.iata}) ＋ 安檢`,
            en: `To ${oAp.airport.en} + Security`,
            mins: oAccessMins,
            coords: [[origin.lat, origin.lng], [oAp.airport.lat, oAp.airport.lng]],
            color: '#64748b',
          },
          {
            mode: 'flight',
            lineName: `${matchedFlight?.flightPrefixes?.[0] || 'NH'} 國內線`,
            trainLabel: `${matchedFlight?.flightPrefixes?.[0] || 'NH'} 53便`,
            fromName: `${oAp.airport.iata} 國內線`,
            toName: `${dAp.airport.iata} 國內線`,
            zh: `國內航班 ${oAp.airport.iata} → ${dAp.airport.iata} (${matchedFlight?.aircraft || 'B787/A350'})`,
            en: `Flight ${oAp.airport.iata} → ${dAp.airport.iata}`,
            mins: flightMins,
            coords: arc,
            color: '#0284c7',
            platformHint: `${oAp.airport.iata} 國內線航廈`,
          },
          {
            mode: 'access',
            lineName: '機場快線',
            fromName: `${dAp.airport.iata} ${dAp.airport.zh}`,
            toName: dest.zh,
            zh: `${dAp.airport.iata} 機場快線／單軌往目的地`,
            en: `From ${dAp.airport.en}`,
            mins: dAccessMins,
            coords: [[dAp.airport.lat, dAp.airport.lng], [dest.lat, dest.lng]],
            color: '#64748b',
          },
        ],
        polyline: [[origin.lat, origin.lng], ...arc, [dest.lat, dest.lng]],
        color: '#0284c7',
      });
    }
  }

  // 5. Maritime Ferry Option (for Hokkaido / Shikoku / Island crossings)
  if (modes.ferry && directKm >= 15) {
    let bestFerry = null;
    let bestFDist = Infinity;
    for (const f of JP_FERRIES) {
      const pA = f.coords[0];
      const pB = f.coords[f.coords.length - 1];
      const dFwd = haversineKm([origin.lat, origin.lng], pA) + haversineKm([dest.lat, dest.lng], pB);
      const dRev = haversineKm([origin.lat, origin.lng], pB) + haversineKm([dest.lat, dest.lng], pA);
      const minPair = Math.min(dFwd, dRev);
      if ((dFwd <= 140 || dRev <= 140) && minPair < bestFDist) {
        bestFDist = minPair;
        bestFerry = { ferry: f, reversed: dRev < dFwd };
      }
    }
    if (bestFerry) {
      const f = bestFerry.ferry;
      const fCoords = bestFerry.reversed ? [...f.coords].reverse() : f.coords;
      const fKm = Math.round(haversineKm(fCoords[0], fCoords[fCoords.length - 1]));
      const fMins = /15h|21h/.test(f.duration) ? 900 : /3h/.test(f.duration) ? 220 : /1h/.test(f.duration) ? 105 : 45;
      const totMins = Math.round(fMins + bestFDist * 1.1);
      optionsOut.push({
        id: 'ferry',
        mode: 'ferry',
        badgeZh: '跨海渡輪 / 高速船',
        badgeEn: 'Maritime Ferry',
        titleZh: f.zh,
        titleEn: f.en,
        totalMins: totMins,
        distanceKm: fKm,
        fareJpy: f.fareJpy,
        baseFareJpy: f.fareJpy,
        expressFareJpy: 0,
        transfers: 1,
        headwayMin: 60,
        noteZh: `${f.operator} · 船程 ${f.duration} · ¥${f.fareJpy.toLocaleString()}`,
        noteEn: `${f.operator} · Sailing ${f.duration}`,
        segments: [
          {
            mode: 'access',
            lineName: '港灣接駁',
            fromName: origin.zh,
            toName: '乗船港口',
            zh: `前往乘船港口`,
            en: `To Ferry Terminal`,
            mins: Math.max(8, Math.round(bestFDist * 0.5)),
            coords: [[origin.lat, origin.lng], fCoords[0]],
            color: '#64748b',
          },
          {
            mode: 'ferry',
            lineName: f.operator,
            trainLabel: f.duration,
            fromName: '出港碼頭',
            toName: '對岸港',
            zh: `${f.zh} (${f.duration})`,
            en: f.en,
            mins: fMins,
            coords: fCoords,
            color: '#06b6d4',
            platformHint: '渡輪碼頭',
          },
          {
            mode: 'access',
            lineName: '港灣接駁',
            fromName: '下船港口',
            toName: dest.zh,
            zh: `下船後前往 ${dest.zh}`,
            en: `From Ferry Terminal`,
            mins: Math.max(8, Math.round(bestFDist * 0.6)),
            coords: [fCoords[fCoords.length - 1], [dest.lat, dest.lng]],
            color: '#64748b',
          },
        ],
        polyline: [[origin.lat, origin.lng], ...fCoords, [dest.lat, dest.lng]],
        color: '#06b6d4',
      });
    }
  }

  // 6. Expressway Driving Option
  if (modes.drive && !involvesOkinawa) {
    const roadKm = Math.max(6, Math.round(directKm * 1.24));
    const driveMins = Math.round((roadKm / 76) * 60 + 10);
    const etcToll = Math.round((450 + roadKm * 23) / 50) * 50;

    optionsOut.push({
      id: 'drive',
      mode: 'drive',
      badgeZh: '高速道路自駕 (ETC)',
      badgeEn: 'Expressway Drive',
      titleZh: `全國高速道路（ETC 約 ${roadKm} km）`,
      titleEn: `Expressway Drive (~${roadKm} km)`,
      totalMins: driveMins,
      distanceKm: roadKm,
      fareJpy: etcToll,
      baseFareJpy: etcToll,
      expressFareJpy: 0,
      transfers: 0,
      headwayMin: 0,
      noteZh: `NEXCO ETC 過路費預估 ¥${etcToll.toLocaleString()}（不含油資）`,
      noteEn: `Est. ETC Toll ¥${etcToll.toLocaleString()}`,
      segments: [
        {
          mode: 'drive',
          lineName: 'NEXCO 高速道路',
          fromName: origin.zh,
          toName: dest.zh,
          zh: `NEXCO 高速道路 / 一般道直達估算 (${roadKm} km)`,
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

  return optionsOut;
}

export function planJapanJourney(origin, dest, options = {}) {
  if (!origin || !dest) return [];
  const {
    via = null,
    timeMode = 'depart', // 'depart' | 'arrive' | 'first' | 'last'
    baseDate = new Date(),
    diaType = 'weekday',
    sortBy = 'fast', // 'fast' | 'cheap' | 'easy'
    shiftSteps = 0,
    railAlerts = [],
  } = options;

  let rawOptions = [];

  if (via && via.id !== origin.id && via.id !== dest.id) {
    const leg1List = buildCoreOptions(origin, via, options).filter((o) => o.mode !== 'drive');
    const leg2List = buildCoreOptions(via, dest, options).filter((o) => o.mode !== 'drive');
    const l1Pool = leg1List.length ? leg1List : buildCoreOptions(origin, via, options);
    const l2Pool = leg2List.length ? leg2List : buildCoreOptions(via, dest, options);

    const best1 = l1Pool[0];
    const best2 = l2Pool[0];
    if (best1 && best2) {
      const waitMin = 10;
      const comb = [best1, best2];
      const segs = [
        ...best1.segments,
        {
          mode: 'walk',
          zh: `經由站換乘：${via.zh} (等候約 ${waitMin}分)`,
          en: `Via transfer at ${via.en} (${waitMin}m)`,
          fromName: via.zh,
          toName: via.zh,
          mins: waitMin,
          coords: [[via.lat, via.lng], [via.lat, via.lng]],
          color: '#64748b',
        },
        ...best2.segments,
      ];
      rawOptions.push({
        id: 'via_combined',
        mode: best1.mode,
        badgeZh: `經由 ${via.zh.replace(/(駅|站)$/g, '')}`,
        badgeEn: `Via ${via.en}`,
        titleZh: `${origin.zh} → ${via.zh} → ${dest.zh}`,
        titleEn: `${origin.en} → ${via.en} → ${dest.en}`,
        totalMins: best1.totalMins + waitMin + best2.totalMins,
        distanceKm: best1.distanceKm + best2.distanceKm,
        fareJpy: best1.fareJpy + best2.fareJpy,
        baseFareJpy: (best1.baseFareJpy || best1.fareJpy) + (best2.baseFareJpy || best2.fareJpy),
        expressFareJpy: (best1.expressFareJpy || 0) + (best2.expressFareJpy || 0),
        transfers: best1.transfers + 1 + best2.transfers,
        headwayMin: Math.max(best1.headwayMin || 10, best2.headwayMin || 10),
        noteZh: `合計車程經由 ${via.zh} · 換乘共 ${best1.transfers + 1 + best2.transfers} 次`,
        noteEn: `Combined itinerary via ${via.en}`,
        segments: segs,
        polyline: comb.flatMap((x) => x.polyline || []),
        color: best1.color,
        commuterPass: best1.commuterPass && best2.commuterPass
          ? {
              m1: best1.commuterPass.m1 + best2.commuterPass.m1,
              m3: best1.commuterPass.m3 + best2.commuterPass.m3,
              m6: best1.commuterPass.m6 + best2.commuterPass.m6,
            }
          : null,
      });
    }
    // Also add cheapest/alternate via combination if distinct modes exist
    const cheap1 = [...l1Pool].sort((a, b) => a.fareJpy - b.fareJpy)[0];
    const cheap2 = [...l2Pool].sort((a, b) => a.fareJpy - b.fareJpy)[0];
    if (cheap1 && cheap2 && (cheap1.id !== best1?.id || cheap2.id !== best2?.id)) {
      const waitMin = 12;
      rawOptions.push({
        id: 'via_budget',
        mode: cheap1.mode,
        badgeZh: `經由節約 (${via.zh.replace(/(駅|站)$/g, '')})`,
        badgeEn: `Budget via ${via.en}`,
        titleZh: `${origin.zh} → ${via.zh} → ${dest.zh}`,
        titleEn: `${origin.en} → ${via.en} → ${dest.en}`,
        totalMins: cheap1.totalMins + waitMin + cheap2.totalMins,
        distanceKm: cheap1.distanceKm + cheap2.distanceKm,
        fareJpy: cheap1.fareJpy + cheap2.fareJpy,
        transfers: cheap1.transfers + 1 + cheap2.transfers,
        headwayMin: 20,
        noteZh: `精省車資組合（經由 ${via.zh}）`,
        noteEn: `Lowest combined fare via ${via.en}`,
        segments: [...cheap1.segments, ...cheap2.segments],
        polyline: [...(cheap1.polyline || []), ...(cheap2.polyline || [])],
        color: cheap1.color,
      });
    }
  } else {
    rawOptions = buildCoreOptions(origin, dest, options);
  }

  if (!rawOptions.length) return [];

  const jst = getJstNow(baseDate);
  const anchorMin =
    timeMode === 'first'
      ? diaType === 'weekend'
        ? 355
        : 340
      : timeMode === 'last'
      ? 1350
      : jst.totalMin;

  // Stamp departure/arrival clock timestamps & match live Yahoo! transit alerts per leg
  const enriched = rawOptions.map((opt) => {
    const hw = Math.max(5, opt.headwayMin || 12);
    const shiftMin = (shiftSteps || 0) * hw;
    let depMin;
    if (timeMode === 'arrive') {
      depMin = anchorMin - opt.totalMins + shiftMin;
    } else if (timeMode === 'last') {
      const lastCap = opt.mode === 'flight' ? 1245 : opt.mode === 'rail' ? 1370 : 1380;
      depMin = lastCap - Math.min(180, Math.round(opt.totalMins * 0.4)) + shiftMin;
    } else {
      depMin = anchorMin + (opt.id === 'drive' ? 0 : 4) + shiftMin;
    }

    let cursorMin = depMin;
    const legsAlerts = [];
    const stampedSegs = opt.segments.map((seg) => {
      const segDep = fmtHm(cursorMin);
      cursorMin += Math.max(1, Math.round(seg.mins));
      const segArr = fmtHm(cursorMin);
      const matchedAl = seg.lineName ? matchRailAlertsForLine(seg.lineName, railAlerts) : [];
      matchedAl.forEach((a) => legsAlerts.push(a));
      return {
        ...seg,
        depTimeStr: segDep,
        arrTimeStr: segArr,
        alerts: matchedAl,
      };
    });

    return {
      ...opt,
      segments: stampedSegs,
      depTimeStr: fmtHm(depMin),
      arrTimeStr: fmtHm(depMin + opt.totalMins),
      diaLabelZh: diaType === 'weekend' ? '休日ダイヤ' : '平日ダイヤ',
      alerts: legsAlerts,
    };
  });

  // Compute 早 / 安 / 楽 badges across all candidates
  let minTime = Infinity;
  let minFare = Infinity;
  let minXfer = Infinity;
  enriched.forEach((o) => {
    if (o.totalMins < minTime) minTime = o.totalMins;
    if (o.fareJpy < minFare) minFare = o.fareJpy;
    if (o.transfers < minXfer) minXfer = o.transfers;
  });

  let taggedTime = false;
  let taggedFare = false;
  let taggedXfer = false;
  enriched.forEach((o) => {
    if (!taggedTime && o.totalMins === minTime) {
      o.isFastest = true;
      taggedTime = true;
    }
    if (!taggedFare && o.fareJpy === minFare) {
      o.isCheapest = true;
      taggedFare = true;
    }
    if (!taggedXfer && o.transfers === minXfer && o.mode !== 'drive') {
      o.isEasiest = true;
      taggedXfer = true;
    }
  });
  // Fallback if drive had lowest transfers and no rail got tagged Easiest
  if (!taggedXfer) {
    const lowestXferAny = enriched.reduce((best, o) => (!best || o.transfers < best.transfers ? o : best), null);
    if (lowestXferAny) lowestXferAny.isEasiest = true;
  }

  enriched.sort((a, b) => {
    if (sortBy === 'cheap') return a.fareJpy - b.fareJpy || a.totalMins - b.totalMins;
    if (sortBy === 'easy') return a.transfers - b.transfers || a.totalMins - b.totalMins;
    return a.totalMins - b.totalMins || a.fareJpy - b.fareJpy;
  });

  return enriched;
}
