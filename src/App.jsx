import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Layers, Map as MapIcon, MapPin, Wrench } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import AnalyticsNavBar from './components/AnalyticsNavBar';
import DrawerStage from './components/DrawerStage';
import JPMapCanvas from './components/JPMapCanvas';
import LeftControlPanel, { SCENARIOS } from './components/LeftControlPanel';
import ToolsHubSheet from './components/ToolsHubSheet';
import TopBar from './components/TopBar';
import { APP_VERSION } from './data/changelogData';
import { JP_PREFECTURES, JP_REGIONS } from './data/jpData';
import { JP_MARINE_POINTS } from './data/jpExtendedData';
import { ALL_JP_ONSEN_SKI } from './data/jpPoisData';
import { ALL_SHINKANSEN_LINES, SHINKANSEN_LINE_BY_CODE, SHINKANSEN_STATIONS } from './data/shinkansenData';
import { fetchJpCityLiveSnapshot } from './services/jpLiveApi';
import { fetchJpTransitLive } from './services/jpTransitLiveApi';
import {
  fetchAllJpRealtimeData,
  fetchJapanMarineLive,
  fetchJapanSkiSnowLive,
  fetchLiveJpyRates,
} from './services/jpRealtimeApi';
import { tr } from './utils/i18n';
import {
  createVisitWithCanonicalSync,
  readCheckins,
  readRailTravel,
  writeCheckins,
  writeRailTravel,
} from './utils/jpCheckinStore';
import { deleteCheckinPhoto } from './utils/photoDb';
import { SHINKANSEN_FULL_CORRIDORS } from './utils/jpRailTimetable';
import {
  decodeAllRailways,
  decodeExpresswaysGeo,
  decodeFutureInfra,
  decodeRailGeo,
  normalizeAllStations,
  sliceTrackBetween,
} from './utils/polylineCodec';

// Lazy-loaded full-page views, 3D WebGL engine, secondary drawers & modals (code-split via Vite manualChunks)
const JPMap3DCanvas = lazy(() => import('./components/JPMap3DCanvas'));
const CheckinHubView = lazy(() => import('./components/CheckinHubView'));
const DisasterCommandView = lazy(() => import('./components/DisasterCommandView'));
const ComparisonView = lazy(() => import('./components/ComparisonView'));
const SmartFinderView = lazy(() => import('./components/SmartFinderView'));
const AnalyticsView = lazy(() => import('./components/AnalyticsView'));
const CommandPalette = lazy(() => import('./components/CommandPalette'));
const CheckinModal = lazy(() => import('./components/CheckinModal'));
const RideRecordModal = lazy(() => import('./components/RideRecordModal'));
const ExportReportModal = lazy(() => import('./components/ExportReportModal'));
const ChangelogModal = lazy(() => import('./components/ChangelogModal'));
const AirportDrawer = lazy(() => import('./components/AirportDrawer'));
const CityAlertsDrawer = lazy(() => import('./components/CityAlertsDrawer'));
const EventsDrawer = lazy(() => import('./components/EventsDrawer'));
const ExpresswaysDrawer = lazy(() => import('./components/ExpresswaysDrawer'));
const InspectorDrawer = lazy(() => import('./components/InspectorDrawer'));
const JourneyPlannerDrawer = lazy(() => import('./components/JourneyPlannerDrawer'));
const NearbyLocationDrawer = lazy(() => import('./components/NearbyLocationDrawer'));
const PoiDetailDrawer = lazy(() => import('./components/PoiDetailDrawer'));
const QuakeVolcanoDrawer = lazy(() => import('./components/QuakeVolcanoDrawer'));
const RouteSearchDrawer = lazy(() => import('./components/RouteSearchDrawer'));
const ShinkansenDrawer = lazy(() => import('./components/ShinkansenDrawer'));
const SkiSnowMarineDrawer = lazy(() => import('./components/SkiSnowMarineDrawer'));
const SmartOutdoorDrawer = lazy(() => import('./components/SmartOutdoorDrawer'));
const TravelToolkitDrawer = lazy(() => import('./components/TravelToolkitDrawer'));
const WeatherForecastDrawer = lazy(() => import('./components/WeatherForecastDrawer'));

// All 65 map overlays strictly default to false (Clean-Start Invariant)
const DEFAULT_OVERLAYS = {
  checkin_castles: false,
  checkin_visited: false,
  geology_map: false,
  ground_amplification: false,
  active_faults: false,
  seismic_prob: false,
  earthquakes: false,
  volcanoes: false,
  jma_warnings: false,
  hazard_tsunami: false,
  hazard_flood: false,
  hazard_landslide: false,
  evacuation_shelters: false,
  nuclear: false,
  hospitals: false,
  power_grid: false,
  rain_radar: false,
  himawari: false,
  amedas: false,
  aqi_stations: false,
  marine_buoys: false,
  shinkansen: false,
  live_trains: false,
  urban_rail: false,
  limited_express: false,
  all_railways: false,
  lrt_tram: false,
  monorail_agt: false,
  cable_lrt_other: false,
  rail_construction: false,
  rail_planned: false,
  rail_alerts: false,
  expressways: false,
  road_construction: false,
  road_planned: false,
  sa_pa: false,
  michi_no_eki: false,
  fuel_stations: false,
  ev_chargers: false,
  airports: false,
  ferries: false,
  cruise_ports: false,
  ev_energy: false,
  public_toilets: false,
  water_stations: false,
  shopping_malls: false,
  hotels_stays: false,
  convenience_stores: false,
  restaurants_dining: false,
  cafes_sweets: false,
  supermarkets_drugs: false,
  live_news: false,
  live_webcams: false,
  universities: false,
  shopping_districts: false,
  gourmet_markets: false,
  attractions: false,
  onsen_ski: false,
  mountains: false,
  events: false,
  outdoor_trails: false,
  sakura_koyo: false,
  highway_buses: false,
  domestic_flights: false,
  city_water_transit: false,
};

const ALL_RAIL_CATS = ['shinkansen', 'jr', 'metro', 'private', 'third_sector', 'lrt_tram', 'cable_ropeway', 'mono_other'];

const AMENITY_FILES = {
  michi_no_eki: './data/jp-michi-no-eki.json?v=1',
  fuel_stations: './data/jp-fuel-stations.json?v=1',
  ev_chargers: './data/jp-ev-chargers.json?v=1',
  public_toilets: './data/jp-toilets.json?v=1',
  water_stations: './data/jp-water-stations.json?v=1',
  shopping_malls: './data/jp-malls.json?v=1',
  hotels_stays: './data/jp-hotels.json?v=1',
  convenience_stores: './data/jp-konbini.json?v=1',
  restaurants_dining: './data/jp-restaurants.json?v=1',
  cafes_sweets: './data/jp-cafes.json?v=1',
  supermarkets_drugs: './data/jp-super-drugs.json?v=1',
};

export default function App() {
  const [lang, setLang] = useState(() => {
    try {
      const saved = localStorage.getItem('jp_infomap_lang');
      return saved === 'zh' || saved === 'ja' || saved === 'en' ? saved : 'zh';
    } catch {
      return 'zh';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('jp_infomap_lang', lang);
    } catch {
      // ignore storage errors
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang === 'ja' ? 'ja' : lang === 'zh' ? 'zh-Hant' : 'en';
      document.title = tr(
        lang,
        '日脈通 JP Pulse — 日本實時地理・鐵道與防災圖譜',
        '日脈通 JP Pulse — 日本全国リアルタイムGIS・鉄道・防災アトラス',
        'JP Pulse — Japan Live GIS, Rail & Disaster Atlas'
      );
    }
  }, [lang]);

  const [activeView, setActiveView] = useState('map'); // 'map' | 'command' | 'compare' | 'finder' | 'analytics'
  const [lastAnalyticsView, setLastAnalyticsView] = useState('command');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const [sidebarSearchSignal, setSidebarSearchSignal] = useState(0);
  const [toolsHubMode, setToolsHubMode] = useState(null); // null | 'transit' | 'life'
  const [drawerSheetMode, setDrawerSheetMode] = useState('normal'); // 'normal' | 'expanded' | 'peek'

  const [activeMetric, setActiveMetric] = useState('none');
  const [basemap, setBasemap] = useState('gsi_pale');
  const [mapMode, setMapMode] = useState(() => {
    try {
      return localStorage.getItem('jp_pulse_map_mode') === '3d' ? '3d' : '2d';
    } catch {
      return '2d';
    }
  });
  const mapViewRef = useRef({ lat: 36.4, lng: 137.8, zoom: 5.5 });
  const [syncedMapView, setSyncedMapView] = useState({ lat: 36.4, lng: 137.8, zoom: 5.5 });
  const [camera3DPreset, setCamera3DPreset] = useState(null);

  const handleMapViewChange = useCallback((view) => {
    if (view && Number.isFinite(view.lat) && Number.isFinite(view.lng)) {
      mapViewRef.current = view;
    }
  }, []);

  const handleSetMapMode = useCallback(
    (nextMode) => {
      const mode = nextMode === '3d' ? '3d' : '2d';
      setSyncedMapView(mapViewRef.current);
      setMapMode(mode);
      if (mode === '2d' && basemap === 'vector_3d') {
        setBasemap('gsi_pale');
      }
      try {
        localStorage.setItem('jp_pulse_map_mode', mode);
      } catch {
        // ignore storage errors
      }
    },
    [basemap]
  );

  const handleFly3DPreset = useCallback((preset) => {
    if (!preset) return;
    setSyncedMapView({ lat: preset.lat, lng: preset.lng, zoom: (preset.zoom || 12) + 0.7 });
    setMapMode('3d');
    setCamera3DPreset({ ...preset, ts: Date.now() });
    try {
      localStorage.setItem('jp_pulse_map_mode', '3d');
    } catch {
      // ignore storage errors
    }
  }, []);

  const [overlays, setOverlays] = useState(() => ({ ...DEFAULT_OVERLAYS }));
  const [activeScenario, setActiveScenario] = useState('clean');
  const [selectedShinkansen, setSelectedShinkansen] = useState(() => ALL_SHINKANSEN_LINES.map((l) => l.code));
  const [selectedRailCats, setSelectedRailCats] = useState(() => [...ALL_RAIL_CATS]);
  const [measureMode, setMeasureMode] = useState(false);

  const [prefGeoJson, setPrefGeoJson] = useState(null);
  const [railGeo, setRailGeo] = useState(null);
  const [expresswaysGeo, setExpresswaysGeo] = useState(null);
  const [allRailwaysData, setAllRailwaysData] = useState(null);
  const [allStationsData, setAllStationsData] = useState(null);
  const [futureInfraData, setFutureInfraData] = useState(null);
  const [loadingFutureInfra, setLoadingFutureInfra] = useState(false);
  const futureInfraLoadedRef = useRef(false);
  const [geoSeismicData, setGeoSeismicData] = useState(null);
  const [loadingAllRail, setLoadingAllRail] = useState(false);
  const allRailLoadedRef = useRef(false);
  const [amenityData, setAmenityData] = useState({});
  const [loadingAmenities, setLoadingAmenities] = useState({});
  const amenityLoadedRef = useRef({});
  const [liveData, setLiveData] = useState(null);
  const [cityLive, setCityLive] = useState(null);
  const [transitLive, setTransitLive] = useState(null);
  const [marineLive, setMarineLive] = useState(null);
  const [skiSnowLive, setSkiSnowLive] = useState(null);
  const [jpyRates, setJpyRates] = useState(null);
  const [loadingLive, setLoadingLive] = useState(true);

  const [selectedPrefId, setSelectedPrefId] = useState(null);
  const [selectedStationId, setSelectedStationId] = useState(null);
  const [selectedPoi, setSelectedPoi] = useState(null);
  const [poiExpanded, setPoiExpanded] = useState(false);
  const [trackedVehicleId, setTrackedVehicleId] = useState(null);
  const [followVehicle, setFollowVehicle] = useState(true);

  const [showAlertsDrawer, setShowAlertsDrawer] = useState(false);
  const [alertsTab, setAlertsTab] = useState('news');
  const [showQuakeDrawer, setShowQuakeDrawer] = useState(false);
  const [showWeatherDrawer, setShowWeatherDrawer] = useState(false);
  const [showJourneyDrawer, setShowJourneyDrawer] = useState(false);
  const [journeyInitOrigin, setJourneyInitOrigin] = useState(null);
  const [journeyInitDest, setJourneyInitDest] = useState(null);
  const [showRouteSearchDrawer, setShowRouteSearchDrawer] = useState(false);
  const [showExpresswaysDrawer, setShowExpresswaysDrawer] = useState(false);
  const [expresswaysTab, setExpresswaysTab] = useState('expressways');
  const [showAirportDrawer, setShowAirportDrawer] = useState(false);
  const [showNearbyDrawer, setShowNearbyDrawer] = useState(false);
  const [showEventsDrawer, setShowEventsDrawer] = useState(false);
  const [showToolkitDrawer, setShowToolkitDrawer] = useState(false);
  const [showOutdoorDrawer, setShowOutdoorDrawer] = useState(false);
  const [showSkiMarineDrawer, setShowSkiMarineDrawer] = useState(false);

  const [activeRouteOverlay, setActiveRouteOverlay] = useState(null);
  const [activeTrailOverlay, setActiveTrailOverlay] = useState(null);
  const [flyTarget, setFlyTarget] = useState(null);
  const [userLocation, setUserLocation] = useState(null);
  const [compareIds, setCompareIds] = useState([13, 27, 1]);

  const [changelogModal, setChangelogModal] = useState({ open: false, tab: 'changelog' });
  const [hasUnreadVersion, setHasUnreadVersion] = useState(() => {
    try {
      return localStorage.getItem('jp_infomap_seen_ver') !== APP_VERSION;
    } catch {
      return true;
    }
  });

  // ── Japan Travel Check-in & Personal Rail Travel Footprint State (v4.0.0) ───
  const [checkinVisits, setCheckinVisits] = useState(() => readCheckins());
  const [railTravel, setRailTravel] = useState(() => readRailTravel());
  const [checkinCatalog, setCheckinCatalog] = useState(null);
  const [loadingCheckinCatalog, setLoadingCheckinCatalog] = useState(false);
  const checkinCatalogLoadedRef = useRef(false);
  const [checkinSubTab, setCheckinSubTab] = useState('overview');
  const [checkinActiveModule, setCheckinActiveModule] = useState(null);
  const [checkinModal, setCheckinModal] = useState({ open: false, spot: null, existingVisit: null });
  const [rideModal, setRideModal] = useState({ open: false, initialLine: null });
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [cmdkOpen, setCmdkOpen] = useState(false);

  useEffect(() => {
    writeCheckins(checkinVisits);
  }, [checkinVisits]);

  useEffect(() => {
    writeRailTravel(railTravel);
  }, [railTravel]);

  const ensureCheckinCatalogLoaded = useCallback(() => {
    if (checkinCatalogLoadedRef.current) return;
    checkinCatalogLoadedRef.current = true;
    setLoadingCheckinCatalog(true);
    fetch('./data/jp-checkin-catalog.json?v=2')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => {
        setCheckinCatalog(json);
      })
      .catch((err) => {
        console.error('Failed to load JP check-in catalog JSON:', err);
        checkinCatalogLoadedRef.current = false;
      })
      .finally(() => setLoadingCheckinCatalog(false));
  }, []);

  // Load check-in catalog lazily when entering check-in hub, toggling castle/visit overlays, or opening ⌘K/export
  useEffect(() => {
    if (
      activeView === 'checkin' ||
      overlays.checkin_castles ||
      overlays.checkin_visited ||
      cmdkOpen ||
      exportModalOpen
    ) {
      ensureCheckinCatalogLoaded();
    }
  }, [activeView, overlays.checkin_castles, overlays.checkin_visited, cmdkOpen, exportModalOpen, ensureCheckinCatalogLoaded]);

  // Global ⌘K / Ctrl+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdkOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleOpenCheckinModal = useCallback((spot, existingVisit = null) => {
    if (!spot) return;
    ensureCheckinCatalogLoaded();
    setCheckinModal({ open: true, spot, existingVisit });
  }, [ensureCheckinCatalogLoaded]);

  const handleSaveCheckinVisit = useCallback(
    (payload, existingVisit) => {
      if (existingVisit?.id) {
        setCheckinVisits((prev) =>
          prev.map((v) =>
            v.id === existingVisit.id
              ? {
                  ...v,
                  visitedDate: payload.visitedDate,
                  companions: payload.companions,
                  notes: payload.notes,
                  rating: payload.rating,
                  photoId: payload.photoId,
                }
              : v
          )
        );
        return { syncedCount: 0 };
      }
      const res = createVisitWithCanonicalSync(checkinVisits, payload, checkinCatalog);
      setCheckinVisits(res.nextVisits);
      return { syncedCount: res.syncedCount };
    },
    [checkinVisits, checkinCatalog]
  );

  const handleDeleteCheckinVisit = useCallback(
    (visitId) => {
      const target = checkinVisits.find((v) => v.id === visitId);
      if (target?.photoId) {
        deleteCheckinPhoto(target.photoId).catch(() => {});
      }
      setCheckinVisits((prev) => prev.filter((v) => v.id !== visitId));
      toast.info(tr(lang, '已移除打卡紀錄', 'チェックイン記録を削除しました', 'Check-in record deleted'));
    },
    [checkinVisits, lang]
  );

  const handleSaveRailRide = useCallback((ride) => {
    setRailTravel((prev) => ({
      ...prev,
      rides: [ride, ...(prev.rides || [])],
    }));
  }, []);

  const handleDeleteRailRide = useCallback((rideId) => {
    setRailTravel((prev) => ({
      ...prev,
      rides: (prev.rides || []).filter((r) => r.id !== rideId),
    }));
  }, []);

  const handleToggleFavoriteLine = useCallback((lineKey) => {
    setRailTravel((prev) => {
      const favs = prev.favorites || [];
      const next = favs.includes(lineKey) ? favs.filter((k) => k !== lineKey) : [lineKey, ...favs];
      return { ...prev, favorites: next };
    });
  }, []);

  const handleImportCheckinBackup = useCallback((visitsOrObj, maybeRail) => {
    const nextVisits = Array.isArray(visitsOrObj) ? visitsOrObj : visitsOrObj?.visits;
    const nextRail = Array.isArray(visitsOrObj) ? maybeRail : visitsOrObj?.railTravel;
    if (Array.isArray(nextVisits)) setCheckinVisits(nextVisits);
    if (nextRail && typeof nextRail === 'object') {
      setRailTravel({
        rides: Array.isArray(nextRail.rides) ? nextRail.rides : [],
        favorites: Array.isArray(nextRail.favorites) ? nextRail.favorites : [],
      });
    }
  }, []);

  const visitCountsByModule = useMemo(() => {
    const sets = {};
    for (const v of checkinVisits) {
      if (!sets[v.module]) sets[v.module] = new Set();
      sets[v.module].add(v.spotId);
    }
    return Object.fromEntries(Object.entries(sets).map(([k, s]) => [k, s.size]));
  }, [checkinVisits]);

  const uniqueCheckinCount = useMemo(
    () => Object.values(visitCountsByModule).reduce((a, b) => a + b, 0),
    [visitCountsByModule]
  );

  const checkinModuleCounts = useMemo(() => {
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

  const closeAllDrawers = useCallback(() => {
    setSelectedPrefId(null);
    setSelectedStationId(null);
    setSelectedPoi(null);
    setPoiExpanded(false);
    setShowAlertsDrawer(false);
    setShowQuakeDrawer(false);
    setShowWeatherDrawer(false);
    setShowJourneyDrawer(false);
    setShowRouteSearchDrawer(false);
    setShowExpresswaysDrawer(false);
    setShowAirportDrawer(false);
    setShowNearbyDrawer(false);
    setShowEventsDrawer(false);
    setShowToolkitDrawer(false);
    setShowOutdoorDrawer(false);
    setShowSkiMarineDrawer(false);
    setToolsHubMode(null);
    setDrawerSheetMode('normal');
  }, []);

  const switchView = useCallback((nextView) => {
    if (nextView === 'command' || nextView === 'compare' || nextView === 'finder' || nextView === 'analytics') {
      setLastAnalyticsView(nextView);
    }
    setToolsHubMode(null);
    setSidebarOpen(false);
    setActiveView(nextView);
  }, []);

  const handleToggleSidebar = useCallback(() => {
    setToolsHubMode(null);
    if (activeView !== 'map') {
      setActiveView('map');
      if (typeof window !== 'undefined' && window.innerWidth >= 1100) {
        setDesktopSidebarCollapsed(false);
      } else {
        setSidebarOpen(true);
      }
      return;
    }
    if (typeof window !== 'undefined' && window.innerWidth >= 1100) {
      setDesktopSidebarCollapsed((v) => !v);
    } else {
      setSidebarOpen((v) => !v);
    }
  }, [activeView]);

  const loadAllLive = useCallback(async () => {
    setLoadingLive(true);
    try {
      const cl = await fetchJpCityLiveSnapshot();
      setCityLive(cl);
      const skiResorts = ALL_JP_ONSEN_SKI.filter((x) => x.cat === 'ski');
      const [rt, mar, ski, fx] = await Promise.allSettled([
        fetchAllJpRealtimeData(cl),
        fetchJapanMarineLive(JP_MARINE_POINTS),
        fetchJapanSkiSnowLive(skiResorts),
        fetchLiveJpyRates(cl?.jpyRates),
      ]);
      if (rt.status === 'fulfilled' && rt.value) setLiveData(rt.value);
      if (mar.status === 'fulfilled' && mar.value) setMarineLive(mar.value);
      if (ski.status === 'fulfilled' && ski.value) setSkiSnowLive(ski.value);
      if (fx.status === 'fulfilled' && fx.value) setJpyRates(fx.value);
    } catch (err) {
      console.error('JP live data refresh failed:', err);
    } finally {
      setLoadingLive(false);
    }
  }, []);

  const ensureAllRailLoaded = useCallback(() => {
    if (allRailLoadedRef.current) return;
    allRailLoadedRef.current = true;
    setLoadingAllRail(true);
    Promise.all([
      fetch('./data/jp-all-railways.json?v=7').then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      }),
      fetch('./data/jp-all-stations.json?v=7').then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      }),
    ])
      .then(([railJson, stJson]) => {
        setAllRailwaysData(decodeAllRailways(railJson));
        setAllStationsData(normalizeAllStations(stJson));
      })
      .catch((err) => {
        console.error('Failed to load all-Japan rail/stations JSON:', err);
        allRailLoadedRef.current = false;
      })
      .finally(() => setLoadingAllRail(false));
  }, []);

  const ensureFutureInfraLoaded = useCallback(() => {
    if (futureInfraLoadedRef.current) return;
    futureInfraLoadedRef.current = true;
    setLoadingFutureInfra(true);
    fetch('./data/jp-future-infra.json?v=1')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => {
        setFutureInfraData(decodeFutureInfra(json));
      })
      .catch((err) => {
        console.error('Failed to load JP future rail/road JSON:', err);
        futureInfraLoadedRef.current = false;
      })
      .finally(() => setLoadingFutureInfra(false));
  }, []);

  const ensureAmenityLoaded = useCallback((key) => {
    const url = AMENITY_FILES[key];
    if (!url || amenityLoadedRef.current[key]) return;
    amenityLoadedRef.current[key] = true;
    setLoadingAmenities((p) => ({ ...p, [key]: true }));
    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => {
        setAmenityData((p) => ({ ...p, [key]: json }));
      })
      .catch((err) => {
        console.error(`Failed to load amenity ${key}:`, err);
        amenityLoadedRef.current[key] = false;
      })
      .finally(() => {
        setLoadingAmenities((p) => ({ ...p, [key]: false }));
      });
  }, []);

  const handleEnsureSearchDataLoaded = useCallback(() => {
    ensureAllRailLoaded();
    ensureFutureInfraLoaded();
    ensureAmenityLoaded('michi_no_eki');
    ensureAmenityLoaded('shopping_malls');
    ensureAmenityLoaded('hotels_stays');
  }, [ensureAllRailLoaded, ensureFutureInfraLoaded, ensureAmenityLoaded]);

  useEffect(() => {
    fetch('./data/jp-47-prefectures.geojson?v=1')
      .then((r) => r.json())
      .then((gj) => setPrefGeoJson(gj))
      .catch((err) => console.error('Failed to load 47-pref GeoJSON:', err));
    fetch('./data/jp-rail-geo.json?v=6')
      .then((r) => r.json())
      .then((rg) => setRailGeo(decodeRailGeo(rg)))
      .catch((err) => console.error('Failed to load JP curved rail JSON:', err));
    fetch('./data/jp-expressways-geo.json?v=5')
      .then((r) => r.json())
      .then((eg) => setExpresswaysGeo(decodeExpresswaysGeo(eg)))
      .catch((err) => console.error('Failed to load JP expressways JSON:', err));

    fetch('./data/jp-geo-seismic.json?v=1')
      .then((r) => r.json())
      .then((gd) => setGeoSeismicData(gd))
      .catch((err) => console.error('Failed to load JP geo-seismic JSON:', err));
  }, []);

  const handleSetOverlays = useCallback((updater) => {
    setOverlays((prev) => (typeof updater === 'function' ? updater(prev) : updater));
  }, []);

  // Poll real free Japan transit APIs (ADS-B aircraft + JR West v3 + ODPT Toei v4) while live_trains is ON
  useEffect(() => {
    if (!overlays.live_trains) return undefined;
    let cancelled = false;
    const poll = () => {
      fetchJpTransitLive()
        .then((snap) => {
          if (!cancelled && snap) setTransitLive(snap);
        })
        .catch(() => {});
    };
    poll();
    const tid = setInterval(poll, 35000);
    return () => {
      cancelled = true;
      clearInterval(tid);
    };
  }, [overlays.live_trains]);

  useEffect(() => {
    if (
      overlays.all_railways ||
      overlays.lrt_tram ||
      overlays.monorail_agt ||
      overlays.cable_lrt_other ||
      overlays.urban_rail ||
      overlays.limited_express ||
      showJourneyDrawer ||
      showRouteSearchDrawer ||
      Boolean(activeTrailOverlay?.lineName) ||
      Boolean(selectedStationId && poiExpanded) ||
      Boolean(selectedPoi?.category === 'all_rail_stations' && poiExpanded)
    ) {
      ensureAllRailLoaded();
    }
  }, [
    overlays.all_railways,
    overlays.lrt_tram,
    overlays.monorail_agt,
    overlays.cable_lrt_other,
    overlays.urban_rail,
    overlays.limited_express,
    showJourneyDrawer,
    showRouteSearchDrawer,
    activeTrailOverlay,
    selectedStationId,
    selectedPoi,
    poiExpanded,
    ensureAllRailLoaded,
  ]);

  useEffect(() => {
    if (
      overlays.rail_construction ||
      overlays.rail_planned ||
      overlays.road_construction ||
      overlays.road_planned
    ) {
      ensureFutureInfraLoaded();
    }
  }, [
    overlays.rail_construction,
    overlays.rail_planned,
    overlays.road_construction,
    overlays.road_planned,
    ensureFutureInfraLoaded,
  ]);

  useEffect(() => {
    const flags = [
      ['michi_no_eki', overlays.michi_no_eki],
      ['fuel_stations', overlays.fuel_stations],
      ['ev_chargers', overlays.ev_chargers],
      ['public_toilets', overlays.public_toilets],
      ['water_stations', overlays.water_stations],
      ['shopping_malls', overlays.shopping_malls],
      ['hotels_stays', overlays.hotels_stays],
      ['convenience_stores', overlays.convenience_stores],
      ['restaurants_dining', overlays.restaurants_dining],
      ['cafes_sweets', overlays.cafes_sweets],
      ['supermarkets_drugs', overlays.supermarkets_drugs],
    ];
    flags.forEach(([k, on]) => {
      if (on) ensureAmenityLoaded(k);
    });
  }, [
    overlays.michi_no_eki,
    overlays.fuel_stations,
    overlays.ev_chargers,
    overlays.public_toilets,
    overlays.water_stations,
    overlays.shopping_malls,
    overlays.hotels_stays,
    overlays.convenience_stores,
    overlays.restaurants_dining,
    overlays.cafes_sweets,
    overlays.supermarkets_drugs,
    ensureAmenityLoaded,
  ]);

  useEffect(() => {
    const tid = setTimeout(() => {
      loadAllLive();
    }, 0);
    const timer = setInterval(loadAllLive, 4 * 60 * 1000);
    return () => {
      clearTimeout(tid);
      clearInterval(timer);
    };
  }, [loadAllLive]);

  const enrichedPrefectures = useMemo(() => {
    const marineByPref = {};
    Object.values(marineLive || {}).forEach((m) => {
      if (m?.prefId && m?.waveHeightM != null) marineByPref[m.prefId] = m.waveHeightM;
    });
    return JP_PREFECTURES.map((p) => {
      const am = liveData?.amedas?.byPref?.[p.id];
      const aq = liveData?.aqiByPref?.[p.id];
      const w = liveData?.warningsByPref?.[p.id];
      return {
        ...p,
        liveTemp: am?.temp ?? null,
        liveRain1h: am?.rain1h ?? 0,
        liveWind: am?.wind ?? null,
        liveSnow: am?.snow ?? 0,
        liveAqi: aq?.usAqi ?? null,
        livePm25: aq?.pm25 ?? null,
        liveAlertLevel: w?.maxSev ?? 0,
        liveWaveHeight: marineByPref[p.id] ?? null,
        quakeProb30y: geoSeismicData?.prefProb47?.[p.id]?.p30_6l ?? null,
        quakeProb30y5u: geoSeismicData?.prefProb47?.[p.id]?.p30_5u ?? null,
        quakeProb30y6u: geoSeismicData?.prefProb47?.[p.id]?.p30_6u ?? null,
        groundAmpArv: geoSeismicData?.prefProb47?.[p.id]?.arv ?? null,
        geoProfile: geoSeismicData?.prefProb47?.[p.id] ?? null,
      };
    });
  }, [liveData, marineLive, geoSeismicData]);

  const selectedPrefEntity = useMemo(
    () => enrichedPrefectures.find((p) => p.id === selectedPrefId) || null,
    [enrichedPrefectures, selectedPrefId]
  );

  const handleApplyScenario = useCallback((scOrId) => {
    const sc = typeof scOrId === 'string' ? SCENARIOS.find((item) => item.id === scOrId) : scOrId;
    if (!sc) return;
    setActiveScenario(sc.id);
    setActiveMetric(sc.metric || 'none');
    setOverlays({ ...DEFAULT_OVERLAYS, ...(sc.overlays || {}) });
    setSidebarOpen(false);
  }, []);

  const handleClearAllLayers = useCallback(() => {
    setActiveScenario('clean');
    setActiveMetric('none');
    setOverlays({ ...DEFAULT_OVERLAYS });
    setActiveRouteOverlay(null);
    setActiveTrailOverlay(null);
  }, []);

  const handleSelectPrefecture = useCallback(
    (pid) => {
      closeAllDrawers();
      setSelectedPrefId(pid);
    },
    [closeAllDrawers]
  );

  const handleSelectPoi = useCallback((poi, expandNow = false) => {
    setSelectedPrefId(null);
    setSelectedStationId(null);
    setShowAlertsDrawer(false);
    setShowQuakeDrawer(false);
    setShowWeatherDrawer(false);
    setShowJourneyDrawer(false);
    setShowRouteSearchDrawer(false);
    setShowExpresswaysDrawer(false);
    setShowAirportDrawer(false);
    setShowNearbyDrawer(false);
    setShowEventsDrawer(false);
    setShowToolkitDrawer(false);
    setShowOutdoorDrawer(false);
    setShowSkiMarineDrawer(false);
    setToolsHubMode(null);
    setDrawerSheetMode('normal');
    setSelectedPoi(poi);
    setPoiExpanded(Boolean(expandNow));
  }, []);

  const handleSelectShinkansenStation = useCallback((stId, expandNow = false) => {
    setSelectedPrefId(null);
    setSelectedPoi(null);
    setShowAlertsDrawer(false);
    setShowQuakeDrawer(false);
    setShowWeatherDrawer(false);
    setShowJourneyDrawer(false);
    setShowRouteSearchDrawer(false);
    setShowExpresswaysDrawer(false);
    setShowAirportDrawer(false);
    setShowNearbyDrawer(false);
    setShowEventsDrawer(false);
    setShowToolkitDrawer(false);
    setShowOutdoorDrawer(false);
    setShowSkiMarineDrawer(false);
    setToolsHubMode(null);
    setDrawerSheetMode('normal');
    setSelectedStationId(stId);
    setPoiExpanded(Boolean(expandNow));
  }, []);

  const handleSelectRailStation = useCallback((stObj, expandNow = true) => {
    if (!stObj) return;
    ensureAllRailLoaded();
    setSelectedPrefId(null);
    setSelectedStationId(null);
    setShowAlertsDrawer(false);
    setShowQuakeDrawer(false);
    setShowWeatherDrawer(false);
    setShowJourneyDrawer(false);
    setShowRouteSearchDrawer(false);
    setShowExpresswaysDrawer(false);
    setShowAirportDrawer(false);
    setShowNearbyDrawer(false);
    setShowEventsDrawer(false);
    setShowToolkitDrawer(false);
    setShowOutdoorDrawer(false);
    setShowSkiMarineDrawer(false);
    setToolsHubMode(null);
    setDrawerSheetMode('normal');
    setSelectedPoi({
      ...stObj,
      zh: stObj.zh || `${stObj.name}駅`,
      ja: stObj.ja || `${stObj.name}駅`,
      en: stObj.en || (stObj.nameEn ? `${stObj.nameEn} Station` : `${stObj.name} Station`),
      category: 'all_rail_stations',
    });
    setPoiExpanded(Boolean(expandNow));
    if (Number.isFinite(stObj.lat) && Number.isFinite(stObj.lng)) {
      setFlyTarget({ lat: stObj.lat, lng: stObj.lng, zoom: 13, ts: Date.now() });
    }
  }, [ensureAllRailLoaded]);

  const handleFocusRailLine = useCallback(
    (line) => {
      if (!line) return;
      ensureAllRailLoaded();
      setActiveTrailOverlay({ segments: line.s, color: line.col, lineName: line.n, lineObj: line });
      const bb = line.bb;
      const lat = bb ? (bb[0] + bb[2]) / 2 : 35.68;
      const lng = bb ? (bb[1] + bb[3]) / 2 : 139.77;
      handleSelectPoi(
        {
          ...line,
          zh: line.n,
          ja: line.n,
          en: `${line.n} (${line.o})`,
          category: 'all_railways',
          lat,
          lng,
        },
        true
      );
    },
    [ensureAllRailLoaded, handleSelectPoi]
  );

  const handleExpandPoi = useCallback(() => {
    setPoiExpanded(true);
  }, []);

  const handleHighlightTrainRoute = useCallback(
    (lineInfo, dep = null) => {
      if (!lineInfo) return;
      const stopsToPlot =
        dep?.route?.stops?.filter((s) => s.relPos !== 'before') ||
        lineInfo.orderedStations ||
        [];

      if (lineInfo.urbanCode || lineInfo.lexId) {
        const firstSt = stopsToPlot[0];
        const lastSt = stopsToPlot[stopsToPlot.length - 1];
        const geoEntry = lineInfo.urbanCode
          ? railGeo?.urban?.[lineInfo.urbanCode]
          : railGeo?.limited_express?.[lineInfo.lexId];
        let slicedLegs = [];
        if (lineInfo.urbanCode === 'NARITA_EXP' && geoEntry?.segments?.length >= 2) {
          const isShjPt = (st) => st && (/新宿|渋谷/.test(st.name || '') || st.id === 'nx_shj' || st.id === 'nx_shb');
          const isSpurEnd = (st) => isShjPt(st) || st?.name === '品川' || st?.id === 'nx_shg';
          if (dep && firstSt && lastSt && (isShjPt(firstSt) || isShjPt(lastSt))) {
            if (isSpurEnd(firstSt) && isSpurEnd(lastSt)) {
              const sSpur = sliceTrackBetween(geoEntry.segments[1], [firstSt.lat, firstSt.lng], [lastSt.lat, lastSt.lng]);
              if (sSpur?.length >= 2) slicedLegs.push(sSpur);
            } else {
              const westEnd = isShjPt(firstSt) ? firstSt : lastSt;
              const eastEnd = isShjPt(firstSt) ? lastSt : firstSt;
              const sSpur = sliceTrackBetween(geoEntry.segments[1], [westEnd.lat, westEnd.lng], [35.62846, 139.73908]);
              const sMain =
                geoEntry.continuous?.length >= 2
                  ? sliceTrackBetween(geoEntry.continuous, [35.62846, 139.73908], [eastEnd.lat, eastEnd.lng])
                  : null;
              if (sSpur?.length >= 2) slicedLegs.push(sSpur);
              if (sMain?.length >= 2) slicedLegs.push(sMain);
            }
          } else if (dep && firstSt && lastSt && geoEntry.continuous?.length >= 2) {
            const sMain = sliceTrackBetween(geoEntry.continuous, [firstSt.lat, firstSt.lng], [lastSt.lat, lastSt.lng]);
            if (sMain?.length >= 2) slicedLegs.push(sMain);
          } else {
            slicedLegs = geoEntry.segments;
          }
        } else if (dep && firstSt && lastSt && geoEntry?.continuous?.length >= 2) {
          const s0 = sliceTrackBetween(geoEntry.continuous, [firstSt.lat, firstSt.lng], [lastSt.lat, lastSt.lng]);
          if (s0?.length >= 2) slicedLegs.push(s0);
        }
        if (!slicedLegs.length && geoEntry?.segments?.length) {
          slicedLegs = geoEntry.segments;
        }
        if (!slicedLegs.length && stopsToPlot.length >= 2) {
          slicedLegs = [stopsToPlot.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng)).map((s) => [s.lat, s.lng])];
        }
        const trainTitle = dep
          ? `${dep.service} · ${firstSt?.name || ''}→${dep.destination}`
          : lineInfo.lineName;
        setActiveTrailOverlay({
          segments: slicedLegs,
          color: dep?.serviceColor || lineInfo.color,
          lineName: lineInfo.lineName,
          trainTitle,
          stops: stopsToPlot,
          preserveZoom: true,
        });
        return;
      }

      if (lineInfo.code) {
        const code = lineInfo.code;
        const junctions = {
          HOKKAIDO: { leg1: 'TOHOKU', leg2: 'HOKKAIDO', junction: 'SHINAOMORI' },
          JOETSU: { leg1: 'TOHOKU', leg2: 'JOETSU', junction: 'OMIYA' },
          YAMAGATA: { leg1: 'TOHOKU', leg2: 'YAMAGATA', junction: 'FUKUSHIMA' },
          AKITA: { leg1: 'TOHOKU', leg2: 'AKITA', junction: 'MORIOKA' },
        };

        let slicedLegs = [];
        const firstSt = stopsToPlot[0];
        const lastSt = stopsToPlot[stopsToPlot.length - 1];
        const shkGeo = railGeo?.shinkansen;

        const sliceHokurikuLegs = (stA, stB) => {
          const outLegs = [];
          const corr = SHINKANSEN_FULL_CORRIDORS.HOKURIKU || [];
          const omiyaIdx = corr.indexOf('OMIYA');
          const takasakiIdx = corr.indexOf('TAKASAKI');
          const tokyoSt = SHINKANSEN_STATIONS.TOKYO;
          const omiyaSt = SHINKANSEN_STATIONS.OMIYA;
          const takasakiSt = SHINKANSEN_STATIONS.TAKASAKI;
          const idxA = corr.indexOf(stA?.id);
          const idxB = corr.indexOf(stB?.id);
          if (idxA >= 0 && idxB >= 0 && omiyaIdx >= 0 && takasakiIdx >= 0 && omiyaSt && takasakiSt) {
            const lo = Math.min(idxA, idxB);
            const hi = Math.max(idxA, idxB);
            const head = idxA <= idxB ? stA : stB;
            const tail = idxA <= idxB ? stB : stA;
            if (lo < omiyaIdx) {
              const s1 = sliceTrackBetween(
                shkGeo.TOHOKU?.continuous,
                [head.lat, head.lng],
                hi <= omiyaIdx ? [tail.lat, tail.lng] : [omiyaSt.lat, omiyaSt.lng]
              );
              if (s1?.length >= 2) outLegs.push(s1);
            }
            if (lo < takasakiIdx && hi > omiyaIdx) {
              const s2 = sliceTrackBetween(
                shkGeo.JOETSU?.continuous,
                lo <= omiyaIdx ? [omiyaSt.lat, omiyaSt.lng] : [head.lat, head.lng],
                hi >= takasakiIdx ? [takasakiSt.lat, takasakiSt.lng] : [tail.lat, tail.lng]
              );
              if (s2?.length >= 2) outLegs.push(s2);
            }
            if (hi > takasakiIdx) {
              const s3 = sliceTrackBetween(
                shkGeo.HOKURIKU?.continuous,
                lo <= takasakiIdx ? [takasakiSt.lat, takasakiSt.lng] : [head.lat, head.lng],
                [tail.lat, tail.lng]
              );
              if (s3?.length >= 2) outLegs.push(s3);
            }
          } else if (tokyoSt && omiyaSt && takasakiSt) {
            const s1 = sliceTrackBetween(shkGeo.TOHOKU?.continuous, [tokyoSt.lat, tokyoSt.lng], [omiyaSt.lat, omiyaSt.lng]);
            const s2 = sliceTrackBetween(shkGeo.JOETSU?.continuous, [omiyaSt.lat, omiyaSt.lng], [takasakiSt.lat, takasakiSt.lng]);
            if (s1?.length >= 2) outLegs.push(s1);
            if (s2?.length >= 2) outLegs.push(s2);
            if (shkGeo.HOKURIKU?.segments?.length) outLegs.push(...shkGeo.HOKURIKU.segments);
          }
          return outLegs;
        };

        if (dep && firstSt && lastSt && shkGeo) {
          if (code === 'HOKURIKU') {
            slicedLegs = sliceHokurikuLegs(firstSt, lastSt);
          } else {
            const splitCfg = junctions[code];
            if (splitCfg) {
              const corr = SHINKANSEN_FULL_CORRIDORS[code] || [];
              const jIdx = corr.indexOf(splitCfg.junction);
              const jSt = SHINKANSEN_STATIONS[splitCfg.junction];
              const idxA = corr.indexOf(firstSt.id);
              const idxB = corr.indexOf(lastSt.id);
              const lo = idxA >= 0 && idxB >= 0 ? Math.min(idxA, idxB) : -1;
              const hi = idxA >= 0 && idxB >= 0 ? Math.max(idxA, idxB) : -1;
              if (jIdx >= 0 && lo >= 0 && hi >= 0 && jSt) {
                if (hi <= jIdx) {
                  const s1 = sliceTrackBetween(shkGeo[splitCfg.leg1]?.continuous, [firstSt.lat, firstSt.lng], [lastSt.lat, lastSt.lng]);
                  if (s1?.length >= 2) slicedLegs.push(s1);
                } else if (lo >= jIdx) {
                  const s2 = sliceTrackBetween(shkGeo[splitCfg.leg2]?.continuous, [firstSt.lat, firstSt.lng], [lastSt.lat, lastSt.lng]);
                  if (s2?.length >= 2) slicedLegs.push(s2);
                } else {
                  const headSt = idxA <= idxB ? firstSt : lastSt;
                  const tailSt = idxA <= idxB ? lastSt : firstSt;
                  const s1 = sliceTrackBetween(shkGeo[splitCfg.leg1]?.continuous, [headSt.lat, headSt.lng], [jSt.lat, jSt.lng]);
                  const s2 = sliceTrackBetween(shkGeo[splitCfg.leg2]?.continuous, [jSt.lat, jSt.lng], [tailSt.lat, tailSt.lng]);
                  if (s1?.length >= 2) slicedLegs.push(s1);
                  if (s2?.length >= 2) slicedLegs.push(s2);
                }
              }
            } else {
              const s0 = sliceTrackBetween(shkGeo[code]?.continuous, [firstSt.lat, firstSt.lng], [lastSt.lat, lastSt.lng]);
              if (s0?.length >= 2) slicedLegs.push(s0);
            }
          }
        }

        if (!slicedLegs.length && shkGeo) {
          if (code === 'HOKURIKU') {
            slicedLegs = sliceHokurikuLegs(SHINKANSEN_STATIONS.TOKYO, SHINKANSEN_STATIONS.TSURUGA);
          } else {
            const splitCfg = junctions[code];
            if (splitCfg && !dep) {
              const tokyoSt = SHINKANSEN_STATIONS.TOKYO;
              const jSt = SHINKANSEN_STATIONS[splitCfg.junction];
              const trunkSlice =
                tokyoSt && jSt
                  ? sliceTrackBetween(shkGeo[splitCfg.leg1]?.continuous, [tokyoSt.lat, tokyoSt.lng], [jSt.lat, jSt.lng])
                  : null;
              slicedLegs = [
                ...(trunkSlice?.length >= 2 ? [trunkSlice] : []),
                ...(shkGeo[code]?.segments || []),
              ];
            } else {
              slicedLegs = shkGeo[code]?.segments || [];
            }
          }
        }
        if (!slicedLegs.length && stopsToPlot.length >= 2) {
          slicedLegs = [stopsToPlot.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng)).map((s) => [s.lat, s.lng])];
        }

        const trainTitle = dep
          ? `${dep.service} · ${firstSt?.name || ''}→${dep.destination}`
          : lineInfo.lineName;
        setActiveTrailOverlay({
          segments: slicedLegs,
          color: dep?.serviceColor || lineInfo.color,
          trainTitle,
          isShinkansen: true,
          stops: stopsToPlot,
          lineObj: SHINKANSEN_LINE_BY_CODE[code],
          preserveZoom: true,
        });
        return;
      }

      if (lineInfo.lineObj?.s?.length) {
        const firstSt = stopsToPlot[0];
        const trainTitle = dep
          ? `${dep.service} · ${firstSt?.name || ''}→${dep.destination}`
          : lineInfo.lineName;
        setActiveTrailOverlay({
          segments: lineInfo.lineObj.s,
          color: dep?.serviceColor || lineInfo.color,
          lineName: lineInfo.lineName,
          trainTitle,
          stops: stopsToPlot,
          lineObj: lineInfo.lineObj,
          preserveZoom: true,
        });
      } else {
        ensureAllRailLoaded();
      }
    },
    [railGeo, ensureAllRailLoaded]
  );

  const handleFocusPoi = useCallback(
    (poi, layerKey) => {
      if (layerKey) setOverlays((p) => ({ ...p, [layerKey]: true }));
      handleSelectPoi(poi, true);
      if (Number.isFinite(poi?.lat) && Number.isFinite(poi?.lng)) {
        const z =
          layerKey === 'expressways'
            ? 8
            : poi?.category === 'subduction_zones'
            ? 7
            : poi?.category === 'active_faults'
            ? 9
            : 11;
        setFlyTarget({ lat: poi.lat, lng: poi.lng, zoom: z, ts: Date.now() });
      }
    },
    [handleSelectPoi]
  );

  const handleLocateMe = useCallback(() => {
    closeAllDrawers();
    setShowNearbyDrawer(true);
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          const inJapan = latitude >= 24 && latitude <= 46 && longitude >= 122 && longitude <= 146;
          if (inJapan) {
            setUserLocation({ lat: latitude, lng: longitude, label: tr(lang, 'GPS 實時位置', 'GPS 現在地', 'Live GPS') });
            setFlyTarget({ lat: latitude, lng: longitude, zoom: 11, ts: Date.now() });
          } else if (!userLocation) {
            setUserLocation({ lat: 35.6812, lng: 139.7671, label: tr(lang, '東京・丸之內', '東京・丸の内', 'Tokyo Marunouchi'), simulated: true });
            setFlyTarget({ lat: 35.6812, lng: 139.7671, zoom: 11, ts: Date.now() });
          }
        },
        () => {
          if (!userLocation) {
            setUserLocation({ lat: 35.6812, lng: 139.7671, label: tr(lang, '東京・丸之內', '東京・丸の内', 'Tokyo Marunouchi'), simulated: true });
            setFlyTarget({ lat: 35.6812, lng: 139.7671, zoom: 11, ts: Date.now() });
          }
        },
        { timeout: 4500 }
      );
    }
  }, [closeAllDrawers, lang, userLocation]);

  const handleSimulateLocation = useCallback((loc) => {
    setUserLocation({ ...loc, simulated: true });
    setFlyTarget({ lat: loc.lat, lng: loc.lng, zoom: 11, ts: Date.now() });
  }, []);

  const handleOpenChangelog = useCallback((tab = 'changelog') => {
    setChangelogModal({ open: true, tab });
    setHasUnreadVersion(false);
    try {
      localStorage.setItem('jp_infomap_seen_ver', APP_VERSION);
    } catch {
      // ignore
    }
  }, []);

  const activeDrawerName = showAlertsDrawer
    ? 'alerts'
    : showQuakeDrawer
    ? 'quake'
    : showWeatherDrawer
    ? 'weather'
    : showJourneyDrawer
    ? 'journey'
    : showRouteSearchDrawer
    ? 'route_search'
    : showExpresswaysDrawer
    ? 'expressways'
    : showAirportDrawer
    ? 'airport'
    : showNearbyDrawer
    ? 'nearby'
    : showEventsDrawer
    ? 'events'
    : showToolkitDrawer
    ? 'toolkit'
    : showOutdoorDrawer
    ? 'outdoor'
    : showSkiMarineDrawer
    ? 'ski_marine'
    : selectedStationId && poiExpanded
    ? 'shinkansen'
    : null;

  const liveNewsCount = cityLive?.liveNews?.length || 0;
  const activeLayerCount = Object.values(overlays).filter(Boolean).length;
  const effTrackedVehicleId = overlays.live_trains ? trackedVehicleId : null;
  const activeDrawerKey =
    selectedPoi && poiExpanded
      ? 'poi'
      : !selectedPoi && selectedStationId && poiExpanded
      ? 'shinkansen'
      : activeDrawerName || (selectedPrefEntity && !selectedPoi && !selectedStationId ? 'pref' : null);

  let rightDrawerNode = null;
  if (selectedPoi && poiExpanded) {
    rightDrawerNode = (
      <PoiDetailDrawer
        lang={lang}
        poi={selectedPoi}
        cityLive={cityLive}
        allRailwaysData={allRailwaysData}
        allStationsData={allStationsData}
        loadingAllRail={loadingAllRail}
        trackedVehicleId={effTrackedVehicleId}
        followVehicle={followVehicle}
        onToggleTrackVehicle={(id) => {
          if (effTrackedVehicleId === id) {
            setTrackedVehicleId(null);
            setFollowVehicle(false);
          } else {
            setTrackedVehicleId(id);
            setFollowVehicle(true);
          }
        }}
        onFocusRailLine={handleFocusRailLine}
        onSelectRailStation={handleSelectRailStation}
        onSelectShinkansenStation={(id) => {
          setOverlays((p) => ({ ...p, shinkansen: true }));
          handleSelectShinkansenStation(id, true);
          const st = SHINKANSEN_STATIONS[id];
          if (st) setFlyTarget({ lat: st.lat, lng: st.lng, zoom: 11, ts: Date.now() });
        }}
        onSelectUrbanLine={(u) => {
          if (!u) return;
          setOverlays((p) => ({ ...p, urban_rail: true }));
          const segs = railGeo?.urban?.[u.code]?.segments?.length
            ? railGeo.urban[u.code].segments
            : u.coords?.length >= 2
            ? [u.coords]
            : [];
          const nearPt = u.coords?.[0];
          handleSelectPoi(
            {
              ...u,
              category: 'urban_rail',
              lat: nearPt?.[0],
              lng: nearPt?.[1],
            },
            true
          );
          if (segs.length) {
            setActiveTrailOverlay({
              segments: segs,
              color: u.color || '#0284c7',
              lineName: u.zh,
              trainTitle: u.zh,
              preserveZoom: true,
            });
          }
        }}
        onHighlightTrainRoute={handleHighlightTrainRoute}
        onHighlightLiveVehicle={(veh) => {
          if (!veh?.track?.length) return;
          setActiveTrailOverlay({
            segments: [veh.track],
            color: veh.color || '#0284c7',
            lineName: veh.routeName || veh.zh,
            trainTitle: `${veh.serviceName || veh.zh}${veh.originName && veh.destName ? ` · ${veh.originName}→${veh.destName}` : ''}`,
            preserveZoom: true,
          });
        }}
        onStartJourneyToPoi={(targetPoi, role = 'dest') => {
          const placeSeed =
            targetPoi && Number.isFinite(targetPoi.lat) && Number.isFinite(targetPoi.lng)
              ? {
                  id: `poi_${targetPoi.id || targetPoi.zh}`,
                  type: 'city',
                  zh: targetPoi.zh || targetPoi.name || '',
                  ja: targetPoi.ja || targetPoi.name || targetPoi.zh || '',
                  en: targetPoi.en || targetPoi.zh || '',
                  sub: targetPoi.routeName || targetPoi.category || '',
                  lat: targetPoi.lat,
                  lng: targetPoi.lng,
                }
              : null;
          closeAllDrawers();
          if (role === 'origin') {
            setJourneyInitOrigin(placeSeed);
            setJourneyInitDest(null);
          } else {
            setJourneyInitOrigin(null);
            setJourneyInitDest(placeSeed);
          }
          setShowJourneyDrawer(true);
        }}
        onCollapseToMap={() => setPoiExpanded(false)}
        onClose={() => {
          setSelectedPoi(null);
          setPoiExpanded(false);
        }}
        checkinVisits={checkinVisits}
        onOpenCheckinModal={handleOpenCheckinModal}
        onOpenRideModal={(initLine) => setRideModal({ open: true, initialLine: initLine || null })}
      />
    );
  } else if (!selectedPoi && selectedStationId && poiExpanded) {
    rightDrawerNode = (
      <ShinkansenDrawer
        lang={lang}
        stationId={selectedStationId}
        cityLive={cityLive}
        allRailwaysData={allRailwaysData}
        allStationsData={allStationsData}
        loadingAllRail={loadingAllRail}
        onSelectStation={(id) => {
          setSelectedStationId(id);
          const st = SHINKANSEN_STATIONS[id];
          if (st) setFlyTarget({ lat: st.lat, lng: st.lng, zoom: 11, ts: Date.now() });
        }}
        onSelectRailStation={handleSelectRailStation}
        onFocusRailLine={handleFocusRailLine}
        onStartJourneyFromStation={(st) => {
          closeAllDrawers();
          setJourneyInitDest(null);
          setJourneyInitOrigin({ id: `st_${st.id}` });
          setShowJourneyDrawer(true);
        }}
        onFocusPoi={handleFocusPoi}
        onHighlightTrainRoute={handleHighlightTrainRoute}
        onCollapseToMap={() => setPoiExpanded(false)}
        onClose={() => {
          setSelectedStationId(null);
          setPoiExpanded(false);
        }}
        checkinVisits={checkinVisits}
        onOpenCheckinModal={handleOpenCheckinModal}
        onOpenRideModal={(initLine) => setRideModal({ open: true, initialLine: initLine || null })}
      />
    );
  } else if (showAlertsDrawer) {
    rightDrawerNode = (
      <CityAlertsDrawer
        lang={lang}
        initialTab={alertsTab}
        cityLive={cityLive}
        liveData={liveData}
        onFocusPoi={handleFocusPoi}
        onRefreshAll={loadAllLive}
        onClose={() => setShowAlertsDrawer(false)}
      />
    );
  } else if (showQuakeDrawer) {
    rightDrawerNode = (
      <QuakeVolcanoDrawer
        lang={lang}
        liveData={liveData}
        geoSeismicData={geoSeismicData}
        overlays={overlays}
        onToggleOverlay={(k) => handleSetOverlays((p) => ({ ...p, [k]: !p[k] }))}
        onFocusPoi={handleFocusPoi}
        onEnableLayer={(k) => setOverlays((p) => ({ ...p, [k]: true }))}
        onClose={() => setShowQuakeDrawer(false)}
      />
    );
  } else if (showWeatherDrawer) {
    rightDrawerNode = (
      <WeatherForecastDrawer
        lang={lang}
        liveData={liveData}
        overlays={overlays}
        onToggleRainRadar={() => setOverlays((p) => ({ ...p, rain_radar: !p.rain_radar }))}
        onRefreshWeather={loadAllLive}
        onFocusPoi={handleFocusPoi}
        onClose={() => setShowWeatherDrawer(false)}
      />
    );
  } else if (showJourneyDrawer) {
    rightDrawerNode = (
      <JourneyPlannerDrawer
        isOpen={showJourneyDrawer}
        lang={lang}
        initialOrigin={journeyInitOrigin}
        initialDest={journeyInitDest}
        activeRoute={activeRouteOverlay}
        onSelectRoute={(opt) => setActiveRouteOverlay(opt)}
        onSelectRouteOverlay={(opt) => setActiveRouteOverlay(opt)}
        allStationsData={allStationsData}
        allRailwaysData={allRailwaysData}
        cityLive={cityLive}
        userLocation={userLocation}
        railAlerts={cityLive?.railAlerts || []}
        onSelectRailStation={(st) => handleSelectRailStation(st, true)}
        onSelectShinkansenStation={(id) => {
          setOverlays((p) => ({ ...p, shinkansen: true }));
          handleSelectShinkansenStation(id, true);
          const st = SHINKANSEN_STATIONS[id];
          if (st) setFlyTarget({ lat: st.lat, lng: st.lng, zoom: 11, ts: Date.now() });
        }}
        onClose={() => setShowJourneyDrawer(false)}
      />
    );
  } else if (showRouteSearchDrawer) {
    rightDrawerNode = (
      <RouteSearchDrawer
        lang={lang}
        cityLive={cityLive}
        allRailwaysData={allRailwaysData}
        railGeo={railGeo}
        onSelectShinkansenLine={(code) => {
          setOverlays((p) => ({ ...p, shinkansen: true }));
          setSelectedShinkansen((prev) => (prev.includes(code) ? prev : [...prev, code]));
        }}
        onFocusPoi={handleFocusPoi}
        onFocusRouteLine={(trObj) => {
          if (trObj.layerKey && trObj.layerKey !== 'all_railways') setOverlays((p) => ({ ...p, [trObj.layerKey]: true }));
          if (trObj.segments || trObj.coords) {
            setActiveTrailOverlay({
              segments: trObj.segments,
              coords: trObj.coords,
              color: trObj.color,
              lineName: trObj.lineName || trObj.zh,
              lineObj: trObj.lineObj || null,
            });
          }
        }}
        onOpenJourneyPlanner={() => {
          closeAllDrawers();
          setShowJourneyDrawer(true);
        }}
        onClose={() => setShowRouteSearchDrawer(false)}
      />
    );
  } else if (showExpresswaysDrawer) {
    rightDrawerNode = (
      <ExpresswaysDrawer
        key={`exp_${expresswaysTab}`}
        lang={lang}
        initialTab={expresswaysTab}
        liveData={liveData}
        cityLive={cityLive}
        onFocusCorridor={(c) => handleFocusPoi({ ...c, category: 'expressways' }, 'expressways')}
        onFocusPoi={handleFocusPoi}
        onEnableLayer={(k) => setOverlays((p) => ({ ...p, [k]: true }))}
        onClose={() => setShowExpresswaysDrawer(false)}
      />
    );
  } else if (showAirportDrawer) {
    rightDrawerNode = (
      <AirportDrawer
        lang={lang}
        cityLive={cityLive}
        onFocusPoi={handleFocusPoi}
        onEnableLayer={(k) => setOverlays((p) => ({ ...p, [k]: true }))}
        onClose={() => setShowAirportDrawer(false)}
      />
    );
  } else if (showEventsDrawer) {
    rightDrawerNode = (
      <EventsDrawer
        lang={lang}
        onFocusPoi={handleFocusPoi}
        onEnableLayer={(k) => setOverlays((p) => ({ ...p, [k]: true }))}
        onSelectPrefecture={handleSelectPrefecture}
        onClose={() => setShowEventsDrawer(false)}
      />
    );
  } else if (showToolkitDrawer) {
    rightDrawerNode = (
      <TravelToolkitDrawer
        lang={lang}
        jpyRates={jpyRates}
        cityLive={cityLive}
        onFocusPoi={handleFocusPoi}
        onEnableLayer={(k) => setOverlays((p) => ({ ...p, [k]: true }))}
        onClose={() => setShowToolkitDrawer(false)}
      />
    );
  } else if (showOutdoorDrawer) {
    rightDrawerNode = (
      <SmartOutdoorDrawer
        lang={lang}
        onSelectTrailOverlay={(trObj) => setActiveTrailOverlay(trObj)}
        onEnableLayer={(k) => setOverlays((p) => ({ ...p, [k]: true }))}
        onClose={() => setShowOutdoorDrawer(false)}
      />
    );
  } else if (showSkiMarineDrawer) {
    rightDrawerNode = (
      <SkiSnowMarineDrawer
        lang={lang}
        skiSnowLive={skiSnowLive}
        marineLive={marineLive}
        onFocusPoi={handleFocusPoi}
        onEnableLayer={(k) => setOverlays((p) => ({ ...p, [k]: true }))}
        onClose={() => setShowSkiMarineDrawer(false)}
      />
    );
  } else if (showNearbyDrawer) {
    rightDrawerNode = (
      <NearbyLocationDrawer
        lang={lang}
        userLocation={userLocation}
        liveData={liveData}
        onSimulateLocation={handleSimulateLocation}
        onSelectShinkansenStation={(id) => {
          setOverlays((p) => ({ ...p, shinkansen: true }));
          handleSelectShinkansenStation(id, true);
          const st = SHINKANSEN_STATIONS[id];
          if (st) setFlyTarget({ lat: st.lat, lng: st.lng, zoom: 11, ts: Date.now() });
        }}
        onFocusPoi={handleFocusPoi}
        onClose={() => setShowNearbyDrawer(false)}
      />
    );
  } else if (selectedPrefEntity && !activeDrawerName && !selectedPoi && !selectedStationId) {
    rightDrawerNode = (
      <InspectorDrawer
        lang={lang}
        entity={selectedPrefEntity}
        prefectures={enrichedPrefectures}
        compareIds={compareIds}
        onToggleCompare={(id) =>
          setCompareIds((prev) =>
            prev.includes(id)
              ? prev.length > 2
                ? prev.filter((x) => x !== id)
                : prev
              : prev.length >= 4
              ? [...prev.slice(1), id]
              : [...prev, id]
          )
        }
        onSelectPrefecture={(pid) => {
          setSelectedPrefId(pid);
          const target = enrichedPrefectures.find((p) => p.id === pid);
          if (target) setFlyTarget({ lat: target.lat, lng: target.lng, zoom: 8, forceZoom: true, ts: Date.now() });
        }}
        onSelectShinkansenStation={(id) => {
          setOverlays((p) => ({ ...p, shinkansen: true }));
          handleSelectShinkansenStation(id, true);
        }}
        onSimulateLocation={(loc) => {
          handleSimulateLocation(loc);
          closeAllDrawers();
          setShowNearbyDrawer(true);
        }}
        onOpenWeatherForPref={() => {
          closeAllDrawers();
          setShowWeatherDrawer(true);
        }}
        onOpenCompareView={() => switchView('compare')}
        onClose={() => setSelectedPrefId(null)}
        liveData={liveData}
        geoSeismicData={geoSeismicData}
        onEnableLayer={(k) => handleSetOverlays((p) => ({ ...p, [k]: true }))}
      />
    );
  }

  const isAnalyticsActive = ['command', 'compare', 'finder', 'analytics'].includes(activeView);
  const toolsTabActive =
    activeView === 'map' &&
    (Boolean(toolsHubMode) ||
      [
        'journey',
        'route_search',
        'expressways',
        'airport',
        'nearby',
        'shinkansen',
        'alerts',
        'quake',
        'weather',
        'events',
        'toolkit',
        'outdoor',
        'ski_marine',
      ].includes(activeDrawerName));

  const handleFlyToCheckinSpot = useCallback(
    (spot) => {
      if (!spot) return;
      switchView('map');
      closeAllDrawers();
      if (spot.enableLayer) {
        handleSetOverlays((p) => ({ ...p, [spot.enableLayer]: true }));
      } else if (spot.module === 'castles') {
        handleSetOverlays((p) => ({ ...p, checkin_castles: true }));
      } else if (spot.module === 'michi_no_eki') {
        ensureAmenityLoaded('michi_no_eki');
        handleSetOverlays((p) => ({ ...p, michi_no_eki: true }));
      } else if (spot.module === 'fuel_stations') {
        ensureAmenityLoaded('fuel_stations');
        handleSetOverlays((p) => ({ ...p, fuel_stations: true }));
      } else if (spot.module === 'ev_charging') {
        ensureAmenityLoaded('ev_chargers');
        handleSetOverlays((p) => ({ ...p, ev_chargers: true }));
      } else if (spot.module === 'volcanoes') {
        handleSetOverlays((p) => ({ ...p, volcanoes: true }));
      }
      if (Number.isFinite(spot.lat) && Number.isFinite(spot.lng)) {
        setFlyTarget({
          lat: spot.lat,
          lng: spot.lng,
          zoom: spot.zoom || (spot.enableLayer ? 6 : 13),
          forceZoom: true,
          ts: Date.now(),
        });
      }
      if (spot.id || spot.name_zh || spot.zh) {
        handleSelectPoi(
          {
            ...spot,
            category: spot.module === 'castles' ? 'checkin_castles' : 'checkin_visited',
            zh: spot.name_zh || spot.zh || '',
            ja: spot.name_ja || spot.ja || '',
            en: spot.name_en || spot.en || '',
          },
          true
        );
      }
    },
    [switchView, closeAllDrawers, handleSetOverlays, ensureAmenityLoaded, handleSelectPoi]
  );

  const lazyFallback = (
    <div className="lazy-view-fallback">
      <div className="lazy-spinner" />
      <span>{tr(lang, '載入模組中…', 'モジュール読込中…', 'Loading workspace…')}</span>
    </div>
  );

  return (
    <div className="app-shell">
      <Toaster richColors position="top-center" />
      <TopBar
        lang={lang}
        onSetLang={setLang}
        onToggleLang={() => setLang((l) => (l === 'zh' ? 'ja' : l === 'ja' ? 'en' : 'zh'))}
        activeView={activeView}
        setActiveView={switchView}
        compareCount={compareIds.length}
        checkinCount={uniqueCheckinCount}
        onOpenCommandPalette={() => setCmdkOpen(true)}
        activeDrawer={activeDrawerName}
        sidebarOpen={sidebarOpen}
        desktopSidebarCollapsed={desktopSidebarCollapsed}
        onToggleSidebar={handleToggleSidebar}
        liveData={liveData}
        cityLive={cityLive}
        jpyRates={jpyRates}
        loadingLive={loadingLive}
        onRefreshLive={loadAllLive}
        hasUnreadVersion={hasUnreadVersion}
        onOpenChangelog={handleOpenChangelog}
        onOpenAlertsDrawer={(tab = 'news') => {
          closeAllDrawers();
          setAlertsTab(tab);
          setShowAlertsDrawer(true);
        }}
        onOpenQuakeDrawer={() => {
          closeAllDrawers();
          setShowQuakeDrawer(true);
        }}
        onOpenWeatherDrawer={() => {
          closeAllDrawers();
          setShowWeatherDrawer(true);
        }}
        onOpenJourneyPlanner={() => {
          closeAllDrawers();
          setShowJourneyDrawer(true);
        }}
        onOpenRouteSearch={() => {
          closeAllDrawers();
          setShowRouteSearchDrawer(true);
        }}
        onOpenExpresswaysDrawer={(tab = 'expressways') => {
          closeAllDrawers();
          setExpresswaysTab(tab);
          setShowExpresswaysDrawer(true);
        }}
        onOpenAirportDrawer={() => {
          closeAllDrawers();
          setShowAirportDrawer(true);
        }}
        onOpenEventsDrawer={() => {
          closeAllDrawers();
          setShowEventsDrawer(true);
        }}
        onOpenToolkitDrawer={() => {
          closeAllDrawers();
          setShowToolkitDrawer(true);
        }}
        onOpenOutdoorDrawer={() => {
          closeAllDrawers();
          setShowOutdoorDrawer(true);
        }}
        onOpenSkiMarineDrawer={() => {
          closeAllDrawers();
          setShowSkiMarineDrawer(true);
        }}
        onLocateMe={handleLocateMe}
      />

      {activeView === 'map' && (
        <main className="workspace">
          {sidebarOpen && <div className="mobile-backdrop" onClick={() => setSidebarOpen(false)} />}

          <LeftControlPanel
            lang={lang}
            isOpen={sidebarOpen}
            isDesktopCollapsed={desktopSidebarCollapsed}
            focusSearchSignal={sidebarSearchSignal}
            activeMetric={activeMetric}
            setActiveMetric={setActiveMetric}
            basemap={basemap}
            setBasemap={setBasemap}
            overlays={overlays}
            setOverlays={handleSetOverlays}
            selectedShinkansen={selectedShinkansen}
            setSelectedShinkansen={setSelectedShinkansen}
            selectedRailCats={selectedRailCats}
            setSelectedRailCats={setSelectedRailCats}
            allRailwaysData={allRailwaysData}
            allStationsData={allStationsData}
            futureInfraData={futureInfraData}
            loadingFutureInfra={loadingFutureInfra}
            onEnsureFutureInfraLoaded={ensureFutureInfraLoaded}
            loadingAllRail={loadingAllRail}
            onEnsureAllRailLoaded={ensureAllRailLoaded}
            onEnsureSearchDataLoaded={handleEnsureSearchDataLoaded}
            railGeo={railGeo}
            geoSeismicData={geoSeismicData}
            amenityData={amenityData}
            loadingAmenities={loadingAmenities}
            onEnsureAmenityLoaded={ensureAmenityLoaded}
            onFocusRailLine={(line) => {
              ensureAllRailLoaded();
              setActiveTrailOverlay({ segments: line.s, color: line.col, lineName: line.n, lineObj: line });
            }}
            onOpenRouteSearch={() => {
              closeAllDrawers();
              setShowRouteSearchDrawer(true);
            }}
            activeScenario={activeScenario}
            onApplyScenario={handleApplyScenario}
            onClearAllLayers={handleClearAllLayers}
            onSelectPrefecture={handleSelectPrefecture}
            onFlyTo={(t) => setFlyTarget({ ...t, ts: Date.now() })}
            onSelectPoi={handleSelectPoi}
            onSelectShinkansenStation={(id) => handleSelectShinkansenStation(id, true)}
            liveData={liveData}
            transitLive={transitLive}
            onCloseSidebar={() => setSidebarOpen(false)}
            onOpenChangelog={handleOpenChangelog}
            measureMode={measureMode}
            setMeasureMode={setMeasureMode}
            totalLayerCount={Object.keys(DEFAULT_OVERLAYS).length}
            mapMode={mapMode}
            setMapMode={handleSetMapMode}
            onFly3DPreset={handleFly3DPreset}
          />

          {mapMode === '3d' ? (
            <Suspense fallback={lazyFallback}>
              <JPMap3DCanvas
                lang={lang}
                basemap={basemap}
                setBasemap={setBasemap}
                activeMetric={activeMetric}
                prefectures={enrichedPrefectures}
                prefGeoJson={prefGeoJson}
                railGeo={railGeo}
                expresswaysGeo={expresswaysGeo}
                allRailwaysData={allRailwaysData}
                allStationsData={allStationsData}
                futureInfraData={futureInfraData}
                loadingFutureInfra={loadingFutureInfra}
                loadingAllRail={loadingAllRail}
                amenityData={amenityData}
                loadingAmenities={loadingAmenities}
                selectedRailCats={selectedRailCats}
                selectedPrefId={selectedPrefId}
                onSelectPrefecture={handleSelectPrefecture}
                overlays={overlays}
                selectedShinkansen={selectedShinkansen}
                geoSeismicData={geoSeismicData}
                liveData={liveData}
                cityLive={cityLive}
                transitLive={transitLive}
                flyTarget={flyTarget}
                camera3DPreset={camera3DPreset}
                activeRouteOverlay={activeRouteOverlay}
                activeTrailOverlay={activeTrailOverlay}
                onClearRouteOverlay={() => setActiveRouteOverlay(null)}
                onClearTrailOverlay={() => setActiveTrailOverlay(null)}
                onSelectPoi={handleSelectPoi}
                onSelectShinkansenStation={handleSelectShinkansenStation}
                userLocation={userLocation}
                onLocateMe={handleLocateMe}
                onOpenJourneyPlanner={() => {
                  closeAllDrawers();
                  setShowJourneyDrawer(true);
                }}
                onResetMetric={() => setActiveMetric('none')}
                desktopSidebarCollapsed={desktopSidebarCollapsed}
                onExpandSidebar={() => {
                  setDesktopSidebarCollapsed(false);
                  setSidebarOpen(true);
                }}
                onOpenMobileSearch={() => {
                  setToolsHubMode(null);
                  setSidebarOpen(true);
                  setSidebarSearchSignal((n) => n + 1);
                }}
                checkinCatalog={checkinCatalog}
                checkinVisits={checkinVisits}
                initialView={syncedMapView}
                onViewChange={handleMapViewChange}
                onSetMapMode={handleSetMapMode}
              />
            </Suspense>
          ) : (
            <JPMapCanvas
              lang={lang}
              basemap={basemap}
              setBasemap={setBasemap}
              activeMetric={activeMetric}
              setActiveMetric={setActiveMetric}
              prefectures={enrichedPrefectures}
              prefGeoJson={prefGeoJson}
              railGeo={railGeo}
              expresswaysGeo={expresswaysGeo}
              allRailwaysData={allRailwaysData}
              allStationsData={allStationsData}
              futureInfraData={futureInfraData}
              loadingFutureInfra={loadingFutureInfra}
              loadingAllRail={loadingAllRail}
              amenityData={amenityData}
              loadingAmenities={loadingAmenities}
              selectedRailCats={selectedRailCats}
              selectedPrefId={selectedPrefId}
              onSelectPrefecture={handleSelectPrefecture}
              overlays={overlays}
              setOverlays={handleSetOverlays}
              selectedShinkansen={selectedShinkansen}
              geoSeismicData={geoSeismicData}
              liveData={liveData}
              cityLive={cityLive}
              transitLive={transitLive}
              marineLive={marineLive}
              skiSnowLive={skiSnowLive}
              flyTarget={flyTarget}
              activeRouteOverlay={activeRouteOverlay}
              activeTrailOverlay={activeTrailOverlay}
              onClearRouteOverlay={() => setActiveRouteOverlay(null)}
              onClearTrailOverlay={() => setActiveTrailOverlay(null)}
              onSelectPoi={handleSelectPoi}
              onSelectShinkansenStation={handleSelectShinkansenStation}
              onExpandPoi={handleExpandPoi}
              userLocation={userLocation}
              onLocateMe={handleLocateMe}
              onOpenJourneyPlanner={() => {
                closeAllDrawers();
                setShowJourneyDrawer(true);
              }}
              onResetMetric={() => setActiveMetric('none')}
              measureMode={measureMode}
              setMeasureMode={setMeasureMode}
              trackedVehicleId={effTrackedVehicleId}
              followVehicle={followVehicle}
              onTrackVehicle={(id, follow = true) => {
                setTrackedVehicleId(id);
                setFollowVehicle(Boolean(follow));
              }}
              onToggleFollowVehicle={() => setFollowVehicle((p) => !p)}
              onStopTrackingVehicle={() => {
                setTrackedVehicleId(null);
                setFollowVehicle(false);
              }}
              desktopSidebarCollapsed={desktopSidebarCollapsed}
              onExpandSidebar={() => {
                setDesktopSidebarCollapsed(false);
                setSidebarOpen(true);
              }}
              onOpenMobileSearch={() => {
                setToolsHubMode(null);
                setSidebarOpen(true);
                setSidebarSearchSignal((n) => n + 1);
              }}
              checkinCatalog={checkinCatalog}
              checkinVisits={checkinVisits}
              initialView={syncedMapView}
              onViewChange={handleMapViewChange}
              onSetMapMode={handleSetMapMode}
            />
          )}

          {rightDrawerNode && (
            <DrawerStage
              lang={lang}
              drawerKey={activeDrawerKey}
              sheetMode={drawerSheetMode}
              setSheetMode={setDrawerSheetMode}
              onClose={closeAllDrawers}
            >
              <Suspense fallback={lazyFallback}>{rightDrawerNode}</Suspense>
            </DrawerStage>
          )}
        </main>
      )}

      {activeView === 'checkin' && (
        <Suspense fallback={lazyFallback}>
          <CheckinHubView
            lang={lang}
            subTab={checkinSubTab}
            setSubTab={setCheckinSubTab}
            activeModule={checkinActiveModule}
            setActiveModule={setCheckinActiveModule}
            checkinCatalog={checkinCatalog}
            loadingCatalog={loadingCheckinCatalog}
            visits={checkinVisits}
            railTravel={railTravel}
            prefGeoJson={prefGeoJson}
            liveData={liveData}
            amenityData={amenityData}
            allRailwaysData={allRailwaysData}
            allStationsData={allStationsData}
            onEnsureAmenityLoaded={ensureAmenityLoaded}
            onEnsureAllRailLoaded={ensureAllRailLoaded}
            onOpenCheckinModal={handleOpenCheckinModal}
            onDeleteVisit={handleDeleteCheckinVisit}
            onOpenExportModal={() => setExportModalOpen(true)}
            onOpenRideModal={(initLine) => setRideModal({ open: true, initialLine: initLine || null })}
            onDeleteRide={handleDeleteRailRide}
            onToggleFavoriteLine={handleToggleFavoriteLine}
            onFlyToSpotOnMap={handleFlyToCheckinSpot}
            onSelectRailStationOnMap={(st) => {
              switchView('map');
              ensureAllRailLoaded();
              handleSelectRailStation(st, true);
            }}
            onSelectShinkansenStationOnMap={(id) => {
              switchView('map');
              handleSetOverlays((p) => ({ ...p, shinkansen: true }));
              handleSelectShinkansenStation(id, true);
              const st = SHINKANSEN_STATIONS[id];
              if (st) setFlyTarget({ lat: st.lat, lng: st.lng, zoom: 11, ts: Date.now() });
            }}
            onFocusRailLineOnMap={(ln) => {
              switchView('map');
              ensureAllRailLoaded();
              if (ln?.s) {
                setActiveTrailOverlay({ segments: ln.s, color: ln.col, lineName: ln.n, lineObj: ln });
              }
            }}
            onBackToMap={() => switchView('map')}
          />
        </Suspense>
      )}

      {isAnalyticsActive && (
        <div className="analytics-workspace">
          <AnalyticsNavBar
            lang={lang}
            activeView={activeView}
            setActiveView={switchView}
            compareCount={compareIds.length}
          />

          <Suspense fallback={lazyFallback}>
            {activeView === 'command' && (
              <DisasterCommandView
                lang={lang}
                prefectures={enrichedPrefectures}
                liveData={liveData}
                geoSeismicData={geoSeismicData}
                cityLive={cityLive}
                onInspectOnMap={(pid) => {
                  switchView('map');
                  handleSelectPrefecture(pid);
                  const target = enrichedPrefectures.find((p) => p.id === pid);
                  if (target) setFlyTarget({ lat: target.lat, lng: target.lng, zoom: 8, forceZoom: true, ts: Date.now() });
                }}
                onOpenHazardMap={(layerKey) => {
                  switchView('map');
                  setOverlays((p) => ({ ...p, [layerKey]: true }));
                }}
              />
            )}

            {activeView === 'compare' && (
              <ComparisonView
                lang={lang}
                prefectures={enrichedPrefectures}
                compareIds={compareIds}
                setCompareIds={setCompareIds}
                onInspectOnMap={(pid) => {
                  switchView('map');
                  handleSelectPrefecture(pid);
                  const target = enrichedPrefectures.find((p) => p.id === pid);
                  if (target) setFlyTarget({ lat: target.lat, lng: target.lng, zoom: 8, forceZoom: true, ts: Date.now() });
                }}
              />
            )}

            {activeView === 'finder' && (
              <SmartFinderView
                lang={lang}
                prefectures={enrichedPrefectures}
                onInspectOnMap={(pid) => {
                  switchView('map');
                  handleSelectPrefecture(pid);
                  const target = enrichedPrefectures.find((p) => p.id === pid);
                  if (target) setFlyTarget({ lat: target.lat, lng: target.lng, zoom: 8, forceZoom: true, ts: Date.now() });
                }}
                onCompareTop={(ids) => {
                  setCompareIds(ids);
                  switchView('compare');
                }}
              />
            )}

            {activeView === 'analytics' && (
              <AnalyticsView
                lang={lang}
                regions={JP_REGIONS}
                prefectures={enrichedPrefectures}
                onInspectOnMap={(pid) => {
                  switchView('map');
                  handleSelectPrefecture(pid);
                  const target = enrichedPrefectures.find((p) => p.id === pid);
                  if (target) setFlyTarget({ lat: target.lat, lng: target.lng, zoom: 8, forceZoom: true, ts: Date.now() });
                }}
                onAddToCompare={(pid) => {
                  setCompareIds((prev) => (prev.includes(pid) ? prev : [...prev.slice(0, 3), pid]));
                  switchView('compare');
                }}
              />
            )}
          </Suspense>
        </div>
      )}

      <ToolsHubSheet
        lang={lang}
        mode={toolsHubMode}
        onClose={() => setToolsHubMode(null)}
        overlays={overlays}
        onToggleLiveTrains={() => handleSetOverlays((p) => ({ ...p, live_trains: !p.live_trains }))}
        liveData={liveData}
        cityLive={cityLive}
        jpyRates={jpyRates}
        mapMode={mapMode}
        onSetMapMode={handleSetMapMode}
        onOpenCommandPalette={() => setCmdkOpen(true)}
        onOpenJourneyPlanner={() => {
          closeAllDrawers();
          setShowJourneyDrawer(true);
        }}
        onOpenRouteSearch={() => {
          closeAllDrawers();
          setShowRouteSearchDrawer(true);
        }}
        onOpenExpresswaysDrawer={(tab = 'expressways') => {
          closeAllDrawers();
          setExpresswaysTab(tab);
          setShowExpresswaysDrawer(true);
        }}
        onOpenAirportDrawer={() => {
          closeAllDrawers();
          setShowAirportDrawer(true);
        }}
        onLocateMe={handleLocateMe}
        onOpenQuakeDrawer={() => {
          closeAllDrawers();
          setShowQuakeDrawer(true);
        }}
        onOpenAlertsDrawer={(tab = 'news') => {
          closeAllDrawers();
          setAlertsTab(tab);
          setShowAlertsDrawer(true);
        }}
        onOpenWeatherDrawer={() => {
          closeAllDrawers();
          setShowWeatherDrawer(true);
        }}
        onOpenToolkitDrawer={() => {
          closeAllDrawers();
          setShowToolkitDrawer(true);
        }}
        onOpenEventsDrawer={() => {
          closeAllDrawers();
          setShowEventsDrawer(true);
        }}
        onOpenSkiMarineDrawer={() => {
          closeAllDrawers();
          setShowSkiMarineDrawer(true);
        }}
        onOpenOutdoorDrawer={() => {
          closeAllDrawers();
          setShowOutdoorDrawer(true);
        }}
        onOpenChangelog={handleOpenChangelog}
      />

      {/* Mobile & Tablet Bottom 5-Tab Navigation: 地圖 · 探索 · 打卡 · 工具 · 戰情 */}
      <nav className="mobile-bottom-nav" aria-label={tr(lang, '行動導航列', 'モバイルナビ', 'Mobile Navigation')}>
        <button
          id="mnav-map"
          type="button"
          className={`mobile-nav-btn ${activeView === 'map' && !sidebarOpen && !toolsHubMode && !rightDrawerNode ? 'active' : ''}`}
          onClick={() => {
            setActiveView('map');
            setSidebarOpen(false);
            closeAllDrawers();
          }}
        >
          <MapIcon size={18} />
          <span>{tr(lang, '地圖', '地図', 'Map')}</span>
        </button>

        <button
          id="mnav-explore"
          type="button"
          className={`mobile-nav-btn ${activeView === 'map' && sidebarOpen ? 'active' : ''}`}
          onClick={() => {
            setActiveView('map');
            setToolsHubMode(null);
            setSidebarOpen((v) => !v);
          }}
        >
          <Layers size={18} />
          <span>{tr(lang, '探索', '探索', 'Explore')}</span>
          {activeLayerCount > 0 && <span className="mobile-nav-badge">{activeLayerCount}</span>}
        </button>

        <button
          id="mnav-checkin"
          type="button"
          className={`mobile-nav-btn ${activeView === 'checkin' ? 'active' : ''}`}
          onClick={() => {
            closeAllDrawers();
            switchView('checkin');
          }}
        >
          <MapPin size={18} />
          <span>{tr(lang, '打卡', 'チェックイン', 'Check-in')}</span>
          {uniqueCheckinCount > 0 && (
            <span className="mobile-nav-badge" style={{ background: '#059669' }}>
              {uniqueCheckinCount}
            </span>
          )}
        </button>

        <button
          id="mnav-tools"
          type="button"
          className={`mobile-nav-btn ${toolsTabActive ? 'active' : ''}`}
          onClick={() => {
            setActiveView('map');
            setSidebarOpen(false);
            if (toolsHubMode) {
              setToolsHubMode(null);
            } else {
              closeAllDrawers();
              setToolsHubMode('tools');
            }
          }}
        >
          <Wrench size={18} />
          <span>{tr(lang, '工具', 'ツール', 'Tools')}</span>
          {liveNewsCount > 0 && (
            <span className="mobile-nav-badge" style={{ background: '#4f46e5' }}>
              {liveNewsCount}
            </span>
          )}
        </button>

        <button
          id="mnav-stats"
          type="button"
          className={`mobile-nav-btn ${isAnalyticsActive ? 'active' : ''}`}
          onClick={() => {
            switchView(lastAnalyticsView);
          }}
        >
          <BarChart3 size={18} />
          <span>{tr(lang, '戰情', '分析', 'Stats')}</span>
        </button>
      </nav>

      {/* Global Lazy Modals & Command Palette */}
      <Suspense fallback={null}>
        {cmdkOpen && (
          <CommandPalette
            lang={lang}
            open={cmdkOpen}
            onClose={() => setCmdkOpen(false)}
            overlays={overlays}
            onToggleOverlay={(k) => {
              switchView('map');
              handleSetOverlays((p) => ({ ...p, [k]: !p[k] }));
            }}
            onSelectPrefecture={(pid) => {
              switchView('map');
              handleSelectPrefecture(pid);
              const target = enrichedPrefectures.find((p) => p.id === pid);
              if (target) setFlyTarget({ lat: target.lat, lng: target.lng, zoom: 8, forceZoom: true, ts: Date.now() });
            }}
            onSelectShinkansenStation={(id) => {
              switchView('map');
              handleSetOverlays((p) => ({ ...p, shinkansen: true }));
              handleSelectShinkansenStation(id, true);
              const st = SHINKANSEN_STATIONS[id];
              if (st) setFlyTarget({ lat: st.lat, lng: st.lng, zoom: 11, ts: Date.now() });
            }}
            onSelectRailStation={(st) => {
              switchView('map');
              ensureAllRailLoaded();
              handleSelectRailStation(st, true);
            }}
            onFocusRailLine={(ln) => {
              switchView('map');
              if (ln?.isShk && ln.code) {
                handleSetOverlays((p) => ({ ...p, shinkansen: true }));
                setSelectedShinkansen((prev) => (prev.includes(ln.code) ? prev : [...prev, ln.code]));
              } else if (ln?.s) {
                ensureAllRailLoaded();
                setActiveTrailOverlay({ segments: ln.s, color: ln.col, lineName: ln.n, lineObj: ln });
              }
            }}
            onFocusCheckinSpot={handleFlyToCheckinSpot}
            onOpenCheckinTab={(tab) => {
              setCheckinActiveModule(null);
              setCheckinSubTab(tab || 'overview');
              switchView('checkin');
            }}
            onOpenCheckinModule={(modKey) => {
              setCheckinSubTab(modKey === 'castles' ? 'castles' : 'overview');
              setCheckinActiveModule(modKey === 'castles' ? null : modKey);
              switchView('checkin');
            }}
            onOpenExportModal={() => setExportModalOpen(true)}
            onOpenRideModal={(initLine) => setRideModal({ open: true, initialLine: initLine || null })}
            onOpenJourneyPlanner={() => {
              switchView('map');
              closeAllDrawers();
              setShowJourneyDrawer(true);
            }}
            onApplyScenario={(scId) => {
              switchView('map');
              handleApplyScenario(scId);
            }}
            onSwitchView={switchView}
            onSetLang={setLang}
            mapMode={mapMode}
            onSetMapMode={handleSetMapMode}
            onFly3DPreset={handleFly3DPreset}
            checkinCatalog={checkinCatalog}
            allRailwaysData={allRailwaysData}
            allStationsData={allStationsData}
            onEnsureSearchDataLoaded={handleEnsureSearchDataLoaded}
            onEnsureCheckinCatalogLoaded={ensureCheckinCatalogLoaded}
          />
        )}

        {checkinModal.open && (
          <CheckinModal
            key={`${checkinModal.spot?.id || ''}_${checkinModal.existingVisit?.id || 'new'}`}
            lang={lang}
            open={checkinModal.open}
            spot={checkinModal.spot}
            existingVisit={checkinModal.existingVisit}
            onClose={() => setCheckinModal({ open: false, spot: null, existingVisit: null })}
            onSave={handleSaveCheckinVisit}
          />
        )}

        {rideModal.open && (
          <RideRecordModal
            key={rideModal.initialLine?.lineKey || 'ride_new'}
            lang={lang}
            open={rideModal.open}
            initialLine={rideModal.initialLine}
            allRailwaysData={allRailwaysData}
            allStationsData={allStationsData}
            onEnsureAllRailLoaded={ensureAllRailLoaded}
            onClose={() => setRideModal({ open: false, initialLine: null })}
            onSaveRide={handleSaveRailRide}
          />
        )}

        {exportModalOpen && (
          <ExportReportModal
            lang={lang}
            open={exportModalOpen}
            visits={checkinVisits}
            railTravel={railTravel}
            moduleCounts={checkinModuleCounts}
            visitCountsByModule={visitCountsByModule}
            onImportBackup={handleImportCheckinBackup}
            onClose={() => setExportModalOpen(false)}
          />
        )}
        {changelogModal.open && (
          <ChangelogModal
            lang={lang}
            isOpen={changelogModal.open}
            initialTab={changelogModal.tab}
            liveUpdatedAt={liveData?.status?.fetchedAt}
            onClose={() => setChangelogModal((p) => ({ ...p, open: false }))}
          />
        )}
      </Suspense>
    </div>
  );
}
