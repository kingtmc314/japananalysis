import React, { useEffect, useMemo, useState } from 'react';
import {
  buildPlaceIndex,
  planJapanJourney,
  searchPlaces,
} from '../utils/jpJourneyPlanner';
import { getJstNow } from '../utils/jpRailTimetable';
import { normalizeLang, pickName, tr, zhToJaText } from '../utils/i18n';
import { jpStationMatchRank } from '../utils/jpSearch';

const SAVED_STORAGE_KEY = 'jp_norikae_saved';
const HISTORY_STORAGE_KEY = 'jp_norikae_history';

function readStorageArray(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStorageArray(key, arr) {
  try {
    localStorage.setItem(key, JSON.stringify(arr.slice(0, 20)));
  } catch {
    // ignore storage quota errors
  }
}

function buildJstBaseDate(timeStr) {
  const [hh, mm] = String(timeStr || '').split(':').map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return new Date();
  return new Date(Date.UTC(2026, 0, 15, hh - 9, mm, 0));
}

function formatDuration(mins, lang) {
  const L = normalizeLang(lang);
  const m = Math.max(0, Math.round(mins || 0));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (L === 'zh') return h > 0 ? `${h}小時${rem}分` : `${rem}分`;
  if (L === 'ja') return h > 0 ? `${h}時間${rem}分` : `${rem}分`;
  return h > 0 ? `${h}h ${rem}m` : `${rem}m`;
}

function findPlaceFuzzy(placeIndex, queries) {
  if (!placeIndex?.length) return null;
  for (const q of queries) {
    let best = null;
    let bestRank = 99;
    for (const p of placeIndex) {
      const rank = jpStationMatchRank([p.zh, p.ja, p.en, p.iata], q);
      if (rank >= 0 && rank < bestRank) {
        bestRank = rank;
        best = p;
        if (rank === 0) return p;
      }
    }
    if (best) return best;
  }
  return null;
}

function resolveSeedPlace(placeIndex, seed) {
  if (!seed) return null;
  if (Number.isFinite(seed.lat) && Number.isFinite(seed.lng) && seed.zh) return seed;
  if (seed.id) {
    return placeIndex.find((p) => p.id === seed.id || p.stId === seed.id) || null;
  }
  return null;
}

const POPULAR_PRESETS = [
  { labelZh: '東京→新大阪', labelJa: '東京→新大阪', labelEn: 'Tokyo→Shin-Osaka', o: ['東京'], d: ['新大阪'] },
  { labelZh: '東京→京都', labelJa: '東京→京都', labelEn: 'Tokyo→Kyoto', o: ['東京'], d: ['京都'] },
  { labelZh: '新宿→鎌倉', labelJa: '新宿→鎌倉', labelEn: 'Shinjuku→Kamakura', o: ['新宿'], d: ['鎌倉', '大船', '横浜'] },
  { labelZh: '大阪→三宮', labelJa: '大阪→三宮', labelEn: 'Osaka→Sannomiya', o: ['大阪', '新大阪'], d: ['三ノ宮', '神戸', '新神戸'] },
  { labelZh: '博多→熊本', labelJa: '博多→熊本', labelEn: 'Hakata→Kumamoto', o: ['博多'], d: ['熊本'] },
  { labelZh: '札幌→新千歲機場', labelJa: '札幌→新千歳空港', labelEn: 'Sapporo→CTS', o: ['札幌'], d: ['cts', '新千歳空港', '新千歲'] },
];

const PLACE_TYPE_BADGE = {
  shk: { zh: '新幹線', ja: '新幹線', en: 'SHK', cls: 'type-shk' },
  osm: { zh: '車站', ja: '駅', en: 'STN', cls: 'type-osm' },
  airport: { zh: '機場', ja: '空港', en: 'AIR', cls: 'type-air' },
  city: { zh: '都市', ja: '都市', en: 'CITY', cls: 'type-city' },
};

const MODE_OPTIONS = [
  { key: 'shinkansen', zh: '新幹線', ja: '新幹線', en: 'Shinkansen' },
  { key: 'nozomi', zh: 'のぞみ/みずほ', ja: 'のぞみ/みずほ', en: 'Nozomi/Mizuho' },
  { key: 'limitedExpress', zh: '特急列車', ja: '特急列車', en: 'Ltd Express' },
  { key: 'localRail', zh: 'JR/私鐵/地下鐵', ja: 'JR・私鉄・地下鉄', en: 'Rail/Metro' },
  { key: 'lrtCable', zh: '輕軌/市電/單軌/纜車', ja: 'LRT・路面・モノレール', en: 'LRT/Tram/Mono/Cable' },
  { key: 'bus', zh: '高速巴士', ja: '高速バス', en: 'Highway Bus' },
  { key: 'flight', zh: '國內航線', ja: '国内航空', en: 'Domestic Air' },
  { key: 'ferry', zh: '渡輪', ja: 'フェリー', en: 'Ferry' },
  { key: 'drive', zh: '自駕高速', ja: '高速道路(車)', en: 'Drive' },
];

export default function JourneyPlannerDrawer({
  isOpen = true,
  onClose,
  lang = 'zh',
  onSelectRoute,
  onSelectRouteOverlay,
  activeRoute,
  initialOrigin = null,
  initialDest = null,
  allStationsData = null,
  allRailwaysData = null,
  userLocation = null,
  railAlerts = [],
  onSelectRailStation,
  onSelectShinkansenStation,
}) {
  const L = normalizeLang(lang);
  const emitRoute = onSelectRoute || onSelectRouteOverlay;
  const placeIndex = useMemo(() => buildPlaceIndex(allStationsData), [allStationsData]);

  const defaultOrigin = useMemo(
    () => findPlaceFuzzy(placeIndex, ['東京']) || placeIndex[0] || null,
    [placeIndex]
  );
  const defaultDest = useMemo(
    () => findPlaceFuzzy(placeIndex, ['新大阪']) || placeIndex[5] || placeIndex[1] || null,
    [placeIndex]
  );

  // Sync incoming POI seed props cleanly without synchronous setState in useEffect
  const [originSel, setOriginSel] = useState({ seed: initialOrigin, touched: false, val: null });
  const [destSel, setDestSel] = useState({ seed: initialDest, touched: false, val: null });
  const [viaPlace, setViaPlace] = useState(null);
  const [showVia, setShowVia] = useState(false);

  const origin = useMemo(() => {
    if (originSel.seed === initialOrigin && originSel.touched) return originSel.val;
    return resolveSeedPlace(placeIndex, initialOrigin) || defaultOrigin;
  }, [originSel, initialOrigin, defaultOrigin, placeIndex]);

  const dest = useMemo(() => {
    if (destSel.seed === initialDest && destSel.touched) return destSel.val;
    return resolveSeedPlace(placeIndex, initialDest) || defaultDest;
  }, [destSel, initialDest, defaultDest, placeIndex]);

  // Input query overrides while typing; null => display current selected place name
  const [activeField, setActiveField] = useState(null); // 'origin' | 'via' | 'dest' | null
  const [queryOverrides, setQueryOverrides] = useState({ origin: null, via: null, dest: null });

  const [timeMode, setTimeMode] = useState('depart'); // 'depart' | 'arrive' | 'first' | 'last'
  const [nowTs, setNowTs] = useState(() => Date.now());
  const [manualTime, setManualTime] = useState(null);
  const [manualDia, setManualDia] = useState(null);
  useEffect(() => {
    if (!isOpen) return undefined;
    const syncId = setTimeout(() => setNowTs(Date.now()), 0);
    if (manualTime !== null && manualDia !== null) return () => clearTimeout(syncId);
    const id = setInterval(() => setNowTs(Date.now()), 30000);
    return () => {
      clearTimeout(syncId);
      clearInterval(id);
    };
  }, [isOpen, manualTime, manualDia]);
  const liveJst = useMemo(() => getJstNow(new Date(nowTs)), [nowTs]);
  const timeStr = manualTime ?? liveJst.timeStr;
  const diaType = manualDia ?? liveJst.dayType;
  const [sortBy, setSortBy] = useState('fast'); // 'fast' | 'cheap' | 'easy'

  const [showFilters, setShowFilters] = useState(false);
  const [fareType, setFareType] = useState('ic'); // 'ic' | 'cash'
  const [seatType, setSeatType] = useState('reserved'); // 'non_reserved' | 'reserved' | 'green'
  const [jrPass, setJrPass] = useState(false);
  const [walkSpeed, setWalkSpeed] = useState('normal'); // 'fast' | 'normal' | 'slow'
  const [allowModes, setAllowModes] = useState({
    shinkansen: true,
    nozomi: true,
    limitedExpress: true,
    localRail: true,
    lrtCable: true,
    bus: true,
    flight: true,
    ferry: true,
    drive: true,
  });

  const [shiftSteps, setShiftSteps] = useState(0);
  const [expandedRouteId, setExpandedRouteId] = useState(null);
  const [expandedSegStops, setExpandedSegStops] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const [gpsStatus, setGpsStatus] = useState('');

  const [showSavedTab, setShowSavedTab] = useState(false);
  const [savedList, setSavedList] = useState(() => readStorageArray(SAVED_STORAGE_KEY));
  const [historyList, setHistoryList] = useState(() => readStorageArray(HISTORY_STORAGE_KEY));

  const formatPlaceLabel = (p) => pickName(p, L);

  const originText =
    queryOverrides.origin !== null ? queryOverrides.origin : formatPlaceLabel(origin);
  const viaText =
    queryOverrides.via !== null ? queryOverrides.via : formatPlaceLabel(viaPlace);
  const destText =
    queryOverrides.dest !== null ? queryOverrides.dest : formatPlaceLabel(dest);

  const suggestions = useMemo(() => {
    if (!activeField) return [];
    const q = activeField === 'origin' ? originText : activeField === 'via' ? viaText : destText;
    return searchPlaces(placeIndex, q, 14);
  }, [activeField, originText, viaText, destText, placeIndex]);

  const baseDate = useMemo(() => buildJstBaseDate(timeStr), [timeStr]);

  const routes = useMemo(() => {
    if (!isOpen || !origin || !dest) return [];
    return planJapanJourney(origin, dest, {
      via: showVia ? viaPlace : null,
      timeMode,
      baseDate,
      diaType,
      sortBy,
      seatType,
      fareType,
      walkSpeed,
      jrPass,
      allowModes,
      shiftSteps,
      allStationsData,
      allRailwaysData,
      railAlerts,
    });
  }, [
    isOpen,
    origin,
    dest,
    showVia,
    viaPlace,
    timeMode,
    baseDate,
    diaType,
    sortBy,
    seatType,
    fareType,
    walkSpeed,
    jrPass,
    allowModes,
    shiftSteps,
    allStationsData,
    allRailwaysData,
    railAlerts,
  ]);

  if (!isOpen) return null;

  const pushHistory = (orig, dst, via) => {
    if (!orig || !dst) return;
    const entry = {
      id: `${orig.id}__${dst.id}__${via?.id || ''}`,
      origin: { id: orig.id, zh: orig.zh, ja: orig.ja, en: orig.en, lat: orig.lat, lng: orig.lng, stId: orig.stId, osmIdx: orig.osmIdx, type: orig.type, sub: orig.sub },
      dest: { id: dst.id, zh: dst.zh, ja: dst.ja, en: dst.en, lat: dst.lat, lng: dst.lng, stId: dst.stId, osmIdx: dst.osmIdx, type: dst.type, sub: dst.sub },
      via: via ? { id: via.id, zh: via.zh, ja: via.ja, en: via.en, lat: via.lat, lng: via.lng, stId: via.stId, osmIdx: via.osmIdx, type: via.type, sub: via.sub } : null,
      ts: `${getJstNow(new Date()).timeStr} JST`,
    };
    setHistoryList((prev) => {
      const next = [entry, ...prev.filter((x) => x.id !== entry.id)].slice(0, 15);
      writeStorageArray(HISTORY_STORAGE_KEY, next);
      return next;
    });
  };

  const selectPlace = (field, place) => {
    if (field === 'origin') {
      setOriginSel({ seed: initialOrigin, touched: true, val: place });
      setQueryOverrides((prev) => ({ ...prev, origin: null }));
      pushHistory(place, dest, showVia ? viaPlace : null);
    } else if (field === 'via') {
      setViaPlace(place);
      setQueryOverrides((prev) => ({ ...prev, via: null }));
      pushHistory(origin, dest, place);
    } else {
      setDestSel({ seed: initialDest, touched: true, val: place });
      setQueryOverrides((prev) => ({ ...prev, dest: null }));
      pushHistory(origin, place, showVia ? viaPlace : null);
    }
    setActiveField(null);
    setShiftSteps(0);
  };

  const handleSwap = () => {
    const prevO = origin;
    const prevD = dest;
    setOriginSel({ seed: initialOrigin, touched: true, val: prevD });
    setDestSel({ seed: initialDest, touched: true, val: prevO });
    setQueryOverrides({ origin: null, via: queryOverrides.via, dest: null });
    setShiftSteps(0);
    pushHistory(prevD, prevO, showVia ? viaPlace : null);
  };

  const handleUseCurrentLocation = () => {
    const applyCoords = (lat, lng) => {
      const nearest = findNearestPlace(placeIndex, lat, lng);
      const gpsPlace = nearest
        ? {
            ...nearest,
            zh: `現在地附近 (${nearest.zh || pickName(nearest, 'zh')})`,
            ja: `現在地付近 (${nearest.ja || zhToJaText(nearest.zh || '')})`,
            en: `Near ${nearest.en || nearest.zh || 'GPS'}`,
          }
        : {
            id: 'gps_current',
            type: 'city',
            zh: '📍 目前位置',
            ja: '📍 現在地',
            en: '📍 Current Location',
            sub: `${lat.toFixed(3)}, ${lng.toFixed(3)}`,
            lat,
            lng,
          };
      selectPlace('origin', gpsPlace);
      setGpsStatus(
        tr(
          L,
          `已定位：${nearest ? pickName(nearest, L) : '目前座標'}`,
          `現在地を取得：${nearest ? pickName(nearest, L) : '現在地'}`,
          `Located: ${nearest?.en || 'GPS'}`
        )
      );
    };

    if (userLocation?.lat && userLocation?.lng) {
      applyCoords(userLocation.lat, userLocation.lng);
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      setGpsStatus(tr(L, '定位中...', '測位中...', 'Locating...'));
      navigator.geolocation.getCurrentPosition(
        (pos) => applyCoords(pos.coords.latitude, pos.coords.longitude),
        () => setGpsStatus(tr(L, '定位權限未開啟，請手動搜尋車站', '位置情報が許可されていません。駅名で検索してください', 'GPS unavailable')),
        { enableHighAccuracy: false, timeout: 6000 }
      );
    } else {
      setGpsStatus(tr(L, '裝置不支援定位', 'お使いの端末は位置情報に非対応です', 'Geolocation unsupported'));
    }
  };

  const handleApplyPreset = (preset) => {
    const o = findPlaceFuzzy(placeIndex, preset.o);
    const d = findPlaceFuzzy(placeIndex, preset.d);
    if (o) setOriginSel({ seed: initialOrigin, touched: true, val: o });
    if (d) setDestSel({ seed: initialDest, touched: true, val: d });
    setQueryOverrides({ origin: null, via: null, dest: null });
    setShowVia(false);
    setViaPlace(null);
    setActiveField(null);
    setShiftSteps(0);
    if (o && d) pushHistory(o, d, null);
  };

  const handleToggleMode = (key) => {
    setAllowModes((prev) => ({ ...prev, [key]: !prev[key] }));
    setShiftSteps(0);
  };

  const handleToggleSaveRoute = (route) => {
    const pairId = `${origin?.id}__${dest?.id}__${showVia && viaPlace ? viaPlace.id : ''}__${route.id}`;
    const exists = savedList.some((x) => x.pairId === pairId);
    const badgeLabel = pickName({ zh: route.badgeZh || '', ja: route.badgeJa || zhToJaText(route.badgeZh || ''), en: route.badgeEn || route.badgeZh || '' }, L);
    let next;
    if (exists) {
      next = savedList.filter((x) => x.pairId !== pairId);
    } else {
      next = [
        {
          pairId,
          origin: origin ? { id: origin.id, zh: origin.zh, ja: origin.ja, en: origin.en, lat: origin.lat, lng: origin.lng, stId: origin.stId, osmIdx: origin.osmIdx, type: origin.type, sub: origin.sub } : null,
          dest: dest ? { id: dest.id, zh: dest.zh, ja: dest.ja, en: dest.en, lat: dest.lat, lng: dest.lng, stId: dest.stId, osmIdx: dest.osmIdx, type: dest.type, sub: dest.sub } : null,
          via: showVia && viaPlace ? { id: viaPlace.id, zh: viaPlace.zh, ja: viaPlace.ja, en: viaPlace.en, lat: viaPlace.lat, lng: viaPlace.lng, stId: viaPlace.stId, osmIdx: viaPlace.osmIdx, type: viaPlace.type, sub: viaPlace.sub } : null,
          summary: `${route.depTimeStr}→${route.arrTimeStr} · ${badgeLabel} · ¥${route.fareJpy.toLocaleString()}`,
        },
        ...savedList,
      ].slice(0, 20);
    }
    setSavedList(next);
    writeStorageArray(SAVED_STORAGE_KEY, next);
  };

  const handleRestorePair = (entry) => {
    if (entry.origin) setOriginSel({ seed: initialOrigin, touched: true, val: entry.origin });
    if (entry.dest) setDestSel({ seed: initialDest, touched: true, val: entry.dest });
    if (entry.via) {
      setViaPlace(entry.via);
      setShowVia(true);
    } else {
      setViaPlace(null);
      setShowVia(false);
    }
    setQueryOverrides({ origin: null, via: null, dest: null });
    setShowSavedTab(false);
    setShiftSteps(0);
  };

  const handleCopyItinerary = async (route) => {
    const minUnit = tr(L, '分', '分', 'm');
    const titlePrefix = tr(L, '【日本乘換案內】', '【日本乗換案内】', '[Japan Route Planner]');
    const viaTag = showVia && viaPlace
      ? tr(L, ` (經由 ${formatPlaceLabel(viaPlace)})`, ` (${formatPlaceLabel(viaPlace)}経由)`, ` (via ${formatPlaceLabel(viaPlace)})`)
      : '';
    const summaryLine = L === 'ja'
      ? `${route.depTimeStr} 発 → ${route.arrTimeStr} 着｜${formatDuration(route.totalMins, L)}｜¥${route.fareJpy.toLocaleString()}｜乗換 ${route.transfers} 回`
      : L === 'en'
        ? `${route.depTimeStr} Dep → ${route.arrTimeStr} Arr | ${formatDuration(route.totalMins, L)} | ¥${route.fareJpy.toLocaleString()} | ${route.transfers} transfers`
        : `${route.depTimeStr} 出發 → ${route.arrTimeStr} 抵達｜${formatDuration(route.totalMins, L)}｜¥${route.fareJpy.toLocaleString()}｜轉乘 ${route.transfers} 次`;
    const lines = [
      `${titlePrefix}${formatPlaceLabel(origin)} → ${formatPlaceLabel(dest)}${viaTag}`,
      summaryLine,
      ...route.segments.map(
        (s, idx) => {
          const lineLabel = pickName({ zh: s.lineName || s.zh || '', ja: s.lineJa || s.ja || zhToJaText(s.lineName || s.zh || ''), en: s.lineEn || s.en || s.lineName || s.zh || '' }, L);
          const fromLabel = pickName({ zh: s.fromName || '', ja: s.fromJa || zhToJaText(s.fromName || ''), en: s.fromEn || s.fromName || '' }, L);
          const toLabel = pickName({ zh: s.toName || '', ja: s.toJa || zhToJaText(s.toName || ''), en: s.toEn || s.toName || '' }, L);
          return `${idx + 1}. ${s.depTimeStr}-${s.arrTimeStr} [${lineLabel}] ${fromLabel} → ${toLabel} (${s.mins}${minUnit})${s.platformHint ? ` ${s.platformHint}` : ''}`;
        }
      ),
    ];
    try {
      await navigator.clipboard?.writeText(lines.join('\n'));
      setCopiedId(route.id);
      setTimeout(() => setCopiedId((cur) => (cur === route.id ? null : cur)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleStationClick = (stationName, seg) => {
    if (!stationName) return;
    const hit = findPlaceFuzzy(placeIndex, [stationName]);
    if (!hit) return;
    if (hit.type === 'shk' && hit.stId && onSelectShinkansenStation) {
      onSelectShinkansenStation(hit.stId);
    } else if (hit.type === 'osm' && hit.osmIdx != null && allStationsData?.s?.[hit.osmIdx] && onSelectRailStation) {
      const row = allStationsData.s[hit.osmIdx];
      const lineNames = (row[3] || []).map((li) => allStationsData.l[li]).filter(Boolean);
      onSelectRailStation({
        id: `osm_st_${hit.osmIdx}`,
        name: row[0],
        lat: row[1],
        lng: row[2],
        lines: lineNames,
        operator: row[4] || '',
        isShinkansen: Boolean(row[5]),
        en: row[6] || '',
        focusLineName: seg?.lineName || '',
      });
    }
  };

  const isRouteSaved = (routeId) => {
    const pairId = `${origin?.id}__${dest?.id}__${showVia && viaPlace ? viaPlace.id : ''}__${routeId}`;
    return savedList.some((x) => x.pairId === pairId);
  };

  const firstExpandedId = expandedRouteId || activeRoute?.id || routes[0]?.id || null;

  return (
    <aside className="inspector norikae-drawer" aria-label="Japan Norikae Annai Pro">
      <div className="sheet-handle" />
      <div className="inspector-header norikae-header">
        <div className="norikae-hdr-top">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span className="detail-cat-badge" style={{ background: '#0369a1' }}>
                {tr(L, '🧭 日本乘換案內 Pro', '🧭 日本乗換案内 Pro', '🧭 Norikae Annai Pro')}
              </span>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  color: '#0369a1',
                  background: '#e0f2fe',
                  padding: '2px 6px',
                  borderRadius: 4,
                  fontFamily: 'ui-monospace, monospace',
                }}
              >
                {tr(L, `日本時間 ${liveJst.timeStr} JST`, `日本時間 ${liveJst.timeStr} JST`, `JST ${liveJst.timeStr}`)}
              </span>
            </div>
            <h3 className="inspector-title" style={{ marginTop: 4, fontSize: 15 }}>
              {tr(L, '日本鐵路・新幹線・巴士・航空換乘檢索', '日本の鉄道・新幹線・高速バス・航空 乗換検索', 'Japan Multi-Modal Route Planner')}
            </h3>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
            <button
              type="button"
              className={`norikae-hdr-btn ${showSavedTab ? 'active' : ''}`}
              onClick={() => setShowSavedTab((v) => !v)}
              title={tr(L, '收藏與檢索履歷', 'お気に入り・検索履歴', 'Saved & History')}
            >
              ★ {tr(L, '履歷', '履歴', 'Saved')} {savedList.length > 0 ? `(${savedList.length})` : ''}
            </button>
            <button type="button" className="btn btn-sm" onClick={onClose} title={tr(L, '關閉', '閉じる', 'Close')} style={{ padding: '2px 7px' }}>
              ✕
            </button>
          </div>
        </div>
      </div>

      <div className="inspector-body norikae-body">
        {showSavedTab && (
          <div className="norikae-saved-panel">
            <div className="norikae-saved-sec">
              <div className="norikae-sec-title">★ {tr(L, '已收藏路線', '登録済みルート', 'Saved Routes')}</div>
              {savedList.length === 0 ? (
                <div className="norikae-empty-hint">{tr(L, '尚未收藏路線（可於下方結果按 ☆ 收藏）', '保存されたルートはありません（検索結果の ☆ で保存）', 'No saved routes yet.')}</div>
              ) : (
                savedList.map((item) => (
                  <div key={item.pairId} className="norikae-saved-row">
                    <button type="button" className="norikae-saved-pick" onClick={() => handleRestorePair(item)}>
                      <strong>
                        {formatPlaceLabel(item.origin)} → {formatPlaceLabel(item.dest)}
                        {item.via ? tr(L, ` (經 ${formatPlaceLabel(item.via)})`, ` (${formatPlaceLabel(item.via)}経由)`, ` (via ${formatPlaceLabel(item.via)})`) : ''}
                      </strong>
                      <span>{item.summary}</span>
                    </button>
                    <button
                      type="button"
                      className="norikae-saved-del"
                      onClick={() => {
                        const next = savedList.filter((x) => x.pairId !== item.pairId);
                        setSavedList(next);
                        writeStorageArray(SAVED_STORAGE_KEY, next);
                      }}
                    >
                      ✕
                    </button>
                  </div>
                ))
              )}
            </div>
            <div className="norikae-saved-sec">
              <div className="norikae-sec-title">🕘 {tr(L, '最近檢索履歷', '最近の検索履歴', 'Recent Searches')}</div>
              {historyList.length === 0 ? (
                <div className="norikae-empty-hint">{tr(L, '尚無檢索紀錄', '検索履歴はありません', 'No history yet.')}</div>
              ) : (
                historyList.slice(0, 6).map((item) => (
                  <div key={item.id} className="norikae-saved-row">
                    <button type="button" className="norikae-saved-pick" onClick={() => handleRestorePair(item)}>
                      <strong>
                        {formatPlaceLabel(item.origin)} → {formatPlaceLabel(item.dest)}
                        {item.via ? tr(L, ` (經 ${formatPlaceLabel(item.via)})`, ` (${formatPlaceLabel(item.via)}経由)`, ` (via ${formatPlaceLabel(item.via)})`) : ''}
                      </strong>
                      <span>{item.ts}</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Origin / Via / Destination Box */}
        <div className="norikae-od-card">
          <div className="norikae-od-fields">
            <div className="norikae-input-wrap">
              <span className="norikae-dot origin">発</span>
              <input
                type="text"
                className="norikae-input"
                value={originText}
                placeholder={tr(L, '出發車站 / 機場 / 都市...', '出発駅・空港・都市...', 'Origin station / city...')}
                onFocus={() => setActiveField('origin')}
                onChange={(e) => {
                  setActiveField('origin');
                  setQueryOverrides((prev) => ({ ...prev, origin: e.target.value }));
                }}
              />
              {originText && (
                <button
                  type="button"
                  className="norikae-input-clear"
                  onClick={() => {
                    setOriginSel({ seed: initialOrigin, touched: true, val: null });
                    setQueryOverrides((prev) => ({ ...prev, origin: '' }));
                    setActiveField('origin');
                  }}
                >
                  ✕
                </button>
              )}
              <button
                type="button"
                className="norikae-gps-btn"
                onClick={handleUseCurrentLocation}
                title={tr(L, '定位目前位置最近車站', '現在地周辺の最寄り駅を取得', 'Use current location')}
              >
                📍
              </button>
            </div>

            {showVia && (
              <div className="norikae-input-wrap">
                <span className="norikae-dot via">経</span>
                <input
                  type="text"
                  className="norikae-input"
                  value={viaText}
                  placeholder={tr(L, '途經・換乘指定車站...', '経由駅・乗換駅を指定...', 'Via station...')}
                  onFocus={() => setActiveField('via')}
                  onChange={(e) => {
                    setActiveField('via');
                    setQueryOverrides((prev) => ({ ...prev, via: e.target.value }));
                  }}
                />
                <button
                  type="button"
                  className="norikae-input-clear"
                  onClick={() => {
                    setShowVia(false);
                    setViaPlace(null);
                    setQueryOverrides((prev) => ({ ...prev, via: null }));
                    setShiftSteps(0);
                  }}
                >
                  ✕
                </button>
              </div>
            )}

            <div className="norikae-input-wrap">
              <span className="norikae-dot dest">着</span>
              <input
                type="text"
                className="norikae-input"
                value={destText}
                placeholder={tr(L, '到達車站 / 機場 / 都市...', '到着駅・空港・都市...', 'Destination station / city...')}
                onFocus={() => setActiveField('dest')}
                onChange={(e) => {
                  setActiveField('dest');
                  setQueryOverrides((prev) => ({ ...prev, dest: e.target.value }));
                }}
              />
              {destText && (
                <button
                  type="button"
                  className="norikae-input-clear"
                  onClick={() => {
                    setDestSel({ seed: initialDest, touched: true, val: null });
                    setQueryOverrides((prev) => ({ ...prev, dest: '' }));
                    setActiveField('dest');
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          <div className="norikae-od-side">
            <button
              type="button"
              className="norikae-swap-btn"
              onClick={handleSwap}
              title={tr(L, '對調出發與到達地', '出発地と目的地を入替', 'Swap Origin & Destination')}
            >
              ⇅
            </button>
            {!showVia && (
              <button
                type="button"
                className="norikae-via-add-btn"
                onClick={() => {
                  setShowVia(true);
                  setActiveField('via');
                }}
              >
                ＋経由
              </button>
            )}
          </div>
        </div>

        {gpsStatus && <div className="norikae-gps-note">{gpsStatus}</div>}

        {/* Autocomplete Dropdown */}
        {activeField && suggestions.length > 0 && (
          <div className="norikae-suggest-box">
            <div className="norikae-suggest-head">
              <span>
                {activeField === 'origin'
                  ? tr(L, '選擇出發地', '出発地を選択', 'Pick Origin')
                  : activeField === 'via'
                  ? tr(L, '選擇經由站', '経由駅を選択', 'Pick Via Station')
                  : tr(L, '選擇目的地', '目的地を選択', 'Pick Destination')}
                {allStationsData?.s?.length
                  ? ` · ${allStationsData.s.length.toLocaleString()}+ ${tr(L, '車站索引', '駅インデックス', 'stations')}`
                  : ''}
              </span>
              <button type="button" onClick={() => setActiveField(null)}>
                {tr(L, '關閉', '閉じる', 'Close')}
              </button>
            </div>
            {suggestions.map((p) => {
              const badge = PLACE_TYPE_BADGE[p.type] || PLACE_TYPE_BADGE.osm;
              const pPrimary = formatPlaceLabel(p);
              return (
                <button
                  key={p.id}
                  type="button"
                  className="norikae-suggest-row"
                  onClick={() => selectPlace(activeField, p)}
                >
                  <span className={`norikae-type-pill ${badge.cls}`}>{pickName(badge, L)}</span>
                  <span className="norikae-suggest-name">
                    <strong>{pPrimary}</strong>
                    {p.en && L !== 'en' && <small> {p.en}</small>}
                  </span>
                  <span className="norikae-suggest-sub">{p.sub}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Popular Route Chips */}
        <div className="norikae-popular-row">
          {POPULAR_PRESETS.map((pr) => (
            <button
              key={pr.labelZh}
              type="button"
              className="norikae-popular-chip"
              onClick={() => handleApplyPreset(pr)}
            >
              {L === 'ja' ? pr.labelJa : L === 'en' ? pr.labelEn : pr.labelZh}
            </button>
          ))}
        </div>

        {/* Time Mode + Dia Row */}
        <div className="norikae-time-bar">
          <div className="norikae-time-modes">
            {[
              { id: 'depart', zh: '出發', ja: '出発', en: 'Dep' },
              { id: 'arrive', zh: '到着', ja: '到着', en: 'Arr' },
              { id: 'first', zh: '始發', ja: '始発', en: 'First' },
              { id: 'last', zh: '終電', ja: '終電', en: 'Last' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                className={`norikae-tmode-btn ${timeMode === m.id ? 'active' : ''}`}
                onClick={() => {
                  setTimeMode(m.id);
                  setShiftSteps(0);
                }}
              >
                {pickName(m, L)}
              </button>
            ))}
          </div>
          <div className="norikae-time-inputs">
            <input
              type="time"
              className="norikae-time-input"
              value={timeStr}
              title={tr(L, '指定時間（日本時間 JST）', '時刻を指定（日本時間 JST）', 'Time in Japan Standard Time (JST)')}
              disabled={timeMode === 'first' || timeMode === 'last'}
              onChange={(e) => {
                if (e.target.value) {
                  setManualTime(e.target.value);
                  setShiftSteps(0);
                }
              }}
            />
            <span style={{ fontSize: 10, fontWeight: 700, color: '#0369a1', fontFamily: 'ui-monospace, monospace' }}>JST</span>
            <button
              type="button"
              className="norikae-now-btn"
              onClick={() => {
                setNowTs(Date.now());
                setManualTime(null);
                setManualDia(null);
                setTimeMode('depart');
                setShiftSteps(0);
              }}
              title={tr(L, '重設為日本現在時間 (JST)', '日本の現在時刻 (JST) に戻す', 'Reset to JST Now')}
            >
              {tr(L, '現在', '現在', 'Now')}
            </button>
            <button
              type="button"
              className={`norikae-dia-btn ${diaType === 'weekend' ? 'weekend' : ''}`}
              onClick={() => {
                setManualDia(diaType === 'weekday' ? 'weekend' : 'weekday');
                setShiftSteps(0);
              }}
            >
              {diaType === 'weekend' ? tr(L, '休日', '土休日', 'Wknd') : tr(L, '平日', '平日', 'Wkdy')}
            </button>
          </div>
        </div>

        {/* Collapsible Detailed Conditions */}
        <div className="norikae-filter-bar">
          <button
            type="button"
            className={`norikae-filter-toggle ${showFilters ? 'open' : ''}`}
            onClick={() => setShowFilters((v) => !v)}
          >
            <span>
              ⚙️ {tr(L, '詳細條件', '詳細条件', 'Options')} · {fareType === 'ic' ? tr(L, 'IC卡', 'ICカード', 'IC Card') : tr(L, '切符', 'きっぷ', 'Ticket')} ·{' '}
              {seatType === 'green' ? tr(L, 'Green車', 'グリーン車', 'Green') : seatType === 'reserved' ? tr(L, '指定席', '指定席', 'Reserved') : tr(L, '自由席', '自由席', 'Non-Res')}
              {jrPass ? ' · JR Pass' : ''}
            </span>
            <span>{showFilters ? '▴' : '▾'}</span>
          </button>

          {showFilters && (
            <div className="norikae-filter-body">
              <div className="norikae-opt-row">
                <label>{tr(L, '車資優先', '運賃種別', 'Fare')}</label>
                <div className="norikae-pill-group">
                  <button type="button" className={fareType === 'ic' ? 'active' : ''} onClick={() => setFareType('ic')}>
                    IC (Suica/PASMO)
                  </button>
                  <button type="button" className={fareType === 'cash' ? 'active' : ''} onClick={() => setFareType('cash')}>
                    {tr(L, '現金/切符', 'きっぷ・現金', 'Cash')}
                  </button>
                </div>
              </div>

              <div className="norikae-opt-row">
                <label>{tr(L, '席種', '座席種別', 'Seat')}</label>
                <div className="norikae-pill-group">
                  <button type="button" className={seatType === 'non_reserved' ? 'active' : ''} onClick={() => setSeatType('non_reserved')}>
                    {tr(L, '自由席', '自由席', 'Non-Res')}
                  </button>
                  <button type="button" className={seatType === 'reserved' ? 'active' : ''} onClick={() => setSeatType('reserved')}>
                    {tr(L, '指定席', '指定席', 'Reserved')}
                  </button>
                  <button type="button" className={seatType === 'green' ? 'active' : ''} onClick={() => setSeatType('green')}>
                    {tr(L, 'Green', 'グリーン車', 'Green')}
                  </button>
                </div>
              </div>

              <div className="norikae-opt-row">
                <label>{tr(L, '步速 / 周遊券', '徒歩速度・パス', 'Walk & Pass')}</label>
                <div className="norikae-pill-group">
                  {[
                    { id: 'fast', zh: '步速快', ja: '急いで', en: 'fast' },
                    { id: 'normal', zh: '步速通常', ja: '少し急いで', en: 'normal' },
                    { id: 'slow', zh: '步速慢', ja: 'ゆっくり', en: 'slow' },
                  ].map((w) => (
                    <button key={w.id} type="button" className={walkSpeed === w.id ? 'active' : ''} onClick={() => setWalkSpeed(w.id)}>
                      {pickName(w, L)}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`pass-btn ${jrPass ? 'active' : ''}`}
                    onClick={() => setJrPass((v) => !v)}
                  >
                    🎫 JR Pass
                  </button>
                </div>
              </div>

              <div className="norikae-opt-row" style={{ alignItems: 'flex-start' }}>
                <label style={{ paddingTop: 4 }}>{tr(L, '利用手段', '利用手段', 'Modes')}</label>
                <div className="norikae-mode-checks">
                  {MODE_OPTIONS.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      className={`norikae-mode-tag ${allowModes[m.key] ? 'on' : ''}`}
                      onClick={() => handleToggleMode(m.key)}
                    >
                      {allowModes[m.key] ? '✓ ' : ''}{pickName(m, L)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sort Tabs (早 / 安 / 楽) + Train Shift (- / +) */}
        <div className="norikae-rank-bar">
          <div className="norikae-rank-tabs">
            {[
              { id: 'fast', tag: '早', zh: '最快', ja: '早い', en: 'Fast' },
              { id: 'cheap', tag: '安', zh: '最省', ja: '安い', en: 'Cheap' },
              { id: 'easy', tag: '楽', zh: '少轉乘', ja: '楽', en: 'Easy' },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                className={`norikae-rank-btn ${sortBy === s.id ? 'active' : ''}`}
                onClick={() => setSortBy(s.id)}
              >
                <span className={`norikae-tag-badge ${s.id}`}>{s.tag}</span>
                <span>{pickName(s, L)}</span>
              </button>
            ))}
          </div>
          <div className="norikae-shift-btns">
            <button
              type="button"
              onClick={() => setShiftSteps((s) => s - 1)}
              title={tr(L, '前一班次', '前の列車・便', 'Earlier train')}
            >
              ◀ {tr(L, '前一本', '一本前', 'Prev')}
            </button>
            {shiftSteps !== 0 && (
              <button
                type="button"
                className="reset"
                onClick={() => setShiftSteps(0)}
                title={tr(L, '回到基準時間', '指定時刻に戻る', 'Reset')}
              >
                {shiftSteps > 0 ? `+${shiftSteps}` : shiftSteps}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShiftSteps((s) => s + 1)}
              title={tr(L, '後一班次', '次の列車・便', 'Later train')}
            >
              {tr(L, '後一本', '一本後', 'Next')} ▶
            </button>
          </div>
        </div>

        {!allStationsData && (
          <div className="norikae-loading-hint">
            ⏳ {tr(L, '正在背景載入全國 9,500+ 鐵路站圖路徑引擎...', '全国 9,500+ 駅鉄道ネットワークを読込中...', 'Loading 9,500+ rail graph in background...')}
          </div>
        )}

        {/* Route Result Cards */}
        <div className="journey-results">
          {routes.length === 0 ? (
            <div className="norikae-empty-box">
              {tr(
                L,
                '目前條件下沒有符合的方案，請嘗試放寬交通工具條件或改用主要車站。',
                '指定条件に一致する経路が見つかりません。利用手段の条件を緩めるか主要駅を指定してください。',
                'No routes found with current filters. Try enabling more modes.'
              )}
            </div>
          ) : (
            routes.map((r) => {
              const isSelected = activeRoute?.id === r.id;
              const isExpanded = firstExpandedId === r.id;
              const saved = isRouteSaved(r.id);

              return (
                <div
                  key={r.id}
                  className={`journey-card norikae-route-card ${isSelected ? 'active' : ''}`}
                  style={{ '--card-accent': r.color }}
                >
                  {/* Summary Header */}
                  <div
                    className="norikae-card-head"
                    onClick={() => setExpandedRouteId(r.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setExpandedRouteId(r.id);
                    }}
                  >
                    <div className="norikae-card-top">
                      <div className="norikae-tags">
                        {r.isFastest && <span className="norikae-tag-badge fast">早</span>}
                        {r.isCheapest && <span className="norikae-tag-badge cheap">安</span>}
                        {r.isEasiest && <span className="norikae-tag-badge easy">楽</span>}
                        <span className="journey-mode-badge" style={{ background: r.color }}>
                          {pickName({ zh: r.badgeZh || '', ja: r.badgeJa || zhToJaText(r.badgeZh || ''), en: r.badgeEn || r.badgeZh || '' }, L)}
                        </span>
                      </div>
                      <span className="norikae-dia-pill">
                        {tr(L, r.diaLabelZh, r.diaLabelJa || r.diaLabelZh, r.diaLabelEn || (diaType === 'weekend' ? 'Weekend' : 'Weekday'))}
                      </span>
                    </div>

                    <div className="norikae-time-hero">
                      <div className="norikae-clock-range">
                        <strong>{r.depTimeStr}</strong>
                        <span className="norikae-arrow">→</span>
                        <strong>{r.arrTimeStr}</strong>
                        <span className="norikae-dur">({formatDuration(r.totalMins, L)})</span>
                      </div>
                      <div className="norikae-fare-main">
                        <strong>¥{r.fareJpy.toLocaleString()}</strong>
                      </div>
                    </div>

                    <div className="norikae-meta-row">
                      <span>
                        {r.transfers === 0
                          ? tr(L, '🔄 直達免轉乘', '🔄 直通・乗換なし', 'Direct')
                          : tr(L, `🔄 轉乘 ${r.transfers} 次`, `🔄 乗換 ${r.transfers} 回`, `${r.transfers} transfer(s)`)}
                      </span>
                      <span>📏 {r.distanceKm} km</span>
                      {r.expressFareJpy > 0 && (
                        <span>
                          {tr(
                            L,
                            `運賃¥${(r.baseFareJpy || 0).toLocaleString()} + 特急¥${r.expressFareJpy.toLocaleString()}`,
                            `運賃¥${(r.baseFareJpy || 0).toLocaleString()} + 特急¥${r.expressFareJpy.toLocaleString()}`,
                            `Base ¥${(r.baseFareJpy || 0).toLocaleString()} + Exp ¥${r.expressFareJpy.toLocaleString()}`
                          )}
                        </span>
                      )}
                    </div>

                    <div className="journey-note">
                      {L === 'ja' ? (r.noteJa || zhToJaText(r.noteZh || '')) : L === 'en' ? (r.noteEn || r.noteZh) : r.noteZh}
                      <span className="norikae-expand-hint">{isExpanded ? ' ▴' : ' ▾'}</span>
                    </div>
                  </div>

                  {/* Active Service Alerts on any segment */}
                  {r.alerts?.length > 0 && (
                    <div className="norikae-alert-banner">
                      ⚠️ {tr(L, '運行情報：', '運行情報：', 'Alert: ')}
                      {r.alerts.slice(0, 2).map((a) => `${a.railwayName || ''} ${a.status || ''}`).join(' / ')}
                    </div>
                  )}

                  {/* Vertical Colored Transfer Timeline */}
                  {isExpanded && (
                    <div className="norikae-timeline">
                      {r.segments.map((seg, idx) => {
                        const stopKey = `${r.id}_${idx}`;
                        const showStops = Boolean(expandedSegStops[stopKey]);
                        const stopCount = seg.stops || (seg.stopNames?.length ? Math.max(0, seg.stopNames.length - 2) : 0);
                        const fromText = pickName(
                          { zh: seg.fromName || '', ja: seg.fromJa || zhToJaText(seg.fromName || ''), en: seg.fromEn || seg.fromName || '' },
                          L
                        ) || (idx === 0 ? formatPlaceLabel(origin) : tr(L, '轉乘站', '乗換駅', 'Transfer'));
                        const toText = pickName(
                          { zh: seg.toName || '', ja: seg.toJa || zhToJaText(seg.toName || ''), en: seg.toEn || seg.toName || '' },
                          L
                        ) || (idx === r.segments.length - 1 ? formatPlaceLabel(dest) : tr(L, '轉乘站', '乗換駅', 'Transfer'));
                        const lineText = pickName(
                          { zh: seg.lineName || seg.zh || '', ja: seg.lineJa || seg.ja || zhToJaText(seg.lineName || seg.zh || ''), en: seg.lineEn || seg.en || seg.lineName || seg.zh || '' },
                          L
                        );

                        return (
                          <div key={stopKey} className="norikae-leg">
                            {/* Departure node */}
                            <div className="norikae-leg-node">
                              <span className="norikae-leg-time">{seg.depTimeStr}</span>
                              <span className="norikae-leg-dot" style={{ borderColor: seg.color }} />
                              <button
                                type="button"
                                className="norikae-stn-link"
                                onClick={() => handleStationClick(seg.fromName || (idx === 0 ? origin?.zh : ''), seg)}
                              >
                                {fromText}
                              </button>
                              {seg.platformHint && (
                                <span className="norikae-plat-tag">{seg.platformHint}</span>
                              )}
                            </div>

                            {/* Line Bar & Segment Info */}
                            <div className="norikae-leg-span" style={{ borderLeftColor: seg.color }}>
                              <div className="norikae-leg-line-row">
                                <span
                                  className="norikae-line-pill"
                                  style={{ background: seg.color, color: seg.textColor || '#ffffff' }}
                                >
                                  {lineText}
                                </span>
                                {seg.trainLabel && <span className="norikae-train-no">{seg.trainLabel}</span>}
                                <span className="norikae-leg-dur">{Math.max(1, Math.round(seg.mins || 0))}{tr(L, '分', '分', 'm')}</span>
                                {seg.distKm > 0 && <span className="norikae-leg-km">{Number(seg.distKm).toFixed(1)}km</span>}
                              </div>

                              <div className="norikae-leg-sub">
                                {L === 'ja' ? (seg.ja || zhToJaText(seg.zh || '')) : L === 'en' ? (seg.en || seg.zh) : seg.zh}
                              </div>

                              {seg.carHint && (
                                <div className="norikae-car-hint">🚪 {seg.carHint}</div>
                              )}

                              {(stopCount > 0 || seg.stopNames?.length > 2) && (
                                <div className="norikae-stops-wrap">
                                  <button
                                    type="button"
                                    className="norikae-stops-btn"
                                    onClick={() =>
                                      setExpandedSegStops((prev) => ({
                                        ...prev,
                                        [stopKey]: !prev[stopKey],
                                      }))
                                    }
                                  >
                                    {showStops ? '▾ ' : '▸ '}
                                    {tr(
                                      L,
                                      `途經 ${stopCount || seg.stopNames.length - 2} 站`,
                                      `途中 ${stopCount || seg.stopNames.length - 2} 駅停車`,
                                      `${stopCount} intermediate stops`
                                    )}
                                  </button>
                                  {showStops && seg.stopNames?.length > 0 && (
                                    <div className="norikae-stops-list">
                                      {seg.stopNames.map((sn, si) => (
                                        <span key={`${sn}_${si}`} className="norikae-stop-chip">
                                          {L === 'ja' ? zhToJaText(sn) : sn}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Arrival node */}
                            <div className="norikae-leg-node arrival">
                              <span className="norikae-leg-time">{seg.arrTimeStr}</span>
                              <span className="norikae-leg-dot end" style={{ borderColor: seg.color, background: seg.color }} />
                              <button
                                type="button"
                                className="norikae-stn-link"
                                onClick={() =>
                                  handleStationClick(
                                    seg.toName || (idx === r.segments.length - 1 ? dest?.zh : ''),
                                    seg
                                  )
                                }
                              >
                                {toText}
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      {r.commuterPass && (
                        <div className="norikae-commuter-box">
                          <span>🎟️ {tr(L, '通勤定期券參考', '通勤定期券（参考）', 'Commuter Pass')}:</span>
                          <span>1{tr(L, '月', 'ヶ月', 'M')} ¥{r.commuterPass.m1.toLocaleString()}</span>
                          <span>3{tr(L, '月', 'ヶ月', 'M')} ¥{r.commuterPass.m3.toLocaleString()}</span>
                          <span>6{tr(L, '月', 'ヶ月', 'M')} ¥{r.commuterPass.m6.toLocaleString()}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="norikae-card-actions">
                    <button
                      type="button"
                      className={`norikae-act-btn primary ${isSelected ? 'active' : ''}`}
                      onClick={() => {
                        pushHistory(origin, dest, showVia ? viaPlace : null);
                        setExpandedRouteId(r.id);
                        emitRoute?.(r);
                      }}
                    >
                      {isSelected
                        ? tr(L, '✓ 地圖已繪製', '✓ 地図に表示中', '✓ Shown on Map')
                        : tr(L, '🗺️ 地圖繪製路線', '🗺️ 地図にルート表示', '🗺️ Show on Map')}
                    </button>
                    <button
                      type="button"
                      className="norikae-act-btn"
                      onClick={() => handleCopyItinerary(r)}
                    >
                      {copiedId === r.id ? tr(L, '✓ 已複製', '✓ コピー済', '✓ Copied') : tr(L, '📋 複製', '📋 コピー', '📋 Copy')}
                    </button>
                    <button
                      type="button"
                      className={`norikae-act-btn ${saved ? 'saved' : ''}`}
                      onClick={() => handleToggleSaveRoute(r)}
                    >
                      {saved ? '★' : '☆'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {activeRoute && (
          <button type="button" className="journey-clear-btn" onClick={() => emitRoute?.(null)}>
            {tr(L, '✕ 清除地圖路線覆蓋', '✕ 地図ルート表示をクリア', '✕ Clear Active Map Route')}
          </button>
        )}
      </div>
    </aside>
  );
}

function findNearestPlace(placeIndex, lat, lng) {
  let best = null;
  let bestD = Infinity;
  for (let i = 0; i < placeIndex.length; i++) {
    const p = placeIndex[i];
    if (p.type === 'airport') continue;
    const d = Math.hypot(p.lat - lat, p.lng - lng);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}
