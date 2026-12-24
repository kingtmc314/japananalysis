// Unified Japan Travel Check-in Hub (Full parity with kingtmc314/japan-castle-checkin)
// Features: 34 Modules across 6 Categories, 100 Famous Castles 5-tier breakdown,
// Virtualized browsing (@tanstack/react-virtual), Area Explorer, GPS Driving Nearby,
// Rail Footprint & Rides, 47-Prefecture Conquest SVG Map, Chart.js Stats, Achievements,
// IndexedDB Photo Wall, Official Race Dates, Volcano JMA Safety Gate & Photography Guide.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip as ChartTooltip,
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronRight,
  Download,
  ExternalLink,
  FileDown,
  Globe2,
  Heart,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Navigation,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Star,
  TrainFront,
  Trash2,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { JP_MAJOR_CITIES, JP_PREFECTURES } from '../data/jpData';
import { ALL_SHINKANSEN_LINES, SHINKANSEN_STATION_LIST } from '../data/shinkansenData';
import { normalizeLang, pickName, tr } from '../utils/i18n';
import { parseAmenityRow } from '../utils/jpAmenityPopups';
import {
  ALL_CHECKIN_MODULES,
  CASTLE_PRESERVATION_TIERS,
  CHECKIN_CATEGORIES,
  CHECKIN_MODULE_BY_KEY,
  CHECKIN_REGIONS_9,
  PREF_TO_REGION9,
  computeAchievements,
  getHongKongDateKey,
  inferPrefectureFromCoords,
} from '../utils/jpCheckinStore';
import { haversineKm } from '../utils/metrics';
import { loadAllCheckinPhotos } from '../utils/photoDb';
import JapanConquestSvgMap from './JapanConquestSvgMap';
import PhotographyGuide, { getPhotographyContext } from './PhotographyGuide';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, ChartTooltip, Legend);

const SIMULATE_CITIES = [
  JP_MAJOR_CITIES[0],
  JP_MAJOR_CITIES[5],
  JP_MAJOR_CITIES[6],
  JP_MAJOR_CITIES[13],
  JP_MAJOR_CITIES[22],
  JP_MAJOR_CITIES[26],
  JP_MAJOR_CITIES[10],
  JP_MAJOR_CITIES[16],
].filter(Boolean);

const HUB_SUBTABS = [
  { id: 'overview', icon: Sparkles, zh: '打卡總覽 (34)', ja: 'チェックイン (34)', en: 'Overview (34)' },
  { id: 'castles', icon: Trophy, zh: '100名城', ja: '100名城', en: '100 Castles' },
  { id: 'area', icon: Globe2, zh: '區域探索', ja: 'エリア探索', en: 'Area Explorer' },
  { id: 'driving', icon: LocateFixed, zh: '附近補給GPS', ja: '近く補給GPS', en: 'Driving GPS' },
  { id: 'rail', icon: TrainFront, zh: '鐵路足跡', ja: '鉄道ログ', en: 'Rail Log' },
  { id: 'progress', icon: TrendingUp, zh: '進度與統計', ja: '進捗・統計', en: 'Progress' },
  { id: 'photos', icon: Camera, zh: '照片牆', ja: '写真館', en: 'Photo Wall' },
];

function drivingDirectionsUrl(lat, lng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
}

function getSpotName(spot, L) {
  if (!spot) return '';
  if (L === 'en') return spot.name_en || spot.en || spot.name_zh || spot.zh || '';
  if (L === 'ja') return spot.name_ja || spot.ja || spot.name_zh || spot.zh || '';
  return spot.name_zh || spot.zh || spot.name_ja || spot.ja || '';
}

function getSpotDesc(spot, L) {
  if (!spot) return '';
  if (L === 'en') return spot.description_en || spot.description_zh || '';
  if (L === 'ja') return spot.description_ja || spot.description_zh || '';
  return spot.description_zh || spot.description_ja || '';
}

function getSpotAddr(spot, L) {
  if (!spot) return '';
  if (L === 'en') return spot.address_en || spot.address_ja || spot.address_zh || '';
  if (L === 'ja') return spot.address_ja || spot.address_zh || '';
  return spot.address_zh || spot.address_ja || '';
}

function buildDynamicSpots(modKey, { liveData, amenityData, allStationsData }) {
  if (modKey === 'volcanoes') {
    return (liveData?.volcanoes || []).map((v, idx) => {
      const prefObj = inferPrefectureFromCoords(v.lat, v.lng);
      return {
        id: v.id || `volc_${v.code || idx}`,
        module: 'volcanoes',
        number: idx + 1,
        name_zh: v.zh,
        name_ja: v.zh,
        name_en: v.en || v.zh,
        prefecture: prefObj.name_ja,
        region: PREF_TO_REGION9[prefObj.name_ja] || '',
        lat: v.lat,
        lng: v.lng,
        description_zh: `氣象廳警戒級別 Lv.${v.alertLevel} · ${v.statusName || '活火山留意'}`,
        description_ja: `気象庁 噴火警戒レベル${v.alertLevel} · ${v.statusName || '活火山であることに留意'}`,
        description_en: `JMA Alert Level ${v.alertLevel} · ${v.statusName || 'Active Volcano'}`,
        alertLevel: v.alertLevel || 1,
        statusName: v.statusName || '',
        reportDatetime: v.reportDatetime || null,
        official: true,
        website: `https://www.data.jma.go.jp/vois/data/tokyo/STOCK/activity_info/${v.code}.html`,
      };
    });
  }
  if (modKey === 'railway_stations') {
    const osm = allStationsData?.stations || [];
    if (osm.length > 0) {
      return osm.map((st, idx) => {
        const prefObj = inferPrefectureFromCoords(st.lat, st.lng);
        return {
          id: `st_${st.id}`,
          module: 'railway_stations',
          number: idx + 1,
          name_zh: `${st.n}駅`,
          name_ja: `${st.n}駅`,
          name_en: st.en ? `${st.en} Sta.` : `${st.n} Sta.`,
          prefecture: prefObj.name_ja,
          region: PREF_TO_REGION9[prefObj.name_ja] || '',
          lat: st.lat,
          lng: st.lng,
          description_zh: (st.lines || []).join(' · '),
          description_ja: (st.lines || []).join(' · '),
          description_en: (st.lines || []).join(' · '),
          rawStation: st,
          official: true,
        };
      });
    }
    return SHINKANSEN_STATION_LIST.map((st, idx) => ({
      id: `shk_${st.id}`,
      module: 'railway_stations',
      number: idx + 1,
      name_zh: `${st.zh}駅`,
      name_ja: `${st.zh}駅`,
      name_en: `${st.en} Sta.`,
      prefecture: JP_PREFECTURES.find((p) => p.id === st.prefId)?.name_ja || '東京都',
      region: PREF_TO_REGION9[JP_PREFECTURES.find((p) => p.id === st.prefId)?.name_ja || '東京都'] || '',
      lat: st.lat,
      lng: st.lng,
      description_zh: (st.lines || []).join(' · '),
      description_ja: (st.lines || []).join(' · '),
      description_en: (st.lines || []).join(' · '),
      shinkansenId: st.id,
      official: true,
    }));
  }
  const amenKey = modKey === 'ev_charging' ? 'ev_chargers' : modKey;
  const ds = amenityData?.[amenKey];
  if (ds?.s?.length) {
    return ds.s.map((row, idx) => {
      const poi = parseAmenityRow(amenKey, row, ds, idx);
      if (!poi) return null;
      const prefObj = inferPrefectureFromCoords(poi.lat, poi.lng);
      return {
        id: `${modKey}_${idx}`,
        module: modKey,
        number: idx + 1,
        name_zh: poi.zh,
        name_ja: poi.ja || poi.zh,
        name_en: poi.en || poi.zh,
        prefecture: prefObj.name_ja,
        region: PREF_TO_REGION9[prefObj.name_ja] || '',
        lat: poi.lat,
        lng: poi.lng,
        description_zh: [poi.brand, poi.operator, poi.noteZh].filter(Boolean).join(' · '),
        description_ja: [poi.brand, poi.operator, poi.noteJa || poi.noteZh].filter(Boolean).join(' · '),
        description_en: [poi.brand, poi.operator, poi.noteEn || poi.noteZh].filter(Boolean).join(' · '),
        opening_hours: poi.is24h ? '24/7' : poi.hours || null,
        is24h: Boolean(poi.is24h),
        selfService: Boolean(poi.selfService),
        hasDiesel: Boolean(poi.hasDiesel),
        brand: poi.brand || '',
        connectors: poi.connectors || [],
        official: modKey === 'michi_no_eki',
      };
    }).filter(Boolean);
  }
  return [];
}

function RaceDateBadge({ extra, lang }) {
  const L = normalizeLang(lang);
  const d = extra || {};
  const status = d.race_date_status || 'source_required';
  const dateStr = d.race_date_civil_date || null;
  const endStr = d.race_date_end_date || null;
  const sourceUrl = d.race_date_source_url || null;
  const isUp = status === 'upcoming';
  return (
    <div className={`ck-race-panel ${isUp ? 'upcoming' : 'pending'}`}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 11.5 }}>
        <Calendar size={13} />
        <span>
          {status === 'upcoming'
            ? tr(L, '官方已核實・即將舉行', '公式確認済み・開催予定', 'Verified · Upcoming')
            : status === 'confirmed_past'
            ? tr(L, '已核實・上屆已結束（下屆待公布）', '確認済み・前回終了（次回未発表）', 'Verified · Previous Edition Ended')
            : tr(L, '日期尚待官方網站核實', '日程は公式サイト要確認', 'Date requires official verification')}
        </span>
      </div>
      {dateStr && (
        <div className="num" style={{ fontSize: 12.5, fontWeight: 800, marginTop: 3 }}>
          📅 {dateStr}
          {endStr ? ` – ${endStr}` : ''} (JST)
        </div>
      )}
      {sourceUrl && (
        <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="ck-race-link">
          {tr(L, '查看賽事官方來源', '公式大会ページを確認', 'Official Race Source')} <ExternalLink size={11} />
        </a>
      )}
    </div>
  );
}

function NearestStationsMini({ lat, lng, stationsPool, lang, onSelectStation }) {
  const L = normalizeLang(lang);
  const [open, setOpen] = useState(false);

  const nearest = useMemo(() => {
    if (!open || !Number.isFinite(lat) || !Number.isFinite(lng) || !stationsPool?.length) return [];
    const scored = [];
    for (let i = 0; i < stationsPool.length; i++) {
      const s = stationsPool[i];
      if (Math.abs(s.lat - lat) > 0.35 || Math.abs(s.lng - lng) > 0.4) continue;
      const distKm = haversineKm([lat, lng], [s.lat, s.lng]);
      scored.push({ s, distKm });
    }
    scored.sort((a, b) => a.distKm - b.distKm);
    return scored.slice(0, 3);
  }, [open, lat, lng, stationsPool]);

  return (
    <div style={{ marginTop: 6 }}>
      <button
        type="button"
        className="ck-mini-link-btn"
        onClick={() => setOpen((v) => !v)}
      >
        <TrainFront size={12} />
        {open
          ? tr(L, '收合最近鐵路車站', '最寄り駅を閉じる', 'Hide Nearest Stations')
          : tr(L, '查看最近 3 座鐵路車站與步行時間', '最寄り鉄道駅（徒歩目安）を表示', 'Show 3 Nearest Rail Stations')}
      </button>
      {open && (
        <div className="ck-nearby-st-list">
          {nearest.length === 0 ? (
            <span style={{ fontSize: 11, color: '#64748b' }}>
              {tr(L, '35 公里內無鐵路車站紀錄', '35km以内に登録駅なし', 'No stations within 35 km')}
            </span>
          ) : (
            nearest.map(({ s, distKm }) => {
              const walkMin = Math.max(1, Math.round((distKm * 1.25 * 1000) / 80));
              return (
                <button
                  key={s.id}
                  type="button"
                  className="ck-nearby-st-chip"
                  onClick={() => onSelectStation?.(s)}
                >
                  <span>🚉 {L === 'en' ? s.en || s.n || s.zh : s.n || s.zh}{L === 'en' ? '' : '駅'}</span>
                  <span className="num" style={{ color: '#4338ca' }}>
                    {distKm < 1 ? `${Math.round(distKm * 1000)}m` : `${distKm.toFixed(1)}km`} · 🚶{walkMin}m
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

export default function CheckinHubView({
  lang,
  subTab = 'overview',
  setSubTab,
  activeModule = null,
  setActiveModule,
  checkinCatalog,
  loadingCatalog,
  visits = [],
  railTravel = { rides: [], favorites: [] },
  prefGeoJson,
  liveData,
  amenityData,
  allRailwaysData,
  allStationsData,
  onEnsureAmenityLoaded,
  onEnsureAllRailLoaded,
  onOpenCheckinModal,
  onDeleteVisit,
  onOpenExportModal,
  onOpenRideModal,
  onDeleteRide,
  onToggleFavoriteLine,
  onFlyToSpotOnMap,
  onSelectRailStationOnMap,
  onSelectShinkansenStationOnMap,
  onFocusRailLineOnMap,
  onBackToMap,
}) {
  const L = normalizeLang(lang);

  // Local filter states for module browser & castles
  const [searchQ, setSearchQ] = useState('');
  const [regionFilter, setRegionFilter] = useState('all');
  const [visitedFilter, setVisitedFilter] = useState('all'); // 'all' | 'visited' | 'unvisited'
  const [castleStatusFilter, setCastleStatusFilter] = useState('all');
  const [drivingServiceFilter, setDrivingServiceFilter] = useState('all'); // 'all' | 'hours24' | 'self' | 'diesel'
  const [volcanoFilter, setVolcanoFilter] = useState('all'); // 'all' | 'lv1' | 'lv2plus' | 'recent7' | 'recent30'

  // Area Explorer states
  const [areaQuery, setAreaQuery] = useState('');
  const [areaRegion, setAreaRegion] = useState('all');
  const [areaPref, setAreaPref] = useState('all');
  const [areaCat, setAreaCat] = useState('all');
  const [areaMod, setAreaMod] = useState('all');

  // Driving GPS Nearby states
  const [gpsPos, setGpsPos] = useState(null); // { lat, lng, accuracy, label, simulated, ts }
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState(null);
  const [gpsType, setGpsType] = useState('all'); // 'all' | 'michi_no_eki' | 'fuel_stations' | 'ev_charging'
  const [gpsRadius, setGpsRadius] = useState(25);

  // Rail Log search
  const [railQuery, setRailQuery] = useState('');

  // Photo Wall states
  const [photoMap, setPhotoMap] = useState({});
  const [photoModFilter, setPhotoModFilter] = useState('all');
  const [lightboxItem, setLightboxItem] = useState(null);

  // Trigger lazy data loads when needed
  useEffect(() => {
    const modToLoad = subTab === 'castles' ? 'castles' : activeModule;
    if (modToLoad === 'michi_no_eki') onEnsureAmenityLoaded?.('michi_no_eki');
    if (modToLoad === 'fuel_stations') onEnsureAmenityLoaded?.('fuel_stations');
    if (modToLoad === 'ev_charging') onEnsureAmenityLoaded?.('ev_chargers');
    if (modToLoad === 'railway_stations' || subTab === 'rail' || subTab === 'castles' || Boolean(activeModule)) {
      onEnsureAllRailLoaded?.();
    }
    if (subTab === 'driving') {
      onEnsureAmenityLoaded?.('michi_no_eki');
      onEnsureAmenityLoaded?.('fuel_stations');
      onEnsureAmenityLoaded?.('ev_chargers');
    }
    if (subTab === 'photos') {
      loadAllCheckinPhotos().then(setPhotoMap);
    }
  }, [subTab, activeModule, onEnsureAmenityLoaded, onEnsureAllRailLoaded, visits.length]);

  // Index visits by `${module}:${spotId}`
  const visitsByKey = useMemo(() => {
    const map = {};
    for (const v of visits) {
      const k = `${v.module}:${v.spotId}`;
      if (!map[k]) map[k] = [];
      map[k].push(v);
    }
    return map;
  }, [visits]);

  const visitCountsByModule = useMemo(() => {
    const sets = {};
    for (const v of visits) {
      if (!sets[v.module]) sets[v.module] = new Set();
      sets[v.module].add(v.spotId);
    }
    return Object.fromEntries(Object.entries(sets).map(([k, s]) => [k, s.size]));
  }, [visits]);

  const moduleCounts = useMemo(() => {
    const out = {};
    if (checkinCatalog?.modules) {
      for (const [k, arr] of Object.entries(checkinCatalog.modules)) out[k] = arr.length;
    }
    out.volcanoes = liveData?.volcanoes?.length || 117;
    out.railway_stations = allStationsData?.stations?.length || 9257;
    out.michi_no_eki = amenityData?.michi_no_eki?.s?.length || 1100;
    out.fuel_stations = amenityData?.fuel_stations?.s?.length || 15000;
    out.ev_charging = amenityData?.ev_chargers?.s?.length || 1000;
    return out;
  }, [checkinCatalog, liveData, allStationsData, amenityData]);

  const totalCatalogSpots = useMemo(
    () => Object.values(moduleCounts).reduce((a, b) => a + b, 0),
    [moduleCounts]
  );
  const totalUniqueVisited = useMemo(
    () => Object.values(visitCountsByModule).reduce((a, b) => a + b, 0),
    [visitCountsByModule]
  );
  const visitedByPref = useMemo(() => {
    const counts = {};
    const seen = new Set();
    for (const v of visits) {
      const uk = `${v.module}:${v.spotId}`;
      if (seen.has(uk)) continue;
      seen.add(uk);
      if (v.prefecture) counts[v.prefecture] = (counts[v.prefecture] || 0) + 1;
    }
    return counts;
  }, [visits]);
  const visitedPrefCount = Object.keys(visitedByPref).length;
  const totalRailKm = useMemo(
    () => (railTravel?.rides || []).reduce((acc, r) => acc + (Number(r.distanceKm) || 0), 0),
    [railTravel]
  );

  // Active module spots list (for both /castles tab and any selected module in overview)
  const effectiveModuleKey = subTab === 'castles' ? 'castles' : activeModule;
  const activeModuleMeta = effectiveModuleKey ? CHECKIN_MODULE_BY_KEY[effectiveModuleKey] : null;

  const rawModuleSpots = useMemo(() => {
    if (!effectiveModuleKey) return [];
    if (activeModuleMeta?.dynamicSource) {
      return buildDynamicSpots(effectiveModuleKey, { liveData, amenityData, allStationsData });
    }
    return checkinCatalog?.modules?.[effectiveModuleKey] || [];
  }, [effectiveModuleKey, activeModuleMeta, checkinCatalog, liveData, amenityData, allStationsData]);

  const filteredModuleSpots = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    const nowMs = Date.now();
    return rawModuleSpots.filter((sp) => {
      if (regionFilter !== 'all' && sp.region !== regionFilter) return false;
      const isVis = Boolean(visitsByKey[`${sp.module}:${sp.id}`]?.length);
      if (visitedFilter === 'visited' && !isVis) return false;
      if (visitedFilter === 'unvisited' && isVis) return false;
      if (effectiveModuleKey === 'castles' && castleStatusFilter !== 'all' && sp.preservation_key !== castleStatusFilter) return false;
      if (activeModuleMeta?.isDriving) {
        if (drivingServiceFilter === 'hours24' && !sp.is24h) return false;
        if (drivingServiceFilter === 'self' && !sp.selfService) return false;
        if (drivingServiceFilter === 'diesel' && !sp.hasDiesel) return false;
      }
      if (effectiveModuleKey === 'volcanoes') {
        if (volcanoFilter === 'lv1' && (sp.alertLevel || 1) >= 2) return false;
        if (volcanoFilter === 'lv2plus' && (sp.alertLevel || 1) < 2) return false;
        if (volcanoFilter === 'recent7' || volcanoFilter === 'recent30') {
          if (!sp.reportDatetime) return false;
          const ageDays = (nowMs - Date.parse(sp.reportDatetime)) / 86400000;
          if (!Number.isFinite(ageDays) || ageDays > (volcanoFilter === 'recent7' ? 7 : 30)) return false;
        }
      }
      if (!q) return true;
      const hay = `${sp.number || ''} ${sp.name_zh || ''} ${sp.name_ja || ''} ${sp.name_en || ''} ${sp.prefecture || ''} ${sp.description_zh || ''} ${sp.brand || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [rawModuleSpots, searchQ, regionFilter, visitedFilter, castleStatusFilter, drivingServiceFilter, volcanoFilter, effectiveModuleKey, activeModuleMeta, visitsByKey]);

  // Virtualizer for module spot list (smooth 60fps across 15,000+ spots!)
  const listParentRef = useRef(null);
  const spotVirtualizer = useVirtualizer({
    count: filteredModuleSpots.length,
    getScrollElement: () => listParentRef.current,
    estimateSize: () => (effectiveModuleKey === 'castles' ? 255 : 210),
    overscan: 6,
  });

  // Castle 5-tier breakdown
  const castleTierStats = useMemo(() => {
    const castles = checkinCatalog?.modules?.castles || [];
    return CASTLE_PRESERVATION_TIERS.map((tier) => {
      const items = castles.filter((c) => c.preservation_key === tier.key);
      const vis = items.filter((c) => Boolean(visitsByKey[`castles:${c.id}`]?.length)).length;
      return { ...tier, total: items.length, visited: vis };
    });
  }, [checkinCatalog, visitsByKey]);

  // Area Explorer cross-module items
  const areaItems = useMemo(() => {
    if (subTab !== 'area' || !checkinCatalog?.modules) return [];
    const q = areaQuery.trim().toLowerCase();
    const out = [];
    const allowedMods =
      areaMod !== 'all'
        ? [areaMod]
        : areaCat !== 'all'
        ? (CHECKIN_CATEGORIES.find((c) => c.key === areaCat)?.modules || []).map((m) => m.key)
        : Object.keys(checkinCatalog.modules);

    for (const mod of allowedMods) {
      const list = checkinCatalog.modules[mod] || [];
      for (const sp of list) {
        if (areaRegion !== 'all' && sp.region !== areaRegion) continue;
        if (areaPref !== 'all' && sp.prefecture !== areaPref) continue;
        if (q) {
          const hay = `${sp.name_zh} ${sp.name_ja} ${sp.name_en} ${sp.prefecture} ${sp.region} ${sp.description_zh || ''}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }
        out.push(sp);
      }
    }
    return out;
  }, [subTab, checkinCatalog, areaQuery, areaRegion, areaPref, areaCat, areaMod]);

  const areaParentRef = useRef(null);
  const areaVirtualizer = useVirtualizer({
    count: areaItems.length,
    getScrollElement: () => areaParentRef.current,
    estimateSize: () => 136,
    overscan: 8,
  });

  // Driving GPS Nearby results
  const nearbyDrivingResults = useMemo(() => {
    if (subTab !== 'driving' || !gpsPos) return [];
    const targetMods = gpsType === 'all' ? ['michi_no_eki', 'fuel_stations', 'ev_charging'] : [gpsType];
    const items = [];
    for (const mod of targetMods) {
      const amenKey = mod === 'ev_charging' ? 'ev_chargers' : mod;
      const ds = amenityData?.[amenKey];
      if (!ds?.s?.length) continue;
      const degLat = gpsRadius / 111;
      const degLng = gpsRadius / (111 * Math.cos((gpsPos.lat * Math.PI) / 180));
      for (let i = 0; i < ds.s.length; i++) {
        const r = ds.s[i];
        const lat = r[0] / 1e5;
        const lng = r[1] / 1e5;
        if (Math.abs(lat - gpsPos.lat) > degLat || Math.abs(lng - gpsPos.lng) > degLng) continue;
        const distKm = haversineKm([gpsPos.lat, gpsPos.lng], [lat, lng]);
        if (distKm > gpsRadius) continue;
        const poi = parseAmenityRow(amenKey, r, ds, i);
        if (!poi) continue;
        items.push({
          id: `${mod}_${i}`,
          module: mod,
          name_zh: poi.zh,
          name_ja: poi.ja || poi.zh,
          name_en: poi.en || poi.zh,
          lat,
          lng,
          distKm,
          brand: poi.brand || '',
          is24h: Boolean(poi.is24h),
          selfService: Boolean(poi.selfService),
          hasDiesel: Boolean(poi.hasDiesel),
          note: poi.noteZh || '',
        });
      }
    }
    items.sort((a, b) => a.distKm - b.distKm);
    return items.slice(0, 120);
  }, [subTab, gpsPos, gpsType, gpsRadius, amenityData]);

  const requestRealGps = () => {
    if (!navigator.geolocation) {
      setGpsError(tr(L, '瀏覽器不支援 GPS 定位，請使用下方模擬城市按鈕。', 'GPS非対応ブラウザです。下の主要都市ボタンをご利用ください。', 'Geolocation unsupported; use city buttons below.'));
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsPos({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 0),
          label: tr(L, '目前 GPS 實時位置', '現在のGPS位置', 'Current GPS Position'),
          simulated: false,
          ts: new Date().toISOString(),
        });
        setGpsLoading(false);
        toast.success(tr(L, 'GPS 定位成功！', 'GPS測位完了！', 'GPS location locked!'));
      },
      (err) => {
        setGpsLoading(false);
        setGpsError(
          err.code === 1
            ? tr(L, '已拒絕定位權限。您可點選下方任一日本城市進行即時距離測試。', '位置情報が拒否されました。下の日本主要都市ボタンでお試しください。', 'Location permission denied. Pick a Japanese city below to explore.')
            : tr(L, '無法取得 GPS 位置，請點選下方城市模擬測試。', 'GPS取得失敗。下の都市ボタンでお試しください。', 'Could not obtain GPS fix. Pick a city below.')
        );
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 }
    );
  };

  // Rail Footprint lines list
  const railLinesFiltered = useMemo(() => {
    const q = railQuery.trim().toLowerCase();
    const all = [
      ...ALL_SHINKANSEN_LINES.map((sh) => ({
        lineKey: `SHK:${sh.code}`,
        name: pickName(sh, L),
        color: sh.color || '#0066cc',
        op: sh.opZh || 'JR',
        isShk: true,
        shk: sh,
      })),
      ...(allRailwaysData?.lines || [])
        .filter((ln) => ln.cat !== 'shinkansen')
        .map((ln) => ({
          lineKey: `OSM:${ln.n}`,
          name: ln.n,
          color: ln.col || '#059669',
          op: ln.op || '',
          isShk: false,
          osmLine: ln,
        })),
    ];
    if (!q) return all.slice(0, 60);
    return all.filter((x) => `${x.name} ${x.op}`.toLowerCase().includes(q)).slice(0, 60);
  }, [allRailwaysData, railQuery, L]);

  // Progress & Stats Charts
  const regionStats = useMemo(() => {
    const totals = {};
    const visSets = {};
    if (checkinCatalog?.modules) {
      for (const [mod, list] of Object.entries(checkinCatalog.modules)) {
        for (const sp of list) {
          if (!sp.region) continue;
          totals[sp.region] = (totals[sp.region] || 0) + 1;
          if (visitsByKey[`${mod}:${sp.id}`]?.length) {
            if (!visSets[sp.region]) visSets[sp.region] = new Set();
            visSets[sp.region].add(`${mod}:${sp.id}`);
          }
        }
      }
    }
    return CHECKIN_REGIONS_9.filter((r) => r.key !== 'all').map((r) => ({
      ...r,
      total: totals[r.key] || 0,
      visited: visSets[r.key]?.size || 0,
    }));
  }, [checkinCatalog, visitsByKey]);

  const timelineStats = useMemo(() => {
    const byMonth = {};
    for (const v of visits) {
      const m = (v.visitedDate || v.createdAt || '').slice(0, 7);
      if (m) byMonth[m] = (byMonth[m] || 0) + 1;
    }
    return Object.entries(byMonth).sort(([a], [b]) => a.localeCompare(b));
  }, [visits]);

  const achievements = useMemo(
    () => computeAchievements(visits, railTravel, checkinCatalog),
    [visits, railTravel, checkinCatalog]
  );

  const exportRegionCsv = () => {
    const rows = [
      [tr(L, '地區', '地域', 'Region'), tr(L, '已打卡', '訪問済', 'Visited'), tr(L, '精選總數', '総数', 'Total'), '%'].join(','),
      ...regionStats.map((r) => [
        tr(L, r.zh, r.ja, r.en),
        r.visited,
        r.total,
        r.total > 0 ? `${Math.round((r.visited / r.total) * 100)}%` : '0%',
      ].join(',')),
    ];
    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jp-pulse-region-stats-${getHongKongDateKey()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    toast.success(tr(L, '地區進度 CSV 已匯出！', '地域進捗CSVを出力しました！', 'Region CSV exported!'));
  };

  // Photo wall items
  const photoWallItems = useMemo(() => {
    return visits
      .filter((v) => photoModFilter === 'all' || v.module === photoModFilter)
      .map((v) => ({
        ...v,
        resolvedPhoto: (v.photoId && photoMap[v.photoId]) || v.imageUrl || null,
      }));
  }, [visits, photoMap, photoModFilter]);

  const stationsPool = allStationsData?.stations?.length ? allStationsData.stations : SHINKANSEN_STATION_LIST;

  const openModule = (modKey) => {
    setSearchQ('');
    setRegionFilter('all');
    setVisitedFilter('all');
    setCastleStatusFilter('all');
    setDrivingServiceFilter('all');
    setVolcanoFilter('all');
    if (modKey === 'castles') {
      setActiveModule(null);
      setSubTab('castles');
    } else {
      setActiveModule(modKey);
      setSubTab('overview');
    }
  };

  const renderSpotCard = (sp) => {
    const modMeta = CHECKIN_MODULE_BY_KEY[sp.module] || { emoji: '📍', zh: sp.module, ja: sp.module, en: sp.module, photoCtx: 'culture' };
    const spotVisits = visitsByKey[`${sp.module}:${sp.id}`] || [];
    const isVisited = spotVisits.length > 0;
    const isVolcanoRestricted = sp.module === 'volcanoes' && (sp.alertLevel || 1) >= 2;
    const title = getSpotName(sp, L);
    const desc = getSpotDesc(sp, L);
    const addr = getSpotAddr(sp, L);

    return (
      <article className={`ck-spot-card ${isVisited ? 'visited' : ''} ${isVolcanoRestricted ? 'volc-warn' : ''}`}>
        <div className="ck-spot-top">
          {sp.image_url && (
            <img
              src={sp.image_url}
              alt={title}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="ck-spot-thumb"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="ck-spot-badges">
              <span className="ck-num-pill">
                {modMeta.emoji} {sp.number ? `No.${sp.number}` : tr(L, modMeta.zh, modMeta.ja, modMeta.en)}
              </span>
              {isVisited && (
                <span className="ck-visited-pill">
                  <CheckCircle2 size={11} /> {tr(L, `已打卡 (${spotVisits.length})`, `訪問済 (${spotVisits.length})`, `Visited (${spotVisits.length})`)}
                </span>
              )}
              {sp.preservation_key && (
                <span className="ck-pres-pill">
                  {L === 'en' ? sp.preservation_en : L === 'ja' ? sp.preservation_ja : sp.preservation_zh}
                </span>
              )}
              {sp.module === 'volcanoes' && (
                <span className={`ck-volc-badge ${isVolcanoRestricted ? 'danger' : 'safe'}`}>
                  Lv.{sp.alertLevel || 1}
                </span>
              )}
              {sp.is24h && <span className="ck-tag-pill">24H</span>}
              {sp.selfService && <span className="ck-tag-pill">{tr(L, '自助', 'セルフ', 'Self')}</span>}
              {sp.hasDiesel && <span className="ck-tag-pill">{tr(L, '柴油', '軽油', 'Diesel')}</span>}
            </div>
            <h4 className="ck-spot-title">{title}</h4>
            <div className="ck-spot-meta">
              <MapPin size={11} /> {sp.prefecture} · {sp.region}
              {addr ? ` · ${addr}` : ''}
            </div>
          </div>
        </div>

        {desc && <p className="ck-spot-desc">{desc}</p>}

        {(sp.admission_fee || sp.opening_hours) && (
          <div className="ck-spot-hours">
            {sp.opening_hours && <span>🕒 {sp.opening_hours}</span>}
            {sp.admission_fee && <span>🎫 {sp.admission_fee}</span>}
          </div>
        )}

        {/* Race Official Date Panel */}
        {activeModuleMeta?.isRace && <RaceDateBadge extra={sp.extra_data} lang={L} />}

        {/* Volcano JMA Safety Guard (exact parity with japan-castle-checkin safety policy) */}
        {isVolcanoRestricted && (
          <div className="ck-volc-safety-banner">
            <ShieldAlert size={15} color="#dc2626" style={{ flexShrink: 0 }} />
            <div>
              <strong>{tr(L, `JMA 火山噴火警戒 Lv.${sp.alertLevel} — 請遵守入山管制`, `気象庁 噴火警戒レベル${sp.alertLevel} — 立入規制に注意`, `JMA Volcano Alert Lv.${sp.alertLevel} — Restricted Access`)}</strong>
              <div>
                {tr(L, '依安全原則，警戒級別 ≥2 之火山隱藏打卡與拍攝建議。請優先遵循日本氣象廳官方公告。', '安全配慮のためレベル2以上の火山はチェックイン・撮影案内を非表示にしています。気象庁の公式発表をご確認ください。', 'Check-in & photo prompts are hidden for Alert Lv.2+ volcanoes. Follow official JMA guidance.')}
              </div>
              {sp.website && (
                <a href={sp.website} target="_blank" rel="noopener noreferrer">
                  {tr(L, '查看 JMA 官方火山解説資訊', '気象庁公式情報を見る', 'View Official JMA Notice')} <ExternalLink size={11} />
                </a>
              )}
            </div>
          </div>
        )}

        {/* Existing Visit Records */}
        {spotVisits.length > 0 && (
          <div className="ck-visits-box">
            {spotVisits.map((v) => (
              <div key={v.id} className="ck-visit-row">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 11.5 }}>
                    {v.visitedDate && <span className="num">📅 {v.visitedDate}</span>}
                    {v.rating && (
                      <span style={{ color: '#d97706', fontWeight: 700 }}>
                        {'★'.repeat(v.rating)}
                      </span>
                    )}
                    {v.companions?.length > 0 && <span>👥 {v.companions.join('、')}</span>}
                  </div>
                  {v.notes && <div style={{ fontSize: 11.5, color: '#334155', marginTop: 2 }}>「{v.notes}」</div>}
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '2px 6px', fontSize: 10.5 }}
                    onClick={() => onOpenCheckinModal?.(sp, v)}
                  >
                    {tr(L, '編輯', '編集', 'Edit')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '2px 6px', fontSize: 10.5, color: '#dc2626' }}
                    onClick={() => onDeleteVisit?.(v.id)}
                    aria-label="Delete visit"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Action bar */}
        <div className="ck-spot-actions">
          {!isVolcanoRestricted && (
            <button
              type="button"
              className={`btn btn-sm ${isVisited ? '' : 'btn-primary'}`}
              onClick={() => onOpenCheckinModal?.(sp, null)}
            >
              <CheckCircle2 size={13} />
              {isVisited ? tr(L, '＋ 再次打卡', '＋ 再訪問記録', '+ Add Visit') : tr(L, '立即打卡', 'チェックイン', 'Check In')}
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onFlyToSpotOnMap?.(sp)}
          >
            <MapIcon size={13} /> {tr(L, '在地圖定位', '地図で表示', 'Locate on Map')}
          </button>
          <a
            href={drivingDirectionsUrl(sp.lat, sp.lng)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-sm"
            style={{ textDecoration: 'none' }}
          >
            <Navigation size={12} /> {tr(L, '導航', 'ルート', 'Directions')}
          </a>
          {sp.website && !isVolcanoRestricted && (
            <a href={sp.website} target="_blank" rel="noopener noreferrer" className="btn btn-sm" style={{ textDecoration: 'none' }}>
              <ExternalLink size={12} /> {tr(L, '官網', '公式', 'Site')}
            </a>
          )}
        </div>

        {/* Nearest 3 Rail Stations + Photography Guide */}
        {sp.module !== 'railway_stations' && (
          <NearestStationsMini
            lat={sp.lat}
            lng={sp.lng}
            stationsPool={stationsPool}
            lang={L}
            onSelectStation={(st) => {
              if (st.lines && !st.n) onSelectShinkansenStationOnMap?.(st.id);
              else onSelectRailStationOnMap?.(st, true);
            }}
          />
        )}
        {!isVolcanoRestricted && !activeModuleMeta?.isDriving && sp.module !== 'railway_stations' && (
          <div style={{ marginTop: 6 }}>
            <PhotographyGuide lang={L} landmarkName={title} context={getPhotographyContext(sp.module)} />
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="checkin-workspace">
      {/* Unified Check-in Sub-Navigation */}
      <nav className="analytics-subnav checkin-subnav" aria-label={tr(L, '日本打卡功能列', 'チェックインナビ', 'Check-in Navigation')}>
        <div className="analytics-subnav-tabs">
          {HUB_SUBTABS.map((t) => {
            const Icon = t.icon;
            const isAct = subTab === t.id && (t.id !== 'overview' || !activeModule);
            return (
              <button
                key={t.id}
                id={`ck-tab-${t.id}`}
                type="button"
                className={`analytics-subtab ${isAct ? 'active' : ''}`}
                onClick={() => {
                  setActiveModule(null);
                  setSubTab(t.id);
                }}
              >
                <Icon size={14} />
                <span>{tr(L, t.zh, t.ja, t.en)}</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
          <button type="button" className="btn btn-sm" onClick={onOpenExportModal}>
            <Download size={13} />
            <span>{tr(L, '匯出報告', '出力', 'Export')}</span>
          </button>
          <button type="button" className="analytics-back-map-btn" onClick={onBackToMap}>
            <ArrowLeft size={14} />
            <span>{tr(L, '返回地圖', '地図に戻る', 'Map')}</span>
          </button>
        </div>
      </nav>

      <div className="checkin-body">
        {loadingCatalog && !checkinCatalog ? (
          <div className="ck-loading-box">
            {tr(L, '正在載入全日本 34 模組打卡目錄與 100 名城資料…', '全34モジュール・日本100名城データを読み込み中…', 'Loading all 34 Japan check-in modules & 100 Castles…')}
          </div>
        ) : (
          <>
            {/* ── TAB 1: OVERVIEW (34 MODULES PLATFORM) OR ACTIVE MODULE DETAIL ── */}
            {subTab === 'overview' && !activeModule && (
              <div className="ck-container">
                {/* Hero Banner */}
                <section className="ck-hero">
                  <div className="ck-hero-badge">
                    ✈️ {tr(L, '整合自 kingtmc314/japan-castle-checkin · 全功能升級', 'japan-castle-checkin 完全統合版', 'Full Japan Travel Check-in Integration')}
                  </div>
                  <h2>{tr(L, '🗾 日本旅遊打卡與足跡中心', '🗾 日本旅行チェックイン＆足跡ハブ', '🗾 Japan Travel Check-in & Footprint Hub')}</h2>
                  <p>
                    {tr(
                      L,
                      '🏯 100名城 · 🗻 百名山 · ♨️ 名溫泉 · 🍜 各地名物和牛 · 🎆 花火祭典 · 🏃 官方賽事 · 🚄 9,257車站與自駕補給',
                      '🏯 100名城 · 🗻 百名山 · ♨️ 名湯 · 🍜 ご当地グルメ和牛 · 🎆 花火 · 🏃 大会 · 🚄 9,257駅＆道の駅',
                      '🏯 100 Castles · 🗻 Peaks · ♨️ Onsen · 🍜 Wagyu & Sake · 🎆 Fireworks · 🏃 Races · 🚄 9,257 Stations & Road-Trip'
                    )}
                  </p>
                  <div className="ck-hero-stats">
                    <div className="ck-stat-pill"><span>🗂️</span><strong className="num">34</strong><small>{tr(L, '打卡模組', 'モジュール', 'Modules')}</small></div>
                    <div className="ck-stat-pill"><span>📍</span><strong className="num">{totalCatalogSpots.toLocaleString()}+</strong><small>{tr(L, '全國據點', '全国スポット', 'Total Spots')}</small></div>
                    <div className="ck-stat-pill"><span>✅</span><strong className="num">{totalUniqueVisited}</strong><small>{tr(L, '已打卡', '訪問済', 'Visited')}</small></div>
                    <div className="ck-stat-pill"><span>🗾</span><strong className="num">{visitedPrefCount}/47</strong><small>{tr(L, '征服縣市', '制覇県', 'Prefs')}</small></div>
                    <div className="ck-stat-pill"><span>🚄</span><strong className="num">{Math.round(totalRailKm)} km</strong><small>{tr(L, '鐵道里程', '鉄道距離', 'Rail km')}</small></div>
                  </div>
                </section>

                {/* 3 Feature Shortcut Banners */}
                <div className="ck-shortcut-row">
                  <button type="button" className="ck-shortcut-card violet" onClick={() => setSubTab('area')}>
                    <Globe2 size={20} color="#7c3aed" />
                    <div>
                      <strong>{tr(L, '全日本區域探索（跨 34 模組）', '全国エリア探索（全34モジュール横断）', 'Nationwide Area Explorer')}</strong>
                      <span>{tr(L, '依 9 大地區・47 都道府縣・關鍵字一次搜尋所有景點與設施', '9地方・47都道府県・キーワードで全カタログを横断検索', 'Search across all 9 regions, 47 prefectures & 34 modules')}</span>
                    </div>
                    <ChevronRight size={16} />
                  </button>
                  <button type="button" className="ck-shortcut-card teal" onClick={() => setSubTab('driving')}>
                    <LocateFixed size={20} color="#0d9488" />
                    <div>
                      <strong>{tr(L, '附近自駕補給站（GPS）', '近くの補給スポット（GPS）', 'Nearby Driving Stops (GPS)')}</strong>
                      <span>{tr(L, '即時按距離排序搜尋道之駅、15,000+ 加油站與 EV 充電站', '現在地から道の駅・15,000給油所・EV充電を距離順検索', 'Rank Michi-no-Eki, 15k+ fuel & EV chargers by GPS distance')}</span>
                    </div>
                    <ChevronRight size={16} />
                  </button>
                  <button type="button" className="ck-shortcut-card indigo" onClick={onOpenExportModal}>
                    <Download size={20} color="#4f46e5" />
                    <div>
                      <strong>{tr(L, '成就報告・IG 分享卡與備份', '達成レポート・IGカード・バックアップ', 'Report, IG Card & Backup')}</strong>
                      <span>{tr(L, '一鍵產出 JPG、A4 PDF、1080×1080 IG 打卡卡與 JSON 備份', 'JPG・A4 PDF・IGシェアカード出力＆JSON完全バックアップ', 'Export JPG, A4 PDF, Instagram Card & Full JSON Backup')}</span>
                    </div>
                    <ChevronRight size={16} />
                  </button>
                </div>

                {/* All 6 Categories × 34 Modules */}
                {CHECKIN_CATEGORIES.map((cat) => (
                  <section
                    key={cat.key}
                    className="ck-cat-section"
                    style={{ background: cat.bg, borderColor: cat.border }}
                  >
                    <div className="ck-cat-hdr">
                      <span className="ck-cat-emoji" style={{ background: cat.color }}>{cat.emoji}</span>
                      <div>
                        <h3 style={{ color: cat.color }}>{tr(L, cat.zh, cat.ja, cat.en)}</h3>
                        <p>{tr(L, cat.descZh, cat.descJa, cat.descEn)}</p>
                      </div>
                    </div>
                    <div className="ck-mod-grid">
                      {cat.modules.map((mod) => {
                        const tot = moduleCounts[mod.key] || 0;
                        const vis = visitCountsByModule[mod.key] || 0;
                        const pct = tot > 0 ? Math.min(100, Math.round((vis / tot) * 100)) : 0;
                        const done = tot > 0 && vis >= tot;
                        return (
                          <button
                            key={mod.key}
                            type="button"
                            className={`ck-mod-card ${done ? 'done' : ''}`}
                            onClick={() => openModule(mod.key)}
                          >
                            {done && <span className="ck-mod-trophy">🏆</span>}
                            <span className="ck-mod-emoji">{mod.emoji}</span>
                            <strong className="ck-mod-title">{tr(L, mod.zh, mod.ja, mod.en)}</strong>
                            <span className="ck-mod-count num">
                              {tot.toLocaleString()} {tr(L, '據點', '件', 'spots')}
                            </span>
                            <div className="ck-mod-prog">
                              <div className="ck-mod-prog-top num">
                                <span>{vis}</span>
                                <span style={{ color: vis > 0 ? '#16a34a' : '#94a3b8' }}>{pct}%</span>
                              </div>
                              <div className="ck-prog-track">
                                <div className="ck-prog-fill" style={{ width: `${pct}%`, background: cat.color }} />
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}

            {/* ── UNIFIED MODULE BROWSER & DEDICATED 100 FAMOUS CASTLES ── */}
            {((subTab === 'overview' && Boolean(activeModule)) || subTab === 'castles') && activeModuleMeta && (
              <div className="ck-container">
                <div className="ck-mod-header-bar">
                  {subTab === 'overview' && (
                    <button type="button" className="btn btn-sm" onClick={() => setActiveModule(null)}>
                      <ArrowLeft size={13} /> {tr(L, '返回 34 模組', '34モジュールへ', 'All 34 Modules')}
                    </button>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: 22 }}>{activeModuleMeta.emoji}</span>
                    <div>
                      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
                        {tr(L, activeModuleMeta.zh, activeModuleMeta.ja, activeModuleMeta.en)}
                      </h2>
                      <div className="num" style={{ fontSize: 12, color: '#64748b' }}>
                        {tr(L, '已打卡', '訪問済', 'Visited')}:{' '}
                        <strong style={{ color: '#059669' }}>{visitCountsByModule[effectiveModuleKey] || 0}</strong> /{' '}
                        {rawModuleSpots.length.toLocaleString()} ({rawModuleSpots.length > 0 ? Math.round(((visitCountsByModule[effectiveModuleKey] || 0) / rawModuleSpots.length) * 100) : 0}%)
                      </div>
                    </div>
                  </div>
                  {effectiveModuleKey === 'castles' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onFlyToSpotOnMap?.({ lat: 36.2, lng: 137.8, zoom: 6, enableLayer: 'checkin_castles' })}
                    >
                      <MapIcon size={13} /> {tr(L, '在主地圖顯示 100 名城圖層', '地図に100名城レイヤー表示', 'Show 100 Castles on Map')}
                    </button>
                  )}
                </div>

                {/* Castles 5-Tier Preservation Progress Panel */}
                {effectiveModuleKey === 'castles' && (
                  <div className="ck-castle-tiers">
                    {castleTierStats.map((tier) => {
                      const pct = tier.total > 0 ? Math.round((tier.visited / tier.total) * 100) : 0;
                      const active = castleStatusFilter === tier.key;
                      return (
                        <button
                          key={tier.key}
                          type="button"
                          className={`ck-tier-card ${active ? 'active' : ''}`}
                          onClick={() => setCastleStatusFilter(active ? 'all' : tier.key)}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                            <span style={{ fontSize: 11.5, fontWeight: 700, color: tier.color }}>
                              {tr(L, tier.zh, tier.ja, tier.en)}
                            </span>
                            <span className="num" style={{ fontSize: 11.5, fontWeight: 800 }}>
                              {tier.visited}/{tier.total}
                            </span>
                          </div>
                          <div className="ck-prog-track" style={{ marginTop: 5 }}>
                            <div className="ck-prog-fill" style={{ width: `${pct}%`, background: tier.color }} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Race Auto-Verify Banner */}
                {activeModuleMeta.isRace && (
                  <div className="ck-info-banner blue">
                    <Calendar size={15} />
                    <span>
                      {tr(
                        L,
                        '已核實東京馬拉松 (2027-03-07)、名古屋女子馬拉松 (2027-03-14)、MT. FUJI 100 (2027-04-23–25) 與富士山馬拉松官方來源賽期；其他未經官方確認之賽事不作推測年份。',
                        '東京マラソン・名古屋ウィメンズ・Mt.FUJI 100・富士山マラソンの公式日程を収録。未確認大会の日程は推測表示しません。',
                        'Verified official dates for Tokyo Marathon (2027-03-07), Nagoya Women\'s (2027-03-14), Mt. FUJI 100 (2027-04-23–25) & Mt. Fuji Marathon.'
                      )}
                    </span>
                  </div>
                )}

                {/* Driving Notice Banner */}
                {activeModuleMeta.isDriving && (
                  <div className="ck-info-banner teal">
                    <AlertTriangle size={15} />
                    <span>
                      {tr(
                        L,
                        '資料源自 OpenStreetMap 全日本目錄（ODbL），不含即時油價或充電樁空位；支援 24H、自助加油與柴油快速篩選。',
                        'OpenStreetMap全国データ（ODbL）に基づきます。リアルタイムの価格や空き状況は含まれません。',
                        'Nationwide OpenStreetMap catalogue (ODbL). Does not show live fuel prices or charger occupancy.'
                      )}
                    </span>
                  </div>
                )}

                {/* Filter Bar */}
                <div className="ck-filter-bar">
                  <div className="ck-search-wrap">
                    <Search size={14} color="#64748b" />
                    <input
                      type="text"
                      value={searchQ}
                      onChange={(e) => setSearchQ(e.target.value)}
                      placeholder={tr(L, '搜尋名稱、都道府縣、簡介…', '名称・都道府県・説明で検索…', 'Search name, prefecture, notes…')}
                    />
                    {searchQ && (
                      <button type="button" onClick={() => setSearchQ('')} style={{ border: 'none', background: 'none', cursor: 'pointer' }}>
                        <X size={13} />
                      </button>
                    )}
                  </div>

                  <div className="ck-pill-group">
                    {[
                      { id: 'all', zh: '全部', ja: 'すべて', en: 'All' },
                      { id: 'visited', zh: '已打卡', ja: '訪問済', en: 'Visited' },
                      { id: 'unvisited', zh: '未打卡', ja: '未訪問', en: 'Unvisited' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={`pill-btn ${visitedFilter === f.id ? 'active' : ''}`}
                        onClick={() => setVisitedFilter(f.id)}
                      >
                        {tr(L, f.zh, f.ja, f.en)}
                      </button>
                    ))}
                  </div>

                  {activeModuleMeta.isDriving && (
                    <div className="ck-pill-group">
                      {[
                        { id: 'all', zh: '全部設施', ja: 'すべて', en: 'All' },
                        { id: 'hours24', zh: '24小時', ja: '24時間', en: '24/7' },
                        ...(effectiveModuleKey === 'fuel_stations'
                          ? [
                              { id: 'self', zh: '自助加油', ja: 'セルフ', en: 'Self-serve' },
                              { id: 'diesel', zh: '柴油', ja: '軽油', en: 'Diesel' },
                            ]
                          : []),
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          className={`pill-btn ${drivingServiceFilter === f.id ? 'active' : ''}`}
                          onClick={() => setDrivingServiceFilter(f.id)}
                        >
                          {tr(L, f.zh, f.ja, f.en)}
                        </button>
                      ))}
                    </div>
                  )}

                  {effectiveModuleKey === 'volcanoes' && (
                    <div className="ck-pill-group">
                      {[
                        { id: 'all', zh: '全部活火山', ja: '全火山', en: 'All' },
                        { id: 'lv1', zh: 'Lv1 平常', ja: 'Lv1 留意', en: 'Lv1 Normal' },
                        { id: 'lv2plus', zh: 'Lv2+ 警戒', ja: 'Lv2+ 規制', en: 'Lv2+ Alert' },
                        { id: 'recent7', zh: 'JMA 7日更新', ja: '直近7日', en: '7d Updates' },
                        { id: 'recent30', zh: 'JMA 30日更新', ja: '直近30日', en: '30d Updates' },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          className={`pill-btn ${volcanoFilter === f.id ? 'active' : ''}`}
                          onClick={() => setVolcanoFilter(f.id)}
                        >
                          {tr(L, f.zh, f.ja, f.en)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 9-Region Filter Chips */}
                <div className="ck-region-chips">
                  {CHECKIN_REGIONS_9.map((r) => (
                    <button
                      key={r.key}
                      type="button"
                      className={`ck-reg-chip ${regionFilter === r.key ? 'active' : ''}`}
                      onClick={() => setRegionFilter(r.key)}
                    >
                      {tr(L, r.zh, r.ja, r.en)}
                    </button>
                  ))}
                  <span className="num" style={{ marginLeft: 'auto', fontSize: 11.5, color: '#64748b', alignSelf: 'center' }}>
                    {filteredModuleSpots.length.toLocaleString()} {tr(L, '筆符合', '件表示', 'matches')}
                  </span>
                </div>

                {/* Virtualized Spot List (@tanstack/react-virtual) */}
                {filteredModuleSpots.length === 0 ? (
                  <div className="ck-empty-state">
                    {tr(L, '沒有符合篩選條件的據點（或資料正在載入中）。', '条件に一致するスポットがありません。', 'No matching spots found.')}
                  </div>
                ) : (
                  <div ref={listParentRef} className="ck-virtual-scroll">
                    <div style={{ height: `${spotVirtualizer.getTotalSize()}px`, width: '100%', position: 'relative' }}>
                      {spotVirtualizer.getVirtualItems().map((vRow) => {
                        const sp = filteredModuleSpots[vRow.index];
                        return (
                          <div
                            key={`${sp.module}:${sp.id}`}
                            data-index={vRow.index}
                            ref={spotVirtualizer.measureElement}
                            style={{
                              position: 'absolute',
                              top: 0,
                              left: 0,
                              width: '100%',
                              transform: `translateY(${vRow.start}px)`,
                              paddingBottom: 10,
                            }}
                          >
                            {renderSpotCard(sp)}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── TAB 3: NATIONWIDE AREA EXPLORER ── */}
            {subTab === 'area' && (
              <div className="ck-container">
                <div className="ck-section-hero violet">
                  <h2><Globe2 size={20} /> {tr(L, '全日本區域探索（跨模組一站式檢索）', '全国エリア探索（全モジュール横断）', 'Nationwide Area Explorer')}</h2>
                  <p>{tr(L, '依 9 大地區、47 都道府縣、6 大分類與關鍵字，一次探索全日本的城堡、世界遺產、神社寺廟、美食、賽事、機場與海港。', '9地方・47都道府県・6分類・キーワードで日本全国のスポットを横断検索。', 'Unified explorer across 9 regions, 47 prefectures, and all curated catalogues.')}</p>
                </div>

                <div className="ck-area-filters">
                  <div className="ck-search-wrap" style={{ flex: 2 }}>
                    <Search size={14} color="#64748b" />
                    <input
                      type="text"
                      value={areaQuery}
                      onChange={(e) => setAreaQuery(e.target.value)}
                      placeholder={tr(L, '輸入地名、景點、名物或車站（如 京都、富士山、姫路…）', '地名・スポット・名物で検索（例：京都・富士山…）', 'Search place, landmark, food (e.g. Kyoto, Fuji...)')}
                    />
                  </div>
                  <select className="ck-select" value={areaRegion} onChange={(e) => { setAreaRegion(e.target.value); setAreaPref('all'); }}>
                    {CHECKIN_REGIONS_9.map((r) => (
                      <option key={r.key} value={r.key}>{tr(L, r.zh, r.ja, r.en)}</option>
                    ))}
                  </select>
                  <select className="ck-select" value={areaPref} onChange={(e) => { setAreaPref(e.target.value); setAreaRegion('all'); }}>
                    <option value="all">{tr(L, '全部 47 都道府縣', '全47都道府県', 'All 47 Prefectures')}</option>
                    {JP_PREFECTURES.map((p) => (
                      <option key={p.id} value={p.name_ja}>
                        {L === 'en' ? p.name_en : L === 'ja' ? p.name_ja : p.name_zh}
                      </option>
                    ))}
                  </select>
                  <select className="ck-select" value={areaCat} onChange={(e) => { setAreaCat(e.target.value); setAreaMod('all'); }}>
                    <option value="all">{tr(L, '全部 6 大分類', '全6分類', 'All 6 Categories')}</option>
                    {CHECKIN_CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>{c.emoji} {tr(L, c.zh, c.ja, c.en)}</option>
                    ))}
                  </select>
                  <select className="ck-select" value={areaMod} onChange={(e) => setAreaMod(e.target.value)}>
                    <option value="all">{tr(L, '全部模組', '全モジュール', 'All Modules')}</option>
                    {ALL_CHECKIN_MODULES.filter((m) => !m.dynamicSource).map((m) => (
                      <option key={m.key} value={m.key}>{m.emoji} {tr(L, m.zh, m.ja, m.en)}</option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, fontSize: 12, color: '#475569' }}>
                  <span>
                    {tr(L, '共找到', '検索結果', 'Found')} <strong className="num">{areaItems.length.toLocaleString()}</strong> {tr(L, '筆公開目錄據點', '件のスポット', 'spots')}
                  </span>
                  {(areaQuery || areaRegion !== 'all' || areaPref !== 'all' || areaCat !== 'all' || areaMod !== 'all') && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => { setAreaQuery(''); setAreaRegion('all'); setAreaPref('all'); setAreaCat('all'); setAreaMod('all'); }}
                    >
                      {tr(L, '重設條件', 'リセット', 'Reset')}
                    </button>
                  )}
                </div>

                <div ref={areaParentRef} className="ck-virtual-scroll">
                  <div style={{ height: `${areaVirtualizer.getTotalSize()}px`, width: '100%', position: 'relative' }}>
                    {areaVirtualizer.getVirtualItems().map((vRow) => {
                      const sp = areaItems[vRow.index];
                      const modMeta = CHECKIN_MODULE_BY_KEY[sp.module];
                      const isVis = Boolean(visitsByKey[`${sp.module}:${sp.id}`]?.length);
                      const linked = sp.canonicalKey ? (checkinCatalog?.canonicalGroups?.[sp.canonicalKey] || []).filter((m) => m.module !== sp.module) : [];
                      return (
                        <div
                          key={`${sp.module}:${sp.id}`}
                          data-index={vRow.index}
                          ref={areaVirtualizer.measureElement}
                          style={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateY(${vRow.start}px)`, paddingBottom: 8 }}
                        >
                          <div className={`ck-area-row ${isVis ? 'visited' : ''}`}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div className="ck-spot-badges">
                                <span className="ck-num-pill">{modMeta?.emoji} {tr(L, modMeta?.zh, modMeta?.ja, modMeta?.en)}</span>
                                {isVis && <span className="ck-visited-pill">✓ {tr(L, '已打卡', '訪問済', 'Visited')}</span>}
                                <span style={{ fontSize: 11, color: '#64748b' }}>{sp.prefecture} · {sp.region}</span>
                              </div>
                              <div style={{ fontSize: 14.5, fontWeight: 800, color: '#0f172a', marginTop: 3 }}>
                                {getSpotName(sp, L)}
                              </div>
                              <div style={{ fontSize: 11.8, color: '#475569', marginTop: 2 }}>
                                {getSpotDesc(sp, L)}
                              </div>
                              {linked.length > 0 && (
                                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
                                  <span style={{ fontSize: 10.5, color: '#6d28d9' }}>🔗 {tr(L, '同地點同步模組：', '同一スポット連携：', 'Same-place sync:')}</span>
                                  {linked.map((m) => {
                                    const lm = CHECKIN_MODULE_BY_KEY[m.module];
                                    return (
                                      <button
                                        key={`${m.module}:${m.id}`}
                                        type="button"
                                        className="ck-sync-chip"
                                        onClick={() => openModule(m.module)}
                                      >
                                        {lm?.emoji} {tr(L, lm?.zh, lm?.ja, lm?.en)}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, flexShrink: 0 }}>
                              <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenCheckinModal?.(sp, null)}>
                                {tr(L, '打卡', 'チェックイン', 'Check In')}
                              </button>
                              <button type="button" className="btn btn-sm" onClick={() => onFlyToSpotOnMap?.(sp)}>
                                <MapIcon size={12} /> {tr(L, '地圖', '地図', 'Map')}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* ── TAB 4: DRIVING NEARBY GPS ── */}
            {subTab === 'driving' && (
              <div className="ck-container">
                <div className="ck-section-hero teal">
                  <h2><LocateFixed size={20} /> {tr(L, '附近自駕補給站（GPS 實時距離排序）', '近くのドライブ補給スポット（GPS距離順）', 'Nearby Driving Stops (GPS)')}</h2>
                  <p>{tr(L, '主動授權 GPS 定位（座標僅供本次本機運算，絕不寫入伺服器），或點選日本主要城市測試附近道之駅、15,000+ 加油站與 EV 充電站。', 'GPS測位または主要都市選択で、全国の道の駅・給油所・EV充電を直線距離順に検索します。座標はサーバー送信しません。', 'Opt-in on-device GPS (never uploaded) or pick a Japanese city to rank Michi-no-Eki, fuel & EV stations.')}</p>
                </div>

                <div className="ck-gps-panel">
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    <button type="button" className="btn btn-primary btn-sm" onClick={requestRealGps} disabled={gpsLoading}>
                      <LocateFixed size={14} />
                      {gpsLoading
                        ? tr(L, '定位中…', '測位中…', 'Locating…')
                        : gpsPos
                        ? tr(L, '重新取得 GPS 定位', 'GPS再取得', 'Refresh GPS')
                        : tr(L, '授權使用目前 GPS 位置', '現在地GPSを使用', 'Use My GPS Location')}
                    </button>
                    {gpsPos && (
                      <button type="button" className="btn btn-sm" onClick={() => { setGpsPos(null); setGpsError(null); }}>
                        <X size={13} /> {tr(L, '清除位置', '位置を消去', 'Clear')}
                      </button>
                    )}
                    <div className="ck-pill-group" style={{ marginLeft: 'auto' }}>
                      {[
                        { id: 'all', zh: '全部', ja: 'すべて', en: 'All' },
                        { id: 'michi_no_eki', zh: '🛣️ 道之駅', ja: '🛣️ 道の駅', en: '🛣️ Roadside' },
                        { id: 'fuel_stations', zh: '⛽ 油站', ja: '⛽ 給油所', en: '⛽ Fuel' },
                        { id: 'ev_charging', zh: '🔌 EV充電', ja: '🔌 EV充電', en: '🔌 EV' },
                      ].map((t) => (
                        <button key={t.id} type="button" className={`pill-btn ${gpsType === t.id ? 'active' : ''}`} onClick={() => setGpsType(t.id)}>
                          {tr(L, t.zh, t.ja, t.en)}
                        </button>
                      ))}
                    </div>
                    <select className="ck-select" value={gpsRadius} onChange={(e) => setGpsRadius(Number(e.target.value))}>
                      {[10, 25, 50, 100, 200].map((km) => (
                        <option key={km} value={km}>{km} km</option>
                      ))}
                    </select>
                  </div>

                  {/* Quick simulate Japanese city chips */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 10, alignItems: 'center' }}>
                    <span style={{ fontSize: 11.5, color: '#64748b' }}>{tr(L, '或模擬日本城市：', 'または日本都市で試す：', 'Or simulate city:')}</span>
                    {SIMULATE_CITIES.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className="pill-btn"
                        style={{ fontSize: 11, padding: '2px 8px' }}
                        onClick={() => {
                          setGpsError(null);
                          setGpsPos({ lat: c.lat, lng: c.lng, accuracy: 25, label: pickName(c, L), simulated: true, ts: new Date().toISOString() });
                        }}
                      >
                        📍 {pickName(c, L)}
                      </button>
                    ))}
                  </div>

                  {gpsError && <div className="ck-info-banner amber" style={{ marginTop: 10 }}>{gpsError}</div>}
                  {gpsPos && (
                    <div className="ck-info-banner teal" style={{ marginTop: 10 }}>
                      <LocateFixed size={14} />
                      <span>
                        <strong>{gpsPos.label}</strong> ({gpsPos.lat.toFixed(4)}, {gpsPos.lng.toFixed(4)}) ·{' '}
                        {gpsPos.simulated ? tr(L, '模擬座標', 'シミュレート', 'Simulated') : `±${gpsPos.accuracy}m`} ·{' '}
                        {tr(L, `半徑 ${gpsRadius} km 內找到 ${nearbyDrivingResults.length} 處補給站`, `半径${gpsRadius}km以内に${nearbyDrivingResults.length}件`, `${nearbyDrivingResults.length} stops within ${gpsRadius} km`)}
                      </span>
                    </div>
                  )}
                </div>

                {gpsPos && (
                  <div className="ck-nearby-grid">
                    {nearbyDrivingResults.map((item, idx) => {
                      const mMeta = CHECKIN_MODULE_BY_KEY[item.module];
                      return (
                        <div key={item.id} className="ck-nearby-card">
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                            <div>
                              <div style={{ fontSize: 11, fontWeight: 700, color: '#0f766e' }}>
                                #{idx + 1} · {mMeta?.emoji} {tr(L, mMeta?.zh, mMeta?.ja, mMeta?.en)}
                              </div>
                              <strong style={{ fontSize: 14, color: '#0f172a', display: 'block', marginTop: 2 }}>
                                {getSpotName(item, L)}
                              </strong>
                            </div>
                            <span className="ck-dist-pill num">{item.distKm.toFixed(1)} km</span>
                          </div>
                          {item.note && <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 4 }}>{item.note}</div>}
                          <div className="ck-spot-actions" style={{ marginTop: 8 }}>
                            <a href={drivingDirectionsUrl(item.lat, item.lng)} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }}>
                              <Navigation size={12} /> {tr(L, '駕車導航', 'ルート案内', 'Drive')}
                            </a>
                            <button type="button" className="btn btn-sm" onClick={() => onFlyToSpotOnMap?.(item)}>
                              <MapIcon size={12} /> {tr(L, '地圖', '地図', 'Map')}
                            </button>
                            <button type="button" className="btn btn-sm" onClick={() => onOpenCheckinModal?.(item, null)}>
                              <CheckCircle2 size={12} /> {tr(L, '打卡', 'チェックイン', 'Check In')}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ── TAB 5: RAIL TRAVEL FOOTPRINT & FAVORITE LINES ── */}
            {subTab === 'rail' && (
              <div className="ck-container">
                <div className="ck-section-hero indigo">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <h2><TrainFront size={20} /> {tr(L, '個人日本鐵路乘車足跡與里程日誌', '鉄道乗車ログ・走行距離＆お気に入り路線', 'Japan Rail Travel Footprint & Ride Log')}</h2>
                      <p>{tr(L, '支援全部 10 條新幹線與 997 條全日本在來線／私鐵／地鐵／輕軌路線，自動推算上車至下車站距離。', '新幹線10路線＋全国997路線対応。乗車駅から降車駅までの距離を自動計算して記録。', 'Log rides across all 10 Shinkansen & 997 Japanese railways with automatic route distance calculation.')}</p>
                    </div>
                    <button type="button" className="btn btn-sm" style={{ background: '#fff', color: '#312e81', fontWeight: 700 }} onClick={() => onOpenRideModal?.(null)}>
                      <Plus size={14} /> {tr(L, '記錄新乘車路線', '乗車記録を追加', 'Log New Ride')}
                    </button>
                  </div>
                </div>

                <div className="ck-kpi-4">
                  <div className="ck-kpi-box"><strong className="num" style={{ color: '#4f46e5' }}>{(railTravel?.rides || []).length}</strong><span>{tr(L, '乘車紀錄數', '乗車回数', 'Total Rides')}</span></div>
                  <div className="ck-kpi-box"><strong className="num" style={{ color: '#059669' }}>{totalRailKm.toFixed(1)} km</strong><span>{tr(L, '累積鐵道里程', '累計乗車距離', 'Total Rail km')}</span></div>
                  <div className="ck-kpi-box"><strong className="num" style={{ color: '#e11d48' }}>{(railTravel?.favorites || []).length}</strong><span>{tr(L, '收藏最愛路線', 'お気に入り路線', 'Favorite Lines')}</span></div>
                  <div className="ck-kpi-box"><strong className="num" style={{ color: '#0284c7' }}>{visitCountsByModule.railway_stations || 0}</strong><span>{tr(L, '打卡車站數', '訪問駅数', 'Stations Visited')}</span></div>
                </div>

                {/* Recent rides log */}
                <section className="ck-card-block">
                  <h3>🚄 {tr(L, '我的乘車里程紀錄', '乗車履歴ログ', 'My Ride History')}</h3>
                  {(railTravel?.rides || []).length === 0 ? (
                    <p style={{ fontSize: 12.5, color: '#64748b' }}>
                      {tr(L, '尚未有乘車紀錄。點擊上方「記錄新乘車路線」開始累積您的日本鐵道總里程！', 'まだ乗車記録がありません。「乗車記録を追加」から最初の一本を記録しましょう！', 'No rail rides logged yet. Tap "Log New Ride" above to start tracking your Japan rail mileage!')}
                    </p>
                  ) : (
                    <div className="ck-rides-list">
                      {(railTravel.rides || []).map((r) => (
                        <div key={r.id} className="ck-ride-item">
                          <span className="ck-ride-bar" style={{ background: r.lineColor || '#4f46e5' }} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 800, fontSize: 13.5, color: '#0f172a' }}>
                              {r.lineName} · {r.originName} → {r.destinationName}
                            </div>
                            <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                              {r.rodeOn ? `📅 ${r.rodeOn} · ` : ''}
                              {r.stopsCount ? `${r.stopsCount} ${tr(L, '區間', '区間', 'stops')}` : ''}
                              {r.notes ? ` · 「${r.notes}」` : ''}
                            </div>
                          </div>
                          <span className="ck-dist-pill num">{Number(r.distanceKm || 0).toFixed(1)} km</span>
                          <button type="button" className="btn btn-sm" style={{ color: '#dc2626', padding: '4px 6px' }} onClick={() => onDeleteRide?.(r.id)}>
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Browse & Favorite Railway Lines */}
                <section className="ck-card-block">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                    <h3 style={{ margin: 0 }}>🚃 {tr(L, '全國鐵道路線瀏覽與收藏（10 新幹線＋997 路線）', '全国鉄道路線一覧・お気に入り（新幹線10＋全国997路線）', 'Browse & Favorite Railways (10 Shinkansen + 997 Lines)')}</h3>
                    <div className="ck-search-wrap" style={{ maxWidth: 280 }}>
                      <Search size={13} color="#64748b" />
                      <input
                        type="text"
                        value={railQuery}
                        onChange={(e) => setRailQuery(e.target.value)}
                        placeholder={tr(L, '搜尋路線或鐵道公司…', '路線・鉄道会社で検索…', 'Filter railway or operator…')}
                      />
                    </div>
                  </div>
                  <div className="ck-rail-browse-grid">
                    {railLinesFiltered.map((ln) => {
                      const fav = (railTravel?.favorites || []).includes(ln.lineKey);
                      return (
                        <div key={ln.lineKey} className="ck-rail-line-card">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                            <span style={{ width: 10, height: 10, borderRadius: '50%', background: ln.color, flexShrink: 0 }} />
                            <div style={{ minWidth: 0 }}>
                              <strong style={{ fontSize: 12.8, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ln.name}</strong>
                              <span style={{ fontSize: 10.8, color: '#64748b' }}>{ln.op}</span>
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ padding: '3px 6px' }}
                              onClick={() => onToggleFavoriteLine?.(ln.lineKey)}
                              title={tr(L, '收藏最愛', 'お気に入り', 'Favorite')}
                            >
                              <Heart size={12} fill={fav ? '#e11d48' : 'none'} color={fav ? '#e11d48' : '#64748b'} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ padding: '3px 7px', fontSize: 11 }}
                              onClick={() => onOpenRideModal?.(ln)}
                            >
                              + {tr(L, '記錄', '記録', 'Log')}
                            </button>
                            {ln.osmLine && (
                              <button
                                type="button"
                                className="btn btn-sm"
                                style={{ padding: '3px 6px' }}
                                onClick={() => onFocusRailLineOnMap?.(ln.osmLine)}
                                title={tr(L, '在地圖顯示', '地図で表示', 'Show on map')}
                              >
                                <MapIcon size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {/* ── TAB 6: PROGRESS, 47-PREF CONQUEST MAP, CHARTS & ACHIEVEMENTS ── */}
            {subTab === 'progress' && (
              <div className="ck-container">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>
                      📊 {tr(L, '我的日本旅遊進度・征服地圖與成就徽章', '旅行進捗・47都道府県制覇マップ＆実績', 'My Japan Travel Progress, Conquest Map & Badges')}
                    </h2>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                      {tr(L, '即時彙總 34 模組打卡紀錄、47 都道府縣覆蓋度與個人鐵道里程', '34モジュール・47都道府県制覇・鉄道乗車距離をリアルタイム集計', 'Live summary across all 34 modules, 47 prefectures & rail rides')}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="btn btn-sm" onClick={exportRegionCsv}>
                      <FileDown size={13} /> {tr(L, '匯出地區 CSV', '地域CSV出力', 'Region CSV')}
                    </button>
                    <button type="button" className="btn btn-primary btn-sm" onClick={onOpenExportModal}>
                      <Download size={13} /> {tr(L, '匯出 JPG / PDF / IG 卡', 'JPG・PDF・IGカード出力', 'Export Report & IG Card')}
                    </button>
                  </div>
                </div>

                {/* 2-col layout: 47-Prefecture Conquest SVG Map + Regional Charts */}
                <div className="ck-progress-grid">
                  <JapanConquestSvgMap
                    lang={L}
                    prefGeoJson={prefGeoJson}
                    visitedByPref={visitedByPref}
                    onSelectPrefectureName={(prefJa) => {
                      setAreaPref(prefJa);
                      setAreaRegion('all');
                      setSubTab('area');
                    }}
                  />

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div className="ck-card-block" style={{ margin: 0 }}>
                      <h3 style={{ marginTop: 0 }}>🗺️ {tr(L, '9 大地區打卡分布', '9地方別チェックイン分布', 'Check-ins by 9 Regions')}</h3>
                      <div style={{ height: 220 }}>
                        <Bar
                          data={{
                            labels: regionStats.map((r) => tr(L, r.zh, r.ja, r.en)),
                            datasets: [
                              {
                                label: tr(L, '已打卡數', '訪問済', 'Visited'),
                                data: regionStats.map((r) => r.visited),
                                backgroundColor: regionStats.map((r) => r.color),
                                borderRadius: 6,
                              },
                            ],
                          }}
                          options={{
                            responsive: true,
                            maintainAspectRatio: false,
                            plugins: { legend: { display: false } },
                            scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } },
                          }}
                        />
                      </div>
                    </div>

                    <div className="ck-card-block" style={{ margin: 0 }}>
                      <h3 style={{ marginTop: 0 }}>📅 {tr(L, '每月旅遊打卡時間軸', '月別チェックイン推移', 'Monthly Check-in Timeline')}</h3>
                      {timelineStats.length === 0 ? (
                        <div style={{ fontSize: 12, color: '#64748b', padding: '24px 0', textAlign: 'center' }}>
                          {tr(L, '完成首筆打卡後將自動繪製每月旅遊足跡圖表', '最初のチェックイン後に月別グラフが自動表示されます', 'Complete your first check-in to chart your travel timeline')}
                        </div>
                      ) : (
                        <div style={{ height: 175 }}>
                          <Doughnut
                            data={{
                              labels: timelineStats.map(([m]) => m),
                              datasets: [
                                {
                                  data: timelineStats.map(([, c]) => c),
                                  backgroundColor: ['#4f46e5', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#f97316'],
                                },
                              ],
                            }}
                            options={{ responsive: true, maintainAspectRatio: false }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Achievement Badges */}
                <section className="ck-card-block">
                  <h3><Award size={16} color="#d97706" style={{ verticalAlign: -3 }} /> {tr(L, '日本旅人成就徽章', '日本トラベラー実績バッジ', 'Japan Traveler Achievement Badges')}</h3>
                  <div className="ck-badge-grid">
                    {achievements.map((b) => {
                      const pct = Math.min(100, Math.round((b.current / b.target) * 100));
                      return (
                        <div key={b.id} className={`ck-achieve-card ${b.unlocked ? 'unlocked' : ''}`}>
                          <span className="ck-achieve-icon">{b.icon}</span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                              <strong style={{ fontSize: 13 }}>{tr(L, b.zh, b.ja, b.en)}</strong>
                              <span className="num" style={{ fontSize: 11, fontWeight: 700, color: b.unlocked ? '#059669' : '#64748b' }}>
                                {b.current}/{b.target}
                              </span>
                            </div>
                            <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>{tr(L, b.descZh, b.descJa, b.descEn)}</div>
                            <div className="ck-prog-track" style={{ marginTop: 6 }}>
                              <div className="ck-prog-fill" style={{ width: `${pct}%`, background: b.unlocked ? '#10b981' : '#6366f1' }} />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {/* ── TAB 7: PERSONAL PHOTO WALL (IndexedDB + Cover Fallback) ── */}
            {subTab === 'photos' && (
              <div className="ck-container">
                <div className="ck-section-hero pink">
                  <h2><Camera size={20} /> {tr(L, '個人日本旅遊照片牆', 'マイ旅フォトウォール', 'Personal Japan Travel Photo Wall')}</h2>
                  <p>{tr(L, '彙整您所有打卡回憶與上傳至本機 IndexedDB 的現場旅拍照片，支援按模組篩選與大圖檢視。', 'すべてのチェックイン記録とIndexedDBに保存した旅行写真を一覧表示。モジュール別絞り込み・拡大表示対応。', 'Browse all check-in memories and locally stored IndexedDB travel photos with lightbox view.')}</p>
                </div>

                {visits.length === 0 ? (
                  <div className="ck-empty-state">
                    <div style={{ fontSize: 42, marginBottom: 8 }}>📸</div>
                    <p>{tr(L, '尚無打卡紀錄。前往「日本100名城」或任一模組打卡並附加現場照片，即可打造專屬照片牆！', 'まだチェックインがありません。100名城や各モジュールで写真付きチェックインしてみましょう！', 'No check-ins yet. Check in to any castle or spot with a photo to populate your wall!')}</p>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => setSubTab('castles')}>
                      🏯 {tr(L, '前往日本100名城開始打卡', '日本100名城へ', 'Start with 100 Castles')}
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="ck-region-chips" style={{ marginBottom: 12 }}>
                      <button
                        type="button"
                        className={`ck-reg-chip ${photoModFilter === 'all' ? 'active' : ''}`}
                        onClick={() => setPhotoModFilter('all')}
                      >
                        {tr(L, '全部', 'すべて', 'All')} ({visits.length})
                      </button>
                      {Array.from(new Set(visits.map((v) => v.module))).map((mk) => {
                        const mm = CHECKIN_MODULE_BY_KEY[mk];
                        return (
                          <button
                            key={mk}
                            type="button"
                            className={`ck-reg-chip ${photoModFilter === mk ? 'active' : ''}`}
                            onClick={() => setPhotoModFilter(mk)}
                          >
                            {mm?.emoji} {tr(L, mm?.zh || mk, mm?.ja || mk, mm?.en || mk)}
                          </button>
                        );
                      })}
                    </div>

                    <div className="ck-photo-grid">
                      {photoWallItems.map((item) => {
                        const mm = CHECKIN_MODULE_BY_KEY[item.module];
                        const name = L === 'en' ? item.spotNameEn : L === 'ja' ? item.spotNameJa : item.spotNameZh;
                        return (
                          <div
                            key={item.id}
                            className="ck-photo-card"
                            role="button"
                            tabIndex={0}
                            onClick={() => setLightboxItem(item)}
                            onKeyDown={(e) => { if (e.key === 'Enter') setLightboxItem(item); }}
                          >
                            <div className="ck-photo-frame">
                              {item.resolvedPhoto ? (
                                <img src={item.resolvedPhoto} alt={name} loading="lazy" />
                              ) : (
                                <div className="ck-photo-placeholder">
                                  <span>{mm?.emoji || '📍'}</span>
                                  <small>{name}</small>
                                </div>
                              )}
                              <span className="ck-photo-badge">{mm?.emoji} {tr(L, mm?.zh || item.module, mm?.ja || item.module, mm?.en || item.module)}</span>
                              {item.rating && (
                                <span className="ck-photo-rate"><Star size={10} fill="#fff" /> {item.rating}</span>
                              )}
                            </div>
                            <div className="ck-photo-info">
                              <strong>{name}</strong>
                              <span>{item.prefecture} {item.visitedDate ? `· ${item.visitedDate}` : ''}</span>
                              {item.notes && <p>「{item.notes}」</p>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                {lightboxItem && (
                  <div className="jp-modal-backdrop" onClick={() => setLightboxItem(null)}>
                    <div className="jp-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
                      <header className="jp-modal-header">
                        <strong>{L === 'en' ? lightboxItem.spotNameEn : L === 'ja' ? lightboxItem.spotNameJa : lightboxItem.spotNameZh}</strong>
                        <button type="button" className="btn btn-sm" onClick={() => setLightboxItem(null)}><X size={15} /></button>
                      </header>
                      <div className="jp-modal-body">
                        {lightboxItem.resolvedPhoto && (
                          <img src={lightboxItem.resolvedPhoto} alt="" style={{ width: '100%', maxHeight: '60vh', objectFit: 'contain', borderRadius: 10, background: '#0f172a' }} />
                        )}
                        <div style={{ marginTop: 10, fontSize: 12.5, color: '#334155' }}>
                          <div>📍 {lightboxItem.prefecture} {lightboxItem.visitedDate ? `· 📅 ${lightboxItem.visitedDate}` : ''} {lightboxItem.rating ? `· ${'★'.repeat(lightboxItem.rating)}` : ''}</div>
                          {lightboxItem.companions?.length > 0 && <div style={{ marginTop: 4 }}>👥 {lightboxItem.companions.join('、')}</div>}
                          {lightboxItem.notes && <p style={{ marginTop: 6, background: '#f8fafc', padding: 10, borderRadius: 8 }}>{lightboxItem.notes}</p>}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
