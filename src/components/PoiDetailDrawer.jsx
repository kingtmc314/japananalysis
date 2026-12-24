import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ExternalLink, Map, MapPin, Plane, TrainFront, X } from 'lucide-react';
import { PREF_BY_ID } from '../data/jpData';
import { ALL_JP_AIRPORTS } from '../data/jpPoisData';
import { SHINKANSEN_STATIONS, SHINKANSEN_STATION_LIST, URBAN_RAIL_LINES } from '../data/shinkansenData';
import {
  buildLineDirectionLabels,
  buildStationTimetable,
  findNearestStationOnLine,
  formatIsoToJst,
  getContrastTextColor,
  getJstNow,
  getOrderedStationsForLine,
  getRailLineProfile,
  matchRailAlertsForLine,
} from '../utils/jpRailTimetable';
import {
  LIMITED_EXPRESS_STOPS,
  URBAN_RAIL_BRANCHES,
  URBAN_RAIL_META,
  URBAN_RAIL_STOPS,
  buildUpcomingTransportDepartures,
  computeVehicleTelemetry,
} from '../utils/jpLiveTransit';
import { normalizeLang, pickName, tr, zhToJaText } from '../utils/i18n';
import { formatJpy, getShindoMeta, getVolcanoLevelStyle, haversineKm } from '../utils/metrics';
import {
  formatFaultProb,
  getArvMeta,
  getFaultRankMeta,
  getProbColor,
} from '../services/jpGeoSeismicApi';
import TrainRunDetailCard from './TrainRunDetailCard';
import TrainTimetableBoard, { LineRouteDiagram } from './TrainTimetableBoard';
import PhotographyGuide, { getPhotographyContext } from './PhotographyGuide';
import { CASTLE_PRESERVATION_BY_KEY, inferPrefectureFromCoords } from '../utils/jpCheckinStore';

const POI_TO_CHECKIN_MODULE = {
  checkin_castles: 'castles',
  attractions: 'scenery',
  onsen_ski: 'onsen',
  mountains: 'mountains',
  events: 'festivals',
  gourmet_markets: 'local_food',
  shopping_districts: 'shopping',
  shopping_malls: 'shopping',
  airports: 'airports',
  cruise_ports: 'cruise_ports',
  michi_no_eki: 'michi_no_eki',
  fuel_stations: 'fuel_stations',
  ev_chargers: 'ev_charging',
  all_rail_stations: 'railway_stations',
  volcanoes: 'volcanoes',
  cafes_sweets: 'cafes',
  restaurants_dining: 'local_food',
  outdoor_trails: 'mountains',
  universities: 'scenery',
};

const PHOTO_GUIDE_CATEGORIES = new Set([
  'checkin_castles',
  'checkin_visited',
  'attractions',
  'onsen_ski',
  'mountains',
  'events',
  'gourmet_markets',
  'outdoor_trails',
  'sakura_koyo',
  'volcanoes',
]);

const CAT_LABELS = {
  checkin_castles: { zh: '日本 100 名城 (官方打卡)', ja: '日本100名城 (チェックイン)', en: 'Japan 100 Famous Castles', color: '#d97706' },
  checkin_visited: { zh: '我的日本打卡足跡', ja: 'マイチェックイン記録', en: 'My Check-in Visit', color: '#059669' },
  earthquakes: { zh: '地震震央實況', ja: '地震・震源情報', en: 'Earthquake Epicenter', color: '#dc2626' },
  volcanoes: { zh: '活火山警戒資訊', ja: '活火山・噴火警戒', en: 'Active Volcano', color: '#ea580c' },
  jma_warnings: { zh: '氣象廳警報區域', ja: '気象庁 警報・注意報', en: 'JMA Warning Area', color: '#d97706' },
  amedas: { zh: 'AMeDAS 氣象觀測站', ja: 'アメダス気象観測所', en: 'AMeDAS Station', color: '#0284c7' },
  nuclear: { zh: '核電廠監測站點', ja: '原子力発電所モニター', en: 'Nuclear Power Plant', color: '#ca8a04' },
  active_faults: { zh: 'J-SHIS 主要活斷層帯', ja: 'J-SHIS 主要活断層帯', en: 'J-SHIS Active Fault Zone', color: '#b91c1c' },
  subduction_zones: { zh: '海溝型特大地震震源域', ja: '海溝型地震 震源域 (長期評価)', en: 'Subduction Megathrust Zone', color: '#9f1239' },
  geo_seismic_probe: { zh: '單點地質・地盤與30年地震機率', ja: '地質・地盤・今後30年地震確率照会', en: 'Geo-Seismic 250m Probe', color: '#0d9488' },
  hospitals: { zh: '基幹災害據點醫院', ja: '災害拠点病院', en: 'Disaster Hospital', color: '#b91c1c' },
  evacuation_shelters: { zh: '47縣廣域災害避難樞紐', ja: '広域災害避難拠点', en: 'Wide-Area Evacuation Site', color: '#dc2626' },
  power_grid: { zh: '地域電力電網 (50/60Hz)', ja: '電力エリア・周波数 (50/60Hz)', en: 'Regional Power Grid', color: '#eab308' },
  aqi_stations: { zh: '空氣質素與 PM2.5 站點', ja: '大気汚染・PM2.5 観測点', en: 'Air Quality & PM2.5', color: '#16a34a' },
  marine_buoys: { zh: '海洋海峽浪高水溫站', ja: '沿岸波浪・水温ブイ', en: 'Marine Wave & SST Buoy', color: '#0284c7' },
  rail_alerts: { zh: 'Yahoo! 鐵路運行警報', ja: '鉄道運行・遅延情報', en: 'Rail Operation Alert', color: '#dc2626' },
  shinkansen_line: { zh: '日本新幹線幹線', ja: '新幹線路線', en: 'Shinkansen Line', color: '#0066cc' },
  urban_rail: { zh: '都市環狀・機場鐵道線', ja: '都市鉄道・空港アクセス線', en: 'Metro / Airport Line', color: '#16a34a' },
  all_railways: { zh: '日本鐵路路線 (OSM 實測曲線)', ja: '鉄道路線 (OSM実測)', en: 'Japan Railway Line (OSM)', color: '#059669' },
  lrt_tram: { zh: '輕軌・市電・路面電車路線', ja: '路面電車・LRT路線', en: 'LRT / City Tram Line', color: '#ec4899' },
  monorail_agt: { zh: '單軌電車・AGT・新交通路線', ja: 'モノレール・新交通', en: 'Monorail / AGT Line', color: '#0891b2' },
  cable_lrt_other: { zh: '索道纜車・登山鐵道', ja: 'ロープウェイ・ケーブルカー', en: 'Ropeway / Cableway', color: '#d97706' },
  rail_construction: { zh: '興建中鐵路工程 (淺灰虛線)', ja: '建設中鉄道路線 (薄灰破線)', en: 'Under-Construction Railway', color: '#64748b' },
  rail_planned: { zh: '規劃中鐵路路線 (淺灰虛線)', ja: '計画中鉄道路線 (薄灰破線)', en: 'Planned Railway Project', color: '#71717a' },
  all_rail_stations: { zh: '日本鐵路車站 (OSM 實測點)', ja: '鉄道駅 (OSM実測)', en: 'Japan Rail Station (OSM)', color: '#0f766e' },
  limited_express: { zh: 'JR 特急・觀光列車走廊', ja: 'JR特急・観光列車', en: 'JR Limited Express', color: '#7c3aed' },
  expressways: { zh: '高速道路 / 大橋 / 隧道', ja: '高速道路・大橋・トンネル', en: 'Expressway / Crossing', color: '#0d9488' },
  road_construction: { zh: '興建中道路工程 (淺灰虛線)', ja: '建設中道路・高速 (薄灰破線)', en: 'Under-Construction Road / Expwy', color: '#64748b' },
  road_planned: { zh: '規劃中道路路線 (淺灰虛線)', ja: '計画中道路・高速 (薄灰破線)', en: 'Planned Road / Expwy Project', color: '#71717a' },
  sa_pa: { zh: '高速公路服務區 SA / PA', ja: '高速道路 SA・PA', en: 'Expressway SA / PA', color: '#0f766e' },
  michi_no_eki: { zh: '全國道之駅 (道の駅)', ja: '全国の道の駅', en: 'Michi-no-Eki Roadside Station', color: '#d97706' },
  fuel_stations: { zh: '全國加油站 (OSM)', ja: 'ガソリンスタンド (OSM)', en: 'Fuel / Gas Station', color: '#ea580c' },
  ev_chargers: { zh: '全國 EV 電動車充電站', ja: 'EV充電スタンド', en: 'EV Charging Station', color: '#10b981' },
  airports: { zh: '日本空港 & METAR 氣象', ja: '国内・国際空港 & METAR', en: 'Airport & METAR', color: '#0369a1' },
  ferries: { zh: '渡輪航線', ja: 'フェリー航路', en: 'Maritime Ferry', color: '#0284c7' },
  cruise_ports: { zh: '國際郵輪與出入境港', ja: 'クルーズ・国際港湾', en: 'Cruise & Maritime Port', color: '#1d4ed8' },
  ev_energy: { zh: 'EV 快充與加油油價樞紐', ja: 'EV急速充電・燃料拠点', en: 'EV & Fuel Benchmark', color: '#10b981' },
  public_toilets: { zh: '公眾廁所 / 多功能洗手間', ja: '公衆トイレ・多目的トイレ', en: 'Public Restroom', color: '#0284c7' },
  water_stations: { zh: '免費飲水站 / 天然湧泉', ja: '無料給水スポット・湧水', en: 'Drinking Water & Spring', color: '#06b6d4' },
  shopping_malls: { zh: '全國購物商場・百貨・Outlets (OSM)', ja: 'ショッピングモール・百貨店', en: 'Shopping Mall / Dept Store', color: '#db2777' },
  hotels_stays: { zh: '全國酒店・商務飯店・溫泉旅館 (OSM)', ja: 'ホテル・旅館・宿泊施設', en: 'Hotel / Ryokan / Stay', color: '#4f46e5' },
  convenience_stores: { zh: '全國便利商店 (7-Eleven / Lawson / FamilyMart)', ja: 'コンビニエンスストア', en: 'Convenience Store (Konbini)', color: '#16a34a' },
  restaurants_dining: { zh: '全國餐廳・拉麵・壽司・居酒屋 (OSM)', ja: 'レストラン・グルメ・居酒屋', en: 'Restaurant & Dining', color: '#ea580c' },
  cafes_sweets: { zh: '全國咖啡廳・烘焙麵包・甜點 (OSM)', ja: 'カフェ・ベーカリー・スイーツ', en: 'Cafe, Bakery & Sweets', color: '#b45309' },
  supermarkets_drugs: { zh: '全國超市・藥妝店・百元店・藥局 (OSM)', ja: 'スーパー・ドラッグストア', en: 'Supermarket & Drugstore', color: '#0284c7' },
  live_news: { zh: 'NHK 即時新聞定位', ja: 'NHK リアルタイムニュース', en: 'NHK Live News', color: '#4f46e5' },
  live_webcams: { zh: '日本實時實景攝影機', ja: 'ライブカメラ映像', en: 'Japan Live Webcam', color: '#7c3aed' },
  universities: { zh: '47縣代表國公立/名門大學', ja: '主要国公立・名門大学', en: 'Flagship University', color: '#1e3a8a' },
  shopping_districts: { zh: '日本商圈百貨 / Premium Outlets', ja: '繁華街・アウトレット', en: 'Shopping & Outlets', color: '#db2777' },
  gourmet_markets: { zh: '47縣代表美食市場與名物', ja: 'ご当地グルメ・市場', en: 'Regional Gourmet Market', color: '#ea580c' },
  attractions: { zh: '世界遺產・現存12天守・名勝', ja: '世界遺産・名城・観光名勝', en: 'UNESCO, Castles & Sights', color: '#2563eb' },
  onsen_ski: { zh: '名湯溫泉 / 粉雪滑雪場', ja: '名湯温泉・スキー場', en: 'Onsen / Ski Resort', color: '#db2777' },
  mountains: { zh: '百名山 / 全國 34 國立公園', ja: '日本百名山・国立公園', en: 'Hyakumeizan & National Parks', color: '#15803d' },
  events: { zh: '四季祭典・櫻楓盛事', ja: '季節の祭り・桜紅葉', en: 'Seasonal Event', color: '#e11d48' },
  outdoor_trails: { zh: '單車・跑步・世界遺產健行道', ja: 'サイクリング・ランニング・登山道', en: 'Outdoor Trail', color: '#16a34a' },
  sakura_koyo: { zh: '47縣櫻花・紅葉前線', ja: '桜・紅葉前線モニター', en: 'Sakura & Koyo Front', color: '#db2777' },
  live_vehicle: { zh: '全交通實時動態遙測', ja: 'リアルタイム運行テレメトリ', en: 'Live Vehicle Telemetry', color: '#0284c7' },
  highway_buses: { zh: '全國高速巴士・夜行巴士', ja: '高速バス・夜行バス', en: 'Highway Express Bus', color: '#059669' },
  domestic_flights: { zh: '日本國內航空幹線', ja: '国内航空路線', en: 'Domestic Air Corridor', color: '#0369a1' },
  city_water_transit: { zh: '水上巴士・觀光周遊巴士', ja: '水上バス・観光周遊バス', en: 'Water & Sightseeing Bus', color: '#06b6d4' },
};

export default function PoiDetailDrawer({
  lang,
  poi,
  cityLive,
  allRailwaysData,
  allStationsData,
  loadingAllRail = false,
  trackedVehicleId = null,
  followVehicle = false,
  onToggleTrackVehicle,
  onFocusRailLine,
  onSelectRailStation,
  onSelectShinkansenStation,
  onSelectUrbanLine,
  onHighlightTrainRoute,
  onHighlightLiveVehicle,
  onStartJourneyToPoi,
  onCollapseToMap,
  onClose,
  checkinVisits = [],
  onOpenCheckinModal,
  onOpenRideModal,
}) {
  const L = normalizeLang(lang);
  const [nowTs, setNowTs] = useState(() => Date.now());
  const bodyRef = useRef(null);
  const poiKey = `${poi?.category || ''}_${poi?.id || ''}_${poi?.n || poi?.zh || poi?.code || ''}`;
  const [lineSel, setLineSel] = useState({ poiKey, lineName: null });
  const [dirSel, setDirSel] = useState({ poiKey, dirId: null });
  const [diagSel, setDiagSel] = useState({ poiKey, lineName: null });
  const [transportDirSel, setTransportDirSel] = useState({ poiKey, dirKey: 'all' });
  const selectedDirId = dirSel.poiKey === poiKey ? dirSel.dirId : null;
  const selectedTransportDir = transportDirSel.poiKey === poiKey ? transportDirSel.dirKey : 'all';

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [poiKey]);

  const isRailLinePoi = Boolean(
    poi &&
      [
        'all_railways',
        'lrt_tram',
        'monorail_agt',
        'cable_lrt_other',
        'shinkansen_line',
        'urban_rail',
        'limited_express',
      ].includes(poi.category)
  );
  const isRailStationPoi = Boolean(poi && poi.category === 'all_rail_stations');
  const isLiveVehPoi = Boolean(poi && poi.category === 'live_vehicle');

  useEffect(() => {
    if (!isRailLinePoi && !isRailStationPoi && !isLiveVehPoi) return undefined;
    const intervalMs = isLiveVehPoi ? 2000 : 30000;
    const id = setInterval(() => setNowTs(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [isRailLinePoi, isRailStationPoi, isLiveVehPoi]);

  const liveVeh = useMemo(() => {
    if (!isLiveVehPoi || (!poi?.isLiveApi && !poi?.track?.length)) return null;
    return computeVehicleTelemetry(poi, nowTs);
  }, [isLiveVehPoi, poi, nowTs]);

  const railInfo = useMemo(() => {
    if (!poi || (!isRailLinePoi && !isRailStationPoi)) return null;
    const alerts = cityLive?.railAlerts || [];
    const nowDate = new Date(nowTs);

    if (isRailStationPoi) {
      const cleanName = String(poi.zh || poi.name || '').replace(/駅$/, '').trim();
      const tt = buildStationTimetable({
        stationName: cleanName,
        lat: poi.lat,
        lng: poi.lng,
        lineNames: poi.lines || [],
        operators: poi.ops || [],
        curatedUrbanCodes: poi.curatedUrbanCodes || [],
        curatedLexIds: poi.curatedLexIds || [],
        allRailwaysData,
        allStationsData,
        railAlerts: alerts,
        nowDate,
        limitPerDir: 8,
        includeTransfers: true,
      });
      return { mode: 'station', cleanName, tt };
    }

    // Line POI
    const lineName = poi.n || poi.zh || '';
    const profile = getRailLineProfile(poi, poi.category);
    const isOsmLineCategory = ['all_railways', 'lrt_tram', 'monorail_agt', 'cable_lrt_other'].includes(poi.category);
    const matchedOsmLine =
      isOsmLineCategory
        ? poi
        : allRailwaysData?.lines?.find((l) => l.n === lineName || (poi.osmName && l.n === poi.osmName)) || null;

    let orderedStations = [];
    if (poi.category === 'shinkansen_line' && poi.stationIds?.length) {
      orderedStations = poi.stationIds
        .map((sid) => SHINKANSEN_STATIONS[sid])
        .filter(Boolean)
        .map((st, idx) => ({
          idx,
          id: st.id,
          name: st.zh,
          nameEn: st.en,
          lat: st.lat,
          lng: st.lng,
          isShk: true,
        }));
    } else if (poi.category === 'urban_rail' && URBAN_RAIL_STOPS[poi.code]?.length >= 2) {
      let chosenStops = URBAN_RAIL_STOPS[poi.code];
      if (poi.code === 'NARITA_EXP' && URBAN_RAIL_BRANCHES.NARITA_EXP_SHINJUKU?.length >= 2 && Number.isFinite(poi.lat) && Number.isFinite(poi.lng)) {
        const yokNear = findNearestStationOnLine(chosenStops, poi.lat, poi.lng);
        const shjNear = findNearestStationOnLine(URBAN_RAIL_BRANCHES.NARITA_EXP_SHINJUKU, poi.lat, poi.lng);
        if (shjNear?.distKm != null && (yokNear?.distKm == null || shjNear.distKm < yokNear.distKm)) {
          chosenStops = URBAN_RAIL_BRANCHES.NARITA_EXP_SHINJUKU;
        }
      }
      orderedStations = chosenStops.map((st, idx) => ({ ...st, idx }));
    } else if (allStationsData && matchedOsmLine) {
      orderedStations = getOrderedStationsForLine(matchedOsmLine, allStationsData);
    }

    if (orderedStations.length < 2) {
      const curated =
        poi.category === 'urban_rail'
          ? URBAN_RAIL_STOPS[poi.code]
          : poi.category === 'limited_express'
          ? LIMITED_EXPRESS_STOPS[poi.id]
          : null;
      if (Array.isArray(curated) && curated.length >= 2) {
        orderedStations = curated.map((st, idx) => ({ ...st, idx }));
      }
    }

    const dirLabels = buildLineDirectionLabels({
      lineName: matchedOsmLine?.n || lineName,
      routeZh: poi.routeZh || profile.routeZh,
      orderedStations,
    });
    const lineAlerts = matchRailAlertsForLine(lineName, alerts);

    // Representative station timetable along this line (anchored to nearest station from click coords)
    const nearMatch = findNearestStationOnLine(orderedStations, poi.lat, poi.lng);
    const repStation =
      nearMatch?.station ||
      orderedStations[Math.floor(orderedStations.length / 2)] ||
      orderedStations[0] ||
      null;
    const isCuratedUrban = poi.category === 'urban_rail' && Boolean(poi.code);
    const isCuratedLex = poi.category === 'limited_express' && Boolean(poi.id);
    const repTt =
      poi.category === 'shinkansen_line'
        ? buildStationTimetable({
            stationName: repStation?.name || '東京',
            stationId: repStation?.id || '',
            lat: repStation?.lat ?? poi.lat,
            lng: repStation?.lng ?? poi.lng,
            shinkansenCodes: poi.code ? [poi.code] : ['TOKAIDO'],
            railAlerts: alerts,
            nowDate,
            limitPerDir: 6,
          })
        : buildStationTimetable({
            stationName: repStation?.name || dirLabels.dirB || lineName,
            lat: repStation?.lat ?? poi.lat,
            lng: repStation?.lng ?? poi.lng,
            curatedUrbanCodes: isCuratedUrban ? [poi.code] : [],
            curatedLexIds: isCuratedLex ? [poi.id] : [],
            lineNames: isCuratedUrban || isCuratedLex ? [] : [matchedOsmLine?.n || lineName],
            operators: [matchedOsmLine?.o || profile.operator],
            allRailwaysData,
            allStationsData,
            railAlerts: alerts,
            nowDate,
            limitPerDir: 6,
          });

    return {
      mode: 'line',
      lineName,
      profile,
      matchedOsmLine,
      orderedStations,
      dirLabels,
      lineAlerts,
      repStation,
      repTt,
    };
  }, [poi, isRailLinePoi, isRailStationPoi, cityLive, allRailwaysData, allStationsData, nowTs]);

  const nearby = useMemo(() => {
    if (!poi || !Number.isFinite(poi.lat) || !Number.isFinite(poi.lng)) {
      return { stations: [], airports: [] };
    }
    const stations = SHINKANSEN_STATION_LIST.map((s) => ({
      ...s,
      distKm: haversineKm([poi.lat, poi.lng], [s.lat, s.lng]),
    }))
      .sort((a, b) => a.distKm - b.distKm)
      .slice(0, 3);

    const airports = ALL_JP_AIRPORTS.map((a) => ({
      ...a,
      distKm: haversineKm([poi.lat, poi.lng], [a.lat, a.lng]),
    }))
      .sort((a, b) => a.distKm - b.distKm)
      .slice(0, 2);

    return { stations, airports };
  }, [poi]);

  if (!poi) return null;
  const meta = CAT_LABELS[poi.category] || { zh: '地點詳情', ja: 'スポット詳細', en: 'Location Details', color: '#0b5cab' };
  const pref = poi.prefId ? PREF_BY_ID[poi.prefId] : null;
  const prefDisplay = pref
    ? L === 'en'
      ? pref.name_en
      : L === 'ja'
      ? zhToJaText(pref.name_zh)
      : pref.name_zh
    : '';
  const poiMainTitle = pickName(poi, L) || poi.title || poi.line || poi.kjName;

  // Check-in & Ride Log integration (respects JMA Volcano Lv.2+ safety rule)
  const isRestrictedVolcano = poi.category === 'volcanoes' && (poi.alertLevel || 1) >= 2;
  const checkinModule =
    poi.module ||
    (poi.category === 'attractions' && poi.type === 'unesco'
      ? 'heritage'
      : poi.category === 'onsen_ski' && poi.type === 'ski'
      ? 'ski'
      : POI_TO_CHECKIN_MODULE[poi.category] || null);
  const checkinSpotId = String(poi.id || poi.icao || poi.code || poi.zh || poi.n || '');
  const existingPoiVisit = checkinModule
    ? (checkinVisits || []).find((v) => v.module === checkinModule && String(v.spotId) === checkinSpotId) || null
    : null;
  const canCheckinPoi = Boolean(onOpenCheckinModal && checkinModule && checkinSpotId && !isRestrictedVolcano);
  const handleTriggerCheckin = () => {
    if (!canCheckinPoi) return;
    const prefObj = pref || inferPrefectureFromCoords(poi.lat, poi.lng);
    onOpenCheckinModal(
      {
        id: checkinSpotId,
        module: checkinModule,
        canonicalKey: poi.canonicalKey || null,
        name_zh: poi.name_zh || poi.zh || poiMainTitle,
        name_ja: poi.name_ja || poi.ja || poi.zh || poiMainTitle,
        name_en: poi.name_en || poi.en || poiMainTitle,
        prefecture: poi.prefecture || prefObj?.name_ja || prefObj?.name_zh || '',
        lat: poi.lat,
        lng: poi.lng,
        image_url: poi.image_url || null,
      },
      existingPoiVisit
    );
  };

  return (
    <aside className="inspector" aria-label="Japan POI Detail Drawer">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ color: meta.color, fontWeight: 700 }}>
            {meta[L] || meta.zh}
            {prefDisplay ? ` · ${prefDisplay}` : ''}
          </span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            {onCollapseToMap && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={onCollapseToMap}
                style={{ padding: '2px 7px', fontSize: 10.5 }}
                title={tr(L, '縮細睇地圖', '地図を広げる', 'Shrink to Map')}
              >
                <Map size={12} /> {tr(L, '縮細地圖', '地図へ', 'Map')}
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
              <X size={14} />
            </button>
          </div>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16.5 }}>
          {poiMainTitle}
        </h2>
        {poi.en && poiMainTitle !== poi.en && (
          <div className="inspector-subtitle">{poi.en}</div>
        )}

        {(canCheckinPoi || (isRailLinePoi && onOpenRideModal)) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            {canCheckinPoi && (
              <button
                type="button"
                className={`btn btn-sm ${existingPoiVisit ? '' : 'btn-primary'}`}
                onClick={handleTriggerCheckin}
                style={
                  existingPoiVisit
                    ? { background: '#ecfdf5', borderColor: '#10b981', color: '#047857', fontWeight: 800 }
                    : undefined
                }
              >
                {existingPoiVisit
                  ? `✓ ${tr(L, '已打卡・編輯紀錄', 'チェックイン済・編集', 'Checked In · Edit')}`
                  : `📍 ${tr(L, '立即打卡', 'チェックイン', 'Check In')}`}
              </button>
            )}
            {isRailLinePoi && onOpenRideModal && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  onOpenRideModal({
                    lineKey: poi.category === 'shinkansen_line' && poi.code ? `SHK:${poi.code}` : `OSM:${poi.n || poi.zh || ''}`,
                    lineName: poi.n || poi.zh || poiMainTitle,
                    color: poi.col || poi.color || '#059669',
                  })
                }
              >
                🚄 {tr(L, '記錄本路線乘車里程', 'この路線の乗車記録', 'Log Rail Ride')}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="inspector-body" ref={bodyRef}>
        {(poi.category === 'checkin_castles' || poi.category === 'checkin_visited') && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            {poi.image_url && (
              <img
                src={poi.image_url}
                alt={poiMainTitle}
                loading="lazy"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                style={{ width: '100%', height: 150, objectFit: 'cover', borderRadius: 8, marginBottom: 8 }}
              />
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 6 }}>
              {poi.castle_no && (
                <span className="popup-spec-pill" style={{ background: '#fef3c7', color: '#92400e', fontWeight: 800 }}>
                  🏯 No.{String(poi.castle_no).padStart(2, '0')}
                </span>
              )}
              {poi.preservation_key && CASTLE_PRESERVATION_BY_KEY[poi.preservation_key] && (
                <span
                  className="popup-spec-pill"
                  style={{
                    background: `${CASTLE_PRESERVATION_BY_KEY[poi.preservation_key].color}18`,
                    color: CASTLE_PRESERVATION_BY_KEY[poi.preservation_key].color,
                    fontWeight: 800,
                  }}
                >
                  {tr(
                    L,
                    CASTLE_PRESERVATION_BY_KEY[poi.preservation_key].zh,
                    CASTLE_PRESERVATION_BY_KEY[poi.preservation_key].ja,
                    CASTLE_PRESERVATION_BY_KEY[poi.preservation_key].en
                  )}
                </span>
              )}
              {poi.prefecture && <span className="popup-spec-pill">📍 {poi.prefecture}</span>}
              {poi.visitedDate && <span className="popup-spec-pill" style={{ background: '#d1fae5', color: '#047857' }}>📅 {poi.visitedDate}</span>}
              {poi.rating && <span className="popup-spec-pill" style={{ color: '#d97706' }}>{'★'.repeat(poi.rating)}</span>}
            </div>
            {(poi.description_zh || poi.description_ja || poi.description_en) && (
              <div style={{ fontSize: 12, color: '#334155', lineHeight: 1.55, marginBottom: 6 }}>
                {L === 'en'
                  ? poi.description_en || poi.description_zh
                  : L === 'ja'
                  ? poi.description_ja || poi.description_zh
                  : poi.description_zh || poi.description_ja}
              </div>
            )}
            {poi.notes && (
              <div style={{ fontSize: 11.8, color: '#0f172a', background: '#f8fafc', padding: '6px 8px', borderRadius: 6, marginBottom: 6 }}>
                📝 {poi.notes}
              </div>
            )}
            {(poi.address_zh || poi.address_ja || poi.opening_hours || poi.admission_fee) && (
              <div style={{ fontSize: 11.2, color: '#475569', display: 'flex', flexDirection: 'column', gap: 3 }}>
                {(poi.address_zh || poi.address_ja) && (
                  <div>📍 {L === 'ja' ? poi.address_ja || poi.address_zh : poi.address_zh || poi.address_ja}</div>
                )}
                {poi.opening_hours && <div>🕐 {poi.opening_hours}</div>}
                {poi.admission_fee && <div>💴 {poi.admission_fee}</div>}
              </div>
            )}
          </div>
        )}

        {poi.category === 'earthquakes' && (
          <div className="stat-grid" style={{ marginBottom: 10 }}>
            <div className="stat-card">
              <div className="stat-card-label">{tr(L, '最大震度', '最大震度', 'Max Shindo')}</div>
              <div className="stat-card-val">
                <span
                  style={{
                    background: getShindoMeta(poi.maxScale).bg,
                    color: getShindoMeta(poi.maxScale).color,
                    padding: '2px 8px',
                    borderRadius: 999,
                    fontSize: 13,
                  }}
                >
                  {L === 'en'
                    ? getShindoMeta(poi.maxScale).en
                    : L === 'ja'
                    ? zhToJaText(getShindoMeta(poi.maxScale).zh)
                    : getShindoMeta(poi.maxScale).zh}
                </span>
              </div>
              {poi.time && (
                <div className="stat-card-meta num">
                  {formatIsoToJst(poi.time, { withDate: true })}
                </div>
              )}
            </div>
            <div className="stat-card">
              <div className="stat-card-label">{tr(L, '規模 / 深度', '規模 / 深さ', 'Mag / Depth')}</div>
              <div className="stat-card-val num">M{poi.magnitude?.toFixed(1)} · {poi.depthKm}km</div>
              <div className="stat-card-meta">
                {tr(L, '海嘯', '津波', 'Tsunami')}:{' '}
                {poi.tsunami === 'None' ? tr(L, '無', 'なし', 'None') : poi.tsunami}
              </div>
            </div>
            {poi.points?.length > 0 && (
              <div className="stat-card" style={{ gridColumn: '1 / -1' }}>
                <div className="stat-card-label">{tr(L, '主要觀測震度地區', '各地の震度観測', 'Observed Intensities')}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                  {poi.points.slice(0, 10).map((pt, i) => (
                    <span key={i} style={{ fontSize: 10.5, background: '#f1f5f9', padding: '2px 6px', borderRadius: 4 }}>
                      {pt.pref} {pt.addr} ({getShindoMeta(pt.scale).label})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {poi.category === 'volcanoes' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="stat-card-label">{tr(L, '噴火警戒等級', '噴火警戒レベル', 'Eruption Alert Level')}</span>
              <span
                style={{
                  background: getVolcanoLevelStyle(poi.alertLevel).bg,
                  color: getVolcanoLevelStyle(poi.alertLevel).color,
                  fontSize: 11,
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: 999,
                }}
              >
                {L === 'en'
                  ? getVolcanoLevelStyle(poi.alertLevel).en
                  : L === 'ja'
                  ? zhToJaText(getVolcanoLevelStyle(poi.alertLevel).zh)
                  : getVolcanoLevelStyle(poi.alertLevel).zh}
              </span>
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 700, marginTop: 6 }}>{poi.statusName} ({poi.condition})</div>
            {poi.reportDatetime && (
              <div className="num" style={{ fontSize: 10.8, color: '#64748b', marginTop: 4 }}>
                {tr(L, '發表時間', '発表時刻', 'Issued')}: {formatIsoToJst(poi.reportDatetime, { withDate: true })}
              </div>
            )}
          </div>
        )}

        {poi.category === 'amedas' && (
          <div className="stat-grid" style={{ marginBottom: 10 }}>
            <div className="stat-card">
              <div className="stat-card-label">{tr(L, '即時氣溫', '現在気温', 'Temp')}</div>
              <div className="stat-card-val num">{poi.temp != null ? `${poi.temp.toFixed(1)}°C` : '—'}</div>
            </div>
            <div className="stat-card">
              <div className="stat-card-label">{tr(L, '1h雨量 / 風速', '1h降水量 / 風速', 'Rain / Wind')}</div>
              <div className="stat-card-val num" style={{ fontSize: 13.5 }}>
                {poi.rain1h ?? 0}mm · {poi.wind ?? '—'}m/s
              </div>
              <div className="stat-card-meta">{tr(L, `標高 ${poi.altM}m`, `標高 ${poi.altM}m`, `Elev ${poi.altM}m`)}</div>
            </div>
          </div>
        )}

        {poi.category === 'marine_buoys' && (
          <div className="stat-grid" style={{ marginBottom: 10 }}>
            <div className="stat-card">
              <div className="stat-card-label">{tr(L, '實時浪高', 'リアルタイム波高', 'Wave Height')}</div>
              <div className="stat-card-val num" style={{ color: '#0284c7' }}>
                {poi.waveHeightM != null ? `${poi.waveHeightM.toFixed(2)} m` : '—'}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-card-label">{tr(L, '湧浪週期 / 海溫', '周期 / 海面水温', 'Period / SST')}</div>
              <div className="stat-card-val num" style={{ fontSize: 13.5 }}>
                {poi.wavePeriodS != null ? `${poi.wavePeriodS.toFixed(1)}s` : '—'} ·{' '}
                {poi.seaTempC != null ? `${poi.seaTempC.toFixed(1)}°C` : '—'}
              </div>
            </div>
          </div>
        )}

        {poi.category === 'power_grid' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>
              ⚡ {poi.freq} · {tr(L, `裝機容量 ~${poi.capGw} GW`, `設備容量 ~${poi.capGw} GW`, `Capacity ~${poi.capGw} GW`)}
            </div>
            <div style={{ fontSize: 11.5, color: '#475569', marginTop: 4 }}>
              {L === 'en' ? poi.noteEn : L === 'ja' ? zhToJaText(poi.noteZh) : poi.noteZh}
            </div>
          </div>
        )}

        {poi.category === 'nuclear' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700 }}>
              {poi.operator} · {poi.units} {tr(L, '機組', '基', 'Units')} · {poi.mwe} MWe
            </div>
            <div style={{ fontSize: 11.5, color: '#475569', marginTop: 4 }}>
              {tr(L, `基準空間線量參考：${poi.ambientUSv} μSv/h`, `基準空間線量目安：${poi.ambientUSv} μSv/h`, `Ambient ref: ${poi.ambientUSv} μSv/h`)}
            </div>
            <div style={{ fontSize: 11.5, color: '#334155', marginTop: 4 }}>
              {L === 'en' ? poi.noteEn : L === 'ja' ? zhToJaText(poi.noteZh) : poi.noteZh}
            </div>
          </div>
        )}

        {poi.category === 'active_faults' && (() => {
          const rm = getFaultRankMeta(poi.rank, L);
          const magStr =
            poi.magMin != null
              ? poi.magMax && poi.magMax !== poi.magMin
                ? `${poi.magType || 'Mw'} ${poi.magMin}〜${poi.magMax}`
                : `${poi.magType || 'Mw'} ${poi.magMin}`
              : '—';
          return (
            <div className="stat-card" style={{ marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                <span style={{ background: rm.bg, color: rm.color, border: `1px solid ${rm.border}`, fontSize: 11, fontWeight: 800, padding: '2px 9px', borderRadius: 999 }}>
                  {rm.label}
                </span>
                <span className="num" style={{ fontSize: 11, color: '#64748b', fontWeight: 700 }}>{poi.id}</span>
              </div>
              <div className="rail-spec-grid">
                <div className="rail-spec-item">
                  <div className="rail-spec-lbl">{tr(L, '30年發生機率 (最大/平均)', '30年発生確率 (最大/平均)', '30-Yr Prob (Max/Avg)')}</div>
                  <div className="rail-spec-val num" style={{ color: rm.color }}>
                    {formatFaultProb(poi.t30Max, L)}
                    {poi.t30Avr != null && poi.t30Avr !== poi.t30Max ? ` (${tr(L, '平均', '平均', 'Avg')} ${formatFaultProb(poi.t30Avr, L)})` : ''}
                  </div>
                </div>
                <div className="rail-spec-item">
                  <div className="rail-spec-lbl">{tr(L, '50年發生機率', '50年発生確率', '50-Yr Prob')}</div>
                  <div className="rail-spec-val num">{formatFaultProb(poi.t50Max, L)}</div>
                </div>
                <div className="rail-spec-item">
                  <div className="rail-spec-lbl">{tr(L, '想定規模 / 斷層長', '想定規模 / 断層長', 'Magnitude / Length')}</div>
                  <div className="rail-spec-val num">
                    {magStr} {poi.lenKm != null ? `· ${poi.lenKm} km` : ''}
                  </div>
                </div>
                <div className="rail-spec-item">
                  <div className="rail-spec-lbl">{tr(L, '傾角 / 走向 / 上端深度', '傾斜 / 走向 / 上端深さ', 'Dip / Strike / Top Depth')}</div>
                  <div className="rail-spec-val num">
                    {poi.dip != null ? `${poi.dip}°` : '—'} · {poi.str != null ? `${poi.str}°` : '—'} · {poi.depKm != null ? `${poi.depKm} km` : '—'}
                  </div>
                </div>
              </div>
              {(poi.avract || poi.newact) && (
                <div style={{ fontSize: 11.5, color: '#334155', marginTop: 8 }}>
                  {poi.avract ? tr(L, `平均活動間隔：約 ${poi.avract.toLocaleString()} 年`, `平均活動間隔：約${poi.avract.toLocaleString()}年`, `Mean recurrence: ~${poi.avract.toLocaleString()} yrs`) : ''}
                  {poi.avract && poi.newact ? ' · ' : ''}
                  {poi.newact ? tr(L, `最新活動：約 ${poi.newact.toLocaleString()} 年前`, `最新活動：約${poi.newact.toLocaleString()}年前`, `Last rupture: ~${poi.newact.toLocaleString()} yrs ago`) : ''}
                </div>
              )}
              <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 6 }}>
                {tr(
                  L,
                  `出處：防災科研 NIED J-SHIS 主要活斷層 (${poi.ver || 'Y2024'}) · 政府地震本部長期評估`,
                  `出典：防災科研 NIED J-SHIS 主要活断層 (${poi.ver || 'Y2024'})・地震本部 長期評価`,
                  `Source: NIED J-SHIS Major Active Faults (${poi.ver || 'Y2024'}) / HERP`
                )}
              </div>
            </div>
          );
        })()}

        {poi.category === 'subduction_zones' && (() => {
          const isRank3 = poi.rank === 'III';
          const badgeColor = isRank3 ? '#be123c' : '#d97706';
          const badgeBg = isRank3 ? '#fff1f2' : '#fffbeb';
          return (
            <div className="stat-card" style={{ marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                <span style={{ background: badgeBg, color: badgeColor, border: `1px solid ${badgeColor}44`, fontSize: 11, fontWeight: 800, padding: '2px 9px', borderRadius: 999 }}>
                  {tr(L, `海溝地震 ${poi.rank} 級`, `海溝型地震 ${poi.rank}ランク`, `Subduction Rank ${poi.rank}`)}
                </span>
                <span className="num" style={{ fontSize: 12, fontWeight: 800, color: '#0f172a' }}>{poi.mag}</span>
              </div>
              <div style={{ background: badgeBg, border: `1px solid ${badgeColor}33`, borderRadius: 8, padding: '8px 10px', marginBottom: 8 }}>
                <div style={{ fontSize: 10.5, color: '#64748b' }}>
                  {tr(L, '今後 30 年內發生機率 (2026-01-01 基準)', '今後30年以内の発生確率 (2026年1月1日基準)', '30-Yr Occurrence Probability (Ref 2026-01-01)')}
                </div>
                <div style={{ fontWeight: 800, fontSize: 13.5, color: badgeColor, marginTop: 2 }}>
                  {L === 'en' ? poi.prob30En : L === 'ja' ? poi.prob30Ja : poi.prob30Zh}
                </div>
              </div>
              <div style={{ fontSize: 11.8, color: '#1e293b', marginBottom: 4 }}>
                <strong>{tr(L, '平均活動間隔：', '平均活動間隔：', 'Mean Interval: ')}</strong>
                {L === 'en' ? poi.intervalEn : L === 'ja' ? poi.intervalJa : poi.intervalZh}
              </div>
              <div style={{ fontSize: 11.8, color: '#1e293b', marginBottom: 6 }}>
                <strong>{tr(L, '最近一次主要地震：', '最新活動：', 'Latest Major Event: ')}</strong>
                {L === 'en' ? poi.latestEn : L === 'ja' ? poi.latestJa : poi.latestZh}
              </div>
              <div style={{ fontSize: 11.5, color: '#475569', lineHeight: 1.5 }}>
                {L === 'en' ? poi.noteEn : L === 'ja' ? poi.noteJa : poi.noteZh}
              </div>
            </div>
          );
        })()}

        {poi.category === 'geo_seismic_probe' && (() => {
          const g = poi.geology;
          const gr = poi.ground;
          const pr = poi.prob;
          const arvMeta = getArvMeta(gr?.arv, L);
          const p6lColor = getProbColor(pr?.p30_6l);
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10 }}>
              {poi.meshcode && (
                <div className="num" style={{ fontSize: 11, color: '#64748b' }}>
                  {tr(L, `250m 標準地域網格：${poi.meshcode}`, `250m地域メッシュ：${poi.meshcode}`, `250m Mesh: ${poi.meshcode}`)}
                </div>
              )}
              {g && (
                <div className="stat-card">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <span style={{ width: 13, height: 13, borderRadius: 3, background: g.hex ? `#${g.hex}` : '#cbd5e1', border: '1px solid #64748b', flexShrink: 0 }} />
                    <strong style={{ fontSize: 12.5, color: '#0f172a' }}>
                      {L === 'en' ? (g.groupEn || g.groupJa) : g.groupJa}
                    </strong>
                    {g.symbol && <span className="num" style={{ fontSize: 10.5, color: '#64748b' }}>({g.symbol})</span>}
                  </div>
                  <div style={{ fontSize: 11.5, color: '#334155' }}>
                    {tr(L, '地質時代：', '地質時代：', 'Formation Age: ')}
                    {L === 'en' ? (g.ageEn || g.ageJa) : g.ageJa}
                  </div>
                  <div style={{ fontSize: 11.8, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>
                    {tr(L, '岩質分類：', '岩相：', 'Lithology: ')}
                    {L === 'en' ? (g.lithologyEn || g.lithologyJa) : g.lithologyJa}
                  </div>
                </div>
              )}
              {gr && (
                <div className="stat-card" style={{ background: arvMeta.bg, borderColor: `${arvMeta.color}44` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#334155' }}>
                      {tr(L, '微地形地盤與表層增幅率 (ARV)', '微地形区分・表層地盤増幅率 (ARV)', 'Microtopography & Ground Amp (ARV)')}
                    </span>
                    <span className="num" style={{ fontSize: 14, fontWeight: 900, color: arvMeta.color }}>
                      {gr.arv != null ? `${gr.arv.toFixed(2)}x` : '—'}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#0f172a' }}>
                    {gr.jname || '—'} · <span style={{ color: arvMeta.color }}>{arvMeta.label}</span>
                  </div>
                  {gr.avs30 != null && (
                    <div className="num" style={{ fontSize: 11, color: '#475569', marginTop: 3 }}>
                      {tr(L, `表層 30m 平均S波速度 AVS30：${gr.avs30} m/s`, `表層30m平均S波速度 AVS30：${gr.avs30} m/s`, `AVS30 Shear Velocity: ${gr.avs30} m/s`)}
                    </div>
                  )}
                </div>
              )}
              {pr && (
                <div className="stat-card" style={{ background: '#fef2f2', borderColor: '#fecaca' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#991b1b', marginBottom: 6 }}>
                    {tr(L, '未來 30 年地震動超越機率 (NIED J-SHIS Y2024)', '今後30年 地震動超過確率 (NIED J-SHIS Y2024)', '30-Yr Shindo Exceedance Prob (J-SHIS Y2024)')}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, textAlign: 'center' }}>
                    <div style={{ background: '#fff', borderRadius: 6, padding: '4px 2px' }}>
                      <div style={{ fontSize: 10, color: '#64748b' }}>{tr(L, '5弱+', '5弱+', '5L+')}</div>
                      <div className="num" style={{ fontSize: 12.5, fontWeight: 800, color: '#d97706' }}>{pr.p30_5l != null ? `${pr.p30_5l}%` : '—'}</div>
                    </div>
                    <div style={{ background: '#fff', borderRadius: 6, padding: '4px 2px' }}>
                      <div style={{ fontSize: 10, color: '#64748b' }}>{tr(L, '5強+', '5強+', '5U+')}</div>
                      <div className="num" style={{ fontSize: 12.5, fontWeight: 800, color: '#ea580c' }}>{pr.p30_5u != null ? `${pr.p30_5u}%` : '—'}</div>
                    </div>
                    <div style={{ background: '#fff', borderRadius: 6, padding: '4px 2px', border: `1px solid ${p6lColor}44` }}>
                      <div style={{ fontSize: 10, color: '#64748b' }}>{tr(L, '6弱+', '6弱+', '6L+')}</div>
                      <div className="num" style={{ fontSize: 13.5, fontWeight: 900, color: p6lColor }}>{pr.p30_6l != null ? `${pr.p30_6l}%` : '—'}</div>
                    </div>
                    <div style={{ background: '#fff', borderRadius: 6, padding: '4px 2px' }}>
                      <div style={{ fontSize: 10, color: '#64748b' }}>{tr(L, '6強+', '6強+', '6U+')}</div>
                      <div className="num" style={{ fontSize: 12.5, fontWeight: 800, color: '#7f1d1d' }}>{pr.p30_6u != null ? `${pr.p30_6u}%` : '—'}</div>
                    </div>
                  </div>
                </div>
              )}
              {Array.isArray(poi.topFaults) && poi.topFaults.length > 0 && (
                <div className="stat-card">
                  <div style={{ fontSize: 11.5, fontWeight: 800, color: '#0f172a', marginBottom: 5 }}>
                    {tr(L, '對此地點構成最大影響之主要地震斷層 (震度6弱+條件)', 'この地点に最大の影響を与える主要震源 (震度6弱以上)', 'Top Contributing Seismic Sources (Shindo 6L+)')}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {poi.topFaults.map((tf, idx) => (
                      <div key={`${tf.code}_${idx}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, fontSize: 11, borderTop: idx ? '1px solid #e2e8f0' : 'none', paddingTop: idx ? 4 : 0 }}>
                        <span style={{ fontWeight: 700, color: '#1e293b' }}>
                          {idx + 1}. {tf.name} {tf.mag ? `(${tf.mag})` : ''}
                        </span>
                        <span className="num" style={{ color: '#dc2626', fontWeight: 700, whiteSpace: 'nowrap' }}>
                          {tf.ijma != null ? `${tr(L, '震度', '震度', 'Ijma ')}${tf.ijma.toFixed(1)}` : ''}
                          {tf.i55Prob != null ? ` · ${tf.i55Prob}%` : tf.prob30 != null ? ` · ${tf.prob30}%` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {poi.category === 'expressways' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700 }}>
              {L === 'en' ? poi.connectsEn : L === 'ja' ? zhToJaText(poi.connectsZh) : poi.connectsZh}
            </div>
            <div className="num" style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
              {poi.lengthKm} km · ETC {poi.tollEtcJpy ? formatJpy(poi.tollEtcJpy) : tr(L, '免費', '無料', 'Free')}
            </div>
            {poi.live && (
              <div style={{ marginTop: 5, fontSize: 11.5, fontWeight: 700, color: poi.live.color }}>
                ● {L === 'en' ? `${poi.live.en}: ${poi.live.reasonEn}` : L === 'ja' ? `${zhToJaText(poi.live.zh)}：${zhToJaText(poi.live.reasonZh)}` : `${poi.live.zh}：${poi.live.reasonZh}`}
              </div>
            )}
          </div>
        )}

        {(poi.category === 'rail_construction' ||
          poi.category === 'rail_planned' ||
          poi.category === 'road_construction' ||
          poi.category === 'road_planned') && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
              <span
                style={{
                  display: 'inline-block',
                  width: 22,
                  borderTop: poi.category.endsWith('construction') ? '3px dashed #94a3b8' : '2.5px dotted #a1a1aa',
                }}
              />
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: 999,
                  background: '#f1f5f9',
                  color: '#475569',
                  border: '1px solid #cbd5e1',
                }}
              >
                {poi.category === 'rail_construction'
                  ? tr(L, '🚧 興建中鐵路', '🚧 建設中鉄道', '🚧 Under-Construction Rail')
                  : poi.category === 'rail_planned'
                  ? tr(L, '📐 規劃中鐵路', '📐 計画中鉄道', '📐 Planned Rail')
                  : poi.category === 'road_construction'
                  ? tr(L, '🚧 興建中道路', '🚧 建設中道路', '🚧 Under-Construction Road')
                  : tr(L, '📐 規劃中道路', '📐 計画中道路', '📐 Planned Road')}
              </span>
              {poi.km != null && (
                <span className="num" style={{ fontSize: 11.5, fontWeight: 700, color: '#334155' }}>
                  {poi.km} km
                </span>
              )}
            </div>
            {poi.o && (
              <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>
                🏢 {tr(L, '事業主體', '事業主体', 'Operator')}: {poi.o}
              </div>
            )}
            {poi.sec && (
              <div style={{ fontSize: 11.5, color: '#475569', marginTop: 3 }}>
                📍 {tr(L, '區間', '区間', 'Corridor')}: {poi.sec}
              </div>
            )}
            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#334155', marginTop: 4 }}>
              📅 {tr(L, '預計通車／進度', '開業・開通見通し', 'Schedule / Status')}:{' '}
              {tr(L, poi.open || '整備進行中', poi.openJa || poi.open || '整備中', poi.openEn || 'In progress')}
            </div>
            {(poi.sumZh || poi.sumJa || poi.sumEn) && (
              <div style={{ fontSize: 11.5, color: '#475569', marginTop: 6, lineHeight: 1.5 }}>
                {tr(L, poi.sumZh || '', poi.sumJa || '', poi.sumEn || '')}
              </div>
            )}
          </div>
        )}

        {poi.category === 'airports' && (() => {
          const linkedLines = URBAN_RAIL_LINES.filter((u) => u.iata && u.iata === poi.iata);
          return (
            <div className="stat-card" style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700 }}>
                {poi.iata} / {poi.icao} · {poi.runways} {tr(L, '跑道', '滑走路', 'Runways')} · {poi.paxM}M {tr(L, '年旅客', '年間旅客', 'Pax/yr')}
              </div>
              <div style={{ fontSize: 11.5, color: '#0369a1', marginTop: 4 }}>
                🚆 {L === 'en' ? poi.railEn : L === 'ja' ? zhToJaText(poi.railZh) : poi.railZh}
              </div>
              {linkedLines.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  {linkedLines.map((u) => (
                    <button
                      key={u.code}
                      type="button"
                      className="btn-soft"
                      onClick={() => onSelectUrbanLine?.(u)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        padding: '4px 8px',
                        fontSize: 11,
                        fontWeight: 700,
                        borderColor: `${u.color}55`,
                        color: '#0f172a',
                      }}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 99,
                          background: u.color || '#0284c7',
                          display: 'inline-block',
                          flexShrink: 0,
                        }}
                      />
                      <span>{pickName(u, L)}</span>
                    </button>
                  ))}
                </div>
              )}
              {poi.metar?.rawOb && (
                <div className="num" style={{ fontSize: 10.5, background: '#f8fafc', padding: 6, borderRadius: 6, marginTop: 6 }}>
                  METAR: {poi.metar.rawOb}
                </div>
              )}
            </div>
          );
        })()}

        {railInfo?.mode === 'line' && (() => {
          const { profile, matchedOsmLine, orderedStations, dirLabels, lineAlerts, repStation, repTt } = railInfo;
          const activeLine = repTt?.lines?.[0] || null;
          const activeDir =
            activeLine?.directions?.find((d) => d.dirId === selectedDirId) ||
            activeLine?.directions?.[0] ||
            null;
          const stCount = poi.st || orderedStations.length || poi.stationIds?.length || 0;
          const kmLen = poi.km || poi.lengthKm || matchedOsmLine?.km || URBAN_RAIL_META[poi.code]?.km || 0;
          return (
            <>
              <div className="stat-card" style={{ marginBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ background: profile.color || '#0b5cab', color: '#fff', fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 999 }}>
                      {L === 'en' ? profile.categoryLabelEn : L === 'ja' ? zhToJaText(profile.categoryLabelZh) : profile.categoryLabelZh}
                    </span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>{profile.operator}</span>
                  </div>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 800,
                      padding: '2px 7px',
                      borderRadius: 999,
                      background: lineAlerts.length ? '#fff7ed' : '#ecfdf5',
                      color: lineAlerts.length ? '#dc2626' : '#059669',
                      border: `1px solid ${lineAlerts.length ? '#fed7aa' : '#a7f3d0'}`,
                    }}
                  >
                    {lineAlerts.length ? `⚠ ${lineAlerts[0].status}` : tr(L, '● 正常運行', '● 平常運転', '● Normal')}
                  </span>
                </div>

                {dirLabels?.terminiZh && (
                  <div style={{ fontSize: 12.2, fontWeight: 700, color: '#0b5cab', marginBottom: 4 }}>
                    ⇄ {L === 'ja' ? zhToJaText(dirLabels.terminiZh) : dirLabels.terminiZh}
                  </div>
                )}

                <div className="rail-spec-grid">
                  <div className="rail-spec-item">
                    <div className="rail-spec-lbl">{tr(L, '車站數 · 單線里程', '駅数 · 営業キロ', 'Stations · Length')}</div>
                    <div className="rail-spec-val num">
                      {stCount > 0 ? `${stCount}${tr(L, '站', '駅', ' stns')}` : '—'}
                      {kmLen > 0 ? ` · ${kmLen} km` : ''}
                    </div>
                  </div>
                  <div className="rail-spec-item">
                    <div className="rail-spec-lbl">{tr(L, '平均班距 · 最高時速', '運行間隔 · 最高速度', 'Headway · Speed')}</div>
                    <div className="rail-spec-val num">
                      {L === 'en' ? profile.headwayLabelEn : L === 'ja' ? zhToJaText(profile.headwayLabelZh) : profile.headwayLabelZh} · {profile.maxSpeedKmh}km/h
                    </div>
                  </div>
                  <div className="rail-spec-item">
                    <div className="rail-spec-lbl">{tr(L, '首末班時間', '始発・終電', 'Service Hours')}</div>
                    <div className="rail-spec-val num">{profile.firstTrain} – {profile.lastTrain}</div>
                  </div>
                  <div className="rail-spec-item">
                    <div className="rail-spec-lbl">{tr(L, '運行車種', '運行種別', 'Services')}</div>
                    <div className="rail-spec-val">{(profile.services || []).map((s) => s.short).join('・')}</div>
                  </div>
                </div>

                <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 7, lineHeight: 1.5 }}>
                  <div><strong>{tr(L, '🎫 交通系 IC：', '🎫 交通系IC：', '🎫 IC Card: ')}</strong>{L === 'ja' ? zhToJaText(profile.icCardZh) : profile.icCardZh}</div>
                  <div><strong>{tr(L, '🚄 周遊券 / JR Pass：', '🚄 フリーきっぷ・パス：', '🚄 Rail Pass: ')}</strong>{L === 'ja' ? zhToJaText(profile.jrPassZh) : profile.jrPassZh}</div>
                </div>

                {lineAlerts.length > 0 && (
                  <div style={{ marginTop: 7, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {lineAlerts.map((al) => (
                      <div key={al.id} style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 6, padding: 6, fontSize: 11 }}>
                        <strong style={{ color: '#dc2626' }}><AlertTriangle size={11} style={{ verticalAlign: 'middle' }} /> {al.line} ({al.status})</strong>
                        {al.detail && <div style={{ color: '#475569', marginTop: 2 }}>{al.detail}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {repTt && activeLine && activeDir && (
                <TrainTimetableBoard
                  lang={L}
                  stationName={repStation?.name || railInfo.lineName}
                  titleZh={`代表站時刻 (${repStation?.name || railInfo.lineName})`}
                  titleJa={`代表駅時刻表 (${repStation?.name || railInfo.lineName})`}
                  titleEn={`Departures (${repStation?.name || railInfo.lineName})`}
                  jst={repTt.jst}
                  lines={repTt.lines}
                  activeLine={activeLine}
                  showLineTabs={false}
                  activeDir={activeDir}
                  onSelectDir={(dirId) => setDirSel({ poiKey, dirId })}
                  resetKey={`${poiKey}_rep`}
                  onCollapseToMap={onCollapseToMap || onClose}
                  onCloseDrawer={onClose}
                  onJumpToStation={(stop) => {
                    if (stop?.isShk) {
                      onSelectShinkansenStation?.(stop.id);
                    } else if (stop) {
                      onSelectRailStation?.(stop, true);
                    }
                  }}
                  onHighlightTrainOnMap={(lineInfo, dep) => onHighlightTrainRoute?.(lineInfo, dep)}
                />
              )}

              {orderedStations.length > 0 && (
                <div className="stat-card" style={{ marginBottom: 10 }}>
                  <div className="stat-card-label">
                    {tr(L, `沿線停靠車站 (${orderedStations.length} 站 · 點擊看各站時刻表)`, `路線駅一覧 (${orderedStations.length}駅 · タップで時刻表)`, `Line Stations (${orderedStations.length})`)}
                  </div>
                  <div className="station-chain">
                    {orderedStations.map((st, idx) => (
                      <button
                        key={st.id || idx}
                        type="button"
                        className="station-chain-btn"
                        onClick={() => {
                          if (st.isShk) {
                            onSelectShinkansenStation?.(st.id);
                          } else {
                            onSelectRailStation?.(st, true);
                          }
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                          <span className="num" style={{ fontSize: 10.5, fontWeight: 700, color: '#64748b', width: 20 }}>
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>
                            {st.name.endsWith('駅') ? st.name : `${st.name}駅`}
                          </span>
                          {st.nameEn && <span style={{ fontSize: 10.5, color: '#64748b' }}>{st.nameEn}</span>}
                        </span>
                        <span style={{ fontSize: 10.5, fontWeight: 700, color: '#0b5cab', flexShrink: 0 }}>
                          {tr(L, '時刻表 ›', '時刻表 ›', 'Times ›')}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          );
        })()}

        {railInfo?.mode === 'station' && (() => {
          const { cleanName, tt } = railInfo;
          const ttLines = tt?.lines || [];
          const defaultKey = ttLines.length >= 2 ? '__ALL__' : ttLines[0]?.lineName || null;
          const selectedLineKey = lineSel.poiKey === poiKey && lineSel.lineName ? lineSel.lineName : defaultKey;
          const isAllSelected = selectedLineKey === '__ALL__' && ttLines.length >= 2;
          const activeLine = isAllSelected ? null : ttLines.find((l) => l.lineName === selectedLineKey) || ttLines[0] || null;
          const activeDir =
            activeLine?.directions?.find((d) => d.dirId === selectedDirId) ||
            activeLine?.directions?.[0] ||
            null;
          const diagName = diagSel.poiKey === poiKey ? diagSel.lineName : null;
          const diagramLine = activeLine || ttLines.find((l) => l.lineName === diagName) || ttLines[0] || null;
          const activeSpecLine = activeLine || diagramLine || null;
          const ttNames = new Set(ttLines.map((l) => l.lineName));
          const suppressedSet = new Set(tt?.suppressedOsmNames || []);
          const extraRawLines = (poi.allLines?.length ? poi.allLines : poi.lines || []).filter(
            (ln) => !ttNames.has(ln) && !suppressedSet.has(ln)
          );
          const anySusp = ttLines.some((l) => l.alertStatus === 'suspended');
          const anyDel = ttLines.some((l) => l.alertStatus === 'delayed');
          const badgeStatus = activeLine ? activeLine.alertStatus : anySusp ? 'suspended' : anyDel ? 'delayed' : 'on_time';
          const badgeAlert = activeLine ? activeLine.alerts?.[0] : ttLines.find((l) => l.alerts?.length)?.alerts?.[0];

          const handleJumpStationStop = (stop) => {
            if (!stop || stop.isVirtualHub) return;
            if (stop.isShk && stop.id) {
              onSelectShinkansenStation?.(stop.id);
            } else {
              onSelectRailStation?.(stop, true);
            }
          };

          return (
            <>
              <div className="stat-card" style={{ marginBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 5 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>
                    {tr(L, `停靠與轉乘路線 (${ttLines.length + extraRawLines.length} 條)`, `乗り入れ・乗換路線 (${ttLines.length + extraRawLines.length}路線)`, `Transfer & Serving Lines (${ttLines.length + extraRawLines.length})`)}
                  </div>
                  {ttLines.length > 0 && (
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 800,
                        padding: '1px 7px',
                        borderRadius: 999,
                        background: badgeStatus === 'on_time' ? '#ecfdf5' : '#fef2f2',
                        color: badgeStatus === 'on_time' ? '#059669' : '#dc2626',
                        border: `1px solid ${badgeStatus === 'on_time' ? '#a7f3d0' : '#fecaca'}`,
                      }}
                    >
                      {badgeStatus === 'on_time'
                        ? tr(L, '● 正常運行', '● 平常運転', '● Normal')
                        : badgeAlert?.status || tr(L, '● 延誤影響', '● 遅延・乱れ', '● Delayed')}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {ttLines.map((ln) => {
                    const isFocused = !isAllSelected && activeLine?.lineName === ln.lineName;
                    const txtColor = ln.textColor || getContrastTextColor(ln.color);
                    return (
                      <button
                        key={ln.code || ln.lineName}
                        type="button"
                        className="pill-btn"
                        style={{
                          fontSize: 10.6,
                          padding: '2px 8px',
                          background: ln.color,
                          color: txtColor,
                          borderColor: isFocused ? '#0f172a' : 'rgba(15,23,42,0.14)',
                          borderWidth: isFocused ? 2 : 1,
                          fontWeight: 700,
                        }}
                        onClick={() => {
                          if (isFocused && ttLines.length >= 2) {
                            setLineSel({ poiKey, lineName: '__ALL__' });
                          } else {
                            setLineSel({ poiKey, lineName: ln.lineName });
                            setDiagSel({ poiKey, lineName: ln.lineName });
                          }
                          setDirSel({ poiKey, dirId: null });
                        }}
                      >
                        {ln.lineName}
                      </button>
                    );
                  })}
                  {extraRawLines.map((ln, idx) => {
                    const matched = allRailwaysData?.lines?.find((x) => x.n === ln);
                    return (
                      <button
                        key={`extra_${idx}`}
                        type="button"
                        className="pill-btn"
                        style={{
                          fontSize: 10.6,
                          padding: '2px 8px',
                          background: '#eff6ff',
                          color: '#1d4ed8',
                          borderColor: '#bfdbfe',
                          fontWeight: 700,
                        }}
                        onClick={() => matched && onFocusRailLine?.(matched)}
                      >
                        {ln}
                      </button>
                    );
                  })}
                </div>

                {poi.ops?.length > 0 && (
                  <div style={{ fontSize: 11.2, color: '#475569', marginTop: 6 }}>
                    🏢 {poi.ops.join(' · ')}
                  </div>
                )}

                {activeSpecLine?.lineObj?.s?.length > 0 && (
                  <div style={{ marginTop: 7 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onFocusRailLine?.(activeSpecLine.lineObj)}
                    >
                      🚆 {tr(L, `在地圖高亮顯示「${activeSpecLine.lineName}」全線`, `地図上で「${activeSpecLine.lineName}」全線を強調表示`, `Highlight ${activeSpecLine.lineName}`)}
                    </button>
                  </div>
                )}
              </div>

              {tt && ttLines.length > 0 && (
                <TrainTimetableBoard
                  lang={L}
                  stationName={cleanName || poi.n || ''}
                  titleZh="即時發車時刻表（點擊班次看停靠站）"
                  titleJa="リアルタイム発車時刻表（便をタップで停車駅）"
                  titleEn="Live Departures (Click train for stops)"
                  jst={tt.jst}
                  lines={ttLines}
                  unifiedDepartures={tt.unifiedDepartures || []}
                  activeLine={activeLine}
                  isAllSelected={isAllSelected}
                  loadingTransferLines={loadingAllRail && !allRailwaysData}
                  onCollapseToMap={onCollapseToMap || onClose}
                  onCloseDrawer={onClose}
                  onSelectLine={(ln) => {
                    if (!ln) {
                      setLineSel({ poiKey, lineName: '__ALL__' });
                    } else {
                      setLineSel({ poiKey, lineName: ln.lineName });
                      setDiagSel({ poiKey, lineName: ln.lineName });
                    }
                    setDirSel({ poiKey, dirId: null });
                  }}
                  activeDir={activeDir}
                  onSelectDir={(dirId) => setDirSel({ poiKey, dirId })}
                  resetKey={`${poiKey}_${selectedLineKey || 'none'}`}
                  onJumpToStation={handleJumpStationStop}
                  onHighlightTrainOnMap={(lineInfo, dep) => onHighlightTrainRoute?.(lineInfo, dep)}
                >
                  {activeSpecLine?.profile && (
                    <>
                      <div className="rail-spec-grid">
                        <div className="rail-spec-item">
                          <div className="rail-spec-lbl">
                            {tr(L, `全線終點 (${activeSpecLine.lineName})`, `終着方面 (${activeSpecLine.lineName})`, `Corridor (${activeSpecLine.lineName})`)}
                          </div>
                          <div className="rail-spec-val">{L === 'ja' ? zhToJaText(activeSpecLine.terminiZh || activeSpecLine.lineName) : activeSpecLine.terminiZh || activeSpecLine.lineName}</div>
                        </div>
                        <div className="rail-spec-item">
                          <div className="rail-spec-lbl">{tr(L, '首末班 · 班距', '始発終電・間隔', 'Hours · Headway')}</div>
                          <div className="rail-spec-val num">
                            {activeSpecLine.profile.firstTrain}–{activeSpecLine.profile.lastTrain} ·{' '}
                            {L === 'en' ? activeSpecLine.profile.headwayLabelEn : L === 'ja' ? zhToJaText(activeSpecLine.profile.headwayLabelZh) : activeSpecLine.profile.headwayLabelZh}
                          </div>
                        </div>
                      </div>
                      <div style={{ fontSize: 10.8, color: 'var(--text-secondary)', marginTop: 6, lineHeight: 1.45 }}>
                        <div><strong>{tr(L, '🎫 票證：', '🎫 ICカード：', '🎫 Tickets: ')}</strong>{L === 'ja' ? zhToJaText(activeSpecLine.profile.icCardZh) : activeSpecLine.profile.icCardZh}</div>
                        <div><strong>{tr(L, '🚄 周遊券：', '🚄 フリーきっぷ：', '🚄 Pass: ')}</strong>{L === 'ja' ? zhToJaText(activeSpecLine.profile.jrPassZh) : activeSpecLine.profile.jrPassZh}</div>
                      </div>
                    </>
                  )}
                </TrainTimetableBoard>
              )}

              {isAllSelected && ttLines.length >= 2 && (
                <div className="tt-line-tabs" style={{ marginBottom: 6 }}>
                  {ttLines.map((ln) => {
                    const isAct = diagramLine?.lineName === ln.lineName;
                    const txt = ln.textColor || getContrastTextColor(ln.color);
                    return (
                      <button
                        key={`pdiag_${ln.code || ln.lineName}`}
                        type="button"
                        className={`tt-tab-btn ${isAct ? 'active' : ''}`}
                        style={
                          isAct
                            ? { background: ln.color, borderColor: ln.color, color: txt }
                            : { borderLeftWidth: 3, borderLeftColor: ln.color }
                        }
                        onClick={() => setDiagSel({ poiKey, lineName: ln.lineName })}
                      >
                        {!isAct && <span className="tt-tab-dot" style={{ background: ln.color }} />}
                        <span>{ln.lineName}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {diagramLine && (
                <LineRouteDiagram
                  lang={L}
                  lineName={diagramLine.lineName}
                  lineColor={diagramLine.color}
                  orderedStations={diagramLine.orderedStations || []}
                  currentIdx={diagramLine.currentIdx ?? -1}
                  onJumpToStation={handleJumpStationStop}
                  onHighlightFullLine={() => {
                    if (!diagramLine.code && diagramLine.lineObj?.s?.length && onFocusRailLine) {
                      onFocusRailLine(diagramLine.lineObj);
                    } else {
                      onHighlightTrainRoute?.(diagramLine, null);
                    }
                  }}
                />
              )}
            </>
          );
        })()}

        {poi.category === 'live_vehicle' && (() => {
          const v = liveVeh || poi;
          const vColor = v.color || '#0284c7';
          const jstNow = v.jst || getJstNow(new Date(nowTs));
          const isFlight = v.modeKey === 'flight';
          const isMarine = v.modeKey === 'ferry' || v.modeKey === 'water_bus';
          const isApi = Boolean(v.isLiveApi);
          const isDel = v.alertStatus === 'delayed' || (v.delayMinutes || 0) >= 3;
          return (
            <div className="live-veh-detail">
              <div className="live-veh-hero" style={{ borderLeftColor: vColor }}>
                <div className="live-veh-badges">
                  <span className="detail-cat-badge" style={{ background: vColor, color: v.textColor || '#ffffff' }}>
                    {L === 'en' ? v.modeBadgeEn : L === 'ja' ? (v.modeBadgeJa || zhToJaText(v.modeBadgeZh)) : v.modeBadgeZh}
                  </span>
                  <span
                    className="live-veh-status-pill"
                    style={{
                      background: isApi ? '#eff6ff' : '#fffbeb',
                      color: isApi ? '#1d4ed8' : '#b45309',
                      border: `1px solid ${isApi ? '#bfdbfe' : '#fde68a'}`,
                    }}
                  >
                    {isApi
                      ? `📡 ${v.sourceLabel || tr(L, '實時 API 實測', 'API実測', 'Live API')}`
                      : `🕐 ${tr(L, '時刻表推算', '時刻表推算', 'Schedule Est.')}`}
                  </span>
                  <span
                    className="live-veh-status-pill"
                    style={{
                      background: v.alertStatus === 'suspended' ? '#fee2e2' : isDel ? '#fef3c7' : '#dcfce7',
                      color: v.alertStatus === 'suspended' ? '#b91c1c' : isDel ? '#b45309' : '#15803d',
                    }}
                  >
                    {v.alertStatus === 'suspended'
                      ? tr(L, '● 運轉見合・暫停', '● 運転見合わせ', '● Suspended')
                      : isDel
                      ? tr(
                          L,
                          `● 延誤${v.delayMinutes ? ` +${v.delayMinutes}分` : '注意'}`,
                          `● 遅延${v.delayMinutes ? ` +${v.delayMinutes}分` : 'あり'}`,
                          `● Delayed${v.delayMinutes ? ` +${v.delayMinutes}m` : ''}`
                        )
                      : isApi
                      ? tr(L, '● API 實測在線', '● API実測運行中', '● Live API')
                      : tr(L, '● 準點運行 (推算)', '● 定刻運行 (推算)', '● On Schedule')}
                  </span>
                </div>
                <div className="live-veh-route-title">{v.lineName}</div>
                <div className="live-veh-route-sub">
                  {v.originName} → {v.destName}
                  {v.operator ? ` · ${v.operator}` : ''}
                </div>
                {v.vehicleModel && (
                  <div className="live-veh-model">🚈 {tr(L, '編成／機型／船種：', '車両・機材・船種：', 'Vehicle: ')}{v.vehicleModel}</div>
                )}
              </div>

              <div className="live-veh-progress">
                <div className="live-veh-prog-head">
                  <span>📍 {v.fromStop?.name || v.originName}</span>
                  <strong>{isApi ? (v.atStation ? tr(L, '停靠中', '停車中', 'At Stn') : 'LIVE') : `${v.segmentPct || 0}%`}</strong>
                  <span>🎯 {v.nextStop?.name || v.destName}</span>
                </div>
                <div className="live-veh-bar-track">
                  <div
                    className="live-veh-bar-fill"
                    style={{ width: `${Math.max(4, Math.min(100, v.segmentPct || 0))}%`, background: vColor }}
                  />
                </div>
                <div className="live-veh-prog-foot">
                  <span>
                    {isApi
                      ? `${v.lat?.toFixed?.(4) || ''}, ${v.lng?.toFixed?.(4) || ''}`
                      : `${tr(L, '全線進度', '区間進捗', 'Corridor')} ${v.corridorPct || 0}%`}
                  </span>
                  <span>{jstNow.timeStr} JST</span>
                </div>
              </div>

              <div className="live-veh-grid">
                <div className="stat-card">
                  <div className="stat-card-label">
                    {isApi && isFlight
                      ? tr(L, 'ADS-B 實測地速', 'ADS-B 実測速度', 'ADS-B Ground Speed')
                      : isApi
                      ? tr(L, 'API 在線狀態', 'API 在線状態', 'API Status')
                      : tr(L, '推算時速', '推算速度', 'Est. Speed')}
                  </div>
                  <div className="stat-card-val num" style={{ color: vColor }}>
                    {isApi && v.liveSpeedKmh == null
                      ? tr(L, '區間行駛中', '区間走行中', 'En Route')
                      : v.liveSpeedKmh === 0
                      ? tr(L, '停靠中 (0 km/h)', '停車中 (0 km/h)', 'Stopped')
                      : `${v.liveSpeedKmh || 0} km/h`}
                  </div>
                  {isMarine && v.knots != null && (
                    <div className="stat-card-sub">{v.knots} kt ({tr(L, '海節', 'ノット', 'knots')})</div>
                  )}
                  {isFlight && v.altitudeFt > 0 && (
                    <div className="stat-card-sub">
                      {v.altitudeFt.toLocaleString()} ft ({v.altitudeM} m){isApi && Number.isFinite(v.heading) ? ` · HDG ${v.heading}°` : ''}
                    </div>
                  )}
                </div>

                {isApi && isFlight ? (
                  <>
                    <div className="stat-card">
                      <div className="stat-card-label">{tr(L, '航向・爬升率', '方位・上昇率', 'Heading & V/S')}</div>
                      <div className="stat-card-val num">{v.heading ?? 0}°</div>
                      <div className="stat-card-sub">
                        {v.vRateFpm ? `${v.vRateFpm > 0 ? '↗' : '↘'} ${v.vRateFpm} fpm` : tr(L, '平飛巡航', '水平巡航', 'Level Flight')}
                      </div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-card-label">{tr(L, '呼號・機身註冊', 'コールサイン・機体', 'Callsign / Reg')}</div>
                      <div className="stat-card-val num" style={{ fontSize: 13 }}>{v.callsign || v.serviceLabel}</div>
                      <div className="stat-card-sub">
                        {[v.reg, v.squawk ? `SQK ${v.squawk}` : ''].filter(Boolean).join(' · ') || 'ADS-B'}
                      </div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-card-label">{tr(L, '數據來源', 'データ提供元', 'Data Source')}</div>
                      <div className="stat-card-val" style={{ fontSize: 12.5 }}>{v.sourceLabel || 'ADS-B'}</div>
                      <div className="stat-card-sub">
                        {tr(L, '每 35 秒同步實測訊號', '35秒ごとに実測同期', 'Synced every 35s')}
                      </div>
                    </div>
                  </>
                ) : isApi ? (
                  <>
                    <div className="stat-card">
                      <div className="stat-card-label">{tr(L, '實測區間／停靠站', '実測区間・停車駅', 'Live Section')}</div>
                      <div className="stat-card-val" style={{ fontSize: 13 }}>
                        {v.atStation ? v.fromStop?.name : `${v.fromStop?.name || ''} → ${v.toStop?.name || ''}`}
                      </div>
                      <div className="stat-card-sub">
                        {v.destName ? tr(L, `往 ${v.destName}`, `${v.destName} 行き`, `For ${v.destName}`) : v.lineName}
                      </div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-card-label">{tr(L, '官方延誤回報', '公式遅延情報', 'Official Delay')}</div>
                      <div className="stat-card-val num">
                        {v.delayMinutes >= 1 ? `+${v.delayMinutes}${tr(L, '分', '分', 'm')}` : tr(L, '準點', '定刻', 'On Time')}
                      </div>
                      <div className="stat-card-sub">
                        {v.cars ? `${v.cars}${tr(L, '輛編成', '両編成', ' cars')}` : v.trainNo || v.serviceLabel}
                      </div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-card-label">{tr(L, '數據來源', 'データ提供元', 'Data Source')}</div>
                      <div className="stat-card-val" style={{ fontSize: 12.5 }}>{v.sourceLabel || 'Official API'}</div>
                      <div className="stat-card-sub">
                        {tr(L, '官方實時在線 API', '公式リアルタイムAPI', 'Official Live Feed')}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="stat-card">
                      <div className="stat-card-label">{tr(L, '下一站抵達', '次駅到着予定', 'Next Stop ETA')}</div>
                      <div className="stat-card-val num">{v.nextArrTimeStr || '--:--'}</div>
                      <div className="stat-card-sub">
                        {tr(L, `約 ${v.nextEtaMin ?? 1} 分 · ${v.nextStop?.name || ''}`, `約 ${v.nextEtaMin ?? 1} 分 · ${v.nextStop?.name || ''}`, `in ${v.nextEtaMin ?? 1}m · ${v.nextStop?.name || ''}`)}
                      </div>
                    </div>

                    <div className="stat-card">
                      <div className="stat-card-label">{tr(L, '終點預定抵達', '終点到着予定', 'Dest ETA')}</div>
                      <div className="stat-card-val num">{v.destArrTimeStr || '--:--'}</div>
                      <div className="stat-card-sub">
                        {tr(L, `餘 ${v.destEtaMin ?? 1} 分 · ${v.destName || ''}`, `あと ${v.destEtaMin ?? 1} 分 · ${v.destName || ''}`, `in ${v.destEtaMin ?? 1}m · ${v.destName || ''}`)}
                      </div>
                    </div>

                    <div className="stat-card">
                      <div className="stat-card-label">{tr(L, '番線／全長／票價', '番線・営業キロ・運賃', 'Platform / Fare')}</div>
                      <div className="stat-card-val" style={{ fontSize: 13 }}>
                        {v.platformHint || (v.totalKm ? `${v.totalKm} km` : 'EST')}
                      </div>
                      {v.fareJpy > 0 && (
                        <div className="stat-card-sub">¥{v.fareJpy.toLocaleString()}</div>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${trackedVehicleId === v.id ? 'btn-primary' : ''}`}
                  onClick={() => onToggleTrackVehicle?.(v.id)}
                >
                  {trackedVehicleId === v.id
                    ? tr(L, followVehicle ? '🔒 地圖鎖定追蹤中' : '🎯 鎖定追蹤中 (可置中)', followVehicle ? '🔒 追尾ロック中' : '🎯 追尾中', '🔒 Tracking Active')
                    : tr(L, '🎯 鎖定追蹤此載具', '🎯 この車両を追尾', '🎯 Lock-On Track')}
                </button>
                {v.track?.length >= 2 && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onHighlightLiveVehicle?.(v)}
                  >
                    🗺️ {tr(L, '地圖高亮行駛路線', '走行ルートを強調表示', 'Highlight Track')}
                  </button>
                )}
                {v.nextStop && Number.isFinite(v.nextStop.lat) && Number.isFinite(v.nextStop.lng) && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      onStartJourneyToPoi?.(
                        {
                          id: v.nextStop.id,
                          zh: v.nextStop.name,
                          en: v.nextStop.nameEn || v.nextStop.name,
                          lat: v.nextStop.lat,
                          lng: v.nextStop.lng,
                          routeName: v.lineName,
                        },
                        'origin'
                      )
                    }
                  >
                    🧭 {tr(L, `從 ${v.nextStop.name} 乘換案內`, `${v.nextStop.name} から乗換案内`, `Plan from ${v.nextStop.name}`)}
                  </button>
                )}
              </div>

              {v.allRunStops?.length >= 2 ? (
                <TrainRunDetailCard
                  lang={L}
                  accentColor={vColor}
                  corridorTitle={v.lineName}
                  scheduleBadge={tr(L, '時刻表推算動態', '時刻表推算走行', 'Estimated Vehicle Run')}
                  trainTitle={`${v.serviceName || v.zh || v.lineName}${v.trainNo ? ` ${v.trainNo}` : ''}`.trim()}
                  stopPatternBadge={v.vehicleModel || tr(L, `停 ${v.allRunStops.length} 站`, `${v.allRunStops.length}駅停車`, `${v.allRunStops.length} stops`)}
                  directionLabel={`${v.originName} → ${v.destName}`}
                  timeRangeStr={`${v.originDepTimeStr || ''} – ${v.destArrTimeStr || ''}`}
                  totalDurationMin={v.realTripMin}
                  stopCount={v.allRunStops.length}
                  passCount={0}
                  stops={v.allRunStops}
                  onCollapseToMap={onCollapseToMap || onClose}
                  onClose={onClose}
                  onLocateOnMap={() => onToggleTrackVehicle?.(v.id)}
                  locateLabel={trackedVehicleId === v.id
                    ? tr(L, '解除地圖鎖定', '追尾解除', 'Unlock Camera')
                    : tr(L, '地圖定位追蹤', '地図で追跡', 'Track on Map')}
                  onJumpToStation={(stop) => {
                    if (stop?.isShk && stop.id) onSelectShinkansenStation?.(stop.id);
                    else if (stop && Number.isFinite(stop.lat) && Number.isFinite(stop.lng)) onSelectRailStation?.(stop, true);
                  }}
                />
              ) : (
                v.remainingStops?.length > 0 && (
                  <div className="stat-card" style={{ marginBottom: 10 }}>
                    <div className="stat-card-label" style={{ marginBottom: 6 }}>
                      {tr(L, `沿途餘下停靠站 (${v.remainingStops.length} 站)`, `残りの停車駅 (${v.remainingStops.length}駅)`, `Upcoming Stops (${v.remainingStops.length})`)}
                    </div>
                    <div className="live-veh-stops">
                      {v.remainingStops.map((st) => (
                        <button
                          key={st.id || `${st.name}_${st.idx}`}
                          type="button"
                          className="live-veh-stop-row"
                          onClick={() => {
                            if (st.isShk && st.id) {
                              onSelectShinkansenStation?.(st.id);
                            } else if (st.lat && st.lng) {
                              onSelectRailStation?.(st, true);
                            }
                          }}
                        >
                          <span className="num" style={{ fontWeight: 700, color: vColor, minWidth: 42 }}>{st.timeStr}</span>
                          <span style={{ flex: 1, textAlign: 'left', fontWeight: 600, color: '#0f172a' }}>{st.name}</span>
                          <span className="num" style={{ fontSize: 10.5, color: '#64748b' }}>+{st.offsetMin}分 · {st.distKm}km</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )
              )}
            </div>
          );
        })()}

        {['highway_buses', 'domestic_flights', 'city_water_transit', 'ferries'].includes(poi.category) && (() => {
          const sched = buildUpcomingTransportDepartures({
            item: poi,
            mode: poi.category,
            lang: L,
            nowDate: new Date(nowTs),
            limitPerDir: 5,
          });
          const jstNow = sched.jst;
          const color = poi.color || '#0284c7';
          const isFlight = poi.category === 'domestic_flights';
          const { firstStr, lastStr, headwayMin: headway, dirBlocks, is24h } = sched;

          const visibleDirBlocks =
            selectedTransportDir === 'all'
              ? dirBlocks
              : dirBlocks.filter((b) => b.dirKey === selectedTransportDir);

          return (
            <div style={{ marginBottom: 10 }}>
              <div className="stat-grid" style={{ marginBottom: 8 }}>
                <div className="stat-card">
                  <div className="stat-card-label">{tr(L, '營運業者', '運行会社', 'Operator')}</div>
                  <div className="stat-card-val" style={{ fontSize: 13 }}>{poi.operator || poi.airlines || '-'}</div>
                  <div className="stat-card-sub">
                    {L === 'en'
                      ? poi.busTypeEn || poi.vesselOrBusEn || poi.aircraft || poi.busTypeZh || ''
                      : L === 'ja'
                      ? zhToJaText(poi.busTypeZh || poi.vesselOrBusZh || poi.aircraft || '')
                      : poi.busTypeZh || poi.vesselOrBusZh || poi.aircraft || ''}
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-card-label">{tr(L, '所要時間・票價', '所要時間・運賃', 'Duration & Fare')}</div>
                  <div className="stat-card-val num">
                    {poi.durationMin
                      ? poi.durationMin >= 60
                        ? `${Math.floor(poi.durationMin / 60)}h ${poi.durationMin % 60}m`
                        : `${poi.durationMin}${tr(L, '分', '分', 'm')}`
                      : poi.duration || '-'}{' '}
                    · ¥{(poi.fareJpy || 0).toLocaleString()}
                  </div>
                  <div className="stat-card-sub">
                    {isFlight
                      ? `${poi.dailyFlights || 12} ${tr(L, '班/日', '便/日', 'flights/day')} · ${firstStr}–${lastStr}`
                      : is24h
                      ? tr(L, `24小時運航 (${headway}分班距)`, `24時間運航 (${headway}分間隔)`, `24h Service (every ${headway}m)`)
                      : poi.departures?.length
                      ? tr(L, `定時航班 ${poi.departures.join(' / ')}`, `定時運航 ${poi.departures.join(' / ')}`, `Scheduled ${poi.departures.join(' / ')}`)
                      : `${firstStr}–${lastStr} (${headway}${tr(L, '分班距', '分間隔', 'm headway')})`}
                  </div>
                </div>
              </div>

              <div className="stat-card" style={{ marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                  <div className="stat-card-label" style={{ margin: 0 }}>
                    🕐 {tr(L, `預計發車／啟航班次 (${jstNow.timeStr} JST)`, `今後の発車／出発便 (${jstNow.timeStr} JST)`, `Upcoming Departures (${jstNow.timeStr} JST)`)}
                  </div>
                  {dirBlocks.length >= 2 && (
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className={`pill-btn ${selectedTransportDir === 'all' ? 'active' : ''}`}
                        style={{ fontSize: 10, padding: '2px 7px' }}
                        onClick={() => setTransportDirSel({ poiKey, dirKey: 'all' })}
                      >
                        {tr(L, '雙向並列', '両方向表示', 'Both Dirs')}
                      </button>
                      {dirBlocks.map((b) => (
                        <button
                          key={b.dirKey}
                          type="button"
                          className={`pill-btn ${selectedTransportDir === b.dirKey ? 'active' : ''}`}
                          style={{ fontSize: 10, padding: '2px 7px' }}
                          onClick={() => setTransportDirSel({ poiKey, dirKey: b.dirKey })}
                        >
                          {b.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {visibleDirBlocks.map((blk) => (
                    <div key={blk.dirKey} style={{ borderTop: '1px dashed #e2e8f0', paddingTop: 5 }}>
                      <div style={{ fontSize: 11, fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>
                        {blk.label}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                        {blk.departures.map((u, ui) => (
                          <span key={`${blk.dirKey}_${u.hm}_${ui}`} className="popup-spec-pill" style={{ borderColor: color }}>
                            <strong style={{ color }}>{u.svcNo}</strong> · <strong>{u.hm}</strong> · {u.etaLabel}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {(() => {
                const pairMatch = String(poi.zh || '').match(/\(([^()↔–—-]+)[↔–—-]([^()]+)\)/);
                const resolvedStops =
                  poi.stops?.length > 0
                    ? poi.stops
                    : poi.fromZh && poi.toZh
                    ? [{ name: `${poi.fromZh}${poi.fromIata ? ` (${poi.fromIata})` : ''}` }, { name: `${poi.toZh}${poi.toIata ? ` (${poi.toIata})` : ''}` }]
                    : pairMatch
                    ? [{ name: pairMatch[1].trim() }, { name: pairMatch[2].trim() }]
                    : [];
                if (!resolvedStops.length) return null;
                return (
                  <div className="stat-card" style={{ marginBottom: 8 }}>
                    <div className="stat-card-label" style={{ marginBottom: 5 }}>
                      {tr(L, `主要停靠站 / 航點 (${resolvedStops.length})`, `主な停留所 / 寄港地 (${resolvedStops.length})`, `Major Stops / Ports (${resolvedStops.length})`)}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                      {resolvedStops.map((s, si) => (
                        <span key={`${s.name}_${si}`} className="popup-spec-pill">
                          {si + 1}. {s.name}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {(poi.track?.length >= 2 || poi.coords?.length >= 2) && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() =>
                      onHighlightLiveVehicle?.({
                        track: poi.track || poi.coords,
                        color,
                        routeName: poiMainTitle,
                        serviceName: poiMainTitle,
                      })
                    }
                  >
                    🗺️ {tr(L, '地圖高亮路線走廊', 'ルートを地図上で強調表示', 'Highlight Corridor')}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onStartJourneyToPoi?.(poi, 'dest')}
                >
                  🧭 {tr(L, '加入乘換案內檢索', '乗換案内に追加', 'Open in Norikae')}
                </button>
              </div>
            </div>
          );
        })()}

        {(poi.category === 'live_news' || poi.category === 'live_webcams') && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12, color: '#475569', lineHeight: 1.5 }}>{poi.desc || poi.noteZh || poi.title}</div>
            {poi.pubDate && (
              <div className="num" style={{ fontSize: 10.8, color: '#64748b', marginTop: 5 }}>
                🕐 {formatIsoToJst(poi.pubDate, { withDate: true })}
              </div>
            )}
            {(poi.link || poi.url) && (
              <a
                href={poi.link || poi.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary btn-sm"
                style={{ marginTop: 8, textDecoration: 'none' }}
              >
                <ExternalLink size={12} />{' '}
                {poi.category === 'live_webcams'
                  ? tr(L, '開啟日本即時實景直播串流', 'ライブカメラ映像を開く', 'Open Live Webcam Stream')
                  : tr(L, '閱讀 NHK 原文報導', 'NHKの記事を読む', 'Read on NHK')}
              </a>
            )}
          </div>
        )}

        {(poi.noteZh || poi.diffZh || poi.seasonZh || poi.beds || poi.distKm) &&
          poi.category !== 'live_webcams' &&
          poi.category !== 'power_grid' && (
            <div className="stat-card" style={{ marginBottom: 10 }}>
              {poi.beds && (
                <div style={{ fontSize: 12, fontWeight: 700 }}>
                  🏥 {poi.beds} {tr(L, '病床', '床', 'beds')} · {poi.helipad ? tr(L, '設有防災直昇機坪', '防災ヘリポートあり', 'Helipad') : ''}
                </div>
              )}
              {poi.elevM > 0 && <div style={{ fontSize: 12, fontWeight: 700 }}>⛰️ {tr(L, '標高', '標高', 'Elev')} {poi.elevM.toLocaleString()} m</div>}
              {poi.distKm > 0 && (
                <div style={{ fontSize: 12, fontWeight: 700 }}>
                  🚴 {poi.distKm} km · ↑{poi.elevGainM}m · {poi.diff}
                </div>
              )}
              {(poi.noteZh || poi.diffZh || poi.seasonZh) && (
                <div style={{ fontSize: 12, color: '#334155', marginTop: 3 }}>
                  {L === 'en'
                    ? poi.noteEn || poi.diffEn || poi.seasonEn
                    : L === 'ja'
                    ? zhToJaText(poi.noteZh || poi.diffZh || poi.seasonZh)
                    : poi.noteZh || poi.diffZh || poi.seasonZh}
                </div>
              )}
            </div>
          )}

        {poi.category === 'michi_no_eki' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div className="stat-card-label">{tr(L, '道之駅設施與服務清單', '道の駅 施設・サービス', 'Michi-no-Eki Facilities')}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
              {poi.has24hParking && <span className="popup-spec-pill">🅿 {tr(L, '24H 免費停車', '24H 無料駐車場', '24h Parking')}</span>}
              {poi.hasToilets && <span className="popup-spec-pill">🚻 {tr(L, '24H 廁所', '24H トイレ', 'Toilets')}</span>}
              {poi.hasEv && <span className="popup-spec-pill">⚡ {tr(L, 'EV 充電設備', 'EV 充電器あり', 'EV Charging')}</span>}
              {poi.hasOnsen && <span className="popup-spec-pill">♨ {tr(L, '附設溫泉/足湯', '温泉・足湯あり', 'Onsen / Bath')}</span>}
              {poi.hasShopFood && <span className="popup-spec-pill">🍱 {tr(L, '農產直賣・美食', '物産・レストラン', 'Market & Dining')}</span>}
              {poi.hasWheelchair && <span className="popup-spec-pill">♿ {tr(L, '無障礙設施', 'バリアフリー', 'Wheelchair')}</span>}
              {poi.hasWifi && <span className="popup-spec-pill">📶 Free Wi-Fi</span>}
            </div>
            {(poi.hours || poi.phone) && (
              <div style={{ fontSize: 11.5, color: '#334155', marginTop: 8, lineHeight: 1.55 }}>
                {poi.hours && <div>🕐 {tr(L, '營業時間：', '営業時間：', 'Hours: ')}{poi.hours}</div>}
                {poi.phone && (
                  <div>
                    📞 {tr(L, '聯絡電話：', '電話番号：', 'Tel: ')}
                    <a href={`tel:${poi.phone}`} style={{ color: '#0b5cab', fontWeight: 700 }}>{poi.phone}</a>
                  </div>
                )}
              </div>
            )}
            {poi.regionalFuel && (
              <div style={{ fontSize: 11, color: '#475569', background: '#f8fafc', padding: '5px 8px', borderRadius: 6, marginTop: 7 }}>
                ⛽ {tr(L, '地區油價參考：', '地域燃料価格目安：', 'Regional Fuel: ')}
                <strong>Regular ¥{poi.regionalFuel.reg}/L · High ¥{poi.regionalFuel.hi}/L · Diesel ¥{poi.regionalFuel.diesel}/L</strong>
              </div>
            )}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {poi.website && (
                <a href={poi.website} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }}>
                  <ExternalLink size={12} /> {tr(L, '官方網站', '公式サイト', 'Official Site')}
                </a>
              )}
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${poi.lat},${poi.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
                style={{ textDecoration: 'none' }}
              >
                <MapPin size={12} /> Google Maps
              </a>
            </div>
          </div>
        )}

        {poi.category === 'fuel_stations' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
              <span style={{ background: '#ea580c', color: '#fff', fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 999 }}>
                {poi.brand}
              </span>
              {poi.is24h && <span className="popup-spec-pill">🕐 24H</span>}
              {poi.isSelf && <span className="popup-spec-pill">⛽ {tr(L, 'セルフ自助', 'セルフ給油', 'Self-Serve')}</span>}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              <span className="popup-spec-pill">🚗 {tr(L, 'Regular 普通汽油', 'レギュラー', 'Regular')}</span>
              {poi.hasHighOct && <span className="popup-spec-pill">⚡ {tr(L, 'ハイオク 高辛烷', 'ハイオク', 'High-Octane')}</span>}
              {poi.hasDiesel && <span className="popup-spec-pill">🛢 {tr(L, '軽油 Diesel', '軽油', 'Diesel')}</span>}
              {poi.hasKerosene && <span className="popup-spec-pill">🔥 {tr(L, '灯油 Kerosene', '灯油', 'Kerosene')}</span>}
              {poi.hasWash && <span className="popup-spec-pill">🚿 {tr(L, '自動洗車機', '洗車機あり', 'Car Wash')}</span>}
              {poi.hasShop && <span className="popup-spec-pill">🏪 {tr(L, '便利商店', '併設ショップ', 'Shop')}</span>}
              {poi.hasLpg && <span className="popup-spec-pill">LPG AutoGas</span>}
            </div>
            {poi.regionalFuel && (
              <div className="rail-spec-grid" style={{ marginTop: 8 }}>
                <div className="rail-spec-item">
                  <div className="rail-spec-lbl">{tr(L, 'Regular 普通', 'レギュラー', 'Regular')}</div>
                  <div className="rail-spec-val num">¥{poi.regionalFuel.reg}/L</div>
                </div>
                <div className="rail-spec-item">
                  <div className="rail-spec-lbl">{tr(L, 'High-Octane / Diesel', 'ハイオク / 軽油', 'High-Octane / Diesel')}</div>
                  <div className="rail-spec-val num">¥{poi.regionalFuel.hi} · ¥{poi.regionalFuel.diesel}/L</div>
                </div>
              </div>
            )}
            {poi.hours && <div style={{ fontSize: 11.2, color: '#475569', marginTop: 6 }}>🕐 {poi.hours}</div>}
            <div style={{ marginTop: 8 }}>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${poi.lat},${poi.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
                style={{ textDecoration: 'none' }}
              >
                <MapPin size={12} /> {tr(L, 'Google Maps 導航', 'Google Maps でナビ', 'Google Maps Nav')}
              </a>
            </div>
          </div>
        )}

        {poi.category === 'ev_chargers' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
              <span style={{ background: '#10b981', color: '#fff', fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 999 }}>
                {poi.operator}
              </span>
              {poi.is24h && <span className="popup-spec-pill">🕐 24H</span>}
              <span className="popup-spec-pill">
                {poi.isFree ? tr(L, '🆓 免費充電', '🆓 無料', 'Free') : tr(L, '💳 付費/會員卡', '💳 有料・認証カード', 'Paid')}
              </span>
            </div>
            <div className="rail-spec-grid">
              <div className="rail-spec-item">
                <div className="rail-spec-lbl">{tr(L, '規格插座', 'コネクタ規格', 'Connectors')}</div>
                <div className="rail-spec-val">
                  {[poi.hasChademo && tr(L, 'CHAdeMO快充', 'CHAdeMO急速', 'CHAdeMO'), poi.hasTesla && 'Tesla', poi.hasAc && '200V AC'].filter(Boolean).join(' · ') || 'EV'}
                </div>
              </div>
              <div className="rail-spec-item">
                <div className="rail-spec-lbl">{tr(L, '輸出功率 / 車位', '出力 / 台数', 'Output / Bays')}</div>
                <div className="rail-spec-val num">
                  {poi.kw > 0 ? `${poi.kw} kW` : tr(L, '標準', '標準', 'Std')} · {poi.cap > 0 ? `${poi.cap} ${tr(L, '車位', '台', 'bays')}` : tr(L, '1+ 車位', '1+ 台', '1+ bay')}
                </div>
              </div>
            </div>
            {poi.gridFreq && (
              <div style={{ fontSize: 11.2, color: '#475569', marginTop: 6 }}>
                ⚡ {tr(L, '日本供電網頻率：', '電力周波数：', 'Regional Grid: ')}<strong>{poi.gridFreq}</strong>
              </div>
            )}
            {poi.hours && <div style={{ fontSize: 11.2, color: '#475569', marginTop: 4 }}>🕐 {poi.hours}</div>}
            <div style={{ marginTop: 8 }}>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${poi.lat},${poi.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
                style={{ textDecoration: 'none' }}
              >
                <MapPin size={12} /> {tr(L, 'Google Maps 導航', 'Google Maps でナビ', 'Google Maps Nav')}
              </a>
            </div>
          </div>
        )}

        {poi.category === 'public_toilets' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              <span className="popup-spec-pill">{poi.isPaid ? tr(L, '🪙 付費清潔', '🪙 有料', 'Paid') : tr(L, '🆓 免費開放', '🆓 無料', 'Free')}</span>
              {poi.hasWheelchair && <span className="popup-spec-pill">♿ {tr(L, '無障礙多功能廁所', '多目的・車椅子対応', 'Wheelchair Accessible')}</span>}
              {poi.hasDiaper && <span className="popup-spec-pill">👶 {tr(L, '嬰兒尿布台 / 親子', 'おむつ交換台', 'Baby Changing')}</span>}
              {poi.is24h && <span className="popup-spec-pill">🕐 {tr(L, '24 小時開放', '24時間利用可', 'Open 24/7')}</span>}
              {poi.isUnisex && <span className="popup-spec-pill">⚧ {tr(L, '性別友善共用', '男女共用・ジェンダーフリー', 'Unisex')}</span>}
              {poi.isIndoor && <span className="popup-spec-pill">🏠 {tr(L, '室內設施內', '施設内', 'Indoor')}</span>}
              {poi.isTransitOrPark && <span className="popup-spec-pill">🏞 {tr(L, '車站 / 公園 / 休憩設施', '駅・公園・休憩所', 'Station / Park')}</span>}
            </div>
            {poi.hours && <div style={{ fontSize: 11.5, color: '#475569', marginTop: 6 }}>🕐 {poi.hours}</div>}
            <div style={{ marginTop: 8 }}>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${poi.lat},${poi.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
                style={{ textDecoration: 'none' }}
              >
                <MapPin size={12} /> {tr(L, 'Google Maps 導航', 'Google Maps でナビ', 'Google Maps Nav')}
              </a>
            </div>
          </div>
        )}

        {poi.category === 'water_stations' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              <span className="popup-spec-pill">💧 {tr(L, '免費取水・飲用', '無料給水・飲料水', 'Free Potable Water')}</span>
              {poi.hasBottle && <span className="popup-spec-pill">🧴 {tr(L, '支援自帶水壺裝填', 'マイボトル対応', 'Bottle Refill')}</span>}
              {poi.isSpring && <span className="popup-spec-pill">⛰ {tr(L, '天然湧泉・名水', '天然湧水・名水', 'Natural Spring')}</span>}
              {poi.hasWheelchair && <span className="popup-spec-pill">♿ {tr(L, '無障礙設計', 'バリアフリー', 'Wheelchair')}</span>}
              {poi.isIndoor && <span className="popup-spec-pill">🏠 {tr(L, '室內飲水機', '屋内給水機', 'Indoor Fountain')}</span>}
              {poi.is24h && <span className="popup-spec-pill">🕐 24H</span>}
            </div>
            {poi.isSpring && (
              <div style={{ fontSize: 11, color: '#b45309', background: '#fffbeb', padding: '5px 8px', borderRadius: 6, marginTop: 7 }}>
                ⚠ {tr(L, '天然湧水建議確認現場「飲用可／需煮沸」標示。', '天然湧水は現地の飲用案内表示をご確認ください。', 'Check local signage before drinking untreated natural spring water.')}
              </div>
            )}
            {poi.hours && <div style={{ fontSize: 11.2, color: '#475569', marginTop: 6 }}>🕐 {poi.hours}</div>}
            <div style={{ marginTop: 8 }}>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${poi.lat},${poi.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
                style={{ textDecoration: 'none' }}
              >
                <MapPin size={12} /> {tr(L, 'Google Maps 導航', 'Google Maps でナビ', 'Google Maps Nav')}
              </a>
            </div>
          </div>
        )}

        {poi.category === 'shopping_malls' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 7 }}>
              <span style={{ background: '#db2777', color: '#fff', fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 999 }}>
                🛍️ {L === 'ja' ? zhToJaText(poi.subType) : poi.subType}
              </span>
              {poi.brand && poi.brand !== '地方商場/百貨' && (
                <span className="popup-spec-pill">{poi.brand}</span>
              )}
              {poi.levels > 0 && (
                <span className="popup-spec-pill">🏢 {poi.levels}{tr(L, ' 層樓', '階建て', ' Floors')}</span>
              )}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {poi.isTaxFree && <span className="popup-spec-pill">🛂 {tr(L, 'Tax-Free 免稅店', '免税対応 (Tax-Free)', 'Tax-Free')}</span>}
              {poi.hasFoodCourt && <span className="popup-spec-pill">🍽 {tr(L, '美食街 / 餐廳 / 超市', 'フードコート・飲食', 'Food & Market')}</span>}
              {poi.hasToilets && <span className="popup-spec-pill">🚻 {tr(L, '館內洗手間', '館内トイレ', 'Restrooms')}</span>}
              {poi.hasParking && <span className="popup-spec-pill">🅿 {tr(L, '大型停車場', '駐車場あり', 'Parking')}</span>}
              {poi.hasWifi && <span className="popup-spec-pill">📶 Free Wi-Fi</span>}
              {poi.hasWheelchair && <span className="popup-spec-pill">♿ {tr(L, '無障礙設施', 'バリアフリー', 'Wheelchair')}</span>}
              {poi.hasCardIc && <span className="popup-spec-pill">💳 {tr(L, '信用卡 / IC卡支付', 'カード・IC決済', 'Card / IC Pay')}</span>}
              {poi.isLateOr24h && <span className="popup-spec-pill">🌙 {tr(L, '24H / 深夜營業', '24H・深夜営業', 'Late / 24H')}</span>}
            </div>
            {(poi.hours || poi.phone) && (
              <div style={{ fontSize: 11.5, color: '#334155', marginTop: 8, lineHeight: 1.55 }}>
                {poi.hours && <div>🕐 {tr(L, '營業時間：', '営業時間：', 'Hours: ')}{poi.hours}</div>}
                {poi.phone && (
                  <div>
                    📞 {tr(L, '服務電話：', '電話番号：', 'Tel: ')}
                    <a href={`tel:${poi.phone}`} style={{ color: '#0b5cab', fontWeight: 700 }}>{poi.phone}</a>
                  </div>
                )}
              </div>
            )}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 9 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onStartJourneyToPoi?.(poi, 'dest')}>
                🧭 {tr(L, '乘換案內設為目的地', 'ここへの乗換を検索', 'Set as Destination')}
              </button>
              {poi.website && (
                <a href={poi.website} target="_blank" rel="noopener noreferrer" className="btn btn-sm" style={{ textDecoration: 'none' }}>
                  <ExternalLink size={12} /> {tr(L, '官方網站', '公式サイト', 'Website')}
                </a>
              )}
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${poi.zh} ${poi.lat},${poi.lng}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
                style={{ textDecoration: 'none' }}
              >
                <MapPin size={12} /> Google Maps
              </a>
            </div>
          </div>
        )}

        {poi.category === 'hotels_stays' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 7 }}>
              <span style={{ background: '#4f46e5', color: '#fff', fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 999 }}>
                🏨 {L === 'ja' ? zhToJaText(poi.subType) : poi.subType}
              </span>
              {poi.stars > 0 && (
                <span className="popup-spec-pill" style={{ color: '#d97706', borderColor: '#fde68a' }}>
                  {'★'.repeat(poi.stars)} ({poi.stars}{tr(L, '星級', 'つ星', '★')})
                </span>
              )}
              {poi.brand && poi.brand !== '獨立酒店/旅館' && (
                <span className="popup-spec-pill">{poi.brand}</span>
              )}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {poi.hasOnsenBath && <span className="popup-spec-pill">♨ {tr(L, '溫泉 / 大浴場', '温泉・大浴場', 'Onsen / Public Bath')}</span>}
              {poi.hasWifi && <span className="popup-spec-pill">📶 {tr(L, '免費 Wi-Fi', '無料 Wi-Fi', 'Free Wi-Fi')}</span>}
              {poi.hasRestaurant && <span className="popup-spec-pill">🍳 {tr(L, '附設餐廳 / 早餐', 'レストラン・朝食', 'Restaurant / Breakfast')}</span>}
              {poi.has24hDesk && <span className="popup-spec-pill">🛎 {tr(L, '24H 櫃檯', '24H フロント', '24H Front Desk')}</span>}
              {poi.isNonSmoking && <span className="popup-spec-pill">🚭 {tr(L, '禁菸房備有', '禁煙ルーム', 'Non-Smoking')}</span>}
              {poi.hasParking && <span className="popup-spec-pill">🅿 {tr(L, '停車場', '駐車場', 'Parking')}</span>}
              {poi.hasWheelchair && <span className="popup-spec-pill">♿ {tr(L, '無障礙房/通道', 'バリアフリー', 'Wheelchair')}</span>}
              {poi.hasCardIc && <span className="popup-spec-pill">💳 {tr(L, '信用卡 / 電子支付', 'カード・電子マネー', 'Card Accepted')}</span>}
            </div>
            {poi.phone && (
              <div style={{ fontSize: 11.5, color: '#334155', marginTop: 8 }}>
                📞 {tr(L, '預約/詢問電話：', '電話番号：', 'Tel: ')}
                <a href={`tel:${poi.phone}`} style={{ color: '#0b5cab', fontWeight: 700 }}>{poi.phone}</a>
              </div>
            )}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 9 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onStartJourneyToPoi?.(poi, 'dest')}>
                🧭 {tr(L, '乘換案內設為目的地', 'ここへの乗換を検索', 'Set as Destination')}
              </button>
              {poi.website && (
                <a href={poi.website} target="_blank" rel="noopener noreferrer" className="btn btn-sm" style={{ textDecoration: 'none' }}>
                  <ExternalLink size={12} /> {tr(L, '飯店官網', '公式サイト', 'Official Site')}
                </a>
              )}
              <a
                href={`https://www.google.com/travel/hotels?q=${encodeURIComponent(poi.zh)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
                style={{ textDecoration: 'none' }}
              >
                🏨 Google Hotels
              </a>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${poi.zh} ${poi.lat},${poi.lng}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
                style={{ textDecoration: 'none' }}
              >
                <MapPin size={12} /> Maps
              </a>
            </div>
          </div>
        )}

        {poi.category === 'convenience_stores' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 7 }}>
              <span style={{ background: '#16a34a', color: '#fff', fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 999 }}>
                🏪 {poi.brand}
              </span>
              {poi.is24h && <span className="popup-spec-pill">🕐 {tr(L, '24H 全天候', '24時間営業', '24H Open')}</span>}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {poi.hasAtm && <span className="popup-spec-pill">🏧 {tr(L, '銀行 ATM (支援海外提款)', '銀行ATM', 'ATM')}</span>}
              {poi.hasToilets && <span className="popup-spec-pill">🚻 {tr(L, '免費廁所', 'トイレあり', 'Restroom')}</span>}
              {poi.hasEatIn && <span className="popup-spec-pill">🪑 {tr(L, 'イートイン內用座', 'イートインコーナー', 'Eat-in Seat')}</span>}
              {poi.hasCardIc && <span className="popup-spec-pill">💳 {tr(L, 'Suica/PASMO・PayPay・卡', '交通系IC・QR・カード', 'IC / QR / Card')}</span>}
              {poi.hasWifi && <span className="popup-spec-pill">📶 Wi-Fi</span>}
              {poi.hasParking && <span className="popup-spec-pill">🅿 {tr(L, '停車場', '駐車場', 'Parking')}</span>}
              {poi.hasWheelchair && <span className="popup-spec-pill">♿ {tr(L, '無障礙', 'バリアフリー', 'Wheelchair')}</span>}
            </div>
            {poi.hours && <div style={{ fontSize: 11.2, color: '#475569', marginTop: 7 }}>🕐 {poi.hours}</div>}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 9 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onStartJourneyToPoi?.(poi, 'dest')}>
                🧭 {tr(L, '乘換案內設為目的地', 'ここへの乗換を検索', 'Set as Destination')}
              </button>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${poi.zh} ${poi.lat},${poi.lng}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
                style={{ textDecoration: 'none' }}
              >
                <MapPin size={12} /> {tr(L, 'Google Maps 導航', 'Google Maps でナビ', 'Google Maps Nav')}
              </a>
            </div>
          </div>
        )}

        {(poi.category === 'restaurants_dining' || poi.category === 'cafes_sweets') && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 7 }}>
              <span
                style={{
                  background: poi.category === 'cafes_sweets' ? '#b45309' : '#ea580c',
                  color: '#fff',
                  fontSize: 11,
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: 999,
                }}
              >
                {poi.category === 'cafes_sweets' ? `☕ ${L === 'ja' ? zhToJaText(poi.subType) : poi.subType}` : `🍽️ ${L === 'ja' ? zhToJaText(poi.cuisine || poi.subType) : poi.cuisine || poi.subType}`}
              </span>
              {poi.subType && poi.cuisine && poi.subType !== poi.cuisine && (
                <span className="popup-spec-pill">{L === 'ja' ? zhToJaText(poi.subType) : poi.subType}</span>
              )}
              {poi.brand && <span className="popup-spec-pill">{poi.brand}</span>}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {(poi.isLateOr24h || poi.isEarlyOr24h) && (
                <span className="popup-spec-pill">🌙 {poi.category === 'cafes_sweets' ? tr(L, '早鳥/全天營業', '早朝・24H営業', 'Early / 24H') : tr(L, '24H / 深夜營業', '24H・深夜営業', 'Late / 24H')}</span>
              )}
              {poi.hasSeating && <span className="popup-spec-pill">☕ {tr(L, '內用座位', '店内イートイン', 'Dine-In')}</span>}
              {poi.hasTakeaway && <span className="popup-spec-pill">🥡 {tr(L, '提供外帶', 'テイクアウト', 'Takeaway')}</span>}
              {poi.hasDelivery && <span className="popup-spec-pill">🛵 {tr(L, '外送服務', 'デリバリー', 'Delivery')}</span>}
              {poi.hasOutdoor && <span className="popup-spec-pill">🌿 {tr(L, '露天座位', 'テラス席', 'Outdoor Patio')}</span>}
              {poi.isNonSmoking && <span className="popup-spec-pill">🚭 {tr(L, '全席禁菸', '全席禁煙', 'Non-Smoking')}</span>}
              {poi.hasCardIc && <span className="popup-spec-pill">💳 {tr(L, '刷卡 / 交通系IC / QR', 'カード・交通系IC・QR', 'Card / IC Pay')}</span>}
              {poi.hasWifi && <span className="popup-spec-pill">📶 Wi-Fi</span>}
              {poi.hasWheelchair && <span className="popup-spec-pill">♿ {tr(L, '無障礙', 'バリアフリー', 'Wheelchair')}</span>}
              {poi.hasVeg && <span className="popup-spec-pill">🥗 {tr(L, '素食選項', 'ベジタリアン対応', 'Vegetarian')}</span>}
            </div>
            {(poi.hours || poi.phone) && (
              <div style={{ fontSize: 11.5, color: '#334155', marginTop: 8, lineHeight: 1.55 }}>
                {poi.hours && <div>🕐 {tr(L, '營業時間：', '営業時間：', 'Hours: ')}{poi.hours}</div>}
                {poi.phone && (
                  <div>
                    📞 {tr(L, '訂位/電話：', '予約・電話：', 'Tel: ')}
                    <a href={`tel:${poi.phone}`} style={{ color: '#0b5cab', fontWeight: 700 }}>{poi.phone}</a>
                  </div>
                )}
              </div>
            )}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 9 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onStartJourneyToPoi?.(poi, 'dest')}>
                🧭 {tr(L, '乘換案內設為目的地', 'ここへの乗換を検索', 'Set as Destination')}
              </button>
              <a
                href={`https://tabelog.com/rstLst/?vs=1&sk=${encodeURIComponent(poi.zh)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
                style={{ textDecoration: 'none' }}
              >
                🍜 {tr(L, 'Tabelog 食べログ 評分', '食べログで探す', 'Tabelog Reviews')}
              </a>
              {poi.website && (
                <a href={poi.website} target="_blank" rel="noopener noreferrer" className="btn btn-sm" style={{ textDecoration: 'none' }}>
                  <ExternalLink size={12} /> {tr(L, '官網', '公式サイト', 'Website')}
                </a>
              )}
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${poi.zh} ${poi.lat},${poi.lng}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
                style={{ textDecoration: 'none' }}
              >
                <MapPin size={12} /> Google Maps
              </a>
            </div>
          </div>
        )}

        {poi.category === 'supermarkets_drugs' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 7 }}>
              <span style={{ background: '#0284c7', color: '#fff', fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 999 }}>
                🛒 {L === 'ja' ? zhToJaText(poi.subType) : poi.subType}
              </span>
              {poi.brand && <span className="popup-spec-pill">{poi.brand}</span>}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {poi.isTaxFree && <span className="popup-spec-pill">🛂 {tr(L, '免稅 Tax-Free 對應', '免税対応 (Tax-Free)', 'Tax-Free')}</span>}
              {poi.hasDispensing && <span className="popup-spec-pill">💊 {tr(L, '調劑處方藥局', '処方箋調剤', 'Dispensing Pharmacy')}</span>}
              {poi.hasCardIc && <span className="popup-spec-pill">💳 {tr(L, '刷卡 / Suica / 電子支付', 'カード・Suica・電子マネー', 'Card / IC Pay')}</span>}
              {poi.hasParking && <span className="popup-spec-pill">🅿 {tr(L, '停車場', '駐車場', 'Parking')}</span>}
              {poi.hasWheelchair && <span className="popup-spec-pill">♿ {tr(L, '無障礙通道', 'バリアフリー', 'Wheelchair')}</span>}
              {poi.isLateOr24h && <span className="popup-spec-pill">🌙 {tr(L, '深夜 / 24H 營業', '深夜・24H営業', 'Late / 24H')}</span>}
              {poi.hasToilets && <span className="popup-spec-pill">🚻 {tr(L, '店內廁所 / 熟食', 'トイレ・総菜', 'Restroom / Deli')}</span>}
              {poi.hasWifi && <span className="popup-spec-pill">📶 Wi-Fi</span>}
            </div>
            {(poi.hours || poi.phone) && (
              <div style={{ fontSize: 11.5, color: '#334155', marginTop: 8, lineHeight: 1.55 }}>
                {poi.hours && <div>🕐 {tr(L, '營業時間：', '営業時間：', 'Hours: ')}{poi.hours}</div>}
                {poi.phone && (
                  <div>
                    📞 {tr(L, '聯絡電話：', '電話番号：', 'Tel: ')}
                    <a href={`tel:${poi.phone}`} style={{ color: '#0b5cab', fontWeight: 700 }}>{poi.phone}</a>
                  </div>
                )}
              </div>
            )}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 9 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onStartJourneyToPoi?.(poi, 'dest')}>
                🧭 {tr(L, '乘換案內設為目的地', 'ここへの乗換を検索', 'Set as Destination')}
              </button>
              {poi.website && (
                <a href={poi.website} target="_blank" rel="noopener noreferrer" className="btn btn-sm" style={{ textDecoration: 'none' }}>
                  <ExternalLink size={12} /> {tr(L, '官方網站', '公式サイト', 'Website')}
                </a>
              )}
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${poi.zh} ${poi.lat},${poi.lng}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
                style={{ textDecoration: 'none' }}
              >
                <MapPin size={12} /> Google Maps
              </a>
            </div>
          </div>
        )}

        {/* Photography Mini-Guide (hidden for Alert Lv.2+ restricted volcanoes) */}
        {PHOTO_GUIDE_CATEGORIES.has(poi.category) && !isRestrictedVolcano && (
          <div style={{ marginBottom: 10 }}>
            <PhotographyGuide
              lang={L}
              contextKey={getPhotographyContext(checkinModule || poi.category, poi)}
              compact
            />
          </div>
        )}

        {/* Coordinates + Journey CTA */}
        {Number.isFinite(poi.lat) && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5 }}>
              <span className="num" style={{ color: '#64748b' }}>
                <MapPin size={11} style={{ verticalAlign: 'middle' }} /> {poi.lat.toFixed(4)}, {poi.lng.toFixed(4)}
              </span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onStartJourneyToPoi?.(poi)}
              >
                {tr(L, '規劃前往此處車程', 'ここへの経路を検索', 'Plan Journey')}
              </button>
            </div>
          </div>
        )}

        {/* Nearest Shinkansen & Airports */}
        {nearby.stations.length > 0 && (
          <div className="stat-card">
            <div className="stat-card-label">{tr(L, '最近新幹線車站與機場', '最寄りの新幹線駅・空港', 'Nearest Shinkansen & Airports')}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 6 }}>
              {nearby.stations.map((s) => (
                <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.8 }}>
                  <span>
                    <TrainFront size={11} color="#0066cc" style={{ marginRight: 4, verticalAlign: 'middle' }} />
                    {pickName(s, L)}{L === 'en' ? '' : '駅'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '1px 6px', fontSize: 10.5 }}
                    onClick={() => onSelectShinkansenStation(s.id)}
                  >
                    {s.distKm.toFixed(1)} km ›
                  </button>
                </div>
              ))}
              {nearby.airports.map((a) => (
                <div key={a.icao} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.8 }}>
                  <span>
                    <Plane size={11} color="#0369a1" style={{ marginRight: 4, verticalAlign: 'middle' }} />
                    {a.iata} {pickName(a, L)}
                  </span>
                  <span className="num" style={{ fontSize: 11, color: '#64748b' }}>{a.distKm.toFixed(1)} km</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
