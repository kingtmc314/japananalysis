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
import { normalizeLang, pickName, tr, zhToJaText } from './i18n';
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
  NARITA_EXP: { svc: '成田エクスプレス', short: "N'EX", op: 'JR東日本', model: 'E259系 6-12両', fare: 3070, km: 79.2, tripMin: 53 },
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

export const URBAN_RAIL_STOPS = {
  YAMANOTE: [
    { id: 'ym_tok', name: '東京', nameEn: 'Tokyo', lat: 35.68061, lng: 139.76644, isShk: true },
    { id: 'ym_yur', name: '有楽町', nameEn: 'Yurakucho', lat: 35.67546, lng: 139.76259 },
    { id: 'ym_shb2', name: '新橋', nameEn: 'Shimbashi', lat: 35.66603, lng: 139.75908 },
    { id: 'ym_ham', name: '浜松町', nameEn: 'Hamamatsucho', lat: 35.65511, lng: 139.75706 },
    { id: 'ym_tam', name: '田町', nameEn: 'Tamachi', lat: 35.64574, lng: 139.74769 },
    { id: 'ym_tkw', name: '高輪ゲートウェイ', nameEn: 'Takanawa Gateway', lat: 35.6354, lng: 139.74066 },
    { id: 'ym_shg', name: '品川', nameEn: 'Shinagawa', lat: 35.62846, lng: 139.73908, isShk: true },
    { id: 'ym_osa', name: '大崎', nameEn: 'Osaki', lat: 35.61939, lng: 139.72849 },
    { id: 'ym_got', name: '五反田', nameEn: 'Gotanda', lat: 35.62616, lng: 139.72399 },
    { id: 'ym_meg', name: '目黒', nameEn: 'Meguro', lat: 35.63329, lng: 139.71575 },
    { id: 'ym_ebi', name: '恵比寿', nameEn: 'Ebisu', lat: 35.64671, lng: 139.70943 },
    { id: 'ym_shb', name: '渋谷', nameEn: 'Shibuya', lat: 35.65871, lng: 139.70164 },
    { id: 'ym_har', name: '原宿', nameEn: 'Harajuku', lat: 35.67021, lng: 139.70243 },
    { id: 'ym_yoy', name: '代々木', nameEn: 'Yoyogi', lat: 35.68376, lng: 139.70184 },
    { id: 'ym_shj', name: '新宿', nameEn: 'Shinjuku', lat: 35.69033, lng: 139.69978 },
    { id: 'ym_sok', name: '新大久保', nameEn: 'Shin-Okubo', lat: 35.7013, lng: 139.70024 },
    { id: 'ym_tak', name: '高田馬場', nameEn: 'Takadanobaba', lat: 35.7129, lng: 139.70418 },
    { id: 'ym_mej', name: '目白', nameEn: 'Mejiro', lat: 35.72119, lng: 139.70646 },
    { id: 'ym_ike', name: '池袋', nameEn: 'Ikebukuro', lat: 35.72996, lng: 139.71051 },
    { id: 'ym_ots', name: '大塚', nameEn: 'Otsuka', lat: 35.73169, lng: 139.72859 },
    { id: 'ym_sug', name: '巣鴨', nameEn: 'Sugamo', lat: 35.7336, lng: 139.73882 },
    { id: 'ym_kom', name: '駒込', nameEn: 'Komagome', lat: 35.73629, lng: 139.747 },
    { id: 'ym_tab', name: '田端', nameEn: 'Tabata', lat: 35.73737, lng: 139.76171 },
    { id: 'ym_nnp', name: '西日暮里', nameEn: 'Nishi-Nippori', lat: 35.73284, lng: 139.76733 },
    { id: 'ym_nip', name: '日暮里', nameEn: 'Nippori', lat: 35.72848, lng: 139.771 },
    { id: 'ym_ugu', name: '鶯谷', nameEn: 'Uguisudani', lat: 35.7217, lng: 139.77792 },
    { id: 'ym_uen', name: '上野', nameEn: 'Ueno', lat: 35.71231, lng: 139.77676, isShk: true },
    { id: 'ym_oka', name: '御徒町', nameEn: 'Okachimachi', lat: 35.70695, lng: 139.77463 },
    { id: 'ym_aki', name: '秋葉原', nameEn: 'Akihabara', lat: 35.69855, lng: 139.77428 },
    { id: 'ym_kan', name: '神田', nameEn: 'Kanda', lat: 35.69275, lng: 139.7709 },
    { id: 'ym_tok2', name: '東京', nameEn: 'Tokyo', lat: 35.68061, lng: 139.76644, isShk: true },
  ],
  OSAKA_LOOP: [
    { id: 'ol_osa', name: '大阪', nameEn: 'Osaka', lat: 34.70221, lng: 135.49557 },
    { id: 'ol_tem', name: '天満', nameEn: 'Temma', lat: 34.70492, lng: 135.51232 },
    { id: 'ol_sak', name: '桜ノ宮', nameEn: 'Sakuranomiya', lat: 34.70484, lng: 135.52029 },
    { id: 'ol_kyo', name: '京橋', nameEn: 'Kyobashi', lat: 34.69688, lng: 135.53232 },
    { id: 'ol_ojk', name: '大阪城公園', nameEn: 'Osakajokoen', lat: 34.68776, lng: 135.5344 },
    { id: 'ol_mor', name: '森ノ宮', nameEn: 'Morinomiya', lat: 34.68137, lng: 135.53314 },
    { id: 'ol_tam', name: '玉造', nameEn: 'Tamatsukuri', lat: 34.67391, lng: 135.53167 },
    { id: 'ol_tsr', name: '鶴橋', nameEn: 'Tsuruhashi', lat: 34.66554, lng: 135.53 },
    { id: 'ol_mom', name: '桃谷', nameEn: 'Momodani', lat: 34.65875, lng: 135.52806 },
    { id: 'ol_ter', name: '寺田町', nameEn: 'Teradacho', lat: 34.64777, lng: 135.52332 },
    { id: 'ol_ten', name: '天王寺', nameEn: 'Tennoji', lat: 34.64762, lng: 135.51468 },
    { id: 'ol_shin', name: '新今宮', nameEn: 'Shin-Imamiya', lat: 34.65, lng: 135.50121 },
    { id: 'ol_ima', name: '今宮', nameEn: 'Imamiya', lat: 34.65395, lng: 135.49303 },
    { id: 'ol_ash', name: '芦原橋', nameEn: 'Ashiharabashi', lat: 34.6587, lng: 135.48916 },
    { id: 'ol_tai', name: '大正', nameEn: 'Taisho', lat: 34.66553, lng: 135.47951 },
    { id: 'ol_ben', name: '弁天町', nameEn: 'Bentencho', lat: 34.66936, lng: 135.46196 },
    { id: 'ol_nis', name: '西九条', nameEn: 'Nishikujo', lat: 34.6825, lng: 135.46606 },
    { id: 'ol_nod', name: '野田', nameEn: 'Noda', lat: 34.68908, lng: 135.47498 },
    { id: 'ol_fuk', name: '福島', nameEn: 'Fukushima', lat: 34.69651, lng: 135.48725 },
    { id: 'ol_osa2', name: '大阪', nameEn: 'Osaka', lat: 34.70221, lng: 135.49557 },
  ],
  NARITA_EXP: [
    { id: 'nx_tok', name: '東京', nameEn: 'Tokyo', lat: 35.68061, lng: 139.76644, isShk: true },
    { id: 'nx_chb', name: '千葉', nameEn: 'Chiba', lat: 35.61292, lng: 140.11335 },
    { id: 'nx_sak', name: '佐倉', nameEn: 'Sakura', lat: 35.70965, lng: 140.2261 },
    { id: 'nx_nar', name: '成田', nameEn: 'Narita', lat: 35.77792, lng: 140.31405 },
    { id: 'nx_nrt2', name: '空港第2ビル', nameEn: 'Narita Terminal 2·3', lat: 35.77323, lng: 140.38728 },
    { id: 'nx_nrt1', name: '成田空港', nameEn: 'Narita Airport T1', lat: 35.76525, lng: 140.38597 },
  ],
  KEISEI_SKYLINER: [
    { id: 'ks_00', name: '京成上野', nameEn: 'Keisei-Ueno', lat: 35.71094, lng: 139.7735 },
    { id: 'ks_01', name: '日暮里', nameEn: 'Nippori', lat: 35.72848, lng: 139.771 },
    { id: 'ks_02', name: '空港第2ビル', nameEn: 'Narita Terminal 2·3', lat: 35.77323, lng: 140.38728 },
    { id: 'ks_03', name: '成田空港', nameEn: 'Narita Airport T1', lat: 35.76525, lng: 140.38597 },
  ],
  KEIKYU_AIR: [
    { id: 'kq_00', name: '品川', nameEn: 'Shinagawa', lat: 35.62846, lng: 139.73908, isShk: true },
    { id: 'kq_01', name: '京急蒲田', nameEn: 'Keikyu-Kamata', lat: 35.56133, lng: 139.72416 },
    { id: 'kq_02', name: '糀谷', nameEn: 'Kojiya', lat: 35.5547, lng: 139.72947 },
    { id: 'kq_03', name: '大鳥居', nameEn: 'Otorii', lat: 35.55247, lng: 139.73969 },
    { id: 'kq_04', name: '穴守稲荷', nameEn: 'Anamori-Inari', lat: 35.55032, lng: 139.74676 },
    { id: 'kq_05', name: '天空橋', nameEn: 'Tenkubashi', lat: 35.54854, lng: 139.75453 },
    { id: 'kq_06', name: '羽田空港第3ターミナル', nameEn: 'Haneda Airport T3', lat: 35.54445, lng: 139.76785 },
    { id: 'kq_07', name: '羽田空港第1・第2ターミナル', nameEn: 'Haneda Airport T1·T2', lat: 35.54985, lng: 139.78609 },
  ],
  TOKYO_MONO: [
    { id: 'tm_00', name: '浜松町', nameEn: 'Hamamatsucho', lat: 35.65511, lng: 139.75706 },
    { id: 'tm_01', name: '天王洲アイル', nameEn: 'Tennozu Isle', lat: 35.62166, lng: 139.75083 },
    { id: 'tm_02', name: '大井競馬場前', nameEn: 'Oi Keibajo-mae', lat: 35.59513, lng: 139.74706 },
    { id: 'tm_03', name: '流通センター', nameEn: 'Ryutsu Center', lat: 35.58168, lng: 139.74913 },
    { id: 'tm_04', name: '昭和島', nameEn: 'Showajima', lat: 35.5709, lng: 139.75001 },
    { id: 'tm_05', name: '整備場', nameEn: 'Seibijo', lat: 35.55528, lng: 139.75368 },
    { id: 'tm_06', name: '天空橋', nameEn: 'Tenkubashi', lat: 35.54854, lng: 139.75453 },
    { id: 'tm_07', name: '羽田空港第3ターミナル', nameEn: 'Haneda Airport T3', lat: 35.54445, lng: 139.76785 },
    { id: 'tm_08', name: '新整備場', nameEn: 'Shin-Seibijo', lat: 35.54282, lng: 139.78683 },
    { id: 'tm_09', name: '羽田空港第1ターミナル', nameEn: 'Haneda Airport T1', lat: 35.54916, lng: 139.78455 },
    { id: 'tm_10', name: '羽田空港第2ターミナル', nameEn: 'Haneda Airport T2', lat: 35.55082, lng: 139.78827 },
  ],
  HARUKA: [
    { id: 'hk_kyo', name: '京都', nameEn: 'Kyoto', lat: 34.98522, lng: 135.75873, isShk: true },
    { id: 'hk_tkt', name: '高槻', nameEn: 'Takatsuki', lat: 34.85162, lng: 135.61767 },
    { id: 'hk_sos', name: '新大阪', nameEn: 'Shin-Osaka', lat: 34.7335, lng: 135.5002, isShk: true },
    { id: 'hk_osa', name: '大阪 (うめきた)', nameEn: 'Osaka', lat: 34.7037, lng: 135.4945 },
    { id: 'hk_ten', name: '天王寺', nameEn: 'Tennoji', lat: 34.64762, lng: 135.51468 },
    { id: 'hk_izf', name: '和泉府中', nameEn: 'Izumi-Fuchu', lat: 34.48795, lng: 135.42388 },
    { id: 'hk_hin', name: '日根野', nameEn: 'Hineno', lat: 34.39086, lng: 135.33132 },
    { id: 'hk_kix', name: '関西空港', nameEn: 'Kansai Airport', lat: 34.43586, lng: 135.24348 },
  ],
  NANKAI_RAPIT: [
    { id: 'nk_00', name: 'なんば', nameEn: 'Namba', lat: 34.66366, lng: 135.50178 },
    { id: 'nk_01', name: '新今宮', nameEn: 'Shin-Imamiya', lat: 34.65, lng: 135.50121 },
    { id: 'nk_02', name: '天下茶屋', nameEn: 'Tengachaya', lat: 34.63742, lng: 135.4969 },
    { id: 'nk_03', name: '堺', nameEn: 'Sakai', lat: 34.58191, lng: 135.46882 },
    { id: 'nk_04', name: '岸和田', nameEn: 'Kishiwada', lat: 34.46032, lng: 135.37811 },
    { id: 'nk_05', name: '泉佐野', nameEn: 'Izumisano', lat: 34.41119, lng: 135.31698 },
    { id: 'nk_06', name: 'りんくうタウン', nameEn: 'Rinku Town', lat: 34.41075, lng: 135.29966 },
    { id: 'nk_07', name: '関西空港', nameEn: 'Kansai Airport', lat: 34.43586, lng: 135.24348 },
  ],
  OSAKA_MONO: [
    { id: 'om_00', name: '大阪空港', nameEn: 'Osaka Airport', lat: 34.79138, lng: 135.442 },
    { id: 'om_01', name: '蛍池', nameEn: 'Hotarugaike', lat: 34.79432, lng: 135.44935 },
    { id: 'om_02', name: '柴原阪大前', nameEn: 'Shibahara-Handai-mae', lat: 34.80035, lng: 135.45868 },
    { id: 'om_03', name: '少路', nameEn: 'Shoji', lat: 34.80427, lng: 135.47543 },
    { id: 'om_04', name: '千里中央', nameEn: 'Senri-Chuo', lat: 34.80867, lng: 135.49512 },
    { id: 'om_05', name: '山田', nameEn: 'Yamada', lat: 34.80494, lng: 135.51562 },
    { id: 'om_06', name: '万博記念公園', nameEn: 'Banpaku-Kinen-Koen', lat: 34.80687, lng: 135.53014 },
    { id: 'om_07', name: '宇野辺', nameEn: 'Unobe', lat: 34.80807, lng: 135.55453 },
    { id: 'om_08', name: '南茨木', nameEn: 'Minami-Ibaraki', lat: 34.80279, lng: 135.56498 },
    { id: 'om_09', name: '沢良宜', nameEn: 'Sawaragi', lat: 34.7931, lng: 135.56572 },
    { id: 'om_10', name: '摂津', nameEn: 'Settsu', lat: 34.78015, lng: 135.56139 },
    { id: 'om_11', name: '南摂津', nameEn: 'Minami-Settsu', lat: 34.76542, lng: 135.56859 },
    { id: 'om_12', name: '大日', nameEn: 'Dainichi', lat: 34.74938, lng: 135.57888 },
    { id: 'om_13', name: '門真市', nameEn: 'Kadomashi', lat: 34.73768, lng: 135.58274 },
  ],
  KOBE_PORTLINER: [
    { id: 'pl_00', name: '三宮', nameEn: 'Sannomiya', lat: 34.69475, lng: 135.19551 },
    { id: 'pl_01', name: '貿易センター', nameEn: 'Boeki Center', lat: 34.68942, lng: 135.19946 },
    { id: 'pl_02', name: 'ポートターミナル', nameEn: 'Port Terminal', lat: 34.68138, lng: 135.20229 },
    { id: 'pl_03', name: '中公園', nameEn: 'Naka Koen', lat: 34.67331, lng: 135.20748 },
    { id: 'pl_04', name: 'みなとじま', nameEn: 'Minatojima', lat: 34.66897, lng: 135.21011 },
    { id: 'pl_05', name: '市民広場', nameEn: 'Shimin Hiroba', lat: 34.66481, lng: 135.21261 },
    { id: 'pl_06', name: '医療センター', nameEn: 'Iryo Center', lat: 34.65853, lng: 135.21641 },
    { id: 'pl_07', name: '計算科学センター', nameEn: 'Keisan Kagaku Center', lat: 34.6548, lng: 135.22151 },
    { id: 'pl_08', name: '神戸空港', nameEn: 'Kobe Airport', lat: 34.63727, lng: 135.22911 },
  ],
  SAPPORO_RAPID: [
    { id: 'sr_sap', name: '札幌', nameEn: 'Sapporo', lat: 43.06864, lng: 141.35092 },
    { id: 'sr_ssp', name: '新札幌', nameEn: 'Shin-Sapporo', lat: 43.0388, lng: 141.47251 },
    { id: 'sr_kth', name: '北広島', nameEn: 'Kitahiroshima', lat: 42.97881, lng: 141.56324 },
    { id: 'sr_enw', name: '恵庭', nameEn: 'Eniwa', lat: 42.8827, lng: 141.58681 },
    { id: 'sr_cht', name: '千歳', nameEn: 'Chitose', lat: 42.82826, lng: 141.65186 },
    { id: 'sr_mch', name: '南千歳', nameEn: 'Minami-Chitose', lat: 42.80853, lng: 141.67495 },
    { id: 'sr_cts', name: '新千歳空港', nameEn: 'New Chitose Airport', lat: 42.78781, lng: 141.68087 },
  ],
  SENDAI_AIR: [
    { id: 'sa_00', name: '仙台', nameEn: 'Sendai', lat: 38.26005, lng: 140.88121, isShk: true },
    { id: 'sa_01', name: '長町', nameEn: 'Nagamachi', lat: 38.22767, lng: 140.88522 },
    { id: 'sa_02', name: '太子堂', nameEn: 'Taishido', lat: 38.21782, lng: 140.88342 },
    { id: 'sa_03', name: '南仙台', nameEn: 'Minami-Sendai', lat: 38.19726, lng: 140.88339 },
    { id: 'sa_04', name: '名取', nameEn: 'Natori', lat: 38.17334, lng: 140.88278 },
    { id: 'sa_05', name: '杜せきのした', nameEn: 'Mori-Sekinoshita', lat: 38.16539, lng: 140.89601 },
    { id: 'sa_06', name: '美田園', nameEn: 'Mitazono', lat: 38.15967, lng: 140.91746 },
    { id: 'sa_07', name: '仙台空港', nameEn: 'Sendai Airport', lat: 38.13716, lng: 140.92901 },
  ],
  MEITETSU_AIR: [
    { id: 'mt_nag', name: '名鉄名古屋', nameEn: 'Meitetsu Nagoya', lat: 35.16942, lng: 136.88394, isShk: true },
    { id: 'mt_kan', name: '金山', nameEn: 'Kanayama', lat: 35.14326, lng: 136.90119 },
    { id: 'mt_jin', name: '神宮前', nameEn: 'Jingumae', lat: 35.12558, lng: 136.91248 },
    { id: 'mt_otg', name: '太田川', nameEn: 'Otagawa', lat: 35.02048, lng: 136.89272 },
    { id: 'mt_tok', name: '常滑', nameEn: 'Tokoname', lat: 34.8906, lng: 136.83545 },
    { id: 'mt_ngo', name: '中部国際空港', nameEn: 'Chubu Centrair Airport', lat: 34.85994, lng: 136.81618 },
  ],
  FUKUOKA_AIR: [
    { id: 'fa_00', name: '姪浜', nameEn: 'Meinohama', lat: 33.58371, lng: 130.3251 },
    { id: 'fa_01', name: '室見', nameEn: 'Muromi', lat: 33.58091, lng: 130.34003 },
    { id: 'fa_02', name: '藤崎', nameEn: 'Fujisaki', lat: 33.58136, lng: 130.34834 },
    { id: 'fa_03', name: '西新', nameEn: 'Nishijin', lat: 33.58373, lng: 130.35946 },
    { id: 'fa_04', name: '唐人町', nameEn: 'Tojinmachi', lat: 33.59022, lng: 130.37024 },
    { id: 'fa_05', name: '大濠公園', nameEn: 'Ohorikoen', lat: 33.59011, lng: 130.37876 },
    { id: 'fa_06', name: '赤坂', nameEn: 'Akasaka', lat: 33.58908, lng: 130.39036 },
    { id: 'fa_07', name: '天神', nameEn: 'Tenjin', lat: 33.59126, lng: 130.39863 },
    { id: 'fa_08', name: '中洲川端', nameEn: 'Nakasu-Kawabata', lat: 33.59473, lng: 130.40641 },
    { id: 'fa_09', name: '祇園', nameEn: 'Gion', lat: 33.59434, lng: 130.41432 },
    { id: 'fa_10', name: '博多', nameEn: 'Hakata', lat: 33.58999, lng: 130.42052, isShk: true },
    { id: 'fa_11', name: '東比恵', nameEn: 'Higashi-Hie', lat: 33.58983, lng: 130.43129 },
    { id: 'fa_12', name: '福岡空港', nameEn: 'Fukuoka Airport', lat: 33.59732, lng: 130.44818 },
  ],
  MIYAZAKI_AIR: [
    { id: 'mz_00', name: '宮崎', nameEn: 'Miyazaki', lat: 31.91575, lng: 131.43195 },
    { id: 'mz_01', name: '南宮崎', nameEn: 'Minami-Miyazaki', lat: 31.89513, lng: 131.42267 },
    { id: 'mz_02', name: '田吉', nameEn: 'Tayoshi', lat: 31.8792, lng: 131.43038 },
    { id: 'mz_03', name: '宮崎空港', nameEn: 'Miyazaki Airport', lat: 31.87246, lng: 131.44016 },
  ],
  YUI_RAIL: [
    { id: 'yr_oka', name: '那覇空港', nameEn: 'Naha Airport', lat: 26.20649, lng: 127.65221 },
    { id: 'yr_aka', name: '赤嶺', nameEn: 'Akamine', lat: 26.19324, lng: 127.66049 },
    { id: 'yr_oro', name: '小禄', nameEn: 'Oroku', lat: 26.19653, lng: 127.66703 },
    { id: 'yr_ono', name: '奥武山公園', nameEn: 'Onoyama Park', lat: 26.20075, lng: 127.67533 },
    { id: 'yr_tsu', name: '壺川', nameEn: 'Tsubogawa', lat: 26.2058, lng: 127.67839 },
    { id: 'yr_asa', name: '旭橋', nameEn: 'Asahibashi', lat: 26.21185, lng: 127.67546 },
    { id: 'yr_kbr', name: '県庁前', nameEn: 'Kenchomae', lat: 26.21438, lng: 127.67933 },
    { id: 'yr_mie', name: '美栄橋', nameEn: 'Miebashi', lat: 26.21922, lng: 127.68439 },
    { id: 'yr_mks', name: '牧志', nameEn: 'Makishi', lat: 26.21719, lng: 127.69259 },
    { id: 'yr_ast', name: '安里', nameEn: 'Asato', lat: 26.2168, lng: 127.69576 },
    { id: 'yr_omr', name: 'おもろまち', nameEn: 'Omoromachi', lat: 26.22277, lng: 127.69841 },
    { id: 'yr_fur', name: '古島', nameEn: 'Furujima', lat: 26.23086, lng: 127.70305 },
    { id: 'yr_byo', name: '市立病院前', nameEn: 'Naha City Hospital', lat: 26.22753, lng: 127.71005 },
    { id: 'yr_gib', name: '儀保', nameEn: 'Gibo', lat: 26.22459, lng: 127.71908 },
    { id: 'yr_shr', name: '首里', nameEn: 'Shuri', lat: 26.21917, lng: 127.72555 },
    { id: 'yr_ish', name: '石嶺', nameEn: 'Ishimine', lat: 26.22701, lng: 127.72901 },
    { id: 'yr_kyo', name: '経塚', nameEn: 'Kyozuka', lat: 26.23672, lng: 127.72852 },
    { id: 'yr_ura', name: '浦添前田', nameEn: 'Urasoe-Maeda', lat: 26.24385, lng: 127.73227 },
    { id: 'yr_tdk', name: 'てだこ浦西', nameEn: 'Tedako-Uranishi', lat: 26.24175, lng: 127.74192 },
  ],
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

export const LIMITED_EXPRESS_STOPS = {
  lex_thunderbird: [
    { id: 'tb_osa', name: '大阪', nameEn: 'Osaka', lat: 34.70221, lng: 135.49557 },
    { id: 'tb_sos', name: '新大阪', nameEn: 'Shin-Osaka', lat: 34.7335, lng: 135.5002, isShk: true },
    { id: 'tb_tak', name: '高槻', nameEn: 'Takatsuki', lat: 34.85162, lng: 135.61767 },
    { id: 'tb_kyo', name: '京都', nameEn: 'Kyoto', lat: 34.98522, lng: 135.75873, isShk: true },
    { id: 'tb_kat', name: '堅田', nameEn: 'Katata', lat: 35.12089, lng: 135.91497 },
    { id: 'tb_omk', name: '近江今津', nameEn: 'Omi-Imazu', lat: 35.39851, lng: 136.03239 },
    { id: 'tb_tsu', name: '敦賀', nameEn: 'Tsuruga', lat: 35.64497, lng: 136.07722, isShk: true },
  ],
  lex_azusa: [
    { id: 'az_shj', name: '新宿', nameEn: 'Shinjuku', lat: 35.69033, lng: 139.69978 },
    { id: 'az_tac', name: '立川', nameEn: 'Tachikawa', lat: 35.69798, lng: 139.41355 },
    { id: 'az_hac', name: '八王子', nameEn: 'Hachioji', lat: 35.65539, lng: 139.33947 },
    { id: 'az_ots', name: '大月', nameEn: 'Otsuki', lat: 35.61313, lng: 138.94234 },
    { id: 'az_kof', name: '甲府', nameEn: 'Kofu', lat: 35.66708, lng: 138.56939 },
    { id: 'az_nir', name: '韮崎', nameEn: 'Nirasaki', lat: 35.71042, lng: 138.45089 },
    { id: 'az_kob', name: '小淵沢', nameEn: 'Kobuchizawa', lat: 35.86392, lng: 138.31596 },
    { id: 'az_chs', name: '茅野', nameEn: 'Chino', lat: 35.99434, lng: 138.15231 },
    { id: 'az_kam', name: '上諏訪', nameEn: 'Kami-Suwa', lat: 36.04664, lng: 138.11626 },
    { id: 'az_oka', name: '岡谷', nameEn: 'Okaya', lat: 36.05658, lng: 138.04476 },
    { id: 'az_shj2', name: '塩尻', nameEn: 'Shiojiri', lat: 36.11438, lng: 137.94779 },
    { id: 'az_mat', name: '松本', nameEn: 'Matsumoto', lat: 36.23073, lng: 137.96444 },
  ],
  lex_odoriko: [
    { id: 'od_tok', name: '東京', nameEn: 'Tokyo', lat: 35.68061, lng: 139.76644, isShk: true },
    { id: 'od_shg', name: '品川', nameEn: 'Shinagawa', lat: 35.62846, lng: 139.73908, isShk: true },
    { id: 'od_yok', name: '横浜', nameEn: 'Yokohama', lat: 35.46579, lng: 139.62173 },
    { id: 'od_ofu', name: '大船', nameEn: 'Ofuna', lat: 35.35333, lng: 139.5314 },
    { id: 'od_oda', name: '小田原', nameEn: 'Odawara', lat: 35.25622, lng: 139.1555, isShk: true },
    { id: 'od_yug', name: '湯河原', nameEn: 'Yugawara', lat: 35.14623, lng: 139.10219 },
    { id: 'od_ata', name: '熱海', nameEn: 'Atami', lat: 35.10397, lng: 139.07795, isShk: true },
    { id: 'od_ito', name: '伊東', nameEn: 'Ito', lat: 34.97558, lng: 139.09228 },
    { id: 'od_izk', name: '伊豆高原', nameEn: 'Izu-Kogen', lat: 34.87775, lng: 139.10827 },
    { id: 'od_iat', name: '伊豆熱川', nameEn: 'Izu-Atagawa', lat: 34.81704, lng: 139.0693 },
    { id: 'od_iin', name: '伊豆稲取', nameEn: 'Izu-Inatori', lat: 34.77452, lng: 139.03714 },
    { id: 'od_kaw', name: '河津', nameEn: 'Kawazu', lat: 34.74756, lng: 138.99597 },
    { id: 'od_izs', name: '伊豆急下田', nameEn: 'Izukyu-Shimoda', lat: 34.67945, lng: 138.94432 },
  ],
  lex_kuroshio: [
    { id: 'kr_sos', name: '新大阪', nameEn: 'Shin-Osaka', lat: 34.7335, lng: 135.5002, isShk: true },
    { id: 'kr_osa', name: '大阪 (うめきた)', nameEn: 'Osaka', lat: 34.7037, lng: 135.4945 },
    { id: 'kr_ten', name: '天王寺', nameEn: 'Tennoji', lat: 34.64762, lng: 135.51468 },
    { id: 'kr_hin', name: '日根野', nameEn: 'Hineno', lat: 34.39086, lng: 135.33132 },
    { id: 'kr_wak', name: '和歌山', nameEn: 'Wakayama', lat: 34.23221, lng: 135.19158 },
    { id: 'kr_kai', name: '海南', nameEn: 'Kainan', lat: 34.15429, lng: 135.2144 },
    { id: 'kr_yua', name: '湯浅', nameEn: 'Yuasa', lat: 34.03204, lng: 135.1797 },
    { id: 'kr_gob', name: '御坊', nameEn: 'Gobo', lat: 33.90776, lng: 135.15888 },
    { id: 'kr_min', name: '南部', nameEn: 'Minabe', lat: 33.76748, lng: 135.32439 },
    { id: 'kr_tan', name: '紀伊田辺', nameEn: 'Kii-Tanabe', lat: 33.73288, lng: 135.38454 },
    { id: 'kr_shh', name: '白浜', nameEn: 'Shirahama', lat: 33.67588, lng: 135.38731 },
    { id: 'kr_sus', name: '周参見', nameEn: 'Susami', lat: 33.54676, lng: 135.49572 },
    { id: 'kr_kus', name: '串本', nameEn: 'Kushimoto', lat: 33.47557, lng: 135.7817 },
    { id: 'kr_koz', name: '古座', nameEn: 'Koza', lat: 33.51931, lng: 135.82091 },
    { id: 'kr_tai', name: '太地', nameEn: 'Taiji', lat: 33.59095, lng: 135.92749 },
    { id: 'kr_kkt', name: '紀伊勝浦', nameEn: 'Kii-Katsuura', lat: 33.62807, lng: 135.94156 },
    { id: 'kr_shg', name: '新宮', nameEn: 'Shingu', lat: 33.72508, lng: 135.99408 },
  ],
  lex_yakumo: [
    { id: 'yk_oka', name: '岡山', nameEn: 'Okayama', lat: 34.66608, lng: 133.91805, isShk: true },
    { id: 'yk_kur', name: '倉敷', nameEn: 'Kurashiki', lat: 34.60195, lng: 133.76578 },
    { id: 'yk_soj', name: '総社', nameEn: 'Soja', lat: 34.67357, lng: 133.73807 },
    { id: 'yk_bic', name: '備中高梁', nameEn: 'Bitchu-Takahashi', lat: 34.78861, lng: 133.61643 },
    { id: 'yk_ni', name: '新見', nameEn: 'Niimi', lat: 34.9872, lng: 133.45674 },
    { id: 'yk_neu', name: '根雨', nameEn: 'Neu', lat: 35.24162, lng: 133.44203 },
    { id: 'yk_yon', name: '米子', nameEn: 'Yonago', lat: 35.4233, lng: 133.33678 },
    { id: 'yk_yas', name: '安来', nameEn: 'Yasugi', lat: 35.42806, lng: 133.25925 },
    { id: 'yk_mat', name: '松江', nameEn: 'Matsue', lat: 35.46401, lng: 133.06387 },
    { id: 'yk_tmo', name: '玉造温泉', nameEn: 'Tamatsukuri-Onsen', lat: 35.43084, lng: 133.01219 },
    { id: 'yk_shm', name: '宍道', nameEn: 'Shinji', lat: 35.40676, lng: 132.90887 },
    { id: 'yk_izm', name: '出雲市', nameEn: 'Izumoshi', lat: 35.36076, lng: 132.75666 },
  ],
  lex_hokuto: [
    { id: 'hkd_hkd', name: '函館', nameEn: 'Hakodate', lat: 41.77434, lng: 140.72625 },
    { id: 'hkd_gor', name: '五稜郭', nameEn: 'Goryokaku', lat: 41.80343, lng: 140.73364 },
    { id: 'hkd_shb', name: '新函館北斗', nameEn: 'Shin-Hakodate-Hokuto', lat: 41.9048, lng: 140.64859, isShk: true },
    { id: 'hkd_onm', name: '大沼公園', nameEn: 'Onuma-Koen', lat: 41.98085, lng: 140.67008 },
    { id: 'hkd_mor', name: '森', nameEn: 'Mori', lat: 42.109, lng: 140.57339 },
    { id: 'hkd_yak', name: '八雲', nameEn: 'Yakumo', lat: 42.25333, lng: 140.27326 },
    { id: 'hkd_osh', name: '長万部', nameEn: 'Oshamambe', lat: 42.51277, lng: 140.37521 },
    { id: 'hkd_toy', name: '洞爺', nameEn: 'Toya', lat: 42.55089, lng: 140.7635 },
    { id: 'hkd_dat', name: '伊達紋別', nameEn: 'Date-Mombetsu', lat: 42.4693, lng: 140.85601 },
    { id: 'hkd_hig', name: '東室蘭', nameEn: 'Higashi-Muroran', lat: 42.34907, lng: 141.02559 },
    { id: 'hkd_nob', name: '登別', nameEn: 'Noboribetsu', lat: 42.45201, lng: 141.1808 },
    { id: 'hkd_tom', name: '苫小牧', nameEn: 'Tomakomai', lat: 42.63982, lng: 141.59677 },
    { id: 'hkd_mch', name: '南千歳', nameEn: 'Minami-Chitose', lat: 42.80853, lng: 141.67495 },
    { id: 'hkd_ssp', name: '新札幌', nameEn: 'Shin-Sapporo', lat: 43.0388, lng: 141.47251 },
    { id: 'hkd_sap', name: '札幌', nameEn: 'Sapporo', lat: 43.06864, lng: 141.35092 },
  ],
  lex_sonic: [
    { id: 'sn_hak', name: '博多', nameEn: 'Hakata', lat: 33.58999, lng: 130.42052, isShk: true },
    { id: 'sn_ori', name: '折尾', nameEn: 'Orio', lat: 33.86422, lng: 130.71226 },
    { id: 'sn_kur', name: '黒崎', nameEn: 'Kurosaki', lat: 33.867, lng: 130.76624 },
    { id: 'sn_tob', name: '戸畑', nameEn: 'Tobata', lat: 33.89722, lng: 130.82061 },
    { id: 'sn_kok', name: '小倉', nameEn: 'Kokura', lat: 33.88697, lng: 130.88263, isShk: true },
    { id: 'sn_yuk', name: '行橋', nameEn: 'Yukuhashi', lat: 33.72871, lng: 130.97013 },
    { id: 'sn_nak', name: '中津', nameEn: 'Nakatsu', lat: 33.5992, lng: 131.19089 },
    { id: 'sn_yan', name: '柳ヶ浦', nameEn: 'Yanagigaura', lat: 33.56504, lng: 131.3626 },
    { id: 'sn_usa', name: '宇佐', nameEn: 'Usa', lat: 33.53219, lng: 131.412 },
    { id: 'sn_kit', name: '杵築', nameEn: 'Kitsuki', lat: 33.41113, lng: 131.57557 },
    { id: 'sn_bep', name: '別府', nameEn: 'Beppu', lat: 33.27962, lng: 131.50031 },
    { id: 'sn_oit', name: '大分', nameEn: 'Oita', lat: 33.23263, lng: 131.60603 },
  ],
  lex_yufuin: [
    { id: 'yf_hak', name: '博多', nameEn: 'Hakata', lat: 33.58999, lng: 130.42052, isShk: true },
    { id: 'yf_fut', name: '二日市', nameEn: 'Futsukaichi', lat: 33.49443, lng: 130.51876 },
    { id: 'yf_tos', name: '鳥栖', nameEn: 'Tosu', lat: 33.37391, lng: 130.51988 },
    { id: 'yf_kur', name: '久留米', nameEn: 'Kurume', lat: 33.32064, lng: 130.5014, isShk: true },
    { id: 'yf_hit', name: '日田', nameEn: 'Hita', lat: 33.31711, lng: 130.93858 },
    { id: 'yf_ama', name: '天ヶ瀬', nameEn: 'Amagase', lat: 33.2549, lng: 131.02402 },
    { id: 'yf_bun', name: '豊後森', nameEn: 'Bungo-Mori', lat: 33.28285, lng: 131.15527 },
    { id: 'yf_yuf', name: '由布院', nameEn: 'Yufuin', lat: 33.26245, lng: 131.355 },
    { id: 'yf_oit', name: '大分', nameEn: 'Oita', lat: 33.23263, lng: 131.60603 },
    { id: 'yf_bep', name: '別府', nameEn: 'Beppu', lat: 33.27962, lng: 131.50031 },
  ],
};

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

  const realTripMin = Math.max(8, spec.realTripMin || 45);
  const remainTotalMin = Math.max(1, Math.round((1 - normProg) * realTripMin));
  const nextFrac = stopFracs[Math.min(stopFracs.length - 1, segIdx + 1)] ?? 1;
  const nextEtaMin = Math.max(1, Math.round((nextFrac - normProg) * realTripMin));
  const elapsedNowMin = Math.round(normProg * realTripMin);
  const originDepMin = (((jst.totalMin - elapsedNowMin) % 1440) + 1440) % 1440;
  const originDepTimeStr = fmtJstHm(originDepMin);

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

  const isBusMode = spec.modeKey === 'highway_bus';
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
    nextArrTimeStr: fmtJstHm(jst.totalMin + nextEtaMin),
    destEtaMin: remainTotalMin,
    destArrTimeStr: fmtJstHm(jst.totalMin + remainTotalMin),
    remainingStops,
    allRunStops,
    trackProg,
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
  const isDel = telemetry.alertStatus === 'delayed';
  const statusPill = isSusp
    ? `<span style="background:#fef2f2;color:#dc2626;border:1px solid #fecaca;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;">⚠ ${tr(L, '停駛注意', '運転見合わせ', 'Suspended')}</span>`
    : isDel
    ? `<span style="background:#fff7ed;color:#ea580c;border:1px solid #fed7aa;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;">● ${tr(L, '延誤影響', '遅延あり', 'Delayed')}</span>`
    : `<span style="background:#ecfdf5;color:#059669;border:1px solid #a7f3d0;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;">● ${tr(L, '準點運行', '定刻運行', 'On Time')}</span>`;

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
          <span>🧭 ${tr(L, '前方停靠站預告', '今後の停車駅', 'Upcoming Stops')}</span>
          <span class="num">${tr(L, `全線 ${telemetry.corridorPct}%`, `進捗 ${telemetry.corridorPct}%`, `${telemetry.corridorPct}%`)}</span>
        </div>
        ${nextPreview
          .map((st, idx) => {
            const isTerm = idx === nextPreview.length - 1 && telemetry.remainingStops.length <= 3;
            const stName = L === 'en' && st.nameEn ? st.nameEn : st.name;
            const etaMin = L === 'en' ? `${st.offsetMin}m` : `${st.offsetMin}分`;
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

  return `<div style="min-width:245px;max-width:300px;font-family:Inter,'Noto Sans TC','Noto Sans JP',sans-serif;">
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
    </div>
    ${stopsHtml}
  </div>`;
}

export function buildTransportRoutePopupHtml({ item, mode, lang, isZh = true, nowDate = new Date() }) {
  if (!item) return '';
  const L = normalizeLang(lang ?? isZh);
  const jst = getJstNow(nowDate);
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
      const dirTitle = tr(L, `▸ 往 ${destName}`, `▸ ${destName}方面`, `▸ For ${destName}`);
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
          dest: tr(L, `${destName}行`, `${destName}行き`, destName),
          timeStr: fmtJstHm(isNextDay ? firstMin + stagger + i * hw : depM),
          eta: isNextDay
            ? tr(L, '明首班', '翌始発', 'Next')
            : waitM <= 2
            ? tr(L, '即將開出', 'まもなく', 'Due')
            : L === 'en'
            ? `${waitM}m`
            : `${waitM}分`,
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
      const count = stsAll.length >= 16 ? 4 : 2;
      const svcShort = flagshipRule?.short || line.trains.split(' ')[0];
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
        const realTripMin = Math.max(20, Math.round(nonstopMin + intStopPenalty));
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
          stopFracs,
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
      const fallbackPair = String(ln.n || '').match(/\(([^()↔–—-]+)[↔–—-]([^()]+)\)/);
      const isCable = ln.c === 'cable_ropeway';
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
      const profile = getRailLineProfile(ln, 'all_railways');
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
        track: aligned.track,
        stopFracs: aligned.stopFracs,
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
      const uStops = URBAN_RAIL_STOPS[line.code] || [
        { name: `${uMeta.short || line.zh} 始発`, lat: rawTrack[0][0], lng: rawTrack[0][1] },
        { name: `${uMeta.short || line.zh} 終着`, lat: rawTrack[rawTrack.length - 1][0], lng: rawTrack[rawTrack.length - 1][1] },
      ];
      const aligned = alignTrackAndStops(rawTrack, uStops);
      const col = resolveOfficialLineColor(line.zh, line.color, profile.categoryKey);
      const dir = idx % 2 === 0 ? 1 : -1;
      const trNo = generateTrainNumber({
        lineName: line.zh,
        category: profile.categoryKey || 'jr',
        serviceShort: uMeta.svc || '快速',
        direction: dir > 0 ? 'dirA' : 'dirB',
        depMin: jst.totalMin,
        slotIdx: idx,
      });
      const realTripMin = uMeta.tripMin || 42;
      specs.push({
        id: `live_urb_${line.code}`,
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
        dir,
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
        offset: (idx * 0.23) % 1,
      });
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
      const dir = idx % 2 === 0 ? 1 : -1;
      const lMeta = LIMITED_EXPRESS_META[line.id] || {};
      const lStops = LIMITED_EXPRESS_STOPS[line.id] || [
        { name: `${lMeta.short || line.zh} 始発`, lat: rawTrack[0][0], lng: rawTrack[0][1] },
        { name: `${lMeta.short || line.zh} 終着`, lat: rawTrack[rawTrack.length - 1][0], lng: rawTrack[rawTrack.length - 1][1] },
      ];
      const aligned = alignTrackAndStops(rawTrack, lStops);
      const realTripMin = lMeta.tripMin || 135;
      specs.push({
        id: `live_lex_${line.id}`,
        modeKey: 'jr',
        modeBadgeZh: '🚆 JR觀光特急',
        modeBadgeEn: '🚆 JR Express',
        pinType: 'train_live',
        pinSize: 20,
        shortLabel: lMeta.short || line.zh.replace(/^JR\s*/, '').slice(0, 4),
        lineName: line.zh,
        operator: lMeta.op || 'JR 在來線特急',
        serviceLabel: `${lMeta.svc || '特急'} ${3 + idx * 2}号`,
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
        dir,
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
        offset: (idx * 0.17) % 1,
      });
    });
  }

  // 4. Highway Express Buses (curved corridor geometry routed via railGeo.highway_buses)
  if (overlays.highway_buses) {
    JP_HIGHWAY_BUSES.forEach((bus, idx) => {
      const busCont = railGeo?.highway_buses?.[bus.id]?.continuous;
      const rawTrack = busCont?.length >= 2 ? busCont : bus.coords;
      const aligned = alignTrackAndStops(rawTrack, bus.stops);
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
        track: aligned.track,
        stopFracs: aligned.stopFracs,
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
      const fStops = [
        { name: f.coords[0] ? `${f.zh.match(/\(([^–↔]+)/)?.[1]?.trim() || '出港埠'}` : '出港', lat: f.coords[0][0], lng: f.coords[0][1] },
        { name: f.zh.match(/[–↔]([^)]+)\)/)?.[1]?.trim() || '對岸港', lat: f.coords[f.coords.length - 1][0], lng: f.coords[f.coords.length - 1][1] },
      ];
      const aligned = alignTrackAndStops(f.coords, fStops);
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
        track: aligned.track,
        stopFracs: aligned.stopFracs,
        stops: fStops,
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
      const aligned = alignTrackAndStops(cw.coords, cw.stops);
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
        track: aligned.track,
        stopFracs: aligned.stopFracs,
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
      const flStops = [
        { name: `${fl.fromZh} (${fl.fromIata})`, lat: fl.fromCoords[0], lng: fl.fromCoords[1] },
        { name: `${fl.toZh} (${fl.toIata})`, lat: fl.toCoords[0], lng: fl.toCoords[1] },
      ];
      const aligned = alignTrackAndStops(arc, flStops);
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
        track: aligned.track,
        stopFracs: aligned.stopFracs,
        stops: flStops,
        dir,
        speedCycle: Math.max(480, Math.round(realTripMin * 60)),
        realTripMin,
        offset: (idx * 0.24) % 1,
      });
    });
  }

  return specs.slice(0, 88);
}
