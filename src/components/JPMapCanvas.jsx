import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  Layers,
  Maximize2,
  PanelLeftOpen,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  Search,
} from 'lucide-react';
import { ALL_JP_EXPRESSWAYS, evaluateExpresswayLive } from '../data/expresswaysData';
import { JP_POWER_GRIDS, JP_PREFECTURES, PREF_BY_ID, REGION_BY_ID } from '../data/jpData';
import {
  JP_CRUISE_PORTS,
  JP_EVACUATION_HUBS_47,
  JP_GOURMET_MARKETS_47,
  JP_LIMITED_EXPRESS,
  JP_LIVE_WEBCAMS,
  JP_MARINE_POINTS,
  JP_OUTDOOR_TRAILS,
  JP_SA_PA,
  JP_SHOPPING_OUTLETS,
  JP_UNIVERSITIES_47,
  REGIONAL_FUEL_PRICES,
} from '../data/jpExtendedData';
import {
  ALL_JP_AIRPORTS,
  ALL_JP_ATTRACTIONS,
  ALL_JP_EVENTS,
  ALL_JP_ONSEN_SKI,
  ALL_JP_PARKS_MOUNTAINS,
  JP_DISASTER_HOSPITALS,
  JP_FERRIES,
  JP_NUCLEAR_PLANTS,
} from '../data/jpPoisData';
import {
  ALL_SHINKANSEN_LINES,
  SHINKANSEN_LINE_BY_CODE,
  SHINKANSEN_STATIONS,
  URBAN_RAIL_LINES,
} from '../data/shinkansenData';
import { buildStationPinHtml, buildVectorPinHtml } from '../utils/mapPinIcons';
import {
  GSJ_GEOLOGY_MODES,
  GSJ_TILE_URL,
  JSHIS_GROUND_MODES,
  JSHIS_PROB_MODES,
  buildFaultPopupHtml,
  buildGeoProbePopupHtml,
  buildSubductionPopupHtml,
  fetchPointGeoSeismic,
  getFaultRankMeta,
} from '../services/jpGeoSeismicApi';
import {
  buildAmenityPopupHtml,
  getCafeBrandColor,
  getEvOpColor,
  getFuelBrandColor,
  getHotelBrandColor,
  getKonbiniBrandColor,
  getMallBrandColor,
  getRestaurantColor,
  getSuperDrugColor,
  parseAmenityRow,
} from '../utils/jpAmenityPopups';
import {
  SHINKANSEN_FULL_CORRIDORS,
  buildLineDirectionLabels,
  buildLinePopupHtml,
  buildStationPopupHtml,
  buildStationTimetable,
  findNearestStationOnLine,
  formatIsoToJst,
  formatJmaValidTimeJst,
  getJstNow,
  getOrderedStationsForLine,
  getRailLineProfile,
  matchRailAlertsForLine,
  resolveOfficialLineColor,
} from '../utils/jpRailTimetable';
import {
  METRIC_BY_KEY,
  METRICS,
  getColorForValue,
  getShindoMeta,
  getVolcanoLevelStyle,
  haversineKm,
} from '../utils/metrics';
import { sliceTrackBetween } from '../utils/polylineCodec';
import {
  JP_CITY_WATER_TRANSIT,
  JP_DOMESTIC_FLIGHTS,
  JP_HIGHWAY_BUSES,
  buildGeodesicArc,
} from '../data/jpTransitModesData';
import {
  LIMITED_EXPRESS_STOPS,
  URBAN_RAIL_BRANCHES,
  URBAN_RAIL_META,
  URBAN_RAIL_STOPS,
  buildLiveTransitSpecs,
  buildLiveVehiclePopupHtml,
  buildTransportRoutePopupHtml,
  computeVehicleTelemetry,
} from '../utils/jpLiveTransit';
import { computeParallelLineOffsets, createParallelPolyline } from '../utils/parallelLines';
import { getAmenityClusterIndex, queryAmenityClusters, formatClusterCount } from '../utils/spatialCluster';
import { CASTLE_PRESERVATION_BY_KEY, CHECKIN_MODULE_BY_KEY } from '../utils/jpCheckinStore';
import { normalizeLang, pickName, tr, zhToJaText } from '../utils/i18n';

const BASEMAP_QUICK_OPTIONS = [
  { id: 'gsi_pale', zh: '地理院淡色', ja: '地理院淡色', en: 'GSI Pale' },
  { id: 'osm', zh: 'OSM 街道', ja: 'OSM 地図', en: 'OpenStreetMap' },
  { id: 'gsi_std', zh: '地理院標準', ja: '地理院標準', en: 'GSI Std' },
  { id: 'gsi_aerial', zh: '衛星影像', ja: '航空写真', en: 'Satellite' },
  { id: 'gsi_relief', zh: '陰影地形', ja: '陰影起伏', en: 'Relief' },
  { id: 'dark', zh: '暗黑模式', ja: 'ダーク', en: 'Dark' },
];

function getBasemapConfig(basemap) {
  switch (basemap) {
    case 'gsi_std':
      return { url: 'https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png', attr: '© 国土地理院 GSI Japan', maxZoom: 18 };
    case 'gsi_aerial':
      return { url: 'https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg', attr: '© 国土地理院 GSI Aerial', maxZoom: 18 };
    case 'gsi_relief':
      return { url: 'https://cyberjapandata.gsi.go.jp/xyz/relief/{z}/{x}/{y}.png', attr: '© 国土地理院 GSI Relief', maxZoom: 15 };
    case 'osm':
      return { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attr: '© OpenStreetMap contributors', maxZoom: 19 };
    case 'dark':
      return { url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', attr: '© OpenStreetMap · © CARTO', maxZoom: 19 };
    case 'gsi_pale':
    default:
      return { url: 'https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png', attr: '© 国土地理院 GSI Pale', maxZoom: 18 };
  }
}

function makePinIcon(opts) {
  return L.divIcon({
    className: 'jp-pin-marker-icon',
    iconSize: null,
    iconAnchor: [0, 0],
    popupAnchor: [0, -14],
    html: buildVectorPinHtml(opts),
  });
}

function makeStationIcon(opts) {
  const sz = opts?.size || 12;
  return L.divIcon({
    className: 'jp-vector-pin jp-station-pin',
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -Math.round(sz / 2) - 4],
    html: buildStationPinHtml(opts),
  });
}

export default function JPMapCanvas({
  lang,
  basemap,
  setBasemap,
  activeMetric,
  setActiveMetric,
  prefectures,
  prefGeoJson,
  railGeo,
  expresswaysGeo,
  allRailwaysData,
  allStationsData,
  futureInfraData = null,
  loadingFutureInfra = false,
  loadingAllRail,
  amenityData,
  loadingAmenities,
  selectedRailCats,
  selectedPrefId,
  onSelectPrefecture,
  overlays,
  selectedShinkansen,
  geoSeismicData = null,
  liveData,
  cityLive,
  transitLive = null,
  marineLive,
  skiSnowLive,
  flyTarget,
  activeRouteOverlay,
  activeTrailOverlay,
  onClearRouteOverlay,
  onClearTrailOverlay,
  onSelectPoi,
  onSelectShinkansenStation,
  onExpandPoi,
  userLocation,
  onLocateMe,
  onOpenJourneyPlanner,
  onResetMetric,
  measureMode,
  setMeasureMode,
  trackedVehicleId = null,
  followVehicle = false,
  onTrackVehicle,
  onToggleFollowVehicle,
  onStopTrackingVehicle,
  desktopSidebarCollapsed = false,
  onExpandSidebar,
  onOpenMobileSearch,
  checkinCatalog = null,
  checkinVisits = [],
  initialView = null,
  onViewChange,
  onSetMapMode,
}) {
  const langCode = normalizeLang(lang);
  const mapElRef = useRef(null);
  const mapRef = useRef(null);
  const tileRef = useRef(null);
  const radarTileRef = useRef(null);
  const himawariTileRef = useRef(null);
  const hazardFloodRef = useRef(null);
  const hazardTsunamiRef = useRef(null);
  const hazardLandslideRef = useRef(null);
  const geologyTileRef = useRef(null);
  const groundAmpTileRef = useRef(null);
  const seismicProbTileRef = useRef(null);
  const gsiAfmTileRef = useRef(null);
  const geoProbeMarkerRef = useRef(null);
  const geoProbeActiveRef = useRef(false);
  const geoProbeSeqRef = useRef(0);
  const prefLayerRef = useRef(null);
  const layersRef = useRef({});
  const allStationsMapRef = useRef(new Map());
  const densePoiMapsRef = useRef({});
  const liveVehicleMapRef = useRef(new Map());
  const routeLayerRef = useRef(null);
  const trailOverlayRef = useRef(null);
  const lastFittedTrailRef = useRef(null);
  const userLayerRef = useRef(null);
  const measureLayerRef = useRef(null);
  const basemapRef = useRef(null);
  const initialViewRef = useRef(initialView);

  const langRef = useRef(langCode);
  const onExpandPoiRef = useRef(onExpandPoi);
  const onSelectPrefRef = useRef(onSelectPrefecture);
  const measureModeRef = useRef(measureMode);
  const trackedVehicleIdRef = useRef(trackedVehicleId);
  const followVehicleRef = useRef(followVehicle);
  const onTrackVehicleRef = useRef(onTrackVehicle);
  const onSelectPoiRef = useRef(onSelectPoi);
  const onViewChangeRef = useRef(onViewChange);
  useEffect(() => {
    langRef.current = langCode;
    onExpandPoiRef.current = onExpandPoi;
    onSelectPrefRef.current = onSelectPrefecture;
    measureModeRef.current = measureMode;
    trackedVehicleIdRef.current = trackedVehicleId;
    followVehicleRef.current = followVehicle;
    onTrackVehicleRef.current = onTrackVehicle;
    onSelectPoiRef.current = onSelectPoi;
    onViewChangeRef.current = onViewChange;
  }, [langCode, onExpandPoi, onSelectPrefecture, measureMode, trackedVehicleId, followVehicle, onTrackVehicle, onSelectPoi, onViewChange]);

  const [hoveredPref, setHoveredPref] = useState(null);
  const [mapZoom, setMapZoom] = useState(5.5);
  const [radarFrameIdx, setRadarFrameIdx] = useState(0);
  const [radarPlaying, setRadarPlaying] = useState(false);
  const [measurePts, setMeasurePts] = useState([]);
  const [fallbackBasemap, setFallbackBasemap] = useState(null);
  const [basemapMenuOpen, setBasemapMenuOpen] = useState(false);
  const [legendCollapsed, setLegendCollapsed] = useState(false);
  const [trackedHudSnap, setTrackedHudSnap] = useState(null);
  const [liveSummary, setLiveSummary] = useState({ apiCount: 0, estCount: 0, jstTime: '' });
  const [geologyMode, setGeologyMode] = useState('glf');
  const [groundMode, setGroundMode] = useState('arv');
  const [seismicProbMode, setSeismicProbMode] = useState('t30_6l');
  const [showGsiAfm, setShowGsiAfm] = useState(true);
  useEffect(() => {
    geoProbeActiveRef.current = Boolean(
      overlays?.geology_map || overlays?.ground_amplification || overlays?.seismic_prob
    );
  }, [overlays?.geology_map, overlays?.ground_amplification, overlays?.seismic_prob]);
  const tileFallbackActive = fallbackBasemap === basemap;

  useEffect(() => {
    const onDocDown = (e) => {
      if (basemapRef.current && !basemapRef.current.contains(e.target)) {
        setBasemapMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('touchstart', onDocDown, { passive: true });
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('touchstart', onDocDown);
    };
  }, []);

  const metricDef = METRIC_BY_KEY[activeMetric] || null;
  const { minVal, maxVal } = useMemo(() => {
    if (!metricDef) return { minVal: 0, maxVal: 1 };
    const vals = prefectures.map((p) => p[activeMetric]).filter((v) => v != null && Number.isFinite(v));
    if (!vals.length) return { minVal: 0, maxVal: 1 };
    return { minVal: Math.min(...vals), maxVal: Math.max(...vals) };
  }, [prefectures, activeMetric, metricDef]);

  const prefMap = useMemo(() => Object.fromEntries(prefectures.map((p) => [p.id, p])), [prefectures]);

  const radarFrames = useMemo(() => {
    const nowFrame = cityLive?.radarTimes?.[0] ? [{ ...cityLive.radarTimes[0], label: tr(langCode, '實況', '実況', 'Now') }] : [];
    const fc = (liveData?.radarForecastTimes || cityLive?.radarForecastTimes || []).slice(0, 12).map((f, idx) => ({
      ...f,
      label: `+${(idx + 1) * 5}m`,
    }));
    const combined = [...nowFrame, ...fc];
    return combined.length ? combined : [];
  }, [cityLive, liveData, langCode]);

  // Radar forecast animation timer
  useEffect(() => {
    if (!overlays.rain_radar || !radarPlaying || radarFrames.length < 2) return undefined;
    const tid = setInterval(() => {
      setRadarFrameIdx((i) => (i + 1) % radarFrames.length);
    }, 900);
    return () => clearInterval(tid);
  }, [overlays.rain_radar, radarPlaying, radarFrames.length]);

  // 1. Initialize Leaflet Map + Custom SVG Panes + Universal 2-Stage Popup Hook + Measure Click
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const isCoarsePointer = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
    const initV = initialViewRef.current;
    const map = L.map(mapElRef.current, {
      center: initV && Number.isFinite(initV.lat) && Number.isFinite(initV.lng) ? [initV.lat, initV.lng] : [36.4, 137.8],
      zoom: initV && Number.isFinite(initV.zoom) ? initV.zoom : 5.5,
      minZoom: 4,
      maxZoom: 18,
      zoomControl: false,
      tapTolerance: 22,
      doubleClickZoom: !isCoarsePointer,
    });

    const panes = [
      ['prefPane', 380],
      ['himawariPane', 398, 'none'],
      ['radarPane', 405, 'none'],
      ['geologyPane', 408, 'none'],
      ['hazardPane', 412, 'none'],
      ['faultPane', 430],
      ['expresswayPane', 435],
      ['allRailPane', 442],
      ['railTrackPane', 450],
      ['poiPane', 485],
      ['allStationPane', 530],
      ['railStationPane', 550],
      ['poiBadgePane', 630],
    ];
    panes.forEach(([name, zIndex, pe]) => {
      const p = map.createPane(name);
      p.style.zIndex = String(zIndex);
      if (pe) p.style.pointerEvents = pe;
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.control.scale({ position: 'bottomright', imperial: false }).addTo(map);

    // Universal 2-Stage Map Info Card UX: inject "詳情 ›" footer inside every Leaflet popup
    let popupObs = null;
    const ensurePopupDetailButton = (contentEl) => {
      if (!contentEl || contentEl.querySelector('.jp-popup-detail-footer')) return;
      const footer = document.createElement('div');
      footer.className = 'jp-popup-detail-footer';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'jp-popup-detail-btn';
      btn.textContent = tr(langRef.current, '詳情 ›', '詳細 ›', 'Details ›');
      btn.addEventListener('click', (ev) => {
        L.DomEvent.stop(ev);
        map.closePopup();
        onExpandPoiRef.current?.();
      });
      footer.appendChild(btn);
      contentEl.appendChild(footer);
    };

    const onPopupOpen = (ev) => {
      if (popupObs) {
        popupObs.disconnect();
        popupObs = null;
      }
      const popupEl = ev.popup?.getElement?.();
      if (popupEl) {
        L.DomEvent.disableClickPropagation(popupEl);
        L.DomEvent.disableScrollPropagation(popupEl);
      }
      const contentEl = popupEl?.querySelector('.leaflet-popup-content');
      if (!contentEl) return;
      ensurePopupDetailButton(contentEl);
      if (typeof MutationObserver !== 'undefined') {
        popupObs = new MutationObserver(() => ensurePopupDetailButton(contentEl));
        popupObs.observe(contentEl, { childList: true });
      }
    };
    const onPopupClose = () => {
      if (popupObs) {
        popupObs.disconnect();
        popupObs = null;
      }
    };
    const onMapClick = (ev) => {
      if (measureModeRef.current && ev?.latlng) {
        setMeasurePts((prev) => [...prev, [ev.latlng.lat, ev.latlng.lng]]);
        return;
      }
      if (geoProbeActiveRef.current && ev?.latlng) {
        const { lat, lng } = ev.latlng;
        const seq = ++geoProbeSeqRef.current;
        const curLang = langRef.current || 'zh';
        if (geoProbeMarkerRef.current) {
          map.removeLayer(geoProbeMarkerRef.current);
          geoProbeMarkerRef.current = null;
        }
        const m = L.circleMarker([lat, lng], {
          pane: 'faultPane',
          radius: 7,
          color: '#ffffff',
          weight: 2.5,
          fillColor: '#0d9488',
          fillOpacity: 0.95,
        }).addTo(map);
        m.bindPopup(
          `<div style="min-width:190px;font-family:system-ui,sans-serif;font-size:12px">🪨 ${tr(curLang, '正在查詢 GSJ 地質與 J-SHIS 250m 網格…', 'GSJ地質・J-SHIS 250mメッシュ照会中…', 'Probing GSJ Geology & J-SHIS 250m…')}</div>`
        ).openPopup();
        geoProbeMarkerRef.current = m;
        fetchPointGeoSeismic(lat, lng, curLang)
          .then((probe) => {
            if (seq !== geoProbeSeqRef.current) return;
            const liveL = langRef.current || curLang;
            if (geoProbeMarkerRef.current) {
              geoProbeMarkerRef.current.setPopupContent(buildGeoProbePopupHtml(probe, liveL));
              if (!geoProbeMarkerRef.current.isPopupOpen()) geoProbeMarkerRef.current.openPopup();
            }
            if (probe?.hasData) {
              onSelectPoiRef.current?.({ ...probe, category: 'geo_seismic_probe' }, false);
            }
          })
          .catch(() => {
            if (seq === geoProbeSeqRef.current && geoProbeMarkerRef.current) {
              geoProbeMarkerRef.current.setPopupContent(
                `<div style="font-size:11.5px;color:#dc2626">${tr(langRef.current || 'zh', '地質／地震網格查詢逾時，請再試一次。', '照会がタイムアウトしました。再度お試しください。', 'Geo-seismic probe timed out. Please retry.')}</div>`
              );
            }
          });
      }
    };
    const onZoomChange = () => setMapZoom(map.getZoom());
    const onMoveEndSync = () => {
      const c = map.getCenter();
      onViewChangeRef.current?.({
        lat: Number(c.lat.toFixed(5)),
        lng: Number(c.lng.toFixed(5)),
        zoom: Number(map.getZoom().toFixed(2)),
      });
    };

    const isCompactViewport = typeof window !== 'undefined' && window.innerWidth <= 820;
    L.Popup.prototype.options.autoPanPaddingTopLeft = L.point(12, isCompactViewport ? 104 : 96);
    L.Popup.prototype.options.autoPanPaddingBottomRight = L.point(12, isCompactViewport ? 116 : 36);

    map.on('popupopen', onPopupOpen);
    map.on('popupclose', onPopupClose);
    map.on('click', onMapClick);
    map.on('zoomend', onZoomChange);
    map.on('moveend', onMoveEndSync);

    const keys = [
      'earthquakes', 'volcanoes', 'jma_warnings', 'nuclear', 'hospitals', 'evacuation_shelters', 'power_grid', 'active_faults',
      'amedas', 'aqi_stations', 'marine_buoys',
      'all_railways', 'lrt_tram', 'monorail_agt', 'cable_lrt_other', 'rail_construction', 'rail_planned', 'all_rail_stations', 'shinkansen', 'live_trains', 'urban_rail', 'limited_express', 'rail_alerts',
      'expressways', 'road_construction', 'road_planned', 'sa_pa', 'michi_no_eki', 'fuel_stations', 'ev_chargers', 'highway_buses', 'domestic_flights', 'airports', 'ferries', 'city_water_transit', 'cruise_ports', 'ev_energy',
      'public_toilets', 'water_stations', 'shopping_malls', 'hotels_stays', 'convenience_stores', 'restaurants_dining', 'cafes_sweets', 'supermarkets_drugs',
      'live_news', 'live_webcams', 'universities', 'shopping_districts', 'gourmet_markets',
      'attractions', 'onsen_ski', 'mountains', 'events', 'outdoor_trails', 'sakura_koyo',
      'checkin_castles', 'checkin_visited',
    ];
    keys.forEach((k) => {
      layersRef.current[k] = L.layerGroup().addTo(map);
    });

    let resizeTimer = null;
    const handleResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        try {
          map.invalidateSize({ animate: false });
        } catch {
          // ignore
        }
      }, 100);
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    let resizeObs = null;
    if (typeof ResizeObserver !== 'undefined' && mapElRef.current) {
      resizeObs = new ResizeObserver(() => handleResize());
      resizeObs.observe(mapElRef.current);
    }

    mapRef.current = map;

    return () => {
      map.off('popupopen', onPopupOpen);
      map.off('popupclose', onPopupClose);
      map.off('click', onMapClick);
      map.off('zoomend', onZoomChange);
      map.off('moveend', onMoveEndSync);
      if (popupObs) popupObs.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      if (resizeObs) resizeObs.disconnect();
      if (resizeTimer) clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // 2. Basemap Tile Layer (only falls back to OSM if primary GSI tiles genuinely fail to load)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) {
      map.removeLayer(tileRef.current);
      tileRef.current = null;
    }
    const cfg = getBasemapConfig(basemap);
    let loadedCount = 0;
    let errCount = 0;
    let switched = false;
    const tl = L.tileLayer(cfg.url, { attribution: cfg.attr, maxZoom: cfg.maxZoom });
    tl.on('tileload', () => {
      loadedCount += 1;
      if (!switched) setFallbackBasemap((prev) => (prev === basemap ? null : prev));
    });
    tl.on('tileerror', () => {
      errCount += 1;
      if (!switched && loadedCount === 0 && errCount >= 6 && basemap !== 'osm') {
        switched = true;
        map.removeLayer(tl);
        setFallbackBasemap(basemap);
        tileRef.current = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '© OpenStreetMap contributors (Auto Fallback)',
          maxZoom: 19,
        }).addTo(map);
      }
    });
    tl.addTo(map);
    tileRef.current = tl;
  }, [basemap]);

  // 3. JMA Live & +60m Animated Rain Radar Tile Overlay
  const activeRadar = radarFrames[Math.min(radarFrameIdx, Math.max(0, radarFrames.length - 1))] || cityLive?.radarTimes?.[0];
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (radarTileRef.current) {
      map.removeLayer(radarTileRef.current);
      radarTileRef.current = null;
    }
    if (!overlays.rain_radar || !activeRadar?.basetime || !activeRadar?.validtime) return;

    const url = `https://www.jma.go.jp/bosai/jmatile/data/nowc/${activeRadar.basetime}/none/${activeRadar.validtime}/surf/hrpns/{z}/{x}/{y}.png`;
    radarTileRef.current = L.tileLayer(url, {
      pane: 'radarPane',
      opacity: 0.68,
      maxNativeZoom: 10,
      maxZoom: 18,
      attribution: '© JMA Nowcast Radar',
    }).addTo(map);
  }, [overlays.rain_radar, activeRadar]);

  // 3b. JMA Himawari-9 Live Satellite Infrared Cloud Overlay
  const himawari = liveData?.himawariLatest || cityLive?.himawariLatest;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (himawariTileRef.current) {
      map.removeLayer(himawariTileRef.current);
      himawariTileRef.current = null;
    }
    if (!overlays.himawari || !himawari?.basetime || !himawari?.validtime) return;
    const url = `https://www.jma.go.jp/bosai/himawari/data/satimg/${himawari.basetime}/fd/${himawari.validtime}/B13/TBB/{z}/{x}/{y}.jpg`;
    himawariTileRef.current = L.tileLayer(url, {
      pane: 'himawariPane',
      opacity: 0.56,
      maxNativeZoom: 5,
      maxZoom: 18,
      attribution: '© JMA Himawari-9',
    }).addTo(map);
  }, [overlays.himawari, himawari]);

  // 3c. Official MLIT / GSI Flood, Tsunami & Landslide Hazard Raster Overlays
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const syncHazard = (ref, active, tilePaths, attr) => {
      if (ref.current) {
        map.removeLayer(ref.current);
        ref.current = null;
      }
      if (!active) return;
      const paths = Array.isArray(tilePaths) ? tilePaths : [tilePaths];
      if (paths.length === 1) {
        ref.current = L.tileLayer(`https://disaportaldata.gsi.go.jp/raster/${paths[0]}/{z}/{x}/{y}.png`, {
          pane: 'hazardPane',
          opacity: 0.65,
          maxNativeZoom: 17,
          maxZoom: 18,
          attribution: attr,
        }).addTo(map);
      } else {
        ref.current = L.layerGroup(
          paths.map((p) =>
            L.tileLayer(`https://disaportaldata.gsi.go.jp/raster/${p}/{z}/{x}/{y}.png`, {
              pane: 'hazardPane',
              opacity: 0.62,
              maxNativeZoom: 17,
              maxZoom: 18,
              attribution: attr,
            })
          )
        ).addTo(map);
      }
    };
    syncHazard(hazardFloodRef, overlays.hazard_flood, '01_flood_l2_shinsuishin_data', '© MLIT/GSI Flood Hazard');
    syncHazard(hazardTsunamiRef, overlays.hazard_tsunami, '04_tsunami_newlegend_data', '© MLIT/GSI Tsunami Hazard');
    syncHazard(
      hazardLandslideRef,
      overlays.hazard_landslide,
      ['05_dosekiryukeikaikuiki', '05_kyukeishakeikaikuiki'],
      '© MLIT/GSI Debris Flow & Steep Slope Hazard'
    );
  }, [overlays.hazard_flood, overlays.hazard_tsunami, overlays.hazard_landslide]);

  // 3d. AIST/GSJ Geology V2, NIED J-SHIS V4 Ground Amplification & Y2024 30-Yr Quake Probability WMS 1.3.0, GSI AFM
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const removeRef = (ref) => {
      if (ref.current) {
        map.removeLayer(ref.current);
        ref.current = null;
      }
    };

    const JP_TILE_BOUNDS = [
      [20.0, 122.0],
      [46.5, 149.5],
    ];
    const attachTileRetry = (layer, maxRetries = 2) => {
      layer.on('tileerror', (ev) => {
        const tile = ev?.tile;
        if (!tile) return;
        const attempt = Number(tile.dataset.retry || 0);
        if (attempt >= maxRetries) return;
        tile.dataset.retry = String(attempt + 1);
        const origSrc = tile.dataset.origSrc || tile.src;
        tile.dataset.origSrc = origSrc;
        const delay = attempt === 0 ? 600 : 1400;
        setTimeout(() => {
          if (tile.isConnected) {
            tile.src = `${origSrc}${origSrc.includes('?') ? '&' : '?'}_r=${attempt + 1}`;
          }
        }, delay);
      });
      return layer;
    };

    removeRef(geologyTileRef);
    if (overlays.geology_map) {
      geologyTileRef.current = attachTileRetry(
        L.tileLayer(GSJ_TILE_URL(geologyMode), {
          pane: 'geologyPane',
          opacity: 0.72,
          minZoom: 4,
          maxNativeZoom: 13,
          maxZoom: 18,
          bounds: JP_TILE_BOUNDS,
          attribution: '© AIST Geological Survey of Japan (GSJ V2)',
        })
      ).addTo(map);
    }

    removeRef(groundAmpTileRef);
    if (overlays.ground_amplification) {
      const gMode = JSHIS_GROUND_MODES[groundMode] || JSHIS_GROUND_MODES.arv;
      groundAmpTileRef.current = attachTileRetry(
        L.tileLayer.wms('https://www.j-shis.bosai.go.jp/map/wms/sstrct/V4', {
          pane: 'geologyPane',
          layers: gMode.layer,
          format: 'image/png',
          transparent: true,
          version: '1.3.0',
          crs: L.CRS.EPSG3857,
          uppercase: true,
          tileSize: 512,
          opacity: 0.68,
          maxZoom: 18,
          bounds: JP_TILE_BOUNDS,
          attribution: '© NIED J-SHIS V4 Surface Ground',
        })
      ).addTo(map);
    }

    removeRef(seismicProbTileRef);
    if (overlays.seismic_prob) {
      const pMode = JSHIS_PROB_MODES[seismicProbMode] || JSHIS_PROB_MODES.t30_6l;
      seismicProbTileRef.current = attachTileRetry(
        L.tileLayer.wms('https://www.j-shis.bosai.go.jp/map/wms/pshm/Y2024', {
          pane: 'hazardPane',
          layers: pMode.layer,
          format: 'image/png',
          transparent: true,
          version: '1.3.0',
          crs: L.CRS.EPSG3857,
          uppercase: true,
          tileSize: 512,
          opacity: 0.72,
          maxZoom: 18,
          bounds: JP_TILE_BOUNDS,
          attribution: '© NIED J-SHIS Y2024 Probabilistic Seismic Hazard',
        })
      ).addTo(map);
    }

    removeRef(gsiAfmTileRef);
    if (overlays.active_faults && showGsiAfm) {
      gsiAfmTileRef.current = L.tileLayer('https://cyberjapandata.gsi.go.jp/xyz/afm/{z}/{x}/{y}.png', {
        pane: 'hazardPane',
        opacity: 0.8,
        minZoom: 10,
        maxNativeZoom: 16,
        maxZoom: 18,
        bounds: JP_TILE_BOUNDS,
        attribution: '© GSI Japan Active Fault Map (afm)',
      }).addTo(map);
    }

    if (!overlays.geology_map && !overlays.ground_amplification && !overlays.seismic_prob && geoProbeMarkerRef.current) {
      map.removeLayer(geoProbeMarkerRef.current);
      geoProbeMarkerRef.current = null;
    }
  }, [
    overlays.geology_map,
    overlays.ground_amplification,
    overlays.seismic_prob,
    overlays.active_faults,
    geologyMode,
    groundMode,
    seismicProbMode,
    showGsiAfm,
  ]);

  // 3e. NIED J-SHIS 149 Major Active Faults & 10 HERP 2026 Subduction Megathrust Zones
  useEffect(() => {
    const map = mapRef.current;
    const grp = layersRef.current.active_faults;
    if (!map || !grp) return;
    grp.clearLayers();
    if (!overlays.active_faults || !geoSeismicData) return;

    const drawAll = () => {
      grp.clearLayers();
      const zoom = map.getZoom();

      (geoSeismicData.subductionZones || []).forEach((zone) => {
        if (!Array.isArray(zone.poly) || zone.poly.length < 3) return;
        const isR3 = zone.rank === 'III';
        const color = isR3 ? '#be123c' : '#d97706';
        const poly = L.polygon(zone.poly, {
          pane: 'faultPane',
          color,
          weight: isR3 ? 2 : 1.5,
          dashArray: '6 4',
          fillColor: color,
          fillOpacity: isR3 ? 0.14 : 0.09,
        });
        const label = pickName(zone, langCode);
        const probShort = langCode === 'en' ? zone.prob30En : langCode === 'ja' ? zone.prob30Ja : zone.prob30Zh;
        poly.bindTooltip(`${label} · ${zone.mag} · ${probShort}`, { sticky: true });
        poly.bindPopup(() => buildSubductionPopupHtml(zone, langCode));
        poly.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          onSelectPoiRef.current?.({ ...zone, category: 'subduction_zones', lat: zone.center?.[0], lng: zone.center?.[1] }, false);
        });
        poly.addTo(grp);
      });

      (geoSeismicData.activeFaults || []).forEach((flt) => {
        const rm = getFaultRankMeta(flt.rank, langCode);
        const fTitle = langCode === 'en' ? (flt.en || flt.ja) : langCode === 'ja' ? flt.ja : (flt.zh || flt.ja);
        const onPickFault = (e) => {
          L.DomEvent.stopPropagation(e);
          onSelectPoiRef.current?.({ ...flt, category: 'active_faults', lat: flt.center?.[0], lng: flt.center?.[1] }, false);
        };

        if (zoom >= 9 && Array.isArray(flt.planes)) {
          flt.planes.forEach((planeRing) => {
            if (!Array.isArray(planeRing) || planeRing.length < 3) return;
            const pPoly = L.polygon(planeRing, {
              pane: 'faultPane',
              color: rm.color,
              weight: 1,
              opacity: 0.45,
              fillColor: rm.color,
              fillOpacity: 0.1,
            });
            pPoly.bindPopup(() => buildFaultPopupHtml(flt, langCode));
            pPoly.on('click', onPickFault);
            pPoly.addTo(grp);
          });
        }

        (flt.traces || []).forEach((pts) => {
          if (!Array.isArray(pts) || pts.length < 2) return;
          const halo = L.polyline(pts, {
            pane: 'faultPane',
            color: '#ffffff',
            weight: zoom >= 9 ? 5.2 : 4.0,
            opacity: 0.72,
            interactive: false,
          });
          halo.addTo(grp);

          const pl = L.polyline(pts, {
            pane: 'faultPane',
            color: rm.color,
            weight: flt.rank === 'S' ? 3.0 : flt.rank === 'A' ? 2.4 : 1.9,
            opacity: 0.92,
            dashArray: flt.rank === 'X' ? '4 4' : undefined,
          });
          pl.bindTooltip(`${fTitle} (${rm.shortLabel})`, { sticky: true });
          pl.bindPopup(() => buildFaultPopupHtml(flt, langCode));
          pl.on('click', onPickFault);
          pl.addTo(grp);
        });
      });
    };

    drawAll();
    map.on('zoomend', drawAll);
    return () => {
      map.off('zoomend', drawAll);
    };
  }, [overlays.active_faults, geoSeismicData, langCode]);

  // 4. 47 Prefectures Choropleth + Subtle Interactive Outlines
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !prefGeoJson) return;
    if (prefLayerRef.current) {
      map.removeLayer(prefLayerRef.current);
      prefLayerRef.current = null;
    }

    const isClean = activeMetric === 'none' || !metricDef;
    const layer = L.geoJSON(prefGeoJson, {
      pane: 'prefPane',
      style: (feature) => {
        const pid = feature?.properties?.id;
        const p = prefMap[pid];
        const isSel = selectedPrefId === pid;
        if (isClean) {
          return {
            color: isSel ? '#0b5cab' : '#64748b',
            weight: isSel ? 2.4 : 0.7,
            opacity: isSel ? 0.95 : 0.35,
            fillColor: '#0b5cab',
            fillOpacity: isSel ? 0.08 : 0.01,
          };
        }
        const val = p?.[activeMetric];
        const fill = getColorForValue(val, minVal, maxVal, metricDef.palette);
        return {
          color: isSel ? '#0f172a' : '#ffffff',
          weight: isSel ? 2.4 : 0.9,
          opacity: 0.9,
          fillColor: fill,
          fillOpacity: val != null ? 0.64 : 0.15,
        };
      },
      onEachFeature: (feature, lyr) => {
        const pid = feature?.properties?.id;
        lyr.on('mouseover', () => {
          const p = prefMap[pid];
          if (p) setHoveredPref(p);
          if (!isClean) lyr.setStyle({ weight: 2.2, color: '#0f172a' });
        });
        lyr.on('mouseout', () => {
          setHoveredPref(null);
          layer.resetStyle(lyr);
        });
        lyr.on('click', () => {
          if (!measureModeRef.current && !geoProbeActiveRef.current) onSelectPrefRef.current?.(pid);
        });
      },
    }).addTo(map);

    prefLayerRef.current = layer;
  }, [prefGeoJson, activeMetric, metricDef, prefMap, minVal, maxVal, selectedPrefId]);

  // 5. Shinkansen 10 Lines + 108 Stations (Curved MLIT N02-24 / OSM Tracks + Live JST Timetables)
  useEffect(() => {
    const grp = layersRef.current.shinkansen;
    if (!grp) return;
    grp.clearLayers();
    if (!overlays.shinkansen) return;

    const activeSet = new Set(selectedShinkansen || []);
    const activeLines = ALL_SHINKANSEN_LINES.filter((l) => activeSet.has(l.code));
    const shownStations = new Set();

    const shkEntries = activeLines
      .map((line, idx) => {
        const stationCoords = line.stationIds.map((id) => SHINKANSEN_STATIONS[id]).filter(Boolean).map((s) => [s.lat, s.lng]);
        const segs = railGeo?.shinkansen?.[line.code]?.segments || (stationCoords.length >= 2 ? [stationCoords] : []);
        return { line, segs, id: line.code, segments: segs, priority: idx };
      })
      .filter((e) => e.segs.length > 0);
    const shkOffsets = computeParallelLineOffsets(shkEntries, { cellDeg: 0.0025, spacingPx: 3.4, maxHalfSlots: 2.0 });

    shkEntries.forEach(({ line, segs }) => {
      const pOff = shkOffsets.get(line.code);
      createParallelPolyline(L, segs, {
        pane: 'railTrackPane',
        color: '#ffffff',
        weight: 5.8,
        opacity: 0.9,
        smoothFactor: 0.2,
        interactive: false,
        parallelOffsets: pOff,
      }).addTo(grp);
      const linePl = createParallelPolyline(L, segs, {
        pane: 'railTrackPane',
        color: line.color,
        weight: 3.4,
        opacity: 0.95,
        smoothFactor: 0.2,
        parallelOffsets: pOff,
      });
      linePl.bindTooltip(`${line.zh} (${line.operator})`, { sticky: true });
      linePl.bindPopup((layer) => {
        const profile = getRailLineProfile(line, 'shinkansen_line');
        const alerts = matchRailAlertsForLine(line.zh, cityLive?.railAlerts || []);
        const corrIds = SHINKANSEN_FULL_CORRIDORS[line.code] || line.stationIds || [];
        const ordSt = corrIds
          .map((sid) => SHINKANSEN_STATIONS[sid])
          .filter(Boolean)
          .map((st) => ({ id: st.id, name: st.zh, nameEn: st.en, lat: st.lat, lng: st.lng }));
        const pt = layer?.getPopup?.()?.getLatLng?.();
        const near = findNearestStationOnLine(ordSt, pt?.lat, pt?.lng);
        const timetable = buildStationTimetable({
          stationName: near?.station?.name || '東京',
          stationId: near?.station?.id || '',
          shinkansenCodes: [line.code],
          railAlerts: cityLive?.railAlerts || [],
          nowDate: new Date(),
          limitPerDir: 3,
        });
        return buildLinePopupHtml({
          name: pickName(line, langCode),
          operator: line.operator,
          categoryLabel: tr(langCode, '新幹線', '新幹線', 'Shinkansen'),
          color: line.color,
          stationCount: line.stationIds.length,
          km: line.lengthKm || 0,
          profile,
          terminiZh: line.routeZh,
          alerts,
          timetable,
          nearestStation: near?.station,
          lang: langCode,
        });
      });
      linePl.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        const midSt = SHINKANSEN_STATIONS[line.stationIds[Math.floor(line.stationIds.length / 2)]];
        onSelectPoi(
          {
            ...line,
            category: 'shinkansen_line',
            lat: e?.latlng?.lat ?? midSt?.lat ?? 35.68,
            lng: e?.latlng?.lng ?? midSt?.lng ?? 139.77,
          },
          false
        );
      });
      linePl.addTo(grp);
      line.stationIds.forEach((sid) => shownStations.add(sid));
    });

    shownStations.forEach((sid) => {
      const st = SHINKANSEN_STATIONS[sid];
      if (!st) return;
      const primaryColor = SHINKANSEN_LINE_BY_CODE[st.lines[0]]?.color || '#0066cc';
      const marker = L.marker([st.lat, st.lng], {
        pane: 'railStationPane',
        zIndexOffset: st.major ? 420 : 300,
        icon: makeStationIcon({
          color: primaryColor,
          size: st.major ? 16 : 12.5,
          hitSize: 38,
          isMajor: Boolean(st.major),
        }),
      });
      marker.bindTooltip(`${st.zh}駅`, { direction: 'top', offset: [0, -9] });

      marker.bindPopup(() => {
        const timetable = buildStationTimetable({
          stationName: st.zh,
          stationId: st.id,
          lat: st.lat,
          lng: st.lng,
          shinkansenCodes: st.lines || [],
          allRailwaysData,
          allStationsData,
          railAlerts: cityLive?.railAlerts || [],
          nowDate: new Date(),
          limitPerDir: 3,
          includeTransfers: Boolean(allRailwaysData),
        });
        const ops = [...new Set((st.lines || []).map((c) => SHINKANSEN_LINE_BY_CODE[c]?.operator).filter(Boolean))];
        return buildStationPopupHtml({
          name: `${st.zh}駅`,
          nameEn: st.en,
          operators: ops,
          timetable,
          xfer: st.xfer || tr(langCode, '新幹線停靠站', '新幹線停車駅', 'Shinkansen Station'),
          lang: langCode,
        });
      });
      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectShinkansenStation?.(st.id, false);
      });
      marker.addTo(grp);
    });
  }, [overlays.shinkansen, selectedShinkansen, railGeo, allRailwaysData, allStationsData, cityLive, langCode, onSelectShinkansenStation, onSelectPoi]);

  // 5b. All-System Real-Time Moving Vehicles (Shinkansen, Rail, Cable/LRT, Bus, Flight, Ferry, Water Bus)
  // 5b. Live Animated Vehicles (All-Japan Shinkansen + Railways + LRT/Monorail + Expressways + Bus + Flights + Ferries)
  useEffect(() => {
    const map = mapRef.current;
    const grp = layersRef.current.live_trains;
    if (!map || !grp) return undefined;
    const vMap = liveVehicleMapRef.current;

    const toTrackHudSnap = (snap, langVal = langCode) => {
      if (!snap) return null;
      const tL = normalizeLang(langVal);
      const speed = snap.liveSpeedKmh == null ? null : Math.round(snap.liveSpeedKmh);
      const modeIcon =
        snap.modeKey === 'flight'
          ? '✈️'
          : snap.modeKey === 'ferry'
          ? '⛴️'
          : snap.modeKey === 'water' || snap.modeKey === 'water_bus'
          ? '🛥️'
          : snap.modeKey === 'bus' || snap.modeKey === 'highway_bus' || snap.modeKey === 'sightseeing_bus'
          ? '🚌'
          : snap.modeKey === 'lrt' || snap.modeKey === 'lrt_tram' || snap.modeKey === 'tram_mono'
          ? '🚊'
          : snap.modeKey === 'cable_ropeway'
          ? '🚡'
          : snap.modeKey === 'monorail' || snap.modeKey === 'mono_other'
          ? '🚝'
          : '🚆';
      const nextStopName =
        (typeof snap.nextStop === 'object'
          ? (tL === 'en' ? (snap.nextStop?.nameEn || snap.nextStop?.name) : snap.nextStop?.name)
          : snap.nextStop) ||
        snap.destName ||
        '--';
      const fromStopName =
        (typeof snap.fromStop === 'object'
          ? (tL === 'en' ? (snap.fromStop?.nameEn || snap.fromStop?.name) : snap.fromStop?.name)
          : snap.fromStop) || '';
      return {
        id: snap.id,
        isLiveApi: Boolean(snap.isLiveApi),
        sourceLabel: snap.sourceLabel || '',
        lineName: snap.serviceLabel || snap.lineName || snap.id,
        badge: tr(tL, snap.modeBadgeZh, snap.modeBadgeJa || zhToJaText(snap.modeBadgeZh), snap.modeBadgeEn) || snap.shortLabel || 'LIVE',
        color: snap.color || '#0284c7',
        modeIcon,
        kmh: speed,
        nextStop: nextStopName,
        dirLabel: snap.destName ? tr(tL, `往 ${snap.destName}`, `${snap.destName}方面`, `to ${snap.destName}`) : '',
        isStopped: speed != null && speed < 3 && Boolean(fromStopName),
        stopLabel: fromStopName || nextStopName || '',
      };
    };

    const activeOverlays = {
      live_trains: overlays.live_trains,
      shinkansen: overlays.shinkansen,
      all_railways: overlays.all_railways,
      lrt_tram: overlays.lrt_tram,
      monorail_agt: overlays.monorail_agt,
      cable_lrt_other: overlays.cable_lrt_other,
      urban_rail: overlays.urban_rail,
      limited_express: overlays.limited_express,
      highway_buses: overlays.highway_buses,
      domestic_flights: overlays.domestic_flights,
      ferries: overlays.ferries,
      city_water_transit: overlays.city_water_transit,
    };

    const rebuildVehicles = () => {
      if (!activeOverlays.live_trains) {
        grp.clearLayers();
        vMap.clear();
        setLiveSummary({ apiCount: 0, estCount: 0, jstTime: '' });
        return;
      }

      const b = map.getBounds();
      const boundsObj = b
        ? {
            south: b.getSouth(),
            north: b.getNorth(),
            west: b.getWest(),
            east: b.getEast(),
          }
        : null;
      const z = map.getZoom();

      const specs = buildLiveTransitSpecs({
        overlays: activeOverlays,
        selectedShinkansen,
        selectedRailCats,
        railGeo,
        allRailwaysData,
        allStationsData,
        bounds: boundsObj,
        zoom: z,
        cityLive,
        transitLive,
      });

      let apiCount = 0;
      let estCount = 0;
      const nextById = new Map();
      specs.forEach((s) => {
        nextById.set(s.id, s);
        if (s.isLiveApi) apiCount += 1;
        else estCount += 1;
      });
      setLiveSummary({ apiCount, estCount, jstTime: getJstNow().timeStr });

      const nowMs = Date.now();
      const activeTrackId = trackedVehicleIdRef.current;

      // Diff-reconcile existing markers (never tear down held/popup-open or locked-on vehicles)
      for (const [id, entry] of vMap.entries()) {
        const updatedSpec = nextById.get(id);
        if (updatedSpec) {
          entry.spec = updatedSpec;
          const snap = computeVehicleTelemetry(updatedSpec, nowMs);
          entry.marker.setLatLng([snap.lat, snap.lng]);
          if (entry.marker.isPopupOpen?.()) {
            entry.marker.setPopupContent(buildLiveVehiclePopupHtml(snap, langRef.current));
          }
          nextById.delete(id);
        } else if (id !== activeTrackId && !entry.marker.isPopupOpen?.()) {
          grp.removeLayer(entry.marker);
          vMap.delete(id);
        }
      }

      // Spawn new vehicles entering the viewport
      for (const spec of nextById.values()) {
        const snap = computeVehicleTelemetry(spec, nowMs);
        const m = L.marker([snap.lat, snap.lng], {
          pane: 'railStationPane',
          zIndexOffset:
            spec.id === activeTrackId
              ? 920
              : spec.isLiveApi
              ? 700
              : spec.modeKey === 'shinkansen'
              ? 680
              : spec.modeKey === 'flight'
              ? 660
              : 620,
          icon: makePinIcon({
            type: spec.pinType || 'train_live',
            bg: spec.color,
            textColor: spec.textColor,
            size: spec.pinSize || 20,
            label: spec.shortLabel,
            pulse: spec.isLiveApi || spec.modeKey === 'shinkansen' || spec.modeKey === 'flight' || spec.id === activeTrackId,
          }),
        });

        const entry = { marker: m, spec };
        m.bindPopup(
          () => buildLiveVehiclePopupHtml(computeVehicleTelemetry(entry.spec, Date.now()), langRef.current),
          { maxWidth: 330 }
        );
        m.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          const liveSnap = computeVehicleTelemetry(entry.spec, Date.now());
          onTrackVehicleRef.current?.(entry.spec.id, true);
          setTrackedHudSnap(toTrackHudSnap(liveSnap, langRef.current));
          const routePathLabel =
            liveSnap.originName && liveSnap.destName
              ? `${liveSnap.originName} → ${liveSnap.destName}`
              : '';
          onSelectPoiRef.current?.(
            {
              ...liveSnap,
              zh: `${liveSnap.lineName} · ${liveSnap.serviceLabel}`,
              en: [liveSnap.operator, routePathLabel].filter(Boolean).join(' · ') || liveSnap.lineName,
              routeName: liveSnap.lineName,
              serviceName: liveSnap.serviceLabel,
              category: 'live_vehicle',
            },
            false
          );
        });
        m.addTo(grp);
        vMap.set(spec.id, entry);
      }
    };

    rebuildVehicles();
    if (!activeOverlays.live_trains) return undefined;

    let rebuildTimer = null;
    const onViewportChange = () => {
      clearTimeout(rebuildTimer);
      rebuildTimer = setTimeout(rebuildVehicles, 220);
    };
    const onUserDragStart = () => {
      if (followVehicleRef.current && trackedVehicleIdRef.current) {
        onTrackVehicleRef.current?.(trackedVehicleIdRef.current, false);
      }
    };
    map.on('moveend zoomend', onViewportChange);
    map.on('dragstart', onUserDragStart);

    // Rollover schedule slots every 60s so trains enter/exit operating hours cleanly
    const rolloverTid = setInterval(rebuildVehicles, 60000);

    const tid = setInterval(() => {
      const nowMs = Date.now();
      const activeTrackId = trackedVehicleIdRef.current;
      let trackedSnap = null;
      let trackedEntry = null;
      vMap.forEach((entry, id) => {
        const snap = computeVehicleTelemetry(entry.spec, nowMs);
        entry.marker.setLatLng([snap.lat, snap.lng]);
        if (entry.marker.isPopupOpen?.()) {
          entry.marker.setPopupContent(
            buildLiveVehiclePopupHtml(snap, langRef.current)
          );
        }
        if (activeTrackId && id === activeTrackId) {
          trackedSnap = snap;
          trackedEntry = entry;
        }
      });
      if (trackedSnap) {
        setTrackedHudSnap(toTrackHudSnap(trackedSnap, langRef.current));
        if (followVehicleRef.current) {
          let panLatLng = [trackedSnap.lat, trackedSnap.lng];
          if (trackedEntry?.marker?.isPopupOpen?.()) {
            const z = map.getZoom();
            const mapSizeY = map.getSize()?.y || 640;
            const offsetY = Math.round(Math.min(130, mapSizeY * 0.2));
            panLatLng = map.unproject(
              map.project([trackedSnap.lat, trackedSnap.lng], z).subtract([0, offsetY]),
              z
            );
          }
          map.panTo(panLatLng, {
            animate: true,
            duration: 0.45,
            noMoveStart: true,
          });
        }
      }
    }, 1000);

    return () => {
      clearTimeout(rebuildTimer);
      clearInterval(rolloverTid);
      clearInterval(tid);
      map.off('moveend zoomend', onViewportChange);
      map.off('dragstart', onUserDragStart);
    };
  }, [
    overlays.live_trains,
    overlays.shinkansen,
    overlays.all_railways,
    overlays.lrt_tram,
    overlays.monorail_agt,
    overlays.cable_lrt_other,
    overlays.urban_rail,
    overlays.limited_express,
    overlays.highway_buses,
    overlays.domestic_flights,
    overlays.ferries,
    overlays.city_water_transit,
    selectedShinkansen,
    selectedRailCats,
    railGeo,
    allRailwaysData,
    allStationsData,
    cityLive,
    transitLive,
    langCode,
  ]);

  // Immediate smooth re-center when lock-on tracking or followVehicle activates
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !trackedVehicleId || !followVehicle) return undefined;
    const entry = liveVehicleMapRef.current.get(trackedVehicleId);
    if (!entry) return undefined;
    const snap = computeVehicleTelemetry(entry.spec, Date.now());
    map.panTo([snap.lat, snap.lng], { animate: true, duration: 0.45, noMoveStart: true });
    entry.marker.setZIndexOffset?.(920);
    return undefined;
  }, [trackedVehicleId, followVehicle]);

  // 5c. All Japanese Railways + LRT/Tram + Monorail/AGT + Cableway Nationwide (Parallel Screen-Space Polylines)
  useEffect(() => {
    const grpAll = layersRef.current.all_railways;
    const grpLrt = layersRef.current.lrt_tram;
    const grpMono = layersRef.current.monorail_agt;
    const grpCable = layersRef.current.cable_lrt_other;
    if (grpAll) grpAll.clearLayers();
    if (grpLrt) grpLrt.clearLayers();
    if (grpMono) grpMono.clearLayers();
    if (grpCable) grpCable.clearLayers();
    if (
      (!overlays.all_railways && !overlays.lrt_tram && !overlays.monorail_agt && !overlays.cable_lrt_other) ||
      !allRailwaysData?.lines
    ) {
      return;
    }

    const CAT_META = {
      shinkansen: { zh: '新幹線', w: 2.8, prio: 0 },
      jr: { zh: 'JR在來線', w: 2.0, prio: 1 },
      metro: { zh: '地鐵 / 地下鐵', w: 2.2, prio: 2 },
      private: { zh: '私鐵', w: 1.8, prio: 3 },
      third_sector: { zh: '第三部門鐵道', w: 1.7, prio: 4 },
      lrt_tram: { zh: '輕軌 / 路面電車', w: 2.2, prio: 5 },
      tram_mono: { zh: '路面 / 輕軌', w: 2.0, prio: 5 },
      mono_other: { zh: '單軌 / 新交通 / AGT', w: 2.2, prio: 6 },
      cable_ropeway: { zh: '索道纜車 / 登山車', w: 2.3, prio: 7 },
    };
    const LRT_CATS = new Set(['lrt_tram', 'tram_mono']);
    const MONO_CATS = new Set(['mono_other']);
    const CABLE_CATS = new Set(['cable_ropeway']);
    const activeCats = new Set(
      selectedRailCats || ['shinkansen', 'jr', 'metro', 'private', 'third_sector', 'lrt_tram', 'cable_ropeway', 'mono_other']
    );

    const visibleEntries = [];
    allRailwaysData.lines.forEach((line, lIdx) => {
      const cleanSegs = (line.s || []).filter((s) => Array.isArray(s) && s.length >= 2);
      if (!cleanSegs.length) return;
      const inLrt = Boolean(overlays.lrt_tram && grpLrt && LRT_CATS.has(line.c));
      const inMono = Boolean(overlays.monorail_agt && grpMono && MONO_CATS.has(line.c));
      const inCable = Boolean(overlays.cable_lrt_other && grpCable && CABLE_CATS.has(line.c));
      const inAll = Boolean(
        overlays.all_railways && grpAll && activeCats.has(line.c) && !(overlays.shinkansen && line.c === 'shinkansen')
      );

      let targetGrp = null;
      let poiCat = 'all_railways';
      if (inLrt) {
        targetGrp = grpLrt;
        poiCat = 'lrt_tram';
      } else if (inMono) {
        targetGrp = grpMono;
        poiCat = 'monorail_agt';
      } else if (inCable) {
        targetGrp = grpCable;
        poiCat = 'cable_lrt_other';
      } else if (inAll) {
        targetGrp = grpAll;
        poiCat = LRT_CATS.has(line.c)
          ? 'lrt_tram'
          : MONO_CATS.has(line.c)
          ? 'monorail_agt'
          : CABLE_CATS.has(line.c)
          ? 'cable_lrt_other'
          : 'all_railways';
      }
      if (!targetGrp) return;

      const meta = CAT_META[line.c] || { zh: line.c, w: 1.8, prio: 4 };
      const officialCol = resolveOfficialLineColor(line.n, line.col, line.c);
      visibleEntries.push({
        id: line.id || `${line.n}_${lIdx}`,
        line,
        cleanSegs,
        targetGrp,
        poiCat,
        meta,
        color: officialCol,
        priority: meta.prio ?? 4,
      });
    });

    if (!visibleEntries.length) return;

    const railOffsets = computeParallelLineOffsets(
      visibleEntries.map((e) => ({ id: e.id, segments: e.cleanSegs, priority: e.priority })),
      { cellDeg: 0.0022, spacingPx: 2.6, maxHalfSlots: 2.5 }
    );

    visibleEntries.forEach(({ id, line, cleanSegs, targetGrp, poiCat, meta, color }) => {
      const baseW = meta.w;
      const isRopeway = line.c === 'cable_ropeway';
      const pOff = railOffsets.get(id);
      if (isRopeway || targetGrp !== grpAll) {
        createParallelPolyline(L, cleanSegs, {
          pane: 'allRailPane',
          color: '#ffffff',
          weight: baseW + 2.2,
          opacity: 0.85,
          smoothFactor: 0.2,
          interactive: false,
          parallelOffsets: pOff,
        }).addTo(targetGrp);
      }
      const pl = createParallelPolyline(L, cleanSegs, {
        pane: 'allRailPane',
        color,
        weight: baseW,
        opacity: 0.9,
        dashArray: isRopeway ? '6 4' : undefined,
        smoothFactor: 0.2,
        lineCap: 'round',
        lineJoin: 'round',
        parallelOffsets: pOff,
      });
      pl.on('mouseover', () => {
        pl.setStyle({ weight: baseW + 2.2, opacity: 1 });
        pl.bringToFront();
      });
      pl.on('mouseout', () => {
        pl.setStyle({ weight: baseW, opacity: 0.9 });
      });
      const iconEm = line.c === 'cable_ropeway' ? '🚡' : LRT_CATS.has(line.c) ? '🚊' : MONO_CATS.has(line.c) ? '🚝' : '🚆';
      pl.bindTooltip(`${iconEm} ${line.n} (${line.o})`, { sticky: true });
      pl.bindPopup((layer) => {
        const profile = getRailLineProfile(line, 'all_railways');
        const ordSt = allStationsData ? getOrderedStationsForLine(line, allStationsData) : [];
        const { terminiZh } = buildLineDirectionLabels({
          lineName: line.n,
          routeZh: profile.routeZh,
          orderedStations: ordSt,
        });
        const pt = layer?.getPopup?.()?.getLatLng?.();
        const near = findNearestStationOnLine(ordSt, pt?.lat, pt?.lng);
        const timetable = buildStationTimetable({
          stationName: near?.station?.name || line.n,
          lat: near?.station?.lat ?? pt?.lat,
          lng: near?.station?.lng ?? pt?.lng,
          lineNames: [line.n],
          operators: [line.o].filter(Boolean),
          allRailwaysData,
          allStationsData,
          railAlerts: cityLive?.railAlerts || [],
          nowDate: new Date(),
          limitPerDir: 6,
          includeTransfers: false,
        });
        const alerts = matchRailAlertsForLine(line.n, cityLive?.railAlerts || []);
        return buildLinePopupHtml({
          name: line.n,
          operator: line.o,
          categoryLabel: tr(langCode, profile.categoryLabelZh, zhToJaText(profile.categoryLabelZh), profile.categoryLabelEn),
          color,
          stationCount: line.st || ordSt.length,
          km: line.km || 0,
          profile,
          terminiZh,
          alerts,
          timetable,
          nearestStation: near?.station,
          lang: langCode,
        });
      });
      pl.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        const bb = line.bb;
        onSelectPoi(
          {
            ...line,
            zh: line.n,
            en: `${line.n} (${line.o})`,
            catLabelZh: meta.zh,
            category: poiCat,
            lat: e?.latlng?.lat ?? (bb ? (bb[0] + bb[2]) / 2 : 35.68),
            lng: e?.latlng?.lng ?? (bb ? (bb[1] + bb[3]) / 2 : 139.77),
          },
          false
        );
      });
      pl.addTo(targetGrp);
    });
  }, [
    overlays.all_railways,
    overlays.lrt_tram,
    overlays.monorail_agt,
    overlays.cable_lrt_other,
    overlays.shinkansen,
    allRailwaysData,
    allStationsData,
    selectedRailCats,
    cityLive,
    langCode,
    onSelectPoi,
  ]);

  // 5d. Line-Bound Rail Stations (Rendered ONLY when their railway/cable/LRT lines are displayed)
  useEffect(() => {
    const map = mapRef.current;
    const grp = layersRef.current.all_rail_stations;
    if (!map || !grp) return undefined;
    const activeMap = allStationsMapRef.current;
    grp.clearLayers();
    activeMap.clear();

    const LRT_CATS = new Set(['lrt_tram', 'tram_mono']);
    const MONO_CATS = new Set(['mono_other']);
    const CABLE_CATS = new Set(['cable_ropeway']);
    const SPECIAL_CATS = new Set(['lrt_tram', 'cable_ropeway', 'mono_other', 'tram_mono']);

    const visibleLineNames = new Set();
    const activeCats = new Set(
      selectedRailCats || ['shinkansen', 'jr', 'metro', 'private', 'third_sector', 'lrt_tram', 'cable_ropeway', 'mono_other']
    );
    if (overlays.all_railways && allRailwaysData?.lines) {
      allRailwaysData.lines.forEach((l) => {
        if (!activeCats.has(l.c)) return;
        if (overlays.shinkansen && l.c === 'shinkansen') return;
        visibleLineNames.add(l.n);
        if (l.rawName) visibleLineNames.add(l.rawName);
      });
    }
    if (overlays.lrt_tram && allRailwaysData?.lines) {
      allRailwaysData.lines.forEach((l) => {
        if (LRT_CATS.has(l.c)) {
          visibleLineNames.add(l.n);
          if (l.rawName) visibleLineNames.add(l.rawName);
        }
      });
    }
    if (overlays.monorail_agt && allRailwaysData?.lines) {
      allRailwaysData.lines.forEach((l) => {
        if (MONO_CATS.has(l.c)) {
          visibleLineNames.add(l.n);
          if (l.rawName) visibleLineNames.add(l.rawName);
        }
      });
    }
    if (overlays.cable_lrt_other && allRailwaysData?.lines) {
      allRailwaysData.lines.forEach((l) => {
        if (CABLE_CATS.has(l.c)) {
          visibleLineNames.add(l.n);
          if (l.rawName) visibleLineNames.add(l.rawName);
        }
      });
    }

    const normStopNm = (raw) =>
      String(raw || '')
        .replace(/[（(][^（）()]*[）)]/g, '')
        .replace(/^(JR|ＪＲ|モノレール|京成|京急|南海|名鉄)/i, '')
        .replace(/駅$/, '')
        .replace(/\s+/g, '')
        .trim();

    const urbanCuratedByName = new Map();
    if (overlays.urban_rail) {
      const addUrbanList = (code, list) => {
        (list || []).forEach((st) => {
          const cleanNm = normStopNm(st.name);
          if (!cleanNm) return;
          if (!urbanCuratedByName.has(cleanNm)) urbanCuratedByName.set(cleanNm, []);
          urbanCuratedByName.get(cleanNm).push({ lat: st.lat, lng: st.lng, code });
        });
      };
      Object.entries(URBAN_RAIL_STOPS).forEach(([code, list]) => addUrbanList(code, list));
      Object.entries(URBAN_RAIL_BRANCHES).forEach(([branchKey, list]) => {
        const parentCode = branchKey.startsWith('NARITA_EXP') ? 'NARITA_EXP' : branchKey;
        addUrbanList(parentCode, list);
      });
    }

    const lexCuratedByName = new Map();
    if (overlays.limited_express) {
      Object.entries(LIMITED_EXPRESS_STOPS).forEach(([lexId, list]) => {
        (list || []).forEach((st) => {
          const cleanNm = normStopNm(st.name);
          if (!cleanNm) return;
          if (!lexCuratedByName.has(cleanNm)) lexCuratedByName.set(cleanNm, []);
          lexCuratedByName.get(cleanNm).push({ lat: st.lat, lng: st.lng, code: lexId });
        });
      });
    }

    const matchCuratedCodes = (row, curatedMap) => {
      if (!curatedMap || curatedMap.size === 0) return [];
      const cleanNm = normStopNm(row[0]);
      const entries = curatedMap.get(cleanNm);
      if (!entries) return [];
      const codes = [];
      for (const e of entries) {
        if (haversineKm([row[1], row[2]], [e.lat, e.lng]) <= 0.75) {
          if (!codes.includes(e.code)) codes.push(e.code);
        }
      }
      return codes;
    };

    const focusedLineName = activeTrailOverlay?.lineObj?.n || activeTrailOverlay?.lineName || null;
    const focusedRawName = activeTrailOverlay?.lineObj?.rawName || null;
    if (focusedLineName) visibleLineNames.add(focusedLineName);
    if (focusedRawName) visibleLineNames.add(focusedRawName);

    if (
      (visibleLineNames.size === 0 && urbanCuratedByName.size === 0 && lexCuratedByName.size === 0) ||
      !allStationsData?.s
    ) {
      return undefined;
    }

    const RAIL_CAT_COLORS = {
      shinkansen: '#0066cc',
      jr: '#15803d',
      metro: '#2563eb',
      private: '#ea580c',
      third_sector: '#7c3aed',
      lrt_tram: '#ec4899',
      cable_ropeway: '#d97706',
      mono_other: '#0891b2',
      tram_mono: '#db2777',
    };
    const { o: opsArr, l: linesArr, c: catsArr, s: stArr } = allStationsData;
    const visibleLineIdxSet = new Set();
    linesArr.forEach((ln, li) => {
      if (visibleLineNames.has(ln)) visibleLineIdxSet.add(li);
    });
    let focusedLineIdx = focusedLineName ? linesArr.indexOf(focusedLineName) : -1;
    if (focusedLineIdx < 0 && focusedRawName) {
      focusedLineIdx = linesArr.indexOf(focusedRawName);
    }

    if (visibleLineIdxSet.size === 0 && urbanCuratedByName.size === 0 && lexCuratedByName.size === 0) {
      return undefined;
    }

    const anySpecialOverlayOn = Boolean(overlays.lrt_tram || overlays.monorail_agt || overlays.cable_lrt_other);

    const syncStations = () => {
      const z = map.getZoom();
      const bounds = map.getBounds().pad(0.15);
      const isAllDense = overlays.all_railways && visibleLineIdxSet.size > 60;
      const isSpecialDense = !overlays.all_railways && anySpecialOverlayOn;
      const isJrFocused = overlays.all_railways && activeCats.size <= 3 && activeCats.has('jr');
      const minLines = isAllDense ? (z < 8 ? 3 : z < 10 ? 2 : 1) : 1;
      const cap = z < 9 ? 220 : z < 11 ? 480 : 750;

      const cands = [];
      for (let idx = 0; idx < stArr.length; idx++) {
        const row = stArr[idx];
        const lat = row[1];
        const lng = row[2];
        const lineIdxArr = row[3];
        const isFocusedSt = focusedLineIdx >= 0 && lineIdxArr.includes(focusedLineIdx);
        const visibleMatchCount = lineIdxArr.reduce((acc, li) => (visibleLineIdxSet.has(li) ? acc + 1 : acc), 0);
        const matchedUrbanCodes = overlays.urban_rail ? matchCuratedCodes(row, urbanCuratedByName) : [];
        const matchedLexIds = overlays.limited_express ? matchCuratedCodes(row, lexCuratedByName) : [];
        const isCuratedMatch = matchedUrbanCodes.length > 0 || matchedLexIds.length > 0;
        if (visibleMatchCount === 0 && !isCuratedMatch) continue;
        const stCat = catsArr[row[5]] || 'private';
        const allowSingleJrAtRegionalZoom = (stCat === 'jr' || stCat === 'shinkansen') && (z >= 10 || (isJrFocused && z >= 9) || (z === 9 && idx % 2 === 0));
        if (isSpecialDense && z < 8 && !isCuratedMatch && visibleMatchCount === 1 && idx % 2 === 1) continue;
        if (
          !isFocusedSt &&
          !isCuratedMatch &&
          !allowSingleJrAtRegionalZoom &&
          visibleMatchCount < minLines &&
          !(anySpecialOverlayOn && z >= 9 && SPECIAL_CATS.has(stCat))
        ) {
          continue;
        }
        if (!bounds.contains([lat, lng])) continue;
        const jrBoost = stCat === 'jr' || stCat === 'shinkansen' ? 0.5 : 0;
        cands.push([
          idx,
          row,
          isFocusedSt,
          visibleMatchCount + jrBoost + (isCuratedMatch ? 2 : 0),
          matchedUrbanCodes,
          matchedLexIds,
        ]);
      }
      cands.sort((a, b) => Number(b[2]) - Number(a[2]) || b[3] - a[3]);
      const chosen = cands.slice(0, cap);
      const desiredKeys = new Set(chosen.map(([idx]) => String(idx)));

      for (const [key, marker] of activeMap.entries()) {
        if (!desiredKeys.has(key) && !marker.isPopupOpen()) {
          grp.removeLayer(marker);
          activeMap.delete(key);
        }
      }

      chosen.forEach(([idx, row, isFocusedSt, _score, matchedUrbanCodes, matchedLexIds]) => {
        const key = String(idx);
        if (activeMap.has(key)) return;
        const [sname, lat, lng, lineIdxArr, opIdxArr, catIdx, nameEn] = row;
        const visibleLineNamesForSt = lineIdxArr
          .filter((li) => visibleLineIdxSet.has(li))
          .map((li) => linesArr[li])
          .filter(Boolean);
        const allLineNamesForSt = lineIdxArr.map((li) => linesArr[li]).filter(Boolean);
        const opNames = opIdxArr.map((oi) => opsArr[oi]).filter(Boolean);
        const catKey = catsArr[catIdx] || 'private';
        const col =
          matchedLexIds.length > 0 && visibleLineNamesForSt.length === 0
            ? '#7c3aed'
            : matchedUrbanCodes.length > 0 && visibleLineNamesForSt.length === 0
            ? '#16a34a'
            : RAIL_CAT_COLORS[catKey] || '#0f766e';
        const effLineCount = Math.max(visibleLineNamesForSt.length, matchedUrbanCodes.length + matchedLexIds.length);
        const isMajorSt = effLineCount >= 4;
        const isXferSt = effLineCount >= 2;
        const iconSize = isMajorSt ? 14 : isXferSt ? 11.5 : 9.5;

        const poiObj = {
          id: `allst_${idx}`,
          zh: catKey === 'cable_ropeway' ? sname : `${sname}駅`,
          en: nameEn ? `${nameEn} Station` : `${sname} Station`,
          lat,
          lng,
          lines: visibleLineNamesForSt.length ? visibleLineNamesForSt : allLineNamesForSt,
          allLines: allLineNamesForSt,
          curatedUrbanCodes: matchedUrbanCodes,
          curatedLexIds: matchedLexIds,
          ops: opNames,
          category: 'all_rail_stations',
        };
        const cm = L.marker([lat, lng], {
          pane: 'allStationPane',
          zIndexOffset: (isFocusedSt ? 300 : 0) + effLineCount * 25,
          icon: makeStationIcon({
            color: col,
            size: iconSize,
            hitSize: 36,
            isMajor: isMajorSt,
            isTransfer: isXferSt,
          }),
        });
        const dispSt = catKey === 'cable_ropeway' ? `🚡 ${sname}` : `🚉 ${sname}駅`;
        cm.bindTooltip(`${dispSt} (${effLineCount}線)`, { direction: 'top', offset: [0, -8] });
        cm.bindPopup(() => {
          const timetable = buildStationTimetable({
            stationName: sname,
            lat,
            lng,
            lineNames: visibleLineNamesForSt,
            curatedUrbanCodes: matchedUrbanCodes,
            curatedLexIds: matchedLexIds,
            operators: opNames,
            allRailwaysData,
            allStationsData,
            railAlerts: cityLive?.railAlerts || [],
            nowDate: new Date(),
            limitPerDir: 6,
            includeTransfers: true,
          });
          return buildStationPopupHtml({
            name: sname,
            nameEn,
            operators: opNames,
            timetable,
            lang: langCode,
          });
        });
        cm.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          onSelectPoi(poiObj, false);
        });
        cm.addTo(grp);
        activeMap.set(key, cm);
      });
    };

    syncStations();
    let timer = null;
    const onViewChange = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(syncStations, 80);
    };
    map.on('moveend', onViewChange);
    map.on('zoomend', onViewChange);

    return () => {
      if (timer) clearTimeout(timer);
      map.off('moveend', onViewChange);
      map.off('zoomend', onViewChange);
    };
  }, [
    overlays.all_railways,
    overlays.lrt_tram,
    overlays.monorail_agt,
    overlays.cable_lrt_other,
    overlays.shinkansen,
    overlays.urban_rail,
    overlays.limited_express,
    activeTrailOverlay,
    allRailwaysData,
    allStationsData,
    selectedRailCats,
    cityLive,
    langCode,
    onSelectPoi,
  ]);

  // 6. Urban Rail & JR Limited Express Corridors (Curved OSM Tracks + Basic Info Popups)
  useEffect(() => {
    const grpU = layersRef.current.urban_rail;
    const grpL = layersRef.current.limited_express;
    if (grpU) grpU.clearLayers();
    if (grpL) grpL.clearLayers();

    const urbanItems =
      grpU && overlays.urban_rail
        ? URBAN_RAIL_LINES.map((line, idx) => {
            const urbG = railGeo?.urban?.[line.code];
            const rawSegs =
              urbG?.segments?.length > 1
                ? urbG.segments
                : urbG?.continuous?.length >= 2
                ? [urbG.continuous]
                : urbG?.segments || [line.coords];
            const segs = rawSegs.filter((s) => Array.isArray(s) && s.length >= 2);
            return segs.length ? { id: `urb_${line.code}`, line, segs, priority: idx } : null;
          }).filter(Boolean)
        : [];
    const limExpItems =
      grpL && overlays.limited_express
        ? JP_LIMITED_EXPRESS.map((line, idx) => {
            const cont = railGeo?.limited_express?.[line.id]?.continuous;
            const rawSegs =
              cont?.length >= 2 ? [cont] : railGeo?.limited_express?.[line.id]?.segments || [line.coords];
            const segs = rawSegs.filter((s) => Array.isArray(s) && s.length >= 2);
            return segs.length ? { id: `lex_${line.id}`, line, segs, priority: 20 + idx } : null;
          }).filter(Boolean)
        : [];

    if (!urbanItems.length && !limExpItems.length) return;

    const corrOffsets = computeParallelLineOffsets(
      [...urbanItems, ...limExpItems].map(({ id, segs, priority }) => ({ id, segments: segs, priority })),
      { cellDeg: 0.0025, spacingPx: 3.2, maxHalfSlots: 2.5 }
    );

    urbanItems.forEach(({ id, line, segs }) => {
      const pOff = corrOffsets.get(id);
      createParallelPolyline(L, segs, {
        pane: 'railTrackPane',
        color: '#ffffff',
        weight: 5,
        opacity: 0.85,
        smoothFactor: 0.2,
        interactive: false,
        parallelOffsets: pOff,
      }).addTo(grpU);
      const pl = createParallelPolyline(L, segs, {
        pane: 'railTrackPane',
        color: line.color,
        weight: 2.8,
        dashArray: '6 4',
        opacity: 0.95,
        smoothFactor: 0.2,
        parallelOffsets: pOff,
      });
      pl.bindTooltip(pickName(line, langCode), { sticky: true });
      pl.bindPopup((layer) => {
        const profile = getRailLineProfile(line, 'urban_rail');
        const matchedOsm =
          allRailwaysData?.lines?.find((l) => l.n === line.zh || (line.osmName && l.n === line.osmName)) || null;
        let ordSt = URBAN_RAIL_STOPS[line.code]?.length >= 2 ? URBAN_RAIL_STOPS[line.code] : [];
        if (ordSt.length < 2 && allStationsData && matchedOsm) {
          ordSt = getOrderedStationsForLine(matchedOsm, allStationsData);
        }
        const pt = layer?.getPopup?.()?.getLatLng?.();
        let near = findNearestStationOnLine(ordSt, pt?.lat, pt?.lng);
        if (line.code === 'NARITA_EXP' && URBAN_RAIL_BRANCHES.NARITA_EXP_SHINJUKU?.length >= 2) {
          const shjNear = findNearestStationOnLine(URBAN_RAIL_BRANCHES.NARITA_EXP_SHINJUKU, pt?.lat, pt?.lng);
          if (shjNear?.distKm != null && (near?.distKm == null || shjNear.distKm < near.distKm)) {
            ordSt = URBAN_RAIL_BRANCHES.NARITA_EXP_SHINJUKU;
            near = shjNear;
          }
        }
        const timetable = buildStationTimetable({
          stationName: near?.station?.name || line.zh,
          lat: near?.station?.lat ?? pt?.lat,
          lng: near?.station?.lng ?? pt?.lng,
          curatedUrbanCodes: [line.code],
          lineNames: [],
          operators: [matchedOsm?.o || profile.operator],
          allRailwaysData,
          allStationsData,
          railAlerts: cityLive?.railAlerts || [],
          nowDate: new Date(),
          limitPerDir: 3,
          includeTransfers: false,
        });
        const alerts = matchRailAlertsForLine(line.zh, cityLive?.railAlerts || []);
        return buildLinePopupHtml({
          name: pickName(line, langCode),
          operator: profile.operator,
          categoryLabel: tr(langCode, profile.categoryLabelZh, zhToJaText(profile.categoryLabelZh), profile.categoryLabelEn),
          color: line.color,
          stationCount: ordSt.length || 0,
          km: URBAN_RAIL_META[line.code]?.km || matchedOsm?.km || 0,
          profile,
          terminiZh: tr(langCode, profile.routeZh, profile.routeJa || zhToJaText(profile.routeZh), profile.routeEn || profile.routeZh),
          alerts,
          timetable,
          nearestStation: near?.station,
          lang: langCode,
        });
      });
      pl.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectPoi(
          {
            ...line,
            category: 'urban_rail',
            lat: e?.latlng?.lat ?? line.coords[0][0],
            lng: e?.latlng?.lng ?? line.coords[0][1],
          },
          false
        );
      });
      pl.addTo(grpU);
    });

    limExpItems.forEach(({ id, line, segs }) => {
      const mid = line.coords[Math.floor(line.coords.length / 2)];
      const poiObj = { ...line, category: 'limited_express', lat: mid[0], lng: mid[1] };
      const pOff = corrOffsets.get(id);
      createParallelPolyline(L, segs, {
        pane: 'railTrackPane',
        color: '#ffffff',
        weight: 5,
        opacity: 0.85,
        smoothFactor: 0.2,
        interactive: false,
        parallelOffsets: pOff,
      }).addTo(grpL);
      const pl = createParallelPolyline(L, segs, {
        pane: 'railTrackPane',
        color: line.color,
        weight: 3,
        dashArray: '8 4',
        opacity: 0.95,
        smoothFactor: 0.2,
        parallelOffsets: pOff,
      });
      pl.bindTooltip(pickName(line, langCode), { sticky: true });
      pl.bindPopup((layer) => {
        const profile = getRailLineProfile(line, 'limited_express');
        const alerts = matchRailAlertsForLine(line.zh, cityLive?.railAlerts || []);
        const ordSt = LIMITED_EXPRESS_STOPS[line.id] || [];
        const pt = layer?.getPopup?.()?.getLatLng?.();
        const near = findNearestStationOnLine(ordSt, pt?.lat, pt?.lng);
        const timetable = buildStationTimetable({
          stationName: near?.station?.name || ordSt[0]?.name || line.zh,
          lat: near?.station?.lat ?? pt?.lat,
          lng: near?.station?.lng ?? pt?.lng,
          curatedLexIds: [line.id],
          lineNames: [],
          operators: [profile.operator],
          railAlerts: cityLive?.railAlerts || [],
          nowDate: new Date(),
          limitPerDir: 3,
          includeTransfers: false,
        });
        return buildLinePopupHtml({
          name: pickName(line, langCode),
          operator: profile.operator,
          categoryLabel: tr(langCode, profile.categoryLabelZh, zhToJaText(profile.categoryLabelZh), profile.categoryLabelEn),
          color: line.color,
          stationCount: ordSt.length || 0,
          km: 0,
          profile,
          terminiZh: profile.routeZh,
          alerts,
          timetable,
          nearestStation: near?.station,
          lang: langCode,
        });
      });
      pl.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectPoi({ ...poiObj, lat: e?.latlng?.lat ?? mid[0], lng: e?.latlng?.lng ?? mid[1] }, false);
      });
      pl.addTo(grpL);
    });
  }, [overlays.urban_rail, overlays.limited_express, railGeo, allRailwaysData, allStationsData, cityLive, langCode, onSelectPoi]);

  // 7. Expressways, Bridges & Tunnels (55 Corridors, Curved OSM Geometry)
  useEffect(() => {
    const grp = layersRef.current.expressways;
    if (!grp) return;
    grp.clearLayers();
    if (!overlays.expressways) return;

    const expEntries = ALL_JP_EXPRESSWAYS.map((corridor, cIdx) => {
      const rawSegs = expresswaysGeo?.[corridor.id]?.segments || [corridor.coords];
      const segs = rawSegs.filter((s) => Array.isArray(s) && s.length >= 2);
      return segs.length ? { corridor, segs, cIdx } : null;
    }).filter(Boolean);
    const expOffsets = computeParallelLineOffsets(
      expEntries.map(({ corridor, segs, cIdx }) => ({ id: corridor.id, segments: segs, priority: cIdx })),
      { cellDeg: 0.006, spacingPx: 3.6, maxHalfSlots: 3.0 }
    );

    expEntries.forEach(({ corridor, segs }) => {
      const live = evaluateExpresswayLive(corridor, liveData?.warningsByPref, liveData?.quakes, cityLive?.liveNews);
      const isMinor = corridor.cat === 'bridge' || corridor.cat === 'tunnel';
      const pOff = expOffsets.get(corridor.id);
      createParallelPolyline(L, segs, {
        pane: 'expresswayPane',
        color: '#ffffff',
        weight: isMinor ? 7.5 : 6,
        opacity: 0.9,
        smoothFactor: 0.35,
        interactive: false,
        parallelOffsets: pOff,
      }).addTo(grp);

      const line = createParallelPolyline(L, segs, {
        pane: 'expresswayPane',
        color: live.color,
        weight: isMinor ? 4.5 : 3.6,
        opacity: 0.95,
        smoothFactor: 0.35,
        parallelOffsets: pOff,
      });
      const poiObj = { ...corridor, category: 'expressways', live };
      const popupHtml = `<div style="min-width:205px;font-family:Inter,'Noto Sans TC','Noto Sans JP',sans-serif;">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
            <span style="background:#0f172a;color:#fff;font-size:10.5px;font-weight:800;padding:1px 6px;border-radius:4px;">${corridor.routeCode}</span>
            <span style="background:${live.bg};color:${live.color};font-size:10.5px;font-weight:800;padding:1px 7px;border-radius:999px;">${tr(langCode, live.zh, zhToJaText(live.zh), live.en)}</span>
          </div>
          <div style="font-size:13.5px;font-weight:800;color:#0f172a;">${pickName(corridor, langCode)}</div>
          <div style="font-size:11.5px;color:#475569;margin-top:2px;">${tr(langCode, corridor.connectsZh, zhToJaText(corridor.connectsZh), corridor.connectsEn)}</div>
          <div style="font-size:11px;color:#334155;margin-top:4px;">${corridor.lengthKm} km · ETC ¥${corridor.tollEtcJpy?.toLocaleString() || 0}</div>
        </div>`;
      line.bindPopup(popupHtml);
      line.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectPoi(poiObj, false);
      });
      line.addTo(grp);

      const iconType = corridor.cat === 'bridge' ? 'bridge' : corridor.cat === 'tunnel' ? 'tunnel' : 'expressway';
      const badge = L.marker([corridor.lat, corridor.lng], {
        pane: 'poiBadgePane',
        icon: makePinIcon({ type: iconType, bg: live.color, size: 22, pulse: live.flowKey === 'incident' }),
      });
      badge.bindPopup(popupHtml);
      badge.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectPoi(poiObj, false);
      });
      badge.addTo(grp);
    });
  }, [overlays.expressways, expresswaysGeo, liveData, cityLive, langCode, onSelectPoi]);

  // 7b. Planned & Under-Construction Railways & Roads (4 Distinct Categories — Light Gray Dashed Lines)
  useEffect(() => {
    const FUTURE_SPECS = [
      {
        key: 'rail_construction',
        pane: 'railTrackPane',
        color: '#94a3b8',
        casing: '#334155',
        weight: 4.0,
        dashArray: '10 6',
        opacity: 0.96,
        badgeZh: '🚧 興建中鐵路',
        badgeJa: '🚧 建設中鉄道',
        badgeEn: '🚧 Under-Construction Rail',
      },
      {
        key: 'rail_planned',
        pane: 'railTrackPane',
        color: '#a1a1aa',
        casing: '#475569',
        weight: 3.4,
        dashArray: '4 7',
        opacity: 0.94,
        badgeZh: '📐 規劃中鐵路',
        badgeJa: '📐 計画中鉄道',
        badgeEn: '📐 Planned Rail',
      },
      {
        key: 'road_construction',
        pane: 'expresswayPane',
        color: '#9ca3af',
        casing: '#334155',
        weight: 3.8,
        dashArray: '12 5',
        opacity: 0.95,
        badgeZh: '🚧 興建中道路',
        badgeJa: '🚧 建設中道路',
        badgeEn: '🚧 Under-Construction Road',
      },
      {
        key: 'road_planned',
        pane: 'expresswayPane',
        color: '#b0b7c3',
        casing: '#475569',
        weight: 3.2,
        dashArray: '3 7',
        opacity: 0.92,
        badgeZh: '📐 規劃中道路',
        badgeJa: '📐 計画中道路',
        badgeEn: '📐 Planned Road',
      },
    ];

    const futureFlags = {
      rail_construction: Boolean(overlays.rail_construction),
      rail_planned: Boolean(overlays.rail_planned),
      road_construction: Boolean(overlays.road_construction),
      road_planned: Boolean(overlays.road_planned),
    };

    FUTURE_SPECS.forEach((spec) => {
      const grp = layersRef.current[spec.key];
      if (!grp) return;
      grp.clearLayers();
      if (!futureFlags[spec.key] || !futureInfraData?.[spec.key]?.length) return;

      futureInfraData[spec.key].forEach((item) => {
        const segs = (item.s || []).filter((seg) => Array.isArray(seg) && seg.length >= 2);
        if (!segs.length) return;

        L.polyline(segs, {
          pane: spec.pane,
          color: spec.casing,
          weight: spec.weight + 1.8,
          opacity: 0.42,
          dashArray: spec.dashArray,
          lineCap: 'butt',
          smoothFactor: 0.6,
          interactive: false,
        }).addTo(grp);

        const pl = L.polyline(segs, {
          pane: spec.pane,
          color: spec.color,
          weight: spec.weight,
          opacity: spec.opacity,
          dashArray: spec.dashArray,
          lineCap: 'butt',
          smoothFactor: 0.6,
        });

        const title = pickName(item, langCode);
        const openTxt = tr(langCode, item.open || '興建・規劃中', item.openJa || item.open || '整備中', item.openEn || 'In progress');
        const sumTxt = tr(langCode, item.sumZh || '', item.sumJa || '', item.sumEn || '');
        const badgeTxt = tr(langCode, spec.badgeZh, spec.badgeJa, spec.badgeEn);
        const midSeg = segs[Math.floor(segs.length / 2)];
        const midPt = midSeg[Math.floor(midSeg.length / 2)];
        const poiObj = {
          ...item,
          category: spec.key,
          lat: midPt[0],
          lng: midPt[1],
        };

        const popupHtml = `<div style="min-width:215px;max-width:290px;font-family:Inter,'Noto Sans TC','Noto Sans JP',sans-serif;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
            <span style="background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;font-size:10px;font-weight:800;padding:1px 7px;border-radius:999px;">${badgeTxt}</span>
            <span style="font-size:10px;font-weight:700;color:#64748b;">${item.km} km</span>
          </div>
          <div style="font-size:13.5px;font-weight:800;color:#0f172a;line-height:1.3;">${title}</div>
          <div style="font-size:11px;color:#475569;margin-top:3px;">${item.o || ''}${item.sec ? ` · ${item.sec}` : ''}</div>
          <div style="font-size:11px;font-weight:700;color:#334155;margin-top:4px;">📅 ${openTxt}</div>
          ${sumTxt ? `<div style="font-size:10.8px;color:#64748b;margin-top:4px;line-height:1.45;">${sumTxt}</div>` : ''}
        </div>`;

        pl.bindPopup(popupHtml);
        pl.on('mouseover', () => {
          pl.setStyle({ color: '#64748b', weight: spec.weight + 1.8, opacity: 1 });
        });
        pl.on('mouseout', () => {
          pl.setStyle({ color: spec.color, weight: spec.weight, opacity: spec.opacity });
        });
        pl.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          onSelectPoi(
            { ...poiObj, lat: e?.latlng?.lat ?? midPt[0], lng: e?.latlng?.lng ?? midPt[1] },
            false
          );
        });
        pl.addTo(grp);
      });
    });
  }, [
    overlays.rail_construction,
    overlays.rail_planned,
    overlays.road_construction,
    overlays.road_planned,
    futureInfraData,
    langCode,
    onSelectPoi,
  ]);

  // 8. Live Earthquakes
  useEffect(() => {
    const grp = layersRef.current.earthquakes;
    if (!grp) return;
    grp.clearLayers();
    if (!overlays.earthquakes) return;

    (liveData?.quakes || []).forEach((q, idx) => {
      const sm = getShindoMeta(q.maxScale);
      const poiObj = { ...q, category: 'earthquakes', zh: `${q.hypocenter} M${q.magnitude}` };
      const sz = idx === 0 ? 30 : q.maxScale >= 40 ? 28 : 22;
      const m = L.marker([q.lat, q.lng], {
        pane: 'poiBadgePane',
        icon: makePinIcon({
          type: 'quake',
          bg: sm.bg,
          size: sz,
          pulse: idx === 0 || q.maxScale >= 40,
          label: idx < 5 ? `${sm.label} M${q.magnitude?.toFixed(1)}` : '',
        }),
      });
      m.bindPopup(
        `<div style="min-width:200px;font-family:Inter,'Noto Sans TC','Noto Sans JP',sans-serif;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <span style="background:${sm.bg};color:${sm.color};font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:999px;">${tr(langCode, sm.zh, sm.ja || sm.zh, sm.en)}</span>
            <span style="font-size:10.5px;color:#64748b;">${formatIsoToJst(q.time, { withDate: true })}</span>
          </div>
          <div style="font-size:13.5px;font-weight:800;color:#0f172a;">${q.hypocenter} · M${q.magnitude?.toFixed(1)}</div>
          <div style="font-size:11px;color:#475569;margin-top:2px;">${tr(langCode, `深度 ${q.depthKm} km · 海嘯: ${q.tsunami === 'None' ? '無' : q.tsunami}`, `深さ ${q.depthKm} km · 津波: ${q.tsunami === 'None' ? 'なし' : q.tsunami}`, `Depth ${q.depthKm} km · Tsunami: ${q.tsunami}`)}</div>
        </div>`
      );
      m.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectPoi(poiObj, false);
      });
      m.addTo(grp);
    });
  }, [overlays.earthquakes, liveData?.quakes, langCode, onSelectPoi]);

  // 9. Volcanoes (117 JMA Volcanoes)
  useEffect(() => {
    const grp = layersRef.current.volcanoes;
    if (!grp) return;
    grp.clearLayers();
    if (!overlays.volcanoes) return;

    (liveData?.volcanoes || []).forEach((v) => {
      const vs = getVolcanoLevelStyle(v.alertLevel);
      const poiObj = { ...v, category: 'volcanoes' };
      const sz = v.alertLevel >= 2 ? 26 : 19;
      const m = L.marker([v.lat, v.lng], {
        pane: v.alertLevel >= 2 ? 'poiBadgePane' : 'poiPane',
        icon: makePinIcon({
          type: 'volcano',
          bg: vs.bg,
          size: sz,
          pulse: v.alertLevel >= 3,
          label: v.alertLevel >= 2 ? `${v.zh} Lv${v.alertLevel}` : '',
        }),
      });
      m.bindPopup(
        `<div style="min-width:190px;font-family:Inter,'Noto Sans TC','Noto Sans JP',sans-serif;">
          <span style="background:${vs.bg};color:${vs.color};font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:999px;">${tr(langCode, vs.zh, vs.ja || vs.zh, vs.en)}</span>
          <div style="font-size:14px;font-weight:800;color:#0f172a;margin-top:4px;">${v.zh} <span style="font-size:11px;font-weight:500;color:#64748b;">${v.en}</span></div>
          <div style="font-size:11.5px;color:#475569;margin-top:2px;">${v.statusName} (${v.condition})</div>
        </div>`
      );
      m.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectPoi(poiObj, false);
      });
      m.addTo(grp);
    });
  }, [overlays.volcanoes, liveData?.volcanoes, langCode, onSelectPoi]);

  // 10. JMA Prefectural Active Warnings
  useEffect(() => {
    const grp = layersRef.current.jma_warnings;
    if (!grp) return;
    grp.clearLayers();
    if (!overlays.jma_warnings) return;

    Object.values(liveData?.warningsByPref || {}).forEach((w) => {
      if (w.maxSev < 2) return;
      const pref = PREF_BY_ID[w.prefId];
      if (!pref) return;
      const bg = w.maxSev >= 3 ? '#7f1d1d' : '#dc2626';
      const labels = [...w.special, ...w.warnings].map((x) => x.label).slice(0, 3).join(' · ');
      const poiObj = { id: `jma_w_${pref.id}`, category: 'jma_warnings', prefId: pref.id, zh: `${pref.name_zh} 氣象警報`, ja: `${pref.name_ja} 警報・注意報`, en: `${pref.name_en} JMA Warnings`, lat: pref.lat, lng: pref.lng, noteZh: labels };
      const m = L.marker([pref.lat, pref.lng], {
        pane: 'poiBadgePane',
        icon: makePinIcon({
          type: 'warning',
          bg,
          size: 24,
          pulse: w.maxSev >= 3,
          label: `${(langCode === 'ja' ? pref.name_ja : pref.name_zh).replace(/[都府県縣]$/, '')} ${w.special[0]?.label || w.warnings[0]?.label || ''}`,
        }),
      });
      m.bindPopup(`<div style="min-width:190px;font-family:Inter,'Noto Sans TC','Noto Sans JP',sans-serif;"><strong>${tr(langCode, `${pref.name_zh} JMA 氣象警報`, `${pref.name_ja} 気象庁警報`, `${pref.name_en} JMA Warnings`)}</strong><div style="font-size:11.5px;color:#dc2626;font-weight:700;margin-top:4px;">${labels}</div></div>`);
      m.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectPoi(poiObj, false);
      });
      m.addTo(grp);
    });
  }, [overlays.jma_warnings, liveData?.warningsByPref, langCode, onSelectPoi]);

  // 11. AMeDAS Live Weather Stations (250+ nationwide)
  useEffect(() => {
    const grp = layersRef.current.amedas;
    if (!grp) return;
    grp.clearLayers();
    if (!overlays.amedas) return;

    (liveData?.amedas?.mapStations || []).forEach((st) => {
      const poiObj = { ...st, category: 'amedas', zh: `${st.kjName} AMeDAS`, ja: `${st.kjName} アメダス` };
      const tColor = st.temp == null ? '#64748b' : st.temp >= 28 ? '#dc2626' : st.temp >= 18 ? '#ea580c' : st.temp >= 5 ? '#0284c7' : '#2563eb';
      const lbl = st.temp != null ? `${st.temp.toFixed(1)}°` : '—';
      const m = L.marker([st.lat, st.lng], {
        pane: 'poiPane',
        icon: makePinIcon({ type: 'temp', bg: tColor, size: 22, label: lbl }),
      });
      m.bindPopup(
        `<div style="min-width:185px;font-family:Inter,'Noto Sans TC','Noto Sans JP',sans-serif;">
          <div style="font-size:13.5px;font-weight:800;color:#0f172a;">${st.kjName} <span style="font-size:11px;color:#64748b;">${st.enName}</span></div>
          <div style="font-size:12px;color:#334155;margin-top:4px;">${tr(langCode, `氣溫 <strong>${st.temp != null ? `${st.temp.toFixed(1)}°C` : '—'}</strong> · 1h雨 ${st.rain1h ?? 0}mm · 風 ${st.wind ?? '—'}m/s`, `気温 <strong>${st.temp != null ? `${st.temp.toFixed(1)}°C` : '—'}</strong> · 1h降水 ${st.rain1h ?? 0}mm · 風速 ${st.wind ?? '—'}m/s`, `Temp <strong>${st.temp != null ? `${st.temp.toFixed(1)}°C` : '—'}</strong> · 1h ${st.rain1h ?? 0}mm · Wind ${st.wind ?? '—'}m/s`)}</div>
        </div>`
      );
      m.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectPoi(poiObj, false);
      });
      m.addTo(grp);
    });
  }, [overlays.amedas, liveData?.amedas, langCode, onSelectPoi]);

  // 12. All Other Vector Pin & Polyline Layers
  useEffect(() => {
    const aqiStations = JP_PREFECTURES.map((p) => {
      const aq = liveData?.aqiByPref?.[p.id];
      return { id: `aqi_${p.id}`, prefId: p.id, zh: `${p.name_zh} AQI`, en: `${p.name_en} AQI`, lat: p.lat, lng: p.lng, usAqi: aq?.usAqi, pm25: aq?.pm25, uvIndex: aq?.uvIndex };
    });

    const marineData = JP_MARINE_POINTS.map((m) => ({ ...m, ...(marineLive?.[m.id] || {}) }));

    const evFuelData = JP_PREFECTURES.map((p) => {
      const rp = REGIONAL_FUEL_PRICES[p.regionId] || { reg: 175, hi: 186, diesel: 154 };
      return {
        id: `ev_${p.id}`,
        prefId: p.id,
        zh: `${p.capital_zh} EV 快充・高速油站`,
        en: `${p.capital_en} EV & Fuel Hub`,
        lat: p.lat + 0.03,
        lng: p.lng + 0.03,
        noteZh: `CHAdeMO / Tesla Supercharger 樞紐 · 區內參考油價 Regular ¥${rp.reg}/L · High-Octane ¥${rp.hi}/L`,
        noteEn: `EV Rapid Hub · Reg ¥${rp.reg}/L`,
      };
    });

    const sakuraData = JP_PREFECTURES.map((p) => ({
      id: `sak_${p.id}`,
      prefId: p.id,
      zh: `${p.name_zh} 櫻楓前線`,
      en: `${p.name_en} Sakura/Koyo`,
      lat: p.lat,
      lng: p.lng,
      sakuraDate: p.sakuraDate,
      koyoDate: p.koyoDate,
      noteZh: `平年櫻花開花 ${p.sakuraDate} · 紅葉見頃 ${p.koyoDate}`,
      noteEn: `Sakura ${p.sakuraDate} · Koyo ${p.koyoDate}`,
    }));

    const pickNote = (zh, en, ja) => tr(langCode, zh, ja || zhToJaText(zh), en);

    const simpleLayers = [
      { key: 'nuclear', data: JP_NUCLEAR_PLANTS, type: 'nuclear', getBg: (x) => (x.status === 'operating' ? '#0d9488' : x.status === 'decommissioning' ? '#dc2626' : '#ca8a04'), sub: (x) => `${x.operator} · ${x.units}${tr(langCode, '機組', '基', ' units')} · ${x.ambientUSv} μSv/h` },
      { key: 'hospitals', data: JP_DISASTER_HOSPITALS, type: 'hospital', getBg: () => '#b91c1c', sub: (x) => tr(langCode, `DMAT 基幹災害醫院 · ${x.beds} 病床`, `DMAT基幹災害拠点病院 · ${x.beds}床`, `DMAT Trauma Center · ${x.beds} beds`) },
      { key: 'evacuation_shelters', data: JP_EVACUATION_HUBS_47, type: 'shelter', getBg: () => '#dc2626', sub: (x) => pickNote(x.noteZh, x.noteEn, x.noteJa) },
      { key: 'power_grid', data: JP_POWER_GRIDS, type: 'power', getBg: (x) => (x.freq === '50 Hz' ? '#0b5cab' : '#ea580c'), getLabel: (x) => x.freq, sub: (x) => `${x.capGw} GW · ${pickNote(x.noteZh, x.noteEn, x.noteJa)}` },
      { key: 'aqi_stations', data: aqiStations, type: 'wind', getBg: (x) => ((x.usAqi || 0) > 100 ? '#ea580c' : '#16a34a'), getLabel: (x) => (x.usAqi != null ? `AQI ${Math.round(x.usAqi)}` : 'AQI'), sub: (x) => `PM2.5: ${x.pm25 ?? '—'} µg/m³ · UV: ${x.uvIndex ?? '—'}` },
      { key: 'marine_buoys', data: marineData, type: 'wave', getBg: (x) => ((x.waveHeightM || 0) >= 2.5 ? '#dc2626' : '#0284c7'), getLabel: (x) => (x.waveHeightM != null ? `${x.waveHeightM.toFixed(1)}m` : ''), sub: (x) => tr(langCode, `浪高 ${x.waveHeightM ?? '—'}m · 週期 ${x.wavePeriodS ?? '—'}s · 海溫 ${x.seaTempC ?? '—'}°C`, `波高 ${x.waveHeightM ?? '—'}m · 周期 ${x.wavePeriodS ?? '—'}s · 水温 ${x.seaTempC ?? '—'}°C`, `Wave ${x.waveHeightM ?? '—'}m · ${x.wavePeriodS ?? '—'}s · SST ${x.seaTempC ?? '—'}°C`) },
      { key: 'rail_alerts', data: cityLive?.railAlerts || [], type: 'rail_alert', getBg: (x) => (x.severity === 'suspended' ? '#dc2626' : '#ea580c'), pulse: true, sub: (x) => `${x.status} · ${x.area} · ${x.detail || ''}` },
      { key: 'sa_pa', data: JP_SA_PA, type: 'sapa', getBg: () => '#0f766e', sub: (x) => `${x.route} · ${pickNote(x.noteZh, x.noteEn, x.noteJa)}` },
      { key: 'airports', data: ALL_JP_AIRPORTS.map((a) => ({ ...a, metar: cityLive?.airportsMetar?.[a.icao] })), type: 'airport', getBg: (x) => (x.metar?.fltCat === 'IFR' ? '#dc2626' : '#0369a1'), getLabel: (x) => x.iata, sub: (x) => `${x.iata}/${x.icao} · ${x.metar ? `${x.metar.fltCat || ''} ${x.metar.temp ?? ''}°C ${x.metar.wspd ?? ''}kt` : pickNote(x.railZh, x.railEn, x.railJa)}` },
      { key: 'cruise_ports', data: JP_CRUISE_PORTS, type: 'cruise', getBg: () => '#1d4ed8', sub: (x) => pickNote(x.noteZh, x.noteEn, x.noteJa) },
      { key: 'ev_energy', data: evFuelData, type: 'ev', getBg: () => '#10b981', sub: (x) => pickNote(x.noteZh, x.noteEn, x.noteJa) },
      { key: 'live_news', data: (cityLive?.liveNews || []).filter((n) => n.hasLocation && Number.isFinite(n.lat)), type: 'news', getBg: (x) => (x.cat === 'disaster' ? '#dc2626' : x.cat === 'weather' ? '#0284c7' : '#4f46e5'), pulse: (x) => x.cat === 'disaster', sub: (x) => `${x.source} · ${x.locationZh || ''}${x.pubDate ? ` · ${formatIsoToJst(x.pubDate, { withDate: true })}` : ''}` },
      { key: 'live_webcams', data: JP_LIVE_WEBCAMS, type: 'camera', getBg: () => '#7c3aed', sub: (x) => pickNote(x.noteZh, x.noteEn, x.noteJa) },
      { key: 'universities', data: JP_UNIVERSITIES_47, type: 'university', getBg: () => '#1e3a8a', sub: (x) => pickNote(x.noteZh, x.noteEn, x.noteJa) },
      { key: 'shopping_districts', data: JP_SHOPPING_OUTLETS, type: 'shopping', getBg: () => '#db2777', sub: (x) => pickNote(x.noteZh, x.noteEn, x.noteJa) },
      { key: 'gourmet_markets', data: JP_GOURMET_MARKETS_47, type: 'gourmet', getBg: () => '#ea580c', sub: (x) => pickNote(x.noteZh, x.noteEn, x.noteJa) },
      { key: 'attractions', data: ALL_JP_ATTRACTIONS, type: (x) => (x.cat === 'castle' ? 'castle' : 'attraction'), getBg: (x) => (x.unesco ? '#7c3aed' : x.cat === 'castle' ? '#b45309' : '#2563eb'), sub: (x) => pickNote(x.noteZh, x.noteEn, x.noteJa) },
      { key: 'onsen_ski', data: ALL_JP_ONSEN_SKI.map((o) => ({ ...o, snow: skiSnowLive?.[o.id] })), type: (x) => (x.cat === 'ski' ? 'ski' : 'onsen'), getBg: (x) => (x.cat === 'ski' ? '#0284c7' : '#db2777'), getLabel: (x) => (x.cat === 'ski' && x.snow?.snow72h >= 10 ? `${Math.round(x.snow.snow72h)}cm` : ''), sub: (x) => `${pickNote(x.noteZh, x.noteEn, x.noteJa)}${x.snow ? ` (${tr(langCode, '72h新雪', '72時間降雪', '72h Snow')} ${x.snow.snow72h}cm)` : ''}` },
      { key: 'mountains', data: ALL_JP_PARKS_MOUNTAINS, type: (x) => (x.cat === 'national_park' ? 'park' : 'mountain'), getBg: (x) => (x.cat === 'national_park' ? '#059669' : '#15803d'), sub: (x) => `${x.elevM > 0 ? `${tr(langCode, '標高', '標高', 'Elev')} ${x.elevM}m · ` : ''}${pickNote(x.diffZh, x.diffEn, x.diffJa)}` },
      { key: 'events', data: ALL_JP_EVENTS, type: 'event', getBg: () => '#e11d48', sub: (x) => pickNote(x.seasonZh, x.seasonEn, x.seasonJa) },
      { key: 'sakura_koyo', data: sakuraData, type: 'sakura', getBg: () => '#db2777', getLabel: (x) => `🌸${x.sakuraDate}`, sub: (x) => pickNote(x.noteZh, x.noteEn, x.noteJa) },
    ];

    simpleLayers.forEach((cfg) => {
      const grp = layersRef.current[cfg.key];
      if (!grp) return;
      grp.clearLayers();
      if (!overlays[cfg.key]) return;

      cfg.data.forEach((item) => {
        if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) return;
        const poiObj = { ...item, category: cfg.key, zh: item.zh || item.title || item.line };
        const iconType = typeof cfg.type === 'function' ? cfg.type(item) : cfg.type;
        const bg = cfg.getBg(item);
        const pulse = typeof cfg.pulse === 'function' ? cfg.pulse(item) : Boolean(cfg.pulse);
        const label = cfg.getLabel ? cfg.getLabel(item) : '';

        const m = L.marker([item.lat, item.lng], {
          pane: pulse ? 'poiBadgePane' : 'poiPane',
          icon: makePinIcon({ type: iconType, bg, size: 25, pulse, label }),
        });
        const title = pickName({ zh: item.zh || item.title || item.line, ja: item.ja, en: item.en }, langCode);
        m.bindPopup(
          `<div style="min-width:195px;font-family:Inter,'Noto Sans TC','Noto Sans JP',sans-serif;">
            <div style="font-size:13.5px;font-weight:800;color:#0f172a;line-height:1.3;">${title}</div>
            <div style="font-size:11.2px;color:#475569;margin-top:4px;line-height:1.4;">${cfg.sub(item)}</div>
          </div>`
        );
        m.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          onSelectPoi(poiObj, false);
        });
        m.addTo(grp);
      });
    });

    // Ferries polyline layer
    const ferGrp = layersRef.current.ferries;
    if (ferGrp) {
      ferGrp.clearLayers();
      if (overlays.ferries) {
        const ferOffsets = computeParallelLineOffsets(
          JP_FERRIES.map((f) => ({ id: f.id || f.zh, segments: [f.coords], priority: 1 })),
          { cellDeg: 0.01, spacingPx: 3.8, maxHalfSlots: 3.5 }
        );
        JP_FERRIES.forEach((f) => {
          const mid = f.coords[Math.floor(f.coords.length / 2)];
          const poiObj = { ...f, category: 'ferries', lat: mid[0], lng: mid[1], track: f.coords };
          const pl = createParallelPolyline(L, f.coords, {
            pane: 'railTrackPane',
            color: '#0284c7',
            weight: 3,
            dashArray: '6 5',
            opacity: 0.85,
            parallelOffsets: ferOffsets.get(f.id || f.zh),
          });
          pl.bindPopup(() => buildTransportRoutePopupHtml({ item: f, mode: 'ferries', lang: langRef.current }), { maxWidth: 320 });
          pl.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            onSelectPoi(poiObj, false);
          });
          pl.addTo(ferGrp);
        });
      }
    }

    // Highway Express & Night Buses layer
    const busGrp = layersRef.current.highway_buses;
    if (busGrp) {
      busGrp.clearLayers();
      if (overlays.highway_buses) {
        const busEntries = JP_HIGHWAY_BUSES.map((b, bIdx) => {
          const cont = railGeo?.highway_buses?.[b.id]?.continuous;
          const pts = cont?.length >= 2 ? cont : b.coords;
          return pts?.length >= 2 ? { b, pts, bIdx } : null;
        }).filter(Boolean);
        const busOffsets = computeParallelLineOffsets(
          busEntries.map(({ b, pts, bIdx }) => ({ id: b.id, segments: [pts], priority: bIdx })),
          { cellDeg: 0.01, spacingPx: 3.8, maxHalfSlots: 3.5 }
        );
        busEntries.forEach(({ b, pts }) => {
          const mid = pts[Math.floor(pts.length / 2)];
          const poiObj = { ...b, category: 'highway_buses', lat: mid[0], lng: mid[1], track: pts };
          const col = b.color || '#059669';
          const pl = createParallelPolyline(L, pts, {
            pane: 'railTrackPane',
            color: col,
            weight: 3.4,
            opacity: 0.86,
            dashArray: b.id.includes('night') ? '8 5' : undefined,
            parallelOffsets: busOffsets.get(b.id),
          });
          const popupFn = () => buildTransportRoutePopupHtml({ item: b, mode: 'highway_buses', lang: langRef.current });
          pl.bindPopup(popupFn, { maxWidth: 320 });
          pl.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            onSelectPoi(poiObj, false);
          });
          pl.addTo(busGrp);

          const startPt = b.stops?.[0] || { lat: pts[0][0], lng: pts[0][1] };
          const pin = L.marker([startPt.lat, startPt.lng], {
            pane: 'poiPane',
            icon: makePinIcon({ type: 'bus', bg: col, size: 22 }),
          });
          pin.bindPopup(popupFn, { maxWidth: 320 });
          pin.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            onSelectPoi(poiObj, false);
          });
          pin.addTo(busGrp);
        });
      }
    }

    // Domestic Trunk Flight Corridors layer
    const fltGrp = layersRef.current.domestic_flights;
    if (fltGrp) {
      fltGrp.clearLayers();
      if (overlays.domestic_flights) {
        const fltEntries = JP_DOMESTIC_FLIGHTS.map((fl, fIdx) => ({
          fl,
          fIdx,
          arc: buildGeodesicArc(fl.fromCoords, fl.toCoords, 28),
        }));
        const fltOffsets = computeParallelLineOffsets(
          fltEntries.map(({ fl, fIdx, arc }) => ({ id: fl.id, segments: [arc], priority: fIdx })),
          { cellDeg: 0.01, spacingPx: 3.8, maxHalfSlots: 3.5 }
        );
        fltEntries.forEach(({ fl, arc }) => {
          const mid = arc[Math.floor(arc.length / 2)];
          const poiObj = { ...fl, category: 'domestic_flights', lat: mid[0], lng: mid[1], track: arc };
          const col = fl.color || '#0369a1';
          const pl = createParallelPolyline(L, arc, {
            pane: 'railTrackPane',
            color: col,
            weight: 2.3,
            dashArray: '6 5',
            opacity: 0.78,
            parallelOffsets: fltOffsets.get(fl.id),
          });
          pl.bindPopup(() => buildTransportRoutePopupHtml({ item: fl, mode: 'domestic_flights', lang: langRef.current }), { maxWidth: 320 });
          pl.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            onSelectPoi(poiObj, false);
          });
          pl.addTo(fltGrp);
        });
      }
    }

    // Water Buses & Urban Sightseeing Loop Buses layer
    const cwGrp = layersRef.current.city_water_transit;
    if (cwGrp) {
      cwGrp.clearLayers();
      if (overlays.city_water_transit) {
        const cwEntries = JP_CITY_WATER_TRANSIT.filter((item) => item.coords?.length >= 2);
        const cwOffsets = computeParallelLineOffsets(
          cwEntries.map((item, idx) => ({ id: item.id, segments: [item.coords], priority: idx })),
          { cellDeg: 0.0025, spacingPx: 3.4, maxHalfSlots: 3.5 }
        );
        cwEntries.forEach((item) => {
          const pts = item.coords;
          const mid = pts[Math.floor(pts.length / 2)];
          const poiObj = { ...item, category: 'city_water_transit', lat: mid[0], lng: mid[1], track: pts };
          const col = item.color || '#06b6d4';
          const pl = createParallelPolyline(L, pts, {
            pane: 'railTrackPane',
            color: col,
            weight: 3.6,
            dashArray: item.subMode === 'water_bus' ? '5 4' : undefined,
            opacity: 0.9,
            parallelOffsets: cwOffsets.get(item.id),
          });
          const popupFn = () => buildTransportRoutePopupHtml({ item, mode: 'city_water_transit', lang: langRef.current });
          pl.bindPopup(popupFn, { maxWidth: 320 });
          pl.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            onSelectPoi(poiObj, false);
          });
          pl.addTo(cwGrp);

          const startPt = item.stops?.[0] || { lat: pts[0][0], lng: pts[0][1] };
          const pin = L.marker([startPt.lat, startPt.lng], {
            pane: 'poiPane',
            icon: makePinIcon({ type: item.subMode === 'water_bus' ? 'water_bus' : 'bus', bg: col, size: 22 }),
          });
          pin.bindPopup(popupFn, { maxWidth: 320 });
          pin.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            onSelectPoi(poiObj, false);
          });
          pin.addTo(cwGrp);
        });
      }
    }

    // Outdoor Trails polyline layer
    const trGrp = layersRef.current.outdoor_trails;
    if (trGrp) {
      trGrp.clearLayers();
      if (overlays.outdoor_trails) {
        JP_OUTDOOR_TRAILS.forEach((trail) => {
          const mid = trail.coords[Math.floor(trail.coords.length / 2)];
          const poiObj = { ...trail, category: 'outdoor_trails', lat: mid[0], lng: mid[1] };
          const col = trail.cat === 'cycling' ? '#0284c7' : trail.cat === 'running' ? '#ea580c' : '#15803d';
          const popupHtml = `<div style="min-width:195px;font-family:Inter,'Noto Sans TC','Noto Sans JP',sans-serif;"><strong>${pickName(trail, langCode)}</strong><div style="font-size:11.5px;color:#475569;margin-top:3px;">${trail.distKm}km · ↑${trail.elevGainM}m · ${trail.diff}</div></div>`;
          const pl = L.polyline(trail.coords, { pane: 'railTrackPane', color: col, weight: 3.8, opacity: 0.9 });
          pl.bindPopup(popupHtml);
          pl.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            onSelectPoi(poiObj, false);
          });
          pl.addTo(trGrp);

          const startPin = L.marker(trail.coords[0], {
            pane: 'poiBadgePane',
            icon: makePinIcon({ type: 'trail', bg: col, size: 22 }),
          });
          startPin.bindPopup(popupHtml);
          startPin.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            onSelectPoi(poiObj, false);
          });
          startPin.addTo(trGrp);
        });
      }
    }
  }, [overlays, railGeo, expresswaysGeo, liveData, cityLive, marineLive, skiSnowLive, langCode, onSelectPoi]);

  // 12b. Supercluster KD-Tree Spatial Indexed Dense OSM POIs (335,000+ POIs at all zoom levels)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;

    const DENSE_CFGS = [
      {
        key: 'shopping_malls',
        clusterBg: '#db2777',
        clusterRadius: 56,
        clusterMaxZoom: 13,
        caps: [80, 140, 220],
        zMid: 11,
        zHigh: 14,
        pinType: 'mall',
        size: 24,
        getLatLng: (r) => [r[0] / 1e5, r[1] / 1e5],
        getBg: (r, ds) => getMallBrandColor(ds?.b?.[r[3]] || '', r[2]),
        score: (r) => (r[6] || 0) * 3 + (r[2] === 1 || r[2] === 2 ? 10 : 5) + (r[10] ? 4 : 0),
      },
      {
        key: 'hotels_stays',
        clusterBg: '#4f46e5',
        clusterRadius: 56,
        clusterMaxZoom: 14,
        caps: [70, 120, 200],
        zMid: 13,
        zHigh: 15,
        pinType: 'hotel',
        size: 22,
        getLatLng: (r) => [r[0] / 1e5, r[1] / 1e5],
        getBg: (r, ds) => getHotelBrandColor(ds?.b?.[r[3]] || '', r[2]),
        score: (r) => (r[5] || 0) * 5 + ((r[4] & 8) ? 8 : 0) + (r[9] ? 4 : 0) + (r[2] === 2 || r[2] === 3 ? 6 : 2),
      },
      {
        key: 'michi_no_eki',
        clusterBg: '#d97706',
        clusterRadius: 48,
        clusterMaxZoom: 10,
        caps: [120, 200, 320],
        zMid: 8,
        zHigh: 11,
        pinType: 'michi_no_eki',
        size: 24,
        getLatLng: (r) => [r[1], r[2]],
        getBg: () => '#d97706',
        score: (r) => ((r[4] & 8) ? 6 : 0) + ((r[4] & 4) ? 4 : 0) + ((r[4] & 16) ? 2 : 0) + (r[7] ? 2 : 0),
      },
      {
        key: 'supermarkets_drugs',
        clusterBg: '#0284c7',
        clusterRadius: 58,
        clusterMaxZoom: 14,
        caps: [60, 110, 180],
        zMid: 14,
        zHigh: 16,
        pinType: 'drug_super',
        size: 21,
        getLatLng: (r) => [r[0] / 1e5, r[1] / 1e5],
        getBg: (r, ds) => getSuperDrugColor(ds?.b?.[r[3]] || '', r[2]),
        score: (r) => (r[2] !== 3 ? 12 : 2) + (r[3] > 0 ? 6 : 0) + ((r[4] & 16) ? 4 : 0) + (r[6] ? 2 : 0),
      },
      {
        key: 'convenience_stores',
        clusterBg: '#16a34a',
        clusterRadius: 58,
        clusterMaxZoom: 14,
        caps: [60, 110, 180],
        zMid: 15,
        zHigh: 16,
        pinType: 'konbini',
        size: 21,
        getLatLng: (r) => [r[0] / 1e5, r[1] / 1e5],
        getBg: (r, ds) => getKonbiniBrandColor(ds?.b?.[r[2]] || ''),
        score: (r) => (r[2] < 11 ? 8 : 2) + (r[4] ? 4 : 0) + ((r[3] & 4) ? 2 : 0),
      },
      {
        key: 'restaurants_dining',
        clusterBg: '#ea580c',
        clusterRadius: 60,
        clusterMaxZoom: 15,
        caps: [60, 110, 180],
        zMid: 15,
        zHigh: 17,
        pinType: 'restaurant',
        size: 21,
        getLatLng: (r) => [r[0] / 1e5, r[1] / 1e5],
        getBg: (r, ds) => getRestaurantColor(ds?.c?.[r[3]] || '', r[2]),
        score: (r) => (r[4] > 0 ? 6 : 2) + (r[3] < 21 ? 5 : 0) + (r[7] ? 3 : 0) + (r[9] ? 3 : 0),
      },
      {
        key: 'cafes_sweets',
        clusterBg: '#b45309',
        clusterRadius: 58,
        clusterMaxZoom: 15,
        caps: [60, 110, 180],
        zMid: 15,
        zHigh: 17,
        pinType: 'cafe',
        size: 21,
        getLatLng: (r) => [r[0] / 1e5, r[1] / 1e5],
        getBg: (r, ds) => getCafeBrandColor(ds?.b?.[r[3]] || '', r[2]),
        score: (r) => (r[3] > 0 ? 6 : 2) + (r[6] ? 3 : 0) + ((r[4] & 32) ? 3 : 0) + (r[8] ? 3 : 0),
      },
      {
        key: 'fuel_stations',
        clusterBg: '#ea580c',
        clusterRadius: 56,
        clusterMaxZoom: 13,
        caps: [120, 190, 260],
        zMid: 12,
        zHigh: 14,
        pinType: 'fuel',
        size: 22,
        getLatLng: (r) => [r[0] / 1e5, r[1] / 1e5],
        getBg: (r, ds) => getFuelBrandColor(ds?.b?.[r[2]] || ''),
        score: (r) => ((r[3] & 1) ? 8 : 0) + ((r[3] & 2) ? 3 : 0) + (r[5] ? 2 : 0),
      },
      {
        key: 'ev_chargers',
        clusterBg: '#10b981',
        clusterRadius: 50,
        clusterMaxZoom: 12,
        caps: [100, 170, 260],
        zMid: 10,
        zHigh: 13,
        pinType: 'ev_charger',
        size: 22,
        getLatLng: (r) => [r[0] / 1e5, r[1] / 1e5],
        getBg: (r, ds) => getEvOpColor(ds?.o?.[r[2]] || ''),
        score: (r) => (r[5] || 0) + ((r[3] & 4) ? 80 : 0) + ((r[3] & 1) ? 40 : 0) + ((r[3] & 8) ? 10 : 0),
      },
      {
        key: 'public_toilets',
        clusterBg: '#0284c7',
        clusterRadius: 56,
        clusterMaxZoom: 14,
        caps: [90, 150, 220],
        zMid: 14,
        zHigh: 16,
        pinType: 'toilet',
        size: 21,
        getLatLng: (r) => [r[0] / 1e5, r[1] / 1e5],
        getBg: () => '#0284c7',
        score: (r) => ((r[2] & 4) ? 5 : 0) + ((r[2] & 8) ? 4 : 0) + ((r[2] & 16) ? 3 : 0) + (r[3] ? 2 : 0),
      },
      {
        key: 'water_stations',
        clusterBg: '#06b6d4',
        clusterRadius: 52,
        clusterMaxZoom: 13,
        caps: [100, 170, 240],
        zMid: 12,
        zHigh: 14,
        pinType: 'water',
        size: 22,
        getLatLng: (r) => [r[0] / 1e5, r[1] / 1e5],
        getBg: () => '#06b6d4',
        score: (r) => ((r[2] & 2) ? 6 : 0) + ((r[2] & 1) ? 4 : 0) + (r[3] ? 2 : 0),
      },
    ];

    const clearOne = (key) => {
      const grp = layersRef.current[key];
      const activeMap = densePoiMapsRef.current[key];
      if (grp && activeMap) {
        for (const [mk, marker] of activeMap.entries()) {
          if (!marker.isPopupOpen()) {
            grp.removeLayer(marker);
            activeMap.delete(mk);
          }
        }
        if (activeMap.size === 0) grp.clearLayers();
      } else if (grp) {
        grp.clearLayers();
      }
    };

    const activeDenseFlags = {
      michi_no_eki: Boolean(overlays.michi_no_eki),
      fuel_stations: Boolean(overlays.fuel_stations),
      ev_chargers: Boolean(overlays.ev_chargers),
      public_toilets: Boolean(overlays.public_toilets),
      water_stations: Boolean(overlays.water_stations),
      shopping_malls: Boolean(overlays.shopping_malls),
      hotels_stays: Boolean(overlays.hotels_stays),
      convenience_stores: Boolean(overlays.convenience_stores),
      restaurants_dining: Boolean(overlays.restaurants_dining),
      cafes_sweets: Boolean(overlays.cafes_sweets),
      supermarkets_drugs: Boolean(overlays.supermarkets_drugs),
    };

    const syncDenseLayer = (cfg, occupiedCells, cellPx) => {
      const grp = layersRef.current[cfg.key];
      if (!grp) return;
      const ds = amenityData?.[cfg.key];
      if (!activeDenseFlags[cfg.key] || !ds?.s?.length) {
        clearOne(cfg.key);
        return;
      }
      if (!densePoiMapsRef.current[cfg.key]) {
        densePoiMapsRef.current[cfg.key] = new Map();
      }
      const activeMap = densePoiMapsRef.current[cfg.key];
      const z = map.getZoom();
      const sc = getAmenityClusterIndex(ds, cfg.getLatLng, {
        radius: cfg.clusterRadius,
        maxZoom: cfg.clusterMaxZoom,
        minPoints: 3,
      });
      if (!sc) return;

      const bounds = map.getBounds().pad(0.15);
      const features = queryAmenityClusters(sc, bounds, z);
      const cap = z < cfg.zMid ? cfg.caps[0] : z < cfg.zHigh ? cfg.caps[1] : cfg.caps[2];
      const rows = ds.s;

      const clusterItems = [];
      const leafCands = [];
      for (let i = 0; i < features.length; i++) {
        const f = features[i];
        const [lng, lat] = f.geometry.coordinates;
        if (f.properties?.cluster) {
          clusterItems.push({
            key: `c_${f.properties.cluster_id}_${Math.floor(z)}`,
            clusterId: f.properties.cluster_id,
            count: f.properties.point_count,
            lat,
            lng,
          });
        } else {
          const idx = f.properties.idx;
          const r = rows[idx];
          if (!r) continue;
          leafCands.push([idx, r, cfg.score(r), lat, lng]);
        }
      }

      leafCands.sort((a, b) => b[2] - a[2]);
      const chosenLeaves = [];
      for (let j = 0; j < leafCands.length && chosenLeaves.length < cap; j++) {
        const cand = leafCands[j];
        const k = `p_${cand[0]}`;
        const existing = activeMap.get(k);
        const pt = map.latLngToLayerPoint([cand[3], cand[4]]);
        const cellKey = `${Math.floor(pt.x / cellPx)}_${Math.floor(pt.y / cellPx)}`;
        if (existing?.isPopupOpen?.()) {
          occupiedCells.add(cellKey);
          chosenLeaves.push(cand);
          continue;
        }
        if (occupiedCells.has(cellKey)) continue;
        occupiedCells.add(cellKey);
        chosenLeaves.push(cand);
      }

      const desired = new Set();
      clusterItems.forEach((c) => desired.add(c.key));
      chosenLeaves.forEach(([idx]) => desired.add(`p_${idx}`));

      for (const [k, marker] of activeMap.entries()) {
        if (!desired.has(k) && !marker.isPopupOpen()) {
          grp.removeLayer(marker);
          activeMap.delete(k);
        }
      }

      // Render Supercluster badges (click zooms smoothly to expansion level)
      clusterItems.forEach((c) => {
        if (activeMap.has(c.key)) return;
        const label = formatClusterCount(c.count);
        const sz = c.count >= 1000 ? 38 : c.count >= 100 ? 34 : 30;
        const m = L.marker([c.lat, c.lng], {
          pane: 'poiPane',
          icon: L.divIcon({
            className: 'jp-cluster-pin-icon',
            iconSize: [sz, sz],
            iconAnchor: [sz / 2, sz / 2],
            html: `<div class="jp-cluster-pin" style="width:${sz}px;height:${sz}px;background:${cfg.clusterBg};">${label}</div>`,
          }),
        });
        m.bindTooltip(
          `${c.count.toLocaleString()} ${tr(langCode, '處設施（點擊展開放大）', '件の施設（クリックで拡大）', 'places (click to zoom)')}`,
          { direction: 'top', offset: [0, -Math.round(sz / 2)] }
        );
        m.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          const nextZ = Math.min(16, Math.max(Math.floor(map.getZoom()) + 2, sc.getClusterExpansionZoom(c.clusterId)));
          map.flyTo([c.lat, c.lng], nextZ, { duration: 0.45 });
        });
        m.addTo(grp);
        activeMap.set(c.key, m);
      });

      // Render individual leaf POIs
      chosenLeaves.forEach(([idx, r]) => {
        const k = `p_${idx}`;
        if (activeMap.has(k)) return;
        const poi = parseAmenityRow(cfg.key, r, ds, idx);
        if (!poi) return;
        const bg = cfg.getBg(r, ds);
        const m = L.marker([poi.lat, poi.lng], {
          pane: 'poiPane',
          icon: makePinIcon({ type: cfg.pinType, bg, size: cfg.size }),
        });
        m.bindPopup(() => buildAmenityPopupHtml(poi, langCode));
        m.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          onSelectPoi(poi, false);
        });
        m.addTo(grp);
        activeMap.set(k, m);
      });
    };

    const syncAll = () => {
      const z = map.getZoom();
      const cellPx = z >= 17 ? 16 : z >= 16 ? 22 : z >= 15 ? 28 : 34;
      const occupiedCells = new Set();
      DENSE_CFGS.forEach((cfg) => syncDenseLayer(cfg, occupiedCells, cellPx));
    };
    syncAll();

    let timer = null;
    const onViewChange = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(syncAll, 70);
    };
    map.on('moveend', onViewChange);
    map.on('zoomend', onViewChange);

    return () => {
      if (timer) clearTimeout(timer);
      map.off('moveend', onViewChange);
      map.off('zoomend', onViewChange);
    };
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
    amenityData,
    langCode,
    onSelectPoi,
  ]);

  // 12c. Japan Check-in Map Layers: 100 Famous Castles (5-tier) & Personal Visited Footprint
  useEffect(() => {
    const castleGrp = layersRef.current.checkin_castles;
    if (castleGrp) {
      castleGrp.clearLayers();
      const castles = checkinCatalog?.modules?.castles || [];
      if (overlays.checkin_castles && castles.length > 0) {
        const visitedSet = new Set(
          (checkinVisits || []).filter((v) => v.module === 'castles').map((v) => v.spotId)
        );
        castles.forEach((c) => {
          if (!Number.isFinite(c.lat) || !Number.isFinite(c.lng)) return;
          const isVisited = visitedSet.has(c.id);
          const tier = CASTLE_PRESERVATION_BY_KEY[c.preservation_key] || CASTLE_PRESERVATION_BY_KEY.ruins;
          const bg = isVisited ? '#059669' : tier.color;
          const badge = isVisited ? '✓' : '🏯';
          const numStr = c.castle_no ? `No.${String(c.castle_no).padStart(2, '0')}` : '';
          const title =
            langCode === 'en'
              ? c.name_en || c.name_zh
              : langCode === 'ja'
              ? c.name_ja || c.name_zh
              : c.name_zh || c.name_ja;
          const statusLabel = tr(langCode, tier.zh, tier.ja, tier.en);
          const pin = L.marker([c.lat, c.lng], {
            pane: 'poiPane',
            icon: L.divIcon({
              className: 'jp-checkin-pin-icon',
              iconSize: [26, 26],
              iconAnchor: [13, 13],
              popupAnchor: [0, -14],
              html: `<div class="jp-checkin-pin${isVisited ? ' visited' : ''}" style="background:${bg};">${badge}</div>`,
            }),
          });
          pin.bindPopup(
            `<div style="min-width:210px;font-family:system-ui,sans-serif">
              <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
                <span style="background:${bg};color:#fff;font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;">${numStr || '100名城'}</span>
                <span style="font-size:10.5px;font-weight:700;color:${tier.color};">${statusLabel}</span>
                ${isVisited ? `<span style="background:#d1fae5;color:#047857;font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;">✓ ${tr(langCode, '已登城', '登城済', 'Visited')}</span>` : ''}
              </div>
              <div style="font-size:13.5px;font-weight:800;color:#0f172a;">🏯 ${title}</div>
              <div style="font-size:11px;color:#64748b;margin-top:2px;">${c.prefecture || ''} · ${c.name_ja || ''}</div>
              ${c.description_zh ? `<div style="font-size:11px;color:#334155;margin-top:5px;line-height:1.45;">${String(langCode === 'en' ? c.description_en || c.description_zh : langCode === 'ja' ? c.description_ja || c.description_zh : c.description_zh).slice(0, 90)}…</div>` : ''}
            </div>`
          );
          pin.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            onSelectPoi(
              {
                ...c,
                category: 'checkin_castles',
                zh: c.name_zh,
                ja: c.name_ja,
                en: c.name_en,
                isVisited,
              },
              false
            );
          });
          pin.addTo(castleGrp);
        });
      }
    }

    const visGrp = layersRef.current.checkin_visited;
    if (visGrp) {
      visGrp.clearLayers();
      if (overlays.checkin_visited && Array.isArray(checkinVisits) && checkinVisits.length > 0) {
        const seen = new Set();
        checkinVisits.forEach((v) => {
          const uk = `${v.module}:${v.spotId}`;
          if (seen.has(uk)) return;
          seen.add(uk);
          if (!Number.isFinite(v.lat) || !Number.isFinite(v.lng)) return;
          const mod = CHECKIN_MODULE_BY_KEY[v.module] || { emoji: '📍', zh: v.module, ja: v.module, en: v.module };
          const title =
            langCode === 'en'
              ? v.spotNameEn || v.spotNameZh
              : langCode === 'ja'
              ? v.spotNameJa || v.spotNameZh
              : v.spotNameZh || v.spotNameJa;
          const stars = v.rating ? '★'.repeat(v.rating) : '';
          const pin = L.marker([v.lat, v.lng], {
            pane: 'poiPane',
            icon: L.divIcon({
              className: 'jp-checkin-pin-icon',
              iconSize: [28, 28],
              iconAnchor: [14, 14],
              popupAnchor: [0, -14],
              html: `<div class="jp-checkin-pin visited" style="background:#059669;">${mod.emoji}</div>`,
            }),
          });
          pin.bindPopup(
            `<div style="min-width:200px;font-family:system-ui,sans-serif">
              <div style="font-size:10px;font-weight:800;color:#059669;margin-bottom:2px;">✓ ${tr(langCode, mod.zh, mod.ja, mod.en)}${v.visitedDate ? ` · ${v.visitedDate}` : ''}</div>
              <div style="font-size:13.5px;font-weight:800;color:#0f172a;">${mod.emoji} ${title}</div>
              <div style="font-size:11px;color:#64748b;margin-top:2px;">${v.prefecture || ''} ${stars ? `· <span style="color:#f59e0b">${stars}</span>` : ''}</div>
              ${v.notes ? `<div style="font-size:11px;color:#334155;margin-top:4px;">${String(v.notes).slice(0, 90)}</div>` : ''}
            </div>`
          );
          pin.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            onSelectPoi(
              {
                id: v.spotId,
                module: v.module,
                category: 'checkin_visited',
                zh: v.spotNameZh,
                ja: v.spotNameJa,
                en: v.spotNameEn,
                prefecture: v.prefecture,
                lat: v.lat,
                lng: v.lng,
                visitedDate: v.visitedDate,
                rating: v.rating,
                notes: v.notes,
                companions: v.companions,
                image_url: v.imageUrl,
                isVisited: true,
              },
              false
            );
          });
          pin.addTo(visGrp);
        });
      }
    }
  }, [overlays.checkin_castles, overlays.checkin_visited, checkinCatalog, checkinVisits, langCode, onSelectPoi]);

  // 13. Active Journey Route Overlay & Trail Highlight Overlay
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (routeLayerRef.current) {
      map.removeLayer(routeLayerRef.current);
      routeLayerRef.current = null;
    }
    if (!activeRouteOverlay?.polyline?.length && !activeRouteOverlay?.segments?.length) return;

    const grp = L.layerGroup().addTo(map);
    const allBounds = [];
    const segs = Array.isArray(activeRouteOverlay.segments) ? activeRouteOverlay.segments : [];
    const resolvedSegs = segs
      .map((seg) => {
        let pts = seg.coords;
        if (
          seg.mode === 'shinkansen' &&
          seg.lineCode &&
          railGeo?.shinkansen?.[seg.lineCode]?.continuous &&
          pts?.length >= 2
        ) {
          const sliced = sliceTrackBetween(
            railGeo.shinkansen[seg.lineCode].continuous,
            pts[0],
            pts[pts.length - 1]
          );
          if (sliced?.length >= 2) pts = sliced;
        }
        return { ...seg, pts };
      })
      .filter((s) => Array.isArray(s.pts) && s.pts.length >= 2);

    if (resolvedSegs.length > 0) {
      const routeItems = resolvedSegs.map((seg, idx) => ({
        id: `leg_${idx}`,
        segments: Array.isArray(seg.pts[0]?.[0]) ? seg.pts : [seg.pts],
        priority: idx,
      }));
      const routeOffsets = computeParallelLineOffsets(routeItems, {
        cellDeg: 0.004,
        spacingPx: 4.0,
        maxHalfSlots: 3.0,
      });

      resolvedSegs.forEach((seg, idx) => {
        const col = seg.color || activeRouteOverlay.color || '#0066cc';
        const dash =
          seg.mode === 'flight'
            ? '8 6'
            : seg.mode === 'walk'
            ? '3 5'
            : seg.mode === 'ferry'
            ? '6 4'
            : seg.mode === 'bus'
            ? '8 4'
            : undefined;
        const legOff = routeOffsets.get(`leg_${idx}`);
        createParallelPolyline(L, seg.pts, {
          color: '#ffffff',
          weight: seg.mode === 'walk' ? 6 : 8,
          opacity: 0.9,
          pane: 'railTrackPane',
          smoothFactor: 0.35,
          interactive: false,
          parallelOffsets: legOff,
        }).addTo(grp);
        const legLine = createParallelPolyline(L, seg.pts, {
          color: col,
          weight: seg.mode === 'walk' ? 3.8 : 5,
          opacity: 0.96,
          smoothFactor: 0.35,
          dashArray: dash,
          pane: 'railTrackPane',
          parallelOffsets: legOff,
        }).addTo(grp);
        legLine.bindTooltip(`${seg.lineName || seg.zh || ''} (${seg.mins}m)`);
        seg.pts.forEach((p) => allBounds.push(p));

        const startPt = seg.pts[0];
        const endPt = seg.pts[seg.pts.length - 1];
        if (idx === 0) {
          L.circleMarker(startPt, {
            pane: 'railStationPane',
            radius: 7,
            fillColor: '#16a34a',
            color: '#ffffff',
            weight: 2.5,
            fillOpacity: 1,
          })
            .bindTooltip(`発 ${seg.fromName || ''}`, { direction: 'top' })
            .addTo(grp);
        } else {
          L.circleMarker(startPt, {
            pane: 'railStationPane',
            radius: 5.5,
            fillColor: '#ffffff',
            color: col,
            weight: 2.5,
            fillOpacity: 1,
          })
            .bindTooltip(`乗換 ${seg.fromName || ''}`, { direction: 'top' })
            .addTo(grp);
        }
        if (idx === resolvedSegs.length - 1) {
          L.circleMarker(endPt, {
            pane: 'railStationPane',
            radius: 7,
            fillColor: '#dc2626',
            color: '#ffffff',
            weight: 2.5,
            fillOpacity: 1,
          })
            .bindTooltip(`着 ${seg.toName || ''}`, { direction: 'top' })
            .addTo(grp);
        }
      });
    } else if (activeRouteOverlay.polyline?.length >= 2) {
      L.polyline(activeRouteOverlay.polyline, {
        color: '#ffffff',
        weight: 8,
        opacity: 0.9,
        pane: 'railTrackPane',
        smoothFactor: 0.35,
        interactive: false,
      }).addTo(grp);
      L.polyline(activeRouteOverlay.polyline, {
        color: activeRouteOverlay.color || '#0066cc',
        weight: 4.8,
        smoothFactor: 0.35,
        dashArray: activeRouteOverlay.mode === 'flight' ? '8 6' : undefined,
        pane: 'railTrackPane',
      }).addTo(grp);
      activeRouteOverlay.polyline.forEach((p) => allBounds.push(p));
    }

    routeLayerRef.current = grp;
    if (allBounds.length >= 2) {
      try {
        const isCompact = typeof window !== 'undefined' && window.innerWidth <= 820;
        const mapH = map.getSize()?.y || 640;
        map.fitBounds(L.latLngBounds(allBounds), {
          paddingTopLeft: [32, isCompact ? 96 : 60],
          paddingBottomRight: [32, isCompact ? Math.round(mapH * 0.48) : 60],
          maxZoom: 15,
        });
      } catch {
        // ignore
      }
    }
  }, [activeRouteOverlay, railGeo]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (trailOverlayRef.current) {
      map.removeLayer(trailOverlayRef.current);
      trailOverlayRef.current = null;
    }
    if (!activeTrailOverlay) {
      lastFittedTrailRef.current = null;
      return;
    }
    const geom = activeTrailOverlay.segments || activeTrailOverlay.coords;
    if (!geom?.length) return;
    const flatPts = Array.isArray(geom[0]?.[0]) ? geom.flat() : geom;
    if (!flatPts.length) return;
    const grp = L.layerGroup().addTo(map);
    L.polyline(geom, { color: '#ffffff', weight: 8.5, opacity: 0.92, pane: 'railTrackPane', smoothFactor: 0.35, interactive: false }).addTo(grp);
    const pl = L.polyline(geom, { color: activeTrailOverlay.color || '#0284c7', weight: 5, smoothFactor: 0.35, pane: 'railTrackPane' });
    const lineObj = activeTrailOverlay.lineObj;
    if (lineObj) {
      const lName = lineObj.n || lineObj.zh || activeTrailOverlay.lineName || '';
      const lOp = lineObj.o || lineObj.operator || '';
      pl.bindTooltip(`🚆 ${lName}${lOp ? ` (${lOp})` : ''}`, { sticky: true });
      pl.bindPopup((layer) => {
        const expCat = lineObj.stationIds
          ? 'shinkansen_line'
          : lineObj.c
          ? 'all_railways'
          : lineObj.id?.startsWith?.('lex_')
          ? 'limited_express'
          : 'urban_rail';
        const profile = getRailLineProfile(lineObj, expCat);
        const ordSt = allStationsData ? getOrderedStationsForLine(lineObj, allStationsData) : [];
        const { terminiZh } = buildLineDirectionLabels({
          lineName: lName,
          routeZh: lineObj.routeZh || profile.routeZh,
          orderedStations: ordSt,
        });
        const pt = layer?.getPopup?.()?.getLatLng?.();
        let near = null;
        let timetable = null;
        if (expCat === 'shinkansen_line' && lineObj.code) {
          const corrIds = SHINKANSEN_FULL_CORRIDORS[lineObj.code] || lineObj.stationIds || [];
          const shkSts = corrIds
            .map((sid) => SHINKANSEN_STATIONS[sid])
            .filter(Boolean)
            .map((st) => ({ id: st.id, name: st.zh, nameEn: st.en, lat: st.lat, lng: st.lng }));
          near = findNearestStationOnLine(shkSts, pt?.lat, pt?.lng);
          timetable = buildStationTimetable({
            stationName: near?.station?.name || '東京',
            stationId: near?.station?.id || '',
            shinkansenCodes: [lineObj.code],
            railAlerts: cityLive?.railAlerts || [],
            nowDate: new Date(),
            limitPerDir: 3,
          });
        } else {
          near = findNearestStationOnLine(ordSt, pt?.lat, pt?.lng);
          timetable = buildStationTimetable({
            stationName: near?.station?.name || lName,
            lat: near?.station?.lat ?? pt?.lat,
            lng: near?.station?.lng ?? pt?.lng,
            lineNames: [lName],
            operators: [lOp || profile.operator].filter(Boolean),
            allRailwaysData,
            allStationsData,
            railAlerts: cityLive?.railAlerts || [],
            nowDate: new Date(),
            limitPerDir: 3,
            includeTransfers: false,
          });
        }
        const alerts = matchRailAlertsForLine(lName, cityLive?.railAlerts || []);
        return buildLinePopupHtml({
          name: lName,
          operator: lOp || profile.operator,
          categoryLabel: tr(langCode, profile.categoryLabelZh, zhToJaText(profile.categoryLabelZh), profile.categoryLabelEn),
          color: activeTrailOverlay.color || profile.color,
          stationCount: lineObj.st || ordSt.length || lineObj.stationIds?.length || 0,
          km: lineObj.km || lineObj.lengthKm || 0,
          profile,
          terminiZh,
          alerts,
          timetable,
          nearestStation: near?.station,
          lang: langCode,
        });
      });
      pl.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        const cat = lineObj.stationIds
          ? 'shinkansen_line'
          : lineObj.c
          ? 'all_railways'
          : lineObj.id?.startsWith?.('lex_')
          ? 'limited_express'
          : 'urban_rail';
        const bb = lineObj.bb;
        onSelectPoi(
          {
            ...lineObj,
            zh: lineObj.n || lineObj.zh || lName,
            en: lineObj.en || `${lName} (${lineObj.o || ''})`,
            category: cat,
            lat: e?.latlng?.lat ?? (bb ? (bb[0] + bb[2]) / 2 : flatPts[0][0]),
            lng: e?.latlng?.lng ?? (bb ? (bb[1] + bb[3]) / 2 : flatPts[0][1]),
          },
          false
        );
      });
    }
    pl.addTo(grp);
    if (Array.isArray(activeTrailOverlay.stops) && activeTrailOverlay.stops.length > 0) {
      const stops = activeTrailOverlay.stops;
      const lastStop = stops[stops.length - 1];
      const baseColor = activeTrailOverlay.color || '#0284c7';
      stops.forEach((s) => {
        if (!Number.isFinite(s?.lat) || !Number.isFinite(s?.lng)) return;
        const isCur = Boolean(s.isCurrent || s.relPos === 'current');
        const isTerm = s === lastStop;
        const isStop = s.isStop !== false;
        const m = L.marker([s.lat, s.lng], {
          pane: 'railStationPane',
          zIndexOffset: isCur ? 560 : isTerm ? 540 : isStop ? 500 : 420,
          icon: makeStationIcon({
            color: baseColor,
            size: isCur ? 15 : isTerm ? 14 : isStop ? 11 : 7,
            hitSize: isStop ? 32 : 22,
            isMajor: isTerm,
            isCurrent: isCur,
            isPass: !isStop,
          }),
        }).addTo(grp);
        const rawStopName = langCode === 'en' && s.nameEn ? s.nameEn : s.name;
        const stLabel =
          langCode === 'en'
            ? rawStopName
            : rawStopName?.endsWith?.('駅') || rawStopName?.includes?.('環狀一周')
            ? rawStopName
            : `${rawStopName}駅`;
        const tip = isCur
          ? `🚉 ${stLabel}${s.timeStr ? ` (${s.timeStr} ${tr(langCode, '出發', '発', 'dep')})` : ''}`
          : isTerm
          ? `🏁 ${stLabel}${s.timeStr ? ` (${tr(langCode, '終點', '終着', 'Dest')} ${s.timeStr})` : ''}`
          : isStop
          ? `● ${stLabel}${s.timeStr ? ` (${s.timeStr} · +${s.offsetMin}${tr(langCode, '分', '分', 'm')})` : ''}`
          : `┆ ${stLabel} (${tr(langCode, '通過', '通過', 'Pass')})`;
        m.bindTooltip(tip, { direction: 'top', offset: [0, -8] });
      });
    }
    trailOverlayRef.current = grp;
    if (lastFittedTrailRef.current !== activeTrailOverlay) {
      lastFittedTrailRef.current = activeTrailOverlay;
      if (!activeTrailOverlay.preserveZoom) {
        try {
          const trailBounds = L.latLngBounds(flatPts);
          const alreadyViewingCorridor =
            !activeTrailOverlay.forceFit &&
            map.getZoom() >= 11 &&
            trailBounds.pad(0.25).contains(map.getCenter());
          if (!alreadyViewingCorridor) {
            const isCompact = typeof window !== 'undefined' && window.innerWidth <= 820;
            const mapH = map.getSize()?.y || 640;
            map.fitBounds(trailBounds, {
              paddingTopLeft: [32, isCompact ? 96 : 64],
              paddingBottomRight: [32, isCompact ? Math.round(mapH * 0.52) : 64],
              maxZoom: Math.max(map.getZoom(), 14),
            });
          }
        } catch {
          // ignore
        }
      }
    }
  }, [activeTrailOverlay, allRailwaysData, allStationsData, cityLive, langCode, onSelectPoi]);

  // 14. Interactive Distance & Radius Measure Tool
  const totalMeasureKm = useMemo(() => {
    let sum = 0;
    for (let i = 1; i < measurePts.length; i++) {
      sum += haversineKm(measurePts[i - 1], measurePts[i]);
    }
    return sum;
  }, [measurePts]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (measureLayerRef.current) {
      map.removeLayer(measureLayerRef.current);
      measureLayerRef.current = null;
    }
    if (!measureMode && measurePts.length === 0) return;
    const grp = L.layerGroup().addTo(map);
    if (measurePts.length >= 2) {
      L.polyline(measurePts, { color: '#dc2626', weight: 3, dashArray: '6 5', pane: 'railStationPane' }).addTo(grp);
      const lastSeg = haversineKm(measurePts[measurePts.length - 2], measurePts[measurePts.length - 1]);
      L.circle(measurePts[0], {
        radius: Math.max(100, lastSeg * 1000),
        color: '#0b5cab',
        weight: 1.5,
        fillColor: '#0b5cab',
        fillOpacity: 0.06,
        dashArray: '4 4',
        pane: 'prefPane',
      }).addTo(grp);
    }
    measurePts.forEach((pt, idx) => {
      L.circleMarker(pt, { radius: 5, color: '#ffffff', weight: 2, fillColor: idx === 0 ? '#16a34a' : '#dc2626', fillOpacity: 1, pane: 'railStationPane' }).addTo(grp);
    });
    measureLayerRef.current = grp;
  }, [measureMode, measurePts]);

  // 15. User / Simulated Location Marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (userLayerRef.current) {
      map.removeLayer(userLayerRef.current);
      userLayerRef.current = null;
    }
    if (!userLocation) return;
    userLayerRef.current = L.circleMarker([userLocation.lat, userLocation.lng], {
      radius: 8,
      color: '#ffffff',
      weight: 3,
      fillColor: '#2563eb',
      fillOpacity: 1,
      pane: 'railStationPane',
    })
      .bindTooltip(userLocation.label || tr(langCode, '目前位置', '現在地', 'My Location'), { permanent: false })
      .on('click', (e) => L.DomEvent.stopPropagation(e))
      .addTo(map);
  }, [userLocation, langCode]);

  // 16. FlyTo Target
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyTarget) return;
    if (Number.isFinite(flyTarget.lat) && Number.isFinite(flyTarget.lng)) {
      const curZ = map.getZoom();
      const desiredZ = flyTarget.zoom || 12;
      const nextZ = flyTarget.forceZoom ? desiredZ : Math.max(curZ, desiredZ);
      map.flyTo([flyTarget.lat, flyTarget.lng], nextZ, { duration: 0.65 });
    }
  }, [flyTarget]);

  const handleResetJapan = () => {
    mapRef.current?.flyTo([36.4, 137.8], 5.5, { duration: 0.7 });
  };

  const currentBasemapObj =
    BASEMAP_QUICK_OPTIONS.find((b) => b.id === basemap) || BASEMAP_QUICK_OPTIONS[0];
  const showLegendCard =
    activeMetric !== 'none' ||
    Boolean(overlays.rain_radar) ||
    Boolean(overlays.himawari) ||
    Boolean(overlays.hazard_flood) ||
    Boolean(overlays.hazard_tsunami) ||
    Boolean(overlays.hazard_landslide) ||
    Boolean(overlays.geology_map) ||
    Boolean(overlays.ground_amplification) ||
    Boolean(overlays.active_faults) ||
    Boolean(overlays.seismic_prob) ||
    Boolean(overlays.rail_construction) ||
    Boolean(overlays.rail_planned) ||
    Boolean(overlays.road_construction) ||
    Boolean(overlays.road_planned) ||
    Boolean(overlays.checkin_castles) ||
    Boolean(overlays.checkin_visited);

  return (
    <div className={`map-stage${trackedVehicleId ? ' is-tracking-live' : ''}`} style={{ cursor: measureMode ? 'crosshair' : undefined }}>
      <div ref={mapElRef} style={{ width: '100%', height: '100%' }} />

      {/* Top-Left Contextual Pills, Collapsed Sidebar Expand & Mobile Search Pill */}
      <div className="map-toolbar-top">
        {desktopSidebarCollapsed && onExpandSidebar && (
          <button
            type="button"
            className="btn btn-sm hud-card map-expand-sidebar-btn"
            onClick={onExpandSidebar}
            title={tr(langCode, '展開左側搜尋與圖層工作台', 'サイドバーを展開', 'Expand Explorer Panel')}
          >
            <PanelLeftOpen size={14} color="#1d4ed8" />
            <span>{tr(langCode, '圖層・搜尋', 'レイヤー・検索', 'Layers & Search')}</span>
          </button>
        )}

        {onOpenMobileSearch && (
          <button
            type="button"
            className="btn btn-sm hud-card map-mobile-search-pill"
            onClick={onOpenMobileSearch}
            title={tr(langCode, '搜尋日本車站・縣市・商場・酒店', '駅・都道府県・商業施設を検索', 'Search stations, cities & POIs')}
          >
            <Search size={13} color="#1d4ed8" />
            <span>{tr(langCode, '搜尋地點・車站・圖層…', '駅・場所・レイヤー検索…', 'Search stations, places…')}</span>
          </button>
        )}

        {activeMetric !== 'none' && (
          <button type="button" className="btn btn-sm hud-card" onClick={onResetMetric}>
            <RotateCcw size={13} color="#475569" />
            <span>{tr(langCode, '熱圖清零', '色分け解除', 'Clear Fill')}</span>
          </button>
        )}

        {activeRouteOverlay && (
          <button type="button" className="btn btn-sm hud-card btn-active" onClick={onClearRouteOverlay}>
            ✕ {tr(langCode, '清除車程', '経路クリア', 'Clear Route')}
          </button>
        )}

        {activeTrailOverlay && (
          <button
            type="button"
            className="btn btn-sm hud-card btn-active"
            style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            onClick={onClearTrailOverlay}
            title={activeTrailOverlay.trainTitle || ''}
          >
            ✕ {tr(langCode, '清除路線', '路線クリア', 'Clear')}{activeTrailOverlay.trainTitle ? ` (${activeTrailOverlay.trainTitle})` : ''}
          </button>
        )}

        {loadingAllRail &&
          (overlays.all_railways ||
            overlays.lrt_tram ||
            overlays.monorail_agt ||
            overlays.cable_lrt_other ||
            overlays.urban_rail ||
            overlays.limited_express ||
            Boolean(activeTrailOverlay?.lineName)) && (
            <div className="hud-card" style={{ padding: '4px 10px', fontSize: 11.2, color: '#059669', fontWeight: 700, whiteSpace: 'nowrap' }}>
              ⏳ {tr(langCode, '載入全日本鐵路／輕軌／纜車圖層…', '全国鉄道・軌道データ読込中…', 'Loading All Japan Rail…')}
            </div>
          )}

        {[
          'michi_no_eki', 'fuel_stations', 'ev_chargers', 'public_toilets', 'water_stations',
          'shopping_malls', 'hotels_stays', 'convenience_stores', 'restaurants_dining', 'cafes_sweets', 'supermarkets_drugs',
        ].some((k) => overlays[k] && loadingAmenities?.[k]) && (
          <div className="hud-card" style={{ padding: '4px 10px', fontSize: 11.2, color: '#d97706', fontWeight: 700, whiteSpace: 'nowrap' }}>
            ⏳ {tr(langCode, '載入全國商場・生活設施資料…', '全国の商業施設・生活データ読込中…', 'Loading OSM Commerce & Amenities…')}
          </div>
        )}

        {mapZoom < 12 &&
          [
            'restaurants_dining', 'cafes_sweets', 'convenience_stores', 'supermarkets_drugs',
            'public_toilets', 'hotels_stays', 'fuel_stations', 'water_stations', 'shopping_malls', 'ev_chargers',
          ].some((k) => overlays[k] && amenityData?.[k]?.s?.length) && (
          <div
            className="hud-card"
            style={{ padding: '4px 10px', fontSize: 10.8, color: '#0369a1', fontWeight: 700, whiteSpace: 'nowrap' }}
          >
            ⚡ {tr(langCode, 'Supercluster 聚合顯示中 · 點擊數字圓球放大展開', 'クラスタ表示中・数値ピンをタップで拡大展開', 'Clustered view · Click any cluster to zoom in')}
          </div>
        )}

        {overlays.live_trains && (
          <div
            className="hud-card"
            data-testid="live-telemetry-hud"
            style={{
              padding: '4px 9px',
              fontSize: 10.8,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              flexWrap: 'wrap',
              color: '#0f172a',
            }}
          >
            {liveSummary.apiCount > 0 || liveSummary.estCount > 0 ? (
              <>
                {liveSummary.apiCount > 0 && (
                  <span style={{ color: '#1d4ed8' }}>
                    📡 {tr(langCode, `API實測 ${liveSummary.apiCount}`, `API実測 ${liveSummary.apiCount}`, `API Live ${liveSummary.apiCount}`)}
                  </span>
                )}
                {liveSummary.estCount > 0 && (
                  <span style={{ color: '#b45309' }}>
                    🕐 {tr(langCode, `時刻表推算 ${liveSummary.estCount}`, `時刻表推算 ${liveSummary.estCount}`, `Est. ${liveSummary.estCount}`)}
                  </span>
                )}
                {liveSummary.jstTime && (
                  <span className="num" style={{ color: '#64748b', fontSize: 10 }}>
                    JST {liveSummary.jstTime}
                  </span>
                )}
              </>
            ) : (
              <span style={{ color: '#475569' }}>
                🌙 {tr(
                  langCode,
                  `深夜休止中 (JST ${liveSummary.jstTime || getJstNow().timeStr}) · 僅顯示實時航班與跨夜班次`,
                  `深夜メンテナンス中 (JST ${liveSummary.jstTime || getJstNow().timeStr}) · 実測航空機・夜行便のみ表示`,
                  `Overnight Maintenance (JST ${liveSummary.jstTime || getJstNow().timeStr}) · Active live/night runs only`
                )}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Top-Right 2D/3D Engine Switcher + Basemap Switcher + Vertical Map Utility Dock */}
      <div className="map-right-controls">
        {onSetMapMode && (
          <div className="hud-card map-mode-switch" role="group" aria-label={tr(langCode, '地圖 2D/3D 模式切換', '2D/3D地図切替', '2D/3D Map Mode')}>
            <button
              type="button"
              id="btn-map-mode-2d"
              className="map-mode-btn active"
              onClick={() => onSetMapMode('2d')}
            >
              2D
            </button>
            <button
              type="button"
              id="btn-map-mode-3d"
              className="map-mode-btn"
              onClick={() => onSetMapMode('3d')}
              title={tr(langCode, '切換至 3D 立體地形與建築地圖 (MapLibre WebGL)', '3D立体地形・建物マップへ切替 (MapLibre WebGL)', 'Switch to 3D Terrain & Buildings Map (MapLibre WebGL)')}
            >
              <Box size={12} /> 3D
            </button>
          </div>
        )}

        {setBasemap && (
          <div className="map-basemap-switcher" ref={basemapRef}>
            <button
              type="button"
              id="btn-map-basemap-toggle"
              className="btn btn-sm hud-card map-basemap-btn"
              onClick={() => setBasemapMenuOpen((v) => !v)}
              title={
                tileFallbackActive
                  ? tr(langCode, '底圖切換 (目前自動使用 OSM 備援圖磚)', '背景地図切替 (現在 OSM 自動フォールバック)', 'Switch Basemap (Auto OSM Fallback Active)')
                  : tr(langCode, '切換地圖底圖 (地理院 / OSM / 衛星)', '背景地図を切替 (地理院 / OSM / 航空写真)', 'Switch Map Basemap')
              }
            >
              <Layers size={13} color="#1d4ed8" />
              <span className="map-basemap-label">{tr(langCode, currentBasemapObj.zh, currentBasemapObj.ja, currentBasemapObj.en)}</span>
              <ChevronDown size={12} />
            </button>
            {basemapMenuOpen && (
              <div className="hud-card map-basemap-menu" role="menu">
                {BASEMAP_QUICK_OPTIONS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={`nav-dropdown-item ${basemap === b.id ? 'active' : ''}`}
                    style={{ fontSize: 11.5, padding: '6px 9px' }}
                    onClick={() => {
                      setBasemap(b.id);
                      setBasemapMenuOpen(false);
                    }}
                  >
                    <span>{tr(langCode, b.zh, b.ja, b.en)}</span>
                    {basemap === b.id && <span className="nav-dropdown-badge on">ON</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="map-fab-stack" aria-label={tr(langCode, '地圖快捷工具列', '地図ツールバー', 'Map Quick Tools')}>
          <button
            type="button"
            className="map-fab-btn"
            onClick={onLocateMe}
            title={tr(langCode, '定位 / 模擬日本位置', '現在地 / 日本座標シミュレート', 'Locate Me')}
          >
            <Crosshair size={15} color="#1d4ed8" />
            <span className="map-fab-label">{tr(langCode, '定位', '現在地', 'Locate')}</span>
          </button>
          <button
            type="button"
            className="map-fab-btn"
            onClick={onOpenJourneyPlanner}
            title={tr(langCode, '日本乘換案內 Pro', '日本乗換案内 Pro', 'Norikae Annai Pro')}
          >
            <Compass size={15} color="#059669" />
            <span className="map-fab-label">{tr(langCode, '乘換', '乗換', 'Route')}</span>
          </button>
          <button
            type="button"
            className="map-fab-btn"
            onClick={handleResetJapan}
            title={tr(langCode, '縮放至全日本視角', '日本全体を表示', 'Reset Japan View')}
          >
            <Maximize2 size={15} color="#0f172a" />
            <span className="map-fab-label">{tr(langCode, '全圖', '全体', 'Japan')}</span>
          </button>
          {setMeasureMode && (
            <button
              type="button"
              className={`map-fab-btn ${measureMode ? 'active' : ''}`}
              onClick={() => {
                if (measureMode) {
                  setMeasureMode(false);
                  setMeasurePts([]);
                } else {
                  setMeasureMode(true);
                }
              }}
              title={tr(langCode, '地圖距離測量工具', '地図距離測定', 'Measure Distance')}
            >
              <Ruler size={15} color={measureMode ? '#ffffff' : '#7c3aed'} />
              <span className="map-fab-label">{tr(langCode, '測距', '測距', 'Ruler')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Measure Tool Banner */}
      {measureMode && (
        <div className="hud-card measure-banner">
          <span>
            📏 {tr(langCode, `測距模式（點選地圖節點）：累計 ${totalMeasureKm.toFixed(1)} km`, `距離測定（地図をタップ）：合計 ${totalMeasureKm.toFixed(1)} km`, `Measure Mode: ${totalMeasureKm.toFixed(1)} km`)}
          </span>
          {measurePts.length > 0 && (
            <button type="button" className="btn btn-sm" style={{ padding: '1px 6px', fontSize: 10.5 }} onClick={() => setMeasurePts((p) => p.slice(0, -1))}>
              {tr(langCode, '退回', '戻す', 'Undo')}
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm"
            style={{ padding: '1px 6px', fontSize: 10.5 }}
            onClick={() => {
              setMeasurePts([]);
              setMeasureMode(false);
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Floating Live Vehicle Lock-On Tracking HUD */}
      {trackedVehicleId && (
        <div className="hud-card live-track-hud" data-testid="live-track-hud">
          <div className="live-track-hud-main">
            <span
              className="live-track-hud-badge"
              style={{ background: trackedHudSnap?.color || '#0284c7' }}
            >
              {/^\p{Extended_Pictographic}/u.test(trackedHudSnap?.badge || '')
                ? trackedHudSnap.badge
                : `${trackedHudSnap?.modeIcon || '🚆'} ${trackedHudSnap?.badge || 'LIVE'}`}
            </span>
            <div className="live-track-hud-info">
              <div className="live-track-hud-title">
                {trackedHudSnap?.isLiveApi ? '📡 ' : '🕐 '}
                {trackedHudSnap?.lineName || trackedVehicleId}
                {trackedHudSnap?.dirLabel ? ` · ${trackedHudSnap.dirLabel}` : ''}
              </div>
              <div className="live-track-hud-sub num">
                {trackedHudSnap?.isStopped
                  ? tr(langCode, `🛑 停靠中：${trackedHudSnap.stopLabel || '車站'}`, `🛑 停車中：${trackedHudSnap.stopLabel || '駅'}`, `🛑 At ${trackedHudSnap.stopLabel || 'Station'}`)
                  : trackedHudSnap?.kmh == null
                  ? tr(
                      langCode,
                      `📡 API 實測在線 · 下一站 ${trackedHudSnap?.nextStop || '--'}`,
                      `📡 API 実測在線 · 次駅 ${trackedHudSnap?.nextStop || '--'}`,
                      `📡 Live API · Next ${trackedHudSnap?.nextStop || '--'}`
                    )
                  : tr(
                      langCode,
                      `⚡ ${trackedHudSnap.kmh} km/h · 下一站 ${trackedHudSnap?.nextStop || '--'}`,
                      `⚡ ${trackedHudSnap.kmh} km/h · 次駅 ${trackedHudSnap?.nextStop || '--'}`,
                      `⚡ ${trackedHudSnap.kmh} km/h · Next ${trackedHudSnap?.nextStop || '--'}`
                    )}
              </div>
            </div>
          </div>
          <div className="live-track-hud-actions">
            <button
              type="button"
              className={`btn btn-sm ${followVehicle ? 'btn-primary' : ''}`}
              style={{ padding: '3px 8px', fontSize: 11, whiteSpace: 'nowrap' }}
              onClick={() => onToggleFollowVehicle?.()}
              title={tr(langCode, '切換鏡頭自動跟隨載具', 'カメラ追従切替', 'Toggle Camera Auto-Follow')}
            >
              {followVehicle
                ? tr(langCode, '🔒 鏡頭鎖定中', '🔒 追従ロック中', '🔒 Locked')
                : tr(langCode, '🎯 鎖定置中', '🎯 中央へ移動', '🎯 Re-Center')}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              style={{ padding: '3px 7px', fontSize: 11, whiteSpace: 'nowrap' }}
              onClick={() => onStopTrackingVehicle?.()}
              title={tr(langCode, '結束鎖定追蹤', '追従を終了', 'Stop Tracking')}
            >
              ✕ {tr(langCode, '結束追蹤', '追跡終了', 'Stop')}
            </button>
          </div>
        </div>
      )}

      {/* Hover Prefecture HUD */}
      {hoveredPref && (
        <div className="hud-card hover-hud">
          <div className="hover-hud-title">
            {pickName(hoveredPref, langCode)}{' '}
            <span style={{ fontWeight: 500, fontSize: 11, color: '#64748b' }}>
              ({pickName(REGION_BY_ID[hoveredPref.regionId], langCode)})
            </span>
          </div>
          <div className="hover-hud-sub">
            {hoveredPref.liveTemp != null ? `🌡️ ${hoveredPref.liveTemp.toFixed(1)}°C` : ''} ·{' '}
            {hoveredPref.liveAqi != null ? `AQI ${Math.round(hoveredPref.liveAqi)}` : `1LDK ¥${hoveredPref.rent1LDK.toLocaleString()}`}
          </div>
          {metricDef && (
            <div className="hover-hud-metric">
              <span style={{ color: 'var(--text-muted)' }}>{tr(langCode, metricDef.label_zh, metricDef.label_ja || metricDef.label_zh, metricDef.label_en)}</span>
              <strong className="num">{metricDef.format(hoveredPref[activeMetric], langCode)}</strong>
            </div>
          )}
        </div>
      )}

      {/* Bottom-Left Legend & Radar Controls — hidden completely when no metric/radar/hazard is active */}
      {showLegendCard && (
        <div className={`hud-card map-legend ${legendCollapsed ? 'collapsed' : ''}`}>
          <div className="legend-title" style={{ alignItems: 'center', gap: 6, marginBottom: !legendCollapsed && activeMetric !== 'none' ? 6 : 0 }}>
            {setActiveMetric ? (
              <select
                aria-label={tr(langCode, '選擇顏色圖層', '色分けレイヤー選択', 'Select Color Layer')}
                value={activeMetric}
                onChange={(e) => setActiveMetric(e.target.value)}
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  color: '#0f172a',
                  background: '#f8fafc',
                  border: '1px solid var(--border-med)',
                  borderRadius: 6,
                  padding: '2px 5px',
                  maxWidth: 162,
                  cursor: 'pointer',
                }}
              >
                <option value="none">{tr(langCode, '🚫 無顏色填滿 (清晰地圖)', '🚫 色分けなし (クリア地図)', '🚫 No Fill (Clean Map)')}</option>
                {METRICS.map((m) => (
                  <option key={m.key} value={m.key}>
                    {tr(langCode, m.label_zh, m.label_ja || m.label_zh, m.label_en)}
                  </option>
                ))}
              </select>
            ) : (
              <span>
                {activeMetric === 'none' || !metricDef
                  ? tr(langCode, '淨空日本底圖', 'クリア日本地図', 'Clean Basemap')
                  : tr(langCode, metricDef.label_zh, metricDef.label_ja || metricDef.label_zh, metricDef.label_en)}
              </span>
            )}
            {metricDef && !legendCollapsed && (
              <span style={{ color: 'var(--text-muted)', fontWeight: 500, fontSize: 10 }}>
                {tr(langCode, metricDef.unit_zh, metricDef.unit_ja || metricDef.unit_zh, metricDef.unit_en)}
              </span>
            )}
            <button
              type="button"
              className="legend-collapse-btn"
              onClick={() => setLegendCollapsed((v) => !v)}
              title={legendCollapsed ? tr(langCode, '展開圖例', '凡例を開く', 'Expand Legend') : tr(langCode, '收合圖例', '凡例を閉じる', 'Collapse Legend')}
              aria-label={legendCollapsed ? 'Expand legend' : 'Collapse legend'}
            >
              {legendCollapsed ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            </button>
          </div>

          {!legendCollapsed && (
            <>
              {metricDef && (
            <>
              <div className="legend-ramp">
                {metricDef.palette.map((c) => (
                  <span key={c} style={{ background: c }} />
                ))}
              </div>
              <div className="legend-labels num">
                <span>{metricDef.format(minVal, langCode)}</span>
                <span>{metricDef.format(maxVal, langCode)}</span>
              </div>
            </>
          )}

          {overlays.rain_radar && radarFrames.length > 0 && (
            <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px solid var(--border-light)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, fontWeight: 700, color: '#0284c7' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ padding: '2px 5px' }}
                  onClick={() => setRadarPlaying((p) => !p)}
                  title={tr(langCode, '播放 / 暫停 +60分 雷達預測', '再生 / 一時停止 (+60分予測)', 'Play / Pause +60m Radar')}
                >
                  {radarPlaying ? <Pause size={11} /> : <Play size={11} />}
                </button>
                <span>🌧️ {tr(langCode, `JMA 雷達 ${activeRadar?.label || ''}`, `気象庁レーダー ${activeRadar?.label || ''}`, `JMA Radar ${activeRadar?.label || ''}`)} ({formatJmaValidTimeJst(activeRadar?.validtime)})</span>
              </div>
              {radarFrames.length > 1 && (
                <input
                  type="range"
                  min={0}
                  max={radarFrames.length - 1}
                  value={Math.min(radarFrameIdx, radarFrames.length - 1)}
                  onChange={(e) => {
                    setRadarPlaying(false);
                    setRadarFrameIdx(Number(e.target.value));
                  }}
                  style={{ width: '100%', marginTop: 4 }}
                />
              )}
            </div>
          )}

          {(overlays.rail_construction || overlays.rail_planned || overlays.road_construction || overlays.road_planned) && (
            <div style={{ marginTop: 5, paddingTop: 5, borderTop: '1px solid #e2e8f0', fontSize: 10.2, color: '#475569' }}>
              <div style={{ fontWeight: 800, color: '#334155', marginBottom: 3 }}>
                🚧 {tr(langCode, '興建中・規劃中交通 (淺灰虛線)', '建設中・計画中インフラ (薄灰破線)', 'Planned & Under-Construction (Light Gray Dashed)')}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 10px' }}>
                {overlays.rail_construction && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <i style={{ display: 'inline-block', width: 16, borderTop: '3px dashed #94a3b8' }} />
                    {tr(langCode, '興建中鐵路', '建設中鉄道', 'Rail Build')}
                  </span>
                )}
                {overlays.rail_planned && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <i style={{ display: 'inline-block', width: 16, borderTop: '2.5px dotted #a1a1aa' }} />
                    {tr(langCode, '規劃中鐵路', '計画中鉄道', 'Rail Plan')}
                  </span>
                )}
                {overlays.road_construction && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <i style={{ display: 'inline-block', width: 16, borderTop: '3px dashed #9ca3af' }} />
                    {tr(langCode, '興建中道路', '建設中道路', 'Road Build')}
                  </span>
                )}
                {overlays.road_planned && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <i style={{ display: 'inline-block', width: 16, borderTop: '2.5px dotted #b0b7c3' }} />
                    {tr(langCode, '規劃中道路', '計画中道路', 'Road Plan')}
                  </span>
                )}
              </div>
              {loadingFutureInfra && (
                <div style={{ fontSize: 9.8, color: '#64748b', marginTop: 2 }}>
                  ⏳ {tr(langCode, '載入工程線位中…', '計画・建設データ読込中…', 'Loading project alignments…')}
                </div>
              )}
            </div>
          )}

          {overlays.himawari && himawari?.validtime && (
            <div style={{ marginTop: 4, fontSize: 10.5, color: '#7c3aed', fontWeight: 700 }}>
              🛰️ {tr(langCode, '向日葵9號紅外雲圖', 'ひまわり9号赤外画像', 'Himawari-9 IR Cloud')} ({formatJmaValidTimeJst(himawari.validtime)})
            </div>
          )}

          {(overlays.seismic_prob || overlays.active_faults || overlays.geology_map || overlays.ground_amplification) && (
            <div
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              style={{ marginTop: 5, display: 'flex', flexDirection: 'column', gap: 5, maxWidth: 265 }}
            >
              {overlays.seismic_prob && (
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 4 }}>
                  <div style={{ fontSize: 10.2, fontWeight: 800, color: '#be123c', marginBottom: 3 }}>
                    🎯 {tr(langCode, '未來30年地震機率 (NIED J-SHIS Y2024)', '今後30年地震動確率 (J-SHIS Y2024)', '30-Yr Quake Prob (J-SHIS Y2024)')}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, marginBottom: 3 }}>
                    {Object.values(JSHIS_PROB_MODES).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSeismicProbMode(m.id)}
                        style={{
                          fontSize: 9.2,
                          padding: '1px 5px',
                          borderRadius: 4,
                          border: '1px solid #fecdd3',
                          cursor: 'pointer',
                          fontWeight: 700,
                          background: seismicProbMode === m.id ? '#be123c' : '#fff1f2',
                          color: seismicProbMode === m.id ? '#fff' : '#be123c',
                        }}
                      >
                        {tr(langCode, m.zh.replace(' (全地震)', '').replace('30年 ', ''), m.ja.replace(' (全地震)', '').replace('30年 ', ''), m.en.replace(' (All)', ''))}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 9.2, color: '#475569', flexWrap: 'wrap' }}>
                    <span><i style={{ display: 'inline-block', width: 8, height: 8, background: '#b91c1c', borderRadius: 2 }} /> 26%+</span>
                    <span><i style={{ display: 'inline-block', width: 8, height: 8, background: '#ef4444', borderRadius: 2 }} /> 6–26%</span>
                    <span><i style={{ display: 'inline-block', width: 8, height: 8, background: '#f97316', borderRadius: 2 }} /> 3–6%</span>
                    <span><i style={{ display: 'inline-block', width: 8, height: 8, background: '#eab308', borderRadius: 2 }} /> 0.1–3%</span>
                    <span><i style={{ display: 'inline-block', width: 8, height: 8, background: '#22c55e', borderRadius: 2 }} /> &lt;0.1%</span>
                  </div>
                </div>
              )}

              {overlays.active_faults && (
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 4 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, marginBottom: 3 }}>
                    <span style={{ fontSize: 10.2, fontWeight: 800, color: '#dc2626' }}>
                      ⚡ {tr(langCode, '活斷層 S/A/Z/X · 海溝區', '活断層ランク・海溝域', 'Fault Ranks & Subduction')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowGsiAfm((v) => !v)}
                      style={{
                        fontSize: 9.2,
                        padding: '1px 5px',
                        borderRadius: 4,
                        border: '1px solid #cbd5e1',
                        cursor: 'pointer',
                        fontWeight: 700,
                        background: showGsiAfm ? '#0f172a' : '#f8fafc',
                        color: showGsiAfm ? '#fff' : '#475569',
                      }}
                    >
                      {tr(langCode, `GSI詳細 ${showGsiAfm ? 'ON' : 'OFF'}`, `GSI詳細 ${showGsiAfm ? 'ON' : 'OFF'}`, `GSI afm ${showGsiAfm ? 'ON' : 'OFF'}`)}
                    </button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 9.2, color: '#475569', flexWrap: 'wrap' }}>
                    <span style={{ color: '#dc2626', fontWeight: 800 }}>━ S(3%+)</span>
                    <span style={{ color: '#ea580c', fontWeight: 800 }}>━ A(0.1–3%)</span>
                    <span style={{ color: '#d97706', fontWeight: 800 }}>━ Z(&lt;0.1%)</span>
                    <span style={{ color: '#7c3aed', fontWeight: 800 }}>┈ X</span>
                    <span style={{ color: '#be123c', fontWeight: 800 }}>▭ {tr(langCode, '海溝域', '海溝域', 'Trench')}</span>
                  </div>
                </div>
              )}

              {overlays.geology_map && (
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 4 }}>
                  <div style={{ fontSize: 10.2, fontWeight: 800, color: '#0f766e', marginBottom: 3 }}>
                    🪨 {tr(langCode, '無縫地質圖 (產綜研 GSJ V2)', 'シームレス地質図 (産総研 V2)', 'Seamless Geology (AIST GSJ V2)')}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                    {Object.values(GSJ_GEOLOGY_MODES).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setGeologyMode(m.id)}
                        style={{
                          fontSize: 9.2,
                          padding: '1px 5px',
                          borderRadius: 4,
                          border: '1px solid #99f6e4',
                          cursor: 'pointer',
                          fontWeight: 700,
                          background: geologyMode === m.id ? '#0f766e' : '#f0fdfa',
                          color: geologyMode === m.id ? '#fff' : '#0f766e',
                        }}
                      >
                        {tr(langCode, m.zh, m.ja, m.en)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {overlays.ground_amplification && (
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 4 }}>
                  <div style={{ fontSize: 10.2, fontWeight: 800, color: '#b45309', marginBottom: 3 }}>
                    📊 {tr(langCode, '表層地盤增幅 (J-SHIS V4)', '表層地盤増幅 (J-SHIS V4)', 'Ground Amp (J-SHIS V4)')}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, marginBottom: 3 }}>
                    {Object.values(JSHIS_GROUND_MODES).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setGroundMode(m.id)}
                        style={{
                          fontSize: 9.2,
                          padding: '1px 5px',
                          borderRadius: 4,
                          border: '1px solid #fde68a',
                          cursor: 'pointer',
                          fontWeight: 700,
                          background: groundMode === m.id ? '#b45309' : '#fffbeb',
                          color: groundMode === m.id ? '#fff' : '#b45309',
                        }}
                      >
                        {tr(langCode, m.zh, m.ja, m.en)}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 4, fontSize: 9.2, color: '#475569', flexWrap: 'wrap' }}>
                    <span style={{ color: '#dc2626', fontWeight: 700 }}>≥1.8x {tr(langCode, '極軟弱', '軟弱', 'Soft')}</span>
                    <span style={{ color: '#ea580c', fontWeight: 700 }}>1.4–1.8x</span>
                    <span style={{ color: '#d97706', fontWeight: 700 }}>1.0–1.4x</span>
                    <span style={{ color: '#15803d', fontWeight: 700 }}>&lt;1.0x {tr(langCode, '岩盤', '岩盤', 'Rock')}</span>
                  </div>
                </div>
              )}

              {(overlays.seismic_prob || overlays.geology_map || overlays.ground_amplification) && (
                <div style={{ fontSize: 9.5, color: '#0d9488', fontWeight: 700 }}>
                  💡 {tr(langCode, '點擊日本陸地任意位置即時探測 250m 地質與機率', '陸上クリックで250m地質・地震確率を照会', 'Click anywhere on land to probe 250m mesh')}
                </div>
              )}
            </div>
          )}
              {(overlays.hazard_flood || overlays.hazard_tsunami || overlays.hazard_landslide) && (
                <div style={{ marginTop: 4, fontSize: 10.5, color: '#dc2626', fontWeight: 700 }}>
                  ⚠️ {tr(langCode, '國土地理院官方災防圖：', '国土地理院ハザードマップ：', 'GSI Hazard: ')}
                  {overlays.hazard_tsunami ? tr(langCode, '海嘯 ', '津波 ', 'Tsunami ') : ''}
                  {overlays.hazard_flood ? tr(langCode, '洪水 ', '洪水 ', 'Flood ') : ''}
                  {overlays.hazard_landslide ? tr(langCode, '土石流', '土砂災害', 'Landslide') : ''}
                </div>
              )}

              {(overlays.checkin_castles || overlays.checkin_visited) && (
                <div style={{ marginTop: 5, paddingTop: 5, borderTop: '1px solid #e2e8f0', fontSize: 9.6, color: '#475569' }}>
                  <div style={{ fontWeight: 800, color: '#92400e', marginBottom: 3 }}>
                    🏯 {tr(langCode, '日本100名城與個人打卡足跡', '日本100名城・マイチェックイン', '100 Castles & Check-in Footprint')}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px 7px' }}>
                    <span style={{ color: '#059669', fontWeight: 800 }}>● {tr(langCode, '已打卡', '訪問済', 'Visited')}</span>
                    <span style={{ color: '#b45309', fontWeight: 700 }}>● {tr(langCode, '現存天守', '現存天守', 'Original')}</span>
                    <span style={{ color: '#2563eb', fontWeight: 700 }}>● {tr(langCode, '復元', '復元', 'Restored')}</span>
                    <span style={{ color: '#7c3aed', fontWeight: 700 }}>● {tr(langCode, '復興/模擬', '復興/模擬', 'Rebuilt')}</span>
                    <span style={{ color: '#475569', fontWeight: 700 }}>● {tr(langCode, '城跡', '城跡', 'Ruins')}</span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
