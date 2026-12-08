// All-System Real-Time Multi-Modal Japan Transit Telemetry Engine
// Supports: Shinkansen, JR, Metro, Private, 3rd-Sector, LRT/Tram, Monorail, Ropeway,
// Highway Express Buses, Ferries, Water Buses/Sightseeing Buses, and Domestic Trunk Flights.

import { JP_LIMITED_EXPRESS } from '../data/jpExtendedData';
import { JP_FERRIES } from '../data/jpPoisData';
import {
  JP_CITY_WATER_TRANSIT,
  JP_DOMESTIC_FLIGHTS,
  JP_HIGHWAY_BUSES,
  buildGeodesicArc,
} from '../data/jpTransitModesData';
import {
  ALL_SHINKANSEN_LINES,
  SHINKANSEN_STATIONS,
  URBAN_RAIL_LINES,
} from '../data/shinkansenData';
import {
  SHINKANSEN_FULL_CORRIDORS,
  generateTrainNumber,
  getContrastTextColor,
  getJstNow,
  getOrderedStationsForLine,
  getRailLineProfile,
  matchRailAlertsForLine,
  resolveOfficialLineColor,
} from './jpRailTimetable';
import { haversineKm } from './metrics';

function escHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtJstHm(totalMin) {
  const wrap = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrap / 60)).padStart(2, '0')}:${String(wrap % 60).padStart(2, '0')}`;
}

function parseHm(hm, fallback = 360) {
  const [h, m] = String(hm || '').split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : fallback;
}

export function sampleTrackAt(track, progress) {
  if (!track || track.length === 0) return [35.6812, 139.7671];
  if (track.length === 1) return track[0];
  const p = Math.max(0, Math.min(1, progress));
  const segLens = [];
  let total = 0;
  for (let i = 0; i < track.length - 1; i++) {
    const a = track[i];
    const b = track[i + 1];
    const d = Math.hypot((b[0] - a[0]) * 111, (b[1] - a[1]) * 91);
    segLens.push(d);
    total += d;
  }
  if (total <= 0) return track[0];
  let target = p * total;
  for (let i = 0; i < segLens.length; i++) {
    if (target <= segLens[i] || i === segLens.length - 1) {
      const ratio = segLens[i] > 0 ? Math.max(0, Math.min(1, target / segLens[i])) : 0;
      return [
        track[i][0] + (track[i + 1][0] - track[i][0]) * ratio,
        track[i][1] + (track[i + 1][1] - track[i][1]) * ratio,
      ];
    }
    target -= segLens[i];
  }
  return track[track.length - 1];
}

function sliceContinuousBetween(pts, startPt, endPt) {
  if (!pts?.length || pts.length < 2 || !startPt || !endPt) return null;
  let iA = 0;
  let iB = pts.length - 1;
  let dA = Infinity;
  let dB = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const da = Math.hypot(pts[i][0] - startPt[0], pts[i][1] - startPt[1]);
    if (da < dA) {
      dA = da;
      iA = i;
    }
    const db = Math.hypot(pts[i][0] - endPt[0], pts[i][1] - endPt[1]);
    if (db < dB) {
      dB = db;
      iB = i;
    }
  }
  if (iA === iB) return null;
  const lo = Math.min(iA, iB);
  const hi = Math.max(iA, iB);
  const sliced = pts.slice(lo, hi + 1);
  if (iA > iB) sliced.reverse();
  return sliced.length >= 2 ? sliced : null;
}

const SHK_ROLLING_STOCK = {
  TOKAIDO: 'N700S系 16両編成',
  SANYO: 'N700系 / さくら 8–16両',
  KYUSHU: '800系 / N700系 6–8両',
  NISHIKYUSHU: 'N700S かもめ 6両',
  TOHOKU: 'E5系 はやぶさ 10両',
  HOKKAIDO: 'H5系 / E5系 10両',
  JOETSU: 'E7系 12両編成',
  HOKURIKU: 'E7系 / W7系 12両',
  YAMAGATA: 'E8系 / E3系 つばさ 7両',
  AKITA: 'E6系 こまち 7両',
};

const SHK_TRUNK_JUNCTION = {
  HOKKAIDO: 'SHINAOMORI',
  JOETSU: 'OMIYA',
  HOKURIKU: 'TAKASAKI',
  YAMAGATA: 'FUKUSHIMA',
  AKITA: 'MORIOKA',
};

function computeStopFractions(stops) {
  if (!stops || stops.length < 2) return [0, 1];
  const cum = [0];
  let total = 0;
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    const d =
      Number.isFinite(a?.lat) && Number.isFinite(b?.lat)
        ? Math.max(0.4, haversineKm([a.lat, a.lng], [b.lat, b.lng]))
        : 5;
    total += d;
    cum.push(total);
  }
  return cum.map((x) => (total > 0 ? x / total : 0));
}

export function computeVehicleTelemetry(spec, nowMs = Date.now()) {
  const jst = getJstNow(new Date(nowMs));
  const nowSec = nowMs / 1000;
  const rawProg = ((nowSec / Math.max(30, spec.speedCycle || 180)) + (spec.offset || 0)) % 1;
  const normProg = rawProg < 0 ? rawProg + 1 : rawProg;
  const trackProg = spec.dir < 0 ? 1 - normProg : normProg;
  const [lat, lng] = sampleTrackAt(spec.track, trackProg);

  const dirStops =
    spec.stops?.length >= 2
      ? spec.dir < 0
        ? [...spec.stops].reverse()
        : spec.stops
      : [
          { name: spec.originFallback || '始發站', lat: spec.track[0][0], lng: spec.track[0][1] },
          {
            name: spec.destFallback || '終點站',
            lat: spec.track[spec.track.length - 1][0],
            lng: spec.track[spec.track.length - 1][1],
          },
        ];

  const stopFracs = computeStopFractions(dirStops);
  let segIdx = 0;
  for (let i = 0; i < stopFracs.length - 1; i++) {
    if (normProg >= stopFracs[i] && normProg <= stopFracs[i + 1]) {
      segIdx = i;
      break;
    }
    if (normProg > stopFracs[i + 1]) segIdx = i;
  }
  const fromStop = dirStops[segIdx] || dirStops[0];
  const toStop = dirStops[Math.min(dirStops.length - 1, segIdx + 1)] || dirStops[dirStops.length - 1];
  const span = Math.max(0.005, (stopFracs[segIdx + 1] ?? 1) - (stopFracs[segIdx] ?? 0));
  const segmentFrac = Math.max(0, Math.min(1, (normProg - (stopFracs[segIdx] ?? 0)) / span));
  const segmentPct = Math.round(segmentFrac * 100);
  const corridorPct = Math.round(normProg * 100);

  const realTripMin = Math.max(8, spec.realTripMin || 45);
  const remainTotalMin = Math.max(1, Math.round((1 - normProg) * realTripMin));
  const nextFrac = stopFracs[Math.min(stopFracs.length - 1, segIdx + 1)] ?? 1;
  const nextEtaMin = Math.max(1, Math.round((nextFrac - normProg) * realTripMin));

  const maxSpd = spec.maxSpeedKmh || 80;
  let liveSpeedKmh = maxSpd;
  if (spec.modeKey === 'flight') {
    const phase = normProg < 0.16 ? 0.55 + (normProg / 0.16) * 0.45 : normProg > 0.84 ? 0.55 + ((1 - normProg) / 0.16) * 0.45 : 1;
    liveSpeedKmh = Math.round(maxSpd * phase);
  } else if (spec.modeKey === 'ferry' || spec.modeKey === 'water_bus') {
    liveSpeedKmh = Math.round(maxSpd * (0.85 + 0.15 * Math.sin(segmentFrac * Math.PI)));
  } else {
    liveSpeedKmh = Math.round(maxSpd * (0.62 + 0.36 * Math.sin(segmentFrac * Math.PI)));
  }
  const knots =
    spec.modeKey === 'ferry' || spec.modeKey === 'water_bus'
      ? Number((liveSpeedKmh / 1.852).toFixed(1))
      : null;

  let altitudeFt = 0;
  if (spec.modeKey === 'flight' && spec.altitudeFt) {
    const climb =
      normProg < 0.22
        ? Math.sin((normProg / 0.22) * (Math.PI / 2))
        : normProg > 0.78
        ? Math.sin(((1 - normProg) / 0.22) * (Math.PI / 2))
        : 1;
    altitudeFt = Math.max(1200, Math.round((spec.altitudeFt * climb) / 100) * 100);
  }

  const remainingStops = [];
  for (let j = segIdx + 1; j < dirStops.length; j++) {
    const s = dirStops[j];
    const offMin = Math.max(1, Math.round((stopFracs[j] - normProg) * realTripMin));
    remainingStops.push({
      id: s.id || `${spec.id}_st_${j}`,
      idx: j,
      name: s.name,
      nameEn: s.nameEn || '',
      lat: s.lat,
      lng: s.lng,
      isShk: Boolean(s.isShk),
      lines: s.lines || [],
      isStop: true,
      isCurrent: false,
      relPos: 'after',
      offsetMin: offMin,
      distKm: Number(((stopFracs[j] - normProg) * (spec.totalKm || 50)).toFixed(1)),
      timeStr: fmtJstHm(jst.totalMin + offMin),
    });
  }

  return {
    ...spec,
    lat,
    lng,
    jst,
    originName: dirStops[0]?.name || '',
    destName: dirStops[dirStops.length - 1]?.name || '',
    fromStop,
    toStop,
    nextStop: toStop,
    segmentPct,
    corridorPct,
    liveSpeedKmh,
    knots,
    altitudeFt,
    altitudeM: altitudeFt ? Math.round(altitudeFt * 0.3048) : 0,
    nextEtaMin,
    nextArrTimeStr: fmtJstHm(jst.totalMin + nextEtaMin),
    destEtaMin: remainTotalMin,
    destArrTimeStr: fmtJstHm(jst.totalMin + remainTotalMin),
    remainingStops,
    trackProg,
  };
}

export function buildLiveVehiclePopupHtml(telemetry, isZh = true) {
  if (!telemetry) return '';
  const color = telemetry.color || '#0b5cab';
  const txtCol = telemetry.textColor || getContrastTextColor(color);
  const badgeText = isZh ? telemetry.modeBadgeZh : telemetry.modeBadgeEn;
  const isSusp = telemetry.alertStatus === 'suspended';
  const isDel = telemetry.alertStatus === 'delayed';
  const statusPill = isSusp
    ? `<span style="background:#fef2f2;color:#dc2626;border:1px solid #fecaca;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;">⚠ ${isZh ? '停駛注意' : 'Suspended'}</span>`
    : isDel
    ? `<span style="background:#fff7ed;color:#ea580c;border:1px solid #fed7aa;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;">● ${isZh ? '延誤影響' : 'Delayed'}</span>`
    : `<span style="background:#ecfdf5;color:#059669;border:1px solid #a7f3d0;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;">● ${isZh ? '準點運行' : 'On Time'}</span>`;

  const speedText =
    telemetry.modeKey === 'flight'
      ? `FL${Math.round((telemetry.altitudeFt || 32000) / 100)} · ${telemetry.liveSpeedKmh} km/h`
      : telemetry.knots != null
      ? `${telemetry.knots} kt (${telemetry.liveSpeedKmh} km/h)`
      : `${telemetry.liveSpeedKmh} km/h`;

  const nextPreview = (telemetry.remainingStops || []).slice(0, 3);
  const stopsHtml = nextPreview.length
    ? `<div class="popup-tt-box">
        <div class="popup-tt-hdr">
          <span>🧭 ${isZh ? '前方停靠站預告' : 'Upcoming Stops'}</span>
          <span class="num">${isZh ? `全線 ${telemetry.corridorPct}%` : `${telemetry.corridorPct}%`}</span>
        </div>
        ${nextPreview
          .map((st, idx) => {
            const isTerm = idx === nextPreview.length - 1 && telemetry.remainingStops.length <= 3;
            return `<div class="popup-tt-row" style="grid-template-columns:auto minmax(0,1fr) auto auto;">
              <span style="width:7px;height:7px;border-radius:999px;background:${escHtml(idx === 0 ? color : '#94a3b8')};display:inline-block;"></span>
              <span class="popup-tt-dest">${escHtml(st.name)}${isTerm ? ` (${isZh ? '終點' : 'End'})` : ''}</span>
              <span class="popup-tt-time num">${escHtml(st.timeStr)}</span>
              <span class="popup-tt-eta num">${idx === 0 ? `${st.offsetMin}分` : `+${st.offsetMin}分`}</span>
            </div>`;
          })
          .join('')}
      </div>`
    : '';

  return `<div style="min-width:245px;max-width:300px;font-family:Inter,'Noto Sans TC',sans-serif;">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:5px;margin-bottom:4px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:4px;min-width:0;">
        <span style="background:${escHtml(color)};color:${escHtml(txtCol)};font-size:9.8px;font-weight:800;padding:1px 6px;border-radius:999px;white-space:nowrap;">${escHtml(badgeText)}</span>
        <span style="font-size:10.5px;color:#475569;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(telemetry.operator || '')}</span>
      </div>
      ${statusPill}
    </div>
    <div style="font-size:13.8px;font-weight:800;color:#0f172a;line-height:1.25;">${escHtml(telemetry.lineName)} · ${escHtml(telemetry.serviceLabel)}</div>
    <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:3px;">
      ${telemetry.vehicleModel ? `<span class="popup-spec-pill">${escHtml(telemetry.vehicleModel)}</span>` : ''}
      ${telemetry.fareJpy ? `<span class="popup-spec-pill num">💴 ¥${telemetry.fareJpy.toLocaleString()}</span>` : ''}
      ${telemetry.platformHint ? `<span class="popup-spec-pill num">🚪 ${escHtml(telemetry.platformHint)}</span>` : ''}
    </div>
    <div style="margin-top:6px;padding:6px 8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:7px;">
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;font-weight:700;color:#0f172a;gap:6px;">
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(telemetry.fromStop?.name || telemetry.originName)}</span>
        <span style="font-size:10px;color:#64748b;flex-shrink:0;">▶ ${telemetry.segmentPct}% ▶</span>
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:right;">${escHtml(telemetry.toStop?.name || telemetry.destName)}</span>
      </div>
      <div style="height:5px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin-top:4px;">
        <div style="width:${telemetry.segmentPct}%;height:100%;background:${escHtml(color)};border-radius:999px;"></div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:10.3px;color:#475569;margin-top:4px;">
        <span class="num">⚡ ${escHtml(speedText)}</span>
        <span class="num">${isZh ? `終點 ${telemetry.destArrTimeStr}着` : `Dest ${telemetry.destArrTimeStr}`}</span>
      </div>
    </div>
    ${stopsHtml}
  </div>`;
}

export function buildTransportRoutePopupHtml({ item, mode, isZh = true, nowDate = new Date() }) {
  if (!item) return '';
  const jst = getJstNow(nowDate);
  const color = item.color || (mode === 'domestic_flights' ? '#0369a1' : mode === 'ferries' ? '#0284c7' : '#059669');
  const txtCol = getContrastTextColor(color);

  const badgeMap = {
    highway_buses: isZh ? '🚌 高速巴士' : '🚌 Highway Bus',
    domestic_flights: isZh ? '✈️ 國內航線' : '✈️ Domestic Flight',
    ferries: isZh ? '⛴️ 跨海渡輪' : '⛴️ Maritime Ferry',
    city_water_transit:
      item.subMode === 'water_bus'
        ? isZh
          ? '🛥️ 水上巴士'
          : '🛥️ Water Bus'
        : isZh
        ? '🚎 觀光循環巴士'
        : '🚎 Sightseeing Bus',
  };

  const titleEmoji =
    mode === 'domestic_flights'
      ? '✈️'
      : mode === 'ferries'
      ? '⛴️'
      : mode === 'city_water_transit' && item.subMode === 'water_bus'
      ? '🛥️'
      : '🚌';

  const durationText = item.durationMin
    ? item.durationMin >= 60
      ? `${Math.floor(item.durationMin / 60)}h ${item.durationMin % 60}m`
      : `${item.durationMin}m`
    : item.duration || '';

  // Compute upcoming 3 departures for this route
  const hw =
    item.headwayMin ||
    (mode === 'domestic_flights'
      ? Math.max(20, Math.round(960 / Math.max(4, item.dailyFlights || 12)))
      : mode === 'ferries'
      ? 60
      : 30);
  const firstMin = parseHm(item.firstBus || item.firstSvc, 360);
  const lastMin = parseHm(item.lastBus || item.lastSvc, 1380);
  const effNow = jst.totalMin < 240 ? jst.totalMin + 1440 : jst.totalMin;
  const startMin = Math.max(firstMin, effNow);
  const aligned = startMin + ((hw - (startMin % hw)) % hw);
  const dirList =
    mode === 'domestic_flights'
      ? [item.toZh || item.toIata, item.fromZh || item.fromIata].filter(Boolean)
      : item.stops?.length >= 2
      ? [item.stops[item.stops.length - 1].name, item.stops[0].name].filter(Boolean)
      : [item.zh];
  const uniqueDirs = [];
  dirList.forEach((d) => {
    if (d && !uniqueDirs.includes(d)) uniqueDirs.push(d);
  });
  if (!uniqueDirs.length) uniqueDirs.push(item.zh || '本線');

  const dirGroupsHtml = uniqueDirs
    .map((destName, dirIdx) => {
      const dirTitle = isZh ? `▸ 往 ${destName}` : `▸ For ${destName}`;
      const stagger = dirIdx === 0 ? 0 : Math.round(hw * 0.45);
      const dirStart = aligned + stagger;
      const dRows = [];
      for (let i = 0; i < 2; i++) {
        const depM = dirStart <= lastMin ? dirStart + i * hw : firstMin + stagger + i * hw;
        const isNextDay = depM > lastMin;
        const waitM = isNextDay ? null : depM - effNow;
        const seqNum = dirIdx + i * 2;
        const svcCode =
          mode === 'domestic_flights'
            ? `${item.flightPrefixes?.[seqNum % (item.flightPrefixes?.length || 1)] || 'NH'}${11 + seqNum}`
            : mode === 'ferries'
            ? `${seqNum + 1}便`
            : mode === 'highway_buses'
            ? `${101 + seqNum}号`
            : `#${seqNum + 1}`;
        dRows.push({
          svcCode,
          dest: `${destName}${isZh ? '行' : ''}`,
          timeStr: fmtJstHm(isNextDay ? firstMin + stagger + i * hw : depM),
          eta: isNextDay ? (isZh ? '明首班' : 'Next') : waitM <= 2 ? (isZh ? '即將開出' : 'Due') : `${waitM}分`,
        });
      }
      return `<div class="popup-tt-dir-hdr">${escHtml(dirTitle)}</div>${dRows
        .map(
          (r) => `<div class="popup-tt-row" style="grid-template-columns:auto minmax(0,1fr) auto auto;">
            <span class="popup-tt-badge" style="background:${escHtml(color)};color:${escHtml(txtCol)};">${escHtml(r.svcCode)}</span>
            <span class="popup-tt-dest">${escHtml(r.dest)}</span>
            <span class="popup-tt-time num">${escHtml(r.timeStr)}</span>
            <span class="popup-tt-eta num">${escHtml(r.eta)}</span>
          </div>`
        )
        .join('')}`;
    })
    .join('');

  return `<div style="min-width:240px;max-width:295px;font-family:Inter,'Noto Sans TC',sans-serif;">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:5px;margin-bottom:4px;flex-wrap:wrap;">
      <span style="background:${escHtml(color)};color:${escHtml(txtCol)};font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;">${escHtml(badgeMap[mode] || mode)}</span>
      <span style="font-size:10.8px;color:#475569;">${escHtml(item.operator || item.airlines || '')}</span>
    </div>
    <div style="font-size:13.8px;font-weight:800;color:#0f172a;line-height:1.25;">${titleEmoji} ${escHtml(isZh ? item.zh : item.en)}</div>
    <div class="popup-spec-grid">
      ${durationText ? `<span class="popup-spec-pill num">⏱ ${escHtml(durationText)}</span>` : ''}
      ${item.fareJpy ? `<span class="popup-spec-pill num">💴 ¥${item.fareJpy.toLocaleString()}</span>` : ''}
      ${item.dailyFlights ? `<span class="popup-spec-pill num">🛫 每日 ${item.dailyFlights}班</span>` : ''}
      ${item.busTypeZh || item.vesselOrBusZh || item.aircraft ? `<span class="popup-spec-pill">${escHtml(item.busTypeZh || item.vesselOrBusZh || item.aircraft)}</span>` : ''}
    </div>
    <div class="popup-tt-box">
      <div class="popup-tt-hdr">
        <span>🕐 ${isZh ? '最近班次預告（按方向）' : 'Next Departures (By Dir)'}</span>
        <span class="num">JST ${escHtml(jst.timeStr)}</span>
      </div>
      ${dirGroupsHtml}
    </div>
  </div>`;
}

export function buildLiveTransitSpecs({
  overlays = {},
  selectedShinkansen = [],
  selectedRailCats = [],
  railGeo = null,
  expresswaysGeo = null,
  allRailwaysData = null,
  allStationsData = null,
  bounds = null,
  zoom = 6,
  cityLive = null,
}) {
  if (!overlays.live_trains) return [];
  const specs = [];
  const alerts = cityLive?.railAlerts || [];
  const jst = getJstNow();

  const inBounds = (lat, lng, pad = 0.25) => {
    if (!bounds) return true;
    return (
      lat >= bounds.south - pad &&
      lat <= bounds.north + pad &&
      lng >= bounds.west - pad &&
      lng <= bounds.east + pad
    );
  };

  const boxIntersects = (bb) => {
    if (!bounds || !bb) return true;
    return !(bb[2] < bounds.south - 0.1 || bb[0] > bounds.north + 0.1 || bb[3] < bounds.west - 0.1 || bb[1] > bounds.east + 0.1);
  };

  // 1. Shinkansen Live Trains (always included when live_trains + shinkansen or no other transport mode on)
  const hasAnySubMode =
    overlays.shinkansen ||
    overlays.all_railways ||
    overlays.lrt_tram ||
    overlays.monorail_agt ||
    overlays.cable_lrt_other ||
    overlays.urban_rail ||
    overlays.limited_express ||
    overlays.highway_buses ||
    overlays.domestic_flights ||
    overlays.ferries ||
    overlays.city_water_transit;

  if (overlays.shinkansen || !hasAnySubMode) {
    const activeSet = new Set(selectedShinkansen || []);
    ALL_SHINKANSEN_LINES.filter((l) => activeSet.has(l.code)).forEach((line, lIdx) => {
      const corridorIds = SHINKANSEN_FULL_CORRIDORS[line.code] || line.stationIds || [];
      const sts = corridorIds
        .map((id) => SHINKANSEN_STATIONS[id])
        .filter(Boolean)
        .map((s) => ({ id: s.id, name: s.zh, nameEn: s.en, lat: s.lat, lng: s.lng, isShk: true, lines: s.lines }));
      if (sts.length < 2) return;

      // Join TOHOKU trunk slice if branch Shinkansen runs through Tokyo
      const branchCont = railGeo?.shinkansen?.[line.code]?.continuous;
      const tohokuCont = railGeo?.shinkansen?.TOHOKU?.continuous;
      const jId = SHK_TRUNK_JUNCTION[line.code];
      let track = null;
      if (jId && SHINKANSEN_STATIONS[jId] && SHINKANSEN_STATIONS.TOKYO && tohokuCont?.length && branchCont?.length) {
        const jSt = SHINKANSEN_STATIONS[jId];
        const tSt = SHINKANSEN_STATIONS.TOKYO;
        const trunkLeg = sliceContinuousBetween(tohokuCont, [tSt.lat, tSt.lng], [jSt.lat, jSt.lng]);
        if (trunkLeg?.length) {
          track = [...trunkLeg, ...branchCont.slice(1)];
        }
      }
      if (!track?.length) {
        track = branchCont?.length >= 2 ? branchCont : sts.map((s) => [s.lat, s.lng]);
      }

      const totalKm = Math.round(
        sts.reduce((acc, s, idx) => (idx === 0 ? 0 : acc + haversineKm([sts[idx - 1].lat, sts[idx - 1].lng], [s.lat, s.lng]) * 1.15), 0)
      );
      const count = sts.length >= 16 ? 4 : 2;
      const svcShort = line.trains.split(' ')[0];
      const lineAlerts = matchRailAlertsForLine(line.zh, alerts);
      const alertStatus = lineAlerts.some((a) => a.severity === 'suspended')
        ? 'suspended'
        : lineAlerts.length > 0
        ? 'delayed'
        : 'on_time';

      for (let t = 0; t < count; t++) {
        const dir = t % 2 === 0 ? 1 : -1;
        const trNo = generateTrainNumber({
          lineName: line.zh,
          category: 'shinkansen',
          serviceShort: svcShort,
          direction: dir > 0 ? 'down' : 'up',
          depMin: jst.totalMin,
          slotIdx: t,
        });
        const label = `${svcShort}${trNo.replace('号', '')}`;
        const realTripMin = Math.max(45, Math.round((totalKm / Math.max(160, (line.maxSpeedKmh || 270) * 0.72)) * 60));
        specs.push({
          id: `live_shk_${line.code}_${t}`,
          modeKey: 'shinkansen',
          modeBadgeZh: '🚄 新幹線',
          modeBadgeEn: '🚄 Shinkansen',
          pinType: 'train_live',
          pinSize: 20,
          shortLabel: label,
          lineName: line.zh,
          operator: line.operator,
          serviceLabel: `${svcShort} ${trNo}`,
          vehicleModel: SHK_ROLLING_STOCK[line.code] || '新幹線 16両',
          color: line.color,
          textColor: getContrastTextColor(line.color),
          maxSpeedKmh: line.maxSpeedKmh || 285,
          totalKm,
          fareJpy: Math.round((totalKm * 24) / 100) * 100,
          platformHint: `${11 + ((lIdx * 2 + (dir > 0 ? 0 : 1)) % 8)}番線`,
          alerts: lineAlerts,
          alertStatus,
          track,
          stops: sts,
          dir,
          speedCycle: Math.max(480, Math.round(realTripMin * 60)),
          realTripMin,
          offset: t / count + lIdx * 0.13,
        });
      }
    });
  }

  // 2. All-Japan OSM Railways + LRT/Tram + Monorail/AGT + Cableway (viewport-culled + quota diversity for 60fps!)
  if (
    (overlays.all_railways || overlays.lrt_tram || overlays.monorail_agt || overlays.cable_lrt_other) &&
    allRailwaysData?.lines?.length
  ) {
    const activeCatSet = new Set(selectedRailCats || []);
    const lrtSet = new Set(['lrt_tram', 'tram_mono']);
    const monoSet = new Set(['mono_other']);
    const cableSet = new Set(['cable_ropeway']);
    const cand = [];
    for (const ln of allRailwaysData.lines) {
      if (!ln?.s?.length) continue;
      const inAll = Boolean(overlays.all_railways && activeCatSet.has(ln.c) && !(overlays.shinkansen && ln.c === 'shinkansen'));
      const inLrt = Boolean(overlays.lrt_tram && lrtSet.has(ln.c));
      const inMono = Boolean(overlays.monorail_agt && monoSet.has(ln.c));
      const inCable = Boolean(overlays.cable_lrt_other && cableSet.has(ln.c));
      if (!inAll && !inLrt && !inMono && !inCable) continue;
      if (ln.c === 'shinkansen' && overlays.shinkansen) continue;
      if (!boxIntersects(ln.bb)) continue;
      cand.push(ln);
    }

    // Prioritize higher station count & longer lines, enforcing category quota diversity
    cand.sort((a, b) => (b.st || 0) - (a.st || 0) || (b.km || 0) - (a.km || 0));
    const maxOsmVehicles = zoom < 9 ? 16 : zoom < 12 ? 24 : 32;
    const picked = [];
    const seenIds = new Set();
    const quotas = [
      ['lrt_tram', 8],
      ['mono_other', 8],
      ['cable_ropeway', 6],
    ];
    quotas.forEach(([catKey, qCap]) => {
      let cCount = 0;
      for (const ln of cand) {
        if (picked.length >= maxOsmVehicles || cCount >= qCap) break;
        if (ln.c === catKey || (catKey === 'lrt_tram' && ln.c === 'tram_mono')) {
          const lid = ln.id || ln.n;
          if (!seenIds.has(lid)) {
            seenIds.add(lid);
            picked.push(ln);
            cCount += 1;
          }
        }
      }
    });
    for (const ln of cand) {
      if (picked.length >= maxOsmVehicles) break;
      const lid = ln.id || ln.n;
      if (!seenIds.has(lid)) {
        seenIds.add(lid);
        picked.push(ln);
      }
    }

    picked.forEach((ln, idx) => {
      let bestSeg = ln.s[0];
      for (const s of ln.s) {
        if (s.length > bestSeg.length) bestSeg = s;
      }
      if (!bestSeg || bestSeg.length < 2) return;

      const ordSt = allStationsData ? getOrderedStationsForLine(ln, allStationsData) : [];
      const stops =
        ordSt.length >= 2
          ? ordSt.map((s) => ({ id: s.id, name: s.name, nameEn: s.nameEn, lat: s.lat, lng: s.lng, lines: s.lines }))
          : [
              { name: `${ln.n} 起點`, lat: bestSeg[0][0], lng: bestSeg[0][1] },
              { name: `${ln.n} 終點`, lat: bestSeg[bestSeg.length - 1][0], lng: bestSeg[bestSeg.length - 1][1] },
            ];

      const col = resolveOfficialLineColor(ln.n, ln.col, ln.c);
      const profile = getRailLineProfile(ln, 'all_railways');
      const isCable = ln.c === 'cable_ropeway';
      const isTram = ln.c === 'lrt_tram';
      const pinType = isCable ? 'cable_car' : isTram ? 'tram' : 'train_live';
      const badgeMap = {
        jr: ['🚆 JR在來線', '🚆 JR Line'],
        metro: ['🚇 地下鐵', '🚇 Subway'],
        private: ['🚆 私鐵', '🚆 Private'],
        third_sector: ['🚆 第三部門', '🚆 3rd-Sec'],
        lrt_tram: ['🚊 輕軌/市電', '🚊 LRT/Tram'],
        cable_ropeway: ['🚡 纜車', '🚡 Ropeway'],
        mono_other: ['🚝 單軌/新交通', '🚝 Monorail'],
      };
      const [bZh, bEn] = badgeMap[ln.c] || ['🚆 鐵道', '🚆 Rail'];
      const dir = idx % 2 === 0 ? 1 : -1;
      const trNo = generateTrainNumber({
        lineName: ln.n,
        category: ln.c,
        serviceShort: profile.services?.[0]?.short || '普通',
        direction: dir > 0 ? 'dirA' : 'dirB',
        depMin: jst.totalMin,
        slotIdx: idx,
      });
      const kmVal = ln.km || 24;
      const maxSpd = isCable ? 18 : isTram ? 38 : profile.maxSpeedKmh || 90;
      const lineAlerts = matchRailAlertsForLine(ln.n, alerts);
      const alertStatus = lineAlerts.some((a) => a.severity === 'suspended')
        ? 'suspended'
        : lineAlerts.length > 0
        ? 'delayed'
        : 'on_time';

      const realTripMin = Math.max(12, Math.round((kmVal / Math.max(15, maxSpd * 0.55)) * 60));
      specs.push({
        id: `live_osm_${ln.id || idx}`,
        modeKey: ln.c,
        modeBadgeZh: bZh,
        modeBadgeEn: bEn,
        pinType,
        pinSize: isCable || isTram ? 18 : 19,
        shortLabel: ln.n.replace(/(線|本線|東京メトロ|都営地下鉄)/g, '').slice(0, 5) || '列車',
        lineName: ln.n,
        operator: ln.o || profile.operator,
        serviceLabel: `${profile.services?.[0]?.short || '普通'} ${trNo}`,
        vehicleModel: isCable ? '空中纜車/登山纜車' : isTram ? '超低床LRT電車' : `${profile.categoryLabelZh}通勤編成`,
        color: col,
        textColor: getContrastTextColor(col),
        maxSpeedKmh: maxSpd,
        totalKm: kmVal,
        fareJpy: Math.min(2400, Math.max(180, Math.round((160 + kmVal * 15) / 10) * 10)),
        platformHint: `${1 + (idx % 6)}番線`,
        alerts: lineAlerts,
        alertStatus,
        track: bestSeg,
        stops,
        dir,
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
        offset: (idx * 0.19) % 1,
      });
    });
  }

  // 3. Curated Urban Rail & Limited Express when their layers are enabled (deduplicate against OSM specs)
  const osmCoveredNames = new Set(
    specs
      .filter((s) => s.id.startsWith('live_osm_'))
      .map((s) => String(s.lineName || '').replace(/\s+/g, ''))
  );
  const isUrbanCoveredByOsm = (line) => {
    const zh = String(line.zh || '');
    for (const nm of osmCoveredNames) {
      if (line.code === 'YUI_RAIL' && (nm.includes('沖縄都市モノレール') || nm.includes('ゆいレール'))) return true;
      if (line.code === 'YAMANOTE' && nm.includes('山手線')) return true;
      if (line.code === 'OSAKA_LOOP' && nm.includes('大阪環状線')) return true;
      if (line.code === 'NEX' && nm.includes('成田線')) return true;
      if (line.code === 'SKYLINER' && nm.includes('成田空港線')) return true;
      if (line.code === 'HARUKA' && nm.includes('関西空港線')) return true;
      if (line.code === 'MEITETSU_MU' && nm.includes('常滑線')) return true;
      if (nm && zh.includes(nm)) return true;
    }
    return false;
  };

  if (overlays.urban_rail) {
    URBAN_RAIL_LINES.forEach((line, idx) => {
      if (isUrbanCoveredByOsm(line)) return;
      const segs = railGeo?.urban?.[line.code]?.segments;
      const track = segs?.[0] || line.coords;
      if (!track?.length || track.length < 2) return;
      if (!inBounds(track[Math.floor(track.length / 2)][0], track[Math.floor(track.length / 2)][1], 1.5)) return;
      const profile = getRailLineProfile(line, 'urban_rail');
      const col = resolveOfficialLineColor(line.zh, line.color, profile.categoryKey);
      const dir = idx % 2 === 0 ? 1 : -1;
      const realTripMin = 42;
      specs.push({
        id: `live_urb_${line.code}`,
        modeKey: profile.categoryKey,
        modeBadgeZh: profile.categoryLabelZh,
        modeBadgeEn: profile.categoryLabelEn,
        pinType: 'train_live',
        pinSize: 19,
        shortLabel: line.zh.replace(/(電車|環狀線|特急)/g, '').slice(0, 5),
        lineName: line.zh,
        operator: profile.operator,
        serviceLabel: generateTrainNumber({ lineName: line.zh, category: 'jr', serviceShort: '快速', direction: dir > 0 ? 'dirA' : 'dirB', depMin: jst.totalMin, slotIdx: idx }),
        vehicleModel: '都心/機場聯絡編成',
        color: col,
        textColor: getContrastTextColor(col),
        maxSpeedKmh: profile.maxSpeedKmh || 100,
        totalKm: 35,
        fareJpy: 500,
        platformHint: `${2 + (idx % 4)}番線`,
        alerts: matchRailAlertsForLine(line.zh, alerts),
        alertStatus: 'on_time',
        track,
        stops: [
          { name: `${line.zh.split(' ')[0]} 起點`, lat: track[0][0], lng: track[0][1] },
          { name: `${line.zh.split(' ')[0]} 終點`, lat: track[track.length - 1][0], lng: track[track.length - 1][1] },
        ],
        dir,
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
        offset: (idx * 0.23) % 1,
      });
    });
  }

  if (overlays.limited_express) {
    JP_LIMITED_EXPRESS.forEach((line, idx) => {
      const segs = railGeo?.limited_express?.[line.id]?.segments;
      const track = segs?.[0] || line.coords;
      if (!track?.length || track.length < 2) return;
      const dir = idx % 2 === 0 ? 1 : -1;
      const realTripMin = 135;
      specs.push({
        id: `live_lex_${line.id}`,
        modeKey: 'jr',
        modeBadgeZh: '🚆 JR觀光特急',
        modeBadgeEn: '🚆 JR Express',
        pinType: 'train_live',
        pinSize: 19,
        shortLabel: line.zh.split(' ')[0].slice(0, 4),
        lineName: line.zh,
        operator: 'JR 在來線特急',
        serviceLabel: `特急 ${3 + idx * 2}号`,
        vehicleModel: 'E353系 / 287系 特急',
        color: line.color || '#7c3aed',
        textColor: getContrastTextColor(line.color || '#7c3aed'),
        maxSpeedKmh: 130,
        totalKm: 165,
        fareJpy: 4800,
        platformHint: `${3 + (idx % 5)}番線`,
        alerts: matchRailAlertsForLine(line.zh, alerts),
        alertStatus: 'on_time',
        track,
        stops: [
          { name: `${line.zh.split(' ')[0]} 起點`, lat: track[0][0], lng: track[0][1] },
          { name: `${line.zh.split(' ')[0]} 終點`, lat: track[track.length - 1][0], lng: track[track.length - 1][1] },
        ],
        dir,
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
        offset: (idx * 0.17) % 1,
      });
    });
  }

  // 4. Highway Express Buses
  if (overlays.highway_buses) {
    JP_HIGHWAY_BUSES.forEach((bus, idx) => {
      const expSegs = expresswaysGeo?.[bus.expresswayId]?.segments;
      const track = expSegs?.[0]?.length >= 2 ? expSegs[0] : bus.coords;
      const dir = idx % 2 === 0 ? 1 : -1;
      const realTripMin = bus.durationMin || 180;
      specs.push({
        id: `live_bus_${bus.id}`,
        modeKey: 'highway_bus',
        modeBadgeZh: '🚌 高速巴士',
        modeBadgeEn: '🚌 Highway Bus',
        pinType: 'bus',
        pinSize: 19,
        shortLabel: bus.zh.split('(')[0].replace(/(高速|バス|号)/g, '').trim().slice(0, 4) || '高速',
        lineName: bus.zh,
        operator: bus.operator,
        serviceLabel: `${101 + idx * 2}便`,
        vehicleModel: bus.busTypeZh,
        color: bus.color || '#059669',
        textColor: getContrastTextColor(bus.color || '#059669'),
        maxSpeedKmh: 92,
        totalKm: Math.round((realTripMin / 60) * 76),
        fareJpy: bus.fareJpy,
        platformHint: '高速巴士總站',
        alerts: [],
        alertStatus: 'on_time',
        track,
        stops: bus.stops,
        dir,
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
        offset: (idx * 0.21) % 1,
      });
    });
  }

  // 5. Ferries (Cross-Sea Maritime Vessels)
  if (overlays.ferries) {
    JP_FERRIES.forEach((f, idx) => {
      const dir = idx % 2 === 0 ? 1 : -1;
      const realTripMin = 60;
      specs.push({
        id: `live_ferry_${f.id}`,
        modeKey: 'ferry',
        modeBadgeZh: '⛴️ 跨海渡輪',
        modeBadgeEn: '⛴️ Maritime Ferry',
        pinType: 'ferry',
        pinSize: 19,
        shortLabel: f.zh.split('(')[0].replace(/(渡輪|汽船|フェリー|高速船.*)/g, '').trim().slice(0, 4) || '渡輪',
        lineName: f.zh,
        operator: f.operator,
        serviceLabel: `第${(idx % 6) + 1}便`,
        vehicleModel: /高速船|Jetfoil/i.test(f.en) ? '噴射水翼船 (Jetfoil)' : '大型載車客輪',
        color: '#0284c7',
        textColor: '#ffffff',
        maxSpeedKmh: /Jetfoil/i.test(f.en) ? 74 : 38,
        totalKm: 65,
        fareJpy: f.fareJpy,
        platformHint: '渡輪碼頭',
        alerts: [],
        alertStatus: 'on_time',
        track: f.coords,
        stops: [
          { name: f.coords[0] ? `${f.zh.match(/\(([^–↔]+)/)?.[1]?.trim() || '出港埠'}` : '出港', lat: f.coords[0][0], lng: f.coords[0][1] },
          { name: f.zh.match(/[–↔]([^)]+)\)/)?.[1]?.trim() || '對岸港', lat: f.coords[f.coords.length - 1][0], lng: f.coords[f.coords.length - 1][1] },
        ],
        dir,
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
        offset: (idx * 0.27) % 1,
      });
    });
  }

  // 6. Water Buses & Sightseeing Loop Buses
  if (overlays.city_water_transit) {
    JP_CITY_WATER_TRANSIT.forEach((cw, idx) => {
      const isWater = cw.subMode === 'water_bus';
      const dir = idx % 2 === 0 ? 1 : -1;
      const realTripMin = cw.durationMin || 40;
      specs.push({
        id: `live_cw_${cw.id}`,
        modeKey: cw.subMode,
        modeBadgeZh: isWater ? '🛥️ 水上巴士' : '🚎 觀光巴士',
        modeBadgeEn: isWater ? '🛥️ Water Bus' : '🚎 City Bus',
        pinType: isWater ? 'water_bus' : 'bus',
        pinSize: 18,
        shortLabel: cw.zh.split('(')[0].replace(/(東京都觀光汽船|都市|觀光特急|周遊)/g, '').trim().slice(0, 4) || (isWater ? '水上' : '巴士'),
        lineName: cw.zh,
        operator: cw.operator,
        serviceLabel: isWater ? `クルーズ ${12 + idx}便` : `觀光循環 #${idx + 1}`,
        vehicleModel: cw.vesselOrBusZh,
        color: cw.color || (isWater ? '#06b6d4' : '#ea580c'),
        textColor: getContrastTextColor(cw.color || '#06b6d4'),
        maxSpeedKmh: isWater ? 26 : 36,
        totalKm: 18,
        fareJpy: cw.fareJpy,
        platformHint: isWater ? '水陸棧橋' : '觀光停靠站',
        alerts: [],
        alertStatus: 'on_time',
        track: cw.coords,
        stops: cw.stops,
        dir,
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
        offset: (idx * 0.19) % 1,
      });
    });
  }

  // 7. Domestic Trunk Flights (along smooth geodesic arcs!)
  if (overlays.domestic_flights) {
    JP_DOMESTIC_FLIGHTS.forEach((fl, idx) => {
      const arc = buildGeodesicArc(fl.fromCoords, fl.toCoords, 28);
      const dir = idx % 2 === 0 ? 1 : -1;
      const prefix = fl.flightPrefixes?.[0] || 'NH';
      const flNum = `${prefix}${51 + idx * 2}`;
      const realTripMin = fl.durationMin || 90;
      specs.push({
        id: `live_fl_${fl.id}`,
        modeKey: 'flight',
        modeBadgeZh: '✈️ 國內航班',
        modeBadgeEn: '✈️ Flight',
        pinType: 'airport',
        pinSize: 20,
        shortLabel: flNum,
        lineName: fl.zh,
        operator: fl.airlines,
        serviceLabel: `${flNum}便`,
        vehicleModel: fl.aircraft,
        color: fl.color || '#0369a1',
        textColor: '#ffffff',
        maxSpeedKmh: fl.cruiseKmh || 835,
        altitudeFt: fl.cruiseAltFt || 36000,
        totalKm: Math.round(haversineKm(fl.fromCoords, fl.toCoords)),
        fareJpy: fl.fareJpy,
        platformHint: `${fl.fromIata} 國內線航廈`,
        alerts: [],
        alertStatus: 'on_time',
        track: arc,
        stops: [
          { name: `${fl.fromZh} (${fl.fromIata})`, lat: fl.fromCoords[0], lng: fl.fromCoords[1] },
          { name: `${fl.toZh} (${fl.toIata})`, lat: fl.toCoords[0], lng: fl.toCoords[1] },
        ],
        dir,
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
        offset: (idx * 0.24) % 1,
      });
    });
  }

  return specs.slice(0, 88);
}
