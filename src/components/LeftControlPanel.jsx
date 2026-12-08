import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  ChevronDown,
  ChevronUp,
  CloudSun,
  Compass,
  Flame,
  History,
  Layers,
  Map as MapIcon,
  Newspaper,
  Ruler,
  Search,
  Sparkles,
  TrainFront,
  Trash2,
} from 'lucide-react';
import { APP_VERSION } from '../data/changelogData';
import { ALL_JP_EXPRESSWAYS } from '../data/expresswaysData';
import { JP_MAJOR_CITIES, JP_PREFECTURES, JP_REGIONS, REGION_BY_ID } from '../data/jpData';
import {
  JP_CRUISE_PORTS,
  JP_GOURMET_MARKETS_47,
  JP_LIVE_WEBCAMS,
  JP_OUTDOOR_TRAILS,
  JP_SA_PA,
  JP_SHOPPING_OUTLETS,
  JP_UNIVERSITIES_47,
} from '../data/jpExtendedData';
import {
  ALL_JP_AIRPORTS,
  ALL_JP_ATTRACTIONS,
  ALL_JP_ONSEN_SKI,
  ALL_JP_PARKS_MOUNTAINS,
} from '../data/jpPoisData';
import { ALL_SHINKANSEN_LINES, SHINKANSEN_STATION_LIST } from '../data/shinkansenData';
import { METRICS } from '../utils/metrics';

const BASEMAP_OPTIONS = [
  { id: 'gsi_pale', zh: '地理院淡色 (預設)', en: 'GSI Pale' },
  { id: 'gsi_std', zh: '地理院標準', en: 'GSI Std' },
  { id: 'osm', zh: 'OSM 街道', en: 'OpenStreetMap' },
  { id: 'gsi_aerial', zh: '衛星影像', en: 'GSI Aerial' },
  { id: 'gsi_relief', zh: '陰影地形', en: 'GSI Relief' },
  { id: 'dark', zh: '暗黑模式', en: 'Dark' },
];

const SCENARIOS = [
  { id: 'clean', zh: '🗺️ 淨空底圖', en: '🗺️ Clean', metric: 'none', overlays: {} },
  { id: 'disaster', zh: '🌋 地震火山', en: '🌋 Quakes', metric: 'none', overlays: { earthquakes: true, volcanoes: true, jma_warnings: true, nuclear: true, evacuation_shelters: true } },
  { id: 'hazard_map', zh: '🌊 海嘯洪水', en: '🌊 Hazard', metric: 'seismicRisk', overlays: { hazard_tsunami: true, hazard_flood: true, earthquakes: true } },
  { id: 'weather_radar', zh: '🌧️ 雷達衛星', en: '🌧️ Radar', metric: 'liveTemp', overlays: { rain_radar: true, himawari: true, amedas: true } },
  { id: 'shinkansen_rail', zh: '🚄 全日本鐵路', en: '🚄 All JP Rail', metric: 'none', overlays: { all_railways: true, all_rail_stations: true, shinkansen: true, live_trains: true, rail_alerts: true } },
  { id: 'roads_air', zh: '🛣️ 高速機場', en: '🛣️ Roads/Air', metric: 'none', overlays: { expressways: true, sa_pa: true, airports: true } },
  { id: 'tourism', zh: '🏯 世界遺產', en: '🏯 Heritage', metric: 'none', overlays: { attractions: true, gourmet_markets: true, shopping_districts: true, events: true } },
  { id: 'ski_marine', zh: '🎿 滑雪追櫻', en: '🎿 Ski/Sakura', metric: 'none', overlays: { onsen_ski: true, marine_buoys: true, sakura_koyo: true, outdoor_trails: true } },
];

const HUB_TABS = [
  {
    id: 'disaster',
    icon: Activity,
    color: '#dc2626',
    zh: '防災災害',
    en: 'Disaster',
    keys: ['earthquakes', 'volcanoes', 'jma_warnings', 'hazard_tsunami', 'hazard_flood', 'hazard_landslide', 'evacuation_shelters', 'nuclear', 'hospitals', 'power_grid'],
  },
  {
    id: 'weather',
    icon: CloudSun,
    color: '#0284c7',
    zh: '氣象海洋',
    en: 'Weather',
    keys: ['rain_radar', 'himawari', 'amedas', 'aqi_stations', 'marine_buoys'],
  },
  {
    id: 'rail',
    icon: TrainFront,
    color: '#0066cc',
    zh: '鐵路新幹線',
    en: 'Rail',
    keys: ['all_railways', 'all_rail_stations', 'shinkansen', 'live_trains', 'urban_rail', 'limited_express', 'rail_alerts'],
  },
  {
    id: 'roads_air',
    icon: Compass,
    color: '#0d9488',
    zh: '公路海空',
    en: 'Road/Sea',
    keys: ['expressways', 'sa_pa', 'airports', 'ferries', 'cruise_ports', 'ev_energy'],
  },
  {
    id: 'news',
    icon: Newspaper,
    color: '#4f46e5',
    zh: '生活新聞',
    en: 'Civic/News',
    keys: ['live_news', 'live_webcams', 'universities', 'shopping_districts', 'gourmet_markets'],
  },
  {
    id: 'travel',
    icon: Flame,
    color: '#ea580c',
    zh: '觀光戶外',
    en: 'Travel',
    keys: ['attractions', 'onsen_ski', 'mountains', 'events', 'outdoor_trails', 'sakura_koyo'],
  },
];

const HUB_LAYERS = {
  disaster: [
    { key: 'earthquakes', zh: 'P2P 實時地震震央與震度 (近30次)', en: 'P2PQuake Live Epicenters (30)', dot: '#dc2626', live: true },
    { key: 'volcanoes', zh: '氣象廳 全國 117 座活火山警戒', en: 'JMA 117 Active Volcanoes', dot: '#ea580c', live: true },
    { key: 'jma_warnings', zh: 'JMA 全國特別警報／氣象警報標記', en: 'JMA Active Warnings Badges', dot: '#d97706', live: true },
    { key: 'hazard_tsunami', zh: '國土地理院 官方海嘯浸水風險圖 (Raster)', en: 'MLIT/GSI Official Tsunami Hazard', dot: '#0284c7', live: true },
    { key: 'hazard_flood', zh: '國土地理院 官方河川洪水浸水圖 (Raster)', en: 'MLIT/GSI Official Flood Hazard', dot: '#2563eb', live: true },
    { key: 'hazard_landslide', zh: '國土地理院 官方土石流・急傾斜警戒圖', en: 'MLIT/GSI Landslide Hazard', dot: '#b45309', live: true },
    { key: 'evacuation_shelters', zh: '全國 47 縣廣域災害避難樞紐', en: '47 Wide-Area Evacuation Sites', dot: '#dc2626' },
    { key: 'nuclear', zh: '全國 17 座核電廠狀態與監測點', en: '17 Nuclear Power Plants', dot: '#ca8a04' },
    { key: 'hospitals', zh: '全國 48 所基幹災害據點醫院 (DMAT)', en: '48 Disaster Base Hospitals', dot: '#b91c1c' },
    { key: 'power_grid', zh: '全國 10 大地域電力電網 (50/60Hz)', en: '10 Regional Power Grids (50/60Hz)', dot: '#eab308', live: true },
  ],
  weather: [
    { key: 'rain_radar', zh: 'JMA 高解析實時＋未來60分降水雷達', en: 'JMA Animated +60m Rain Radar', dot: '#0284c7', live: true },
    { key: 'himawari', zh: '向日葵9號 (Himawari-9) 實時衛星雲圖', en: 'JMA Himawari-9 Satellite IR', dot: '#7c3aed', live: true },
    { key: 'amedas', zh: 'AMeDAS 實時氣象觀測網 (~250站)', en: 'AMeDAS Live Stations (~250)', dot: '#0ea5e9', live: true },
    { key: 'aqi_stations', zh: '47 縣市空氣質素 US AQI / PM2.5', en: '47-Pref Live AQI / PM2.5', dot: '#16a34a', live: true },
    { key: 'marine_buoys', zh: '沿岸海峽 20 站實時浪高與海溫', en: '20 Coastal Marine Wave/SST Points', dot: '#0284c7', live: true },
  ],
  rail: [
    { key: 'all_railways', zh: '全日本全部鐵路網 (OSM 實測曲線)', en: 'All Japan Railways (OSM Exact Curves)', dot: '#059669' },
    { key: 'all_rail_stations', zh: '全日本全部鐵路車站 (縮放顯示 · OSM)', en: 'All Japan Rail Stations (Zoom · OSM)', dot: '#0f766e' },
    { key: 'shinkansen', zh: '全國 10 線新幹線＋108 車站', en: 'All 10 Shinkansen Lines (108 Stns)', dot: '#0066cc' },
    { key: 'live_trains', zh: '新幹線動態模擬列車位置 (實時追蹤)', en: 'Live Moving Shinkansen Trains', dot: '#dc2626', live: true },
    { key: 'urban_rail', zh: '都市圈環狀・機場特急走廊 (山手/大阪/機場)', en: 'Metro Loops & Airport Express', dot: '#16a34a' },
    { key: 'limited_express', zh: 'JR 主要觀光特急走廊 (雷鳥/梓號/由布院等8線)', en: '8 JR Limited Express Corridors', dot: '#7c3aed' },
    { key: 'rail_alerts', zh: 'Yahoo! 鐵路實時延誤・停駛線區警報', en: 'Yahoo Transit Live Disruptions', dot: '#ef4444', live: true },
  ],
  roads_air: [
    { key: 'expressways', zh: '高速道路・跨海大橋・長隧道實況 (55段)', en: 'Expressways, Bridges & Tunnels (55)', dot: '#0d9488', live: true },
    { key: 'sa_pa', zh: '人氣高速公路服務區 SA / PA (20選)', en: 'Top Expressway SA/PA Stops (20)', dot: '#0f766e' },
    { key: 'airports', zh: '全日本 45 座機場＋22 實時 METAR', en: 'All 45 JP Airports + 22 METAR', dot: '#0369a1', live: true },
    { key: 'ferries', zh: '主要跨海渡輪・離島高速船航線 (12條)', en: '12 Maritime & Island Ferry Routes', dot: '#0284c7' },
    { key: 'cruise_ports', zh: '國際郵輪與出入境海關港 (18港)', en: '18 International Cruise Ports', dot: '#1d4ed8' },
    { key: 'ev_energy', zh: '47 縣 EV 快充與區內參考油價樞紐', en: '47 EV Chargers & Fuel Hubs', dot: '#10b981' },
  ],
  news: [
    { key: 'live_news', zh: 'NHK 即時新聞空間定位標記 (地震/災情/經濟)', en: 'NHK Live News Geocoded Pins', dot: '#4f46e5', live: true },
    { key: 'live_webcams', zh: '全日本 24 處實景監察攝影機入口', en: '24 Japan Live Webcams', dot: '#7c3aed', live: true },
    { key: 'universities', zh: '全國 50 所舊帝大及47縣代表大學', en: '50 Flagship Universities (All 47 Prefs)', dot: '#1e3a8a' },
    { key: 'shopping_districts', zh: '全國 24 大百貨商圈 / Premium Outlets', en: '24 Major Shopping & Outlets', dot: '#db2777' },
    { key: 'gourmet_markets', zh: '47 縣代表海鮮市場・美食名物街', en: '47 Regional Gourmet Markets', dot: '#ea580c' },
  ],
  travel: [
    { key: 'attractions', zh: '全部 26 世界遺產・現存12天守・名勝 (82選)', en: 'All 26 UNESCO, 12 Castles & Sights (82)', dot: '#2563eb' },
    { key: 'onsen_ski', zh: '日本名湯溫泉・粉雪滑雪場 (50選+72h新雪)', en: '50 Onsen & Ski (+72h Snowfall)', dot: '#db2777', live: true },
    { key: 'mountains', zh: '全部 34 國立公園＋百名山 (54選)', en: 'All 34 National Parks & Peaks (54)', dot: '#15803d' },
    { key: 'events', zh: '四季祭典・櫻花・紅葉・花火盛事 (42選)', en: '42 Seasonal Festivals & Fireworks', dot: '#e11d48' },
    { key: 'outdoor_trails', zh: '島波海道/琵琶湖/皇居/富士山 單車跑步步道 (15)', en: '15 Cycling, Running & Hiking Trails', dot: '#16a34a' },
    { key: 'sakura_koyo', zh: '47 縣櫻花開花日序・紅葉前線標記', en: '47-Pref Sakura & Koyo Front', dot: '#db2777' },
  ],
};

export default function LeftControlPanel({
  lang,
  isOpen,
  activeMetric,
  setActiveMetric,
  basemap,
  setBasemap,
  overlays,
  setOverlays,
  selectedShinkansen,
  setSelectedShinkansen,
  selectedRailCats,
  setSelectedRailCats,
  allRailwaysData,
  allStationsData,
  loadingAllRail,
  onEnsureAllRailLoaded,
  onFocusRailLine,
  activeScenario,
  onApplyScenario,
  onClearAllLayers,
  onSelectPrefecture,
  onFlyTo,
  onSelectPoi,
  onSelectShinkansenStation,
  liveData,
  onCloseSidebar,
  onOpenChangelog,
  measureMode,
  setMeasureMode,
}) {
  const isZh = lang === 'zh';
  const [query, setQuery] = useState('');
  const [hubTab, setHubTab] = useState('disaster');
  const [metricGroup, setMetricGroup] = useState('realtime');
  const [openSec, setOpenSec] = useState({ metrics: true, basemap: false });

  useEffect(() => {
    if (query.trim().length >= 1) {
      onEnsureAllRailLoaded?.();
    }
  }, [query, onEnsureAllRailLoaded]);

  const toggleSec = (k) => setOpenSec((p) => ({ ...p, [k]: !p[k] }));
  const activeLayerCount = Object.values(overlays).filter(Boolean).length;

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const results = [];

    const push = (type, id, title, sub, item, layerKey = null, zoom = 11) => {
      results.push({ type, id, title, sub, item, layerKey, zoom });
    };

    JP_PREFECTURES.forEach((p) => {
      if (`${p.name_zh} ${p.name_ja} ${p.name_en} ${p.capital_zh}`.toLowerCase().includes(q)) {
        push('pref', `pref_${p.id}`, isZh ? p.name_zh : p.name_en, REGION_BY_ID[p.regionId]?.name_zh, p, null, 8);
      }
    });
    JP_MAJOR_CITIES.forEach((c) => {
      if (`${c.zh} ${c.en}`.toLowerCase().includes(q)) {
        push('city', `city_${c.id}`, isZh ? c.zh : c.en, isZh ? '主要都市' : 'City', c, null, 12);
      }
    });
    SHINKANSEN_STATION_LIST.forEach((st) => {
      if (`${st.zh} ${st.en}`.toLowerCase().includes(q)) {
        push('shinkansen', `st_${st.id}`, `${st.zh} (${st.en})`, '新幹線站', st, 'shinkansen', 11);
      }
    });
    if (allRailwaysData?.lines) {
      let lineHits = 0;
      for (const ln of allRailwaysData.lines) {
        if (lineHits >= 6) break;
        if (`${ln.n} ${ln.o}`.toLowerCase().includes(q)) {
          push('rail_line', ln.id, ln.n, `${ln.o} · ${ln.st}站`, ln, 'all_railways', 10);
          lineHits += 1;
        }
      }
    }
    if (allStationsData?.s) {
      const { o: opsArr, l: linesArr, s: stArr } = allStationsData;
      let stHits = 0;
      for (let i = 0; i < stArr.length && stHits < 6; i++) {
        const row = stArr[i];
        const sname = row[0];
        const nameEn = row[6] || '';
        const lineNames = (row[3] || []).map((li) => linesArr[li]).filter(Boolean);
        const opNames = (row[4] || []).map((oi) => opsArr[oi]).filter(Boolean);
        if (`${sname} ${nameEn} ${lineNames[0] || ''}`.toLowerCase().includes(q)) {
          push(
            'all_station',
            `allst_${i}`,
            `${sname}駅${nameEn ? ` (${nameEn})` : ''}`,
            `${lineNames.slice(0, 2).join('・')} (${opNames[0] || ''})`,
            {
              id: `allst_${i}`,
              zh: `${sname}駅`,
              en: nameEn ? `${nameEn} Station` : `${sname} Station`,
              lat: row[1],
              lng: row[2],
              lines: lineNames,
              ops: opNames,
              category: 'all_rail_stations',
            },
            'all_rail_stations',
            13
          );
          stHits += 1;
        }
      }
    }
    ALL_JP_AIRPORTS.forEach((ap) => {
      if (`${ap.zh} ${ap.en} ${ap.iata} ${ap.icao}`.toLowerCase().includes(q)) {
        push('poi', `ap_${ap.icao}`, `${ap.iata} · ${isZh ? ap.zh : ap.en}`, '機場', ap, 'airports', 11);
      }
    });
    (liveData?.volcanoes || []).forEach((v) => {
      if (`${v.zh} ${v.en}`.toLowerCase().includes(q)) {
        push('poi', v.id, `${v.zh} (${v.en})`, `火山 Lv${v.alertLevel}`, v, 'volcanoes', 11);
      }
    });
    ALL_JP_ATTRACTIONS.forEach((a) => {
      if (`${a.zh} ${a.en}`.toLowerCase().includes(q)) {
        push('poi', a.id, isZh ? a.zh : a.en, a.unesco ? '世界遺產' : '名勝/城堡', a, 'attractions', 12);
      }
    });
    ALL_JP_PARKS_MOUNTAINS.forEach((m) => {
      if (`${m.zh} ${m.en}`.toLowerCase().includes(q)) {
        push('poi', m.id, isZh ? m.zh : m.en, '國立公園/名山', m, 'mountains', 10);
      }
    });
    ALL_JP_ONSEN_SKI.forEach((o) => {
      if (`${o.zh} ${o.en}`.toLowerCase().includes(q)) {
        push('poi', o.id, isZh ? o.zh : o.en, o.cat === 'ski' ? '滑雪場' : '溫泉鄉', o, 'onsen_ski', 11);
      }
    });
    ALL_JP_EXPRESSWAYS.forEach((e) => {
      if (`${e.zh} ${e.en} ${e.routeCode}`.toLowerCase().includes(q)) {
        push('poi', e.id, isZh ? e.zh : e.en, '高速道路', e, 'expressways', 8);
      }
    });
    JP_UNIVERSITIES_47.forEach((u) => {
      if (`${u.zh} ${u.en}`.toLowerCase().includes(q)) {
        push('poi', u.id, isZh ? u.zh : u.en, '大學', u, 'universities', 12);
      }
    });
    JP_SHOPPING_OUTLETS.forEach((s) => {
      if (`${s.zh} ${s.en}`.toLowerCase().includes(q)) {
        push('poi', s.id, isZh ? s.zh : s.en, '商圈/Outlet', s, 'shopping_districts', 13);
      }
    });
    JP_GOURMET_MARKETS_47.forEach((g) => {
      if (`${g.zh} ${g.en}`.toLowerCase().includes(q)) {
        push('poi', g.id, isZh ? g.zh : g.en, '美食市場', g, 'gourmet_markets', 12);
      }
    });
    JP_SA_PA.forEach((sa) => {
      if (`${sa.zh} ${sa.en}`.toLowerCase().includes(q)) {
        push('poi', sa.id, isZh ? sa.zh : sa.en, '高速 SA/PA', sa, 'sa_pa', 12);
      }
    });
    JP_CRUISE_PORTS.forEach((cp) => {
      if (`${cp.zh} ${cp.en}`.toLowerCase().includes(q)) {
        push('poi', cp.id, isZh ? cp.zh : cp.en, '郵輪港', cp, 'cruise_ports', 12);
      }
    });
    JP_LIVE_WEBCAMS.forEach((cm) => {
      if (`${cm.zh} ${cm.en}`.toLowerCase().includes(q)) {
        push('poi', cm.id, isZh ? cm.zh : cm.en, '實景鏡頭', cm, 'live_webcams', 12);
      }
    });
    JP_OUTDOOR_TRAILS.forEach((tr) => {
      if (`${tr.zh} ${tr.en}`.toLowerCase().includes(q)) {
        push('poi', tr.id, isZh ? tr.zh : tr.en, '單車/健行道', { ...tr, lat: tr.coords[0][0], lng: tr.coords[0][1] }, 'outdoor_trails', 10);
      }
    });

    return results.slice(0, 18);
  }, [query, isZh, liveData, allRailwaysData, allStationsData]);

  const handlePickSearch = (res) => {
    setQuery('');
    if (res.type === 'pref') {
      onSelectPrefecture(res.item.id);
      onFlyTo({ lat: res.item.lat, lng: res.item.lng, zoom: res.zoom });
    } else if (res.type === 'shinkansen') {
      setOverlays((p) => ({ ...p, shinkansen: true }));
      onSelectShinkansenStation(res.item.id);
      onFlyTo({ lat: res.item.lat, lng: res.item.lng, zoom: res.zoom });
    } else if (res.type === 'rail_line') {
      const bb = res.item.bb;
      const lat = bb ? (bb[0] + bb[2]) / 2 : 35.68;
      const lng = bb ? (bb[1] + bb[3]) / 2 : 139.77;
      onFocusRailLine?.(res.item);
      onSelectPoi({ ...res.item, zh: res.item.n, en: `${res.item.n} (${res.item.o})`, category: 'all_railways', lat, lng }, true);
    } else if (res.type === 'all_station') {
      setOverlays((p) => ({ ...p, all_railways: true, all_rail_stations: true }));
      onSelectPoi(res.item, true);
      onFlyTo({ lat: res.item.lat, lng: res.item.lng, zoom: res.zoom });
    } else if (res.type === 'city') {
      onFlyTo({ lat: res.item.lat, lng: res.item.lng, zoom: res.zoom });
    } else {
      if (res.layerKey) setOverlays((p) => ({ ...p, [res.layerKey]: true }));
      onSelectPoi({ ...res.item, category: res.layerKey }, true);
      onFlyTo({ lat: res.item.lat, lng: res.item.lng, zoom: res.zoom });
    }
    onCloseSidebar?.();
  };

  const toggleLayer = (key) => {
    setOverlays((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const groupedMetrics = METRICS.filter((m) => m.group === metricGroup);

  return (
    <aside className={`sidebar ${isOpen ? 'open' : ''}`} aria-label="Japan Map Controls">
      {/* Unified Search */}
      <div className="sidebar-section">
        <div className="section-title">
          {isZh ? '全日本萬能搜尋 (縣市 / 車站 / 機場 / 景點)' : 'Universal Japan Search'}
        </div>
        <div className="search-wrap">
          <Search size={14} className="search-icon" />
          <input
            type="text"
            className="search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isZh ? '搜尋縣市、新幹線、機場、火山、景點…' : 'Search prefs, Shinkansen, airports, sights…'}
          />
        </div>
        {searchResults.length > 0 && (
          <div className="search-results">
            {searchResults.map((r) => (
              <button key={r.id} type="button" className="search-result-row" onClick={() => handlePickSearch(r)}>
                <span style={{ fontWeight: 600, fontSize: 12 }}>{r.title}</span>
                <span className="search-tag">{r.sub}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Quick Scenarios + 1-Tap Clear All Layers */}
      <div className="sidebar-section">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
          <div className="section-title" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Sparkles size={12} color="#0b5cab" />
            <span>{isZh ? '快速監察場景 (8選)' : 'Quick Scenarios (8)'}</span>
          </div>
          {(activeLayerCount > 0 || activeMetric !== 'none') && (
            <button
              type="button"
              onClick={onClearAllLayers}
              style={{
                border: '1px solid #fecaca',
                background: '#fef2f2',
                color: '#b91c1c',
                borderRadius: 999,
                padding: '2px 8px',
                fontSize: 10.5,
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
              }}
            >
              <Trash2 size={10.5} />
              <span>{isZh ? `清空圖層 (${activeLayerCount})` : `Clear (${activeLayerCount})`}</span>
            </button>
          )}
        </div>
        <div className="scenario-strip">
          {SCENARIOS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              className={`scenario-chip ${activeScenario === sc.id ? 'active' : ''}`}
              onClick={() => onApplyScenario(sc)}
            >
              {isZh ? sc.zh : sc.en}
            </button>
          ))}
        </div>
      </div>

      {/* 8 Regions Quick Jump (4x2 Symmetrical Grid) */}
      <div className="sidebar-section">
        <div className="section-title">{isZh ? '八大地區快速聚焦' : '8 Japan Regions'}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
          {JP_REGIONS.map((reg) => {
            const label = isZh
              ? reg.name_zh.replace('(關西)', '').replace('・', '')
              : reg.name_en.split('/')[0].trim();
            return (
              <button
                key={reg.id}
                type="button"
                className="pill-btn"
                onClick={() => {
                  onFlyTo({ lat: reg.lat, lng: reg.lng, zoom: reg.zoom });
                  onCloseSidebar?.();
                }}
                style={{ justifyContent: 'center', padding: '5px 3px', fontSize: 10.8, whiteSpace: 'nowrap', minWidth: 0 }}
              >
                <span className="region-swatch" style={{ background: reg.color, flexShrink: 0 }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Layer Hub (6 Thematic Tabs -> 37 Total Layers) */}
      <div className="sidebar-section">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <div className="section-title" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Activity size={13} color="#0b5cab" />
            <span>
              {isZh ? `實時專題圖層 (37 層 · ${activeLayerCount} 啟用)` : `Live Map Layers (37 · ${activeLayerCount} On)`}
            </span>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, marginBottom: 8 }}>
          {HUB_TABS.map((t) => {
            const Icon = t.icon;
            const countOn = t.keys.filter((k) => overlays[k]).length;
            const active = hubTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setHubTab(t.id)}
                style={{
                  position: 'relative',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 3,
                  padding: '7px 2px',
                  borderRadius: 8,
                  border: active ? `1.5px solid ${t.color}` : '1px solid var(--border-light)',
                  background: active ? `${t.color}14` : 'var(--bg-subtle)',
                  color: active ? t.color : 'var(--text-secondary)',
                  fontWeight: active ? 700 : 600,
                  fontSize: 11,
                  cursor: 'pointer',
                }}
              >
                <Icon size={15} />
                <span>{isZh ? t.zh : t.en}</span>
                {countOn > 0 && (
                  <span
                    className="num"
                    style={{
                      position: 'absolute',
                      top: 2,
                      right: 3,
                      minWidth: 14,
                      lineHeight: '14px',
                      padding: '0 3px',
                      fontSize: 9.5,
                      borderRadius: 999,
                      background: t.color,
                      color: '#fff',
                      fontWeight: 700,
                    }}
                  >
                    {countOn}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="toggle-list">
          {(HUB_LAYERS[hubTab] || []).map((layer) => (
            <label
              key={layer.key}
              className="toggle-row"
              style={{ padding: '6px 8px', background: 'var(--bg-subtle)', borderRadius: 7, fontSize: 11.8 }}
            >
              <div className="toggle-left">
                <span style={{ width: 8, height: 8, borderRadius: 999, background: layer.dot, flexShrink: 0 }} />
                <span>{isZh ? layer.zh : layer.en}</span>
                {layer.live && <span className="live-tag" style={{ flexShrink: 0 }}>LIVE</span>}
              </div>
              <input
                type="checkbox"
                checked={Boolean(overlays[layer.key])}
                onChange={() => toggleLayer(layer.key)}
                style={{ flexShrink: 0 }}
              />
            </label>
          ))}
        </div>

        {hubTab === 'rail' && (overlays.all_railways || overlays.all_rail_stations) && (
          <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px dashed var(--border-light)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, gap: 4 }}>
              <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-muted)' }}>
                {isZh
                  ? `篩選日本全鐵路系統 (${allRailwaysData?.lines?.length || 'OSM全線'})`
                  : `Filter All Rail Categories (${allRailwaysData?.lines?.length || 'OSM All'})`}
              </span>
              <div style={{ display: 'flex', gap: 3 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ padding: '1px 5px', fontSize: 9.8 }}
                  onClick={() => setSelectedRailCats?.(['shinkansen', 'jr', 'metro', 'private', 'third_sector', 'tram_mono'])}
                >
                  {isZh ? '全選' : 'All'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ padding: '1px 5px', fontSize: 9.8 }}
                  onClick={() => setSelectedRailCats?.(['shinkansen', 'jr'])}
                >
                  JR
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ padding: '1px 5px', fontSize: 9.8 }}
                  onClick={() => setSelectedRailCats?.(['metro', 'private', 'tram_mono'])}
                >
                  {isZh ? '地鐵私鐵' : 'Metro/Priv'}
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {[
                { id: 'shinkansen', zh: '新幹線', en: 'Shinkansen', color: '#0066cc' },
                { id: 'jr', zh: 'JR在來線', en: 'JR Conv', color: '#15803d' },
                { id: 'metro', zh: '地鐵', en: 'Metro', color: '#2563eb' },
                { id: 'private', zh: '私鐵', en: 'Private', color: '#ea580c' },
                { id: 'third_sector', zh: '第三部門', en: '3rd-Sec', color: '#7c3aed' },
                { id: 'tram_mono', zh: '路面/單軌/纜車', en: 'Tram/Mono', color: '#db2777' },
              ].map((cat) => {
                const on = (selectedRailCats || []).includes(cat.id);
                const cnt = allRailwaysData?.lines ? allRailwaysData.lines.filter((l) => l.c === cat.id).length : null;
                const labelTxt = `${isZh ? cat.zh : cat.en}${cnt != null ? `(${cnt})` : ''}`;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className="pill-btn"
                    style={{
                      fontSize: 10,
                      padding: '2px 6px',
                      borderColor: on ? cat.color : undefined,
                      background: on ? `${cat.color}18` : undefined,
                      color: on ? cat.color : undefined,
                      fontWeight: on ? 700 : 500,
                    }}
                    onClick={() =>
                      setSelectedRailCats?.((prev) =>
                        prev.includes(cat.id) ? prev.filter((c) => c !== cat.id) : [...prev, cat.id]
                      )
                    }
                  >
                    {labelTxt}
                  </button>
                );
              })}
            </div>
            <div style={{ fontSize: 10, color: '#64748b', marginTop: 4 }}>
              {loadingAllRail
                ? isZh
                  ? '⏳ 正在載入 OpenStreetMap 日本全鐵路與車站幾何…'
                  : '⏳ Loading OpenStreetMap Japan rail geometries…'
                : isZh
                ? `💡 縮放至市區自動顯示全國 ${(allStationsData?.s?.length || 9000).toLocaleString()} 車站，完全貼合 OSM 曲線`
                : `💡 Zoom in to reveal all ${(allStationsData?.s?.length || 9000).toLocaleString()} stations along exact OSM curves`}
            </div>
          </div>
        )}

        {hubTab === 'rail' && (overlays.shinkansen || overlays.live_trains) && (
          <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px dashed var(--border-light)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-muted)' }}>
                {isZh ? '篩選新幹線路線' : 'Filter Shinkansen Lines'}
              </span>
              <button
                type="button"
                className="btn btn-sm"
                style={{ padding: '1px 6px', fontSize: 10 }}
                onClick={() => setSelectedShinkansen(ALL_SHINKANSEN_LINES.map((l) => l.code))}
              >
                {isZh ? '全選' : 'All'}
              </button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {ALL_SHINKANSEN_LINES.map((line) => {
                const on = selectedShinkansen.includes(line.code);
                return (
                  <button
                    key={line.code}
                    type="button"
                    className="pill-btn"
                    style={{
                      fontSize: 10,
                      padding: '2px 6px',
                      borderColor: on ? line.color : undefined,
                      background: on ? `${line.color}18` : undefined,
                      color: on ? line.color : undefined,
                      fontWeight: on ? 700 : 500,
                    }}
                    onClick={() =>
                      setSelectedShinkansen((prev) =>
                        prev.includes(line.code) ? prev.filter((c) => c !== line.code) : [...prev, line.code]
                      )
                    }
                  >
                    {line.zh.replace('新幹線', '')}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Choropleth Metric Selector (24 Metrics, defaults to 'none') */}
      <div className="sidebar-section">
        <button
          type="button"
          className="section-title"
          onClick={() => toggleSec('metrics')}
          style={{ width: '100%', border: 'none', background: 'transparent', padding: 0, margin: 0, cursor: 'pointer' }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Layers size={13} />
            {isZh ? '47 縣市分色指標 (24項)' : '47-Pref Choropleth (24)'}
          </span>
          {openSec.metrics ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>

        {openSec.metrics && (
          <div style={{ marginTop: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 6 }}>
              <button
                type="button"
                className={`pill-btn ${activeMetric === 'none' ? 'active' : ''}`}
                onClick={() => setActiveMetric('none')}
                style={{ fontSize: 10.5, padding: '2px 8px' }}
              >
                {isZh ? '🚫 無填色 (淨空底圖)' : '🚫 None (Clean Map)'}
              </button>
            </div>
            <div className="segmented-control" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginBottom: 8 }}>
              {[
                { id: 'realtime', zh: '實時', en: 'Live' },
                { id: 'demographics', zh: '人口/櫻', en: 'Pop' },
                { id: 'economy', zh: '經濟', en: 'Econ' },
                { id: 'environment', zh: '氣候/防災', en: 'Infra' },
              ].map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`seg-btn ${metricGroup === g.id ? 'active' : ''}`}
                  onClick={() => setMetricGroup(g.id)}
                  style={{ fontSize: 10.3 }}
                >
                  {isZh ? g.zh : g.en}
                </button>
              ))}
            </div>
            <div className="metric-list">
              {groupedMetrics.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  className={`metric-btn ${activeMetric === m.key ? 'active' : ''}`}
                  onClick={() => setActiveMetric(activeMetric === m.key ? 'none' : m.key)}
                >
                  <span>{isZh ? m.label_zh : m.label_en}</span>
                  {m.isLive && <span className="live-tag">LIVE</span>}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Basemap & Distance Measure Tool */}
      <div className="sidebar-section">
        <button
          type="button"
          className="section-title"
          onClick={() => toggleSec('basemap')}
          style={{ width: '100%', border: 'none', background: 'transparent', padding: 0, margin: 0, cursor: 'pointer' }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <MapIcon size={13} />
            {isZh ? '日本地圖底圖與測距工具' : 'Japan Basemap & Measure Tool'}
          </span>
          {openSec.basemap ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>

        {openSec.basemap && (
          <div style={{ marginTop: 8 }}>
            <div className="basemap-grid">
              {BASEMAP_OPTIONS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`btn btn-sm ${basemap === b.id ? 'btn-active' : ''}`}
                  onClick={() => setBasemap(b.id)}
                  style={{ justifyContent: 'center', fontSize: 11.2 }}
                >
                  {isZh ? b.zh : b.en}
                </button>
              ))}
            </div>
            {setMeasureMode && (
              <button
                type="button"
                className={`btn btn-sm ${measureMode ? 'btn-active' : ''}`}
                onClick={() => {
                  setMeasureMode((v) => !v);
                  onCloseSidebar?.();
                }}
                style={{ width: '100%', marginTop: 10, justifyContent: 'center' }}
              >
                <Ruler size={14} />
                <span>
                  {measureMode
                    ? isZh
                      ? '退出距離測量模式'
                      : 'Exit Distance Ruler'
                    : isZh
                    ? '地圖距離測量工具 (Geo)'
                    : 'Measure Distance on Map'}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Sidebar Footer: Version History & User Guide */}
      {onOpenChangelog && (
        <div
          className="sidebar-section"
          style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, background: 'var(--bg-subtle)' }}
        >
          <button
            type="button"
            className="btn btn-sm"
            style={{ justifyContent: 'center', fontSize: 11.5 }}
            onClick={() => {
              onOpenChangelog('changelog');
              onCloseSidebar?.();
            }}
          >
            <History size={13} color="#0b5cab" />
            <span>{isZh ? `版本歷程 (${APP_VERSION})` : `Changelog (${APP_VERSION})`}</span>
          </button>
          <button
            type="button"
            className="btn btn-sm"
            style={{ justifyContent: 'center', fontSize: 11.5 }}
            onClick={() => {
              onOpenChangelog('guide');
              onCloseSidebar?.();
            }}
          >
            <BookOpen size={13} color="#0284c7" />
            <span>{isZh ? '使用說明書' : 'User Guide'}</span>
          </button>
        </div>
      )}
    </aside>
  );
}
