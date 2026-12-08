import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Activity,
  CloudRain,
  Compass,
  Crosshair,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  TrainFront,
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
import { buildVectorPinHtml } from '../utils/mapPinIcons';
import {
  METRIC_BY_KEY,
  METRICS,
  getColorForValue,
  getShindoMeta,
  getVolcanoLevelStyle,
  haversineKm,
} from '../utils/metrics';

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

export default function JPMapCanvas({
  lang,
  basemap,
  activeMetric,
  setActiveMetric,
  prefectures,
  prefGeoJson,
  selectedPrefId,
  onSelectPrefecture,
  overlays,
  setOverlays,
  selectedShinkansen,
  liveData,
  cityLive,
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
}) {
  const isZh = lang === 'zh';
  const mapElRef = useRef(null);
  const mapRef = useRef(null);
  const tileRef = useRef(null);
  const radarTileRef = useRef(null);
  const himawariTileRef = useRef(null);
  const hazardFloodRef = useRef(null);
  const hazardTsunamiRef = useRef(null);
  const hazardLandslideRef = useRef(null);
  const prefLayerRef = useRef(null);
  const layersRef = useRef({});
  const routeLayerRef = useRef(null);
  const trailOverlayRef = useRef(null);
  const userLayerRef = useRef(null);
  const measureLayerRef = useRef(null);

  const isZhRef = useRef(isZh);
  const onExpandPoiRef = useRef(onExpandPoi);
  const onSelectPrefRef = useRef(onSelectPrefecture);
  const measureModeRef = useRef(measureMode);
  useEffect(() => {
    isZhRef.current = isZh;
    onExpandPoiRef.current = onExpandPoi;
    onSelectPrefRef.current = onSelectPrefecture;
    measureModeRef.current = measureMode;
  }, [isZh, onExpandPoi, onSelectPrefecture, measureMode]);

  const [hoveredPref, setHoveredPref] = useState(null);
  const [radarFrameIdx, setRadarFrameIdx] = useState(0);
  const [radarPlaying, setRadarPlaying] = useState(false);
  const [trainTick, setTrainTick] = useState(0);
  const [measurePts, setMeasurePts] = useState([]);
  const [fallbackBasemap, setFallbackBasemap] = useState(null);
  const tileFallbackActive = fallbackBasemap === basemap;

  const metricDef = METRIC_BY_KEY[activeMetric] || null;
  const { minVal, maxVal } = useMemo(() => {
    if (!metricDef) return { minVal: 0, maxVal: 1 };
    const vals = prefectures.map((p) => p[activeMetric]).filter((v) => v != null && Number.isFinite(v));
    if (!vals.length) return { minVal: 0, maxVal: 1 };
    return { minVal: Math.min(...vals), maxVal: Math.max(...vals) };
  }, [prefectures, activeMetric, metricDef]);

  const prefMap = useMemo(() => Object.fromEntries(prefectures.map((p) => [p.id, p])), [prefectures]);

  const radarFrames = useMemo(() => {
    const nowFrame = cityLive?.radarTimes?.[0] ? [{ ...cityLive.radarTimes[0], label: isZh ? '實況' : 'Now' }] : [];
    const fc = (liveData?.radarForecastTimes || cityLive?.radarForecastTimes || []).slice(0, 12).map((f, idx) => ({
      ...f,
      label: `+${(idx + 1) * 5}m`,
    }));
    const combined = [...nowFrame, ...fc];
    return combined.length ? combined : [];
  }, [cityLive, liveData, isZh]);

  // Radar forecast animation timer
  useEffect(() => {
    if (!overlays.rain_radar || !radarPlaying || radarFrames.length < 2) return undefined;
    const tid = setInterval(() => {
      setRadarFrameIdx((i) => (i + 1) % radarFrames.length);
    }, 900);
    return () => clearInterval(tid);
  }, [overlays.rain_radar, radarPlaying, radarFrames.length]);

  // Live animated Shinkansen train timer (updates every 5s when layer active)
  useEffect(() => {
    if (!overlays.live_trains) return undefined;
    const tid = setInterval(() => {
      setTrainTick((t) => t + 1);
    }, 5000);
    return () => clearInterval(tid);
  }, [overlays.live_trains]);

  // 1. Initialize Leaflet Map + Custom Panes + Universal 2-Stage Popup Hook + Measure Click
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const map = L.map(mapElRef.current, {
      center: [36.4, 137.8],
      zoom: 5.5,
      minZoom: 4,
      maxZoom: 18,
      zoomControl: false,
      preferCanvas: true,
    });

    const panes = [
      ['prefPane', 380, 'auto'],
      ['himawariPane', 398, 'none'],
      ['radarPane', 405, 'none'],
      ['hazardPane', 412, 'none'],
      ['expresswayPane', 435, 'auto'],
      ['railTrackPane', 450, 'auto'],
      ['poiPane', 460, 'auto'],
      ['poiBadgePane', 470, 'auto'],
      ['railStationPane', 485, 'auto'],
    ];
    panes.forEach(([name, zIndex, pe]) => {
      const p = map.createPane(name);
      p.style.zIndex = String(zIndex);
      p.style.pointerEvents = pe;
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
      btn.textContent = isZhRef.current ? '詳情 ›' : 'Details ›';
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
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
      const contentEl = ev.popup?.getElement?.()?.querySelector('.leaflet-popup-content');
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
      }
    };

    map.on('popupopen', onPopupOpen);
    map.on('popupclose', onPopupClose);
    map.on('click', onMapClick);

    const keys = [
      'earthquakes', 'volcanoes', 'jma_warnings', 'nuclear', 'hospitals', 'evacuation_shelters', 'power_grid',
      'amedas', 'aqi_stations', 'marine_buoys',
      'shinkansen', 'live_trains', 'urban_rail', 'limited_express', 'rail_alerts',
      'expressways', 'sa_pa', 'airports', 'ferries', 'cruise_ports', 'ev_energy',
      'live_news', 'live_webcams', 'universities', 'shopping_districts', 'gourmet_markets',
      'attractions', 'onsen_ski', 'mountains', 'events', 'outdoor_trails', 'sakura_koyo',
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
    const syncHazard = (ref, active, tilePath, attr) => {
      if (ref.current) {
        map.removeLayer(ref.current);
        ref.current = null;
      }
      if (!active) return;
      ref.current = L.tileLayer(`https://disaportaldata.gsi.go.jp/raster/${tilePath}/{z}/{x}/{y}.png`, {
        pane: 'hazardPane',
        opacity: 0.65,
        maxNativeZoom: 17,
        maxZoom: 18,
        attribution: attr,
      }).addTo(map);
    };
    syncHazard(hazardFloodRef, overlays.hazard_flood, '01_flood_l2_shinsuishin_data', '© MLIT/GSI Flood Hazard');
    syncHazard(hazardTsunamiRef, overlays.hazard_tsunami, '04_tsunami_newlegend_data', '© MLIT/GSI Tsunami Hazard');
    syncHazard(hazardLandslideRef, overlays.hazard_landslide, '05_kyukeishakeikaikuiki', '© MLIT/GSI Landslide Hazard');
  }, [overlays.hazard_flood, overlays.hazard_tsunami, overlays.hazard_landslide]);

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
          if (!measureModeRef.current) onSelectPrefRef.current?.(pid);
        });
      },
    }).addTo(map);

    prefLayerRef.current = layer;
  }, [prefGeoJson, activeMetric, metricDef, prefMap, minVal, maxVal, selectedPrefId]);

  // 5. Shinkansen 10 Lines + 108 Stations
  useEffect(() => {
    const grp = layersRef.current.shinkansen;
    if (!grp) return;
    grp.clearLayers();
    if (!overlays.shinkansen) return;

    const activeSet = new Set(selectedShinkansen || []);
    const activeLines = ALL_SHINKANSEN_LINES.filter((l) => activeSet.has(l.code));
    const shownStations = new Set();

    activeLines.forEach((line) => {
      const coords = line.stationIds.map((id) => SHINKANSEN_STATIONS[id]).filter(Boolean).map((s) => [s.lat, s.lng]);
      if (coords.length < 2) return;
      L.polyline(coords, { pane: 'railTrackPane', color: '#ffffff', weight: 6.5, opacity: 0.9 }).addTo(grp);
      L.polyline(coords, { pane: 'railTrackPane', color: line.color, weight: 3.6, opacity: 0.95 })
        .bindTooltip(`${line.zh} (${line.operator})`, { sticky: true })
        .addTo(grp);
      line.stationIds.forEach((sid) => shownStations.add(sid));
    });

    shownStations.forEach((sid) => {
      const st = SHINKANSEN_STATIONS[sid];
      if (!st) return;
      const primaryColor = SHINKANSEN_LINE_BY_CODE[st.lines[0]]?.color || '#0066cc';
      const marker = L.circleMarker([st.lat, st.lng], {
        pane: 'railStationPane',
        radius: st.major ? 6 : 4,
        color: '#ffffff',
        weight: 2,
        fillColor: primaryColor,
        fillOpacity: 1,
      });

      const linePills = st.lines
        .map((c) => {
          const lm = SHINKANSEN_LINE_BY_CODE[c];
          return lm
            ? `<span style="background:${lm.color};color:#fff;font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;">${lm.zh.replace('新幹線', '')}</span>`
            : '';
        })
        .join(' ');

      marker.bindPopup(
        `<div style="min-width:190px;font-family:Inter,'Noto Sans TC',sans-serif;">
          <div style="font-size:14px;font-weight:800;color:#0f172a;">🚄 ${st.zh}駅 <span style="font-size:11px;font-weight:500;color:#64748b;">${st.en}</span></div>
          <div style="display:flex;flex-wrap:wrap;gap:3px;margin:5px 0;">${linePills}</div>
          <div style="font-size:11px;color:#475569;">${st.xfer || (isZh ? '新幹線停靠站' : 'Shinkansen Station')}</div>
        </div>`
      );
      marker.on('click', () => onSelectShinkansenStation?.(st.id, false));
      marker.addTo(grp);
    });
  }, [overlays.shinkansen, selectedShinkansen, isZh, onSelectShinkansenStation]);

  // 5b. Live Animated Moving Shinkansen Trains (real-time timetable simulation along all 10 lines)
  useEffect(() => {
    const grp = layersRef.current.live_trains;
    if (!grp) return;
    grp.clearLayers();
    if (!overlays.live_trains) return;

    const nowSec = Date.now() / 1000 + trainTick * 0.01;
    const activeSet = new Set(selectedShinkansen || []);
    ALL_SHINKANSEN_LINES.filter((l) => activeSet.has(l.code)).forEach((line, lIdx) => {
      const sts = line.stationIds.map((id) => SHINKANSEN_STATIONS[id]).filter(Boolean);
      if (sts.length < 2) return;
      const trainCount = line.stationIds.length > 14 ? 4 : 2;
      const serviceName = line.trains.split(' ')[0];
      for (let t = 0; t < trainCount; t++) {
        const dir = t % 2 === 0 ? 1 : -1;
        const speedCycle = 180; // full line cycle sec for clear visual movement
        let prog = (((nowSec / speedCycle) + t / trainCount + lIdx * 0.13) % 1);
        if (dir < 0) prog = 1 - prog;
        const fIdx = prog * (sts.length - 1);
        const i0 = Math.min(sts.length - 2, Math.floor(fIdx));
        const frac = fIdx - i0;
        const lat = sts[i0].lat + (sts[i0 + 1].lat - sts[i0].lat) * frac;
        const lng = sts[i0].lng + (sts[i0 + 1].lng - sts[i0].lng) * frac;
        const targetSt = dir > 0 ? sts[sts.length - 1] : sts[0];

        const m = L.marker([lat, lng], {
          pane: 'railStationPane',
          icon: L.divIcon({
            className: '',
            iconSize: [74, 22],
            iconAnchor: [37, 11],
            html: buildVectorPinHtml({
              type: 'train_live',
              bg: line.color,
              size: 20,
              label: `${serviceName}${t + 1}`,
            }),
          }),
        });
        m.bindPopup(
          `<div style="min-width:190px;font-family:Inter,'Noto Sans TC',sans-serif;">
            <div style="font-size:13.5px;font-weight:800;color:${line.color};">${line.zh} · ${serviceName}</div>
            <div style="font-size:11.5px;color:#0f172a;margin-top:3px;">${isZh ? `往 ${targetSt.zh} 方向行駛中` : `Bound for ${targetSt.en}`}</div>
            <div style="font-size:11px;color:#475569;margin-top:2px;">最高營運時速 ${line.maxSpeedKmh} km/h · ${sts[i0].zh} ↔ ${sts[i0 + 1].zh}</div>
          </div>`
        );
        m.on('click', () => onSelectShinkansenStation?.(sts[i0].id, false));
        m.addTo(grp);
      }
    });
  }, [overlays.live_trains, selectedShinkansen, trainTick, isZh, onSelectShinkansenStation]);

  // 6. Urban Rail & JR Limited Express Corridors
  useEffect(() => {
    const grpU = layersRef.current.urban_rail;
    if (grpU) {
      grpU.clearLayers();
      if (overlays.urban_rail) {
        URBAN_RAIL_LINES.forEach((line) => {
          L.polyline(line.coords, { pane: 'railTrackPane', color: '#ffffff', weight: 5, opacity: 0.85 }).addTo(grpU);
          L.polyline(line.coords, { pane: 'railTrackPane', color: line.color, weight: 2.8, dashArray: '6 4', opacity: 0.95 })
            .bindTooltip(isZh ? line.zh : line.en, { sticky: true })
            .addTo(grpU);
        });
      }
    }
    const grpL = layersRef.current.limited_express;
    if (grpL) {
      grpL.clearLayers();
      if (overlays.limited_express) {
        JP_LIMITED_EXPRESS.forEach((line) => {
          const mid = line.coords[Math.floor(line.coords.length / 2)];
          const poiObj = { ...line, category: 'limited_express', lat: mid[0], lng: mid[1] };
          L.polyline(line.coords, { pane: 'railTrackPane', color: '#ffffff', weight: 5, opacity: 0.85 }).addTo(grpL);
          const pl = L.polyline(line.coords, { pane: 'railTrackPane', color: line.color, weight: 3, dashArray: '8 4', opacity: 0.95 });
          pl.bindPopup(`<div style="min-width:190px;font-family:Inter,'Noto Sans TC',sans-serif;"><strong>${isZh ? line.zh : line.en}</strong></div>`);
          pl.on('click', () => onSelectPoi(poiObj, false));
          pl.addTo(grpL);
        });
      }
    }
  }, [overlays.urban_rail, overlays.limited_express, isZh, onSelectPoi]);

  // 7. Expressways, Bridges & Tunnels (55 Corridors, Google-Maps-Style 4-State Polylines, NO Halos)
  useEffect(() => {
    const grp = layersRef.current.expressways;
    if (!grp) return;
    grp.clearLayers();
    if (!overlays.expressways) return;

    ALL_JP_EXPRESSWAYS.forEach((corridor) => {
      const live = evaluateExpresswayLive(corridor, liveData?.warningsByPref, liveData?.quakes, cityLive?.liveNews);
      const isMinor = corridor.cat === 'bridge' || corridor.cat === 'tunnel';
      L.polyline(corridor.coords, { pane: 'expresswayPane', color: '#ffffff', weight: isMinor ? 7.5 : 6, opacity: 0.9 }).addTo(grp);

      const line = L.polyline(corridor.coords, { pane: 'expresswayPane', color: live.color, weight: isMinor ? 4.5 : 3.6, opacity: 0.95 });
      const poiObj = { ...corridor, category: 'expressways', live };
      line.bindPopup(
        `<div style="min-width:205px;font-family:Inter,'Noto Sans TC',sans-serif;">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
            <span style="background:#0f172a;color:#fff;font-size:10.5px;font-weight:800;padding:1px 6px;border-radius:4px;">${corridor.routeCode}</span>
            <span style="background:${live.bg};color:${live.color};font-size:10.5px;font-weight:800;padding:1px 7px;border-radius:999px;">${isZh ? live.zh : live.en}</span>
          </div>
          <div style="font-size:13.5px;font-weight:800;color:#0f172a;">${isZh ? corridor.zh : corridor.en}</div>
          <div style="font-size:11.5px;color:#475569;margin-top:2px;">${isZh ? corridor.connectsZh : corridor.connectsEn}</div>
          <div style="font-size:11px;color:#334155;margin-top:4px;">${corridor.lengthKm} km · ETC ¥${corridor.tollEtcJpy?.toLocaleString() || 0}</div>
        </div>`
      );
      line.on('click', () => onSelectPoi(poiObj, false));
      line.addTo(grp);

      const iconType = corridor.cat === 'bridge' ? 'bridge' : corridor.cat === 'tunnel' ? 'tunnel' : 'expressway';
      const badge = L.marker([corridor.lat, corridor.lng], {
        pane: 'poiBadgePane',
        icon: L.divIcon({
          className: '',
          iconSize: [24, 24],
          iconAnchor: [12, 12],
          html: buildVectorPinHtml({ type: iconType, bg: live.color, size: 22, pulse: live.flowKey === 'incident' }),
        }),
      });
      badge.bindPopup(line.getPopup());
      badge.on('click', () => onSelectPoi(poiObj, false));
      badge.addTo(grp);
    });
  }, [overlays.expressways, liveData, cityLive, isZh, onSelectPoi]);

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
        icon: L.divIcon({
          className: '',
          iconSize: [sz, sz],
          iconAnchor: [sz / 2, sz / 2],
          html: buildVectorPinHtml({
            type: 'quake',
            bg: sm.bg,
            size: sz,
            pulse: idx === 0 || q.maxScale >= 40,
            label: idx < 5 ? `${sm.label} M${q.magnitude?.toFixed(1)}` : '',
          }),
        }),
      });
      m.bindPopup(
        `<div style="min-width:200px;font-family:Inter,'Noto Sans TC',sans-serif;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <span style="background:${sm.bg};color:${sm.color};font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:999px;">${isZh ? sm.zh : sm.en}</span>
            <span style="font-size:10.5px;color:#64748b;">${q.time}</span>
          </div>
          <div style="font-size:13.5px;font-weight:800;color:#0f172a;">${q.hypocenter} · M${q.magnitude?.toFixed(1)}</div>
          <div style="font-size:11px;color:#475569;margin-top:2px;">深度 ${q.depthKm} km · 海嘯: ${q.tsunami === 'None' ? '無' : q.tsunami}</div>
        </div>`
      );
      m.on('click', () => onSelectPoi(poiObj, false));
      m.addTo(grp);
    });
  }, [overlays.earthquakes, liveData?.quakes, isZh, onSelectPoi]);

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
        icon: L.divIcon({
          className: '',
          iconSize: [sz, sz],
          iconAnchor: [sz / 2, sz / 2],
          html: buildVectorPinHtml({
            type: 'volcano',
            bg: vs.bg,
            size: sz,
            pulse: v.alertLevel >= 3,
            label: v.alertLevel >= 2 ? `${v.zh} Lv${v.alertLevel}` : '',
          }),
        }),
      });
      m.bindPopup(
        `<div style="min-width:190px;font-family:Inter,'Noto Sans TC',sans-serif;">
          <span style="background:${vs.bg};color:${vs.color};font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:999px;">${isZh ? vs.zh : vs.en}</span>
          <div style="font-size:14px;font-weight:800;color:#0f172a;margin-top:4px;">${v.zh} <span style="font-size:11px;font-weight:500;color:#64748b;">${v.en}</span></div>
          <div style="font-size:11.5px;color:#475569;margin-top:2px;">${v.statusName} (${v.condition})</div>
        </div>`
      );
      m.on('click', () => onSelectPoi(poiObj, false));
      m.addTo(grp);
    });
  }, [overlays.volcanoes, liveData?.volcanoes, isZh, onSelectPoi]);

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
      const poiObj = { id: `jma_w_${pref.id}`, category: 'jma_warnings', prefId: pref.id, zh: `${pref.name_zh} 氣象警報`, en: `${pref.name_en} JMA Warnings`, lat: pref.lat, lng: pref.lng, noteZh: labels };
      const m = L.marker([pref.lat, pref.lng], {
        pane: 'poiBadgePane',
        icon: L.divIcon({
          className: '',
          iconSize: [26, 26],
          iconAnchor: [13, 13],
          html: buildVectorPinHtml({
            type: 'warning',
            bg,
            size: 24,
            pulse: w.maxSev >= 3,
            label: `${pref.name_zh.replace(/[都府県縣]$/, '')} ${w.special[0]?.label || w.warnings[0]?.label || ''}`,
          }),
        }),
      });
      m.bindPopup(`<div style="min-width:190px;font-family:Inter,'Noto Sans TC',sans-serif;"><strong>${pref.name_zh} JMA 氣象警報</strong><div style="font-size:11.5px;color:#dc2626;font-weight:700;margin-top:4px;">${labels}</div></div>`);
      m.on('click', () => onSelectPoi(poiObj, false));
      m.addTo(grp);
    });
  }, [overlays.jma_warnings, liveData?.warningsByPref, onSelectPoi]);

  // 11. AMeDAS Live Weather Stations (250+ nationwide)
  useEffect(() => {
    const grp = layersRef.current.amedas;
    if (!grp) return;
    grp.clearLayers();
    if (!overlays.amedas) return;

    (liveData?.amedas?.mapStations || []).forEach((st) => {
      const poiObj = { ...st, category: 'amedas', zh: `${st.kjName} AMeDAS` };
      const tColor = st.temp == null ? '#64748b' : st.temp >= 28 ? '#dc2626' : st.temp >= 18 ? '#ea580c' : st.temp >= 5 ? '#0284c7' : '#2563eb';
      const lbl = st.temp != null ? `${st.temp.toFixed(1)}°` : '—';
      const m = L.marker([st.lat, st.lng], {
        pane: 'poiPane',
        icon: L.divIcon({
          className: '',
          iconSize: [44, 22],
          iconAnchor: [22, 11],
          html: buildVectorPinHtml({ type: 'temp', bg: tColor, size: 22, label: lbl }),
        }),
      });
      m.bindPopup(
        `<div style="min-width:185px;font-family:Inter,'Noto Sans TC',sans-serif;">
          <div style="font-size:13.5px;font-weight:800;color:#0f172a;">${st.kjName} <span style="font-size:11px;color:#64748b;">${st.enName}</span></div>
          <div style="font-size:12px;color:#334155;margin-top:4px;">氣溫 <strong>${st.temp != null ? `${st.temp.toFixed(1)}°C` : '—'}</strong> · 1h雨 ${st.rain1h ?? 0}mm · 風 ${st.wind ?? '—'}m/s</div>
        </div>`
      );
      m.on('click', () => onSelectPoi(poiObj, false));
      m.addTo(grp);
    });
  }, [overlays.amedas, liveData?.amedas, onSelectPoi]);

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

    const simpleLayers = [
      { key: 'nuclear', data: JP_NUCLEAR_PLANTS, type: 'nuclear', getBg: (x) => (x.status === 'operating' ? '#0d9488' : x.status === 'decommissioning' ? '#dc2626' : '#ca8a04'), sub: (x) => `${x.operator} · ${x.units}機組 · ${x.ambientUSv} μSv/h` },
      { key: 'hospitals', data: JP_DISASTER_HOSPITALS, type: 'hospital', getBg: () => '#b91c1c', sub: (x) => `DMAT 基幹災害醫院 · ${x.beds} 病床` },
      { key: 'evacuation_shelters', data: JP_EVACUATION_HUBS_47, type: 'shelter', getBg: () => '#dc2626', sub: (x) => (isZh ? x.noteZh : x.noteEn) },
      { key: 'power_grid', data: JP_POWER_GRIDS, type: 'power', getBg: (x) => (x.freq === '50 Hz' ? '#0b5cab' : '#ea580c'), getLabel: (x) => x.freq, sub: (x) => `${x.capGw} GW · ${isZh ? x.noteZh : x.noteEn}` },
      { key: 'aqi_stations', data: aqiStations, type: 'wind', getBg: (x) => ((x.usAqi || 0) > 100 ? '#ea580c' : '#16a34a'), getLabel: (x) => (x.usAqi != null ? `AQI ${Math.round(x.usAqi)}` : 'AQI'), sub: (x) => `PM2.5: ${x.pm25 ?? '—'} µg/m³ · UV: ${x.uvIndex ?? '—'}` },
      { key: 'marine_buoys', data: marineData, type: 'wave', getBg: (x) => ((x.waveHeightM || 0) >= 2.5 ? '#dc2626' : '#0284c7'), getLabel: (x) => (x.waveHeightM != null ? `${x.waveHeightM.toFixed(1)}m` : ''), sub: (x) => `浪高 ${x.waveHeightM ?? '—'}m · 週期 ${x.wavePeriodS ?? '—'}s · 海溫 ${x.seaTempC ?? '—'}°C` },
      { key: 'rail_alerts', data: cityLive?.railAlerts || [], type: 'rail_alert', getBg: (x) => (x.severity === 'suspended' ? '#dc2626' : '#ea580c'), pulse: true, sub: (x) => `${x.status} · ${x.area} · ${x.detail || ''}` },
      { key: 'sa_pa', data: JP_SA_PA, type: 'sapa', getBg: () => '#0f766e', sub: (x) => `${x.route} · ${isZh ? x.noteZh : x.noteEn}` },
      { key: 'airports', data: ALL_JP_AIRPORTS.map((a) => ({ ...a, metar: cityLive?.airportsMetar?.[a.icao] })), type: 'airport', getBg: (x) => (x.metar?.fltCat === 'IFR' ? '#dc2626' : '#0369a1'), getLabel: (x) => x.iata, sub: (x) => `${x.iata}/${x.icao} · ${x.metar ? `${x.metar.fltCat || ''} ${x.metar.temp ?? ''}°C ${x.metar.wspd ?? ''}kt` : x.railZh}` },
      { key: 'cruise_ports', data: JP_CRUISE_PORTS, type: 'cruise', getBg: () => '#1d4ed8', sub: (x) => (isZh ? x.noteZh : x.noteEn) },
      { key: 'ev_energy', data: evFuelData, type: 'ev', getBg: () => '#10b981', sub: (x) => (isZh ? x.noteZh : x.noteEn) },
      { key: 'live_news', data: (cityLive?.liveNews || []).filter((n) => n.hasLocation && Number.isFinite(n.lat)), type: 'news', getBg: (x) => (x.cat === 'disaster' ? '#dc2626' : x.cat === 'weather' ? '#0284c7' : '#4f46e5'), pulse: (x) => x.cat === 'disaster', sub: (x) => `${x.source} · ${x.locationZh || ''}` },
      { key: 'live_webcams', data: JP_LIVE_WEBCAMS, type: 'camera', getBg: () => '#7c3aed', sub: (x) => (isZh ? x.noteZh : x.noteEn) },
      { key: 'universities', data: JP_UNIVERSITIES_47, type: 'university', getBg: () => '#1e3a8a', sub: (x) => (isZh ? x.noteZh : x.noteEn) },
      { key: 'shopping_districts', data: JP_SHOPPING_OUTLETS, type: 'shopping', getBg: () => '#db2777', sub: (x) => (isZh ? x.noteZh : x.noteEn) },
      { key: 'gourmet_markets', data: JP_GOURMET_MARKETS_47, type: 'gourmet', getBg: () => '#ea580c', sub: (x) => (isZh ? x.noteZh : x.noteEn) },
      { key: 'attractions', data: ALL_JP_ATTRACTIONS, type: (x) => (x.cat === 'castle' ? 'castle' : 'attraction'), getBg: (x) => (x.unesco ? '#7c3aed' : x.cat === 'castle' ? '#b45309' : '#2563eb'), sub: (x) => (isZh ? x.noteZh : x.noteEn) },
      { key: 'onsen_ski', data: ALL_JP_ONSEN_SKI.map((o) => ({ ...o, snow: skiSnowLive?.[o.id] })), type: (x) => (x.cat === 'ski' ? 'ski' : 'onsen'), getBg: (x) => (x.cat === 'ski' ? '#0284c7' : '#db2777'), getLabel: (x) => (x.cat === 'ski' && x.snow?.snow72h >= 10 ? `${Math.round(x.snow.snow72h)}cm` : ''), sub: (x) => `${isZh ? x.noteZh : x.noteEn}${x.snow ? ` (72h新雪 ${x.snow.snow72h}cm)` : ''}` },
      { key: 'mountains', data: ALL_JP_PARKS_MOUNTAINS, type: (x) => (x.cat === 'national_park' ? 'park' : 'mountain'), getBg: (x) => (x.cat === 'national_park' ? '#059669' : '#15803d'), sub: (x) => `${x.elevM > 0 ? `標高 ${x.elevM}m · ` : ''}${isZh ? x.diffZh : x.diffEn}` },
      { key: 'events', data: ALL_JP_EVENTS, type: 'event', getBg: () => '#e11d48', sub: (x) => (isZh ? x.seasonZh : x.seasonEn) },
      { key: 'sakura_koyo', data: sakuraData, type: 'sakura', getBg: () => '#db2777', getLabel: (x) => `🌸${x.sakuraDate}`, sub: (x) => (isZh ? x.noteZh : x.noteEn) },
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
          icon: L.divIcon({
            className: '',
            iconSize: label ? [62, 24] : [26, 26],
            iconAnchor: label ? [31, 12] : [13, 13],
            html: buildVectorPinHtml({ type: iconType, bg, size: 25, pulse, label }),
          }),
        });
        const title = isZh ? item.zh || item.title || item.line : item.en || item.zh || item.title || item.line;
        m.bindPopup(
          `<div style="min-width:195px;font-family:Inter,'Noto Sans TC',sans-serif;">
            <div style="font-size:13.5px;font-weight:800;color:#0f172a;line-height:1.3;">${title}</div>
            <div style="font-size:11.2px;color:#475569;margin-top:4px;line-height:1.4;">${cfg.sub(item)}</div>
          </div>`
        );
        m.on('click', () => onSelectPoi(poiObj, false));
        m.addTo(grp);
      });
    });

    // Ferries polyline layer
    const ferGrp = layersRef.current.ferries;
    if (ferGrp) {
      ferGrp.clearLayers();
      if (overlays.ferries) {
        JP_FERRIES.forEach((f) => {
          const mid = f.coords[Math.floor(f.coords.length / 2)];
          const poiObj = { ...f, category: 'ferries', lat: mid[0], lng: mid[1] };
          const pl = L.polyline(f.coords, { pane: 'railTrackPane', color: '#0284c7', weight: 2.8, dashArray: '6 5' });
          pl.bindPopup(
            `<div style="min-width:190px;font-family:Inter,'Noto Sans TC',sans-serif;">
              <div style="font-size:13.5px;font-weight:800;color:#0f172a;">⛴️ ${isZh ? f.zh : f.en}</div>
              <div style="font-size:11.5px;color:#475569;margin-top:3px;">${f.operator} · ${f.duration} · ¥${f.fareJpy.toLocaleString()}</div>
            </div>`
          );
          pl.on('click', () => onSelectPoi(poiObj, false));
          pl.addTo(ferGrp);
        });
      }
    }

    // Outdoor Trails polyline layer
    const trGrp = layersRef.current.outdoor_trails;
    if (trGrp) {
      trGrp.clearLayers();
      if (overlays.outdoor_trails) {
        JP_OUTDOOR_TRAILS.forEach((tr) => {
          const mid = tr.coords[Math.floor(tr.coords.length / 2)];
          const poiObj = { ...tr, category: 'outdoor_trails', lat: mid[0], lng: mid[1] };
          const col = tr.cat === 'cycling' ? '#0284c7' : tr.cat === 'running' ? '#ea580c' : '#15803d';
          const pl = L.polyline(tr.coords, { pane: 'railTrackPane', color: col, weight: 3.8, opacity: 0.9 });
          pl.bindPopup(`<div style="min-width:195px;font-family:Inter,'Noto Sans TC',sans-serif;"><strong>${isZh ? tr.zh : tr.en}</strong><div style="font-size:11.5px;color:#475569;margin-top:3px;">${tr.distKm}km · ↑${tr.elevGainM}m · ${tr.diff}</div></div>`);
          pl.on('click', () => onSelectPoi(poiObj, false));
          pl.addTo(trGrp);

          const startPin = L.marker(tr.coords[0], {
            pane: 'poiBadgePane',
            icon: L.divIcon({ className: '', iconSize: [24, 24], iconAnchor: [12, 12], html: buildVectorPinHtml({ type: 'trail', bg: col, size: 22 }) }),
          });
          startPin.bindPopup(pl.getPopup());
          startPin.on('click', () => onSelectPoi(poiObj, false));
          startPin.addTo(trGrp);
        });
      }
    }
  }, [overlays, liveData, cityLive, marineLive, skiSnowLive, isZh, onSelectPoi]);

  // 13. Active Journey Route Overlay & Trail Highlight Overlay
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (routeLayerRef.current) {
      map.removeLayer(routeLayerRef.current);
      routeLayerRef.current = null;
    }
    if (!activeRouteOverlay?.polyline?.length) return;
    const grp = L.layerGroup().addTo(map);
    L.polyline(activeRouteOverlay.polyline, { color: '#ffffff', weight: 8, opacity: 0.9, pane: 'railTrackPane' }).addTo(grp);
    L.polyline(activeRouteOverlay.polyline, {
      color: activeRouteOverlay.color || '#0066cc',
      weight: 4.5,
      dashArray: activeRouteOverlay.mode === 'flight' ? '8 6' : undefined,
      pane: 'railTrackPane',
    }).addTo(grp);
    routeLayerRef.current = grp;
    try {
      map.fitBounds(L.latLngBounds(activeRouteOverlay.polyline), { padding: [60, 60] });
    } catch {
      // ignore
    }
  }, [activeRouteOverlay]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (trailOverlayRef.current) {
      map.removeLayer(trailOverlayRef.current);
      trailOverlayRef.current = null;
    }
    if (!activeTrailOverlay?.coords?.length) return;
    const grp = L.layerGroup().addTo(map);
    L.polyline(activeTrailOverlay.coords, { color: '#ffffff', weight: 8.5, opacity: 0.92, pane: 'railTrackPane' }).addTo(grp);
    L.polyline(activeTrailOverlay.coords, { color: activeTrailOverlay.color || '#0284c7', weight: 5, pane: 'railTrackPane' }).addTo(grp);
    trailOverlayRef.current = grp;
    try {
      map.fitBounds(L.latLngBounds(activeTrailOverlay.coords), { padding: [70, 70] });
    } catch {
      // ignore
    }
  }, [activeTrailOverlay]);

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
      .bindTooltip(userLocation.label || (isZh ? '目前位置' : 'My Location'), { permanent: false })
      .addTo(map);
  }, [userLocation, isZh]);

  // 16. FlyTo Target
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyTarget) return;
    if (Number.isFinite(flyTarget.lat) && Number.isFinite(flyTarget.lng)) {
      map.flyTo([flyTarget.lat, flyTarget.lng], flyTarget.zoom || 10, { duration: 0.75 });
    }
  }, [flyTarget]);

  const handleResetJapan = () => {
    mapRef.current?.flyTo([36.4, 137.8], 5.5, { duration: 0.7 });
  };

  return (
    <div className="map-stage" style={{ cursor: measureMode ? 'crosshair' : undefined }}>
      <div ref={mapElRef} style={{ width: '100%', height: '100%' }} />

      {/* Top-Left Floating Toolbar: mobile keeps 定位 / 車程 / 全日本; extras use .desktop-only-tool */}
      <div className="map-toolbar-top">
        <button type="button" className="btn btn-sm hud-card" onClick={onLocateMe} title={isZh ? '定位 / 模擬日本位置' : 'Locate Me'}>
          <Crosshair size={14} color="#2563eb" />
          <span>{isZh ? '定位' : 'Locate'}</span>
        </button>

        <button type="button" className="btn btn-sm hud-card" onClick={onOpenJourneyPlanner} title={isZh ? '車程車資計算' : 'Journey Planner'}>
          <Compass size={14} color="#059669" />
          <span>{isZh ? '車程' : 'Route'}</span>
        </button>

        <button type="button" className="btn btn-sm hud-card" onClick={handleResetJapan} title={isZh ? '縮放至全日本視角' : 'Reset Japan View'}>
          <Maximize2 size={14} color="#0f172a" />
          <span>{isZh ? '全日本' : 'Japan'}</span>
        </button>

        <button
          type="button"
          className={`btn btn-sm hud-card desktop-only-tool ${overlays.rain_radar ? 'btn-active' : ''}`}
          onClick={() => setOverlays((p) => ({ ...p, rain_radar: !p.rain_radar }))}
        >
          <CloudRain size={14} color="#0284c7" />
          <span>{isZh ? '雷達' : 'Radar'}</span>
        </button>

        <button
          type="button"
          className={`btn btn-sm hud-card desktop-only-tool ${overlays.earthquakes ? 'btn-active' : ''}`}
          onClick={() => setOverlays((p) => ({ ...p, earthquakes: !p.earthquakes }))}
        >
          <Activity size={14} color="#dc2626" />
          <span>{isZh ? '地震' : 'Quake'}</span>
        </button>

        <button
          type="button"
          className={`btn btn-sm hud-card desktop-only-tool ${overlays.shinkansen ? 'btn-active' : ''}`}
          onClick={() => setOverlays((p) => ({ ...p, shinkansen: !p.shinkansen }))}
        >
          <TrainFront size={14} color="#0b5cab" />
          <span>{isZh ? '新幹線' : 'Rail'}</span>
        </button>

        <button
          type="button"
          className={`btn btn-sm hud-card desktop-only-tool ${measureMode ? 'btn-active' : ''}`}
          onClick={() => {
            if (measureMode) {
              setMeasureMode(false);
              setMeasurePts([]);
            } else {
              setMeasureMode(true);
            }
          }}
        >
          <Ruler size={14} color="#7c3aed" />
          <span>{isZh ? '測距' : 'Measure'}</span>
        </button>

        {activeMetric !== 'none' && (
          <button type="button" className="btn btn-sm hud-card desktop-only-tool" onClick={onResetMetric}>
            <RotateCcw size={13} color="#475569" />
            <span>{isZh ? '熱圖清零' : 'Clean Map'}</span>
          </button>
        )}

        {activeRouteOverlay && (
          <button type="button" className="btn btn-sm hud-card btn-active" onClick={onClearRouteOverlay}>
            ✕ {isZh ? '清除車程' : 'Clear Route'}
          </button>
        )}

        {activeTrailOverlay && (
          <button type="button" className="btn btn-sm hud-card btn-active" onClick={onClearTrailOverlay}>
            ✕ {isZh ? '清除路線' : 'Clear Trail'}
          </button>
        )}

        {tileFallbackActive && (
          <div className="hud-card" style={{ padding: '4px 10px', fontSize: 11.5, color: 'var(--warn-amber)', whiteSpace: 'nowrap' }}>
            {isZh ? '已自動切換 OSM 備用圖磚' : 'Auto OSM fallback'}
          </div>
        )}
      </div>

      {/* Measure Tool Banner */}
      {measureMode && (
        <div className="hud-card measure-banner">
          <span>
            📏 {isZh ? `測距模式（點選地圖節點）：累計 ${totalMeasureKm.toFixed(1)} km` : `Measure Mode: ${totalMeasureKm.toFixed(1)} km`}
          </span>
          {measurePts.length > 0 && (
            <button type="button" className="btn btn-sm" style={{ padding: '1px 6px', fontSize: 10.5 }} onClick={() => setMeasurePts((p) => p.slice(0, -1))}>
              {isZh ? '退回' : 'Undo'}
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

      {/* Hover Prefecture HUD */}
      {hoveredPref && (
        <div className="hud-card hover-hud">
          <div className="hover-hud-title">
            {isZh ? hoveredPref.name_zh : hoveredPref.name_en}{' '}
            <span style={{ fontWeight: 500, fontSize: 11, color: '#64748b' }}>
              ({REGION_BY_ID[hoveredPref.regionId]?.name_zh})
            </span>
          </div>
          <div className="hover-hud-sub">
            {hoveredPref.liveTemp != null ? `🌡️ ${hoveredPref.liveTemp.toFixed(1)}°C` : ''} ·{' '}
            {hoveredPref.liveAqi != null ? `AQI ${Math.round(hoveredPref.liveAqi)}` : `1LDK ¥${hoveredPref.rent1LDK.toLocaleString()}`}
          </div>
          {metricDef && (
            <div className="hover-hud-metric">
              <span style={{ color: 'var(--text-muted)' }}>{isZh ? metricDef.label_zh : metricDef.label_en}</span>
              <strong className="num">{metricDef.format(hoveredPref[activeMetric])}</strong>
            </div>
          )}
        </div>
      )}

      {/* Bottom-Left Choropleth Legend & Layer Switcher + Interactive JMA Radar +60m Forecast Slider */}
      <div
        className={`hud-card map-legend ${
          activeMetric === 'none' && !overlays.rain_radar && !overlays.himawari && !overlays.hazard_flood && !overlays.hazard_tsunami && !overlays.hazard_landslide
            ? 'legend-clean-hidden'
            : ''
        }`}
      >
        <div className="legend-title" style={{ alignItems: 'center', gap: 6, marginBottom: activeMetric === 'none' ? 0 : 6 }}>
          {setActiveMetric ? (
            <select
              aria-label={isZh ? '選擇顏色圖層' : 'Select Color Layer'}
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
                maxWidth: 175,
                cursor: 'pointer',
              }}
            >
              <option value="none">{isZh ? '🚫 無顏色填滿 (清晰地圖)' : '🚫 No Fill (Clean Map)'}</option>
              {METRICS.map((m) => (
                <option key={m.key} value={m.key}>
                  {isZh ? m.label_zh : m.label_en}
                </option>
              ))}
            </select>
          ) : (
            <span>{activeMetric === 'none' || !metricDef ? (isZh ? '淨空日本底圖' : 'Clean Basemap') : (isZh ? metricDef.label_zh : metricDef.label_en)}</span>
          )}
          {metricDef && (
            <span style={{ color: 'var(--text-muted)', fontWeight: 500, fontSize: 10 }}>
              {isZh ? metricDef.unit_zh : metricDef.unit_en}
            </span>
          )}
        </div>

        {metricDef && (
          <>
            <div className="legend-ramp">
              {metricDef.palette.map((c) => (
                <span key={c} style={{ background: c }} />
              ))}
            </div>
            <div className="legend-labels num">
              <span>{metricDef.format(minVal)}</span>
              <span>{metricDef.format(maxVal)}</span>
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
                title="Play / Pause +60m Radar"
              >
                {radarPlaying ? <Pause size={11} /> : <Play size={11} />}
              </button>
              <span>🌧️ JMA 雷達 {activeRadar?.label || ''} ({activeRadar?.validtime?.slice(8, 10)}:{activeRadar?.validtime?.slice(10, 12)} UTC)</span>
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

        {overlays.himawari && himawari?.validtime && (
          <div style={{ marginTop: 4, fontSize: 10.5, color: '#7c3aed', fontWeight: 700 }}>
            🛰️ 向日葵9號紅外雲圖 ({himawari.validtime.slice(8, 10)}:{himawari.validtime.slice(10, 12)} UTC)
          </div>
        )}

        {(overlays.hazard_flood || overlays.hazard_tsunami || overlays.hazard_landslide) && (
          <div style={{ marginTop: 4, fontSize: 10.5, color: '#dc2626', fontWeight: 700 }}>
            ⚠️ 國土地理院官方災防圖：
            {overlays.hazard_tsunami ? '海嘯 ' : ''}
            {overlays.hazard_flood ? '洪水 ' : ''}
            {overlays.hazard_landslide ? '土石流' : ''}
          </div>
        )}
      </div>
    </div>
  );
}
