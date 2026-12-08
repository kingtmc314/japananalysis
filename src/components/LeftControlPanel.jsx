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
  Ruler,
  Search,
  Sparkles,
  TrainFront,
  Trash2,
  X,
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
  JP_FERRIES,
} from '../data/jpPoisData';
import {
  JP_CITY_WATER_TRANSIT,
  JP_DOMESTIC_FLIGHTS,
  JP_HIGHWAY_BUSES,
} from '../data/jpTransitModesData';
import { ALL_SHINKANSEN_LINES, SHINKANSEN_STATION_LIST } from '../data/shinkansenData';
import { parseAmenityRow } from '../utils/jpAmenityPopups';
import { METRICS, METRIC_BY_KEY } from '../utils/metrics';

const BASEMAP_OPTIONS = [
  { id: 'gsi_pale', zh: '地理院淡色', en: 'GSI Pale' },
  { id: 'osm', zh: 'OSM 街道', en: 'OpenStreetMap' },
  { id: 'gsi_std', zh: '地理院標準', en: 'GSI Std' },
  { id: 'gsi_aerial', zh: '衛星影像', en: 'GSI Aerial' },
  { id: 'gsi_relief', zh: '陰影地形', en: 'GSI Relief' },
  { id: 'dark', zh: '暗黑模式', en: 'Dark' },
];

const SCENARIOS = [
  { id: 'clean', zh: '🗺️ 淨空模式', en: '🗺️ Clean', metric: 'none', overlays: {} },
  {
    id: 'live_all',
    zh: '🌐 全交通動態',
    en: '🌐 Live All',
    metric: 'none',
    overlays: { shinkansen: true, lrt_tram: true, monorail_agt: true, live_trains: true, highway_buses: true, domestic_flights: true, ferries: true, city_water_transit: true },
  },
  {
    id: 'rail_hub',
    zh: '🚄 鐵路・轉乘',
    en: '🚄 All Rail',
    metric: 'none',
    overlays: { shinkansen: true, all_railways: true, lrt_tram: true, monorail_agt: true, cable_lrt_other: true, live_trains: true, rail_alerts: true },
  },
  {
    id: 'road_trip',
    zh: '🛣️ 自駕・道之駅',
    en: '🛣️ Road Trip',
    metric: 'none',
    overlays: { expressways: true, sa_pa: true, michi_no_eki: true, fuel_stations: true, ev_chargers: true },
  },
  {
    id: 'disaster',
    zh: '🌋 防災・氣象',
    en: '🌋 Hazard/Met',
    metric: 'none',
    overlays: { earthquakes: true, volcanoes: true, jma_warnings: true, rain_radar: true, evacuation_shelters: true },
  },
  {
    id: 'tourism',
    zh: '🌸 觀光・賞櫻',
    en: '🌸 Tourism',
    metric: 'none',
    overlays: { attractions: true, onsen_ski: true, gourmet_markets: true, sakura_koyo: true, public_toilets: true },
  },
  {
    id: 'city_life',
    zh: '🛍️ 吃住買・商場酒店美食',
    en: '🛍️ Eat/Stay/Shop',
    metric: 'none',
    overlays: {
      shopping_malls: true,
      hotels_stays: true,
      convenience_stores: true,
      restaurants_dining: true,
      cafes_sweets: true,
      supermarkets_drugs: true,
    },
  },
];

const HUB_TABS = [
  {
    id: 'rail',
    icon: TrainFront,
    color: '#0066cc',
    zh: '鐵道交通',
    en: 'Transit',
    keys: [
      'live_trains',
      'shinkansen',
      'all_railways',
      'lrt_tram',
      'monorail_agt',
      'cable_lrt_other',
      'urban_rail',
      'limited_express',
      'rail_alerts',
      'highway_buses',
      'domestic_flights',
      'airports',
      'ferries',
      'city_water_transit',
      'cruise_ports',
    ],
    groups: [
      {
        id: 'rail_net',
        titleZh: '全國鐵道・輕軌市電・單軌・新幹線 (+車站)',
        titleEn: 'Rail, LRT/Tram, Monorail & Shinkansen (+Stations)',
        keys: ['shinkansen', 'all_railways', 'lrt_tram', 'monorail_agt', 'cable_lrt_other', 'urban_rail', 'limited_express', 'rail_alerts'],
      },
      {
        id: 'bus_air_sea',
        titleZh: '高速巴士・航空・渡輪・水陸觀光',
        titleEn: 'Highway Bus, Flights, Ferry & Sightseeing',
        keys: ['highway_buses', 'domestic_flights', 'airports', 'ferries', 'city_water_transit', 'cruise_ports'],
      },
    ],
  },
  {
    id: 'roads_air',
    icon: Compass,
    color: '#0d9488',
    zh: '自駕生活',
    en: 'Drive/Daily',
    keys: ['expressways', 'sa_pa', 'michi_no_eki', 'fuel_stations', 'ev_chargers', 'ev_energy', 'public_toilets', 'water_stations'],
    groups: [
      {
        id: 'drive_fuel',
        titleZh: '高速道路與油電補給 (SA/PA・道之駅)',
        titleEn: 'Expressways, Michi-no-Eki, Fuel & EV',
        keys: ['expressways', 'sa_pa', 'michi_no_eki', 'fuel_stations', 'ev_chargers', 'ev_energy'],
      },
      {
        id: 'daily_amen',
        titleZh: '旅途便民設施 (公廁・飲水站)',
        titleEn: 'Restrooms & Drinking Water',
        keys: ['public_toilets', 'water_stations'],
      },
    ],
  },
  {
    id: 'disaster',
    icon: Activity,
    color: '#dc2626',
    zh: '防災',
    en: 'Hazard',
    keys: ['earthquakes', 'volcanoes', 'jma_warnings', 'hazard_tsunami', 'hazard_flood', 'hazard_landslide', 'evacuation_shelters', 'nuclear', 'hospitals', 'power_grid'],
    groups: [
      { id: 'dis_live', titleZh: '即時災情', titleEn: 'Live Incidents', keys: ['earthquakes', 'volcanoes', 'jma_warnings'] },
      { id: 'dis_gsi', titleZh: '國土風險圖 (GSI)', titleEn: 'GSI Official Risk Maps', keys: ['hazard_tsunami', 'hazard_flood', 'hazard_landslide'] },
      { id: 'dis_infra', titleZh: '防災設施與能源', titleEn: 'Shelters, Nuclear & Grid', keys: ['evacuation_shelters', 'nuclear', 'hospitals', 'power_grid'] },
    ],
  },
  {
    id: 'weather',
    icon: CloudSun,
    color: '#0284c7',
    zh: '氣象',
    en: 'Weather',
    keys: ['rain_radar', 'himawari', 'amedas', 'aqi_stations', 'marine_buoys'],
    groups: [
      { id: 'met_all', titleZh: '氣象衛星・觀測・海象', titleEn: 'Radar, Satellite & Marine', keys: ['rain_radar', 'himawari', 'amedas', 'aqi_stations', 'marine_buoys'] },
    ],
  },
  {
    id: 'travel',
    icon: Flame,
    color: '#ea580c',
    zh: '觀光生活',
    en: 'City & Life',
    keys: [
      'shopping_malls', 'hotels_stays', 'convenience_stores', 'restaurants_dining', 'cafes_sweets', 'supermarkets_drugs',
      'attractions', 'onsen_ski', 'mountains', 'events', 'outdoor_trails', 'sakura_koyo',
      'shopping_districts', 'gourmet_markets', 'universities', 'live_news', 'live_webcams',
    ],
    groups: [
      {
        id: 'trv_commerce',
        titleZh: '全國商場・酒店・便利店・餐廳 (OSM 實景)',
        titleEn: 'Malls, Hotels, Konbini & Dining (OSM)',
        keys: ['shopping_malls', 'hotels_stays', 'convenience_stores', 'restaurants_dining', 'cafes_sweets', 'supermarkets_drugs'],
      },
      { id: 'trv_nature', titleZh: '名勝・溫泉・自然戶外・櫻楓', titleEn: 'Sights, Onsen, Peaks & Sakura', keys: ['attractions', 'onsen_ski', 'mountains', 'events', 'outdoor_trails', 'sakura_koyo'] },
      { id: 'trv_city', titleZh: '精選商圈・美食・大學・即時實景', titleEn: 'Featured Outlets, Food, Univ & Cams', keys: ['shopping_districts', 'gourmet_markets', 'universities', 'live_news', 'live_webcams'] },
    ],
  },
];

const LAYER_META = {
  all_railways: { zh: '全國鐵路網＋沿線車站 (OSM)', shortZh: '全國鐵路＋車站', shortEn: 'All Rail+Stns', en: 'All Japan Rail + Stations (OSM)', count: '900+線', dot: '#059669' },
  lrt_tram: { zh: '輕軌・市電・路面電車 (+車站)', shortZh: '輕軌/市電', shortEn: 'LRT/Tram', en: 'LRT, Streetcars & City Trams (+Stns)', count: '68線', dot: '#ec4899' },
  monorail_agt: { zh: '單軌電車・AGT・新交通 (+車站)', shortZh: '單軌/新交通', shortEn: 'Monorail/AGT', en: 'Monorails, Linimo, Astram & AGT (+Stns)', count: '51線', dot: '#0891b2' },
  cable_lrt_other: { zh: '索道纜車・登山鋼索鐵道 (+車站)', shortZh: '索道纜車', shortEn: 'Cableway', en: 'Ropeways, Funiculars & Cablecars (+Stns)', count: '320+線', dot: '#d97706' },
  shinkansen: { zh: '新幹線幹線＋118 車站時刻表', shortZh: '新幹線', shortEn: 'Shinkansen', en: 'Shinkansen Lines & Timetables', count: '10線', dot: '#0066cc' },
  live_trains: { zh: '全交通實時動態 (鐵路/巴士/船/機)', shortZh: '全交通動態', shortEn: 'Live All', en: 'All-System Live Vehicles', dot: '#dc2626', live: true },
  urban_rail: { zh: '都市環狀・機場特急線＋車站', shortZh: '都心機場線', shortEn: 'Urban Rail', en: 'Metro Loops & Airport Exp', count: '7線', dot: '#16a34a' },
  limited_express: { zh: 'JR 主要觀光特急走廊＋車站', shortZh: '觀光特急', shortEn: 'Lim. Exp', en: 'JR Limited Express Corridors', count: '8線', dot: '#7c3aed' },
  rail_alerts: { zh: 'Yahoo! 鐵路延誤停駛警報', shortZh: '鐵路延誤', shortEn: 'Rail Alerts', en: 'Yahoo Transit Disruptions', dot: '#ef4444', live: true },

  expressways: { zh: '高速道路・跨海大橋・隧道', shortZh: '高速道路', shortEn: 'Expressways', en: 'Expressways & Tunnels', count: '55段', dot: '#0d9488', live: true },
  sa_pa: { zh: '高速道路人氣 SA / PA 服務區', shortZh: 'SA/PA', shortEn: 'SA/PA', en: 'Top Expressway SA/PA', count: '20處', dot: '#0f766e' },
  michi_no_eki: { zh: '全國道之駅 (道の駅 OSM)', shortZh: '道之駅', shortEn: 'Michi-no-Eki', en: 'Michi-no-Eki Roadside Stations', count: '1.1k+', dot: '#d97706' },
  fuel_stations: { zh: '全國加油站 (ENEOS/出光等)', shortZh: '全國油站', shortEn: 'Fuel', en: 'Nationwide Fuel Stations (OSM)', count: '15k+', dot: '#ea580c' },
  ev_chargers: { zh: '全國 EV 充電站 (CHAdeMO/Tesla)', shortZh: 'EV充電站', shortEn: 'EV Chargers', en: 'EV Charging Stations (OSM)', count: '2.5k+', dot: '#10b981' },
  airports: { zh: '全日本商用機場＋METAR', shortZh: '機場', shortEn: 'Airports', en: 'JP Airports + METAR', count: '45座', dot: '#0369a1', live: true },
  ferries: { zh: '跨海渡輪與離島高速船航線', shortZh: '渡輪航線', shortEn: 'Ferries', en: 'Maritime Ferry Routes', count: '12條', dot: '#0284c7' },
  cruise_ports: { zh: '國際郵輪與出入境海關港', shortZh: '郵輪港', shortEn: 'Cruise Ports', en: 'International Cruise Ports', count: '18港', dot: '#1d4ed8' },
  ev_energy: { zh: '47 縣 EV 快充與參考油價', shortZh: '47縣油價', shortEn: '47 Fuel Ref', en: '47 Pref Fuel Benchmarks', count: '47縣', dot: '#059669' },

  earthquakes: { zh: 'P2P 實時地震震央與震度', shortZh: '地震', shortEn: 'Quakes', en: 'P2PQuake Live Epicenters', count: '近30次', dot: '#dc2626', live: true },
  volcanoes: { zh: '氣象廳全國活火山警戒', shortZh: '活火山', shortEn: 'Volcanoes', en: 'JMA Active Volcanoes', count: '117座', dot: '#ea580c', live: true },
  jma_warnings: { zh: 'JMA 全國特別・氣象警報', shortZh: '氣象警報', shortEn: 'Warnings', en: 'JMA Active Warnings Badges', dot: '#d97706', live: true },
  hazard_tsunami: { zh: '海嘯浸水風險圖 (GSI)', shortZh: '海嘯風險', shortEn: 'Tsunami Map', en: 'GSI Tsunami Hazard (Raster)', dot: '#0284c7', live: true },
  hazard_flood: { zh: '河川洪水浸水圖 (GSI)', shortZh: '洪水風險', shortEn: 'Flood Map', en: 'GSI Flood Hazard (Raster)', dot: '#2563eb', live: true },
  hazard_landslide: { zh: '土石流急傾斜警戒圖 (GSI)', shortZh: '土石流', shortEn: 'Landslide', en: 'GSI Landslide Hazard', dot: '#b45309', live: true },
  evacuation_shelters: { zh: '全國廣域災害避難樞紐', shortZh: '避難樞紐', shortEn: 'Shelters', en: 'Wide-Area Evacuation Sites', count: '47縣', dot: '#dc2626' },
  nuclear: { zh: '全國核電廠狀態與監測點', shortZh: '核電廠', shortEn: 'Nuclear', en: 'Nuclear Power Plants', count: '17座', dot: '#ca8a04' },
  hospitals: { zh: '基幹災害據點醫院 (DMAT)', shortZh: '災害醫院', shortEn: 'Hospitals', en: 'Disaster Base Hospitals', count: '48所', dot: '#b91c1c' },
  power_grid: { zh: '全國 10 大地域電力電網', shortZh: '電力電網', shortEn: 'Power Grid', en: '10 Regional Power Grids', count: '10區', dot: '#eab308', live: true },

  rain_radar: { zh: 'JMA 實時＋60分降水雷達', shortZh: '降水雷達', shortEn: 'Rain Radar', en: 'JMA +60m Rain Radar', dot: '#0284c7', live: true },
  himawari: { zh: '向日葵 9 號衛星紅外雲圖', shortZh: '衛星雲圖', shortEn: 'Satellite', en: 'Himawari-9 Satellite IR', dot: '#7c3aed', live: true },
  amedas: { zh: 'AMeDAS 實時氣象觀測網', shortZh: '氣象站', shortEn: 'AMeDAS', en: 'AMeDAS Live Stations', count: '250站', dot: '#0ea5e9', live: true },
  aqi_stations: { zh: '47 縣市空氣質素 AQI', shortZh: '空氣質素', shortEn: 'AQI', en: '47-Pref Live AQI / PM2.5', count: '47縣', dot: '#16a34a', live: true },
  marine_buoys: { zh: '沿岸海峽實時浪高與海溫', shortZh: '海象浪高', shortEn: 'Marine', en: 'Coastal Wave & SST', count: '20站', dot: '#0284c7', live: true },

  public_toilets: { zh: '全國公眾廁所 (含無障礙/尿布台)', shortZh: '公眾廁所', shortEn: 'Toilets', en: 'Public Toilets & Restrooms', count: '20k+', dot: '#0284c7' },
  water_stations: { zh: '免費飲水站・裝水機・天然湧泉', shortZh: '免費水站', shortEn: 'Water', en: 'Drinking Water & Springs', count: '3k+', dot: '#06b6d4' },
  shopping_malls: { zh: '全國商場・百貨・Outlets (OSM)', shortZh: '商場百貨', shortEn: 'Malls', en: 'Shopping Malls, Dept & Outlets', count: '5,992', dot: '#db2777' },
  hotels_stays: { zh: '全國酒店・商務飯店・溫泉旅館', shortZh: '酒店旅館', shortEn: 'Hotels', en: 'Hotels, Ryokan & Stays', count: '18.7k', dot: '#4f46e5' },
  convenience_stores: { zh: '全國便利商店 (7-11/Lawson/全家)', shortZh: '便利店', shortEn: 'Konbini', en: 'Convenience Stores Nationwide', count: '47.7k', dot: '#16a34a' },
  restaurants_dining: { zh: '全國餐廳・拉麵・壽司・居酒屋', shortZh: '全國餐廳', shortEn: 'Dining', en: 'Restaurants, Ramen & Izakaya', count: '130k', dot: '#ea580c' },
  cafes_sweets: { zh: '全國咖啡廳・烘焙麵包・甜點', shortZh: '咖啡甜點', shortEn: 'Cafes', en: 'Cafes, Bakeries & Sweets', count: '42.2k', dot: '#b45309' },
  supermarkets_drugs: { zh: '全國超市・藥妝・百元店・藥局', shortZh: '超市藥妝', shortEn: 'Super/Drug', en: 'Supermarkets, Drugstores & 100-Yen', count: '51.5k', dot: '#0284c7' },
  live_news: { zh: 'NHK 即時新聞空間定位', shortZh: '即時新聞', shortEn: 'NHK News', en: 'NHK Live News Pins', dot: '#4f46e5', live: true },
  live_webcams: { zh: '全國實景監察攝影機入口', shortZh: '實景鏡頭', shortEn: 'Webcams', en: 'Japan Live Webcams', count: '24處', dot: '#7c3aed', live: true },
  universities: { zh: '全國旗艦與代表大學', shortZh: '大學', shortEn: 'Universities', en: 'Flagship Universities', count: '50所', dot: '#1e3a8a' },
  shopping_districts: { zh: '主要百貨商圈 / Outlets (精選)', shortZh: '商圈Outlets', shortEn: 'Shopping', en: 'Featured Shopping & Outlets', count: '24選', dot: '#db2777' },
  gourmet_markets: { zh: '47 縣代表海鮮美食市場', shortZh: '美食市場', shortEn: 'Markets', en: 'Regional Gourmet Markets', count: '47選', dot: '#ea580c' },
  attractions: { zh: '世界遺產・天守・名勝', shortZh: '遺產名勝', shortEn: 'Sights', en: 'UNESCO, Castles & Sights', count: '82選', dot: '#2563eb' },
  onsen_ski: { zh: '名湯溫泉・72h 新雪滑雪場', shortZh: '溫泉滑雪', shortEn: 'Onsen/Ski', en: 'Onsen & Ski (+72h Snow)', count: '50選', dot: '#db2777', live: true },
  mountains: { zh: '全部國立公園＋百名山', shortZh: '國立公園', shortEn: 'Parks', en: 'National Parks & Peaks', count: '54選', dot: '#15803d' },
  events: { zh: '四季祭典・花火盛事', shortZh: '四季祭典', shortEn: 'Events', en: 'Festivals & Fireworks', count: '42選', dot: '#e11d48' },
  outdoor_trails: { zh: '單車・跑步・富士山步道', shortZh: '單車步道', shortEn: 'Trails', en: 'Cycling & Hiking Trails', count: '15條', dot: '#16a34a' },
  sakura_koyo: { zh: '47 縣櫻花花期・紅葉前線', shortZh: '櫻楓前線', shortEn: 'Sakura', en: 'Sakura & Koyo Front', count: '47縣', dot: '#db2777' },
  highway_buses: { zh: '全國高速巴士・夜行巴士路線', shortZh: '高速巴士', shortEn: 'Hwy Bus', en: 'Highway Express Buses', count: '16線', dot: '#059669' },
  domestic_flights: { zh: '日本國內航空 Trunk 航線', shortZh: '國內航線', shortEn: 'Flights', en: 'Domestic Flight Corridors', count: '18線', dot: '#0369a1' },
  city_water_transit: { zh: '水上巴士・觀光周遊巴士', shortZh: '水陸觀光', shortEn: 'Water Bus', en: 'Water & Loop Buses', count: '12線', dot: '#06b6d4' },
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
  amenityData,
  loadingAmenities,
  onEnsureAmenityLoaded,
  onFocusRailLine,
  onOpenJourneyPlanner,
  onOpenRouteSearch,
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
  totalLayerCount = 55,
}) {
  const isZh = lang === 'zh';
  const [query, setQuery] = useState('');
  const [layerFilter, setLayerFilter] = useState('');
  const [hubTab, setHubTab] = useState('rail');
  const [metricGroup, setMetricGroup] = useState('realtime');
  const [openSec, setOpenSec] = useState({ regions: false, metrics: false, basemap: false });

  useEffect(() => {
    if (query.trim().length >= 1) {
      onEnsureAllRailLoaded?.();
      onEnsureAmenityLoaded?.('michi_no_eki');
    }
  }, [query, onEnsureAllRailLoaded, onEnsureAmenityLoaded]);

  const toggleSec = (k) => setOpenSec((p) => ({ ...p, [k]: !p[k] }));
  const activeOverlayKeys = useMemo(() => Object.keys(overlays).filter((k) => overlays[k]), [overlays]);
  const activeLayerCount = activeOverlayKeys.length;
  const activeTabObj = HUB_TABS.find((t) => t.id === hubTab) || HUB_TABS[0];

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
        if (`${ln.n} ${ln.o} ${ln.alias || ''}`.toLowerCase().includes(q)) {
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
            'all_railways',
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
    JP_HIGHWAY_BUSES.forEach((b) => {
      if (`${b.zh} ${b.en} ${b.operator}`.toLowerCase().includes(q)) {
        push('poi', b.id, isZh ? b.zh : b.en, '高速巴士', { ...b, lat: b.coords[0][0], lng: b.coords[0][1], track: b.coords }, 'highway_buses', 8);
      }
    });
    JP_DOMESTIC_FLIGHTS.forEach((fl) => {
      if (`${fl.zh} ${fl.en} ${fl.fromIata} ${fl.toIata} ${fl.airlines}`.toLowerCase().includes(q)) {
        push(
          'poi',
          fl.id,
          isZh ? fl.zh : fl.en,
          '國內航線',
          { ...fl, lat: (fl.fromCoords[0] + fl.toCoords[0]) / 2, lng: (fl.fromCoords[1] + fl.toCoords[1]) / 2 },
          'domestic_flights',
          6
        );
      }
    });
    JP_CITY_WATER_TRANSIT.forEach((w) => {
      if (`${w.zh} ${w.en} ${w.operator}`.toLowerCase().includes(q)) {
        push(
          'poi',
          w.id,
          isZh ? w.zh : w.en,
          w.subMode === 'water_bus' ? '水上巴士' : '觀光巴士',
          { ...w, lat: w.coords[0][0], lng: w.coords[0][1], track: w.coords },
          'city_water_transit',
          12
        );
      }
    });
    JP_FERRIES.forEach((f) => {
      if (`${f.zh} ${f.en} ${f.operator}`.toLowerCase().includes(q)) {
        push('poi', f.id, isZh ? f.zh : f.en, '跨海渡輪', { ...f, lat: f.coords[0][0], lng: f.coords[0][1], track: f.coords }, 'ferries', 8);
      }
    });
    const scanAmenitySearch = (key, labelTag, matchRow, zoomLv = 15) => {
      const ds = amenityData?.[key];
      if (!ds?.s?.length) return;
      let hits = 0;
      for (let i = 0; i < ds.s.length && hits < 5; i++) {
        const row = ds.s[i];
        if (matchRow(row, ds)) {
          const parsed = parseAmenityRow(key, row, ds, i);
          if (parsed) {
            push('poi', parsed.id, isZh ? parsed.zh : parsed.en, labelTag, parsed, key, zoomLv);
            hits += 1;
          }
        }
      }
    };
    scanAmenitySearch('michi_no_eki', '道の駅', (r) => `${r[0]} ${r[8] || ''} 道の駅 道之駅`.toLowerCase().includes(q), 13);
    scanAmenitySearch('shopping_malls', '商場', (r, ds) => `${r[7] || ''} ${r[11] || ''} ${ds.b?.[r[3]] || ''} ${ds.t?.[r[2]] || ''}`.toLowerCase().includes(q), 15);
    scanAmenitySearch('hotels_stays', '酒店', (r, ds) => `${r[7] || ''} ${r[10] || ''} ${ds.b?.[r[3]] || ''} ${ds.t?.[r[2]] || ''}`.toLowerCase().includes(q), 15);
    scanAmenitySearch('convenience_stores', '便利店', (r, ds) => `${ds.b?.[r[2]] || ''} ${r[4] || ''}`.toLowerCase().includes(q), 16);
    scanAmenitySearch('restaurants_dining', '美食', (r, ds) => `${r[6] || ''} ${ds.c?.[r[3]] || ''} ${ds.b?.[r[4]] || ''}`.toLowerCase().includes(q), 16);
    scanAmenitySearch('cafes_sweets', '咖啡甜點', (r, ds) => `${r[5] || ''} ${ds.b?.[r[3]] || ''} ${ds.t?.[r[2]] || ''}`.toLowerCase().includes(q), 16);
    scanAmenitySearch('supermarkets_drugs', '超市藥妝', (r, ds) => `${r[5] || ''} ${ds.b?.[r[3]] || ''} ${ds.t?.[r[2]] || ''}`.toLowerCase().includes(q), 15);

    return results.slice(0, 22);
  }, [query, isZh, liveData, allRailwaysData, allStationsData, amenityData]);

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
      const railCat =
        res.item.c === 'lrt_tram' || res.item.c === 'tram_mono'
          ? 'lrt_tram'
          : res.item.c === 'mono_other'
          ? 'monorail_agt'
          : res.item.c === 'cable_ropeway'
          ? 'cable_lrt_other'
          : 'all_railways';
      onFocusRailLine?.(res.item);
      onSelectPoi({ ...res.item, zh: res.item.n, en: `${res.item.n} (${res.item.o})`, category: railCat, lat, lng }, true);
    } else if (res.type === 'all_station') {
      const firstLineName = res.item.lines?.[0];
      const matchedLn =
        firstLineName && allRailwaysData?.lines?.find((l) => l.n === firstLineName || l.rawName === firstLineName);
      if (matchedLn) {
        onFocusRailLine?.(matchedLn);
      } else {
        setOverlays((p) => ({ ...p, all_railways: true }));
      }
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

  const setGroupLayers = (keys, val) => {
    setOverlays((prev) => {
      const next = { ...prev };
      keys.forEach((k) => {
        next[k] = val;
      });
      return next;
    });
  };

  const renderLayerToggleRow = (key) => {
    const layer = LAYER_META[key];
    if (!layer) return null;
    let dynCount = layer.count;
    if (key === 'all_railways' && allRailwaysData?.lines?.length) {
      dynCount = `${allRailwaysData.lines.length}線`;
    } else if (key === 'lrt_tram' && allRailwaysData?.lines?.length) {
      const cnt = allRailwaysData.lines.filter((l) => l.c === 'lrt_tram' || l.c === 'tram_mono').length;
      dynCount = `${cnt}線`;
    } else if (key === 'monorail_agt' && allRailwaysData?.lines?.length) {
      const cnt = allRailwaysData.lines.filter((l) => l.c === 'mono_other').length;
      dynCount = `${cnt}線`;
    } else if (key === 'cable_lrt_other' && allRailwaysData?.lines?.length) {
      const spCnt = allRailwaysData.lines.filter((l) => l.c === 'cable_ropeway').length;
      dynCount = `${spCnt}線`;
    } else if (amenityData?.[key]?.meta?.count != null) {
      dynCount = `${amenityData[key].meta.count.toLocaleString()}`;
    }
    const isLoading =
      Boolean(loadingAmenities?.[key]) ||
      Boolean(
        loadingAllRail &&
          (key === 'all_railways' || key === 'lrt_tram' || key === 'monorail_agt' || key === 'cable_lrt_other')
      );
    const isOn = Boolean(overlays[key]);
    return (
      <label key={key} className={`toggle-row layer-row-card ${isOn ? 'on' : ''}`}>
        <div className="toggle-left" style={{ minWidth: 0, flex: 1 }}>
          <span style={{ width: 8, height: 8, borderRadius: 999, background: layer.dot, flexShrink: 0 }} />
          <span className="layer-row-title">{isZh ? layer.zh : layer.en}</span>
          {isLoading ? (
            <span className="toggle-count-pill">⏳</span>
          ) : (
            dynCount && <span className="toggle-count-pill num">{dynCount}</span>
          )}
          {layer.live && <span className="live-tag" style={{ flexShrink: 0 }}>LIVE</span>}
        </div>
        <span className="layer-switch">
          <input type="checkbox" checked={isOn} onChange={() => toggleLayer(key)} />
          <span className="layer-switch-track" />
        </span>
      </label>
    );
  };

  const groupedMetrics = METRICS.filter((m) => m.group === metricGroup);
  const activeMetricMeta = activeMetric !== 'none' ? METRIC_BY_KEY[activeMetric] : null;

  return (
    <aside className={`sidebar ${isOpen ? 'open' : ''}`} aria-label="Japan Map Controls">
      {/* 1. Unified Search */}
      <div className="sidebar-section">
        <div className="section-title">
          {isZh ? '全日本萬能搜尋 (車站 / 路線 / 商場 / 酒店 / 餐廳)' : 'Universal Japan Search'}
        </div>
        <div className="search-wrap">
          <Search size={14} className="search-icon" />
          <input
            type="text"
            className="search-input"
            style={{ paddingRight: query ? 28 : 10 }}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isZh ? '搜尋縣市、車站、新幹線、商場、酒店、餐廳…' : 'Search prefs, stations, malls, hotels, dining…'}
          />
          {query && (
            <button
              type="button"
              className="search-clear-btn"
              onClick={() => setQuery('')}
              aria-label={isZh ? '清除搜尋' : 'Clear search'}
            >
              <X size={13} />
            </button>
          )}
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

        <div className="quick-actions-row">
          <button
            type="button"
            className="quick-action-btn"
            onClick={() => {
              onOpenJourneyPlanner?.();
              onCloseSidebar?.();
            }}
          >
            🧭 <span>{isZh ? '乘換案內' : 'Norikae'}</span>
          </button>
          <button
            type="button"
            className={`quick-action-btn ${overlays.live_trains ? 'active' : ''}`}
            onClick={() => toggleLayer('live_trains')}
          >
            🌐 <span>{isZh ? '全交通動態' : 'Live All'}</span>
          </button>
          <button
            type="button"
            className="quick-action-btn"
            onClick={() => {
              onEnsureAllRailLoaded?.();
              onOpenRouteSearch?.();
              onCloseSidebar?.();
            }}
          >
            🔎 <span>{isZh ? '全國線搜尋' : 'All Lines'}</span>
          </button>
        </div>
      </div>

      {/* 2. Quick Scenarios (6 Clean Presets in 3x2 Grid) + Active Layer Chip Bar */}
      <div className="sidebar-section">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
          <div className="section-title" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Sparkles size={12} color="#0b5cab" />
            <span>{isZh ? '快速監察場景 (6選)' : 'Quick Scenarios (6)'}</span>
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

        {activeLayerCount > 0 && (
          <div className="active-layers-bar" aria-label={isZh ? '啟用中圖層' : 'Active Layers'}>
            {activeOverlayKeys.map((key) => {
              const meta = LAYER_META[key];
              if (!meta) return null;
              return (
                <button
                  key={key}
                  type="button"
                  className="active-layer-chip"
                  onClick={() => toggleLayer(key)}
                  title={isZh ? `關閉「${meta.zh}」` : `Disable ${meta.en}`}
                >
                  <span style={{ width: 6, height: 6, borderRadius: 999, background: meta.dot, flexShrink: 0 }} />
                  <span>{isZh ? meta.shortZh : meta.shortEn}</span>
                  <X size={10} />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Layer Hub (5 Clean Tabs + Master Live Transit + Inline 47-Layer Filter) */}
      <div className="sidebar-section">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <div className="section-title" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Activity size={13} color="#0b5cab" />
            <span>
              {isZh ? `圖層中心 (${totalLayerCount} 層 · ${activeLayerCount} 啟用)` : `Layer Hub (${totalLayerCount} · ${activeLayerCount} On)`}
            </span>
          </div>
        </div>

        <div className="layer-filter-wrap">
          <Search size={12} className="layer-filter-icon" />
          <input
            type="text"
            className="layer-filter-input"
            value={layerFilter}
            onChange={(e) => setLayerFilter(e.target.value)}
            placeholder={isZh ? `篩選 ${totalLayerCount} 圖層（商場/酒店/餐廳/輕軌/新幹線…）` : `Filter ${totalLayerCount} layers…`}
          />
          {layerFilter && (
            <button
              type="button"
              className="layer-filter-clear"
              onClick={() => setLayerFilter('')}
              aria-label="Clear filter"
            >
              <X size={12} />
            </button>
          )}
        </div>

        {layerFilter.trim().length > 0 ? (() => {
          const fq = layerFilter.trim().toLowerCase();
          const matchedKeys = Object.keys(LAYER_META).filter((k) => {
            const m = LAYER_META[k];
            return `${k} ${m.zh} ${m.en} ${m.shortZh} ${m.shortEn}`.toLowerCase().includes(fq);
          });
          return (
            <div className="toggle-list">
              {matchedKeys.length === 0 ? (
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '8px 4px', textAlign: 'center' }}>
                  {isZh ? '沒有符合關鍵字的圖層' : 'No matching layers found'}
                </div>
              ) : (
                matchedKeys.map(renderLayerToggleRow)
              )}
            </div>
          );
        })() : (
          <>
            <div className="layer-hub-tabs">
              {HUB_TABS.map((t) => {
                const Icon = t.icon;
                const countOn = t.keys.filter((k) => overlays[k]).length;
                const active = hubTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`layer-hub-tab ${active ? 'active' : ''}`}
                    onClick={() => setHubTab(t.id)}
                    style={{
                      borderColor: active ? t.color : undefined,
                      background: active ? `${t.color}14` : undefined,
                      color: active ? t.color : undefined,
                    }}
                  >
                    <Icon size={14} />
                    <span>{isZh ? t.zh : t.en}</span>
                    {countOn > 0 && (
                      <span className="num layer-hub-badge" style={{ background: t.color }}>
                        {countOn}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {hubTab === 'rail' && (() => {
              const liveActiveModes = [
                { k: 'shinkansen', zh: '新幹線' },
                { k: 'all_railways', zh: '全國鐵路' },
                { k: 'lrt_tram', zh: '輕軌/市電' },
                { k: 'monorail_agt', zh: '單軌/AGT' },
                { k: 'cable_lrt_other', zh: '索道纜車' },
                { k: 'highway_buses', zh: '高速巴士' },
                { k: 'domestic_flights', zh: '國內航班' },
                { k: 'ferries', zh: '渡輪' },
                { k: 'city_water_transit', zh: '水巴觀光' },
              ].filter((x) => overlays[x.k]);

              return (
                <label className={`live-master-card ${overlays.live_trains ? 'on' : ''}`}>
                  <div className="live-master-top">
                    <div className="live-master-title">
                      <span>🌐 {isZh ? '全交通實時動態總開關' : 'All-System Live Vehicles'}</span>
                      <span className="live-tag">LIVE</span>
                    </div>
                    <span className="layer-switch">
                      <input
                        type="checkbox"
                        checked={Boolean(overlays.live_trains)}
                        onChange={() => toggleLayer('live_trains')}
                      />
                      <span className="layer-switch-track" />
                    </span>
                  </div>
                  <div className="live-master-desc">
                    {isZh
                      ? '開啟下方任何交通圖層（新幹線／在來線／輕軌市電／單軌／纜車／高速巴士／航線／渡輪／水巴）時自動實時追蹤。'
                      : 'Automatically tracks real-time vehicles for any active transit overlay below.'}
                  </div>
                  {overlays.live_trains && (
                    <div className="live-master-pills">
                      {(liveActiveModes.length > 0 ? liveActiveModes : [{ k: 'shk_def', zh: '新幹線 (自動)' }]).map((m) => (
                        <span key={m.k} className="live-master-pill">{m.zh}</span>
                      ))}
                    </div>
                  )}
                </label>
              );
            })()}

            <div className="toggle-list">
              {activeTabObj.groups.map((grp) => (
                <div key={grp.id || grp.titleZh} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div className="layer-subgroup-hdr">
                    <span className="layer-subgroup-label" style={{ marginTop: 0 }}>
                      {isZh ? grp.titleZh : grp.titleEn}
                    </span>
                    <div className="layer-sub-actions">
                      <button
                        type="button"
                        className="layer-sub-btn"
                        onClick={() => setGroupLayers(grp.keys, true)}
                      >
                        {isZh ? '全開' : 'All On'}
                      </button>
                      <button
                        type="button"
                        className="layer-sub-btn"
                        onClick={() => setGroupLayers(grp.keys, false)}
                      >
                        {isZh ? '全關' : 'Off'}
                      </button>
                    </div>
                  </div>
                  {grp.keys.map(renderLayerToggleRow)}
                </div>
              ))}
            </div>
          </>
        )}

        {hubTab === 'rail' && overlays.all_railways && (
          <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px dashed var(--border-light)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, gap: 4, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-muted)' }}>
                {isZh
                  ? `篩選 8 大鐵道分類 (${allRailwaysData?.lines?.length || 'OSM 全線'})`
                  : `Filter 8 Rail Categories (${allRailwaysData?.lines?.length || 'OSM All'})`}
              </span>
              <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ padding: '1px 5px', fontSize: 9.8 }}
                  onClick={() => setSelectedRailCats?.(['shinkansen', 'jr', 'metro', 'private', 'third_sector', 'lrt_tram', 'cable_ropeway', 'mono_other'])}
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
                  onClick={() => setSelectedRailCats?.(['metro', 'private'])}
                >
                  {isZh ? '地鐵私鐵' : 'Metro/Priv'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ padding: '1px 5px', fontSize: 9.8 }}
                  onClick={() => setSelectedRailCats?.(['lrt_tram', 'cable_ropeway', 'mono_other'])}
                >
                  {isZh ? '纜車輕軌' : 'Cable/LRT'}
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
                { id: 'lrt_tram', zh: '輕軌/市電', en: 'LRT/Tram', color: '#ec4899' },
                { id: 'cable_ropeway', zh: '纜車', en: 'Ropeway', color: '#d97706' },
                { id: 'mono_other', zh: '單軌/其他', en: 'Monorail', color: '#0891b2' },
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
          </div>
        )}

        {hubTab === 'rail' && (overlays.shinkansen || overlays.live_trains) && (
          <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px dashed var(--border-light)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-muted)' }}>
                {isZh ? '篩選新幹線路線（沿線同步顯示車站）' : 'Filter Shinkansen Lines (+Stations)'}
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

        {hubTab === 'rail' && (
          <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px dashed var(--border-light)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <button
              type="button"
              className="btn btn-sm"
              style={{ justifyContent: 'center', fontWeight: 700, fontSize: 11.2, color: '#0b5cab' }}
              onClick={() => {
                onEnsureAllRailLoaded?.();
                onOpenRouteSearch?.();
                onCloseSidebar?.();
              }}
            >
              <Search size={12} />
              <span>
                {isZh
                  ? `搜尋全國 ${allRailwaysData?.lines?.length || '900+'} 條鐵路・纜車・輕軌路線 ›`
                  : `Search All ${allRailwaysData?.lines?.length || '900+'} Rail & Cable Lines ›`}
              </span>
            </button>

            <div style={{ fontSize: 10, color: '#64748b', lineHeight: 1.4 }}>
              {loadingAllRail
                ? isZh
                  ? '⏳ 正在載入 OpenStreetMap 日本全鐵路與纜車幾何…'
                  : '⏳ Loading OpenStreetMap Japan rail & cableway geometries…'
                : isZh
                ? `💡 「有線才有站」：開啟或聚焦路線後顯示沿線車站（支援${(allStationsData?.s?.length || 9500).toLocaleString()}站即時時刻表）`
                : `💡 Stations follow visible lines only (${(allStationsData?.s?.length || 9500).toLocaleString()} OSM stations with live JST timetables)`}
            </div>
          </div>
        )}
      </div>

      {/* 4a. Collapsible 8 Regions Quick Jump (collapsed by default) */}
      <div className="sidebar-section">
        <button
          type="button"
          className="section-title"
          onClick={() => toggleSec('regions')}
          style={{ width: '100%', border: 'none', background: 'transparent', padding: 0, margin: 0, cursor: 'pointer' }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Compass size={13} />
            {isZh ? '八大地區快速聚焦' : '8 Japan Regions'}
          </span>
          {openSec.regions ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>

        {openSec.regions && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5, marginTop: 8 }}>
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
        )}
      </div>

      {/* 4b. Collapsible Choropleth Metric Selector (collapsed by default) */}
      <div className="sidebar-section">
        <button
          type="button"
          className="section-title"
          onClick={() => toggleSec('metrics')}
          style={{ width: '100%', border: 'none', background: 'transparent', padding: 0, margin: 0, cursor: 'pointer' }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
            <Layers size={13} />
            <span>{isZh ? '47 縣市分色指標 (24項)' : '47-Pref Choropleth (24)'}</span>
            {activeMetricMeta && (
              <span className="toggle-count-pill" style={{ background: '#dbeafe', color: '#1d4ed8' }}>
                {isZh ? activeMetricMeta.label_zh : activeMetricMeta.label_en}
              </span>
            )}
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

      {/* 4c. Collapsible Basemap & Distance Measure Tool (collapsed by default) */}
      <div className="sidebar-section">
        <button
          type="button"
          className="section-title"
          onClick={() => toggleSec('basemap')}
          style={{ width: '100%', border: 'none', background: 'transparent', padding: 0, margin: 0, cursor: 'pointer' }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <MapIcon size={13} />
            {isZh ? '地圖底圖與測距工具' : 'Basemap & Measure Tool'}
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
