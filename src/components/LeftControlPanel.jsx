import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Box,
  CloudSun,
  Compass,
  Flame,
  History,
  BookOpen,
  Layers,
  Map as MapIcon,
  Navigation,
  Radio,
  Ruler,
  Search,
  ShieldAlert,
  Sparkles,
  Store,
  TrainFront,
  Trash2,
  X,
} from 'lucide-react';
import { APP_VERSION } from '../data/changelogData';
import { getFaultRankMeta } from '../services/jpGeoSeismicApi';
import { ALL_JP_EXPRESSWAYS } from '../data/expresswaysData';
import { JP_MAJOR_CITIES, JP_PREFECTURES, JP_REGIONS, REGION_BY_ID } from '../data/jpData';
import {
  JP_CRUISE_PORTS,
  JP_GOURMET_MARKETS_47,
  JP_LIMITED_EXPRESS,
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
import { ALL_SHINKANSEN_LINES, SHINKANSEN_STATION_LIST, URBAN_RAIL_LINES } from '../data/shinkansenData';
import { pickLocaleObj, pickName, tr } from '../utils/i18n';
import { parseAmenityRow } from '../utils/jpAmenityPopups';
import { jpSearchIncludes, jpStationMatchRank, normalizeJpSearch } from '../utils/jpSearch';
import { BASEMAP_OPTIONS_ALL, MAP_3D_PRESETS } from '../utils/map3dPresets';
import { METRICS, METRIC_BY_KEY } from '../utils/metrics';

const BASEMAP_OPTIONS = BASEMAP_OPTIONS_ALL;

export const SCENARIOS = [
  {
    id: 'clean',
    icon: MapIcon,
    color: '#475569',
    zh: '淨空模式',
    ja: 'クリア地図',
    en: 'Clean Map',
    descZh: '只顯示乾淨日本底圖',
    descJa: 'シンプルな淡色ベース地図',
    descEn: 'Clean basemap with zero overlays',
    metric: 'none',
    overlays: {},
  },
  {
    id: 'live_all',
    icon: Radio,
    color: '#dc2626',
    zh: '全交通動態',
    ja: '全交通ライブ',
    en: 'Live Transit All',
    descZh: '新幹線・列車・巴士・空海即時定位',
    descJa: '新幹線・列車・バス・空海ライブ',
    descEn: 'Real-time rail, bus, ferry & flight telemetry',
    metric: 'none',
    overlays: {
      shinkansen: true,
      lrt_tram: true,
      monorail_agt: true,
      live_trains: true,
      highway_buses: true,
      domestic_flights: true,
      ferries: true,
      city_water_transit: true,
    },
  },
  {
    id: 'rail_hub',
    icon: TrainFront,
    color: '#1d4ed8',
    zh: '鐵路全網轉乘',
    ja: '全国鉄道乗換',
    en: 'All Japan Rail',
    descZh: '新幹線＋全國 900+ 路線與運行延誤',
    descJa: '新幹線＋全国900+路線・運行情報',
    descEn: 'Shinkansen, 900+ OSM lines & disruption alerts',
    metric: 'none',
    overlays: {
      shinkansen: true,
      all_railways: true,
      lrt_tram: true,
      monorail_agt: true,
      cable_lrt_other: true,
      live_trains: true,
      rail_alerts: true,
    },
  },
  {
    id: 'road_trip',
    icon: Navigation,
    color: '#0d9488',
    zh: '自駕道之駅',
    ja: 'ドライブ・道の駅',
    en: 'Road Trip & EV',
    descZh: '高速道路・SA/PA・道之駅・加油充電',
    descJa: '高速道路・SA/PA・道の駅・給油EV',
    descEn: 'Expressways, Michi-no-Eki, fuel & EV hubs',
    metric: 'none',
    overlays: {
      expressways: true,
      sa_pa: true,
      michi_no_eki: true,
      fuel_stations: true,
      ev_chargers: true,
    },
  },
  {
    id: 'disaster',
    icon: ShieldAlert,
    color: '#b91c1c',
    zh: '防災與氣象',
    ja: '防災・気象監視',
    en: 'Hazard & Radar',
    descZh: '即時地震・117火山・警報・降水雷達',
    descJa: '地震・活火山・気象警報・雨雲レーダー',
    descEn: 'Live quakes, volcanoes, JMA warnings & radar',
    metric: 'none',
    overlays: {
      earthquakes: true,
      volcanoes: true,
      jma_warnings: true,
      rain_radar: true,
      evacuation_shelters: true,
    },
  },
  {
    id: 'geo_quake',
    icon: Activity,
    color: '#be123c',
    zh: '地質・地震機率',
    ja: '地質・地震確率',
    en: 'Faults & Prob',
    descZh: '30年地震機率熱圖・活斷層與海溝',
    descJa: '30年地震確率・活断層・海溝型震源',
    descEn: '30-yr J-SHIS quake probability & active faults',
    metric: 'none',
    overlays: {
      seismic_prob: true,
      active_faults: true,
    },
  },
  {
    id: 'tourism',
    icon: Sparkles,
    color: '#db2777',
    zh: '觀光賞櫻溫泉',
    ja: '観光・桜・温泉',
    en: 'Sights & Sakura',
    descZh: '名勝天守・溫泉滑雪・美食市場・櫻楓',
    descJa: '名勝・温泉スキー・市場・桜紅葉前線',
    descEn: 'UNESCO sights, onsen, markets & cherry front',
    metric: 'none',
    overlays: {
      attractions: true,
      onsen_ski: true,
      gourmet_markets: true,
      sakura_koyo: true,
      public_toilets: true,
    },
  },
  {
    id: 'city_life',
    icon: Store,
    color: '#ea580c',
    zh: '吃住買便利網',
    ja: '買物・グルメ網',
    en: 'Shop & Dine POI',
    descZh: '商場・酒店・便利店・餐廳・咖啡・藥妝',
    descJa: 'モール・ホテル・コンビニ・飲食・薬局',
    descEn: 'Malls, hotels, konbini, dining & drugstores',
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

// Clean 6-Domain Catalog covering ALL 65 overlays 1-to-1 with DEFAULT_OVERLAYS
export const HUB_TABS = [
  {
    id: 'rail',
    icon: TrainFront,
    color: '#1d4ed8',
    zh: '鐵道軌道',
    ja: '鉄道軌道',
    en: 'Railways',
    keys: [
      'live_trains',
      'shinkansen',
      'all_railways',
      'urban_rail',
      'limited_express',
      'rail_alerts',
      'lrt_tram',
      'monorail_agt',
      'cable_lrt_other',
      'rail_construction',
      'rail_planned',
    ],
    groups: [
      {
        id: 'rail_trunk',
        titleZh: '幹線・全國鐵路與機場聯絡線 (+車站)',
        titleJa: '新幹線・全国鉄道・空港線・運行情報 (+駅)',
        titleEn: 'Shinkansen, OSM Rail, Airport Links & Alerts',
        keys: ['shinkansen', 'all_railways', 'urban_rail', 'limited_express', 'rail_alerts'],
      },
      {
        id: 'rail_local',
        titleZh: '輕軌路面電車・單軌與登山纜車',
        titleJa: 'LRT路面電車・モノレール・索道ケーブル',
        titleEn: 'LRT Trams, Monorails & Cableways',
        keys: ['lrt_tram', 'monorail_agt', 'cable_lrt_other'],
      },
      {
        id: 'rail_future',
        titleZh: '興建中・規劃中鐵路 (淺灰虛線)',
        titleJa: '建設中・計画中鉄道 (薄灰破線)',
        titleEn: 'Under-Construction & Planned Railways',
        keys: ['rail_construction', 'rail_planned'],
      },
    ],
  },
  {
    id: 'mobility',
    icon: Compass,
    color: '#0d9488',
    zh: '陸海空・自駕',
    ja: '空海・車',
    en: 'Air/Sea/Drive',
    keys: [
      'airports',
      'domestic_flights',
      'ferries',
      'cruise_ports',
      'highway_buses',
      'city_water_transit',
      'expressways',
      'road_construction',
      'road_planned',
      'sa_pa',
      'michi_no_eki',
      'fuel_stations',
      'ev_chargers',
      'ev_energy',
    ],
    groups: [
      {
        id: 'air_sea_bus',
        titleZh: '航空・渡輪・郵輪與高速巴士',
        titleJa: '空港・国内線・フェリー・クルーズ・高速バス',
        titleEn: 'Airports, Flights, Ferries & Highway Buses',
        keys: ['airports', 'domestic_flights', 'ferries', 'cruise_ports', 'highway_buses', 'city_water_transit'],
      },
      {
        id: 'drive_fuel',
        titleZh: '高速道路・道之駅與油電補給',
        titleJa: '高速道路・道の駅・給油・EV充電',
        titleEn: 'Expressways, Michi-no-Eki, Fuel & EV',
        keys: ['expressways', 'sa_pa', 'michi_no_eki', 'fuel_stations', 'ev_chargers', 'ev_energy'],
      },
      {
        id: 'road_future',
        titleZh: '興建中・規劃中道路 (淺灰虛線)',
        titleJa: '建設中・計画中道路 (薄灰破線)',
        titleEn: 'Under-Construction & Planned Roads',
        keys: ['road_construction', 'road_planned'],
      },
    ],
  },
  {
    id: 'hazard',
    icon: ShieldAlert,
    color: '#dc2626',
    zh: '防災地質',
    ja: '防災地質',
    en: 'Hazard',
    keys: [
      'earthquakes',
      'volcanoes',
      'jma_warnings',
      'seismic_prob',
      'active_faults',
      'geology_map',
      'ground_amplification',
      'hazard_tsunami',
      'hazard_flood',
      'hazard_landslide',
      'evacuation_shelters',
      'hospitals',
      'nuclear',
      'power_grid',
    ],
    groups: [
      {
        id: 'dis_live',
        titleZh: '即時地震・火山・氣象警報',
        titleJa: 'リアルタイム地震・活火山・警報',
        titleEn: 'Live Quakes, Volcanoes & Warnings',
        keys: ['earthquakes', 'volcanoes', 'jma_warnings'],
      },
      {
        id: 'dis_geo',
        titleZh: '地質・活斷層與未來地震機率',
        titleJa: '地質図・活断層・今後30年地震確率',
        titleEn: 'Geology, Faults & 30-Yr Quake Prob',
        keys: ['seismic_prob', 'active_faults', 'geology_map', 'ground_amplification'],
      },
      {
        id: 'dis_gsi',
        titleZh: '國土官方風險圖 (GSI)',
        titleJa: '国土地理院 公式ハザードマップ',
        titleEn: 'GSI Official Hazard Maps',
        keys: ['hazard_tsunami', 'hazard_flood', 'hazard_landslide'],
      },
      {
        id: 'dis_infra',
        titleZh: '避難樞紐・災害醫院與電力核能',
        titleJa: '避難拠点・災害病院・原発・電力網',
        titleEn: 'Shelters, Hospitals, Nuclear & Grid',
        keys: ['evacuation_shelters', 'hospitals', 'nuclear', 'power_grid'],
      },
    ],
  },
  {
    id: 'weather',
    icon: CloudSun,
    color: '#0284c7',
    zh: '氣象海象',
    ja: '気象海象',
    en: 'Weather',
    keys: ['rain_radar', 'himawari', 'amedas', 'aqi_stations', 'marine_buoys'],
    groups: [
      {
        id: 'met_all',
        titleZh: '降水雷達・衛星・觀測・海象',
        titleJa: '降水レーダー・気象衛星・観測・海象',
        titleEn: 'Radar, Satellite, AMeDAS, AQI & Marine',
        keys: ['rain_radar', 'himawari', 'amedas', 'aqi_stations', 'marine_buoys'],
      },
    ],
  },
  {
    id: 'city_life',
    icon: Store,
    color: '#db2777',
    zh: '食住買・日常',
    ja: '買物生活',
    en: 'Shop & Life',
    keys: [
      'shopping_malls',
      'hotels_stays',
      'convenience_stores',
      'restaurants_dining',
      'cafes_sweets',
      'supermarkets_drugs',
      'public_toilets',
      'water_stations',
      'shopping_districts',
      'gourmet_markets',
    ],
    groups: [
      {
        id: 'trv_commerce',
        titleZh: '商場・酒店・便利店・餐飲 (OSM)',
        titleJa: '商業施設・ホテル・コンビニ・飲食 (OSM)',
        titleEn: 'Malls, Hotels, Konbini & Dining (OSM)',
        keys: [
          'shopping_malls',
          'hotels_stays',
          'convenience_stores',
          'restaurants_dining',
          'cafes_sweets',
          'supermarkets_drugs',
        ],
      },
      {
        id: 'daily_amen',
        titleZh: '旅途便民與代表商圈美食市場',
        titleJa: '公衆トイレ・給水・厳選商店街・市場',
        titleEn: 'Restrooms, Water, Outlets & Gourmet Markets',
        keys: ['public_toilets', 'water_stations', 'shopping_districts', 'gourmet_markets'],
      },
    ],
  },
  {
    id: 'explore',
    icon: Flame,
    color: '#ea580c',
    zh: '觀光・實況',
    ja: '観光実況',
    en: 'Explore',
    keys: [
      'checkin_castles',
      'checkin_visited',
      'attractions',
      'onsen_ski',
      'mountains',
      'sakura_koyo',
      'events',
      'outdoor_trails',
      'universities',
      'live_news',
      'live_webcams',
    ],
    groups: [
      {
        id: 'trv_checkin',
        titleZh: '日本旅遊打卡足跡 (100名城・我的足跡)',
        titleJa: '日本旅行チェックイン (100名城・訪問済)',
        titleEn: 'Japan Check-in Layers (100 Castles & My Visits)',
        keys: ['checkin_castles', 'checkin_visited'],
      },
      {
        id: 'trv_nature',
        titleZh: '名勝天守・溫泉滑雪・自然與櫻楓',
        titleJa: '世界遺産・温泉スキー・百名山・桜紅葉',
        titleEn: 'Sights, Onsen/Ski, Peaks, Sakura & Trails',
        keys: ['attractions', 'onsen_ski', 'mountains', 'sakura_koyo', 'events', 'outdoor_trails'],
      },
      {
        id: 'trv_civic',
        titleZh: '代表大學・即時新聞・實景鏡頭',
        titleJa: '主要大学・NHKニュース・ライブカメラ',
        titleEn: 'Universities, Live News & Webcams',
        keys: ['universities', 'live_news', 'live_webcams'],
      },
    ],
  },
];

export const LAYER_META = {
  checkin_castles: { zh: '日本 100 名城官方分布 (5級天守分類)', ja: '日本100名城 公式分布 (現存・復元別)', shortZh: '100名城', shortJa: '100名城', shortEn: '100 Castles', en: 'Japan 100 Famous Castles (5-Tier)', count: '100城', countJa: '100城', dot: '#d97706' },
  checkin_visited: { zh: '我的日本旅遊打卡足跡 (跨34模組)', ja: 'マイチェックイン足跡 (全34モジュール)', shortZh: '我的足跡', shortJa: 'マイ足跡', shortEn: 'My Visits', en: 'My Personal Check-in Footprint', count: '個人', countJa: '個人', dot: '#059669' },
  all_railways: { zh: '全國鐵路網＋沿線車站 (OSM)', ja: '全国鉄道路線網＋駅 (OSM)', shortZh: '全國鐵路＋車站', shortJa: '全国鉄道+駅', shortEn: 'All Rail+Stns', en: 'All Japan Rail + Stations (OSM)', count: '997線', countJa: '997線', dot: '#059669' },
  lrt_tram: { zh: '輕軌・市電・路面電車 (+車站)', ja: 'LRT・路面電車・市電 (+駅)', shortZh: '輕軌/市電', shortJa: 'LRT/路面電車', shortEn: 'LRT/Tram', en: 'LRT, Streetcars & City Trams (+Stns)', count: '68線', dot: '#ec4899' },
  monorail_agt: { zh: '單軌電車・AGT・新交通 (+車站)', ja: 'モノレール・AGT・新交通 (+駅)', shortZh: '單軌/新交通', shortJa: 'モノレール', shortEn: 'Monorail/AGT', en: 'Monorails, Linimo, Astram & AGT (+Stns)', count: '33線', dot: '#0891b2' },
  cable_lrt_other: { zh: '索道纜車・登山鋼索鐵道 (+車站)', ja: 'ロープウェイ・ケーブルカー (+駅)', shortZh: '索道纜車', shortJa: '索道・ケーブル', shortEn: 'Cableway', en: 'Ropeways, Funiculars & Cablecars (+Stns)', count: '322線', dot: '#d97706' },
  rail_construction: { zh: '興建中鐵路 (淺灰虛線)', ja: '建設中鉄道 (薄灰破線)', shortZh: '興建中鐵路', shortJa: '建設中鉄道', shortEn: 'Rail Build', en: 'Under-Construction Railways', count: '38項', countJa: '38件', dot: '#94a3b8', dashed: true },
  rail_planned: { zh: '規劃中鐵路 (淺灰虛線)', ja: '計画中鉄道 (薄灰破線)', shortZh: '規劃中鐵路', shortJa: '計画中鉄道', shortEn: 'Rail Plan', en: 'Planned Railways', count: '23項', countJa: '23件', dot: '#a1a1aa', dashed: true },
  shinkansen: { zh: '新幹線＋118 車站時刻表', ja: '新幹線 全10路線＋118駅時刻表', shortZh: '新幹線', shortJa: '新幹線', shortEn: 'Shinkansen', en: 'Shinkansen Lines & Timetables', count: '10線', dot: '#1d4ed8' },
  live_trains: { zh: '全交通實時動態 (鐵路/巴士/船/機)', ja: '全交通リアルタイム位置 (鉄道/バス/船/機)', shortZh: '全交通動態', shortJa: '全交通ライブ', shortEn: 'Live All', en: 'All-System Live Vehicles', dot: '#dc2626', live: true },
  urban_rail: { zh: '都市環狀・全國機場聯絡鐵道＋車站', ja: '都市環状・全国空港連絡鉄道 (+駅)', shortZh: '都心機場線', shortJa: '都市・空港線', shortEn: 'Urban Rail', en: 'Urban Loops & All Airport Rail Links', count: '16線', dot: '#16a34a' },
  limited_express: { zh: 'JR 主要觀光特急走廊＋車站', ja: 'JR 主な特急列車・観光特急 (+駅)', shortZh: '觀光特急', shortJa: 'JR特急列車', shortEn: 'Lim. Exp', en: 'JR Limited Express Corridors', count: '8線', dot: '#7c3aed' },
  rail_alerts: { zh: 'Yahoo! 鐵路延誤停駛警報', ja: 'Yahoo! 路線運行情報・遅延', shortZh: '鐵路延誤', shortJa: '列車運行情報', shortEn: 'Rail Alerts', en: 'Yahoo Transit Disruptions', dot: '#ef4444', live: true },

  expressways: { zh: '高速道路・跨海大橋・隧道', ja: '高速道路・海峡大橋・トンネル', shortZh: '高速道路', shortJa: '高速道路', shortEn: 'Expressways', en: 'Expressways & Tunnels', count: '55段', dot: '#0d9488', live: true },
  road_construction: { zh: '興建中道路 (淺灰虛線)', ja: '建設中道路 (薄灰破線)', shortZh: '興建中道路', shortJa: '建設中道路', shortEn: 'Road Build', en: 'Under-Construction Roads & Expressways', count: '184項', countJa: '184件', dot: '#9ca3af', dashed: true },
  road_planned: { zh: '規劃中道路 (淺灰虛線)', ja: '計画中道路 (薄灰破線)', shortZh: '規劃中道路', shortJa: '計画中道路', shortEn: 'Road Plan', en: 'Planned Roads & Expressways', count: '77項', countJa: '77件', dot: '#b0b7c3', dashed: true },
  sa_pa: { zh: '高速道路人氣 SA / PA 服務區', ja: '高速道路 SA・PA サービスエリア', shortZh: 'SA/PA', shortJa: 'SA/PA', shortEn: 'SA/PA', en: 'Top Expressway SA/PA', count: '20處', countJa: '20ヶ所', dot: '#0f766e' },
  michi_no_eki: { zh: '全國道之駅 (道の駅 OSM)', ja: '全国 道の駅 (OSM)', shortZh: '道之駅', shortJa: '道の駅', shortEn: 'Michi-no-Eki', en: 'Michi-no-Eki Roadside Stations', count: '1.1k+', dot: '#d97706' },
  fuel_stations: { zh: '全國加油站 (ENEOS/出光等)', ja: '全国ガソリンスタンド (ENEOS等)', shortZh: '全國油站', shortJa: 'ガソリン', shortEn: 'Fuel', en: 'Nationwide Fuel Stations (OSM)', count: '15k+', dot: '#ea580c' },
  ev_chargers: { zh: '全國 EV 充電站 (CHAdeMO/Tesla)', ja: '全国 EV充電スポット (CHAdeMO/Tesla)', shortZh: 'EV充電站', shortJa: 'EV充電', shortEn: 'EV Chargers', en: 'EV Charging Stations (OSM)', count: '1.0k+', dot: '#10b981' },
  airports: { zh: '全日本商用機場＋METAR', ja: '全国主要空港＋METAR気象', shortZh: '機場', shortJa: '空港', shortEn: 'Airports', en: 'JP Airports + METAR', count: '46座', countJa: '46空港', dot: '#0369a1', live: true },
  ferries: { zh: '跨海渡輪與離島高速船航線', ja: '長距離フェリー・離島航路', shortZh: '渡輪航線', shortJa: 'フェリー', shortEn: 'Ferries', en: 'Maritime Ferry Routes', count: '12條', countJa: '12航路', dot: '#0284c7' },
  cruise_ports: { zh: '國際郵輪與出入境海關港', ja: '国際クルーズ船・国際港', shortZh: '郵輪港', shortJa: 'クルーズ港', shortEn: 'Cruise Ports', en: 'International Cruise Ports', count: '18港', dot: '#1d4ed8' },
  ev_energy: { zh: '47 縣 EV 快充與參考油價', ja: '47都道府県 燃料価格・EV充電', shortZh: '47縣油價', shortJa: '都道府県燃価', shortEn: '47 Fuel Ref', en: '47 Pref Fuel Benchmarks', count: '47縣', countJa: '47県', dot: '#059669' },

  earthquakes: { zh: 'P2P 實時地震震央與震度', ja: 'P2P 地震震源・リアルタイム震度', shortZh: '地震', shortJa: '地震震度', shortEn: 'Quakes', en: 'P2PQuake Live Epicenters', count: '近30次', countJa: '直近30件', dot: '#dc2626', live: true },
  volcanoes: { zh: '氣象廳全國活火山警戒', ja: '気象庁 全国活火山・噴火警戒', shortZh: '活火山', shortJa: '活火山', shortEn: 'Volcanoes', en: 'JMA Active Volcanoes', count: '117座', countJa: '117火山', dot: '#ea580c', live: true },
  jma_warnings: { zh: 'JMA 全國特別・氣象警報', ja: '気象庁 全国特別・気象警報', shortZh: '氣象警報', shortJa: '気象警報', shortEn: 'Warnings', en: 'JMA Active Warnings Badges', dot: '#d97706', live: true },
  hazard_tsunami: { zh: '海嘯浸水風險圖 (GSI)', ja: '津波浸水想定ハザードマップ (GSI)', shortZh: '海嘯風險', shortJa: '津波ハザード', shortEn: 'Tsunami Map', en: 'GSI Tsunami Hazard (Raster)', dot: '#0284c7', live: true },
  hazard_flood: { zh: '河川洪水浸水圖 (GSI)', ja: '洪水浸水想定区域図 (GSI)', shortZh: '洪水風險', shortJa: '洪水ハザード', shortEn: 'Flood Map', en: 'GSI Flood Hazard (Raster)', dot: '#2563eb', live: true },
  hazard_landslide: { zh: '土石流急傾斜警戒圖 (GSI)', ja: '土砂災害警戒区域図 (GSI)', shortZh: '土石流', shortJa: '土砂災害', shortEn: 'Landslide', en: 'GSI Landslide Hazard', dot: '#b45309', live: true },
  seismic_prob: { zh: '未來30年地震機率熱圖 (J-SHIS Y2024)', ja: '今後30年地震動予測確率 (J-SHIS Y2024)', shortZh: '30年地震機率', shortJa: '30年地震確率', shortEn: '30y Quake Prob', en: '30-Yr Quake Probability (NIED J-SHIS)', count: '47縣+250m', countJa: '47県+250m', dot: '#be123c', live: true },
  active_faults: { zh: '活斷層帯・海溝地震震源 (149+10)', ja: '主要活断層帯・海溝型震源域 (149+10)', shortZh: '活斷層・海溝', shortJa: '活断層・海溝', shortEn: 'Faults & Trenches', en: 'Active Faults & Subduction Zones', count: '159條/區', countJa: '159件', dot: '#dc2626', live: true },
  geology_map: { zh: '日本全國無縫地質圖 (產綜研 GSJ V2)', ja: '全国シームレス地質図 (産総研 GSJ V2)', shortZh: '全國地質圖', shortJa: '全国地質図', shortEn: 'Geology Map', en: 'Seamless Geological Map (AIST GSJ V2)', count: '250m探測', countJa: '250m照会', dot: '#0f766e', live: true },
  ground_amplification: { zh: '表層地盤增幅率 ARV (J-SHIS V4)', ja: '表層地盤増幅率 ARV (J-SHIS V4)', shortZh: '地盤增幅率', shortJa: '地盤増幅率', shortEn: 'Ground Amp ARV', en: 'Surface Ground Amplification (NIED V4)', count: '250m ARV', countJa: '250m ARV', dot: '#b45309', live: true },
  evacuation_shelters: { zh: '全國廣域災害避難樞紐', ja: '広域防災避難拠点', shortZh: '避難樞紐', shortJa: '避難拠点', shortEn: 'Shelters', en: 'Wide-Area Evacuation Sites', count: '47縣', countJa: '47県', dot: '#dc2626' },
  nuclear: { zh: '全國核電廠狀態與監測點', ja: '原子力発電所・モニタリング', shortZh: '核電廠', shortJa: '原子力発電所', shortEn: 'Nuclear', en: 'Nuclear Power Plants', count: '17座', countJa: '17ヶ所', dot: '#ca8a04' },
  hospitals: { zh: '基幹災害據點醫院 (DMAT)', ja: '災害拠点病院 (DMAT)', shortZh: '災害醫院', shortJa: '災害病院', shortEn: 'Hospitals', en: 'Disaster Base Hospitals', count: '48所', countJa: '48病院', dot: '#b91c1c' },
  power_grid: { zh: '全國 10 大地域電力電網', ja: '全国 10電力系統エリア (50/60Hz)', shortZh: '電力電網', shortJa: '電力系統', shortEn: 'Power Grid', en: '10 Regional Power Grids', count: '10區', countJa: '10エリア', dot: '#eab308', live: true },

  rain_radar: { zh: 'JMA 實時＋60分降水雷達', ja: '気象庁 高解像度降水ナウキャスト', shortZh: '降水雷達', shortJa: '雨雲レーダー', shortEn: 'Rain Radar', en: 'JMA +60m Rain Radar', dot: '#0284c7', live: true },
  himawari: { zh: '向日葵 9 號衛星紅外雲圖', ja: 'ひまわり9号 気象衛星赤外雲画像', shortZh: '衛星雲圖', shortJa: 'ひまわり衛星', shortEn: 'Satellite', en: 'Himawari-9 Satellite IR', dot: '#7c3aed', live: true },
  amedas: { zh: 'AMeDAS 實時氣象觀測網', ja: 'アメダス (AMeDAS) リアルタイム観測', shortZh: '氣象站', shortJa: 'アメダス', shortEn: 'AMeDAS', en: 'AMeDAS Live Stations', count: '250站', countJa: '250地点', dot: '#0ea5e9', live: true },
  aqi_stations: { zh: '47 縣市空氣質素 AQI', ja: '47都道府県 空気質指数 AQI', shortZh: '空氣質素', shortJa: '空気質 AQI', shortEn: 'AQI', en: '47-Pref Live AQI / PM2.5', count: '47縣', countJa: '47県', dot: '#16a34a', live: true },
  marine_buoys: { zh: '沿岸海峽實時浪高與海溫', ja: '沿岸海峡 波浪・海面水温', shortZh: '海象浪高', shortJa: '海象・波浪', shortEn: 'Marine', en: 'Coastal Wave & SST', count: '20站', countJa: '20地点', dot: '#0284c7', live: true },

  public_toilets: { zh: '全國公眾廁所 (含無障礙/尿布台)', ja: '全国 公衆トイレ (多機能・おむつ台)', shortZh: '公眾廁所', shortJa: '公衆トイレ', shortEn: 'Toilets', en: 'Public Toilets & Restrooms', count: '29.5k', dot: '#0284c7' },
  water_stations: { zh: '免費飲水站・裝水機・天然湧泉', ja: '無料給水スポット・湧水・名水', shortZh: '免費水站', shortJa: '無料給水所', shortEn: 'Water', en: 'Drinking Water & Springs', count: '9.4k', dot: '#06b6d4' },
  shopping_malls: { zh: '全國商場・百貨・Outlets (OSM)', ja: '全国 ショッピングモール・百貨店 (OSM)', shortZh: '商場百貨', shortJa: 'ショッピングモール', shortEn: 'Malls', en: 'Shopping Malls, Dept & Outlets', count: '5,992', dot: '#db2777' },
  hotels_stays: { zh: '全國酒店・商務飯店・溫泉旅館', ja: '全国 ホテル・ビジネスホテル・温泉旅館', shortZh: '酒店旅館', shortJa: 'ホテル・旅館', shortEn: 'Hotels', en: 'Hotels, Ryokan & Stays', count: '18.7k', dot: '#4f46e5' },
  convenience_stores: { zh: '全國便利商店 (7-11/Lawson/全家)', ja: '全国 コンビニ (セブン/ローソン/ファミマ)', shortZh: '便利店', shortJa: 'コンビニ', shortEn: 'Konbini', en: 'Convenience Stores Nationwide', count: '47.7k', dot: '#16a34a' },
  restaurants_dining: { zh: '全國餐廳・拉麵・壽司・居酒屋', ja: '全国 レストラン・ラーメン・寿司・居酒屋', shortZh: '全國餐廳', shortJa: 'レストラン・グルメ', shortEn: 'Dining', en: 'Restaurants, Ramen & Izakaya', count: '130k', dot: '#ea580c' },
  cafes_sweets: { zh: '全國咖啡廳・烘焙麵包・甜點', ja: '全国 カフェ・ベーカリー・スイーツ', shortZh: '咖啡甜點', shortJa: 'カフェ・スイーツ', shortEn: 'Cafes', en: 'Cafes, Bakeries & Sweets', count: '42.2k', dot: '#b45309' },
  supermarkets_drugs: { zh: '全國超市・藥妝・百元店・藥局', ja: '全国 スーパー・ドラッグストア・100円ショップ', shortZh: '超市藥妝', shortJa: 'スーパー・薬局', shortEn: 'Super/Drug', en: 'Supermarkets, Drugstores & 100-Yen', count: '51.5k', dot: '#0284c7' },
  live_news: { zh: 'NHK 即時新聞空間定位', ja: 'NHK リアルタイムニュース', shortZh: '即時新聞', shortJa: 'NHKニュース', shortEn: 'NHK News', en: 'NHK Live News Pins', dot: '#4f46e5', live: true },
  live_webcams: { zh: '全國實景監察攝影機入口', ja: '全国 ライブカメラリンク', shortZh: '實景鏡頭', shortJa: 'ライブカメラ', shortEn: 'Webcams', en: 'Japan Live Webcams', count: '24處', countJa: '24ヶ所', dot: '#7c3aed', live: true },
  universities: { zh: '全國旗艦與代表大學', ja: '全国主要大学キャンパス', shortZh: '大學', shortJa: '主要大学', shortEn: 'Universities', en: 'Flagship Universities', count: '50所', countJa: '50大学', dot: '#1e3a8a' },
  shopping_districts: { zh: '主要百貨商圈 / Outlets (精選)', ja: '主要百貨店・アウトレット (厳選)', shortZh: '商圈Outlets', shortJa: '百貨・アウトレット', shortEn: 'Shopping', en: 'Featured Shopping & Outlets', count: '24選', dot: '#db2777' },
  gourmet_markets: { zh: '47 縣代表海鮮美食市場', ja: '47都道府県 代表海鮮・市場グルメ', shortZh: '美食市場', shortJa: '市場グルメ', shortEn: 'Markets', en: 'Regional Gourmet Markets', count: '47選', dot: '#ea580c' },
  attractions: { zh: '世界遺產・天守・名勝', ja: '世界遺産・名城天守・観光名所', shortZh: '遺產名勝', shortJa: '世界遺産・名所', shortEn: 'Sights', en: 'UNESCO, Castles & Sights', count: '82選', dot: '#2563eb' },
  onsen_ski: { zh: '名湯溫泉・72h 新雪滑雪場', ja: '名湯温泉・72時間降雪スキー場', shortZh: '溫泉滑雪', shortJa: '温泉・スキー場', shortEn: 'Onsen/Ski', en: 'Onsen & Ski (+72h Snow)', count: '50選', dot: '#db2777', live: true },
  mountains: { zh: '全部國立公園＋百名山', ja: '国立公園・日本百名山', shortZh: '國立公園', shortJa: '国立公園・名山', shortEn: 'Parks', en: 'National Parks & Peaks', count: '54選', dot: '#15803d' },
  events: { zh: '四季祭典・花火盛事', ja: '四季の祭り・花火大会', shortZh: '四季祭典', shortJa: '祭り・花火', shortEn: 'Events', en: 'Festivals & Fireworks', count: '42選', dot: '#e11d48' },
  outdoor_trails: { zh: '單車・跑步・富士山步道', ja: 'サイクリング・ランニング・登山道', shortZh: '單車步道', shortJa: 'アウトドア道', shortEn: 'Trails', en: 'Cycling & Hiking Trails', count: '15條', countJa: '15コース', dot: '#16a34a' },
  sakura_koyo: { zh: '47 縣櫻花花期・紅葉前線', ja: '47都道府県 桜開花・紅葉前線', shortZh: '櫻楓前線', shortJa: '桜・紅葉前線', shortEn: 'Sakura', en: 'Sakura & Koyo Front', count: '47縣', countJa: '47県', dot: '#db2777' },
  highway_buses: { zh: '全國高速巴士・夜行巴士路線', ja: '全国高速バス・夜行バス路線', shortZh: '高速巴士', shortJa: '高速バス', shortEn: 'Hwy Bus', en: 'Highway Express Buses', count: '16線', dot: '#059669' },
  domestic_flights: { zh: '日本國內航空 Trunk 航線', ja: '日本国内線 主要航空路線', shortZh: '國內航線', shortJa: '国内航空路線', shortEn: 'Flights', en: 'Domestic Flight Corridors', count: '18線', dot: '#0369a1' },
  city_water_transit: { zh: '水上巴士・觀光周遊巴士', ja: '水上バス・観光周遊バス', shortZh: '水陸觀光', shortJa: '水上・周遊バス', shortEn: 'Water Bus', en: 'Water & Loop Buses', count: '12線', dot: '#06b6d4' },
};

export default function LeftControlPanel({
  lang,
  isOpen,
  isDesktopCollapsed = false,
  focusSearchSignal = 0,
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
  futureInfraData = null,
  loadingFutureInfra = false,
  onEnsureFutureInfraLoaded,
  loadingAllRail,
  onEnsureAllRailLoaded,
  onEnsureSearchDataLoaded,
  railGeo,
  amenityData,
  loadingAmenities,
  onEnsureAmenityLoaded,
  onFocusRailLine,
  onOpenRouteSearch,
  activeScenario,
  onApplyScenario,
  onClearAllLayers,
  onSelectPrefecture,
  onFlyTo,
  onSelectPoi,
  onSelectShinkansenStation,
  liveData,
  transitLive = null,
  onCloseSidebar,
  onOpenChangelog,
  measureMode,
  setMeasureMode,
  geoSeismicData = null,
  totalLayerCount = 65,
  mapMode = '2d',
  setMapMode,
  onFly3DPreset,
}) {
  const [query, setQuery] = useState('');
  const [layerFilter, setLayerFilter] = useState('');
  const [sidebarTab, setSidebarTab] = useState('layers'); // 'layers' | 'presets' | 'map_tools'
  const [hubTab, setHubTab] = useState('rail');
  const [metricGroup, setMetricGroup] = useState('realtime');
  const searchInputRef = useRef(null);

  useEffect(() => {
    if (query.trim().length >= 1) {
      if (onEnsureSearchDataLoaded) onEnsureSearchDataLoaded();
      else {
        onEnsureAllRailLoaded?.();
        onEnsureFutureInfraLoaded?.();
        onEnsureAmenityLoaded?.('michi_no_eki');
      }
    }
  }, [query, onEnsureSearchDataLoaded, onEnsureAllRailLoaded, onEnsureFutureInfraLoaded, onEnsureAmenityLoaded]);

  useEffect(() => {
    if (focusSearchSignal > 0 && isOpen) {
      const tid = setTimeout(() => searchInputRef.current?.focus(), 60);
      return () => clearTimeout(tid);
    }
    return undefined;
  }, [focusSearchSignal, isOpen]);

  const activeOverlayKeys = useMemo(() => Object.keys(overlays).filter((k) => overlays[k]), [overlays]);
  const activeLayerCount = activeOverlayKeys.length;
  const activeTabObj = HUB_TABS.find((t) => t.id === hubTab) || HUB_TABS[0];

  const searchResults = useMemo(() => {
    const nq = normalizeJpSearch(query, { stripStationSuffix: true });
    if (!nq) return [];
    const results = [];

    const push = (type, id, title, sub, item, layerKey = null, zoom = 11, rank = 2) => {
      results.push({ type, id, title, sub, item, layerKey, zoom, rank });
    };

    JP_PREFECTURES.forEach((p) => {
      const hay = `${p.name_zh} ${p.name_ja} ${p.name_en} ${p.capital_zh} ${p.capital_en}`;
      if (jpSearchIncludes(hay, query)) {
        const rank = jpStationMatchRank([p.name_zh, p.name_ja, p.name_en, p.capital_zh], query);
        push(
          'pref',
          `pref_${p.id}`,
          pickName(p, lang),
          pickName(REGION_BY_ID[p.regionId], lang),
          p,
          null,
          8,
          rank >= 0 ? rank : 2
        );
      }
    });

    JP_MAJOR_CITIES.forEach((c) => {
      if (jpSearchIncludes(`${c.zh} ${c.ja || ''} ${c.en}`, query)) {
        const rank = jpStationMatchRank([c.zh, c.ja, c.en], query);
        push(
          'city',
          `city_${c.id}`,
          pickName(c, lang),
          tr(lang, '主要都市', '主要都市', 'City'),
          c,
          null,
          12,
          rank >= 0 ? rank : 2
        );
      }
    });

    SHINKANSEN_STATION_LIST.forEach((st) => {
      if (jpSearchIncludes(`${st.zh} ${st.ja || ''} ${st.en}`, query)) {
        const rank = jpStationMatchRank([st.zh, st.ja, st.en], query);
        const stDisp = pickName(st, lang);
        push(
          'shinkansen',
          `st_${st.id}`,
          lang === 'en' ? st.en : `${stDisp} (${st.en})`,
          tr(lang, '新幹線站', '新幹線駅', 'Shinkansen Stn'),
          st,
          'shinkansen',
          11,
          rank >= 0 ? rank : 1
        );
      }
    });

    URBAN_RAIL_LINES.forEach((u) => {
      if (jpSearchIncludes(`${u.zh} ${u.ja || ''} ${u.en} ${u.code}`, query)) {
        const geoPts = railGeo?.urban?.[u.code]?.continuous;
        const trackPts = geoPts?.length >= 2 ? geoPts : u.coords || [];
        const midPt = trackPts[Math.floor(trackPts.length / 2)] || [35.68, 139.77];
        const rank = jpStationMatchRank([u.zh, u.ja, u.en], query);
        push(
          'urban_rail',
          `urb_${u.code}`,
          pickName(u, lang),
          tr(lang, '都市・機場線', '都市・空港連絡線', 'Urban/Airport Rail'),
          { ...u, lat: midPt[0], lng: midPt[1], track: trackPts, category: 'urban_rail' },
          'urban_rail',
          11,
          rank >= 0 ? rank : 1
        );
      }
    });

    JP_LIMITED_EXPRESS.forEach((l) => {
      if (jpSearchIncludes(`${l.zh} ${l.ja || ''} ${l.en} ${l.id}`, query)) {
        const geoPts = railGeo?.limited_express?.[l.id]?.continuous;
        const trackPts = geoPts?.length >= 2 ? geoPts : l.coords || [];
        const midPt = trackPts[Math.floor(trackPts.length / 2)] || [35.0, 135.75];
        const rank = jpStationMatchRank([l.zh, l.ja, l.en], query);
        push(
          'limited_express',
          `lex_${l.id}`,
          pickName(l, lang),
          tr(lang, 'JR 觀光特急', 'JR 特急列車', 'JR Ltd Express'),
          { ...l, lat: midPt[0], lng: midPt[1], track: trackPts, category: 'limited_express' },
          'limited_express',
          9,
          rank >= 0 ? rank : 1
        );
      }
    });

    if (allRailwaysData?.lines) {
      const lineMatches = [];
      for (const ln of allRailwaysData.lines) {
        const hay = `${ln.n} ${ln.rawName || ''} ${ln.o} ${ln.alias || ''}`;
        if (!jpSearchIncludes(hay, query)) continue;
        const rank = jpStationMatchRank([ln.n, ln.rawName, ln.alias, `${ln.o}${ln.n}`], query);
        lineMatches.push({ ln, rank: rank >= 0 ? rank : 2 });
      }
      lineMatches.sort((a, b) => a.rank - b.rank || (b.ln.st || 0) - (a.ln.st || 0));
      lineMatches.slice(0, 8).forEach(({ ln, rank }) => {
        push(
          'rail_line',
          ln.id,
          ln.n,
          `${ln.o} · ${ln.st}${tr(lang, '站', '駅', ' stns')}`,
          ln,
          'all_railways',
          10,
          rank
        );
      });
    }

    if (allStationsData?.s) {
      const { o: opsArr, l: linesArr, s: stArr } = allStationsData;
      const stMatches = [];
      for (let i = 0; i < stArr.length; i++) {
        const row = stArr[i];
        const sname = row[0];
        const nameEn = row[6] || '';
        const lineNames = (row[3] || []).map((li) => linesArr[li]).filter(Boolean);
        let rank = jpStationMatchRank([sname, nameEn, `${sname}駅`], query);
        if (rank < 0) {
          if (jpSearchIncludes(`${sname} ${nameEn} ${lineNames[0] || ''}`, query)) {
            rank = 2;
          } else {
            continue;
          }
        }
        stMatches.push({ i, row, sname, nameEn, lineNames, rank });
      }
      stMatches.sort(
        (a, b) => a.rank - b.rank || (b.row[3]?.length || 0) - (a.row[3]?.length || 0)
      );
      stMatches.slice(0, 10).forEach(({ i, row, sname, nameEn, lineNames, rank }) => {
        const opNames = (row[4] || []).map((oi) => opsArr[oi]).filter(Boolean);
        push(
          'all_station',
          `allst_${i}`,
          lang === 'en' && nameEn ? `${nameEn} Station (${sname})` : `${sname}駅${nameEn ? ` (${nameEn})` : ''}`,
          `${lineNames.slice(0, 2).join('・')} (${opNames[0] || ''})`,
          {
            id: `allst_${i}`,
            zh: `${sname}駅`,
            ja: `${sname}駅`,
            en: nameEn ? `${nameEn} Station` : `${sname} Station`,
            lat: row[1],
            lng: row[2],
            lines: lineNames,
            ops: opNames,
            category: 'all_rail_stations',
          },
          'all_railways',
          13,
          rank
        );
      });
    }

    ALL_JP_AIRPORTS.forEach((ap) => {
      if (jpSearchIncludes(`${ap.zh} ${ap.ja || ''} ${ap.en} ${ap.iata} ${ap.icao}`, query)) {
        const rank = jpStationMatchRank([ap.iata, ap.zh, ap.ja, ap.en], query);
        push(
          'poi',
          `ap_${ap.icao}`,
          `${ap.iata} · ${pickName(ap, lang)}`,
          tr(lang, '機場', '空港', 'Airport'),
          ap,
          'airports',
          11,
          rank >= 0 ? rank : 2
        );
      }
    });

    (liveData?.volcanoes || []).forEach((v) => {
      if (jpSearchIncludes(`${v.zh} ${v.ja || ''} ${v.en}`, query)) {
        push('poi', v.id, `${pickName(v, lang)} (${v.en})`, tr(lang, `火山 Lv${v.alertLevel}`, `火山 レベル${v.alertLevel}`, `Volcano Lv${v.alertLevel}`), v, 'volcanoes', 11, 2);
      }
    });
    ALL_JP_ATTRACTIONS.forEach((a) => {
      if (jpSearchIncludes(`${a.zh} ${a.ja || ''} ${a.en}`, query)) {
        push('poi', a.id, pickName(a, lang), a.unesco ? tr(lang, '世界遺產', '世界遺産', 'UNESCO') : tr(lang, '名勝/城堡', '名所・城郭', 'Sight/Castle'), a, 'attractions', 12, 2);
      }
    });
    ALL_JP_PARKS_MOUNTAINS.forEach((m) => {
      if (jpSearchIncludes(`${m.zh} ${m.ja || ''} ${m.en}`, query)) {
        push('poi', m.id, pickName(m, lang), tr(lang, '國立公園/名山', '国立公園・百名山', 'Park/Mountain'), m, 'mountains', 10, 2);
      }
    });
    ALL_JP_ONSEN_SKI.forEach((o) => {
      if (jpSearchIncludes(`${o.zh} ${o.ja || ''} ${o.en}`, query)) {
        push('poi', o.id, pickName(o, lang), o.cat === 'ski' ? tr(lang, '滑雪場', 'スキー場', 'Ski Resort') : tr(lang, '溫泉鄉', '温泉郷', 'Onsen'), o, 'onsen_ski', 11, 2);
      }
    });
    ALL_JP_EXPRESSWAYS.forEach((e) => {
      if (jpSearchIncludes(`${e.zh} ${e.ja || ''} ${e.en} ${e.routeCode}`, query)) {
        const pts = e.coords || [];
        const midPt = pts[Math.floor(pts.length / 2)] || [35.3, 138.9];
        const rank = jpStationMatchRank([e.routeCode, e.zh, e.ja, e.en], query);
        push(
          'poi',
          e.id,
          pickName(e, lang),
          tr(lang, '高速道路', '高速道路', 'Expressway'),
          { ...e, lat: midPt[0], lng: midPt[1] },
          'expressways',
          8,
          rank >= 0 ? rank : 1
        );
      }
    });
    JP_UNIVERSITIES_47.forEach((u) => {
      if (jpSearchIncludes(`${u.zh} ${u.ja || ''} ${u.en}`, query)) {
        push('poi', u.id, pickName(u, lang), tr(lang, '大學', '大学', 'University'), u, 'universities', 12, 2);
      }
    });
    JP_SHOPPING_OUTLETS.forEach((s) => {
      if (jpSearchIncludes(`${s.zh} ${s.ja || ''} ${s.en}`, query)) {
        push('poi', s.id, pickName(s, lang), tr(lang, '商圈/Outlet', '百貨・アウトレット', 'Shopping'), s, 'shopping_districts', 13, 2);
      }
    });
    JP_GOURMET_MARKETS_47.forEach((g) => {
      if (jpSearchIncludes(`${g.zh} ${g.ja || ''} ${g.en}`, query)) {
        push('poi', g.id, pickName(g, lang), tr(lang, '美食市場', 'グルメ市場', 'Market'), g, 'gourmet_markets', 12, 2);
      }
    });
    JP_SA_PA.forEach((sa) => {
      if (jpSearchIncludes(`${sa.zh} ${sa.ja || ''} ${sa.en}`, query)) {
        push('poi', sa.id, pickName(sa, lang), tr(lang, '高速 SA/PA', '高速 SA・PA', 'Expressway SA/PA'), sa, 'sa_pa', 12, 2);
      }
    });
    JP_CRUISE_PORTS.forEach((cp) => {
      if (jpSearchIncludes(`${cp.zh} ${cp.ja || ''} ${cp.en}`, query)) {
        push('poi', cp.id, pickName(cp, lang), tr(lang, '郵輪港', 'クルーズ港', 'Cruise Port'), cp, 'cruise_ports', 12, 2);
      }
    });
    JP_LIVE_WEBCAMS.forEach((cm) => {
      if (jpSearchIncludes(`${cm.zh} ${cm.ja || ''} ${cm.en}`, query)) {
        push('poi', cm.id, pickName(cm, lang), tr(lang, '實景鏡頭', 'ライブカメラ', 'Webcam'), cm, 'live_webcams', 12, 2);
      }
    });
    JP_OUTDOOR_TRAILS.forEach((tItem) => {
      if (jpSearchIncludes(`${tItem.zh} ${tItem.ja || ''} ${tItem.en}`, query)) {
        push('poi', tItem.id, pickName(tItem, lang), tr(lang, '單車/健行道', 'アウトドア道', 'Outdoor Trail'), { ...tItem, lat: tItem.coords[0][0], lng: tItem.coords[0][1] }, 'outdoor_trails', 10, 2);
      }
    });
    JP_HIGHWAY_BUSES.forEach((b) => {
      if (jpSearchIncludes(`${b.zh} ${b.ja || ''} ${b.en} ${b.operator}`, query)) {
        push('poi', b.id, pickName(b, lang), tr(lang, '高速巴士', '高速バス', 'Highway Bus'), { ...b, lat: b.coords[0][0], lng: b.coords[0][1], track: b.coords }, 'highway_buses', 8, 2);
      }
    });
    JP_DOMESTIC_FLIGHTS.forEach((fl) => {
      if (jpSearchIncludes(`${fl.zh} ${fl.ja || ''} ${fl.en} ${fl.fromIata} ${fl.toIata} ${fl.airlines}`, query)) {
        push(
          'poi',
          fl.id,
          pickName(fl, lang),
          tr(lang, '國內航線', '国内線', 'Flight'),
          { ...fl, lat: (fl.fromCoords[0] + fl.toCoords[0]) / 2, lng: (fl.fromCoords[1] + fl.toCoords[1]) / 2 },
          'domestic_flights',
          6,
          2
        );
      }
    });
    JP_CITY_WATER_TRANSIT.forEach((w) => {
      if (jpSearchIncludes(`${w.zh} ${w.ja || ''} ${w.en} ${w.operator}`, query)) {
        push(
          'poi',
          w.id,
          pickName(w, lang),
          w.subMode === 'water_bus' ? tr(lang, '水上巴士', '水上バス', 'Water Bus') : tr(lang, '觀光巴士', '観光バス', 'Loop Bus'),
          { ...w, lat: w.coords[0][0], lng: w.coords[0][1], track: w.coords },
          'city_water_transit',
          12,
          2
        );
      }
    });
    JP_FERRIES.forEach((f) => {
      if (jpSearchIncludes(`${f.zh} ${f.ja || ''} ${f.en} ${f.operator}`, query)) {
        push('poi', f.id, pickName(f, lang), tr(lang, '跨海渡輪', 'フェリー', 'Ferry'), { ...f, lat: f.coords[0][0], lng: f.coords[0][1], track: f.coords }, 'ferries', 8, 2);
      }
    });

    const scanAmenitySearch = (key, labelTag, getHayAndPrimary, zoomLv = 15) => {
      const ds = amenityData?.[key];
      if (!ds?.s?.length) return;
      const scored = [];
      for (let i = 0; i < ds.s.length; i++) {
        const row = ds.s[i];
        const [hay, primary] = getHayAndPrimary(row, ds);
        if (!jpSearchIncludes(hay, query)) continue;
        const r = primary ? jpStationMatchRank([primary], query) : 2;
        scored.push({ i, row, rank: r >= 0 ? r : 2 });
      }
      scored.sort((a, b) => a.rank - b.rank);
      scored.slice(0, 6).forEach(({ i, row, rank }) => {
        const parsed = parseAmenityRow(key, row, ds, i);
        if (parsed) {
          push('poi', parsed.id, pickName(parsed, lang), labelTag, parsed, key, zoomLv, rank);
        }
      });
    };
    scanAmenitySearch('michi_no_eki', tr(lang, '道之駅', '道の駅', 'Michi-no-Eki'), (r) => [`${r[0]} ${r[8] || ''} 道の駅 道之駅`, r[0]], 13);
    scanAmenitySearch('shopping_malls', tr(lang, '商場', 'モール', 'Mall'), (r, ds) => [`${r[7] || ''} ${r[11] || ''} ${ds.b?.[r[3]] || ''} ${ds.t?.[r[2]] || ''}`, r[7] || ds.b?.[r[3]]], 15);
    scanAmenitySearch('hotels_stays', tr(lang, '酒店', 'ホテル', 'Hotel'), (r, ds) => [`${r[7] || ''} ${r[10] || ''} ${ds.b?.[r[3]] || ''} ${ds.t?.[r[2]] || ''}`, r[7] || ds.b?.[r[3]]], 15);
    scanAmenitySearch('convenience_stores', tr(lang, '便利店', 'コンビニ', 'Konbini'), (r, ds) => [`${ds.b?.[r[2]] || ''} ${r[4] || ''}`, r[4] || ds.b?.[r[2]]], 16);
    scanAmenitySearch('restaurants_dining', tr(lang, '美食', 'グルメ', 'Dining'), (r, ds) => [`${r[6] || ''} ${ds.c?.[r[3]] || ''} ${ds.b?.[r[4]] || ''}`, r[6] || ds.b?.[r[4]]], 16);
    scanAmenitySearch('cafes_sweets', tr(lang, '咖啡甜點', 'カフェ', 'Cafe'), (r, ds) => [`${r[5] || ''} ${ds.b?.[r[3]] || ''} ${ds.t?.[r[2]] || ''}`, r[5] || ds.b?.[r[3]]], 16);
    scanAmenitySearch('supermarkets_drugs', tr(lang, '超市藥妝', 'スーパー・薬局', 'Super/Drug'), (r, ds) => [`${r[5] || ''} ${ds.b?.[r[3]] || ''} ${ds.t?.[r[2]] || ''}`, r[5] || ds.b?.[r[3]]], 15);

    (geoSeismicData?.subductionZones || []).forEach((sz) => {
      if (jpSearchIncludes(`${sz.zh} ${sz.ja} ${sz.en} ${sz.id} 海溝 地震`, query)) {
        push(
          'poi',
          `sub_${sz.id}`,
          pickName(sz, lang),
          tr(lang, `海溝震源 ${sz.rank}級`, `海溝型 ${sz.rank}ランク`, `Subduction ${sz.rank}`),
          { ...sz, lat: sz.center?.[0], lng: sz.center?.[1] },
          'subduction_zones',
          7,
          1
        );
      }
    });
    (geoSeismicData?.activeFaults || []).forEach((flt) => {
      if (jpSearchIncludes(`${flt.zh} ${flt.ja} ${flt.en} ${flt.id} 断層 斷層 fault`, query)) {
        const rm = getFaultRankMeta(flt.rank, lang);
        push(
          'poi',
          `flt_${flt.id}`,
          pickName(flt, lang),
          tr(lang, `活斷層 ${rm.shortLabel}`, `活断層 ${rm.shortLabel}`, `Fault ${rm.shortLabel}`),
          { ...flt, lat: flt.center?.[0], lng: flt.center?.[1] },
          'active_faults',
          10,
          jpStationMatchRank([flt.zh, flt.ja, flt.en], query) >= 0 ? jpStationMatchRank([flt.zh, flt.ja, flt.en], query) : 2
        );
      }
    });

    const FUTURE_SEARCH_CATS = [
      { key: 'rail_construction', zh: '興建中鐵路', ja: '建設中鉄道', en: 'Rail Under Const.' },
      { key: 'rail_planned', zh: '規劃中鐵路', ja: '計画中鉄道', en: 'Planned Rail' },
      { key: 'road_construction', zh: '興建中道路', ja: '建設中道路', en: 'Road Under Const.' },
      { key: 'road_planned', zh: '規劃中道路', ja: '計画中道路', en: 'Planned Road' },
    ];
    FUTURE_SEARCH_CATS.forEach((fc) => {
      (futureInfraData?.[fc.key] || []).forEach((item) => {
        if (jpSearchIncludes(`${item.zh || ''} ${item.ja || ''} ${item.n || ''} ${item.en || ''} ${item.o || ''} ${item.sec || ''} ${fc.zh} ${fc.ja}`, query)) {
          const bb = item.bb;
          const lat = bb ? (bb[0] + bb[2]) / 2 : 35.68;
          const lng = bb ? (bb[1] + bb[3]) / 2 : 139.77;
          push(
            'poi',
            `fut_${item.id}`,
            pickName(item, lang),
            `${tr(lang, fc.zh, fc.ja, fc.en)} · ${item.km}km`,
            { ...item, lat, lng, category: fc.key },
            fc.key,
            item.km >= 80 ? 8 : item.km >= 20 ? 10 : 12,
            item.major ? 1 : 2
          );
        }
      });
    });

    results.sort((a, b) => (a.rank ?? 2) - (b.rank ?? 2));
    return results.slice(0, 26);
  }, [query, lang, liveData, allRailwaysData, allStationsData, futureInfraData, amenityData, railGeo, geoSeismicData]);

  const handlePickSearch = (res) => {
    setQuery('');
    if (res.type === 'pref') {
      onSelectPrefecture(res.item.id);
      onFlyTo({ lat: res.item.lat, lng: res.item.lng, zoom: res.zoom });
    } else if (res.type === 'shinkansen') {
      setOverlays((p) => ({ ...p, shinkansen: true }));
      onSelectShinkansenStation(res.item.id);
      onFlyTo({ lat: res.item.lat, lng: res.item.lng, zoom: res.zoom });
    } else if (res.type === 'urban_rail' || res.type === 'limited_express') {
      if (res.layerKey) setOverlays((p) => ({ ...p, [res.layerKey]: true }));
      onSelectPoi({ ...res.item, category: res.layerKey }, true);
      if (Number.isFinite(res.item.lat) && Number.isFinite(res.item.lng)) {
        onFlyTo({ lat: res.item.lat, lng: res.item.lng, zoom: res.zoom || 10 });
      }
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
      onSelectPoi({ ...res.item, zh: res.item.n, ja: res.item.n, en: `${res.item.n} (${res.item.o})`, category: railCat, lat, lng }, true);
      onFlyTo({ lat, lng, zoom: res.zoom || 10 });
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
      if (res.layerKey) {
        const mappedKey = res.layerKey === 'subduction_zones' ? 'active_faults' : res.layerKey;
        setOverlays((p) => ({ ...p, [mappedKey]: true }));
      }
      onSelectPoi({ ...res.item, category: res.layerKey }, true);
      if (Number.isFinite(res.item.lat) && Number.isFinite(res.item.lng)) {
        onFlyTo({ lat: res.item.lat, lng: res.item.lng, zoom: res.zoom });
      }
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
    let dynCount = lang === 'ja' && layer.countJa ? layer.countJa : layer.count;
    const lineUnit = tr(lang, '線', '線', ' lines');
    const itemUnit = tr(lang, '項', '件', '');
    if (key === 'all_railways' && allRailwaysData?.lines?.length) {
      dynCount = `${allRailwaysData.lines.length}${lineUnit}`;
    } else if (key === 'lrt_tram' && allRailwaysData?.lines?.length) {
      const cnt = allRailwaysData.lines.filter((l) => l.c === 'lrt_tram' || l.c === 'tram_mono').length;
      dynCount = `${cnt}${lineUnit}`;
    } else if (key === 'monorail_agt' && allRailwaysData?.lines?.length) {
      const cnt = allRailwaysData.lines.filter((l) => l.c === 'mono_other').length;
      dynCount = `${cnt}${lineUnit}`;
    } else if (key === 'cable_lrt_other' && allRailwaysData?.lines?.length) {
      const spCnt = allRailwaysData.lines.filter((l) => l.c === 'cable_ropeway').length;
      dynCount = `${spCnt}${lineUnit}`;
    } else if (
      (key === 'rail_construction' || key === 'rail_planned' || key === 'road_construction' || key === 'road_planned') &&
      futureInfraData?.[key]?.length
    ) {
      dynCount = `${futureInfraData[key].length}${itemUnit}`;
    } else if (amenityData?.[key]?.meta?.count != null) {
      dynCount = `${amenityData[key].meta.count.toLocaleString()}`;
    }
    const isLoading =
      Boolean(loadingAmenities?.[key]) ||
      Boolean(
        loadingFutureInfra &&
          (key === 'rail_construction' || key === 'rail_planned' || key === 'road_construction' || key === 'road_planned')
      ) ||
      Boolean(
        loadingAllRail &&
          (key === 'all_railways' || key === 'lrt_tram' || key === 'monorail_agt' || key === 'cable_lrt_other')
      );
    const isOn = Boolean(overlays[key]);
    return (
      <label key={key} className={`toggle-row layer-row-card ${isOn ? 'on' : ''}`}>
        <div className="toggle-left" style={{ minWidth: 0, flex: 1 }}>
          {layer.dashed ? (
            <span
              style={{
                width: 14,
                height: 0,
                borderTop: `2.5px dashed ${layer.dot}`,
                flexShrink: 0,
              }}
            />
          ) : (
            <span style={{ width: 8, height: 8, borderRadius: 999, background: layer.dot, flexShrink: 0 }} />
          )}
          <span className="layer-row-title">{pickLocaleObj(layer, lang)}</span>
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
  const pickMetricLabel = (m) => (lang === 'ja' ? m.label_ja || m.label_zh : lang === 'en' ? m.label_en : m.label_zh);

  return (
    <aside
      className={`sidebar ${isOpen ? 'open' : ''} ${isDesktopCollapsed ? 'desktop-collapsed' : ''}`}
      aria-label={tr(lang, '探索與圖層工作台', '探索・レイヤーパネル', 'Explorer & Layer Panel')}
    >
      {/* Mobile / Tablet Drawer Header */}
      <div className="sidebar-drawer-hdr">
        <div className="sidebar-drawer-hdr-title">
          <Layers size={15} color="#1d4ed8" />
          <span>{tr(lang, '探索與圖層', '探索・レイヤー', 'Explorer & Layers')}</span>
          <span className="toggle-count-pill num" style={{ background: '#eff6ff', color: '#1d4ed8', borderColor: '#bfdbfe' }}>
            {activeLayerCount}/{totalLayerCount}
          </span>
        </div>
        <button type="button" className="btn btn-sm" onClick={onCloseSidebar} style={{ padding: '4px 7px' }}>
          <X size={15} />
        </button>
      </div>

      {/* 1. Sticky Universal Japan Search & Active Layer Pills */}
      <div className="sidebar-search-sticky">
        <div className="search-wrap">
          <Search size={14} className="search-icon" />
          <input
            ref={searchInputRef}
            id="universal-search-input"
            type="text"
            className="search-input"
            style={{ paddingRight: query ? 28 : 10 }}
            value={query}
            onFocus={() => {
              if (onEnsureSearchDataLoaded) onEnsureSearchDataLoaded();
              else onEnsureAllRailLoaded?.();
            }}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr(
              lang,
              '搜尋車站、縣市、路線、商場、酒店…',
              '駅・都道府県・路線・モール・ホテル検索…',
              'Search stations, prefs, lines, malls, stays…'
            )}
          />
          {query && (
            <button
              type="button"
              className="search-clear-btn"
              onClick={() => setQuery('')}
              aria-label={tr(lang, '清除搜尋', 'クリア', 'Clear search')}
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
        {query.trim().length >= 1 && searchResults.length === 0 && (
          <div style={{ fontSize: 11.2, color: 'var(--text-muted)', padding: '6px 4px 2px', textAlign: 'center' }}>
            {loadingAllRail
              ? tr(lang, '⏳ 正在載入全日本鐵路與車站資料庫…', '⏳ 全国鉄道・駅データベース読込中…', '⏳ Loading Japan rail & station data…')
              : tr(lang, '查無符合地點，請嘗試駅名、幹線或城市名', '一致する地点が見つかりません', 'No matching places found')}
          </div>
        )}

        {(activeLayerCount > 0 || activeMetricMeta) && (
          <div className="active-layers-bar" aria-label={tr(lang, '啟用中圖層', '有効レイヤー', 'Active Layers')}>
            {activeMetricMeta && (
              <button
                type="button"
                className="active-layer-chip"
                style={{ borderColor: '#93c5fd', background: '#eff6ff', color: '#1d4ed8' }}
                onClick={() => setActiveMetric('none')}
                title={tr(lang, '清除縣市填色', '色分け解除', 'Clear choropleth')}
              >
                <span>{pickMetricLabel(activeMetricMeta)}</span>
                <X size={10} />
              </button>
            )}
            {activeOverlayKeys.map((key) => {
              const meta = LAYER_META[key];
              if (!meta) return null;
              return (
                <button
                  key={key}
                  type="button"
                  className="active-layer-chip"
                  onClick={() => toggleLayer(key)}
                  title={tr(lang, `關閉「${meta.zh}」`, `「${meta.ja || meta.zh}」を非表示`, `Disable ${meta.en}`)}
                >
                  <span style={{ width: 6, height: 6, borderRadius: 999, background: meta.dot, flexShrink: 0 }} />
                  <span>{tr(lang, meta.shortZh, meta.shortJa || meta.shortZh, meta.shortEn)}</span>
                  <X size={10} />
                </button>
              );
            })}
            <button
              type="button"
              className="active-layers-clear-btn"
              onClick={onClearAllLayers}
            >
              <Trash2 size={10} />
              <span>{tr(lang, '清空', '全解除', 'Clear')}</span>
            </button>
          </div>
        )}

        {/* 2. 3-Tab Explorer Workspace Switcher */}
        <div className="sidebar-mode-tabs" role="tablist" aria-label={tr(lang, '控制分頁', 'パネル切替', 'Panel Tabs')}>
          <button
            id="sidebar-tab-layers"
            type="button"
            role="tab"
            aria-selected={sidebarTab === 'layers'}
            className={`sidebar-mode-tab ${sidebarTab === 'layers' ? 'active' : ''}`}
            onClick={() => setSidebarTab('layers')}
          >
            <Layers size={13} />
            <span>{tr(lang, '圖層中心', 'レイヤー', 'Layers')}</span>
            <span className="sidebar-mode-badge num">
              {activeLayerCount > 0 ? activeLayerCount : totalLayerCount}
            </span>
          </button>

          <button
            id="sidebar-tab-presets"
            type="button"
            role="tab"
            aria-selected={sidebarTab === 'presets'}
            className={`sidebar-mode-tab ${sidebarTab === 'presets' ? 'active' : ''}`}
            onClick={() => setSidebarTab('presets')}
          >
            <Sparkles size={13} />
            <span>{tr(lang, '快速場景', 'シナリオ', 'Presets')}</span>
            <span className="sidebar-mode-badge num">{SCENARIOS.length}</span>
          </button>

          <button
            id="sidebar-tab-map-tools"
            type="button"
            role="tab"
            aria-selected={sidebarTab === 'map_tools'}
            className={`sidebar-mode-tab ${sidebarTab === 'map_tools' ? 'active' : ''}`}
            onClick={() => setSidebarTab('map_tools')}
          >
            <MapIcon size={13} />
            <span>{tr(lang, '指標底圖', '指標・地図', 'Map')}</span>
            {activeMetricMeta && <span className="sidebar-mode-badge num">1</span>}
          </button>
        </div>
      </div>

      {/* 3. Active Sidebar Tab Body */}
      <div className="sidebar-tab-body">
        {sidebarTab === 'layers' && (
          <div className="sidebar-section" style={{ borderBottom: 'none' }}>
            <div className="layer-filter-wrap">
              <Search size={12} className="layer-filter-icon" />
              <input
                type="text"
                className="layer-filter-input"
                value={layerFilter}
                onChange={(e) => setLayerFilter(e.target.value)}
                placeholder={tr(
                  lang,
                  `篩選 ${totalLayerCount} 個圖層（地震/新幹線/商場/酒店…）`,
                  `${totalLayerCount}レイヤーを絞込 (新幹線/モール/地震…)`,
                  `Filter all ${totalLayerCount} layers…`
                )}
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
              const matchedKeys = Object.keys(LAYER_META).filter((k) => {
                const m = LAYER_META[k];
                return jpSearchIncludes(`${k} ${m.zh} ${m.ja || ''} ${m.en} ${m.shortZh} ${m.shortJa || ''} ${m.shortEn}`, layerFilter);
              });
              return (
                <div className="toggle-list">
                  {matchedKeys.length === 0 ? (
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '8px 4px', textAlign: 'center' }}>
                      {tr(lang, '沒有符合關鍵字的圖層', '一致するレイヤーがありません', 'No matching layers found')}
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
                        <span>{pickLocaleObj(t, lang)}</span>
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
                    { k: 'shinkansen', zh: '新幹線', ja: '新幹線', en: 'Shinkansen' },
                    { k: 'all_railways', zh: '全國鐵路', ja: '全国鉄道', en: 'All Rail' },
                    { k: 'urban_rail', zh: '都心/機場線', ja: '都市・空港線', en: 'Urban Rail' },
                    { k: 'limited_express', zh: '觀光特急', ja: 'JR特急', en: 'Lim. Exp' },
                    { k: 'lrt_tram', zh: '輕軌/市電', ja: 'LRT/路面', en: 'LRT/Tram' },
                    { k: 'monorail_agt', zh: '單軌/AGT', ja: 'モノレール', en: 'Monorail' },
                    { k: 'cable_lrt_other', zh: '索道纜車', ja: 'ロープウェイ', en: 'Cableway' },
                    { k: 'highway_buses', zh: '高速巴士', ja: '高速バス', en: 'Hwy Bus' },
                    { k: 'domestic_flights', zh: '國內航班', ja: '国内線', en: 'Flights' },
                    { k: 'ferries', zh: '渡輪', ja: 'フェリー', en: 'Ferry' },
                    { k: 'city_water_transit', zh: '水巴觀光', ja: '水上・周遊', en: 'Water Bus' },
                  ].filter((x) => overlays[x.k]);

                  const src = transitLive?.sources || {};
                  const apiChips = [];
                  if (src.adsb?.ok) apiChips.push(`📡 ADS-B (${src.adsb.count})`);
                  if (src.jrWest?.ok) apiChips.push(`📡 JR西日本 (${src.jrWest.count})`);
                  if (src.odpt?.ok) apiChips.push(`📡 ODPT都営 (${(src.odpt.trainCount || 0) + (src.odpt.busCount || 0)})`);

                  return (
                    <label className={`live-master-card ${overlays.live_trains ? 'on' : ''}`}>
                      <div className="live-master-top">
                        <div className="live-master-title">
                          <span>🌐 {tr(lang, '全交通實時動態總開關', '全交通リアルタイム表示', 'All-System Live Vehicles')}</span>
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
                        {tr(
                          lang,
                          '整合免費實時 API（ADS-B 航空機・JR西日本・ODPT都營）與時刻表推算，嚴格依 JST 營運時段顯示。',
                          '無料公式API（ADS-B航空機・JR西日本・ODPT都営）と時刻表推算を統合し、JST運行時間帯に厳密連動表示します。',
                          'Combines live APIs (ADS-B, JR West, ODPT Toei) & JST timetable telemetry strictly within operating hours.'
                        )}
                      </div>
                      {overlays.live_trains && (
                        <div className="live-master-pills">
                          {apiChips.map((chip) => (
                            <span
                              key={chip}
                              className="live-master-pill"
                              style={{ background: '#eff6ff', color: '#1d4ed8', borderColor: '#bfdbfe' }}
                            >
                              {chip}
                            </span>
                          ))}
                          {liveActiveModes.length > 0 ? (
                            liveActiveModes.map((m) => (
                              <span key={m.k} className="live-master-pill">{pickLocaleObj(m, lang)}</span>
                            ))
                          ) : (
                            <span className="live-master-pill">
                              {tr(lang, '📡 實時 API 監測模式', '📡 リアルタイムAPI監視', '📡 Live API Mode')}
                            </span>
                          )}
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
                          {tr(lang, grp.titleZh, grp.titleJa || grp.titleZh, grp.titleEn)}
                        </span>
                        <div className="layer-sub-actions">
                          <button
                            type="button"
                            className="layer-sub-btn"
                            onClick={() => setGroupLayers(grp.keys, true)}
                          >
                            {tr(lang, '全開', '全ON', 'All On')}
                          </button>
                          <button
                            type="button"
                            className="layer-sub-btn"
                            onClick={() => setGroupLayers(grp.keys, false)}
                          >
                            {tr(lang, '全關', '全OFF', 'Off')}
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
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px dashed var(--border-light)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, gap: 4, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-muted)' }}>
                    {tr(
                      lang,
                      `篩選 8 大鐵道分類 (${allRailwaysData?.lines?.length || 'OSM 全線'})`,
                      `鉄道 8カテゴリー絞込 (${allRailwaysData?.lines?.length || 'OSM 全線'})`,
                      `Filter 8 Rail Categories (${allRailwaysData?.lines?.length || 'OSM All'})`
                    )}
                  </span>
                  <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '1px 5px', fontSize: 9.8 }}
                      onClick={() => setSelectedRailCats?.(['shinkansen', 'jr', 'metro', 'private', 'third_sector', 'lrt_tram', 'cable_ropeway', 'mono_other'])}
                    >
                      {tr(lang, '全選', 'すべて', 'All')}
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
                      {tr(lang, '地鐵私鐵', '地下鉄・私鉄', 'Metro/Priv')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '1px 5px', fontSize: 9.8 }}
                      onClick={() => setSelectedRailCats?.(['lrt_tram', 'cable_ropeway', 'mono_other'])}
                    >
                      {tr(lang, '纜車輕軌', '索道・LRT', 'Cable/LRT')}
                    </button>
                  </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {[
                    { id: 'shinkansen', zh: '新幹線', ja: '新幹線', en: 'Shinkansen', color: '#1d4ed8' },
                    { id: 'jr', zh: 'JR在來線', ja: 'JR在来線', en: 'JR Conv', color: '#15803d' },
                    { id: 'metro', zh: '地鐵', ja: '地下鉄', en: 'Metro', color: '#2563eb' },
                    { id: 'private', zh: '私鐵', ja: '私鉄', en: 'Private', color: '#ea580c' },
                    { id: 'third_sector', zh: '第三部門', ja: '第三セクター', en: '3rd-Sec', color: '#7c3aed' },
                    { id: 'lrt_tram', zh: '輕軌/市電', ja: 'LRT/路面', en: 'LRT/Tram', color: '#ec4899' },
                    { id: 'cable_ropeway', zh: '纜車', ja: '索道・鋼索', en: 'Ropeway', color: '#d97706' },
                    { id: 'mono_other', zh: '單軌/其他', ja: 'モノレール', en: 'Monorail', color: '#0891b2' },
                  ].map((cat) => {
                    const on = (selectedRailCats || []).includes(cat.id);
                    const cnt = allRailwaysData?.lines ? allRailwaysData.lines.filter((l) => l.c === cat.id).length : null;
                    const labelTxt = `${pickLocaleObj(cat, lang)}${cnt != null ? `(${cnt})` : ''}`;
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
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px dashed var(--border-light)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-muted)' }}>
                    {tr(lang, '篩選新幹線路線（沿線同步顯示車站）', '新幹線路線フィルタ (+沿線駅)', 'Filter Shinkansen Lines (+Stations)')}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '1px 6px', fontSize: 10 }}
                    onClick={() => setSelectedShinkansen(ALL_SHINKANSEN_LINES.map((l) => l.code))}
                  >
                    {tr(lang, '全選', '全選択', 'All')}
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
                        {pickName(line, lang).replace('新幹線', '').replace(' Shinkansen', '')}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {hubTab === 'rail' && (
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px dashed var(--border-light)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ justifyContent: 'center', fontWeight: 700, fontSize: 11.2, color: '#1d4ed8' }}
                  onClick={() => {
                    onEnsureAllRailLoaded?.();
                    onOpenRouteSearch?.();
                    onCloseSidebar?.();
                  }}
                >
                  <Search size={12} />
                  <span>
                    {tr(
                      lang,
                      `搜尋全國 ${allRailwaysData?.lines?.length || '900+'} 條鐵路路線 ›`,
                      `全国 ${allRailwaysData?.lines?.length || '900+'} 鉄道路線を検索 ›`,
                      `Search All ${allRailwaysData?.lines?.length || '900+'} Rail Lines ›`
                    )}
                  </span>
                </button>
                <div style={{ fontSize: 10, color: '#64748b', lineHeight: 1.4 }}>
                  {loadingAllRail
                    ? tr(
                        lang,
                        '⏳ 正在載入 OpenStreetMap 日本全鐵路與纜車幾何…',
                        '⏳ OpenStreetMap 日本全国鉄道・索道データ読込中…',
                        '⏳ Loading OpenStreetMap Japan rail & cableway geometries…'
                      )
                    : tr(
                        lang,
                        `💡 「有線才有站」：開啟或聚焦路線後顯示沿線車站（支援${(allStationsData?.s?.length || 9500).toLocaleString()}站即時時刻表）`,
                        `💡 路線を選択すると沿線駅と時刻表が表示されます（${(allStationsData?.s?.length || 9500).toLocaleString()}駅対応）`,
                        `💡 Stations follow visible lines only (${(allStationsData?.s?.length || 9500).toLocaleString()} OSM stations with live JST timetables)`
                      )}
                </div>
              </div>
            )}
          </div>
        )}

        {sidebarTab === 'presets' && (
          <>
            <div className="sidebar-section">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <div className="section-title" style={{ margin: 0 }}>
                  {tr(lang, `快速監察場景 (${SCENARIOS.length}選)`, `クイックシナリオ (${SCENARIOS.length}種)`, `Quick Scenarios (${SCENARIOS.length})`)}
                </div>
                {(activeLayerCount > 0 || activeMetric !== 'none') && (
                  <button type="button" className="layer-sub-btn" onClick={onClearAllLayers}>
                    {tr(lang, '恢復淨空', 'クリアに戻す', 'Reset')}
                  </button>
                )}
              </div>
              <div className="scenario-grid">
                {SCENARIOS.map((sc) => {
                  const Icon = sc.icon;
                  const active = activeScenario === sc.id;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      className={`scenario-card ${active ? 'active' : ''}`}
                      onClick={() => onApplyScenario(sc)}
                      style={active ? { borderColor: sc.color, background: `${sc.color}10` } : undefined}
                    >
                      <div className="scenario-card-top">
                        <span
                          className="scenario-card-icon"
                          style={{ background: `${sc.color}18`, color: sc.color }}
                        >
                          <Icon size={14} />
                        </span>
                        <span className="scenario-card-title">{pickLocaleObj(sc, lang)}</span>
                      </div>
                      <span className="scenario-card-desc">
                        {tr(lang, sc.descZh, sc.descJa, sc.descEn)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sidebar-section" style={{ borderBottom: 'none' }}>
              <div className="section-title">
                {tr(lang, '八大地區快速聚焦', '8地方クイック移動', 'Jump to 8 Japan Regions')}
              </div>
              <div className="regions-grid-4">
                {JP_REGIONS.map((reg) => {
                  const label =
                    lang === 'ja'
                      ? reg.name_ja.replace('地方', '').replace('・', '')
                      : lang === 'en'
                      ? reg.name_en.split('/')[0].split('&')[0].trim()
                      : reg.name_zh.replace('(關西)', '').replace('・', '').trim();
                  return (
                    <button
                      key={reg.id}
                      type="button"
                      className="pill-btn region-jump-btn"
                      onClick={() => {
                        onFlyTo({ lat: reg.lat, lng: reg.lng, zoom: reg.zoom });
                        onCloseSidebar?.();
                      }}
                    >
                      <span className="region-swatch" style={{ background: reg.color, flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {sidebarTab === 'map_tools' && (
          <>
            {setMapMode && (
              <div className="sidebar-section">
                <div className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Box size={13} color="#4f46e5" />
                  <span>{tr(lang, '地圖視覺化引擎 (2D / 3D 自由切換)', '地図エンジン (2D / 3D 自由切替)', 'Map Rendering Engine (2D / 3D)')}</span>
                </div>
                <div className="map-engine-grid">
                  <button
                    type="button"
                    className={`map-engine-card ${mapMode === '2d' ? 'active' : ''}`}
                    onClick={() => {
                      setMapMode('2d');
                      onCloseSidebar?.();
                    }}
                  >
                    <strong>🗺️ {tr(lang, '2D 平面地圖', '2D 平面地図', '2D Flat Map')}</strong>
                    <span>{tr(lang, 'Leaflet 輕量高速・測距與地質探測', 'Leaflet 軽量高速・測距・地質調査', 'Fast Leaflet · Ruler & Geo Probe')}</span>
                  </button>
                  <button
                    type="button"
                    className={`map-engine-card ${mapMode === '3d' ? 'active' : ''}`}
                    onClick={() => {
                      setMapMode('3d');
                      onCloseSidebar?.();
                    }}
                  >
                    <strong>🧊 {tr(lang, '3D 立體視覺化', '3D 立体マップ', '3D WebGL Map')}</strong>
                    <span>{tr(lang, 'MapLibre DEM 地形・3D 建築・球體', 'MapLibre 地形DEM・3D建物・地球儀', 'DEM Terrain · 3D Buildings · Globe')}</span>
                  </button>
                </div>
                {onFly3DPreset && (
                  <div className="map-engine-presets">
                    {MAP_3D_PRESETS.slice(0, 6).map((pr) => (
                      <button
                        key={pr.id}
                        type="button"
                        className="pill-btn"
                        style={{ fontSize: 10.6, padding: '3px 8px' }}
                        onClick={() => {
                          onFly3DPreset(pr);
                          onCloseSidebar?.();
                        }}
                      >
                        {pr.emoji} {tr(lang, pr.zh, pr.ja, pr.en)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="sidebar-section">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <div className="section-title" style={{ margin: 0 }}>
                  {tr(lang, '47 縣市分色指標 (24項)', '47都道府県 色分け指標 (24種)', '47-Pref Choropleth (24)')}
                </div>
                <button
                  type="button"
                  className={`pill-btn ${activeMetric === 'none' ? 'active' : ''}`}
                  onClick={() => setActiveMetric('none')}
                  style={{ fontSize: 10.2, padding: '2px 8px' }}
                >
                  {tr(lang, '無填色', 'なし', 'None')}
                </button>
              </div>
              <div className="segmented-control" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginBottom: 8 }}>
                {[
                  { id: 'realtime', zh: '實時', ja: 'ライブ', en: 'Live' },
                  { id: 'demographics', zh: '人口/櫻', ja: '人口・桜', en: 'Pop' },
                  { id: 'economy', zh: '經濟', ja: '経済', en: 'Econ' },
                  { id: 'environment', zh: '氣候防災', ja: '気候防災', en: 'Infra' },
                ].map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className={`seg-btn ${metricGroup === g.id ? 'active' : ''}`}
                    onClick={() => setMetricGroup(g.id)}
                    style={{ fontSize: 10.3 }}
                  >
                    {pickLocaleObj(g, lang)}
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
                    <span>{pickMetricLabel(m)}</span>
                    {m.isLive && <span className="live-tag">LIVE</span>}
                  </button>
                ))}
              </div>
            </div>

            <div className="sidebar-section" style={{ borderBottom: 'none' }}>
              <div className="section-title">
                {tr(lang, '地圖底圖與測距工具', '背景地図・距離測定ツール', 'Basemap & Measure Tool')}
              </div>
              <div className="basemap-grid">
                {BASEMAP_OPTIONS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={`btn btn-sm ${basemap === b.id ? 'btn-active' : ''}`}
                    onClick={() => {
                      setBasemap(b.id);
                      if (b.is3DPreferred && setMapMode && mapMode !== '3d') {
                        setMapMode('3d');
                      }
                    }}
                    style={{
                      justifyContent: 'center',
                      fontSize: 11.2,
                      gridColumn: b.is3DPreferred ? '1 / -1' : undefined,
                    }}
                  >
                    {pickLocaleObj(b, lang)}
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
                      ? tr(lang, '退出距離測量模式', '距離測定を終了', 'Exit Distance Ruler')
                      : tr(lang, '地圖距離測量工具 (Geo)', '地図で距離を測定 (Geo)', 'Measure Distance on Map')}
                  </span>
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Compact Sidebar Footer */}
      {onOpenChangelog && (
        <div className="sidebar-footer">
          <button
            type="button"
            className="btn btn-sm"
            style={{ justifyContent: 'center', fontSize: 11.2 }}
            onClick={() => {
              onOpenChangelog('changelog');
              onCloseSidebar?.();
            }}
          >
            <History size={13} color="#1d4ed8" />
            <span>{tr(lang, `版本 (${APP_VERSION})`, `履歴 (${APP_VERSION})`, `Notes (${APP_VERSION})`)}</span>
          </button>
          <button
            type="button"
            className="btn btn-sm"
            style={{ justifyContent: 'center', fontSize: 11.2 }}
            onClick={() => {
              onOpenChangelog('guide');
              onCloseSidebar?.();
            }}
          >
            <BookOpen size={13} color="#0284c7" />
            <span>{tr(lang, '使用說明書', '操作ガイド', 'User Guide')}</span>
          </button>
        </div>
      )}
    </aside>
  );
}
