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
  getShinkansenSegmentInfo,
} from '../data/shinkansenData';
import {
  SHINKANSEN_FULL_CORRIDORS,
  SHINKANSEN_SERVICE_RULES,
  generateTrainNumber,
  getContrastTextColor,
  getJstNow,
  getOrderedStationsForLine,
  getRailLineProfile,
  matchRailAlertsForLine,
  resolveOfficialLineColor,
} from './jpRailTimetable';
import {
  LIMITED_EXPRESS_STOPS,
  URBAN_RAIL_BRANCHES,
  URBAN_RAIL_STOPS,
} from '../data/curatedRailStops';
import { normalizeLang, pickName, tr, zhToJaText } from './i18n';
import { haversineKm } from './metrics';
import { sliceTrackBetween } from './polylineCodec';

export { URBAN_RAIL_STOPS, URBAN_RAIL_BRANCHES, LIMITED_EXPRESS_STOPS };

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
    const d = haversineKm(track[i], track[i + 1]);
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

function projectPtOnSeg(pt, a, b) {
  const cos = Math.cos((pt[0] * Math.PI) / 180);
  const dx = (b[1] - a[1]) * cos;
  const dy = b[0] - a[0];
  const px = (pt[1] - a[1]) * cos;
  const py = pt[0] - a[0];
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, (px * dx + py * dy) / len2)) : 0;
  const proj = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  return { t, proj, distKm: haversineKm(pt, proj) };
}

function computeStopFractions(stops) {
  if (!stops || stops.length < 2) return [0, 1];
  const cum = [0];
  let total = 0;
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    const d =
      Number.isFinite(a?.lat) && Number.isFinite(b?.lat)
        ? Math.max(0.2, haversineKm([a.lat, a.lng], [b.lat, b.lng]))
        : 5;
    total += d;
    cum.push(total);
  }
  return cum.map((x) => (total > 0 ? x / total : 0));
}

function slicePolylineByArc(pts, cumKm, startKm, endKm) {
  const n = pts.length;
  if (n < 2) return pts;
  const sKm = Math.max(0, Math.min(cumKm[n - 1], startKm));
  const eKm = Math.max(sKm, Math.min(cumKm[n - 1], endKm));
  const interpAt = (kmVal) => {
    for (let i = 0; i < n - 1; i++) {
      if (kmVal <= cumKm[i + 1] + 1e-9 || i === n - 2) {
        const span = cumKm[i + 1] - cumKm[i];
        const r = span > 1e-9 ? Math.max(0, Math.min(1, (kmVal - cumKm[i]) / span)) : 0;
        return {
          idx: i,
          pt: [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * r, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * r],
        };
      }
    }
    return { idx: n - 2, pt: pts[n - 1] };
  };
  const aInfo = interpAt(sKm);
  const bInfo = interpAt(eKm);
  const out = [aInfo.pt];
  for (let i = aInfo.idx + 1; i <= bInfo.idx; i++) {
    const p = pts[i];
    const prev = out[out.length - 1];
    if (Math.abs(p[0] - prev[0]) > 1e-6 || Math.abs(p[1] - prev[1]) > 1e-6) {
      out.push(p);
    }
  }
  const prevEnd = out[out.length - 1];
  if (Math.abs(bInfo.pt[0] - prevEnd[0]) > 1e-6 || Math.abs(bInfo.pt[1] - prevEnd[1]) > 1e-6) {
    out.push(bInfo.pt);
  }
  return out.length >= 2 ? out : [aInfo.pt, bInfo.pt];
}

export function buildContinuousTrackFromSegments(segments, stops) {
  const valid = (segments || []).filter((s) => Array.isArray(s) && s.length >= 2);
  if (!stops || stops.length < 2) return valid[0] || [];
  if (!valid.length) return stops.map((s) => [s.lat, s.lng]);
  if (valid.length === 1) return valid[0];

  const s0 = [stops[0].lat, stops[0].lng];
  const sMid = [stops[Math.floor(stops.length / 2)].lat, stops[Math.floor(stops.length / 2)].lng];
  const sL = [stops[stops.length - 1].lat, stops[stops.length - 1].lng];
  const endTol = Math.max(3.0, Math.min(8.0, 0.08 * Math.max(1, haversineKm(s0, sL))));

  // Fast path: check if a single OSM segment covers start, mid, and end cleanly
  let bestSingle = null;
  let bestSingleScore = Infinity;
  for (const seg of valid) {
    let d0 = Infinity;
    let dM = Infinity;
    let dL = Infinity;
    for (let i = 0; i < seg.length; i++) {
      const p = seg[i];
      const a0 = haversineKm(p, s0);
      if (a0 < d0) d0 = a0;
      const aM = haversineKm(p, sMid);
      if (aM < dM) dM = aM;
      const aL = haversineKm(p, sL);
      if (aL < dL) dL = aL;
    }
    if (d0 <= endTol && dM <= Math.max(4.0, endTol) && dL <= endTol) {
      const sc = d0 + dM + dL;
      if (sc < bestSingleScore) {
        bestSingleScore = sc;
        bestSingle = seg;
      }
    }
  }
  if (bestSingle) return bestSingle;

  const segMeta = valid.map((seg) => {
    let minLa = Infinity, minLn = Infinity, maxLa = -Infinity, maxLn = -Infinity;
    for (const p of seg) {
      if (p[0] < minLa) minLa = p[0];
      if (p[0] > maxLa) maxLa = p[0];
      if (p[1] < minLn) minLn = p[1];
      if (p[1] > maxLn) maxLn = p[1];
    }
    return { seg, minLa, minLn, maxLa, maxLn };
  });

  const full = [];
  const pushPt = (p) => {
    const prev = full[full.length - 1];
    if (!prev || Math.abs(prev[0] - p[0]) > 1e-6 || Math.abs(prev[1] - p[1]) > 1e-6) {
      full.push([p[0], p[1]]);
    }
  };

  for (let i = 0; i < stops.length - 1; i++) {
    const a = [stops[i].lat, stops[i].lng];
    const b = [stops[i + 1].lat, stops[i + 1].lng];
    const legKm = Math.max(0.25, haversineKm(a, b));
    const endLim = Math.max(2.0, 0.35 * legKm);
    const padDeg = endLim / 85 + 0.02;
    const loLa = Math.min(a[0], b[0]) - padDeg;
    const hiLa = Math.max(a[0], b[0]) + padDeg;
    const loLn = Math.min(a[1], b[1]) - padDeg;
    const hiLn = Math.max(a[1], b[1]) + padDeg;

    let bestSlice = null;
    let bestScore = Infinity;
    for (const { seg, minLa, minLn, maxLa, maxLn } of segMeta) {
      if (maxLa < loLa || minLa > hiLa || maxLn < loLn || minLn > hiLn) continue;
      let ia = -1, da = Infinity, ib = -1, db = Infinity;
      for (let k = 0; k < seg.length; k++) {
        const d1 = haversineKm(seg[k], a);
        if (d1 < da) { da = d1; ia = k; }
        const d2 = haversineKm(seg[k], b);
        if (d2 < db) { db = d2; ib = k; }
      }
      if (ia < 0 || ib < 0 || ia === ib || da > endLim || db > endLim) continue;
      const slice = ia < ib ? seg.slice(ia, ib + 1) : seg.slice(ib, ia + 1).reverse();
      let skm = 0;
      for (let k = 1; k < slice.length; k++) skm += haversineKm(slice[k - 1], slice[k]);
      if (skm > Math.max(2.8 * legKm, legKm + 8.0)) continue;
      const score = da + db + skm * 0.04;
      if (score < bestScore) {
        bestScore = score;
        bestSlice = slice;
      }
    }

    if (bestSlice?.length >= 2) {
      if (haversineKm(a, bestSlice[0]) > 0.35) pushPt(a);
      bestSlice.forEach(pushPt);
      if (haversineKm(b, bestSlice[bestSlice.length - 1]) > 0.35) pushPt(b);
    } else {
      pushPt(a);
      pushPt(b);
    }
  }
  return full.length >= 2 ? full : stops.map((s) => [s.lat, s.lng]);
}

export function alignTrackAndStops(rawTrack, stops) {
  const validStops = (stops || []).filter((s) => Number.isFinite(s?.lat) && Number.isFinite(s?.lng));
  const fbFromStops = () => {
    if (validStops.length < 2) {
      return { track: rawTrack || [[35.6812, 139.7671], [35.69, 139.77]], stopFracs: [0, 1], trackKm: 1 };
    }
    const fbPts = validStops.map((s) => [s.lat, s.lng]);
    const cum = [0];
    let tot = 0;
    for (let i = 1; i < fbPts.length; i++) {
      tot += Math.max(0.2, haversineKm(fbPts[i - 1], fbPts[i]));
      cum.push(tot);
    }
    return {
      track: fbPts,
      stopFracs: cum.map((x, idx) => (idx === 0 ? 0 : idx === cum.length - 1 ? 1 : x / tot)),
      trackKm: tot,
    };
  };

  if (validStops.length < 2) {
    const clean = (rawTrack || []).filter((p) => Number.isFinite(p?.[0]) && Number.isFinite(p?.[1]));
    return { track: clean.length >= 2 ? clean : fbFromStops().track, stopFracs: [0, 1], trackKm: 10 };
  }

  let pts = [];
  for (const p of rawTrack || []) {
    if (!Number.isFinite(p?.[0]) || !Number.isFinite(p?.[1])) continue;
    const prev = pts[pts.length - 1];
    if (!prev || Math.abs(p[0] - prev[0]) > 1e-6 || Math.abs(p[1] - prev[1]) > 1e-6) {
      pts.push([p[0], p[1]]);
    }
  }
  if (pts.length < 2) return fbFromStops();

  const st0 = [validStops[0].lat, validStops[0].lng];
  const stL = [validStops[validStops.length - 1].lat, validStops[validStops.length - 1].lng];
  const isClosedLoop = validStops.length >= 3 && haversineKm(st0, stL) < 1.2;

  if (isClosedLoop) {
    // Rotate closed loop ring so index 0 is closest to stops[0] if track starts/ends near the same loop
    if (haversineKm(pts[0], pts[pts.length - 1]) < 1.5 && haversineKm(pts[0], st0) > 1.0) {
      let bestK = 0;
      let bestD = Infinity;
      for (let i = 0; i < pts.length; i++) {
        const d = haversineKm(pts[i], st0);
        if (d < bestD) { bestD = d; bestK = i; }
      }
      if (bestK > 0 && bestK < pts.length - 1) {
        pts = [...pts.slice(bestK), ...pts.slice(0, bestK), pts[bestK]];
      }
    }
    const buildCum = (arr) => {
      const c = [0];
      for (let i = 1; i < arr.length; i++) c.push(c[i - 1] + haversineKm(arr[i - 1], arr[i]));
      return c;
    };
    const cTest = buildCum(pts);
    const totTest = cTest[cTest.length - 1] || 1;
    const approxArc = (st) => {
      let bestA = 0, bestD = Infinity;
      const p = [st.lat, st.lng];
      for (let i = 0; i < pts.length - 1; i++) {
        const pr = projectPtOnSeg(p, pts[i], pts[i + 1]);
        if (pr.distKm < bestD) {
          bestD = pr.distKm;
          bestA = cTest[i] + pr.t * (cTest[i + 1] - cTest[i]);
        }
      }
      return bestA / totTest;
    };
    if (approxArc(validStops[1]) > approxArc(validStops[validStops.length - 2])) {
      pts.reverse();
    }
  } else {
    const dFwd = haversineKm(pts[0], st0) + haversineKm(pts[pts.length - 1], stL);
    const dRev = haversineKm(pts[0], stL) + haversineKm(pts[pts.length - 1], st0);
    if (dRev + 0.05 < dFwd) pts.reverse();
  }

  const cumKm = [0];
  for (let i = 1; i < pts.length; i++) {
    cumKm.push(cumKm[i - 1] + haversineKm(pts[i - 1], pts[i]));
  }
  const totalKm = cumKm[pts.length - 1];
  if (totalKm <= 0.1) return fbFromStops();

  // Monotonic stop projection along pts
  const arcKm = [];
  const projDists = [];
  let minSegIdx = 0;
  for (let sIdx = 0; sIdx < validStops.length; sIdx++) {
    const target = [validStops[sIdx].lat, validStops[sIdx].lng];
    let bestSeg = minSegIdx;
    let bestArc = sIdx === 0 ? 0 : arcKm[sIdx - 1];
    let bestDist = Infinity;

    // On closed loop terminal stop, project near end of track
    const searchStart =
      isClosedLoop && sIdx === validStops.length - 1
        ? Math.max(minSegIdx, Math.floor((pts.length - 1) * 0.65))
        : minSegIdx;

    for (let i = searchStart; i < pts.length - 1; i++) {
      const pr = projectPtOnSeg(target, pts[i], pts[i + 1]);
      if (pr.distKm < bestDist) {
        bestDist = pr.distKm;
        bestSeg = i;
        bestArc = cumKm[i] + pr.t * (cumKm[i + 1] - cumKm[i]);
      }
    }
    if (sIdx > 0 && bestArc < arcKm[sIdx - 1]) {
      bestArc = arcKm[sIdx - 1];
    }
    minSegIdx = bestSeg;
    arcKm.push(bestArc);
    projDists.push(bestDist);
  }

  const startArc = arcKm[0];
  const endArc = arcKm[arcKm.length - 1];
  const coveredKm = endArc - startArc;
  const maxProjDistKm = Math.max(...projDists);

  if (coveredKm <= 0.1 || maxProjDistKm > Math.max(8.0, 0.28 * totalKm) || coveredKm < 0.4 * totalKm) {
    return fbFromStops();
  }

  const trimmed =
    startArc > 0.15 || endArc < totalKm - 0.15
      ? slicePolylineByArc(pts, cumKm, startArc, endArc)
      : pts;

  const stopFracs = arcKm.map((a, idx) =>
    idx === 0 ? 0 : idx === arcKm.length - 1 ? 1 : Math.max(0, Math.min(1, (a - startArc) / coveredKm))
  );
  // Guarantee non-decreasing stopFracs
  for (let i = 1; i < stopFracs.length; i++) {
    if (stopFracs[i] < stopFracs[i - 1]) stopFracs[i] = stopFracs[i - 1];
  }
  stopFracs[stopFracs.length - 1] = 1;

  return { track: trimmed, stopFracs, trackKm: coveredKm };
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

export const URBAN_RAIL_META = {
  YAMANOTE: { svc: '外回り', short: '山手線', op: 'JR東日本', model: 'E235系 11両', fare: 210, km: 34.5, tripMin: 60 },
  OSAKA_LOOP: { svc: '外回り', short: '環状線', op: 'JR西日本', model: '323系 8両', fare: 200, km: 21.7, tripMin: 42 },
  NARITA_EXP: { svc: '成田エクスプレス', short: "N'EX", op: 'JR東日本', model: 'E259系 6-12両', fare: 3070, km: 131.5, tripMin: 103 },
  KEISEI_SKYLINER: { svc: 'スカイライナー', short: 'Skyliner', op: '京成電鉄', model: 'AE形 8両', fare: 2580, km: 64.1, tripMin: 44 },
  KEIKYU_AIR: { svc: 'エアポート快特', short: '京急空港', op: '京浜急行電鉄', model: '600形/1000形 8両', fare: 330, km: 14.5, tripMin: 15 },
  TOKYO_MONO: { svc: '空港快速', short: 'モノレール', op: '東京モノレール', model: '10000形/2000形 6両', fare: 500, km: 17.8, tripMin: 19 },
  HARUKA: { svc: '関空特急 はるか', short: 'はるか', op: 'JR西日本', model: '281系/271系 6-9両', fare: 3390, km: 99.8, tripMin: 75 },
  NANKAI_RAPIT: { svc: '特急 ラピート', short: 'ラピート', op: '南海電気鉄道', model: '50000系 6両', fare: 1670, km: 42.8, tripMin: 38 },
  OSAKA_MONO: { svc: '普通', short: '大阪モノレール', op: '大阪モノレール', model: '3000系/1000系 4両', fare: 570, km: 21.2, tripMin: 38 },
  KOBE_PORTLINER: { svc: '普通', short: 'ポートライナー', op: '神戸新交通', model: '2020型 6両', fare: 340, km: 8.2, tripMin: 18 },
  SAPPORO_RAPID: { svc: '快速エアポート', short: 'エアポート', op: 'JR北海道', model: '733系 uシート 6両', fare: 1230, km: 46.6, tripMin: 37 },
  SENDAI_AIR: { svc: '快速', short: '空港アクセス', op: 'JR東日本 / 仙台空港鉄道', model: 'E721系/SAT721系 2-4両', fare: 680, km: 17.5, tripMin: 17 },
  MEITETSU_AIR: { svc: '特急 ミュースカイ', short: 'μ-SKY', op: '名古屋鉄道', model: '2000系 全車特別車', fare: 1430, km: 39.8, tripMin: 28 },
  FUKUOKA_AIR: { svc: '普通', short: '空港線', op: '福岡市交通局', model: '1000N系/2000系 6両', fare: 300, km: 13.1, tripMin: 25 },
  MIYAZAKI_AIR: { svc: '普通', short: '宮崎空港線', op: 'JR九州', model: '713系/817系 2両', fare: 350, km: 6.0, tripMin: 10 },
  YUI_RAIL: { svc: '各停 ゆいレール', short: 'ゆいレール', op: '沖縄都市モノレール', model: '1000形 3両', fare: 370, km: 17.0, tripMin: 37 },
};

export const LIMITED_EXPRESS_META = {
  lex_thunderbird: { svc: 'サンダーバード', short: '雷鳥號', op: 'JR西日本', model: '683系 9-12両', fare: 4490, km: 136, tripMin: 84 },
  lex_azusa: { svc: 'あずさ', short: '梓號', op: 'JR東日本', model: 'E353系 9-12両', fare: 6620, km: 235, tripMin: 156 },
  lex_odoriko: { svc: 'サフィール踊り子', short: '踊り子', op: 'JR東日本 / 伊豆急', model: 'E261系 / E257系', fare: 4160, km: 167, tripMin: 145 },
  lex_kuroshio: { svc: 'くろしお', short: '黒潮號', op: 'JR西日本', model: '287系 / 283系', fare: 6820, km: 268, tripMin: 245 },
  lex_yakumo: { svc: 'やくも', short: '八雲號', op: 'JR西日本', model: '273系 新型振子', fare: 5720, km: 221, tripMin: 185 },
  lex_hokuto: { svc: '北斗', short: '北斗號', op: 'JR北海道', model: 'キハ261系 6-8両', fare: 9440, km: 318, tripMin: 220 },
  lex_sonic: { svc: 'ソニック', short: '音速號', op: 'JR九州', model: '883系 / 885系', fare: 5570, km: 199, tripMin: 130 },
  lex_yufuin: { svc: 'ゆふいんの森', short: '由布院森', op: 'JR九州', model: 'キハ71/72系 D&S', fare: 5690, km: 142, tripMin: 135 },
};

function formatWaitShort(waitMin, L) {
  const w = Math.max(0, Math.round(waitMin || 0));
  if (w <= 1) return tr(L, '即將開出', 'まもなく', 'Due');
  if (w < 60) return L === 'en' ? `${w}m` : `${w}分`;
  const h = Math.floor(w / 60);
  const m = w % 60;
  return tr(
    L,
    m ? `${h}時${m}分` : `${h}小時`,
    m ? `${h}時間${m}分` : `${h}時間`,
    m ? `${h}h ${m}m` : `${h}h`
  );
}

/**
 * Find scheduled runs actively in transit right now (depMin <= nowJstMin < depMin + tripMin).
 * Strictly returns [] outside operating hours so zero ghost vehicles ever appear overnight.
 */
export function findActiveScheduledRuns({
  firstMin = 360,
  lastMin = 1380,
  headwayMin = 30,
  departures = null,
  tripMin = 45,
  is24h = false,
  nowJstMin = 600,
  maxRuns = 1,
  staggerMin = 0,
  dirSeed = 0,
  bidirectional = true,
}) {
  const trip = Math.max(6, Number(tripMin) || 30);
  const hw = Math.max(5, Number(headwayMin) || 30);
  const endMin = lastMin < firstMin ? lastMin + 1440 : lastMin;

  const collectForDir = (dir, dirStagger) => {
    const active = [];
    if (Array.isArray(departures) && departures.length > 0) {
      const parsed = departures
        .map((s) => parseHm(s, -1))
        .filter((m) => m >= 0 && m < 1440)
        .sort((a, b) => a - b);
      const shift = dir < 0 && parsed.length >= 4 ? Math.min(15, Math.round(hw * 0.25)) : 0;
      for (const dayOffset of [-1440, 0]) {
        parsed.forEach((baseM, sIdx) => {
          const dep = dayOffset + baseM + shift;
          if (dep <= nowJstMin && nowJstMin < dep + trip) {
            active.push({ depMin: dep, elapsedMin: nowJstMin - dep, dir, slotIdx: sIdx });
          }
        });
      }
      return active;
    }

    if (is24h) {
      const startOff = ((staggerMin + dirStagger) % hw + hw) % hw;
      const minDep = Math.floor((nowJstMin - trip - startOff) / hw) * hw + startOff;
      for (let dep = minDep; dep <= nowJstMin; dep += hw) {
        if (dep <= nowJstMin && nowJstMin < dep + trip) {
          const slotIdx = Math.abs(Math.floor(dep / hw));
          active.push({ depMin: dep, elapsedMin: nowJstMin - dep, dir, slotIdx });
        }
      }
      return active;
    }

    const baseOff = ((staggerMin + dirStagger) % hw + hw) % hw;
    for (const dayOffset of [-1440, 0]) {
      let slotIdx = 0;
      for (let dep = dayOffset + firstMin + baseOff; dep <= dayOffset + endMin; dep += hw) {
        if (dep <= nowJstMin && nowJstMin < dep + trip) {
          active.push({ depMin: dep, elapsedMin: nowJstMin - dep, dir, slotIdx });
        }
        slotIdx += 1;
      }
    }
    return active;
  };

  const pickSpaced = (arr, k) => {
    if (arr.length <= k) return arr;
    const sorted = [...arr].sort((a, b) => a.elapsedMin - b.elapsedMin);
    if (k === 1) {
      return [
        sorted.reduce((best, cur) =>
          Math.abs(cur.elapsedMin / trip - 0.48) < Math.abs(best.elapsedMin / trip - 0.48) ? cur : best
        ),
      ];
    }
    const out = [];
    for (let i = 0; i < k; i++) {
      const targetFrac = (i + 0.5) / k;
      let best = sorted[0];
      let bestDiff = Infinity;
      for (const cand of sorted) {
        if (out.includes(cand)) continue;
        const diff = Math.abs(cand.elapsedMin / trip - targetFrac);
        if (diff < bestDiff) {
          bestDiff = diff;
          best = cand;
        }
      }
      if (best && !out.includes(best)) out.push(best);
    }
    return out;
  };

  const prefDir = dirSeed % 2 === 0 ? 1 : -1;
  const oppDir = -prefDir;
  const oppStagger = Math.round(hw * 0.45);

  if (!bidirectional || maxRuns <= 1) {
    const a1 = collectForDir(prefDir, 0);
    const a2 = bidirectional ? collectForDir(oppDir, oppStagger) : [];
    const pool = a1.length ? a1 : a2;
    return pickSpaced(pool, 1);
  }

  const downRuns = collectForDir(1, 0);
  const upRuns = collectForDir(-1, oppStagger);
  const halfA = Math.ceil(maxRuns / 2);
  const halfB = Math.floor(maxRuns / 2);
  const pickedDown = pickSpaced(downRuns, halfA);
  const pickedUp = pickSpaced(upRuns, halfB);
  const combined = [];
  const maxLen = Math.max(pickedDown.length, pickedUp.length);
  for (let i = 0; i < maxLen; i++) {
    if (pickedDown[i]) combined.push(pickedDown[i]);
    if (pickedUp[i]) combined.push(pickedUp[i]);
  }
  return combined.slice(0, maxRuns);
}

/**
 * Shared upcoming departure generator for Highway Buses, Ferries, Water/Sightseeing Buses, and Domestic Flights.
 * Guarantees waitMin >= 0, handles explicit departure lists & 24h routes, and accurately labels
 * post-midnight morning runs as "今日首班 / 本日始発" instead of tomorrow.
 */
export function buildUpcomingTransportDepartures({
  item,
  mode,
  lang = 'zh',
  nowDate = new Date(),
  limitPerDir = 3,
}) {
  const L = normalizeLang(lang);
  const jst = getJstNow(nowDate);
  const nowMin = jst.totalMin;
  const isFlight = mode === 'domestic_flights';
  const isFerry = mode === 'ferries';
  const isBus = mode === 'highway_buses';

  const firstStr = item?.firstBus || item?.firstSvc || (isFlight ? '06:30' : '07:00');
  const lastStr = item?.lastBus || item?.lastSvc || (isFlight ? '20:30' : '21:00');
  const firstMin = parseHm(firstStr, isFlight ? 390 : 420);
  const lastRaw = parseHm(lastStr, isFlight ? 1230 : 1260);
  const endMin = lastRaw < firstMin ? lastRaw + 1440 : lastRaw;

  const spanMin = Math.max(120, endMin - firstMin);
  const headwayMin = Math.max(
    10,
    item?.headwayMin ||
      (isFlight
        ? Math.max(20, Math.round(spanMin / Math.max(4, (item?.dailyFlights || 12) / 2)))
        : isFerry
        ? 60
        : 30)
  );

  const rawDirs = isFlight
    ? [item?.toZh || item?.toIata, item?.fromZh || item?.fromIata]
    : item?.stops?.length >= 2
    ? [item.stops[item.stops.length - 1].name, item.stops[0].name]
    : [item?.zh];
  const dirNames = [];
  rawDirs.forEach((d) => {
    if (d && !dirNames.includes(d)) dirNames.push(d);
  });
  if (!dirNames.length) dirNames.push(item?.zh || '本線');

  const dirBlocks = dirNames.map((destName, dIdx) => {
    const candidates = [];
    if (Array.isArray(item?.departures) && item.departures.length > 0) {
      const parsed = item.departures
        .map((s) => parseHm(s, -1))
        .filter((m) => m >= 0 && m < 1440)
        .sort((a, b) => a - b);
      const shift = dIdx > 0 && parsed.length >= 4 ? Math.min(15, Math.round(headwayMin * 0.25)) : 0;
      for (const dayOffset of [0, 1440]) {
        parsed.forEach((m, idx) => {
          const t = dayOffset + m + shift;
          if (t >= nowMin) candidates.push({ t, seq: idx });
        });
      }
    } else if (item?.is24h) {
      const stagger = dIdx === 0 ? 0 : Math.round(headwayMin * 0.5);
      const firstHit = nowMin + (((stagger - (nowMin % headwayMin)) + headwayMin) % headwayMin);
      for (let i = 0; i < limitPerDir; i++) {
        candidates.push({ t: firstHit + i * headwayMin, seq: i });
      }
    } else {
      const stagger = dIdx === 0 ? 0 : Math.round(headwayMin * 0.45);
      for (const dayOffset of [-1440, 0, 1440]) {
        let seq = 0;
        for (let t = dayOffset + firstMin + stagger; t <= dayOffset + endMin; t += headwayMin) {
          if (t >= nowMin) candidates.push({ t, seq });
          seq += 1;
        }
      }
    }

    candidates.sort((a, b) => a.t - b.t);
    const picked = [];
    const seenT = new Set();
    for (const c of candidates) {
      if (picked.length >= limitPerDir) break;
      if (seenT.has(c.t)) continue;
      seenT.add(c.t);
      picked.push(c);
    }

    const departures = picked.map((p, idx) => {
      const waitMin = Math.max(0, p.t - nowMin);
      const isTomorrow = p.t >= 1440;
      const isTodayFirst = !isTomorrow && !item?.is24h && nowMin < firstMin && p.t >= firstMin && waitMin >= 60;
      const seqNum = dIdx + idx * 2;
      const svcNo = isFlight
        ? `${item?.flightPrefixes?.[seqNum % (item?.flightPrefixes?.length || 1)] || 'NH'}${11 + seqNum}`
        : isFerry
        ? `${(p.seq % 12) + 1}便`
        : isBus
        ? `${101 + seqNum}号`
        : `#${idx + 1}`;
      const hm = fmtJstHm(p.t);
      const waitShort = formatWaitShort(waitMin, L);
      const etaLabel = isTomorrow
        ? idx === 0
          ? tr(L, '明日首班', '翌始発', 'Next day')
          : tr(L, `明 ${waitShort}`, `翌 ${waitShort}`, `Tmrw ${waitShort}`)
        : isTodayFirst && idx === 0
        ? tr(L, `今日首班 (${waitShort})`, `本日始発 (${waitShort})`, `Today 1st (${waitShort})`)
        : waitShort;

      return {
        svcNo,
        hm,
        waitMin,
        eta: waitMin,
        etaLabel,
        isTomorrow,
        isTodayFirst,
        nextDay: isTomorrow,
        dest: tr(L, `${destName}行`, `${destName}行き`, destName),
      };
    });

    return {
      dirKey: `dir${dIdx}`,
      destName,
      label: tr(L, `▸ 往 ${destName}`, `▸ ${destName}方面`, `▸ For ${destName}`),
      departures,
    };
  });

  return {
    jst,
    firstStr: item?.is24h ? '00:00' : firstStr,
    lastStr: item?.is24h ? '24:00' : lastStr,
    headwayMin,
    is24h: Boolean(item?.is24h),
    dirBlocks,
  };
}

export function computeVehicleTelemetry(spec, nowMs = Date.now()) {
  const jst = getJstNow(new Date(nowMs));

  // Branch A: Real-Time ADS-B Live Aircraft (smooth dead-reckoning up to 45s from fetchedAtMs)
  if (spec.isLiveApi && spec.modeKey === 'flight') {
    const elapsedSec = Math.max(0, Math.min(45, (nowMs - (spec.fetchedAtMs || nowMs)) / 1000));
    const speedKmh = Math.max(0, Math.round(spec.maxSpeedKmh || 0));
    const heading = Number.isFinite(spec.heading) ? spec.heading : 0;
    const distKm = speedKmh * (elapsedSec / 3600);
    const rad = (heading * Math.PI) / 180;
    const dLat = (distKm * Math.cos(rad)) / 111.32;
    const dLng = (distKm * Math.sin(rad)) / (111.32 * Math.max(0.2, Math.cos(((spec.lat || 35) * Math.PI) / 180)));
    const lat = Number(((spec.lat || 35.68) + dLat).toFixed(4));
    const lng = Number(((spec.lng || 139.76) + dLng).toFixed(4));
    const altFt = Math.max(0, Math.round(spec.altitudeFt || 0));
    return {
      ...spec,
      lat,
      lng,
      jst,
      isLiveApi: true,
      telemetrySource: 'api',
      originName: spec.originFallback || '日本空域 (ADS-B)',
      destName: spec.destFallback || `HDG ${heading}°`,
      originDepTimeStr: '--:--',
      realTripMin: 0,
      segIdx: 0,
      fromStop: { name: spec.originFallback || 'ADS-B 實測航點' },
      toStop: { name: spec.destFallback || `航向 ${heading}°` },
      nextStop: { name: spec.destFallback || `航向 ${heading}°` },
      segmentPct: 50,
      corridorPct: 50,
      liveSpeedKmh: speedKmh,
      knots: Math.round(speedKmh / 1.852),
      altitudeFt: altFt,
      altitudeM: Math.round(altFt * 0.3048),
      heading,
      vRateFpm: spec.vRateFpm || 0,
      nextEtaMin: null,
      nextArrTimeStr: '',
      destEtaMin: null,
      destArrTimeStr: '',
      remainingStops: [],
      allRunStops: [],
      trackProg: 0.5,
      isExpired: false,
    };
  }

  // Branch B: Real-Time Station-Block / GPS API Trains & Buses (JR West Official v3 / ODPT Toei v4)
  if (spec.isLiveApi) {
    const fromName = spec.fromStation || spec.lineName || '';
    const toName = spec.toStation || spec.destName || fromName;
    const isStopped = Boolean(spec.atStation);
    return {
      ...spec,
      lat: spec.lat,
      lng: spec.lng,
      jst,
      isLiveApi: true,
      telemetrySource: 'api',
      originName: fromName,
      destName: spec.destName || toName,
      originDepTimeStr: '--:--',
      realTripMin: 0,
      segIdx: 0,
      fromStop: { name: fromName },
      toStop: { name: toName },
      nextStop: { name: isStopped ? fromName : toName },
      segmentPct: isStopped ? 100 : 50,
      corridorPct: isStopped ? 100 : 50,
      liveSpeedKmh: isStopped ? 0 : null,
      knots: null,
      altitudeFt: 0,
      altitudeM: 0,
      nextEtaMin: null,
      nextArrTimeStr: '',
      destEtaMin: null,
      destArrTimeStr: '',
      remainingStops: [],
      allRunStops: [],
      trackProg: 0.5,
      isExpired: false,
    };
  }

  // Branch C: Timetable-Synchronized Schedule-Estimated Vehicles
  const realTripMin = Math.max(6, spec.realTripMin || 45);
  const tripSec = realTripMin * 60;
  let normProg = 0;
  let isExpired = false;
  let originDepMin = jst.totalMin;

  if (Number.isFinite(spec.depSec)) {
    const nowJstSec = jst.totalMin * 60 + (jst.second || 0);
    let elapsedSec = nowJstSec - spec.depSec;
    if (elapsedSec < -43200) elapsedSec += 86400;
    if (elapsedSec > 86400) elapsedSec -= 86400;
    normProg = Math.max(0, Math.min(1, elapsedSec / tripSec));
    isExpired = elapsedSec > tripSec + 25 || elapsedSec < -60;
    originDepMin = ((Math.round(spec.depSec / 60) % 1440) + 1440) % 1440;
  } else {
    const nowSec = nowMs / 1000;
    const rawProg = ((nowSec / Math.max(30, spec.speedCycle || tripSec)) + (spec.offset || 0)) % 1;
    normProg = rawProg < 0 ? rawProg + 1 : rawProg;
    originDepMin = (((jst.totalMin - Math.round(normProg * realTripMin)) % 1440) + 1440) % 1440;
  }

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

  const stopFracs =
    Array.isArray(spec.stopFracs) && spec.stopFracs.length === dirStops.length
      ? spec.dir < 0
        ? spec.stopFracs.map((f) => 1 - f).reverse()
        : spec.stopFracs
      : computeStopFractions(dirStops);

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

  const remainTotalMin = Math.max(1, Math.round((1 - normProg) * realTripMin));
  const nextFrac = stopFracs[Math.min(stopFracs.length - 1, segIdx + 1)] ?? 1;
  const nextEtaMin = Math.max(1, Math.round((nextFrac - normProg) * realTripMin));
  const originDepTimeStr = fmtJstHm(originDepMin);

  const maxSpd = spec.maxSpeedKmh || 80;
  const avgRouteKmh = (spec.totalKm || 40) / Math.max(0.1, realTripMin / 60);
  const realisticPeak = Math.min(maxSpd, Math.max(Math.round(avgRouteKmh * 1.15), Math.min(maxSpd, Math.round(avgRouteKmh * 1.38))));
  const hasStopDwell =
    spec.modeKey !== 'flight' &&
    spec.modeKey !== 'ferry' &&
    spec.modeKey !== 'water_bus' &&
    spec.modeKey !== 'cable_ropeway' &&
    dirStops.length >= 3 &&
    ((segIdx > 0 && segmentFrac < 0.035) || (segIdx < dirStops.length - 2 && segmentFrac > 0.965));

  let liveSpeedKmh = maxSpd;
  if (hasStopDwell) {
    liveSpeedKmh = 0;
  } else if (spec.modeKey === 'flight') {
    const phase =
      normProg < 0.16
        ? 0.55 + (normProg / 0.16) * 0.45
        : normProg > 0.84
        ? 0.55 + ((1 - normProg) / 0.16) * 0.45
        : 1;
    liveSpeedKmh = Math.round(maxSpd * phase);
  } else if (spec.modeKey === 'ferry' || spec.modeKey === 'water_bus') {
    const cruise = Math.min(maxSpd, Math.max(10, Math.round(avgRouteKmh * 1.08)));
    liveSpeedKmh = Math.round(cruise * (0.88 + 0.12 * Math.sin(segmentFrac * Math.PI)));
  } else if (spec.modeKey === 'cable_ropeway') {
    liveSpeedKmh = Math.min(20, Math.max(8, Math.round(maxSpd * (0.78 + 0.22 * Math.sin(segmentFrac * Math.PI)))));
  } else {
    liveSpeedKmh = Math.round(realisticPeak * (0.64 + 0.36 * Math.sin(segmentFrac * Math.PI)));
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
      timeStr: fmtJstHm(originDepMin + Math.round((stopFracs[j] ?? 1) * realTripMin)),
    });
  }

  const isBusMode = spec.modeKey === 'highway_bus' || spec.modeKey === 'sightseeing_bus';
  const isFlightMode = spec.modeKey === 'flight';
  const isMarineMode = spec.modeKey === 'ferry' || spec.modeKey === 'water_bus';
  const isShkMode = spec.modeKey === 'shinkansen';
  const basePlatSeed = String(spec.id || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const allRunStops = dirStops.map((s, j) => {
    const fracJ = stopFracs[j] ?? (dirStops.length > 1 ? j / (dirStops.length - 1) : 0);
    const elapsedMin = j === 0 ? 0 : j === dirStops.length - 1 ? realTripMin : Math.max(1, Math.round(fracJ * realTripMin));
    const platNum = isShkMode
      ? 11 + ((j + basePlatSeed + (spec.dir < 0 ? 2 : 0)) % 6)
      : 1 + ((j + basePlatSeed + (spec.dir < 0 ? 1 : 0)) % 4);
    const platTag = s.platform
      ? s.platform
      : isBusMode
      ? `${1 + ((j + basePlatSeed) % 5)}番乗場`
      : isFlightMode
      ? `Gate ${1 + ((j + basePlatSeed) % 18)}`
      : isMarineMode
      ? `${1 + ((j + basePlatSeed) % 3)}番桟橋`
      : `${platNum}番線`;
    return {
      id: s.id || `${spec.id}_run_${j}`,
      idx: j,
      name: s.name,
      nameEn: s.nameEn || '',
      lat: s.lat,
      lng: s.lng,
      isShk: Boolean(s.isShk),
      lines: s.lines || [],
      isStop: true,
      isOrigin: j === 0,
      isTerminus: j === dirStops.length - 1,
      status: j < segIdx ? 'passed' : j === segIdx ? 'prev' : j === segIdx + 1 ? 'next' : 'upcoming',
      elapsedMin,
      timeStr: fmtJstHm(originDepMin + elapsedMin),
      platform: platTag,
      platNum: !isBusMode && !isFlightMode && !isMarineMode ? platNum : null,
      xfer: s.lines?.length ? s.lines.slice(0, 2).join('・') : '',
    };
  });

  return {
    ...spec,
    lat,
    lng,
    jst,
    isLiveApi: false,
    telemetrySource: 'schedule',
    originName: dirStops[0]?.name || '',
    destName: dirStops[dirStops.length - 1]?.name || '',
    originDepTimeStr,
    realTripMin,
    segIdx,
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
    nextArrTimeStr: fmtJstHm(originDepMin + Math.round(nextFrac * realTripMin)),
    destEtaMin: remainTotalMin,
    destArrTimeStr: fmtJstHm(originDepMin + realTripMin),
    remainingStops,
    allRunStops,
    trackProg,
    isExpired,
  };
}

export function buildLiveVehiclePopupHtml(telemetry, langOrBool = 'zh') {
  if (!telemetry) return '';
  const L = normalizeLang(langOrBool);
  const color = telemetry.color || '#0b5cab';
  const txtCol = telemetry.textColor || getContrastTextColor(color);
  const badgeText = tr(
    L,
    telemetry.modeBadgeZh,
    telemetry.modeBadgeJa || zhToJaText(telemetry.modeBadgeZh),
    telemetry.modeBadgeEn
  );
  const isSusp = telemetry.alertStatus === 'suspended';
  const isDel = telemetry.alertStatus === 'delayed' || (telemetry.delayMinutes || 0) >= 3;
  const delayTxt = telemetry.delayMinutes >= 1 ? ` +${telemetry.delayMinutes}${L === 'en' ? 'm' : '分'}` : '';
  const statusPill = isSusp
    ? `<span style="background:#fef2f2;color:#dc2626;border:1px solid #fecaca;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;">⚠ ${tr(L, '停駛注意', '運転見合わせ', 'Suspended')}</span>`
    : isDel
    ? `<span style="background:#fff7ed;color:#ea580c;border:1px solid #fed7aa;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;">● ${tr(L, `延誤${delayTxt}`, `遅延${delayTxt}`, `Delayed${delayTxt}`)}</span>`
    : `<span style="background:#ecfdf5;color:#059669;border:1px solid #a7f3d0;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;">● ${tr(L, '準點運行', '定刻運行', 'On Time')}</span>`;

  const sourcePill = telemetry.isLiveApi
    ? `<span style="background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;">📡 ${escHtml(telemetry.sourceLabel || tr(L, '實時 API 實測', 'リアルタイムAPI実測', 'Live API'))}</span>`
    : `<span style="background:#fffbeb;color:#b45309;border:1px solid #fde68a;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;">🕐 ${tr(L, '時刻表推算', '時刻表推算', 'Schedule Est.')}</span>`;

  let speedText = '';
  if (telemetry.modeKey === 'flight') {
    const flNum = Math.round((telemetry.altitudeFt || 0) / 100);
    const hdgStr = telemetry.isLiveApi && Number.isFinite(telemetry.heading) ? ` · HDG ${telemetry.heading}°` : '';
    speedText = `FL${String(flNum).padStart(3, '0')} (${(telemetry.altitudeFt || 0).toLocaleString()} ft) · ${telemetry.liveSpeedKmh || 0} km/h${hdgStr}`;
  } else if (telemetry.isLiveApi && telemetry.liveSpeedKmh == null) {
    speedText = tr(L, 'API 在線位置實測', 'API 位置実測', 'API Live Position');
  } else if (telemetry.liveSpeedKmh === 0) {
    speedText = tr(L, '停靠中 (0 km/h)', '停車中 (0 km/h)', 'Stopped (0 km/h)');
  } else if (telemetry.knots != null) {
    speedText = `${telemetry.knots} kt (${telemetry.liveSpeedKmh} km/h)`;
  } else {
    speedText = `${telemetry.liveSpeedKmh} km/h`;
  }

  const nextPreview = (telemetry.remainingStops || []).slice(0, 3);
  const stopsHtml = nextPreview.length
    ? `<div class="popup-tt-box">
        <div class="popup-tt-hdr">
          <span>🧭 ${tr(L, '前方停靠站預告', '今後の停車駅', 'Upcoming Stops')}</span>
          <span class="num">${tr(L, `全線 ${telemetry.corridorPct}%`, `進捗 ${telemetry.corridorPct}%`, `${telemetry.corridorPct}%`)}</span>
        </div>
        ${nextPreview
          .map((st, idx) => {
            const isTerm = idx === nextPreview.length - 1 && telemetry.remainingStops.length <= 3;
            const stName = L === 'en' && st.nameEn ? st.nameEn : st.name;
            const etaMin = formatWaitShort(st.offsetMin, L);
            return `<div class="popup-tt-row" style="grid-template-columns:auto minmax(0,1fr) auto auto;">
              <span style="width:7px;height:7px;border-radius:999px;background:${escHtml(idx === 0 ? color : '#94a3b8')};display:inline-block;"></span>
              <span class="popup-tt-dest">${escHtml(stName)}${isTerm ? ` (${tr(L, '終點', '終点', 'End')})` : ''}</span>
              <span class="popup-tt-time num">${escHtml(st.timeStr)}</span>
              <span class="popup-tt-eta num">${idx === 0 ? etaMin : `+${etaMin}`}</span>
            </div>`;
          })
          .join('')}
      </div>`
    : '';

  const liveProgressBlock = telemetry.isLiveApi && telemetry.modeKey === 'flight'
    ? `<div style="margin-top:6px;padding:6px 8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:7px;">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:10.8px;font-weight:700;color:#0f172a;gap:6px;">
          <span class="num">📍 ${telemetry.lat.toFixed(3)}°N, ${telemetry.lng.toFixed(3)}°E</span>
          <span class="num">${telemetry.vRateFpm ? `${telemetry.vRateFpm > 0 ? '↗' : '↘'} ${telemetry.vRateFpm} fpm` : tr(L, '平飛巡航', '水平巡航', 'Level')}</span>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:10.3px;color:#475569;margin-top:4px;">
          <span class="num">⚡ ${escHtml(speedText)}</span>
          ${telemetry.squawk ? `<span class="num">SQK ${escHtml(telemetry.squawk)}</span>` : ''}
        </div>
      </div>`
    : telemetry.isLiveApi
    ? `<div style="margin-top:6px;padding:6px 8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:7px;">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;font-weight:700;color:#0f172a;gap:6px;">
          <span>${telemetry.atStation ? '🚉 ' : '▶ '}${escHtml(telemetry.fromStop?.name || '')}${!telemetry.atStation && telemetry.toStop?.name && telemetry.toStop.name !== telemetry.fromStop?.name ? ` → ${escHtml(telemetry.toStop.name)}` : ''}</span>
          ${telemetry.destName ? `<span style="font-size:10.2px;color:#334155;">${tr(L, `往 ${telemetry.destName}`, `${telemetry.destName}行`, `To ${telemetry.destName}`)}</span>` : ''}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:10.3px;color:#475569;margin-top:4px;">
          <span class="num">📡 ${escHtml(speedText)}</span>
          <span class="num">JST ${escHtml(telemetry.jst?.timeStr || '')}</span>
        </div>
      </div>`
    : `<div style="margin-top:6px;padding:6px 8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:7px;">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;font-weight:700;color:#0f172a;gap:6px;">
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml((L === 'en' && telemetry.fromStop?.nameEn) || telemetry.fromStop?.name || telemetry.originName)}</span>
          <span style="font-size:10px;color:#64748b;flex-shrink:0;">▶ ${telemetry.segmentPct}% ▶</span>
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:right;">${escHtml((L === 'en' && telemetry.toStop?.nameEn) || telemetry.toStop?.name || telemetry.destName)}</span>
        </div>
        <div style="height:5px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin-top:4px;">
          <div style="width:${telemetry.segmentPct}%;height:100%;background:${escHtml(color)};border-radius:999px;"></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:10.3px;color:#475569;margin-top:4px;">
          <span class="num">⚡ ${escHtml(speedText)}</span>
          <span class="num">${tr(L, `終點 ${telemetry.destArrTimeStr}着`, `終点 ${telemetry.destArrTimeStr}着`, `Dest ${telemetry.destArrTimeStr}`)}</span>
        </div>
      </div>`;

  return `<div style="min-width:250px;max-width:308px;font-family:Inter,'Noto Sans TC','Noto Sans JP',sans-serif;">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:5px;margin-bottom:4px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:4px;min-width:0;">
        <span style="background:${escHtml(color)};color:${escHtml(txtCol)};font-size:9.8px;font-weight:800;padding:1px 6px;border-radius:999px;white-space:nowrap;">${escHtml(badgeText)}</span>
        ${sourcePill}
      </div>
      ${statusPill}
    </div>
    <div style="font-size:13.6px;font-weight:800;color:#0f172a;line-height:1.25;">${escHtml(telemetry.lineName)} · ${escHtml(telemetry.serviceLabel)}</div>
    <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:3px;">
      ${telemetry.operator ? `<span class="popup-spec-pill">${escHtml(telemetry.operator)}</span>` : ''}
      ${telemetry.vehicleModel ? `<span class="popup-spec-pill">${escHtml(telemetry.vehicleModel)}</span>` : ''}
      ${telemetry.fareJpy ? `<span class="popup-spec-pill num">💴 ¥${telemetry.fareJpy.toLocaleString()}</span>` : ''}
      ${telemetry.platformHint ? `<span class="popup-spec-pill num">🚪 ${escHtml(telemetry.platformHint)}</span>` : ''}
    </div>
    ${liveProgressBlock}
    ${stopsHtml}
  </div>`;
}

export function buildTransportRoutePopupHtml({ item, mode, lang, isZh = true, nowDate = new Date() }) {
  if (!item) return '';
  const L = normalizeLang(lang ?? isZh);
  const color = item.color || (mode === 'domestic_flights' ? '#0369a1' : mode === 'ferries' ? '#0284c7' : '#059669');
  const txtCol = getContrastTextColor(color);

  const badgeMap = {
    highway_buses: tr(L, '🚌 高速巴士', '🚌 高速バス', '🚌 Highway Bus'),
    domestic_flights: tr(L, '✈️ 國內航線', '✈️ 国内線', '✈️ Domestic Flight'),
    ferries: tr(L, '⛴️ 跨海渡輪', '⛴️ フェリー', '⛴️ Maritime Ferry'),
    city_water_transit:
      item.subMode === 'water_bus'
        ? tr(L, '🛥️ 水上巴士', '🛥️ 水上バス', '🛥️ Water Bus')
        : tr(L, '🚎 觀光循環巴士', '🚎 周遊バス', '🚎 Sightseeing Bus'),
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

  const sched = buildUpcomingTransportDepartures({ item, mode, lang: L, nowDate, limitPerDir: 2 });

  const dirGroupsHtml = sched.dirBlocks
    .map(
      (blk) => `<div class="popup-tt-dir-hdr">${escHtml(blk.label)}</div>${blk.departures
        .map(
          (r) => `<div class="popup-tt-row" style="grid-template-columns:auto minmax(0,1fr) auto auto;">
            <span class="popup-tt-badge" style="background:${escHtml(color)};color:${escHtml(txtCol)};">${escHtml(r.svcNo)}</span>
            <span class="popup-tt-dest">${escHtml(r.dest)}</span>
            <span class="popup-tt-time num">${escHtml(r.hm)}</span>
            <span class="popup-tt-eta num">${escHtml(r.etaLabel)}</span>
          </div>`
        )
        .join('')}`
    )
    .join('');

  return `<div style="min-width:240px;max-width:295px;font-family:Inter,'Noto Sans TC','Noto Sans JP',sans-serif;">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:5px;margin-bottom:4px;flex-wrap:wrap;">
      <span style="background:${escHtml(color)};color:${escHtml(txtCol)};font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;">${escHtml(badgeMap[mode] || mode)}</span>
      <span style="font-size:10.8px;color:#475569;">${escHtml(item.operator || item.airlines || '')}</span>
    </div>
    <div style="font-size:13.8px;font-weight:800;color:#0f172a;line-height:1.25;">${titleEmoji} ${escHtml(pickName(item, L))}</div>
    <div class="popup-spec-grid">
      ${durationText ? `<span class="popup-spec-pill num">⏱ ${escHtml(durationText)}</span>` : ''}
      ${item.fareJpy ? `<span class="popup-spec-pill num">💴 ¥${item.fareJpy.toLocaleString()}</span>` : ''}
      ${item.dailyFlights ? `<span class="popup-spec-pill num">${escHtml(tr(L, `🛫 每日 ${item.dailyFlights}班`, `🛫 1日${item.dailyFlights}便`, `🛫 ${item.dailyFlights}/day`))}</span>` : ''}
      ${item.busTypeZh || item.vesselOrBusZh || item.aircraft ? `<span class="popup-spec-pill">${escHtml(item.busTypeZh || item.vesselOrBusZh || item.aircraft)}</span>` : ''}
    </div>
    <div class="popup-tt-box">
      <div class="popup-tt-hdr">
        <span>🕐 ${tr(L, '最近班次預告（按方向）', '直近の発車案内（方面別）', 'Next Departures (By Dir)')}</span>
        <span class="num">JST ${escHtml(sched.jst.timeStr)}</span>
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
  allRailwaysData = null,
  allStationsData = null,
  bounds = null,
  zoom = 6,
  cityLive = null,
  transitLive = null,
  nowDate = new Date(),
}) {
  if (!overlays.live_trains) return [];
  const specs = [];
  const alerts = cityLive?.railAlerts || [];
  const jst = getJstNow(nowDate);
  const nowJstMin = jst.totalMin + (jst.second || 0) / 60;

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

  const hasAnySubMode = Boolean(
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
      overlays.city_water_transit
  );

  // =========================================================================
  // 0. REAL LIVE API TELEMETRY (ADS-B Aircraft, JR West v3, ODPT Toei v4)
  // =========================================================================
  const liveCoveredLineNames = new Set();
  const liveCoveredUrbanCodes = new Set();
  const hasLiveAdsb = Boolean(transitLive?.sources?.adsb?.ok && Array.isArray(transitLive?.aircraft));

  // 0a. Genuine ADS-B Live Aircraft over Japan
  if (hasLiveAdsb && (overlays.domestic_flights || !hasAnySubMode)) {
    const maxAc = zoom < 7 ? 32 : 48;
    let acAdded = 0;
    for (const ac of transitLive.aircraft) {
      if (acAdded >= maxAc) break;
      if (!inBounds(ac.lat, ac.lng, 1.0)) continue;
      const col = ac.isJpCarrier ? '#0369a1' : '#4f46e5';
      specs.push({
        id: `live_api_${ac.id}`,
        isLiveApi: true,
        telemetrySource: 'api',
        sourceLabel: 'ADS-B Open Data',
        modeKey: 'flight',
        modeBadgeZh: '✈️ 實時航班',
        modeBadgeJa: '✈️ リアルタイム航空機',
        modeBadgeEn: '✈️ Live Flight',
        pinType: 'airport',
        pinSize: 20,
        shortLabel: ac.callsign || 'FLT',
        lineName: ac.operator || 'ADS-B Aircraft',
        operator: ac.operator || '',
        serviceLabel: ac.callsign || ac.reg || ac.hex,
        vehicleModel: [ac.aircraftDesc, ac.reg].filter(Boolean).join(' · '),
        color: col,
        textColor: '#ffffff',
        maxSpeedKmh: ac.speedKmh || 0,
        altitudeFt: ac.altFt || 0,
        heading: ac.heading || 0,
        vRateFpm: ac.vRateFpm || 0,
        callsign: ac.callsign || '',
        reg: ac.reg || '',
        squawk: ac.squawk || '',
        seenSec: ac.seenSec || 0,
        lat: ac.lat,
        lng: ac.lng,
        fetchedAtMs: transitLive.fetchedAtMs || Date.now(),
        originFallback: ac.isJpCarrier ? '日本領空 (ADS-B)' : '通過航空機 (ADS-B)',
        destFallback: `HDG ${ac.heading || 0}°`,
        alerts: [],
        alertStatus: 'on_time',
      });
      acAdded += 1;
    }
  }

  // 0b. Genuine JR West Official API v3 & ODPT Public API v4 Live Trains
  if (Array.isArray(transitLive?.trains) && transitLive.trains.length > 0) {
    let jrAdded = 0;
    let odptAdded = 0;
    const jrCap = zoom < 9 ? 16 : 28;
    const odptCap = zoom < 10 ? 16 : 24;
    for (const trItem of transitLive.trains) {
      const isJrWest = trItem.source?.includes('JR西日本');
      const wantsThis =
        !hasAnySubMode ||
        overlays.all_railways ||
        (isJrWest && overlays.urban_rail && Boolean(trItem.urbanCode)) ||
        (trItem.modeKey === 'lrt_tram' && overlays.lrt_tram) ||
        (trItem.modeKey === 'mono_other' && overlays.monorail_agt);
      if (!wantsThis) continue;
      if (!inBounds(trItem.lat, trItem.lng, 0.45)) continue;
      if (isJrWest) {
        if (jrAdded >= jrCap) continue;
        jrAdded += 1;
      } else {
        if (odptAdded >= odptCap) continue;
        odptAdded += 1;
      }
      liveCoveredLineNames.add(String(trItem.lineName || '').replace(/^JR\s*/, '').replace(/\s+/g, ''));
      if (trItem.urbanCode) liveCoveredUrbanCodes.add(trItem.urbanCode);

      const isTram = trItem.modeKey === 'lrt_tram';
      const isMono = trItem.modeKey === 'mono_other';
      const col = trItem.color || '#0072bc';
      specs.push({
        id: `live_api_${trItem.id}`,
        isLiveApi: true,
        telemetrySource: 'api',
        sourceLabel: trItem.source || '公式API',
        modeKey: trItem.modeKey || 'jr',
        modeBadgeZh: isTram ? '🚊 實時都電' : isMono ? '🚝 實時新交通' : isJrWest ? '🚆 JR西日本實測' : '🚇 都營實測',
        modeBadgeJa: isTram ? '🚊 都電実測' : isMono ? '🚝 ライナー実測' : isJrWest ? '🚆 JR西日本実測' : '🚇 都営実測',
        modeBadgeEn: isTram ? '🚊 Live Tram' : isMono ? '🚝 Live AGT' : isJrWest ? '🚆 JR-West Live' : '🚇 Toei Live',
        pinType: isTram ? 'tram' : 'train_live',
        pinSize: 19,
        shortLabel: (trItem.serviceType || trItem.trainNo || 'JR').replace(/^(区間|関空)/, '').slice(0, 5) || '列車',
        lineName: trItem.lineName,
        operator: trItem.operator,
        serviceLabel: `${trItem.serviceType || '普通'} ${trItem.trainNo || ''}`.trim(),
        vehicleModel: trItem.cars ? `${trItem.operator} ${trItem.cars}両編成` : `${trItem.operator} API實測列車`,
        color: col,
        textColor: getContrastTextColor(col),
        lat: trItem.lat,
        lng: trItem.lng,
        fromStation: trItem.fromStation || '',
        toStation: trItem.toStation || '',
        atStation: Boolean(trItem.atStation),
        destName: trItem.dest || '',
        delayMinutes: Number(trItem.delayMinutes || 0),
        cars: trItem.cars || null,
        trainNo: trItem.trainNo || '',
        fetchedAtMs: transitLive.fetchedAtMs || Date.now(),
        alerts: [],
        alertStatus: Number(trItem.delayMinutes || 0) >= 5 ? 'delayed' : 'on_time',
      });
    }
  }

  // 0c. Genuine ODPT Toei Bus Live GPS
  if (
    Array.isArray(transitLive?.buses) &&
    transitLive.buses.length > 0 &&
    (overlays.city_water_transit || overlays.highway_buses || !hasAnySubMode)
  ) {
    const busCap = zoom < 11 ? 8 : 18;
    let bAdded = 0;
    for (const b of transitLive.buses) {
      if (bAdded >= busCap) break;
      if (!inBounds(b.lat, b.lng, 0.35)) continue;
      bAdded += 1;
      specs.push({
        id: `live_api_${b.id}`,
        isLiveApi: true,
        telemetrySource: 'api',
        sourceLabel: b.source || 'ODPT 都営バスGPS',
        modeKey: 'sightseeing_bus',
        modeBadgeZh: '🚌 都營巴士GPS',
        modeBadgeJa: '🚌 都営バスGPS',
        modeBadgeEn: '🚌 Toei Bus GPS',
        pinType: 'bus',
        pinSize: 17,
        shortLabel: (b.lineName || '都バス').slice(0, 5),
        lineName: `都営バス ${b.lineName}`,
        operator: '東京都交通局',
        serviceLabel: `#${b.busNo || bAdded}`,
        vehicleModel: '都営路線バス (GPS實測)',
        color: '#16a34a',
        textColor: '#ffffff',
        lat: b.lat,
        lng: b.lng,
        heading: b.heading || 0,
        fromStation: `系統 ${b.lineName}`,
        toStation: `東京23區內實測`,
        atStation: false,
        destName: b.lineName,
        fetchedAtMs: transitLive.fetchedAtMs || Date.now(),
        alerts: [],
        alertStatus: 'on_time',
      });
    }
  }

  // =========================================================================
  // 1. Shinkansen (Strictly within 06:00–23:58 JST operating window!)
  // =========================================================================
  const hasAnyLiveApiVehicle = specs.length > 0;
  if (overlays.shinkansen || (!hasAnySubMode && !hasAnyLiveApiVehicle)) {
    const activeSet = new Set(selectedShinkansen || []);
    ALL_SHINKANSEN_LINES.filter((l) => activeSet.has(l.code)).forEach((line, lIdx) => {
      const corridorIds = SHINKANSEN_FULL_CORRIDORS[line.code] || line.stationIds || [];
      const stsAll = corridorIds
        .map((id) => SHINKANSEN_STATIONS[id])
        .filter(Boolean)
        .map((s) => ({ id: s.id, name: s.zh, nameEn: s.en, lat: s.lat, lng: s.lng, isShk: true, lines: s.lines }));
      if (stsAll.length < 2) return;

      const flagshipRule = (SHINKANSEN_SERVICE_RULES?.[line.code] || [])[0];
      let corridorKm = 0;
      let nonstopMin = 0;
      for (let i = 1; i < corridorIds.length; i++) {
        const seg = getShinkansenSegmentInfo(corridorIds[i - 1], corridorIds[i]);
        if (seg) {
          corridorKm += seg.km;
          nonstopMin += seg.mins;
        } else {
          const a = SHINKANSEN_STATIONS[corridorIds[i - 1]];
          const b = SHINKANSEN_STATIONS[corridorIds[i]];
          if (a && b) {
            const d = haversineKm([a.lat, a.lng], [b.lat, b.lng]) * 1.15;
            corridorKm += d;
            nonstopMin += (d / Math.max(160, (line.maxSpeedKmh || 270) * 0.72)) * 60;
          }
        }
      }
      const stopIdSet = Array.isArray(flagshipRule?.stopIds) ? new Set(flagshipRule.stopIds) : null;
      const flagshipSts = stopIdSet ? stsAll.filter((s) => stopIdSet.has(s.id)) : stsAll;
      const sts = flagshipSts.length >= 2 ? flagshipSts : stsAll;

      let intStopPenalty = 0;
      const tier = flagshipRule?.tier || 'express';
      const basePen = tier === 'express' ? 2.0 : tier === 'rapid' ? 3.0 : 4.5;
      for (let i = 1; i < sts.length - 1; i++) {
        const segPrev = getShinkansenSegmentInfo(sts[i - 1].id, sts[i].id);
        const segNext = getShinkansenSegmentInfo(sts[i].id, sts[i + 1].id);
        const isMini = Boolean(segPrev?.mini || segNext?.mini);
        intStopPenalty += isMini ? 1.5 : basePen;
      }

      const realTripMin = Math.max(20, Math.round(nonstopMin + intStopPenalty));
      const profile = getRailLineProfile(line, 'shinkansen_line');
      const firstMin = parseHm(profile.firstTrain, 360);
      const lastProfileMin = parseHm(profile.lastTrain, 1400);
      // All Japanese Shinkansen terminate by 00:00 JST for nightly track maintenance
      const lastFullDepMin = Math.min(lastProfileMin, Math.max(firstMin, 1438 - realTripMin));
      const targetRuns = stsAll.length >= 16 ? 4 : 2;
      const activeRuns = findActiveScheduledRuns({
        firstMin,
        lastMin: lastFullDepMin,
        headwayMin: profile.headwayOffMin || 25,
        tripMin: realTripMin,
        nowJstMin,
        maxRuns: targetRuns,
        staggerMin: (lIdx * 5) % 17,
        dirSeed: lIdx,
        bidirectional: true,
      });
      if (!activeRuns.length) return;

      const branchCont = railGeo?.shinkansen?.[line.code]?.continuous;
      const tohokuCont = railGeo?.shinkansen?.TOHOKU?.continuous;
      const joetsuCont = railGeo?.shinkansen?.JOETSU?.continuous;
      const jId = SHK_TRUNK_JUNCTION[line.code];
      const tSt = SHINKANSEN_STATIONS.TOKYO;
      const lastSt = sts[sts.length - 1];
      let rawTrack = null;

      if (line.code === 'HOKURIKU' && tSt && SHINKANSEN_STATIONS.OMIYA && SHINKANSEN_STATIONS.TAKASAKI && tohokuCont?.length && joetsuCont?.length && branchCont?.length) {
        const leg1 = sliceContinuousBetween(tohokuCont, [tSt.lat, tSt.lng], [SHINKANSEN_STATIONS.OMIYA.lat, SHINKANSEN_STATIONS.OMIYA.lng]);
        const leg2 = sliceContinuousBetween(joetsuCont, [SHINKANSEN_STATIONS.OMIYA.lat, SHINKANSEN_STATIONS.OMIYA.lng], [SHINKANSEN_STATIONS.TAKASAKI.lat, SHINKANSEN_STATIONS.TAKASAKI.lng]);
        const leg3 = sliceContinuousBetween(branchCont, [SHINKANSEN_STATIONS.TAKASAKI.lat, SHINKANSEN_STATIONS.TAKASAKI.lng], [lastSt.lat, lastSt.lng]) || branchCont;
        if (leg1?.length && leg2?.length && leg3?.length) {
          rawTrack = [...leg1, ...leg2.slice(1), ...leg3.slice(1)];
        }
      } else if (jId && SHINKANSEN_STATIONS[jId] && tSt && tohokuCont?.length && branchCont?.length) {
        const jSt = SHINKANSEN_STATIONS[jId];
        const trunkLeg = sliceContinuousBetween(tohokuCont, [tSt.lat, tSt.lng], [jSt.lat, jSt.lng]);
        const branchLeg = sliceContinuousBetween(branchCont, [jSt.lat, jSt.lng], [lastSt.lat, lastSt.lng]) || branchCont;
        if (trunkLeg?.length && branchLeg?.length) {
          rawTrack = [...trunkLeg, ...branchLeg.slice(1)];
        }
      }
      if (!rawTrack?.length) {
        rawTrack = branchCont?.length >= 2 ? branchCont : sts.map((s) => [s.lat, s.lng]);
      }

      const aligned = alignTrackAndStops(rawTrack, sts);
      const track = aligned.track;
      const stopFracs = aligned.stopFracs;

      const totalKm = Math.round(corridorKm);
      const svcShort = flagshipRule?.short || line.trains.split(' ')[0];
      const lineAlerts = matchRailAlertsForLine(line.zh, alerts);
      const alertStatus = lineAlerts.some((a) => a.severity === 'suspended')
        ? 'suspended'
        : lineAlerts.length > 0
        ? 'delayed'
        : 'on_time';

      activeRuns.forEach((run, t) => {
        const depMod = ((Math.round(run.depMin) % 1440) + 1440) % 1440;
        const trNo = generateTrainNumber({
          lineName: line.zh,
          category: 'shinkansen',
          serviceShort: svcShort,
          direction: run.dir > 0 ? 'down' : 'up',
          depMin: depMod,
          slotIdx: run.slotIdx,
        });
        const label = `${svcShort}${trNo.replace('号', '')}`;
        specs.push({
          id: `live_shk_${line.code}_${t}`,
          isLiveApi: false,
          telemetrySource: 'schedule',
          sourceLabel: '時刻表推算',
          modeKey: 'shinkansen',
          modeBadgeZh: '🚄 新幹線',
          modeBadgeJa: '🚄 新幹線',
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
          platformHint: `${11 + ((lIdx * 2 + (run.dir > 0 ? 0 : 1)) % 8)}番線`,
          alerts: lineAlerts,
          alertStatus,
          track,
          stopFracs,
          stops: sts,
          dir: run.dir,
          depMin: run.depMin,
          depSec: Math.round(run.depMin * 60),
          speedCycle: Math.max(480, Math.round(realTripMin * 60)),
          realTripMin,
        });
      });
    });
  }

  // =========================================================================
  // 2. All-Japan OSM Railways + LRT/Tram + Monorail/AGT + Cableway
  // =========================================================================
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
      // Skip lines already populated by genuine live JR West / ODPT trains
      const normLn = String(ln.n || '').replace(/^JR\s*/, '').replace(/\s+/g, '');
      if (liveCoveredLineNames.has(normLn)) continue;
      cand.push(ln);
    }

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

      const isCable = ln.c === 'cable_ropeway';
      const isTram = ln.c === 'lrt_tram' || ln.c === 'tram_mono';
      const profile = getRailLineProfile(ln, 'all_railways');
      const kmVal = Math.max(0.5, Number(ln.km) || 18);
      const maxSpd = isCable ? 18 : isTram ? 38 : profile.maxSpeedKmh || 90;
      const realTripMin = Math.max(
        isCable ? 6 : 10,
        Math.round((kmVal / Math.max(10, isCable ? 14 : isTram ? 20 : maxSpd * 0.52)) * 60)
      );

      const firstMin = parseHm(profile.firstTrain, isCable ? 510 : 300);
      const lastRaw = parseHm(profile.lastTrain, isCable ? 1050 : isTram ? 1395 : 1455);
      const endMin = lastRaw < firstMin ? lastRaw + 1440 : lastRaw;
      // Commuter trains conclude service by 00:55 JST; cableways by lastTrain + trip
      const cutoffEnd = isCable ? endMin : Math.min(endMin, Math.max(firstMin, 1495 - Math.min(realTripMin, 50)));
      const runs = findActiveScheduledRuns({
        firstMin,
        lastMin: cutoffEnd,
        headwayMin: profile.headwayOffMin || 15,
        tripMin: realTripMin,
        nowJstMin,
        maxRuns: 1,
        staggerMin: (idx * 7) % 23,
        dirSeed: idx,
        bidirectional: true,
      });
      if (!runs.length) return;
      const run = runs[0];

      const ordSt = allStationsData ? getOrderedStationsForLine(ln, allStationsData) : [];
      const fallbackPair = String(ln.n || '').match(/\(([^()↔–—-]+)[↔–—-]([^()]+)\)/);
      const stops =
        ordSt.length >= 2
          ? ordSt.map((s) => ({ id: s.id, name: s.name, nameEn: s.nameEn, lat: s.lat, lng: s.lng, lines: s.lines }))
          : fallbackPair
          ? [
              { name: fallbackPair[1].trim(), lat: bestSeg[0][0], lng: bestSeg[0][1] },
              { name: fallbackPair[2].trim(), lat: bestSeg[bestSeg.length - 1][0], lng: bestSeg[bestSeg.length - 1][1] },
            ]
          : isCable
          ? [
              { name: `${ln.n} 山麓駅`, lat: bestSeg[0][0], lng: bestSeg[0][1] },
              { name: `${ln.n} 山頂駅`, lat: bestSeg[bestSeg.length - 1][0], lng: bestSeg[bestSeg.length - 1][1] },
            ]
          : [
              { name: `${ln.n} 始発`, lat: bestSeg[0][0], lng: bestSeg[0][1] },
              { name: `${ln.n} 終着`, lat: bestSeg[bestSeg.length - 1][0], lng: bestSeg[bestSeg.length - 1][1] },
            ];

      const stitchedTrack = buildContinuousTrackFromSegments(ln.s, stops);
      const aligned = alignTrackAndStops(stitchedTrack, stops);
      const col = resolveOfficialLineColor(ln.n, ln.col, ln.c);
      const pinType = isCable ? 'cable_car' : isTram ? 'tram' : 'train_live';
      const badgeMap = {
        jr: ['🚆 JR在來線', '🚆 JR在来線', '🚆 JR Line'],
        metro: ['🚇 地下鐵', '🚇 地下鉄', '🚇 Subway'],
        private: ['🚆 私鐵', '🚆 私鉄', '🚆 Private'],
        third_sector: ['🚆 第三部門', '🚆 第三セクター', '🚆 3rd-Sec'],
        lrt_tram: ['🚊 輕軌/市電', '🚊 LRT・路面電車', '🚊 LRT/Tram'],
        cable_ropeway: ['🚡 纜車', '🚡 ロープウェイ', '🚡 Ropeway'],
        mono_other: ['🚝 單軌/新交通', '🚝 モノレール', '🚝 Monorail'],
      };
      const [bZh, bJa, bEn] = badgeMap[ln.c] || ['🚆 鐵道', '🚆 鉄道', '🚆 Rail'];
      const depMod = ((Math.round(run.depMin) % 1440) + 1440) % 1440;
      const trNo = generateTrainNumber({
        lineName: ln.n,
        category: ln.c,
        serviceShort: profile.services?.[0]?.short || '普通',
        direction: run.dir > 0 ? 'dirA' : 'dirB',
        depMin: depMod,
        slotIdx: run.slotIdx,
      });
      const lineAlerts = matchRailAlertsForLine(ln.n, alerts);
      const alertStatus = lineAlerts.some((a) => a.severity === 'suspended')
        ? 'suspended'
        : lineAlerts.length > 0
        ? 'delayed'
        : 'on_time';

      specs.push({
        id: `live_osm_${ln.id || idx}`,
        isLiveApi: false,
        telemetrySource: 'schedule',
        sourceLabel: '時刻表推算',
        modeKey: ln.c,
        modeBadgeZh: bZh,
        modeBadgeJa: bJa,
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
        totalKm: Number((aligned.trackKm || kmVal).toFixed(1)),
        fareJpy: Math.min(2400, Math.max(180, Math.round((160 + kmVal * 15) / 10) * 10)),
        platformHint: `${1 + (idx % 6)}番線`,
        alerts: lineAlerts,
        alertStatus,
        track: aligned.track,
        stopFracs: aligned.stopFracs,
        stops,
        dir: run.dir,
        depMin: run.depMin,
        depSec: Math.round(run.depMin * 60),
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
      });
    });
  }

  // =========================================================================
  // 3. Curated Urban Rail & JR Limited Express (deduped against OSM & Live API)
  // =========================================================================
  const osmCoveredNames = new Set(
    specs
      .filter((s) => s.id.startsWith('live_osm_'))
      .map((s) => String(s.lineName || '').replace(/\s+/g, ''))
  );
  const isUrbanCoveredByOsm = (line) => {
    if (liveCoveredUrbanCodes.has(line.code)) return true;
    const osmNm = String(line.osmName || '').replace(/\s+/g, '');
    if (!osmNm || (line.kind !== 'loop' && line.cat !== 'mono_other' && line.cat !== 'metro')) return false;
    for (const nm of osmCoveredNames) {
      if (nm === osmNm) return true;
      if (line.code === 'YUI_RAIL' && (nm.includes('沖縄都市モノレール') || nm.includes('ゆいレール'))) return true;
    }
    return false;
  };

  if (overlays.urban_rail) {
    URBAN_RAIL_LINES.forEach((line, idx) => {
      if (isUrbanCoveredByOsm(line)) return;
      const urbGeo = railGeo?.urban?.[line.code];
      const rawTrack =
        urbGeo?.continuous?.length >= 2
          ? urbGeo.continuous
          : urbGeo?.segments?.[0]?.length >= 2
          ? urbGeo.segments[0]
          : line.coords;
      if (!rawTrack?.length || rawTrack.length < 2) return;
      if (!inBounds(rawTrack[Math.floor(rawTrack.length / 2)][0], rawTrack[Math.floor(rawTrack.length / 2)][1], 1.5)) return;

      const profile = getRailLineProfile(line, 'urban_rail');
      const uMeta = URBAN_RAIL_META[line.code] || {};
      const realTripMin = uMeta.tripMin || 42;
      const firstMin = parseHm(profile.firstTrain, 330);
      const lastRaw = parseHm(profile.lastTrain, 1410);
      const endMin = lastRaw < firstMin ? lastRaw + 1440 : lastRaw;
      const cutoffEnd = Math.min(endMin, Math.max(firstMin, 1495 - Math.min(realTripMin, 55)));
      const runs = findActiveScheduledRuns({
        firstMin,
        lastMin: cutoffEnd,
        headwayMin: profile.headwayOffMin || 15,
        tripMin: realTripMin,
        nowJstMin,
        maxRuns: 1,
        staggerMin: (idx * 5) % 19,
        dirSeed: idx,
        bidirectional: true,
      });

      const col = resolveOfficialLineColor(line.zh, line.color, profile.categoryKey);
      if (runs.length) {
        const run = runs[0];
        const uStops = URBAN_RAIL_STOPS[line.code] || [
          { name: `${uMeta.short || line.zh} 始発`, lat: rawTrack[0][0], lng: rawTrack[0][1] },
          { name: `${uMeta.short || line.zh} 終着`, lat: rawTrack[rawTrack.length - 1][0], lng: rawTrack[rawTrack.length - 1][1] },
        ];
        const aligned = alignTrackAndStops(rawTrack, uStops);
        const depMod = ((Math.round(run.depMin) % 1440) + 1440) % 1440;
        const trNo = generateTrainNumber({
          lineName: line.zh,
          category: profile.categoryKey || 'jr',
          serviceShort: uMeta.svc || '快速',
          direction: run.dir > 0 ? 'dirA' : 'dirB',
          depMin: depMod,
          slotIdx: run.slotIdx,
        });
        specs.push({
          id: `live_urb_${line.code}`,
          isLiveApi: false,
          telemetrySource: 'schedule',
          sourceLabel: '時刻表推算',
          modeKey: profile.categoryKey,
          modeBadgeZh: profile.categoryLabelZh,
          modeBadgeEn: profile.categoryLabelEn,
          pinType: 'train_live',
          pinSize: 20,
          shortLabel: uMeta.short || line.zh.replace(/(JR|電車|環狀線|特急)/g, '').trim().slice(0, 5),
          lineName: line.zh,
          operator: uMeta.op || profile.operator,
          serviceLabel: `${uMeta.svc || '快速'} ${trNo}`,
          vehicleModel: uMeta.model || '都心/機場聯絡編成',
          color: col,
          textColor: getContrastTextColor(col),
          maxSpeedKmh: profile.maxSpeedKmh || 105,
          totalKm: uMeta.km || 35,
          fareJpy: uMeta.fare || 500,
          platformHint: `${2 + (idx % 4)}番線`,
          alerts: matchRailAlertsForLine(line.zh, alerts),
          alertStatus: 'on_time',
          track: aligned.track,
          stopFracs: aligned.stopFracs,
          stops: uStops,
          dir: run.dir,
          depMin: run.depMin,
          depSec: Math.round(run.depMin * 60),
          speedCycle: Math.max(480, Math.round(realTripMin * 60)),
          realTripMin,
        });
      }

      if (line.code === 'NARITA_EXP' && URBAN_RAIL_BRANCHES.NARITA_EXP_SHINJUKU?.length >= 2) {
        const shjRuns = findActiveScheduledRuns({
          firstMin: parseHm('06:00', 360),
          lastMin: parseHm('21:44', 1304),
          headwayMin: 30,
          tripMin: 82,
          nowJstMin,
          maxRuns: 1,
          staggerMin: 15,
          dirSeed: idx + 1,
          bidirectional: true,
        });
        if (shjRuns.length) {
          const shjRun = shjRuns[0];
          const shjStops = URBAN_RAIL_BRANCHES.NARITA_EXP_SHINJUKU;
          const spurSeg =
            urbGeo?.segments?.length >= 2
              ? sliceTrackBetween(urbGeo.segments[1], [35.69033, 139.69978], [35.62846, 139.73908])
              : null;
          const eastSeg =
            urbGeo?.continuous?.length >= 2
              ? sliceTrackBetween(urbGeo.continuous, [35.62846, 139.73908], [35.76525, 140.38597])
              : null;
          const rawShjTrack =
            spurSeg?.length >= 2 && eastSeg?.length >= 2
              ? [...spurSeg, ...eastSeg.slice(1)]
              : shjStops.map((s) => [s.lat, s.lng]);
          const midShj = rawShjTrack[Math.floor(rawShjTrack.length / 2)];
          if (midShj && inBounds(midShj[0], midShj[1], 1.5)) {
            const alignedShj = alignTrackAndStops(rawShjTrack, shjStops);
            const depMod = ((Math.round(shjRun.depMin) % 1440) + 1440) % 1440;
            const shjTrNo = generateTrainNumber({
              lineName: line.zh,
              category: 'jr',
              serviceShort: "N'EX",
              direction: shjRun.dir > 0 ? 'dirA' : 'dirB',
              depMin: depMod,
              slotIdx: shjRun.slotIdx + 1,
            });
            specs.push({
              id: 'live_urb_NARITA_EXP_SHJ',
              isLiveApi: false,
              telemetrySource: 'schedule',
              sourceLabel: '時刻表推算',
              modeKey: 'jr',
              modeBadgeZh: profile.categoryLabelZh,
              modeBadgeEn: profile.categoryLabelEn,
              pinType: 'train_live',
              pinSize: 20,
              shortLabel: "N'EX",
              lineName: line.zh,
              operator: uMeta.op || profile.operator,
              serviceLabel: `N'EX (新宿) ${shjTrNo}`,
              vehicleModel: uMeta.model || 'E259系 6-12両',
              color: col,
              textColor: getContrastTextColor(col),
              maxSpeedKmh: 130,
              totalKm: 80.5,
              fareJpy: uMeta.fare || 3070,
              platformHint: '5・6番線 (成田エクスプレス新宿線)',
              alerts: matchRailAlertsForLine(line.zh, alerts),
              alertStatus: 'on_time',
              track: alignedShj.track,
              stopFracs: alignedShj.stopFracs,
              stops: shjStops,
              dir: shjRun.dir,
              depMin: shjRun.depMin,
              depSec: Math.round(shjRun.depMin * 60),
              speedCycle: 4920,
              realTripMin: 82,
            });
          }
        }
      }
    });
  }

  if (overlays.limited_express) {
    JP_LIMITED_EXPRESS.forEach((line, idx) => {
      const lexGeo = railGeo?.limited_express?.[line.id];
      const rawTrack =
        lexGeo?.continuous?.length >= 2
          ? lexGeo.continuous
          : lexGeo?.segments?.[0]?.length >= 2
          ? lexGeo.segments[0]
          : line.coords;
      if (!rawTrack?.length || rawTrack.length < 2) return;
      const lMeta = LIMITED_EXPRESS_META[line.id] || {};
      const realTripMin = lMeta.tripMin || 135;
      const profile = getRailLineProfile(line, 'limited_express');
      const firstMin = parseHm(profile.firstTrain, 390);
      const lastFullDepMin = Math.min(parseHm(profile.lastTrain, 1305), Math.max(firstMin, 1435 - realTripMin));
      const runs = findActiveScheduledRuns({
        firstMin,
        lastMin: lastFullDepMin,
        headwayMin: profile.headwayOffMin || 60,
        tripMin: realTripMin,
        nowJstMin,
        maxRuns: 1,
        staggerMin: (idx * 11) % 30,
        dirSeed: idx,
        bidirectional: true,
      });
      if (!runs.length) return;
      const run = runs[0];

      const lStops = LIMITED_EXPRESS_STOPS[line.id] || [
        { name: `${lMeta.short || line.zh} 始発`, lat: rawTrack[0][0], lng: rawTrack[0][1] },
        { name: `${lMeta.short || line.zh} 終着`, lat: rawTrack[rawTrack.length - 1][0], lng: rawTrack[rawTrack.length - 1][1] },
      ];
      const aligned = alignTrackAndStops(rawTrack, lStops);
      const depMod = ((Math.round(run.depMin) % 1440) + 1440) % 1440;
      const trNo = generateTrainNumber({
        lineName: line.zh,
        category: 'jr',
        serviceShort: lMeta.svc || '特急',
        direction: run.dir > 0 ? 'down' : 'up',
        depMin: depMod,
        slotIdx: run.slotIdx,
      });
      specs.push({
        id: `live_lex_${line.id}`,
        isLiveApi: false,
        telemetrySource: 'schedule',
        sourceLabel: '時刻表推算',
        modeKey: 'jr',
        modeBadgeZh: '🚆 JR觀光特急',
        modeBadgeJa: '🚆 JR特急列車',
        modeBadgeEn: '🚆 JR Express',
        pinType: 'train_live',
        pinSize: 20,
        shortLabel: lMeta.short || line.zh.replace(/^JR\s*/, '').slice(0, 4),
        lineName: line.zh,
        operator: lMeta.op || 'JR 在來線特急',
        serviceLabel: `${lMeta.svc || '特急'} ${trNo}`,
        vehicleModel: lMeta.model || 'E353系 / 287系 特急',
        color: line.color || '#7c3aed',
        textColor: getContrastTextColor(line.color || '#7c3aed'),
        maxSpeedKmh: 130,
        totalKm: lMeta.km || 165,
        fareJpy: lMeta.fare || 4800,
        platformHint: `${3 + (idx % 5)}番線`,
        alerts: matchRailAlertsForLine(line.zh, alerts),
        alertStatus: 'on_time',
        track: aligned.track,
        stopFracs: aligned.stopFracs,
        stops: lStops,
        dir: run.dir,
        depMin: run.depMin,
        depSec: Math.round(run.depMin * 60),
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
      });
    });
  }

  // =========================================================================
  // 4. Highway Express Buses (real daytime + overnight bus windows!)
  // =========================================================================
  if (overlays.highway_buses) {
    JP_HIGHWAY_BUSES.forEach((bus, idx) => {
      const realTripMin = bus.durationMin || 180;
      const firstMin = parseHm(bus.firstBus, 390);
      const lastMin = parseHm(bus.lastBus, 1380);
      const runs = findActiveScheduledRuns({
        firstMin,
        lastMin,
        headwayMin: bus.headwayMin || 30,
        tripMin: realTripMin,
        nowJstMin,
        maxRuns: 1,
        staggerMin: (idx * 7) % 20,
        dirSeed: idx,
        bidirectional: true,
      });
      if (!runs.length) return;
      const run = runs[0];

      const busCont = railGeo?.highway_buses?.[bus.id]?.continuous;
      const rawTrack = busCont?.length >= 2 ? busCont : bus.coords;
      const aligned = alignTrackAndStops(rawTrack, bus.stops);
      const totalKm = Math.round(aligned.trackKm || (realTripMin / 60) * 72);
      const maxSpd = Math.min(95, Math.max(60, Math.round((totalKm / Math.max(0.4, realTripMin / 60)) * 1.18)));
      specs.push({
        id: `live_bus_${bus.id}`,
        isLiveApi: false,
        telemetrySource: 'schedule',
        sourceLabel: '時刻表推算',
        modeKey: 'highway_bus',
        modeBadgeZh: '🚌 高速巴士',
        modeBadgeJa: '🚌 高速バス',
        modeBadgeEn: '🚌 Highway Bus',
        pinType: 'bus',
        pinSize: 19,
        shortLabel: bus.zh.split('(')[0].replace(/(高速|バス|号)/g, '').trim().slice(0, 4) || '高速',
        lineName: bus.zh,
        operator: bus.operator,
        serviceLabel: `${101 + run.slotIdx * 2 + (run.dir < 0 ? 1 : 0)}便`,
        vehicleModel: bus.busTypeZh,
        color: bus.color || '#059669',
        textColor: getContrastTextColor(bus.color || '#059669'),
        maxSpeedKmh: maxSpd,
        totalKm,
        fareJpy: bus.fareJpy,
        platformHint: '高速巴士總站',
        alerts: [],
        alertStatus: 'on_time',
        track: aligned.track,
        stopFracs: aligned.stopFracs,
        stops: bus.stops,
        dir: run.dir,
        depMin: run.depMin,
        depSec: Math.round(run.depMin * 60),
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
      });
    });
  }

  // =========================================================================
  // 5. Ferries (real durations, real distances, overnight & 24h vs daytime)
  // =========================================================================
  if (overlays.ferries) {
    JP_FERRIES.forEach((f, idx) => {
      const realTripMin = f.durationMin || 60;
      const runs = findActiveScheduledRuns({
        firstMin: parseHm(f.firstSvc, 390),
        lastMin: parseHm(f.lastSvc, 1260),
        headwayMin: f.headwayMin || 60,
        departures: f.departures || null,
        tripMin: realTripMin,
        is24h: Boolean(f.is24h),
        nowJstMin,
        maxRuns: 1,
        staggerMin: (idx * 9) % 25,
        dirSeed: idx,
        bidirectional: true,
      });
      if (!runs.length) return;
      const run = runs[0];

      const fStops =
        f.stops?.length >= 2
          ? f.stops
          : [
              { name: f.zh.match(/\(([^–↔]+)/)?.[1]?.trim() || '出港埠', lat: f.coords[0][0], lng: f.coords[0][1] },
              { name: f.zh.match(/[–↔]([^)]+)\)/)?.[1]?.trim() || '對岸港', lat: f.coords[f.coords.length - 1][0], lng: f.coords[f.coords.length - 1][1] },
            ];
      const aligned = alignTrackAndStops(f.coords, fStops);
      const totalKm = f.totalKm || Number((aligned.trackKm || 25).toFixed(1));
      const maxSpd = f.maxSpeedKmh || (/Jetfoil/i.test(f.en) ? 74 : 38);
      specs.push({
        id: `live_ferry_${f.id}`,
        isLiveApi: false,
        telemetrySource: 'schedule',
        sourceLabel: '時刻表推算',
        modeKey: 'ferry',
        modeBadgeZh: '⛴️ 跨海渡輪',
        modeBadgeJa: '⛴️ フェリー',
        modeBadgeEn: '⛴️ Maritime Ferry',
        pinType: 'ferry',
        pinSize: 19,
        shortLabel: f.zh.split('(')[0].replace(/(渡輪|汽船|フェリー|高速船.*)/g, '').trim().slice(0, 4) || '渡輪',
        lineName: f.zh,
        operator: f.operator,
        serviceLabel: `第${(run.slotIdx % 12) + 1}便`,
        vehicleModel: /高速船|Jetfoil/i.test(f.en) ? '噴射水翼船 (Jetfoil)' : '大型載車客輪',
        color: '#0284c7',
        textColor: '#ffffff',
        maxSpeedKmh: maxSpd,
        totalKm,
        fareJpy: f.fareJpy,
        platformHint: '渡輪碼頭',
        alerts: [],
        alertStatus: 'on_time',
        track: aligned.track,
        stopFracs: aligned.stopFracs,
        stops: fStops,
        dir: run.dir,
        depMin: run.depMin,
        depSec: Math.round(run.depMin * 60),
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
      });
    });
  }

  // =========================================================================
  // 6. Water Buses & Sightseeing Loop Buses (strictly daytime operating hours)
  // =========================================================================
  if (overlays.city_water_transit) {
    JP_CITY_WATER_TRANSIT.forEach((cw, idx) => {
      const isWater = cw.subMode === 'water_bus';
      const realTripMin = cw.durationMin || 40;
      const runs = findActiveScheduledRuns({
        firstMin: parseHm(cw.firstSvc, 570),
        lastMin: parseHm(cw.lastSvc, 1080),
        headwayMin: cw.headwayMin || 30,
        tripMin: realTripMin,
        nowJstMin,
        maxRuns: 1,
        staggerMin: (idx * 7) % 19,
        dirSeed: idx,
        bidirectional: true,
      });
      if (!runs.length) return;
      const run = runs[0];

      const aligned = alignTrackAndStops(cw.coords, cw.stops);
      const totalKm = Number(Math.max(1.2, aligned.trackKm || 8).toFixed(1));
      const avgKmh = totalKm / Math.max(0.15, realTripMin / 60);
      const maxSpd = isWater
        ? Math.min(28, Math.max(10, Math.round(avgKmh * 1.35)))
        : Math.min(35, Math.max(14, Math.round(avgKmh * 1.35)));
      specs.push({
        id: `live_cw_${cw.id}`,
        isLiveApi: false,
        telemetrySource: 'schedule',
        sourceLabel: '時刻表推算',
        modeKey: cw.subMode,
        modeBadgeZh: isWater ? '🛥️ 水上巴士' : '🚎 觀光巴士',
        modeBadgeJa: isWater ? '🛥️ 水上バス' : '🚎 周遊バス',
        modeBadgeEn: isWater ? '🛥️ Water Bus' : '🚎 City Bus',
        pinType: isWater ? 'water_bus' : 'bus',
        pinSize: 18,
        shortLabel: cw.zh.split('(')[0].replace(/(東京都觀光汽船|都市|觀光特急|周遊)/g, '').trim().slice(0, 4) || (isWater ? '水上' : '巴士'),
        lineName: cw.zh,
        operator: cw.operator,
        serviceLabel: isWater ? `クルーズ ${10 + run.slotIdx}便` : `觀光循環 #${run.slotIdx + 1}`,
        vehicleModel: cw.vesselOrBusZh,
        color: cw.color || (isWater ? '#06b6d4' : '#ea580c'),
        textColor: getContrastTextColor(cw.color || '#06b6d4'),
        maxSpeedKmh: maxSpd,
        totalKm,
        fareJpy: cw.fareJpy,
        platformHint: isWater ? '水陸棧橋' : '觀光停靠站',
        alerts: [],
        alertStatus: 'on_time',
        track: aligned.track,
        stopFracs: aligned.stopFracs,
        stops: cw.stops,
        dir: run.dir,
        depMin: run.depMin,
        depSec: Math.round(run.depMin * 60),
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
      });
    });
  }

  // =========================================================================
  // 7. Domestic Trunk Flights (Schedule fallback ONLY when ADS-B API is unavailable!)
  // =========================================================================
  if (overlays.domestic_flights && !hasLiveAdsb) {
    JP_DOMESTIC_FLIGHTS.forEach((fl, idx) => {
      const realTripMin = fl.durationMin || 90;
      const firstMin = parseHm(fl.firstSvc, 390);
      const lastMin = parseHm(fl.lastSvc, 1215);
      const hw = Math.max(25, Math.round((lastMin - firstMin) / Math.max(4, (fl.dailyFlights || 12) / 2)));
      const runs = findActiveScheduledRuns({
        firstMin,
        lastMin,
        headwayMin: hw,
        tripMin: realTripMin,
        nowJstMin,
        maxRuns: 1,
        staggerMin: (idx * 13) % 35,
        dirSeed: idx,
        bidirectional: true,
      });
      if (!runs.length) return;
      const run = runs[0];

      const arc = buildGeodesicArc(fl.fromCoords, fl.toCoords, 28);
      const prefix = fl.flightPrefixes?.[run.slotIdx % (fl.flightPrefixes?.length || 1)] || 'NH';
      const flNum = `${prefix}${51 + idx * 2 + (run.dir < 0 ? 1 : 0)}`;
      const flStops = [
        { name: `${fl.fromZh} (${fl.fromIata})`, lat: fl.fromCoords[0], lng: fl.fromCoords[1] },
        { name: `${fl.toZh} (${fl.toIata})`, lat: fl.toCoords[0], lng: fl.toCoords[1] },
      ];
      const aligned = alignTrackAndStops(arc, flStops);
      specs.push({
        id: `live_fl_${fl.id}`,
        isLiveApi: false,
        telemetrySource: 'schedule',
        sourceLabel: '時刻表推算',
        modeKey: 'flight',
        modeBadgeZh: '✈️ 國內航班',
        modeBadgeJa: '✈️ 国内線',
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
        track: aligned.track,
        stopFracs: aligned.stopFracs,
        stops: flStops,
        dir: run.dir,
        depMin: run.depMin,
        depSec: Math.round(run.depMin * 60),
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
      });
    });
  }

  return specs.slice(0, 120);
}

