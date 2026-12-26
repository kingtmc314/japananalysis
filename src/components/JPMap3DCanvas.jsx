import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AttributionControl, Map as MapLibreMap, Popup, setWorkerUrl } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';

if (typeof window !== 'undefined' && maplibreWorkerUrl) {
  try {
    setWorkerUrl(new URL(maplibreWorkerUrl, window.location.href).href);
  } catch {
    setWorkerUrl(maplibreWorkerUrl);
  }
}
import {
  Box,
  Building2,
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  Globe,
  Layers,
  Maximize2,
  Mountain,
  PanelLeftOpen,
  RotateCcw,
  RotateCw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { ALL_JP_EXPRESSWAYS, evaluateExpresswayLive } from '../data/expresswaysData';
import { JP_PREFECTURES } from '../data/jpData';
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
  SHINKANSEN_STATIONS,
  URBAN_RAIL_LINES,
} from '../data/shinkansenData';
import {
  JP_CITY_WATER_TRANSIT,
  JP_DOMESTIC_FLIGHTS,
  JP_HIGHWAY_BUSES,
  buildGeodesicArc,
} from '../data/jpTransitModesData';
import { GSJ_TILE_URL, getFaultRankMeta } from '../services/jpGeoSeismicApi';
import { parseAmenityRow } from '../utils/jpAmenityPopups';
import { CASTLE_PRESERVATION_BY_KEY, CHECKIN_MODULE_BY_KEY } from '../utils/jpCheckinStore';
import { buildLiveTransitSpecs, computeVehicleTelemetry } from '../utils/jpLiveTransit';
import { getJstNow } from '../utils/jpRailTimetable';
import { BASEMAP_OPTIONS_ALL, MAP_3D_PRESETS } from '../utils/map3dPresets';
import {
  METRIC_BY_KEY,
  getColorForValue,
  getShindoMeta,
  getVolcanoLevelStyle,
} from '../utils/metrics';
import { normalizeLang, pickName, tr } from '../utils/i18n';

const TERRARIUM_DEM_TILES = ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'];
const OPENFREEMAP_PLANET_URL = 'https://tiles.openfreemap.org/planet';
const OPENFREEMAP_LIBERTY_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const OPENFREEMAP_GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

const AMENITY_3D_CONFIG = [
  { key: 'michi_no_eki', color: '#0d9488', zh: '道之駅', ja: '道の駅', en: 'Michi-no-Eki' },
  { key: 'fuel_stations', color: '#ea580c', zh: '加油站', ja: 'ガソリンスタンド', en: 'Fuel' },
  { key: 'ev_chargers', color: '#16a34a', zh: 'EV充電', ja: 'EV充電', en: 'EV Charger' },
  { key: 'public_toilets', color: '#0284c7', zh: '公眾廁所', ja: '公衆トイレ', en: 'Toilet' },
  { key: 'water_stations', color: '#06b6d4', zh: '飲水站', ja: '給水所', en: 'Water' },
  { key: 'shopping_malls', color: '#db2777', zh: '商場百貨', ja: '商業施設', en: 'Mall' },
  { key: 'hotels_stays', color: '#4f46e5', zh: '酒店旅館', ja: 'ホテル・旅館', en: 'Hotel' },
  { key: 'convenience_stores', color: '#15803d', zh: '便利店', ja: 'コンビニ', en: 'Konbini' },
  { key: 'restaurants_dining', color: '#dc2626', zh: '餐廳美食', ja: '飲食店', en: 'Dining' },
  { key: 'cafes_sweets', color: '#b45309', zh: '咖啡甜點', ja: 'カフェ', en: 'Cafe' },
  { key: 'supermarkets_drugs', color: '#0369a1', zh: '超市藥妝', ja: 'スーパー・薬局', en: 'Super/Drug' },
];

function detectWebGLSupport() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

function getRasterBasemapSpec(basemap) {
  switch (basemap) {
    case 'gsi_std':
      return {
        tiles: ['https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png'],
        attribution: '© 国土地理院 GSI Japan',
        maxzoom: 18,
        isDark: false,
      };
    case 'gsi_aerial':
      return {
        tiles: ['https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg'],
        attribution: '© 国土地理院 GSI Aerial',
        maxzoom: 18,
        isDark: true,
      };
    case 'gsi_relief':
      return {
        tiles: ['https://cyberjapandata.gsi.go.jp/xyz/relief/{z}/{x}/{y}.png'],
        attribution: '© 国土地理院 GSI Relief',
        maxzoom: 15,
        isDark: false,
      };
    case 'osm':
      return {
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        attribution: '© OpenStreetMap contributors',
        maxzoom: 19,
        isDark: false,
      };
    case 'dark':
      return {
        tiles: [
          'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
          'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
        ],
        attribution: '© OpenStreetMap · © CARTO',
        maxzoom: 19,
        isDark: true,
      };
    case 'gsi_pale':
    default:
      return {
        tiles: ['https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png'],
        attribution: '© 国土地理院 GSI Pale',
        maxzoom: 18,
        isDark: false,
      };
  }
}

function buildMap3DStyle(basemap) {
  if (basemap === 'vector_3d') {
    return OPENFREEMAP_LIBERTY_STYLE;
  }
  const spec = getRasterBasemapSpec(basemap);
  const bldgColors = spec.isDark
    ? [0, '#334155', 25, '#475569', 80, '#60a5fa', 160, '#818cf8']
    : [0, '#e2e8f0', 22, '#cbd5e1', 65, '#93c5fd', 140, '#3b82f6'];

  return {
    version: 8,
    glyphs: OPENFREEMAP_GLYPHS,
    sources: {
      basemap: {
        type: 'raster',
        tiles: spec.tiles,
        tileSize: 256,
        maxzoom: spec.maxzoom,
        attribution: spec.attribution,
      },
      'terrain-dem': {
        type: 'raster-dem',
        tiles: TERRARIUM_DEM_TILES,
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 15,
        attribution: '© Mapzen / AWS Open Terrain DEM',
      },
      'hillshade-dem': {
        type: 'raster-dem',
        tiles: TERRARIUM_DEM_TILES,
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 15,
      },
      'ofm-buildings': {
        type: 'vector',
        url: OPENFREEMAP_PLANET_URL,
      },
    },
    layers: [
      {
        id: 'jp3d-bg',
        type: 'background',
        paint: { 'background-color': spec.isDark ? '#0b1120' : '#dbeafe' },
      },
      {
        id: 'jp3d-basemap',
        type: 'raster',
        source: 'basemap',
        paint: { 'raster-opacity': 1 },
      },
      {
        id: 'jp3d-hillshade',
        type: 'hillshade',
        source: 'hillshade-dem',
        paint: {
          'hillshade-exaggeration': spec.isDark ? 0.34 : 0.56,
          'hillshade-shadow-color': spec.isDark ? '#020617' : '#1e293b',
          'hillshade-highlight-color': spec.isDark ? '#94a3b8' : '#ffffff',
          'hillshade-accent-color': '#1e3a8a',
        },
      },
      {
        id: 'jp3d-buildings',
        type: 'fill-extrusion',
        source: 'ofm-buildings',
        'source-layer': 'building',
        minzoom: 13,
        paint: {
          'fill-extrusion-color': [
            'interpolate',
            ['linear'],
            ['coalesce', ['get', 'render_height'], 10],
            ...bldgColors,
          ],
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 12],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            13,
            0.15,
            14.2,
            0.84,
          ],
          'fill-extrusion-vertical-gradient': true,
        },
      },
    ],
  };
}

function swapLatLngPairs(pairs) {
  if (!Array.isArray(pairs)) return [];
  const out = [];
  for (let i = 0; i < pairs.length; i += 1) {
    const p = pairs[i];
    if (Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
      out.push([p[1], p[0]]);
    }
  }
  return out;
}

function escapeHtml(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function safeRemoveLayer(map, id) {
  if (map.getLayer(id)) map.removeLayer(id);
}

function safeRemoveSource(map, id) {
  if (map.getSource(id)) map.removeSource(id);
}

function upsertGeoJson(map, sourceId, data, extra = {}) {
  const existing = map.getSource(sourceId);
  if (existing && typeof existing.setData === 'function') {
    existing.setData(data);
    return;
  }
  if (existing) safeRemoveSource(map, sourceId);
  map.addSource(sourceId, { type: 'geojson', data, ...extra });
}

export default function JPMap3DCanvas({
  lang,
  basemap,
  setBasemap,
  activeMetric,
  prefectures,
  prefGeoJson,
  railGeo,
  expresswaysGeo,
  allRailwaysData,
  allStationsData,
  futureInfraData = null,
  loadingFutureInfra = false,
  loadingAllRail = false,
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
  flyTarget,
  camera3DPreset = null,
  activeRouteOverlay,
  activeTrailOverlay,
  onClearRouteOverlay,
  onClearTrailOverlay,
  onSelectPoi,
  onSelectShinkansenStation,
  userLocation,
  onLocateMe,
  onOpenJourneyPlanner,
  onResetMetric,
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
  const styleReadyRef = useRef(false);
  const basemapMenuRef = useRef(null);
  const popupRef = useRef(null);
  const poiRegistryRef = useRef(new Map());
  const orbitRafRef = useRef(null);

  const onSelectPrefRef = useRef(onSelectPrefecture);
  const onSelectPoiRef = useRef(onSelectPoi);
  const onSelectShkRef = useRef(onSelectShinkansenStation);
  const onViewChangeRef = useRef(onViewChange);
  const langRef = useRef(langCode);

  useEffect(() => {
    onSelectPrefRef.current = onSelectPrefecture;
    onSelectPoiRef.current = onSelectPoi;
    onSelectShkRef.current = onSelectShinkansenStation;
    onViewChangeRef.current = onViewChange;
    langRef.current = langCode;
  }, [onSelectPrefecture, onSelectPoi, onSelectShinkansenStation, onViewChange, langCode]);

  const [webglSupported] = useState(() => detectWebGLSupport());
  const [webglError, setWebglError] = useState(null);
  const [styleTick, setStyleTick] = useState(0);
  const [terrainOn, setTerrainOn] = useState(true);
  const [exaggeration, setExaggeration] = useState(1.6);
  const [buildingsOn, setBuildingsOn] = useState(true);
  const [globeOn, setGlobeOn] = useState(false);
  const [orbitOn, setOrbitOn] = useState(false);
  const [cameraReadout, setCameraReadout] = useState({ pitch: 50, bearing: 0, zoom: 4.8 });
  const [basemapMenuOpen, setBasemapMenuOpen] = useState(false);
  const [controlsCollapsed, setControlsCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [legendCollapsed, setLegendCollapsed] = useState(false);
  const [hoveredPref, setHoveredPref] = useState(null);
  const [liveSummary, setLiveSummary] = useState({ apiCount: 0, estCount: 0, jstTime: '' });
  const initialBasemapRef = useRef(basemap);
  const initialViewRef = useRef(initialView);

  const metricDef = METRIC_BY_KEY[activeMetric] || null;
  const { minVal, maxVal } = useMemo(() => {
    if (!metricDef) return { minVal: 0, maxVal: 1 };
    const vals = prefectures.map((p) => p[activeMetric]).filter((v) => v != null && Number.isFinite(v));
    if (!vals.length) return { minVal: 0, maxVal: 1 };
    return { minVal: Math.min(...vals), maxVal: Math.max(...vals) };
  }, [prefectures, activeMetric, metricDef]);

  const prefMap = useMemo(() => Object.fromEntries(prefectures.map((p) => [p.id, p])), [prefectures]);

  // Close basemap dropdown on outside click
  useEffect(() => {
    const onDocDown = (e) => {
      if (basemapMenuRef.current && !basemapMenuRef.current.contains(e.target)) {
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

  // 1. Initialize MapLibre GL JS 3D WebGL Map
  useEffect(() => {
    if (!webglSupported || !mapElRef.current || mapRef.current) return undefined;

    const initV = initialViewRef.current || { lat: 36.4, lng: 137.8, zoom: 5.5 };
    const startZoom = Math.max(3.2, Math.min(17.5, (initV.zoom || 5.5) - 0.7));

    let map;
    try {
      map = new MapLibreMap({
        container: mapElRef.current,
        style: buildMap3DStyle(initialBasemapRef.current),
        center: [initV.lng || 137.8, initV.lat || 36.4],
        zoom: startZoom,
        pitch: 50,
        bearing: 0,
        minZoom: 2.2,
        maxZoom: 18.5,
        maxPitch: 80,
        antialias: true,
        localIdeographFontFamily: "'Noto Sans TC', 'Noto Sans JP', 'PingFang TC', 'Hiragino Sans', sans-serif",
        attributionControl: false,
      });
    } catch (err) {
      Promise.resolve().then(() => setWebglError(err?.message || 'WebGL initialization failed'));
      return undefined;
    }

    map.addControl(new AttributionControl({ compact: true }), 'bottom-right');
    mapRef.current = map;

    const onStyleLoad = () => {
      styleReadyRef.current = true;
      // Ensure DEM terrain source is always available (including on OpenFreeMap vector style)
      if (!map.getSource('terrain-dem')) {
        map.addSource('terrain-dem', {
          type: 'raster-dem',
          tiles: TERRARIUM_DEM_TILES,
          encoding: 'terrarium',
          tileSize: 256,
          maxzoom: 15,
          attribution: '© Mapzen / AWS Open Terrain DEM',
        });
      }
      setStyleTick((t) => t + 1);
    };

    const onMoveEnd = () => {
      const c = map.getCenter();
      const z = map.getZoom();
      setCameraReadout({
        pitch: Math.round(map.getPitch()),
        bearing: Math.round(map.getBearing()),
        zoom: Number(z.toFixed(1)),
      });
      onViewChangeRef.current?.({
        lat: Number(c.lat.toFixed(5)),
        lng: Number(c.lng.toFixed(5)),
        zoom: Math.min(18, Number((z + 0.7).toFixed(2))),
      });
    };

    const stopOrbitOnUser = () => {
      setOrbitOn(false);
    };

    map.on('style.load', onStyleLoad);
    map.on('moveend', onMoveEnd);
    map.on('dragstart', stopOrbitOnUser);
    map.on('touchstart', stopOrbitOnUser);
    map.on('wheel', stopOrbitOnUser);
    map.on('error', (e) => {
      const msg = String(e?.error?.message || '');
      if (msg.toLowerCase().includes('webgl')) {
        setWebglError(msg);
      } else if (msg && !msg.includes('AJAXError') && !msg.includes('Failed to fetch')) {
        console.warn('[JP Pulse 3D]', msg);
      }
    });

    // Global interactive click handler for 3D POIs, Shinkansen Stations, Clusters & Prefectures
    map.on('click', (e) => {
      // 1. Check clustered amenities first
      const clusterLayerIds = AMENITY_3D_CONFIG.map((c) => `jp3d-am-${c.key}-clusters`).filter((id) => map.getLayer(id));
      if (clusterLayerIds.length) {
        const clFeats = map.queryRenderedFeatures(e.point, { layers: clusterLayerIds });
        if (clFeats.length) {
          const f = clFeats[0];
          const srcId = f.source;
          const clusterId = f.properties?.cluster_id;
          const src = map.getSource(srcId);
          if (src && typeof src.getClusterExpansionZoom === 'function' && clusterId != null) {
            src.getClusterExpansionZoom(clusterId).then((nextZ) => {
              map.easeTo({ center: f.geometry.coordinates, zoom: Math.min(17.5, nextZ + 0.5), duration: 450 });
            }).catch(() => {});
          }
          return;
        }
      }

      // 2. Check clickable point/line POI layers
      const hitLayers = [
        'jp3d-shk-stations',
        'jp3d-live-vehicles-circle',
        'jp3d-pois-circle',
        ...AMENITY_3D_CONFIG.map((c) => `jp3d-am-${c.key}-points`),
        'jp3d-future-lines',
        'jp3d-faults-line',
      ].filter((id) => map.getLayer(id));

      if (hitLayers.length) {
        const feats = map.queryRenderedFeatures(e.point, { layers: hitLayers });
        if (feats.length) {
          const f = feats[0];
          const props = f.properties || {};
          const coords =
            f.geometry?.type === 'Point' && Array.isArray(f.geometry.coordinates)
              ? f.geometry.coordinates
              : [e.lngLat.lng, e.lngLat.lat];

          if (f.layer.id === 'jp3d-shk-stations' && props.stationId) {
            onSelectShkRef.current?.(props.stationId, true);
            if (popupRef.current) popupRef.current.remove();
            popupRef.current = new Popup({ offset: 12, maxWidth: '280px' })
              .setLngLat(coords)
              .setHTML(
                `<div class="jp3d-popup">
                  <div class="jp3d-popup-badge" style="background:${escapeHtml(props.color || '#0b5cab')}">🚄 ${escapeHtml(tr(langRef.current, '新幹線車站', '新幹線駅', 'Shinkansen'))}</div>
                  <div class="jp3d-popup-title">${escapeHtml(props.title || props.stationId)}</div>
                  <div class="jp3d-popup-sub">${escapeHtml(props.sub || '')}</div>
                </div>`
              )
              .addTo(map);
            return;
          }

          if (props.poiKey && poiRegistryRef.current.has(props.poiKey)) {
            const poiObj = poiRegistryRef.current.get(props.poiKey);
            onSelectPoiRef.current?.(poiObj, true);
            if (popupRef.current) popupRef.current.remove();
            popupRef.current = new Popup({ offset: 12, maxWidth: '290px' })
              .setLngLat(coords)
              .setHTML(
                `<div class="jp3d-popup">
                  <div class="jp3d-popup-badge" style="background:${escapeHtml(props.color || '#1d4ed8')}">${escapeHtml(props.badge || 'POI')}</div>
                  <div class="jp3d-popup-title">${escapeHtml(props.title || '')}</div>
                  ${props.sub ? `<div class="jp3d-popup-sub">${escapeHtml(props.sub)}</div>` : ''}
                </div>`
              )
              .addTo(map);
            return;
          }

          if (f.layer.id.startsWith('jp3d-am-')) {
            const poiObj = {
              id: props.id || `${props.amKey}_${coords[1]}_${coords[0]}`,
              category: props.amKey,
              zh: props.title,
              ja: props.title,
              en: props.title,
              brand: props.brand || '',
              lat: coords[1],
              lng: coords[0],
            };
            onSelectPoiRef.current?.(poiObj, true);
            if (popupRef.current) popupRef.current.remove();
            popupRef.current = new Popup({ offset: 10, maxWidth: '260px' })
              .setLngLat(coords)
              .setHTML(
                `<div class="jp3d-popup">
                  <div class="jp3d-popup-badge" style="background:${escapeHtml(props.color || '#0d9488')}">${escapeHtml(props.badge || '')}</div>
                  <div class="jp3d-popup-title">${escapeHtml(props.title || '')}</div>
                  ${props.brand ? `<div class="jp3d-popup-sub">${escapeHtml(props.brand)}</div>` : ''}
                </div>`
              )
              .addTo(map);
            return;
          }
        }
      }

      // 3. Fallback: Click on 47 Prefectures (3D Extrusion or flat outline fill)
      const prefHitLayers = ['jp3d-pref-extrusion', 'jp3d-pref-hitfill'].filter((id) => map.getLayer(id));
      if (prefHitLayers.length) {
        const pFeats = map.queryRenderedFeatures(e.point, { layers: prefHitLayers });
        if (pFeats.length) {
          const pid = Number(pFeats[0].properties?.id);
          if (Number.isFinite(pid)) onSelectPrefRef.current?.(pid);
        }
      }
    });

    map.on('mousemove', (e) => {
      const hoverLayers = [
        'jp3d-shk-stations',
        'jp3d-pois-circle',
        'jp3d-live-vehicles-circle',
        'jp3d-pref-extrusion',
      ].filter((id) => map.getLayer(id));
      if (!hoverLayers.length) return;
      const feats = map.queryRenderedFeatures(e.point, { layers: hoverLayers });
      map.getCanvas().style.cursor = feats.length ? 'pointer' : '';
      const pf = feats.find((f) => f.layer.id === 'jp3d-pref-extrusion');
      if (pf) {
        const pid = Number(pf.properties?.id);
        setHoveredPref(Number.isFinite(pid) ? pid : null);
      } else {
        setHoveredPref(null);
      }
    });

    return () => {
      styleReadyRef.current = false;
      if (orbitRafRef.current) cancelAnimationFrame(orbitRafRef.current);
      if (popupRef.current) {
        popupRef.current.remove();
        popupRef.current = null;
      }
      map.remove();
      mapRef.current = null;
    };
  }, [webglSupported]);

  // 2. React to Basemap changes cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || basemap === initialBasemapRef.current) return;
    initialBasemapRef.current = basemap;
    styleReadyRef.current = false;
    map.setStyle(buildMap3DStyle(basemap));
  }, [basemap]);

  // 3. Apply 3D Terrain DEM, Exaggeration, Sky Atmosphere, Projection & 3D Buildings visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleTick === 0 || !styleReadyRef.current) return;

    // Terrain
    try {
      if (terrainOn && map.getSource('terrain-dem')) {
        map.setTerrain({ source: 'terrain-dem', exaggeration });
      } else {
        map.setTerrain(null);
      }
    } catch {
      // ignore if style is mid-transition
    }

    // Hillshade visibility
    if (map.getLayer('jp3d-hillshade')) {
      map.setLayoutProperty('jp3d-hillshade', 'visibility', terrainOn ? 'visible' : 'none');
    }

    // 3D Extruded Buildings (both inline 'jp3d-buildings' & OpenFreeMap Liberty 'building-3d')
    ['jp3d-buildings', 'building-3d'].forEach((lid) => {
      if (map.getLayer(lid)) {
        map.setLayoutProperty(lid, 'visibility', buildingsOn ? 'visible' : 'none');
      }
    });

    // Globe vs Flat Mercator projection
    try {
      map.setProjection({ type: globeOn ? 'globe' : 'mercator' });
    } catch {
      // fallback safely
    }

    // Atmospheric Sky (keep ground razor-sharp; subtle atmospheric rim only at the far horizon)
    const isDark = basemap === 'dark' || basemap === 'gsi_aerial';
    try {
      map.setSky({
        'sky-color': isDark ? '#0f172a' : '#38bdf8',
        'sky-horizon-blend': 0.35,
        'horizon-color': isDark ? '#1e293b' : '#e0f2fe',
        'horizon-fog-blend': 0.14,
        'fog-color': isDark ? '#0b1120' : '#f1f5f9',
        'fog-ground-blend': 0.94,
        'atmosphere-blend': globeOn ? 0.85 : 0.25,
      });
    } catch {
      // older GPU fallback
    }
  }, [styleTick, terrainOn, exaggeration, buildingsOn, globeOn, basemap]);

  // 4. Gentle 3D Auto-Orbit Animation (pauses immediately on drag/touch/wheel)
  useEffect(() => {
    if (!orbitOn) {
      if (orbitRafRef.current) cancelAnimationFrame(orbitRafRef.current);
      orbitRafRef.current = null;
      return undefined;
    }
    let lastTs = performance.now();
    const step = (now) => {
      const map = mapRef.current;
      if (!map) return;
      const dt = Math.min(64, now - lastTs);
      lastTs = now;
      map.setBearing((map.getBearing() + dt * 0.012) % 360);
      orbitRafRef.current = requestAnimationFrame(step);
    };
    orbitRafRef.current = requestAnimationFrame(step);
    return () => {
      if (orbitRafRef.current) cancelAnimationFrame(orbitRafRef.current);
      orbitRafRef.current = null;
    };
  }, [orbitOn]);

  // 5. Draped Live Raster Overlays (JMA Rain Radar, Himawari-9 IR, GSI Hazards, GSJ Geology)
  const activeRadar = cityLive?.radarTimes?.[0] || liveData?.radarForecastTimes?.[0] || null;
  const himawari = liveData?.himawariLatest || cityLive?.himawariLatest || null;

  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleTick === 0 || !styleReadyRef.current) return;

    const beforeLayer = map.getLayer('jp3d-buildings')
      ? 'jp3d-buildings'
      : map.getLayer('building-3d')
      ? 'building-3d'
      : undefined;

    const syncRaster = (id, active, tileUrl, opacity, maxzoom = 16) => {
      const srcId = `jp3d-src-${id}`;
      const lyrId = `jp3d-lyr-${id}`;
      safeRemoveLayer(map, lyrId);
      safeRemoveSource(map, srcId);
      if (!active || !tileUrl) return;
      map.addSource(srcId, {
        type: 'raster',
        tiles: [tileUrl],
        tileSize: 256,
        maxzoom,
      });
      map.addLayer(
        {
          id: lyrId,
          type: 'raster',
          source: srcId,
          paint: { 'raster-opacity': opacity },
        },
        beforeLayer
      );
    };

    syncRaster(
      'himawari',
      overlays.himawari && himawari?.basetime && himawari?.validtime,
      himawari?.basetime && himawari?.validtime
        ? `https://www.jma.go.jp/bosai/himawari/data/satimg/${himawari.basetime}/fd/${himawari.validtime}/B13/TBB/{z}/{x}/{y}.jpg`
        : null,
      0.52,
      5
    );
    syncRaster(
      'rain',
      overlays.rain_radar && activeRadar?.basetime && activeRadar?.validtime,
      activeRadar?.basetime && activeRadar?.validtime
        ? `https://www.jma.go.jp/bosai/jmatile/data/nowc/${activeRadar.basetime}/none/${activeRadar.validtime}/surf/hrpns/{z}/{x}/{y}.png`
        : null,
      0.66,
      10
    );
    syncRaster('geology', overlays.geology_map, GSJ_TILE_URL('glf'), 0.68, 13);
    syncRaster(
      'flood',
      overlays.hazard_flood,
      'https://disaportaldata.gsi.go.jp/raster/01_flood_l2_shinsuishin_data/{z}/{x}/{y}.png',
      0.62,
      17
    );
    syncRaster(
      'tsunami',
      overlays.hazard_tsunami,
      'https://disaportaldata.gsi.go.jp/raster/04_tsunami_newlegend_data/{z}/{x}/{y}.png',
      0.64,
      17
    );
    syncRaster(
      'landslide1',
      overlays.hazard_landslide,
      'https://disaportaldata.gsi.go.jp/raster/05_dosekiryukeikaikuiki/{z}/{x}/{y}.png',
      0.6,
      17
    );
    syncRaster(
      'landslide2',
      overlays.hazard_landslide,
      'https://disaportaldata.gsi.go.jp/raster/05_kyukeishakeikaikuiki/{z}/{x}/{y}.png',
      0.56,
      17
    );
  }, [
    styleTick,
    overlays.rain_radar,
    overlays.himawari,
    overlays.geology_map,
    overlays.hazard_flood,
    overlays.hazard_tsunami,
    overlays.hazard_landslide,
    activeRadar,
    himawari,
  ]);

  // 6. 47 Prefectures Choropleth (3D Extruded Statistical Prisms when activeMetric !== 'none', clean outline otherwise)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleTick === 0 || !styleReadyRef.current || !prefGeoJson) return;

    const isClean = activeMetric === 'none' || !metricDef;
    const span = Math.max(1e-6, maxVal - minVal);
    const enriched = {
      type: 'FeatureCollection',
      features: (prefGeoJson.features || []).map((f) => {
        const pid = f?.properties?.id;
        const p = prefMap[pid];
        const val = p?.[activeMetric];
        const fill = !isClean && val != null ? getColorForValue(val, minVal, maxVal, metricDef.palette) : '#0b5cab';
        const norm = !isClean && val != null && Number.isFinite(val) ? Math.max(0, Math.min(1, (val - minVal) / span)) : 0;
        const height = !isClean && val != null ? Math.round(9000 + norm * 116000) : 0;
        return {
          ...f,
          properties: {
            ...f.properties,
            fillColor: fill,
            extrudeHeight: height,
            isSelected: selectedPrefId === pid ? 1 : 0,
          },
        };
      }),
    };

    upsertGeoJson(map, 'jp3d-prefs', enriched);

    if (!map.getLayer('jp3d-pref-hitfill')) {
      map.addLayer({
        id: 'jp3d-pref-hitfill',
        type: 'fill',
        source: 'jp3d-prefs',
        paint: {
          'fill-color': '#0b5cab',
          'fill-opacity': ['case', ['==', ['get', 'isSelected'], 1], 0.14, 0.01],
        },
      });
    }
    if (!map.getLayer('jp3d-pref-extrusion')) {
      map.addLayer({
        id: 'jp3d-pref-extrusion',
        type: 'fill-extrusion',
        source: 'jp3d-prefs',
        paint: {
          'fill-extrusion-color': ['get', 'fillColor'],
          'fill-extrusion-height': ['get', 'extrudeHeight'],
          'fill-extrusion-base': 0,
          'fill-extrusion-opacity': 0.78,
          'fill-extrusion-vertical-gradient': true,
        },
      });
    }
    if (!map.getLayer('jp3d-pref-outline')) {
      map.addLayer({
        id: 'jp3d-pref-outline',
        type: 'line',
        source: 'jp3d-prefs',
        paint: {
          'line-color': ['case', ['==', ['get', 'isSelected'], 1], '#0b5cab', '#64748b'],
          'line-width': ['case', ['==', ['get', 'isSelected'], 1], 2.5, 0.9],
          'line-opacity': ['case', ['==', ['get', 'isSelected'], 1], 0.95, 0.42],
        },
      });
    }

    map.setLayoutProperty('jp3d-pref-extrusion', 'visibility', isClean ? 'none' : 'visible');
  }, [styleTick, prefGeoJson, activeMetric, metricDef, prefMap, minVal, maxVal, selectedPrefId]);

  // 7. Vector Line Layers (Railways, Expressways, Future Infra Dashed, Active Faults, Transit Corridors, Route/Trail)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleTick === 0 || !styleReadyRef.current) return;

    const solidFeatures = [];
    const dashedFeatures = [];
    const faultPolys = [];
    const faultLines = [];

    const pushSegs = (arr, segs, props) => {
      (segs || []).forEach((seg) => {
        const coords = swapLatLngPairs(seg);
        if (coords.length >= 2) {
          arr.push({
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: coords },
            properties: props,
          });
        }
      });
    };

    // Shinkansen
    if (overlays.shinkansen) {
      ALL_SHINKANSEN_LINES.forEach((line) => {
        if (!selectedShinkansen.includes(line.code)) return;
        const segs = railGeo?.shinkansen?.[line.code]?.segments?.length
          ? railGeo.shinkansen[line.code].segments
          : [line.stationIds.map((id) => SHINKANSEN_STATIONS[id]).filter(Boolean).map((s) => [s.lat, s.lng])];
        pushSegs(solidFeatures, segs, { color: line.color, width: 3.4, opacity: 0.95 });
      });
    }

    // Urban Rail
    if (overlays.urban_rail) {
      URBAN_RAIL_LINES.forEach((u) => {
        const segs = railGeo?.urban?.[u.code]?.segments?.length ? railGeo.urban[u.code].segments : u.coords ? [u.coords] : [];
        pushSegs(solidFeatures, segs, { color: u.color || '#0284c7', width: 2.6, opacity: 0.9 });
      });
    }

    // Limited Express
    if (overlays.limited_express) {
      JP_LIMITED_EXPRESS.forEach((lx) => {
        const segs = railGeo?.limited?.[lx.id]?.segments?.length ? railGeo.limited[lx.id].segments : lx.coords ? [lx.coords] : [];
        pushSegs(solidFeatures, segs, { color: lx.color || '#ea580c', width: 2.3, opacity: 0.85 });
      });
    }

    // All Railways / LRT / Monorail / Cableway
    if (
      (overlays.all_railways || overlays.lrt_tram || overlays.monorail_agt || overlays.cable_lrt_other) &&
      allRailwaysData?.lines?.length
    ) {
      const catSet = new Set(overlays.all_railways ? selectedRailCats : []);
      if (overlays.lrt_tram) catSet.add('lrt_tram');
      if (overlays.monorail_agt) catSet.add('mono_other');
      if (overlays.cable_lrt_other) catSet.add('cable_ropeway');
      allRailwaysData.lines.forEach((ln) => {
        if (!catSet.has(ln.cat)) return;
        pushSegs(solidFeatures, ln.s, { color: ln.col || '#475569', width: ln.cat === 'jr' ? 2.1 : 1.8, opacity: 0.84 });
      });
    }

    // Expressways
    if (overlays.expressways) {
      ALL_JP_EXPRESSWAYS.forEach((exp) => {
        const live = evaluateExpresswayLive(exp, liveData, cityLive);
        const segs = expresswaysGeo?.[exp.id]?.segments?.length ? expresswaysGeo[exp.id].segments : exp.coords ? [exp.coords] : [];
        pushSegs(solidFeatures, segs, { color: live.color || exp.color || '#16a34a', width: 2.5, opacity: 0.86 });
      });
    }

    // Transit Corridors (Ferries, Highway Buses, Domestic Flights, City Water Transit, Outdoor Trails)
    if (overlays.ferries) {
      JP_FERRIES.forEach((f) => {
        if (f.coords?.length >= 2) pushSegs(dashedFeatures, [f.coords], { color: '#0284c7', width: 2.1, opacity: 0.82 });
      });
    }
    if (overlays.highway_buses) {
      JP_HIGHWAY_BUSES.forEach((b) => {
        if (b.coords?.length >= 2) pushSegs(solidFeatures, [b.coords], { color: b.color || '#059669', width: 2.2, opacity: 0.8 });
      });
    }
    if (overlays.domestic_flights) {
      JP_DOMESTIC_FLIGHTS.forEach((fl) => {
        if (fl.from && fl.to) {
          const arc = buildGeodesicArc(fl.from, fl.to, 26);
          pushSegs(dashedFeatures, [arc], { color: fl.color || '#0369a1', width: 1.8, opacity: 0.78 });
        }
      });
    }
    if (overlays.city_water_transit) {
      JP_CITY_WATER_TRANSIT.forEach((w) => {
        if (w.coords?.length >= 2) pushSegs(dashedFeatures, [w.coords], { color: w.color || '#06b6d4', width: 2.3, opacity: 0.86 });
      });
    }
    if (overlays.outdoor_trails) {
      JP_OUTDOOR_TRAILS.forEach((t) => {
        if (t.coords?.length >= 2) pushSegs(solidFeatures, [t.coords], { color: t.color || '#16a34a', width: 3.0, opacity: 0.92 });
      });
    }

    // Active Route Overlay (Journey Planner) & Highlighted Trail/Line Overlay
    if (activeRouteOverlay) {
      const segs = Array.isArray(activeRouteOverlay.segments) ? activeRouteOverlay.segments : [];
      if (segs.length) {
        segs.forEach((seg) => {
          if (seg.coords?.length >= 2) {
            pushSegs(solidFeatures, [seg.coords], { color: seg.color || activeRouteOverlay.color || '#1d4ed8', width: 4.8, opacity: 0.98 });
          }
        });
      } else if (activeRouteOverlay.polyline?.length >= 2) {
        pushSegs(solidFeatures, [activeRouteOverlay.polyline], { color: activeRouteOverlay.color || '#1d4ed8', width: 4.8, opacity: 0.98 });
      }
    }
    if (activeTrailOverlay) {
      const segs = activeTrailOverlay.segments?.length
        ? activeTrailOverlay.segments
        : activeTrailOverlay.coords?.length >= 2
        ? [activeTrailOverlay.coords]
        : [];
      pushSegs(solidFeatures, segs, { color: activeTrailOverlay.color || '#e11d48', width: 4.5, opacity: 0.98 });
    }

    // 4 Future Rail/Road Dashed Layers (Light Gray Dashed)
    const futureLines = [];
    const futureSpecs = [
      { key: 'rail_construction', color: '#94a3b8', width: 2.8, badge: tr(langCode, '🚧 興建中鐵路', '🚧 建設中鉄道', '🚧 Rail Construction') },
      { key: 'rail_planned', color: '#cbd5e1', width: 2.4, badge: tr(langCode, '📐 規劃中鐵路', '📐 計画中鉄道', '📐 Planned Rail') },
      { key: 'road_construction', color: '#9ca3af', width: 2.6, badge: tr(langCode, '🚧 興建中道路', '🚧 建設中道路', '🚧 Road Construction') },
      { key: 'road_planned', color: '#d1d5db', width: 2.2, badge: tr(langCode, '📐 規劃中道路', '📐 計画中道路', '📐 Planned Road') },
    ];
    futureSpecs.forEach((sp) => {
      if (!overlays[sp.key] || !futureInfraData?.[sp.key]?.length) return;
      futureInfraData[sp.key].forEach((item, idx) => {
        const poiKey = `fut_${sp.key}_${idx}`;
        const segs = (item.s || []).filter((s) => Array.isArray(s) && s.length >= 2);
        if (!segs.length) return;
        const midPt = segs[0][Math.floor(segs[0].length / 2)];
        poiRegistryRef.current.set(poiKey, { ...item, category: sp.key, lat: midPt[0], lng: midPt[1] });
        pushSegs(futureLines, segs, {
          poiKey,
          color: sp.color,
          width: sp.width,
          badge: sp.badge,
          title: pickName(item, langCode),
          sub: `${item.o || ''} · ${item.km || ''} km`,
        });
      });
    });

    // Active Faults & Subduction Zones
    if (overlays.active_faults && geoSeismicData) {
      (geoSeismicData.subductionZones || []).forEach((z) => {
        const ring = swapLatLngPairs(z.poly);
        if (ring.length >= 3) {
          ring.push(ring[0]);
          faultPolys.push({
            type: 'Feature',
            geometry: { type: 'Polygon', coordinates: [ring] },
            properties: { color: z.rank === 'III' ? '#be123c' : '#d97706' },
          });
        }
      });
      (geoSeismicData.activeFaults || []).forEach((flt, idx) => {
        const rm = getFaultRankMeta(flt.rank, langCode);
        const poiKey = `flt_${idx}`;
        poiRegistryRef.current.set(poiKey, { ...flt, category: 'active_faults', lat: flt.center?.[0], lng: flt.center?.[1] });
        pushSegs(faultLines, flt.traces, {
          poiKey,
          color: rm.color,
          width: flt.rank === 'S' ? 3.2 : 2.2,
          badge: rm.shortLabel,
          title: langCode === 'en' ? flt.en || flt.ja : langCode === 'ja' ? flt.ja : flt.zh || flt.ja,
          sub: flt.mag ? `M${flt.mag}` : '',
        });
      });
    }

    upsertGeoJson(map, 'jp3d-lines-solid', { type: 'FeatureCollection', features: solidFeatures });
    if (!map.getLayer('jp3d-lines-solid')) {
      map.addLayer({
        id: 'jp3d-lines-solid',
        type: 'line',
        source: 'jp3d-lines-solid',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'width'],
          'line-opacity': ['get', 'opacity'],
        },
      });
    }

    upsertGeoJson(map, 'jp3d-lines-dashed', { type: 'FeatureCollection', features: dashedFeatures });
    if (!map.getLayer('jp3d-lines-dashed')) {
      map.addLayer({
        id: 'jp3d-lines-dashed',
        type: 'line',
        source: 'jp3d-lines-dashed',
        layout: { 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'width'],
          'line-opacity': ['get', 'opacity'],
          'line-dasharray': [3, 2.5],
        },
      });
    }

    upsertGeoJson(map, 'jp3d-future-lines', { type: 'FeatureCollection', features: futureLines });
    if (!map.getLayer('jp3d-future-lines')) {
      map.addLayer({
        id: 'jp3d-future-lines',
        type: 'line',
        source: 'jp3d-future-lines',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'width'],
          'line-opacity': 0.92,
          'line-dasharray': [4, 3],
        },
      });
    }

    upsertGeoJson(map, 'jp3d-faults-poly', { type: 'FeatureCollection', features: faultPolys });
    if (!map.getLayer('jp3d-faults-poly')) {
      map.addLayer({
        id: 'jp3d-faults-poly',
        type: 'fill',
        source: 'jp3d-faults-poly',
        paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.16 },
      });
    }

    upsertGeoJson(map, 'jp3d-faults-line', { type: 'FeatureCollection', features: faultLines });
    if (!map.getLayer('jp3d-faults-line')) {
      map.addLayer({
        id: 'jp3d-faults-line',
        type: 'line',
        source: 'jp3d-faults-line',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'width'],
          'line-opacity': 0.92,
        },
      });
    }
  }, [
    styleTick,
    overlays,
    selectedShinkansen,
    selectedRailCats,
    railGeo,
    expresswaysGeo,
    allRailwaysData,
    futureInfraData,
    geoSeismicData,
    liveData,
    cityLive,
    activeRouteOverlay,
    activeTrailOverlay,
    langCode,
  ]);

  // 8. Interactive Point Overlays (Shinkansen Stations, 100 Castles, Visited Footprint, Quakes, Volcanoes, Airports, POIs, User Location)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleTick === 0 || !styleReadyRef.current) return;

    const shkFeatures = [];
    if (overlays.shinkansen) {
      const seenSt = new Set();
      ALL_SHINKANSEN_LINES.forEach((line) => {
        if (!selectedShinkansen.includes(line.code)) return;
        line.stationIds.forEach((sid) => {
          if (seenSt.has(sid)) return;
          seenSt.add(sid);
          const st = SHINKANSEN_STATIONS[sid];
          if (!st) return;
          shkFeatures.push({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [st.lng, st.lat] },
            properties: {
              stationId: sid,
              title: pickName(st, langCode),
              sub: pickName(line, langCode),
              color: line.color,
            },
          });
        });
      });
    }

    upsertGeoJson(map, 'jp3d-shk-stations', { type: 'FeatureCollection', features: shkFeatures });
    if (!map.getLayer('jp3d-shk-stations')) {
      map.addLayer({
        id: 'jp3d-shk-stations',
        type: 'circle',
        source: 'jp3d-shk-stations',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 3.5, 9, 6, 13, 8],
          'circle-color': '#ffffff',
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-width': 2.4,
        },
      });
    }
    if (!map.getLayer('jp3d-shk-labels')) {
      map.addLayer({
        id: 'jp3d-shk-labels',
        type: 'symbol',
        source: 'jp3d-shk-stations',
        minzoom: 7,
        layout: {
          'text-field': ['get', 'title'],
          'text-font': ['Noto Sans Bold'],
          'text-size': 11,
          'text-offset': [0, 1.15],
          'text-anchor': 'top',
        },
        paint: {
          'text-color': '#0f172a',
          'text-halo-color': '#ffffff',
          'text-halo-width': 1.5,
        },
      });
    }

    // All curated POI & live point layers
    const poiFeatures = [];
    const addPoi = (poiKey, lat, lng, props, poiObj) => {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      poiRegistryRef.current.set(poiKey, poiObj);
      poiFeatures.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [lng, lat] },
        properties: { poiKey, ...props },
      });
    };

    // 100 Famous Castles
    if (overlays.checkin_castles && checkinCatalog?.modules?.castles?.length) {
      const visitedSet = new Set((checkinVisits || []).filter((v) => v.module === 'castles').map((v) => v.spotId));
      checkinCatalog.modules.castles.forEach((c) => {
        const isVisited = visitedSet.has(c.id);
        const tier = CASTLE_PRESERVATION_BY_KEY[c.preservation_key] || CASTLE_PRESERVATION_BY_KEY.ruins;
        const title = langCode === 'en' ? c.name_en || c.name_zh : langCode === 'ja' ? c.name_ja || c.name_zh : c.name_zh || c.name_ja;
        addPoi(
          `castle_${c.id}`,
          c.lat,
          c.lng,
          {
            title: `🏯 ${title}`,
            badge: isVisited ? tr(langCode, '✓ 已登城', '✓ 登城済', '✓ Visited') : `No.${c.castle_no || ''} ${tr(langCode, tier.zh, tier.ja, tier.en)}`,
            sub: c.prefecture || '',
            color: isVisited ? '#059669' : tier.color,
            radius: isVisited ? 7.5 : 6.5,
          },
          { ...c, category: 'checkin_castles', zh: c.name_zh, ja: c.name_ja, en: c.name_en, isVisited }
        );
      });
    }

    // Personal Visited Check-in Footprint
    if (overlays.checkin_visited && checkinVisits?.length) {
      const seen = new Set();
      checkinVisits.forEach((v) => {
        const uk = `${v.module}:${v.spotId}`;
        if (seen.has(uk)) return;
        seen.add(uk);
        const mod = CHECKIN_MODULE_BY_KEY[v.module] || { emoji: '📍', zh: v.module, ja: v.module, en: v.module };
        const title = langCode === 'en' ? v.spotNameEn || v.spotNameZh : langCode === 'ja' ? v.spotNameJa || v.spotNameZh : v.spotNameZh || v.spotNameJa;
        addPoi(
          `vis_${uk}`,
          v.lat,
          v.lng,
          {
            title: `${mod.emoji} ${title}`,
            badge: `✓ ${tr(langCode, mod.zh, mod.ja, mod.en)}`,
            sub: `${v.prefecture || ''}${v.visitedDate ? ` · ${v.visitedDate}` : ''}`,
            color: '#059669',
            radius: 7.5,
          },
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
            isVisited: true,
          }
        );
      });
    }

    // Live Earthquakes
    if (overlays.earthquakes && liveData?.quakes?.length) {
      liveData.quakes.forEach((q, idx) => {
        const sm = getShindoMeta(q.maxScale);
        addPoi(
          `eq_${q.id || idx}`,
          q.lat,
          q.lng,
          {
            title: `${q.place || 'Earthquake'} (M${q.magnitude ?? '?'})`,
            badge: `${tr(langCode, '震度', '震度', 'Shindo')} ${sm.label}`,
            sub: `${q.depth != null ? `${q.depth}km` : ''} · ${q.time || ''}`,
            color: sm.color || '#dc2626',
            radius: Math.max(6, Math.min(14, (Number(q.magnitude) || 3) * 2.1)),
          },
          { ...q, category: 'earthquakes', zh: q.place, ja: q.place, en: q.place }
        );
      });
    }

    // 117 Active Volcanoes
    if (overlays.volcanoes && liveData?.volcanoes?.length) {
      liveData.volcanoes.forEach((v, idx) => {
        const vs = getVolcanoLevelStyle(v.alertLevel || 1);
        addPoi(
          `vol_${v.code || idx}`,
          v.lat,
          v.lng,
          {
            title: `🌋 ${pickName(v, langCode)}`,
            badge: `Lv.${v.alertLevel || 1}`,
            sub: v.prefecture || '',
            color: vs.color || '#dc2626',
            radius: (v.alertLevel || 1) >= 2 ? 8 : 5.5,
          },
          { ...v, category: 'volcanoes' }
        );
      });
    }

    // Curated static & live POI collections
    const curatedSpecs = [
      { flag: 'airports', list: ALL_JP_AIRPORTS, color: '#0369a1', badge: '✈️', r: 6.5 },
      { flag: 'attractions', list: ALL_JP_ATTRACTIONS, color: '#2563eb', badge: '⛩️', r: 6 },
      { flag: 'onsen_ski', list: ALL_JP_ONSEN_SKI, color: '#db2777', badge: '♨️', r: 6 },
      { flag: 'mountains', list: ALL_JP_PARKS_MOUNTAINS, color: '#15803d', badge: '⛰️', r: 6 },
      { flag: 'events', list: ALL_JP_EVENTS, color: '#e11d48', badge: '🎆', r: 6 },
      { flag: 'gourmet_markets', list: JP_GOURMET_MARKETS_47, color: '#ea580c', badge: '🍣', r: 6 },
      { flag: 'shopping_districts', list: JP_SHOPPING_OUTLETS, color: '#db2777', badge: '🛍️', r: 6 },
      { flag: 'universities', list: JP_UNIVERSITIES_47, color: '#1e3a8a', badge: '🎓', r: 5.5 },
      { flag: 'hospitals', list: JP_DISASTER_HOSPITALS, color: '#dc2626', badge: '🏥', r: 5.5 },
      { flag: 'evacuation_shelters', list: JP_EVACUATION_HUBS_47, color: '#059669', badge: '🛟', r: 5.5 },
      { flag: 'nuclear', list: JP_NUCLEAR_PLANTS, color: '#eab308', badge: '☢️', r: 6.5 },
      { flag: 'sa_pa', list: JP_SA_PA, color: '#0d9488', badge: '🅿️', r: 5.5 },
      { flag: 'cruise_ports', list: JP_CRUISE_PORTS, color: '#0284c7', badge: '🚢', r: 6 },
      { flag: 'live_webcams', list: JP_LIVE_WEBCAMS, color: '#7c3aed', badge: '📷', r: 6 },
      { flag: 'marine_buoys', list: JP_MARINE_POINTS, color: '#0284c7', badge: '🌊', r: 5.5 },
    ];
    curatedSpecs.forEach((sp) => {
      if (!overlays[sp.flag] || !sp.list?.length) return;
      sp.list.forEach((item, idx) => {
        const lat = Number(item.lat);
        const lng = Number(item.lng);
        addPoi(
          `${sp.flag}_${item.id || item.code || idx}`,
          lat,
          lng,
          {
            title: pickName(item, langCode),
            badge: sp.badge,
            sub: item.iata || item.prefZh || item.pref || '',
            color: sp.color,
            radius: sp.r,
          },
          { ...item, category: sp.flag, lat, lng }
        );
      });
    });

    if (overlays.amedas && liveData?.amedas?.stations?.length) {
      liveData.amedas.stations.slice(0, 260).forEach((s, idx) => {
        addPoi(
          `am_${s.id || idx}`,
          s.lat,
          s.lng,
          {
            title: `${s.name || 'AMeDAS'} ${s.temp != null ? `${s.temp.toFixed(1)}°C` : ''}`,
            badge: '🌡️ AMeDAS',
            sub: s.rain1h > 0 ? `${s.rain1h} mm/h` : '',
            color: (s.temp ?? 15) >= 30 ? '#dc2626' : (s.temp ?? 15) <= 2 ? '#2563eb' : '#0284c7',
            radius: 5,
          },
          { ...s, category: 'amedas', zh: s.name, ja: s.name, en: s.name }
        );
      });
    }

    if (overlays.aqi_stations && liveData?.aqiByPref) {
      JP_PREFECTURES.forEach((p) => {
        const aq = liveData.aqiByPref[p.id];
        if (!aq) return;
        addPoi(
          `aqi_${p.id}`,
          p.lat,
          p.lng,
          {
            title: `${pickName(p, langCode)} AQI ${Math.round(aq.usAqi ?? 0)}`,
            badge: '🍃 AQI',
            sub: `PM2.5: ${aq.pm25 ?? '—'} µg/m³`,
            color: (aq.usAqi || 0) > 100 ? '#ea580c' : '#16a34a',
            radius: 6,
          },
          { ...p, ...aq, category: 'aqi_stations' }
        );
      });
    }

    if (overlays.live_news && cityLive?.liveNews?.length) {
      cityLive.liveNews.forEach((n, idx) => {
        if (!Number.isFinite(n.lat) || !Number.isFinite(n.lng)) return;
        addPoi(
          `news_${idx}`,
          n.lat,
          n.lng,
          {
            title: n.title || 'NHK News',
            badge: '📰 NHK',
            sub: n.pubDate || '',
            color: '#4f46e5',
            radius: 6.5,
          },
          { ...n, category: 'live_news', zh: n.title, ja: n.title, en: n.title }
        );
      });
    }

    if (userLocation && Number.isFinite(userLocation.lat) && Number.isFinite(userLocation.lng)) {
      addPoi(
        'user_loc',
        userLocation.lat,
        userLocation.lng,
        {
          title: userLocation.label || tr(langCode, '目前位置', '現在地', 'My Location'),
          badge: '📍 GPS',
          sub: `${userLocation.lat.toFixed(4)}, ${userLocation.lng.toFixed(4)}`,
          color: '#2563eb',
          radius: 8,
        },
        { ...userLocation, category: 'user_location' }
      );
    }

    upsertGeoJson(map, 'jp3d-pois', { type: 'FeatureCollection', features: poiFeatures });
    if (!map.getLayer('jp3d-pois-circle')) {
      map.addLayer({
        id: 'jp3d-pois-circle',
        type: 'circle',
        source: 'jp3d-pois',
        paint: {
          'circle-radius': ['get', 'radius'],
          'circle-color': ['get', 'color'],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
          'circle-opacity': 0.94,
        },
      });
    }
    if (!map.getLayer('jp3d-pois-label')) {
      map.addLayer({
        id: 'jp3d-pois-label',
        type: 'symbol',
        source: 'jp3d-pois',
        minzoom: 8.5,
        layout: {
          'text-field': ['get', 'title'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 10.5,
          'text-offset': [0, 1.2],
          'text-anchor': 'top',
          'text-max-width': 12,
        },
        paint: {
          'text-color': '#0f172a',
          'text-halo-color': '#ffffff',
          'text-halo-width': 1.4,
        },
      });
    }
  }, [
    styleTick,
    overlays,
    selectedShinkansen,
    checkinCatalog,
    checkinVisits,
    liveData,
    cityLive,
    userLocation,
    langCode,
  ]);

  // 9. Dense OSM Amenities with Native WebGL GPU Clustering (335,000+ POIs)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleTick === 0 || !styleReadyRef.current) return;

    AMENITY_3D_CONFIG.forEach((cfg) => {
      const srcId = `jp3d-am-${cfg.key}`;
      const clusterLyr = `${srcId}-clusters`;
      const countLyr = `${srcId}-count`;
      const pointLyr = `${srcId}-points`;
      const ds = amenityData?.[cfg.key];
      const active = Boolean(overlays[cfg.key] && ds?.s?.length);

      if (!active) {
        safeRemoveLayer(map, countLyr);
        safeRemoveLayer(map, clusterLyr);
        safeRemoveLayer(map, pointLyr);
        safeRemoveSource(map, srcId);
        return;
      }

      const badge = tr(langCode, cfg.zh, cfg.ja, cfg.en);
      const features = [];
      for (let i = 0; i < ds.s.length; i += 1) {
        const row = parseAmenityRow(cfg.key, ds.s[i], ds, i);
        if (!row || !Number.isFinite(row.lat) || !Number.isFinite(row.lng)) continue;
        features.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [row.lng, row.lat] },
          properties: {
            id: `${cfg.key}_${i}`,
            amKey: cfg.key,
            title: row.zh || row.ja || row.name || badge,
            brand: row.brand || '',
            badge,
            color: cfg.color,
          },
        });
      }

      upsertGeoJson(
        map,
        srcId,
        { type: 'FeatureCollection', features },
        { cluster: true, clusterMaxZoom: 13, clusterRadius: 48 }
      );

      if (!map.getLayer(clusterLyr)) {
        map.addLayer({
          id: clusterLyr,
          type: 'circle',
          source: srcId,
          filter: ['has', 'point_count'],
          paint: {
            'circle-color': cfg.color,
            'circle-radius': ['step', ['get', 'point_count'], 14, 50, 18, 500, 23],
            'circle-stroke-width': 2,
            'circle-stroke-color': '#ffffff',
            'circle-opacity': 0.88,
          },
        });
      }
      if (!map.getLayer(countLyr)) {
        map.addLayer({
          id: countLyr,
          type: 'symbol',
          source: srcId,
          filter: ['has', 'point_count'],
          layout: {
            'text-field': ['get', 'point_count_abbreviated'],
            'text-font': ['Noto Sans Bold'],
            'text-size': 11,
          },
          paint: { 'text-color': '#ffffff' },
        });
      }
      if (!map.getLayer(pointLyr)) {
        map.addLayer({
          id: pointLyr,
          type: 'circle',
          source: srcId,
          filter: ['!', ['has', 'point_count']],
          paint: {
            'circle-color': cfg.color,
            'circle-radius': 5.5,
            'circle-stroke-width': 1.5,
            'circle-stroke-color': '#ffffff',
          },
        });
      }
    });
  }, [styleTick, overlays, amenityData, langCode]);

  // 10. Live Animated Multi-Modal Vehicles in 3D (refreshes every 2.5s when overlays.live_trains is ON)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleTick === 0 || !styleReadyRef.current) return undefined;

    const clearLive = () => {
      safeRemoveLayer(map, 'jp3d-live-vehicles-label');
      safeRemoveLayer(map, 'jp3d-live-vehicles-circle');
      safeRemoveSource(map, 'jp3d-live-vehicles');
    };

    if (!overlays.live_trains) {
      clearLive();
      return undefined;
    }

    const updateVehicles = () => {
      const m = mapRef.current;
      if (!m || !styleReadyRef.current) return;
      const b = m.getBounds();
      const specs = buildLiveTransitSpecs({
        overlays,
        selectedShinkansen,
        selectedRailCats,
        railGeo,
        allRailwaysData,
        allStationsData,
        bounds: b
          ? { south: b.getSouth(), north: b.getNorth(), west: b.getWest(), east: b.getEast() }
          : null,
        zoom: m.getZoom() + 0.7,
        cityLive,
        transitLive,
      });

      let apiCount = 0;
      let estCount = 0;
      const nowMs = Date.now();
      const features = [];
      specs.forEach((s) => {
        if (s.isLiveApi) apiCount += 1;
        else estCount += 1;
        const snap = computeVehicleTelemetry(s, nowMs);
        if (!Number.isFinite(snap.lat) || !Number.isFinite(snap.lng)) return;
        const poiKey = `veh_${s.id}`;
        poiRegistryRef.current.set(poiKey, {
          ...s,
          ...snap,
          category: 'live_vehicle',
          zh: snap.lineName || s.lineName,
          ja: snap.lineName || s.lineName,
          en: snap.lineName || s.lineName,
        });
        features.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [snap.lng, snap.lat] },
          properties: {
            poiKey,
            title: `${snap.modeIcon || '🚆'} ${snap.badge || snap.lineName || ''}`,
            badge: snap.isLiveApi ? '📡 API LIVE' : '🕐 EST',
            sub: `${snap.lineName || ''}${snap.dirLabel ? ` · ${snap.dirLabel}` : ''} · ${Math.round(snap.speedKmh || 0)} km/h`,
            color: snap.color || '#0284c7',
          },
        });
      });

      setLiveSummary({ apiCount, estCount, jstTime: getJstNow().timeStr });
      upsertGeoJson(m, 'jp3d-live-vehicles', { type: 'FeatureCollection', features });
      if (!m.getLayer('jp3d-live-vehicles-circle')) {
        m.addLayer({
          id: 'jp3d-live-vehicles-circle',
          type: 'circle',
          source: 'jp3d-live-vehicles',
          paint: {
            'circle-radius': 7,
            'circle-color': ['get', 'color'],
            'circle-stroke-width': 2.2,
            'circle-stroke-color': '#ffffff',
          },
        });
      }
      if (!m.getLayer('jp3d-live-vehicles-label')) {
        m.addLayer({
          id: 'jp3d-live-vehicles-label',
          type: 'symbol',
          source: 'jp3d-live-vehicles',
          minzoom: 7.5,
          layout: {
            'text-field': ['get', 'title'],
            'text-font': ['Noto Sans Bold'],
            'text-size': 10.5,
            'text-offset': [0, -1.3],
          },
          paint: {
            'text-color': '#0f172a',
            'text-halo-color': '#ffffff',
            'text-halo-width': 1.6,
          },
        });
      }
    };

    updateVehicles();
    const tid = setInterval(updateVehicles, 2500);
    return () => clearInterval(tid);
  }, [
    styleTick,
    overlays,
    selectedShinkansen,
    selectedRailCats,
    railGeo,
    allRailwaysData,
    allStationsData,
    cityLive,
    transitLive,
  ]);

  // 11. FlyTo Target & 3D Landmark Camera Presets
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyTarget) return;
    if (Number.isFinite(flyTarget.lat) && Number.isFinite(flyTarget.lng)) {
      const targetZ = Math.max(3.5, Math.min(17.5, (flyTarget.zoom || 12) - 0.7));
      map.flyTo({
        center: [flyTarget.lng, flyTarget.lat],
        zoom: flyTarget.forceZoom ? targetZ : Math.max(map.getZoom(), targetZ),
        pitch: flyTarget.pitch ?? Math.max(48, map.getPitch()),
        bearing: flyTarget.bearing ?? map.getBearing(),
        duration: 1100,
        essential: true,
      });
    }
  }, [flyTarget]);

  const apply3DPreset = useCallback((preset) => {
    if (!preset) return;
    setOrbitOn(false);
    if (preset.terrain != null) setTerrainOn(preset.terrain);
    if (preset.buildings != null) setBuildingsOn(preset.buildings);
    mapRef.current?.flyTo({
      center: [preset.lng, preset.lat],
      zoom: preset.zoom,
      pitch: preset.pitch,
      bearing: preset.bearing,
      duration: 1350,
      essential: true,
    });
  }, []);

  useEffect(() => {
    if (!camera3DPreset || !mapRef.current) return;
    const tid = setTimeout(() => apply3DPreset(camera3DPreset), 80);
    return () => clearTimeout(tid);
  }, [camera3DPreset, styleTick, apply3DPreset]);

  const handleCycleTilt = () => {
    const map = mapRef.current;
    if (!map) return;
    const cur = map.getPitch();
    const next = cur < 22 ? 48 : cur < 58 ? 68 : 0;
    map.easeTo({ pitch: next, duration: 550 });
  };

  const handleResetNorth = () => {
    setOrbitOn(false);
    mapRef.current?.easeTo({ bearing: 0, duration: 500 });
  };

  const handleCycleExaggeration = () => {
    setExaggeration((e) => (e < 1.3 ? 1.6 : e < 2.0 ? 2.2 : 1.0));
  };

  const handleResetJapan = () => {
    setOrbitOn(false);
    mapRef.current?.flyTo({ center: [137.8, 36.4], zoom: 4.8, pitch: 42, bearing: 0, duration: 1000 });
  };

  const currentBasemapObj =
    BASEMAP_OPTIONS_ALL.find((b) => b.id === basemap) || BASEMAP_OPTIONS_ALL[0];
  const hoveredPrefObj = hoveredPref != null ? prefMap[hoveredPref] : null;
  const showLegendCard =
    activeMetric !== 'none' ||
    Boolean(overlays.rain_radar) ||
    Boolean(overlays.himawari) ||
    Boolean(overlays.hazard_flood) ||
    Boolean(overlays.hazard_tsunami) ||
    Boolean(overlays.hazard_landslide) ||
    Boolean(overlays.geology_map) ||
    Boolean(overlays.active_faults) ||
    Boolean(overlays.rail_construction) ||
    Boolean(overlays.rail_planned) ||
    Boolean(overlays.road_construction) ||
    Boolean(overlays.road_planned) ||
    Boolean(overlays.checkin_castles) ||
    Boolean(overlays.checkin_visited);

  if (!webglSupported || webglError) {
    return (
      <div className="map-stage map3d-webgl-fallback">
        <div className="map3d-fallback-card">
          <Box size={34} color="#4f46e5" />
          <h3>{tr(langCode, '此裝置瀏覽器暫不支援 WebGL 3D 地圖', 'このブラウザではWebGL 3D地図が利用できません', 'WebGL 3D Map Not Supported on This Browser')}</h3>
          <p>
            {tr(
              langCode,
              '請啟用瀏覽器硬體加速，或點擊下方按鈕無縫切回 2D Leaflet 高精度互動地圖。',
              'ハードウェアアクセラレーションを有効にするか、下のボタンから2D地図へ戻ってください。',
              'Enable hardware acceleration or switch seamlessly back to the 2D Leaflet interactive map.'
            )}
          </p>
          {webglError && <code className="map3d-err-code">{webglError}</code>}
          <button type="button" className="btn btn-primary" onClick={() => onSetMapMode?.('2d')}>
            {tr(langCode, '切回 2D 平面地圖', '2D平面地図に戻る', 'Switch to 2D Map')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="map-stage map3d-stage" data-testid="map-3d-canvas">
      <div ref={mapElRef} className="map3d-gl-container" />

      {/* Top-Left Contextual Pills */}
      <div className="map-toolbar-top">
        {desktopSidebarCollapsed && onExpandSidebar && (
          <button
            type="button"
            className="btn btn-sm hud-card map-expand-sidebar-btn"
            onClick={onExpandSidebar}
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
          >
            <Search size={13} color="#1d4ed8" />
            <span>{tr(langCode, '搜尋地點・車站・圖層…', '駅・場所・レイヤー検索…', 'Search stations, places…')}</span>
          </button>
        )}

        <div className="hud-card map3d-telemetry-pill">
          <span className="map3d-live-dot" />
          <strong>3D WebGL</strong>
          <span className="num">
            {cameraReadout.pitch}° · Z{cameraReadout.zoom}
          </span>
          {terrainOn && <span className="map3d-tag-chip">DEM {exaggeration.toFixed(1)}×</span>}
          {globeOn && <span className="map3d-tag-chip">GLOBE</span>}
        </div>

        {activeMetric !== 'none' && (
          <button type="button" className="btn btn-sm hud-card" onClick={onResetMetric}>
            <RotateCcw size={13} color="#475569" />
            <span>{tr(langCode, '清除 3D 柱狀熱圖', '3D色分け解除', 'Clear 3D Fill')}</span>
          </button>
        )}

        {activeRouteOverlay && (
          <button type="button" className="btn btn-sm hud-card btn-active" onClick={onClearRouteOverlay}>
            ✕ {tr(langCode, '清除車程', '経路クリア', 'Clear Route')}
          </button>
        )}

        {activeTrailOverlay && (
          <button type="button" className="btn btn-sm hud-card btn-active" onClick={onClearTrailOverlay}>
            ✕ {tr(langCode, '清除路線', '路線クリア', 'Clear Line')}
          </button>
        )}

        {(loadingAllRail || loadingFutureInfra) && (
          <div className="hud-card" style={{ padding: '4px 10px', fontSize: 11.2, color: '#059669', fontWeight: 700 }}>
            ⏳ {tr(langCode, '載入全國鐵路／建設圖層…', '全国鉄道・建設データ読込中…', 'Loading Rail / Infra…')}
          </div>
        )}

        {AMENITY_3D_CONFIG.some((c) => overlays[c.key] && loadingAmenities?.[c.key]) && (
          <div className="hud-card" style={{ padding: '4px 10px', fontSize: 11.2, color: '#d97706', fontWeight: 700 }}>
            ⏳ {tr(langCode, '載入生活設施圖層…', '生活施設データ読込中…', 'Loading OSM POIs…')}
          </div>
        )}

        {overlays.live_trains && (
          <div className="hud-card" style={{ padding: '4px 9px', fontSize: 10.8, fontWeight: 700, display: 'flex', gap: 6 }}>
            <span style={{ color: '#1d4ed8' }}>📡 {liveSummary.apiCount}</span>
            <span style={{ color: '#b45309' }}>🕐 {liveSummary.estCount}</span>
            {liveSummary.jstTime && <span className="num" style={{ color: '#64748b' }}>JST {liveSummary.jstTime}</span>}
          </div>
        )}
      </div>

      {/* Top-Right 2D/3D Mode Switch + Basemap + 3D Engine Controls */}
      <div className="map-right-controls">
        {/* 2D / 3D Segmented Mode Switcher */}
        {onSetMapMode && (
          <div className="hud-card map-mode-switch" role="group" aria-label={tr(langCode, '地圖 2D/3D 模式切換', '2D/3D地図切替', '2D/3D Map Mode')}>
            <button
              type="button"
              id="btn-map-mode-2d"
              className="map-mode-btn"
              onClick={() => onSetMapMode('2d')}
            >
              2D
            </button>
            <button
              type="button"
              id="btn-map-mode-3d"
              className="map-mode-btn active"
              onClick={() => onSetMapMode('3d')}
            >
              <Box size={12} /> 3D
            </button>
          </div>
        )}

        {/* Basemap Switcher */}
        {setBasemap && (
          <div className="map-basemap-switcher" ref={basemapMenuRef}>
            <button
              type="button"
              id="btn-map-basemap-toggle"
              className="btn btn-sm hud-card map-basemap-btn"
              onClick={() => setBasemapMenuOpen((v) => !v)}
            >
              <Layers size={13} color="#1d4ed8" />
              <span className="map-basemap-label">{tr(langCode, currentBasemapObj.zh, currentBasemapObj.ja, currentBasemapObj.en)}</span>
              <ChevronDown size={12} />
            </button>
            {basemapMenuOpen && (
              <div className="hud-card map-basemap-menu" role="menu">
                {BASEMAP_OPTIONS_ALL.map((b) => (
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

        {/* Collapsible 3D Visualization Controls Dock */}
        <div className="hud-card map3d-controls-dock">
          <button
            type="button"
            className="map3d-dock-hdr"
            onClick={() => setControlsCollapsed((v) => !v)}
            aria-expanded={!controlsCollapsed}
          >
            <SlidersHorizontal size={12} color="#4f46e5" />
            <span>{tr(langCode, '3D 控制台', '3D設定', '3D Controls')}</span>
            {controlsCollapsed ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
          </button>

          {!controlsCollapsed && (
            <div className="map3d-dock-body">
              <button
                type="button"
                id="btn-3d-terrain"
                className={`map3d-ctrl-btn ${terrainOn ? 'active' : ''}`}
                onClick={() => setTerrainOn((v) => !v)}
                title={tr(langCode, '開關 3D 地形 DEM 高程 (AWS Terrarium)', '3D地形DEMのON/OFF', 'Toggle 3D Terrain DEM')}
              >
                <Mountain size={13} />
                <span>{tr(langCode, '3D 地形', '3D地形', 'Terrain')}</span>
              </button>

              {terrainOn && (
                <button
                  type="button"
                  id="btn-3d-exag"
                  className="map3d-ctrl-btn subtle"
                  onClick={handleCycleExaggeration}
                  title={tr(langCode, '切換地形起伏倍率 (1.0× / 1.6× / 2.2×)', '地形強調倍率を切替', 'Cycle Terrain Exaggeration')}
                >
                  <span className="num">{exaggeration.toFixed(1)}×</span>
                  <span>{tr(langCode, '起伏倍率', '強調倍率', 'Scale')}</span>
                </button>
              )}

              <button
                type="button"
                id="btn-3d-buildings"
                className={`map3d-ctrl-btn ${buildingsOn ? 'active' : ''}`}
                onClick={() => setBuildingsOn((v) => !v)}
                title={tr(langCode, '開關 3D 立體建築群 (OpenFreeMap)', '3D建物のON/OFF', 'Toggle 3D Buildings')}
              >
                <Building2 size={13} />
                <span>{tr(langCode, '3D 建築', '3D建物', 'Buildings')}</span>
              </button>

              <button
                type="button"
                id="btn-3d-globe"
                className={`map3d-ctrl-btn ${globeOn ? 'active' : ''}`}
                onClick={() => setGlobeOn((v) => !v)}
                title={tr(langCode, '切換 3D 地球儀投影 / 平面投影', '3D地球儀 / 平面投影切替', 'Toggle 3D Globe / Mercator')}
              >
                <Globe size={13} />
                <span>{globeOn ? tr(langCode, '球體模式', '地球儀', 'Globe') : tr(langCode, '平面投影', '平面投影', 'Flat')}</span>
              </button>

              <button
                type="button"
                id="btn-3d-tilt"
                className="map3d-ctrl-btn"
                onClick={handleCycleTilt}
                title={tr(langCode, '切換視角傾角 (0° / 48° / 68°)', 'チルト角切替 (0°/48°/68°)', 'Cycle Pitch Angle')}
              >
                <span className="num">{cameraReadout.pitch}°</span>
                <span>{tr(langCode, '視角傾角', '傾き', 'Pitch')}</span>
              </button>

              <button
                type="button"
                id="btn-3d-orbit"
                className={`map3d-ctrl-btn ${orbitOn ? 'active' : ''}`}
                onClick={() => setOrbitOn((v) => !v)}
                title={tr(langCode, '360° 環繞自動旋轉', '360° 自動旋回', 'Toggle Auto-Orbit')}
              >
                <RotateCw size={13} />
                <span>{tr(langCode, '環繞旋轉', '自動旋回', 'Orbit')}</span>
              </button>

              <button
                type="button"
                id="btn-3d-north"
                className="map3d-ctrl-btn"
                onClick={handleResetNorth}
                title={tr(langCode, '重設指北方向 (0°)', '北向きにリセット', 'Reset North')}
              >
                <Compass size={13} />
                <span>{tr(langCode, '指北', '北向き', 'North')}</span>
              </button>
            </div>
          )}
        </div>

        {/* Utility FABs (Locate, Journey, Full Japan) */}
        <div className="map-fab-stack">
          <button type="button" className="map-fab-btn" onClick={onLocateMe} title={tr(langCode, '定位', '現在地', 'Locate')}>
            <Crosshair size={15} color="#1d4ed8" />
            <span className="map-fab-label">{tr(langCode, '定位', '現在地', 'Locate')}</span>
          </button>
          <button type="button" className="map-fab-btn" onClick={onOpenJourneyPlanner} title={tr(langCode, '乘換', '乗換', 'Route')}>
            <Compass size={15} color="#059669" />
            <span className="map-fab-label">{tr(langCode, '乘換', '乗換', 'Route')}</span>
          </button>
          <button type="button" className="map-fab-btn" onClick={handleResetJapan} title={tr(langCode, '全圖', '全体', 'Japan')}>
            <Maximize2 size={15} color="#0f172a" />
            <span className="map-fab-label">{tr(langCode, '全圖', '全体', 'Japan')}</span>
          </button>
        </div>
      </div>

      {/* Hovered Prefecture Metric Pill */}
      {hoveredPrefObj && metricDef && (
        <div className="hud-card map3d-hover-pill">
          <strong>{pickName(hoveredPrefObj, langCode)}</strong>
          <span>
            {tr(langCode, metricDef.label_zh, metricDef.label_ja, metricDef.label_en)}:{' '}
            <b className="num">
              {hoveredPrefObj[activeMetric] != null ? metricDef.format(hoveredPrefObj[activeMetric], langCode) : '—'}
            </b>
          </span>
        </div>
      )}

      {/* Bottom 3D Landmark Camera Presets Bar */}
      <div className="map3d-presets-bar" role="region" aria-label={tr(langCode, '3D 實景快速視角', '3D名所クイック視点', '3D Landmark Camera Presets')}>
        {MAP_3D_PRESETS.map((pr) => (
          <button
            key={pr.id}
            type="button"
            id={`btn-3d-preset-${pr.id}`}
            className="map3d-preset-chip"
            onClick={() => apply3DPreset(pr)}
            title={tr(langCode, pr.descZh, pr.descJa, pr.descEn)}
          >
            <span>{pr.emoji}</span>
            <span>{tr(langCode, pr.zh, pr.ja, pr.en)}</span>
          </button>
        ))}
      </div>

      {/* Compact Legend Card when 3D Metric or Hazard/Checkin Active */}
      {showLegendCard && (
        <div className="hud-card map3d-legend-card">
          <div
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, cursor: 'pointer' }}
            onClick={() => setLegendCollapsed((v) => !v)}
          >
            <strong style={{ fontSize: 11.2 }}>
              {metricDef
                ? `📊 ${tr(langCode, metricDef.label_zh, metricDef.label_ja, metricDef.label_en)} (3D)`
                : tr(langCode, '3D 圖層圖例', '3Dレイヤー凡例', '3D Layer Legend')}
            </strong>
            {legendCollapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </div>
          {!legendCollapsed && (
            <div style={{ marginTop: 6, fontSize: 10.6, color: '#475569', display: 'flex', flexDirection: 'column', gap: 4 }}>
              {metricDef && (
                <div>
                  <div
                    style={{
                      height: 8,
                      borderRadius: 99,
                      background: `linear-gradient(90deg, ${metricDef.palette.join(', ')})`,
                    }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 2 }} className="num">
                    <span>{metricDef.format(minVal, langCode)}</span>
                    <span>{metricDef.format(maxVal, langCode)}</span>
                  </div>
                </div>
              )}
              {(overlays.checkin_castles || overlays.checkin_visited) && (
                <div>🏯 {tr(langCode, '100名城(5級天守色) · 綠點=已打卡', '100名城(天守分類色) · 緑=訪問済', '100 Castles (5-tier) · Green=Visited')}</div>
              )}
              {(overlays.hazard_flood || overlays.hazard_tsunami || overlays.hazard_landslide) && (
                <div>⚠️ {tr(langCode, '國交省/GSI 災害圖層立體貼覆中', '国交省/GSI ハザード立体貼付中', 'MLIT/GSI Hazards draped on 3D DEM')}</div>
              )}
              {(overlays.rail_construction || overlays.rail_planned || overlays.road_construction || overlays.road_planned) && (
                <div>🚧 {tr(langCode, '淺灰虛線：興建／規劃中鐵道與道路', '薄灰破線：建設・計画中の鉄道・道路', 'Light gray dashed: Future Rail & Road')}</div>
              )}
              <div style={{ fontSize: 9.8, color: '#64748b' }}>
                {tr(langCode, '右鍵拖曳或雙指扭轉可 360° 旋轉傾斜視角', '右ドラッグ／2本指操作で360°回転・傾斜', 'Right-drag or 2-finger rotate/tilt freely')}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
