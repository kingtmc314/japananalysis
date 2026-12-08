import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ExternalLink, MapPin, Plane, TrainFront, X } from 'lucide-react';
import { PREF_BY_ID } from '../data/jpData';
import { ALL_JP_AIRPORTS } from '../data/jpPoisData';
import { SHINKANSEN_STATIONS, SHINKANSEN_STATION_LIST } from '../data/shinkansenData';
import {
  buildLineDirectionLabels,
  buildStationTimetable,
  findNearestStationOnLine,
  getContrastTextColor,
  getJstNow,
  getOrderedStationsForLine,
  getRailLineProfile,
  matchRailAlertsForLine,
} from '../utils/jpRailTimetable';
import {
  LIMITED_EXPRESS_STOPS,
  URBAN_RAIL_STOPS,
  computeVehicleTelemetry,
} from '../utils/jpLiveTransit';
import { formatJpy, getShindoMeta, getVolcanoLevelStyle, haversineKm } from '../utils/metrics';
import TrainTimetableBoard, { LineRouteDiagram } from './TrainTimetableBoard';

const CAT_LABELS = {
  earthquakes: { zh: '地震震央實況', en: 'Earthquake Epicenter', color: '#dc2626' },
  volcanoes: { zh: '活火山警戒資訊', en: 'Active Volcano', color: '#ea580c' },
  jma_warnings: { zh: '氣象廳警報區域', en: 'JMA Warning Area', color: '#d97706' },
  amedas: { zh: 'AMeDAS 氣象觀測站', en: 'AMeDAS Station', color: '#0284c7' },
  nuclear: { zh: '核電廠監測站點', en: 'Nuclear Power Plant', color: '#ca8a04' },
  hospitals: { zh: '基幹災害據點醫院', en: 'Disaster Hospital', color: '#b91c1c' },
  evacuation_shelters: { zh: '47縣廣域災害避難樞紐', en: 'Wide-Area Evacuation Site', color: '#dc2626' },
  power_grid: { zh: '地域電力電網 (50/60Hz)', en: 'Regional Power Grid', color: '#eab308' },
  aqi_stations: { zh: '空氣質素與 PM2.5 站點', en: 'Air Quality & PM2.5', color: '#16a34a' },
  marine_buoys: { zh: '海洋海峽浪高水溫站', en: 'Marine Wave & SST Buoy', color: '#0284c7' },
  rail_alerts: { zh: 'Yahoo! 鐵路運行警報', en: 'Rail Operation Alert', color: '#dc2626' },
  shinkansen_line: { zh: '日本新幹線幹線', en: 'Shinkansen Line', color: '#0066cc' },
  urban_rail: { zh: '都市環狀・機場鐵道線', en: 'Metro / Airport Line', color: '#16a34a' },
  all_railways: { zh: '日本鐵路路線 (OSM 實測曲線)', en: 'Japan Railway Line (OSM)', color: '#059669' },
  lrt_tram: { zh: '輕軌・市電・路面電車路線', en: 'LRT / City Tram Line', color: '#ec4899' },
  monorail_agt: { zh: '單軌電車・AGT・新交通路線', en: 'Monorail / AGT Line', color: '#0891b2' },
  cable_lrt_other: { zh: '索道纜車・登山鐵道', en: 'Ropeway / Cableway', color: '#d97706' },
  all_rail_stations: { zh: '日本鐵路車站 (OSM 實測點)', en: 'Japan Rail Station (OSM)', color: '#0f766e' },
  limited_express: { zh: 'JR 特急・觀光列車走廊', en: 'JR Limited Express', color: '#7c3aed' },
  expressways: { zh: '高速道路 / 大橋 / 隧道', en: 'Expressway / Crossing', color: '#0d9488' },
  sa_pa: { zh: '高速公路服務區 SA / PA', en: 'Expressway SA / PA', color: '#0f766e' },
  michi_no_eki: { zh: '全國道之駅 (道の駅)', en: 'Michi-no-Eki Roadside Station', color: '#d97706' },
  fuel_stations: { zh: '全國加油站 (OSM)', en: 'Fuel / Gas Station', color: '#ea580c' },
  ev_chargers: { zh: '全國 EV 電動車充電站', en: 'EV Charging Station', color: '#10b981' },
  airports: { zh: '日本空港 & METAR 氣象', en: 'Airport & METAR', color: '#0369a1' },
  ferries: { zh: '渡輪航線', en: 'Maritime Ferry', color: '#0284c7' },
  cruise_ports: { zh: '國際郵輪與出入境港', en: 'Cruise & Maritime Port', color: '#1d4ed8' },
  ev_energy: { zh: 'EV 快充與加油油價樞紐', en: 'EV & Fuel Benchmark', color: '#10b981' },
  public_toilets: { zh: '公眾廁所 / 多功能洗手間', en: 'Public Restroom', color: '#0284c7' },
  water_stations: { zh: '免費飲水站 / 天然湧泉', en: 'Drinking Water & Spring', color: '#06b6d4' },
  shopping_malls: { zh: '全國購物商場・百貨・Outlets (OSM)', en: 'Shopping Mall / Dept Store', color: '#db2777' },
  hotels_stays: { zh: '全國酒店・商務飯店・溫泉旅館 (OSM)', en: 'Hotel / Ryokan / Stay', color: '#4f46e5' },
  convenience_stores: { zh: '全國便利商店 (7-Eleven / Lawson / FamilyMart)', en: 'Convenience Store (Konbini)', color: '#16a34a' },
  restaurants_dining: { zh: '全國餐廳・拉麵・壽司・居酒屋 (OSM)', en: 'Restaurant & Dining', color: '#ea580c' },
  cafes_sweets: { zh: '全國咖啡廳・烘焙麵包・甜點 (OSM)', en: 'Cafe, Bakery & Sweets', color: '#b45309' },
  supermarkets_drugs: { zh: '全國超市・藥妝店・百元店・藥局 (OSM)', en: 'Supermarket & Drugstore', color: '#0284c7' },
  live_news: { zh: 'NHK 即時新聞定位', en: 'NHK Live News', color: '#4f46e5' },
  live_webcams: { zh: '日本實時實景攝影機', en: 'Japan Live Webcam', color: '#7c3aed' },
  universities: { zh: '47縣代表國公立/名門大學', en: 'Flagship University', color: '#1e3a8a' },
  shopping_districts: { zh: '日本商圈百貨 / Premium Outlets', en: 'Shopping & Outlets', color: '#db2777' },
  gourmet_markets: { zh: '47縣代表美食市場與名物', en: 'Regional Gourmet Market', color: '#ea580c' },
  attractions: { zh: '世界遺產・現存12天守・名勝', en: 'UNESCO, Castles & Sights', color: '#2563eb' },
  onsen_ski: { zh: '名湯溫泉 / 粉雪滑雪場', en: 'Onsen / Ski Resort', color: '#db2777' },
  mountains: { zh: '百名山 / 全國 34 國立公園', en: 'Hyakumeizan & National Parks', color: '#15803d' },
  events: { zh: '四季祭典・櫻楓盛事', en: 'Seasonal Event', color: '#e11d48' },
  outdoor_trails: { zh: '單車・跑步・世界遺產健行道', en: 'Outdoor Trail', color: '#16a34a' },
  sakura_koyo: { zh: '47縣櫻花・紅葉前線', en: 'Sakura & Koyo Front', color: '#db2777' },
  live_vehicle: { zh: '全交通實時動態遙測', en: 'Live Vehicle Telemetry', color: '#0284c7' },
  highway_buses: { zh: '全國高速巴士・夜行巴士', en: 'Highway Express Bus', color: '#059669' },
  domestic_flights: { zh: '日本國內航空幹線', en: 'Domestic Air Corridor', color: '#0369a1' },
  city_water_transit: { zh: '水上巴士・觀光周遊巴士', en: 'Water & Sightseeing Bus', color: '#06b6d4' },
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
  onHighlightTrainRoute,
  onHighlightLiveVehicle,
  onStartJourneyToPoi,
  onClose,
}) {
  const isZh = lang === 'zh';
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
    if (!isLiveVehPoi || !poi?.track?.length) return null;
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
        : allRailwaysData?.lines?.find((l) => l.n === lineName || (poi.code === 'YAMANOTE' && l.n === '山手線') || (poi.code === 'OSAKA_LOOP' && l.n === '大阪環状線')) ||
          null;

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
            lineNames: [matchedOsmLine?.n || lineName],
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
  const meta = CAT_LABELS[poi.category] || { zh: '地點詳情', en: 'Location Details', color: '#0b5cab' };
  const pref = poi.prefId ? PREF_BY_ID[poi.prefId] : null;

  return (
    <aside className="inspector" aria-label="Japan POI Detail Drawer">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ color: meta.color, fontWeight: 700 }}>
            {isZh ? meta.zh : meta.en}
            {pref ? ` · ${isZh ? pref.name_zh : pref.name_en}` : ''}
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
            <X size={14} />
          </button>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16.5 }}>
          {isZh ? poi.zh || poi.title || poi.line || poi.kjName : poi.en || poi.zh || poi.title || poi.line}
        </h2>
        {poi.en && poi.zh && poi.en !== poi.zh && (
          <div className="inspector-subtitle">{poi.en}</div>
        )}
      </div>

      <div className="inspector-body" ref={bodyRef}>
        {poi.category === 'earthquakes' && (
          <div className="stat-grid" style={{ marginBottom: 10 }}>
            <div className="stat-card">
              <div className="stat-card-label">{isZh ? '最大震度' : 'Max Shindo'}</div>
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
                  {isZh ? getShindoMeta(poi.maxScale).zh : getShindoMeta(poi.maxScale).en}
                </span>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-card-label">{isZh ? '規模 / 深度' : 'Mag / Depth'}</div>
              <div className="stat-card-val num">M{poi.magnitude?.toFixed(1)} · {poi.depthKm}km</div>
              <div className="stat-card-meta">海嘯: {poi.tsunami === 'None' ? '無' : poi.tsunami}</div>
            </div>
            {poi.points?.length > 0 && (
              <div className="stat-card" style={{ gridColumn: '1 / -1' }}>
                <div className="stat-card-label">{isZh ? '主要觀測震度地區' : 'Observed Intensities'}</div>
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
              <span className="stat-card-label">{isZh ? '噴火警戒等級' : 'Eruption Alert Level'}</span>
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
                {isZh ? getVolcanoLevelStyle(poi.alertLevel).zh : getVolcanoLevelStyle(poi.alertLevel).en}
              </span>
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 700, marginTop: 6 }}>{poi.statusName} ({poi.condition})</div>
          </div>
        )}

        {poi.category === 'amedas' && (
          <div className="stat-grid" style={{ marginBottom: 10 }}>
            <div className="stat-card">
              <div className="stat-card-label">{isZh ? '即時氣溫' : 'Temp'}</div>
              <div className="stat-card-val num">{poi.temp != null ? `${poi.temp.toFixed(1)}°C` : '—'}</div>
            </div>
            <div className="stat-card">
              <div className="stat-card-label">{isZh ? '1h雨量 / 風速' : 'Rain / Wind'}</div>
              <div className="stat-card-val num" style={{ fontSize: 13.5 }}>
                {poi.rain1h ?? 0}mm · {poi.wind ?? '—'}m/s
              </div>
              <div className="stat-card-meta">標高 {poi.altM}m</div>
            </div>
          </div>
        )}

        {poi.category === 'marine_buoys' && (
          <div className="stat-grid" style={{ marginBottom: 10 }}>
            <div className="stat-card">
              <div className="stat-card-label">{isZh ? '實時浪高' : 'Wave Height'}</div>
              <div className="stat-card-val num" style={{ color: '#0284c7' }}>
                {poi.waveHeightM != null ? `${poi.waveHeightM.toFixed(2)} m` : '—'}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-card-label">{isZh ? '湧浪週期 / 海溫' : 'Period / SST'}</div>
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
              ⚡ {poi.freq} · 裝機容量 ~{poi.capGw} GW
            </div>
            <div style={{ fontSize: 11.5, color: '#475569', marginTop: 4 }}>{isZh ? poi.noteZh : poi.noteEn}</div>
          </div>
        )}

        {poi.category === 'nuclear' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700 }}>{poi.operator} · {poi.units} 機組 · {poi.mwe} MWe</div>
            <div style={{ fontSize: 11.5, color: '#475569', marginTop: 4 }}>
              {isZh ? `基準空間線量參考：${poi.ambientUSv} μSv/h` : `Ambient ref: ${poi.ambientUSv} μSv/h`}
            </div>
            <div style={{ fontSize: 11.5, color: '#334155', marginTop: 4 }}>{isZh ? poi.noteZh : poi.noteEn}</div>
          </div>
        )}

        {poi.category === 'expressways' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700 }}>{isZh ? poi.connectsZh : poi.connectsEn}</div>
            <div className="num" style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
              {poi.lengthKm} km · ETC {poi.tollEtcJpy ? formatJpy(poi.tollEtcJpy) : '免費'}
            </div>
            {poi.live && (
              <div style={{ marginTop: 5, fontSize: 11.5, fontWeight: 700, color: poi.live.color }}>
                ● {isZh ? `${poi.live.zh}：${poi.live.reasonZh}` : `${poi.live.en}: ${poi.live.reasonEn}`}
              </div>
            )}
          </div>
        )}

        {poi.category === 'airports' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700 }}>
              {poi.iata} / {poi.icao} · {poi.runways} 跑道 · {poi.paxM}M 年旅客
            </div>
            <div style={{ fontSize: 11.5, color: '#0369a1', marginTop: 4 }}>🚆 {isZh ? poi.railZh : poi.railEn}</div>
            {poi.metar?.rawOb && (
              <div className="num" style={{ fontSize: 10.5, background: '#f8fafc', padding: 6, borderRadius: 6, marginTop: 6 }}>
                METAR: {poi.metar.rawOb}
              </div>
            )}
          </div>
        )}

        {railInfo?.mode === 'line' && (() => {
          const { profile, matchedOsmLine, orderedStations, dirLabels, lineAlerts, repStation, repTt } = railInfo;
          const activeLine = repTt?.lines?.[0] || null;
          const activeDir =
            activeLine?.directions?.find((d) => d.dirId === selectedDirId) ||
            activeLine?.directions?.[0] ||
            null;
          const stCount = poi.st || orderedStations.length || poi.stationIds?.length || 0;
          const kmLen = poi.km || poi.lengthKm || matchedOsmLine?.km || 0;
          return (
            <>
              <div className="stat-card" style={{ marginBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ background: profile.color || '#0b5cab', color: '#fff', fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 999 }}>
                      {isZh ? profile.categoryLabelZh : profile.categoryLabelEn}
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
                    {lineAlerts.length ? `⚠ ${lineAlerts[0].status}` : isZh ? '● 正常運行' : '● Normal'}
                  </span>
                </div>

                {dirLabels?.terminiZh && (
                  <div style={{ fontSize: 12.2, fontWeight: 700, color: '#0b5cab', marginBottom: 4 }}>
                    ⇄ {dirLabels.terminiZh}
                  </div>
                )}

                <div className="rail-spec-grid">
                  <div className="rail-spec-item">
                    <div className="rail-spec-lbl">{isZh ? '車站數 · 單線里程' : 'Stations · Length'}</div>
                    <div className="rail-spec-val num">
                      {stCount > 0 ? `${stCount}${isZh ? '站' : ' stns'}` : '—'}
                      {kmLen > 0 ? ` · ${kmLen} km` : ''}
                    </div>
                  </div>
                  <div className="rail-spec-item">
                    <div className="rail-spec-lbl">{isZh ? '平均班距 · 最高時速' : 'Headway · Speed'}</div>
                    <div className="rail-spec-val num">
                      {isZh ? profile.headwayLabelZh : profile.headwayLabelEn} · {profile.maxSpeedKmh}km/h
                    </div>
                  </div>
                  <div className="rail-spec-item">
                    <div className="rail-spec-lbl">{isZh ? '首末班時間' : 'Service Hours'}</div>
                    <div className="rail-spec-val num">{profile.firstTrain} – {profile.lastTrain}</div>
                  </div>
                  <div className="rail-spec-item">
                    <div className="rail-spec-lbl">{isZh ? '運行車種' : 'Services'}</div>
                    <div className="rail-spec-val">{(profile.services || []).map((s) => s.short).join('・')}</div>
                  </div>
                </div>

                <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 7, lineHeight: 1.5 }}>
                  <div><strong>{isZh ? '🎫 交通系 IC：' : '🎫 IC Card: '}</strong>{profile.icCardZh}</div>
                  <div><strong>{isZh ? '🚄 周遊券 / JR Pass：' : '🚄 Rail Pass: '}</strong>{profile.jrPassZh}</div>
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
                  isZh={isZh}
                  titleZh={`代表站時刻 (${repStation?.name || railInfo.lineName})`}
                  titleEn={`Departures (${repStation?.name || railInfo.lineName})`}
                  jst={repTt.jst}
                  lines={repTt.lines}
                  activeLine={activeLine}
                  showLineTabs={false}
                  activeDir={activeDir}
                  onSelectDir={(dirId) => setDirSel({ poiKey, dirId })}
                  resetKey={`${poiKey}_rep`}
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
                    {isZh ? `沿線停靠車站 (${orderedStations.length} 站 · 點擊看各站時刻表)` : `Line Stations (${orderedStations.length})`}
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
                          {isZh ? '時刻表 ›' : 'Times ›'}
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
          const { tt } = railInfo;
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
          const extraRawLines = (poi.allLines?.length ? poi.allLines : poi.lines || []).filter((ln) => !ttNames.has(ln));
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
                    {isZh
                      ? `停靠與轉乘路線 (${ttLines.length + extraRawLines.length} 條)`
                      : `Transfer & Serving Lines (${ttLines.length + extraRawLines.length})`}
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
                        ? isZh
                          ? '● 正常運行'
                          : '● Normal'
                        : badgeAlert?.status || (isZh ? '● 延誤影響' : '● Delayed')}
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
                      🚆 {isZh ? `在地圖高亮顯示「${activeSpecLine.lineName}」全線` : `Highlight ${activeSpecLine.lineName}`}
                    </button>
                  </div>
                )}
              </div>

              {tt && ttLines.length > 0 && (
                <TrainTimetableBoard
                  isZh={isZh}
                  titleZh="即時發車時刻表（點擊班次看停靠站）"
                  titleEn="Live Departures (Click train for stops)"
                  jst={tt.jst}
                  lines={ttLines}
                  unifiedDepartures={tt.unifiedDepartures || []}
                  activeLine={activeLine}
                  isAllSelected={isAllSelected}
                  loadingTransferLines={loadingAllRail && !allRailwaysData}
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
                            {isZh ? `全線終點 (${activeSpecLine.lineName})` : `Corridor (${activeSpecLine.lineName})`}
                          </div>
                          <div className="rail-spec-val">{activeSpecLine.terminiZh || activeSpecLine.lineName}</div>
                        </div>
                        <div className="rail-spec-item">
                          <div className="rail-spec-lbl">{isZh ? '首末班 · 班距' : 'Hours · Headway'}</div>
                          <div className="rail-spec-val num">
                            {activeSpecLine.profile.firstTrain}–{activeSpecLine.profile.lastTrain} ·{' '}
                            {isZh ? activeSpecLine.profile.headwayLabelZh : activeSpecLine.profile.headwayLabelEn}
                          </div>
                        </div>
                      </div>
                      <div style={{ fontSize: 10.8, color: 'var(--text-secondary)', marginTop: 6, lineHeight: 1.45 }}>
                        <div><strong>{isZh ? '🎫 票證：' : '🎫 Tickets: '}</strong>{activeSpecLine.profile.icCardZh}</div>
                        <div><strong>{isZh ? '🚄 周遊券：' : '🚄 Pass: '}</strong>{activeSpecLine.profile.jrPassZh}</div>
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
                  isZh={isZh}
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
          return (
            <div className="live-veh-detail">
              <div className="live-veh-hero" style={{ borderLeftColor: vColor }}>
                <div className="live-veh-badges">
                  <span className="detail-cat-badge" style={{ background: vColor, color: v.textColor || '#ffffff' }}>
                    {isZh ? v.modeBadgeZh : v.modeBadgeEn}
                  </span>
                  <span
                    className="live-veh-status-pill"
                    style={{
                      background: v.alertStatus === 'suspended' ? '#fee2e2' : v.alertStatus === 'delayed' ? '#fef3c7' : '#dcfce7',
                      color: v.alertStatus === 'suspended' ? '#b91c1c' : v.alertStatus === 'delayed' ? '#b45309' : '#15803d',
                    }}
                  >
                    {v.alertStatus === 'suspended'
                      ? (isZh ? '● 運轉見合・暫停' : '● Suspended')
                      : v.alertStatus === 'delayed'
                      ? (isZh ? '● 延誤注意' : '● Delayed')
                      : (isZh ? '● 實時運行中' : '● On Time Live')}
                  </span>
                </div>
                <div className="live-veh-route-title">{v.lineName}</div>
                <div className="live-veh-route-sub">
                  {v.originName} → {v.destName}
                  {v.operator ? ` · ${v.operator}` : ''}
                </div>
                {v.vehicleModel && (
                  <div className="live-veh-model">🚈 {isZh ? '編成／機型／船種：' : 'Vehicle: '}{v.vehicleModel}</div>
                )}
              </div>

              <div className="live-veh-progress">
                <div className="live-veh-prog-head">
                  <span>📍 {v.fromStop?.name || v.originName}</span>
                  <strong>{v.segmentPct || 0}%</strong>
                  <span>🎯 {v.nextStop?.name || v.destName}</span>
                </div>
                <div className="live-veh-bar-track">
                  <div
                    className="live-veh-bar-fill"
                    style={{ width: `${Math.max(4, Math.min(100, v.segmentPct || 0))}%`, background: vColor }}
                  />
                </div>
                <div className="live-veh-prog-foot">
                  <span>{isZh ? '全線進度' : 'Corridor'} {v.corridorPct || 0}%</span>
                  <span>JST {jstNow.timeStr}</span>
                </div>
              </div>

              <div className="live-veh-grid">
                <div className="stat-card">
                  <div className="stat-card-label">{isZh ? '實時時速' : 'Live Speed'}</div>
                  <div className="stat-card-val num" style={{ color: vColor }}>
                    {v.liveSpeedKmh || 0} km/h
                  </div>
                  {isMarine && v.knots != null && (
                    <div className="stat-card-sub">{v.knots} kt ({isZh ? '海節' : 'knots'})</div>
                  )}
                  {isFlight && v.altitudeFt > 0 && (
                    <div className="stat-card-sub">{v.altitudeFt.toLocaleString()} ft ({v.altitudeM} m)</div>
                  )}
                </div>

                <div className="stat-card">
                  <div className="stat-card-label">{isZh ? '下一站抵達' : 'Next Stop ETA'}</div>
                  <div className="stat-card-val num">{v.nextArrTimeStr || '--:--'}</div>
                  <div className="stat-card-sub">
                    {isZh ? `約 ${v.nextEtaMin ?? 1} 分 · ${v.nextStop?.name || ''}` : `in ${v.nextEtaMin ?? 1}m`}
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-card-label">{isZh ? '終點預定抵達' : 'Dest ETA'}</div>
                  <div className="stat-card-val num">{v.destArrTimeStr || '--:--'}</div>
                  <div className="stat-card-sub">
                    {isZh ? `餘 ${v.destEtaMin ?? 1} 分 · ${v.destName || ''}` : `in ${v.destEtaMin ?? 1}m`}
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-card-label">{isZh ? '番線／全長／票價' : 'Platform / Fare'}</div>
                  <div className="stat-card-val" style={{ fontSize: 13 }}>
                    {v.platformHint || (v.totalKm ? `${v.totalKm} km` : 'LIVE')}
                  </div>
                  {v.fareJpy > 0 && (
                    <div className="stat-card-sub">¥{v.fareJpy.toLocaleString()}</div>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${trackedVehicleId === v.id ? 'btn-primary' : ''}`}
                  onClick={() => onToggleTrackVehicle?.(v.id)}
                >
                  {trackedVehicleId === v.id
                    ? (isZh ? (followVehicle ? '🔒 地圖鎖定追蹤中' : '🎯 鎖定追蹤中 (可置中)') : '🔒 Tracking Active')
                    : (isZh ? '🎯 鎖定追蹤此載具' : '🎯 Lock-On Track')}
                </button>
                {v.track?.length >= 2 && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onHighlightLiveVehicle?.(v)}
                  >
                    🗺️ {isZh ? '地圖高亮行駛路線' : 'Highlight Track'}
                  </button>
                )}
                {v.nextStop && (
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
                    🧭 {isZh ? `從 ${v.nextStop.name} 乘換案內` : `Plan from ${v.nextStop.name}`}
                  </button>
                )}
              </div>

              {v.remainingStops?.length > 0 && (
                <div className="stat-card" style={{ marginBottom: 10 }}>
                  <div className="stat-card-label" style={{ marginBottom: 6 }}>
                    {isZh ? `沿途餘下停靠站 (${v.remainingStops.length} 站)` : `Upcoming Stops (${v.remainingStops.length})`}
                  </div>
                  <div className="live-veh-stops">
                    {v.remainingStops.slice(0, 12).map((st) => (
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
              )}
            </div>
          );
        })()}

        {['highway_buses', 'domestic_flights', 'city_water_transit', 'ferries'].includes(poi.category) && (() => {
          const jstNow = getJstNow(new Date(nowTs));
          const color = poi.color || '#0284c7';
          const isFlight = poi.category === 'domestic_flights';
          const isFerry = poi.category === 'ferries';
          const isBus = poi.category === 'highway_buses';
          const firstStr = poi.firstBus || poi.firstSvc || (isFlight ? '06:30' : '07:00');
          const lastStr = poi.lastBus || poi.lastSvc || (isFlight ? '21:15' : '21:00');
          const headway = poi.headwayMin || (poi.dailyFlights ? Math.max(20, Math.round(900 / poi.dailyFlights)) : 45);
          const toMin = (s) => {
            const m = String(s || '').match(/(\d{1,2}):(\d{2})/);
            return m ? Number(m[1]) * 60 + Number(m[2]) : null;
          };
          const fMin = toMin(firstStr) ?? 390;
          const lRaw = toMin(lastStr) ?? 1290;
          const lMin = lRaw < fMin ? lRaw + 1440 : lRaw;

          const rawDirs = isFlight
            ? [poi.toZh || poi.toIata, poi.fromZh || poi.fromIata]
            : poi.stops?.length >= 2
            ? [poi.stops[poi.stops.length - 1].name, poi.stops[0].name]
            : [poi.zh];
          const dirNames = [];
          rawDirs.forEach((d) => {
            if (d && !dirNames.includes(d)) dirNames.push(d);
          });
          if (!dirNames.length) dirNames.push(poi.zh || '本線');

          const stepHw = Math.max(15, headway);
          const dirBlocks = dirNames.map((destName, dIdx) => {
            const stagger = dIdx === 0 ? 0 : Math.round(stepHw * 0.45);
            const list = [];
            for (let t = fMin + stagger; t <= lMin && list.length < 5; t += stepHw) {
              if (t >= jstNow.totalMin) {
                const w = t % 1440;
                const seq = list.length * 2 + dIdx;
                const svcNo = isFlight
                  ? `${poi.flightPrefixes?.[seq % (poi.flightPrefixes?.length || 1)] || 'NH'}${11 + seq}`
                  : isFerry
                  ? `${seq + 1}便`
                  : isBus
                  ? `${101 + seq}号`
                  : `#${seq + 1}`;
                list.push({
                  svcNo,
                  hm: `${String(Math.floor(w / 60)).padStart(2, '0')}:${String(w % 60).padStart(2, '0')}`,
                  eta: t - jstNow.totalMin,
                });
              }
            }
            if (!list.length) {
              const w = (fMin + stagger) % 1440;
              list.push({
                svcNo: isFlight ? 'NH11' : isFerry ? '1便' : isBus ? '101号' : '#1',
                hm: `${String(Math.floor(w / 60)).padStart(2, '0')}:${String(w % 60).padStart(2, '0')}`,
                eta: 1440 - jstNow.totalMin + fMin + stagger,
                nextDay: true,
              });
            }
            return {
              dirKey: `dir${dIdx}`,
              destName,
              label: isZh ? `▸ 往 ${destName}` : `▸ For ${destName}`,
              departures: list,
            };
          });

          const visibleDirBlocks =
            selectedTransportDir === 'all'
              ? dirBlocks
              : dirBlocks.filter((b) => b.dirKey === selectedTransportDir);

          return (
            <div style={{ marginBottom: 10 }}>
              <div className="stat-grid" style={{ marginBottom: 8 }}>
                <div className="stat-card">
                  <div className="stat-card-label">{isZh ? '營運業者' : 'Operator'}</div>
                  <div className="stat-card-val" style={{ fontSize: 13 }}>{poi.operator || poi.airlines || '-'}</div>
                  <div className="stat-card-sub">{poi.busTypeZh || poi.vesselOrBusZh || poi.aircraft || ''}</div>
                </div>
                <div className="stat-card">
                  <div className="stat-card-label">{isZh ? '所要時間・票價' : 'Duration & Fare'}</div>
                  <div className="stat-card-val num">
                    {poi.durationMin ? `${poi.durationMin}分` : poi.duration || '-'} · ¥{(poi.fareJpy || 0).toLocaleString()}
                  </div>
                  <div className="stat-card-sub">
                    {isFlight
                      ? `${poi.dailyFlights || 12} ${isZh ? '班/日' : 'flights/day'} · ${poi.cruiseKmh || 820} km/h`
                      : `${firstStr}–${lastStr} (${headway}分班距)`}
                  </div>
                </div>
              </div>

              <div className="stat-card" style={{ marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                  <div className="stat-card-label" style={{ margin: 0 }}>
                    🕐 {isZh ? `預計發車／啟航班次 (JST ${jstNow.timeStr})` : `Upcoming Departures (JST ${jstNow.timeStr})`}
                  </div>
                  {dirBlocks.length >= 2 && (
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className={`pill-btn ${selectedTransportDir === 'all' ? 'active' : ''}`}
                        style={{ fontSize: 10, padding: '2px 7px' }}
                        onClick={() => setTransportDirSel({ poiKey, dirKey: 'all' })}
                      >
                        {isZh ? '雙向並列' : 'Both Dirs'}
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
                            <strong style={{ color }}>{u.svcNo}</strong> · <strong>{u.hm}</strong> · {u.nextDay ? (isZh ? '明日始發' : 'Next Day') : (isZh ? `${u.eta}分後` : `in ${u.eta}m`)}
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
                      {isZh ? `主要停靠站 / 航點 (${resolvedStops.length})` : `Major Stops / Ports (${resolvedStops.length})`}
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
                        routeName: poi.zh,
                        serviceName: poi.zh,
                      })
                    }
                  >
                    🗺️ {isZh ? '地圖高亮路線走廊' : 'Highlight Corridor'}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onStartJourneyToPoi?.(poi, 'dest')}
                >
                  🧭 {isZh ? '加入乘換案內檢索' : 'Open in Norikae'}
                </button>
              </div>
            </div>
          );
        })()}

        {(poi.category === 'live_news' || poi.category === 'live_webcams') && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12, color: '#475569', lineHeight: 1.5 }}>{poi.desc || poi.noteZh || poi.title}</div>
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
                  ? isZh
                    ? '開啟日本即時實景直播串流'
                    : 'Open Live Webcam Stream'
                  : isZh
                  ? '閱讀 NHK 原文報導'
                  : 'Read on NHK'}
              </a>
            )}
          </div>
        )}

        {(poi.noteZh || poi.diffZh || poi.seasonZh || poi.beds || poi.distKm) &&
          poi.category !== 'live_webcams' &&
          poi.category !== 'power_grid' && (
            <div className="stat-card" style={{ marginBottom: 10 }}>
              {poi.beds && <div style={{ fontSize: 12, fontWeight: 700 }}>🏥 {poi.beds} 病床 · {poi.helipad ? '設有防災直昇機坪' : ''}</div>}
              {poi.elevM > 0 && <div style={{ fontSize: 12, fontWeight: 700 }}>⛰️ 標高 {poi.elevM.toLocaleString()} m</div>}
              {poi.distKm > 0 && (
                <div style={{ fontSize: 12, fontWeight: 700 }}>
                  🚴 {poi.distKm} km · ↑{poi.elevGainM}m · {poi.diff}
                </div>
              )}
              {(poi.noteZh || poi.diffZh || poi.seasonZh) && (
                <div style={{ fontSize: 12, color: '#334155', marginTop: 3 }}>
                  {isZh ? poi.noteZh || poi.diffZh || poi.seasonZh : poi.noteEn || poi.diffEn || poi.seasonEn}
                </div>
              )}
            </div>
          )}

        {poi.category === 'michi_no_eki' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div className="stat-card-label">{isZh ? '道之駅設施與服務清單' : 'Michi-no-Eki Facilities'}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
              {poi.has24hParking && <span className="popup-spec-pill">🅿 {isZh ? '24H 免費停車' : '24h Parking'}</span>}
              {poi.hasToilets && <span className="popup-spec-pill">🚻 {isZh ? '24H 廁所' : 'Toilets'}</span>}
              {poi.hasEv && <span className="popup-spec-pill">⚡ {isZh ? 'EV 充電設備' : 'EV Charging'}</span>}
              {poi.hasOnsen && <span className="popup-spec-pill">♨ {isZh ? '附設溫泉/足湯' : 'Onsen / Bath'}</span>}
              {poi.hasShopFood && <span className="popup-spec-pill">🍱 {isZh ? '農產直賣・美食' : 'Market & Dining'}</span>}
              {poi.hasWheelchair && <span className="popup-spec-pill">♿ {isZh ? '無障礙設施' : 'Wheelchair'}</span>}
              {poi.hasWifi && <span className="popup-spec-pill">📶 Free Wi-Fi</span>}
            </div>
            {(poi.hours || poi.phone) && (
              <div style={{ fontSize: 11.5, color: '#334155', marginTop: 8, lineHeight: 1.55 }}>
                {poi.hours && <div>🕐 {isZh ? '營業時間：' : 'Hours: '}{poi.hours}</div>}
                {poi.phone && (
                  <div>
                    📞 {isZh ? '聯絡電話：' : 'Tel: '}
                    <a href={`tel:${poi.phone}`} style={{ color: '#0b5cab', fontWeight: 700 }}>{poi.phone}</a>
                  </div>
                )}
              </div>
            )}
            {poi.regionalFuel && (
              <div style={{ fontSize: 11, color: '#475569', background: '#f8fafc', padding: '5px 8px', borderRadius: 6, marginTop: 7 }}>
                ⛽ {isZh ? '地區油價參考：' : 'Regional Fuel: '}
                <strong>Regular ¥{poi.regionalFuel.reg}/L · High ¥{poi.regionalFuel.hi}/L · Diesel ¥{poi.regionalFuel.diesel}/L</strong>
              </div>
            )}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {poi.website && (
                <a href={poi.website} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }}>
                  <ExternalLink size={12} /> {isZh ? '官方網站' : 'Official Site'}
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
              {poi.isSelf && <span className="popup-spec-pill">⛽ セルフ自助</span>}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              <span className="popup-spec-pill">🚗 {isZh ? 'Regular 普通汽油' : 'Regular'}</span>
              {poi.hasHighOct && <span className="popup-spec-pill">⚡ {isZh ? 'ハイオク 高辛烷' : 'High-Octane'}</span>}
              {poi.hasDiesel && <span className="popup-spec-pill">🛢 {isZh ? '軽油 Diesel' : 'Diesel'}</span>}
              {poi.hasKerosene && <span className="popup-spec-pill">🔥 {isZh ? '灯油 Kerosene' : 'Kerosene'}</span>}
              {poi.hasWash && <span className="popup-spec-pill">🚿 {isZh ? '自動洗車機' : 'Car Wash'}</span>}
              {poi.hasShop && <span className="popup-spec-pill">🏪 {isZh ? '便利商店' : 'Shop'}</span>}
              {poi.hasLpg && <span className="popup-spec-pill">LPG AutoGas</span>}
            </div>
            {poi.regionalFuel && (
              <div className="rail-spec-grid" style={{ marginTop: 8 }}>
                <div className="rail-spec-item">
                  <div className="rail-spec-lbl">Regular 普通</div>
                  <div className="rail-spec-val num">¥{poi.regionalFuel.reg}/L</div>
                </div>
                <div className="rail-spec-item">
                  <div className="rail-spec-lbl">High-Octane / Diesel</div>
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
                <MapPin size={12} /> Google Maps {isZh ? '導航' : 'Nav'}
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
                {poi.isFree ? (isZh ? '🆓 免費充電' : 'Free') : (isZh ? '💳 付費/會員卡' : 'Paid')}
              </span>
            </div>
            <div className="rail-spec-grid">
              <div className="rail-spec-item">
                <div className="rail-spec-lbl">{isZh ? '規格插座' : 'Connectors'}</div>
                <div className="rail-spec-val">
                  {[poi.hasChademo && 'CHAdeMO快充', poi.hasTesla && 'Tesla', poi.hasAc && '200V AC'].filter(Boolean).join(' · ') || 'EV'}
                </div>
              </div>
              <div className="rail-spec-item">
                <div className="rail-spec-lbl">{isZh ? '輸出功率 / 車位' : 'Output / Bays'}</div>
                <div className="rail-spec-val num">
                  {poi.kw > 0 ? `${poi.kw} kW` : '標準'} · {poi.cap > 0 ? `${poi.cap} 車位` : '1+ 車位'}
                </div>
              </div>
            </div>
            {poi.gridFreq && (
              <div style={{ fontSize: 11.2, color: '#475569', marginTop: 6 }}>
                ⚡ {isZh ? '日本供電網頻率：' : 'Regional Grid: '}<strong>{poi.gridFreq}</strong>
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
                <MapPin size={12} /> Google Maps {isZh ? '導航' : 'Nav'}
              </a>
            </div>
          </div>
        )}

        {poi.category === 'public_toilets' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              <span className="popup-spec-pill">{poi.isPaid ? (isZh ? '🪙 付費清潔' : 'Paid') : (isZh ? '🆓 免費開放' : 'Free')}</span>
              {poi.hasWheelchair && <span className="popup-spec-pill">♿ {isZh ? '無障礙多功能廁所' : 'Wheelchair Accessible'}</span>}
              {poi.hasDiaper && <span className="popup-spec-pill">👶 {isZh ? '嬰兒尿布台 / 親子' : 'Baby Changing'}</span>}
              {poi.is24h && <span className="popup-spec-pill">🕐 {isZh ? '24 小時開放' : 'Open 24/7'}</span>}
              {poi.isUnisex && <span className="popup-spec-pill">⚧ {isZh ? '性別友善共用' : 'Unisex'}</span>}
              {poi.isIndoor && <span className="popup-spec-pill">🏠 {isZh ? '室內設施內' : 'Indoor'}</span>}
              {poi.isTransitOrPark && <span className="popup-spec-pill">🏞 {isZh ? '車站 / 公園 / 休憩設施' : 'Station / Park'}</span>}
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
                <MapPin size={12} /> Google Maps {isZh ? '導航' : 'Nav'}
              </a>
            </div>
          </div>
        )}

        {poi.category === 'water_stations' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              <span className="popup-spec-pill">💧 {isZh ? '免費取水・飲用' : 'Free Potable Water'}</span>
              {poi.hasBottle && <span className="popup-spec-pill">🧴 {isZh ? '支援自帶水壺裝填' : 'Bottle Refill'}</span>}
              {poi.isSpring && <span className="popup-spec-pill">⛰ {isZh ? '天然湧泉・名水' : 'Natural Spring'}</span>}
              {poi.hasWheelchair && <span className="popup-spec-pill">♿ {isZh ? '無障礙設計' : 'Wheelchair'}</span>}
              {poi.isIndoor && <span className="popup-spec-pill">🏠 {isZh ? '室內飲水機' : 'Indoor Fountain'}</span>}
              {poi.is24h && <span className="popup-spec-pill">🕐 24H</span>}
            </div>
            {poi.isSpring && (
              <div style={{ fontSize: 11, color: '#b45309', background: '#fffbeb', padding: '5px 8px', borderRadius: 6, marginTop: 7 }}>
                ⚠ {isZh ? '天然湧水建議確認現場「飲用可／需煮沸」標示。' : 'Check local signage before drinking untreated natural spring water.'}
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
                <MapPin size={12} /> Google Maps {isZh ? '導航' : 'Nav'}
              </a>
            </div>
          </div>
        )}

        {poi.category === 'shopping_malls' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 7 }}>
              <span style={{ background: '#db2777', color: '#fff', fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 999 }}>
                🛍️ {poi.subType}
              </span>
              {poi.brand && poi.brand !== '地方商場/百貨' && (
                <span className="popup-spec-pill">{poi.brand}</span>
              )}
              {poi.levels > 0 && (
                <span className="popup-spec-pill">🏢 {poi.levels}{isZh ? ' 層樓' : ' Floors'}</span>
              )}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {poi.isTaxFree && <span className="popup-spec-pill">🛂 {isZh ? 'Tax-Free 免稅店' : 'Tax-Free'}</span>}
              {poi.hasFoodCourt && <span className="popup-spec-pill">🍽 {isZh ? '美食街 / 餐廳 / 超市' : 'Food & Market'}</span>}
              {poi.hasToilets && <span className="popup-spec-pill">🚻 {isZh ? '館內洗手間' : 'Restrooms'}</span>}
              {poi.hasParking && <span className="popup-spec-pill">🅿 {isZh ? '大型停車場' : 'Parking'}</span>}
              {poi.hasWifi && <span className="popup-spec-pill">📶 Free Wi-Fi</span>}
              {poi.hasWheelchair && <span className="popup-spec-pill">♿ {isZh ? '無障礙設施' : 'Wheelchair'}</span>}
              {poi.hasCardIc && <span className="popup-spec-pill">💳 {isZh ? '信用卡 / IC卡支付' : 'Card / IC Pay'}</span>}
              {poi.isLateOr24h && <span className="popup-spec-pill">🌙 {isZh ? '24H / 深夜營業' : 'Late / 24H'}</span>}
            </div>
            {(poi.hours || poi.phone) && (
              <div style={{ fontSize: 11.5, color: '#334155', marginTop: 8, lineHeight: 1.55 }}>
                {poi.hours && <div>🕐 {isZh ? '營業時間：' : 'Hours: '}{poi.hours}</div>}
                {poi.phone && (
                  <div>
                    📞 {isZh ? '服務電話：' : 'Tel: '}
                    <a href={`tel:${poi.phone}`} style={{ color: '#0b5cab', fontWeight: 700 }}>{poi.phone}</a>
                  </div>
                )}
              </div>
            )}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 9 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onStartJourneyToPoi?.(poi, 'dest')}>
                🧭 {isZh ? '乘換案內設為目的地' : 'Set as Destination'}
              </button>
              {poi.website && (
                <a href={poi.website} target="_blank" rel="noopener noreferrer" className="btn btn-sm" style={{ textDecoration: 'none' }}>
                  <ExternalLink size={12} /> {isZh ? '官方網站' : 'Website'}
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
                🏨 {poi.subType}
              </span>
              {poi.stars > 0 && (
                <span className="popup-spec-pill" style={{ color: '#d97706', borderColor: '#fde68a' }}>
                  {'★'.repeat(poi.stars)} ({poi.stars}{isZh ? '星級' : '★'})
                </span>
              )}
              {poi.brand && poi.brand !== '獨立酒店/旅館' && (
                <span className="popup-spec-pill">{poi.brand}</span>
              )}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {poi.hasOnsenBath && <span className="popup-spec-pill">♨ {isZh ? '溫泉 / 大浴場' : 'Onsen / Public Bath'}</span>}
              {poi.hasWifi && <span className="popup-spec-pill">📶 {isZh ? '免費 Wi-Fi' : 'Free Wi-Fi'}</span>}
              {poi.hasRestaurant && <span className="popup-spec-pill">🍳 {isZh ? '附設餐廳 / 早餐' : 'Restaurant / Breakfast'}</span>}
              {poi.has24hDesk && <span className="popup-spec-pill">🛎 {isZh ? '24H 櫃檯' : '24H Front Desk'}</span>}
              {poi.isNonSmoking && <span className="popup-spec-pill">🚭 {isZh ? '禁菸房備有' : 'Non-Smoking'}</span>}
              {poi.hasParking && <span className="popup-spec-pill">🅿 {isZh ? '停車場' : 'Parking'}</span>}
              {poi.hasWheelchair && <span className="popup-spec-pill">♿ {isZh ? '無障礙房/通道' : 'Wheelchair'}</span>}
              {poi.hasCardIc && <span className="popup-spec-pill">💳 {isZh ? '信用卡 / 電子支付' : 'Card Accepted'}</span>}
            </div>
            {poi.phone && (
              <div style={{ fontSize: 11.5, color: '#334155', marginTop: 8 }}>
                📞 {isZh ? '預約/詢問電話：' : 'Tel: '}
                <a href={`tel:${poi.phone}`} style={{ color: '#0b5cab', fontWeight: 700 }}>{poi.phone}</a>
              </div>
            )}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 9 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onStartJourneyToPoi?.(poi, 'dest')}>
                🧭 {isZh ? '乘換案內設為目的地' : 'Set as Destination'}
              </button>
              {poi.website && (
                <a href={poi.website} target="_blank" rel="noopener noreferrer" className="btn btn-sm" style={{ textDecoration: 'none' }}>
                  <ExternalLink size={12} /> {isZh ? '飯店官網' : 'Official Site'}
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
              {poi.is24h && <span className="popup-spec-pill">🕐 24H 全天候</span>}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {poi.hasAtm && <span className="popup-spec-pill">🏧 {isZh ? '銀行 ATM (支援海外提款)' : 'ATM'}</span>}
              {poi.hasToilets && <span className="popup-spec-pill">🚻 {isZh ? '免費廁所' : 'Restroom'}</span>}
              {poi.hasEatIn && <span className="popup-spec-pill">🪑 {isZh ? 'イートイン內用座' : 'Eat-in Seat'}</span>}
              {poi.hasCardIc && <span className="popup-spec-pill">💳 {isZh ? 'Suica/PASMO・PayPay・卡' : 'IC / QR / Card'}</span>}
              {poi.hasWifi && <span className="popup-spec-pill">📶 Wi-Fi</span>}
              {poi.hasParking && <span className="popup-spec-pill">🅿 {isZh ? '停車場' : 'Parking'}</span>}
              {poi.hasWheelchair && <span className="popup-spec-pill">♿ {isZh ? '無障礙' : 'Wheelchair'}</span>}
            </div>
            {poi.hours && <div style={{ fontSize: 11.2, color: '#475569', marginTop: 7 }}>🕐 {poi.hours}</div>}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 9 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onStartJourneyToPoi?.(poi, 'dest')}>
                🧭 {isZh ? '乘換案內設為目的地' : 'Set as Destination'}
              </button>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${poi.zh} ${poi.lat},${poi.lng}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
                style={{ textDecoration: 'none' }}
              >
                <MapPin size={12} /> Google Maps {isZh ? '導航' : 'Nav'}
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
                {poi.category === 'cafes_sweets' ? `☕ ${poi.subType}` : `🍽️ ${poi.cuisine || poi.subType}`}
              </span>
              {poi.subType && poi.cuisine && poi.subType !== poi.cuisine && (
                <span className="popup-spec-pill">{poi.subType}</span>
              )}
              {poi.brand && <span className="popup-spec-pill">{poi.brand}</span>}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {(poi.isLateOr24h || poi.isEarlyOr24h) && (
                <span className="popup-spec-pill">🌙 {poi.category === 'cafes_sweets' ? (isZh ? '早鳥/全天營業' : 'Early / 24H') : (isZh ? '24H / 深夜營業' : 'Late / 24H')}</span>
              )}
              {poi.hasSeating && <span className="popup-spec-pill">☕ {isZh ? '內用座位' : 'Dine-In'}</span>}
              {poi.hasTakeaway && <span className="popup-spec-pill">🥡 {isZh ? '提供外帶' : 'Takeaway'}</span>}
              {poi.hasDelivery && <span className="popup-spec-pill">🛵 {isZh ? '外送服務' : 'Delivery'}</span>}
              {poi.hasOutdoor && <span className="popup-spec-pill">🌿 {isZh ? '露天座位' : 'Outdoor Patio'}</span>}
              {poi.isNonSmoking && <span className="popup-spec-pill">🚭 {isZh ? '全席禁菸' : 'Non-Smoking'}</span>}
              {poi.hasCardIc && <span className="popup-spec-pill">💳 {isZh ? '刷卡 / 交通系IC / QR' : 'Card / IC Pay'}</span>}
              {poi.hasWifi && <span className="popup-spec-pill">📶 Wi-Fi</span>}
              {poi.hasWheelchair && <span className="popup-spec-pill">♿ {isZh ? '無障礙' : 'Wheelchair'}</span>}
              {poi.hasVeg && <span className="popup-spec-pill">🥗 {isZh ? '素食選項' : 'Vegetarian'}</span>}
            </div>
            {(poi.hours || poi.phone) && (
              <div style={{ fontSize: 11.5, color: '#334155', marginTop: 8, lineHeight: 1.55 }}>
                {poi.hours && <div>🕐 {isZh ? '營業時間：' : 'Hours: '}{poi.hours}</div>}
                {poi.phone && (
                  <div>
                    📞 {isZh ? '訂位/電話：' : 'Tel: '}
                    <a href={`tel:${poi.phone}`} style={{ color: '#0b5cab', fontWeight: 700 }}>{poi.phone}</a>
                  </div>
                )}
              </div>
            )}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 9 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onStartJourneyToPoi?.(poi, 'dest')}>
                🧭 {isZh ? '乘換案內設為目的地' : 'Set as Destination'}
              </button>
              <a
                href={`https://tabelog.com/rstLst/?vs=1&sk=${encodeURIComponent(poi.zh)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
                style={{ textDecoration: 'none' }}
              >
                🍜 {isZh ? 'Tabelog 食べログ 評分' : 'Tabelog Reviews'}
              </a>
              {poi.website && (
                <a href={poi.website} target="_blank" rel="noopener noreferrer" className="btn btn-sm" style={{ textDecoration: 'none' }}>
                  <ExternalLink size={12} /> {isZh ? '官網' : 'Website'}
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
                🛒 {poi.subType}
              </span>
              {poi.brand && <span className="popup-spec-pill">{poi.brand}</span>}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {poi.isTaxFree && <span className="popup-spec-pill">🛂 {isZh ? '免稅 Tax-Free 對應' : 'Tax-Free'}</span>}
              {poi.hasDispensing && <span className="popup-spec-pill">💊 {isZh ? '調劑處方藥局' : 'Dispensing Pharmacy'}</span>}
              {poi.hasCardIc && <span className="popup-spec-pill">💳 {isZh ? '刷卡 / Suica / 電子支付' : 'Card / IC Pay'}</span>}
              {poi.hasParking && <span className="popup-spec-pill">🅿 {isZh ? '停車場' : 'Parking'}</span>}
              {poi.hasWheelchair && <span className="popup-spec-pill">♿ {isZh ? '無障礙通道' : 'Wheelchair'}</span>}
              {poi.isLateOr24h && <span className="popup-spec-pill">🌙 {isZh ? '深夜 / 24H 營業' : 'Late / 24H'}</span>}
              {poi.hasToilets && <span className="popup-spec-pill">🚻 {isZh ? '店內廁所 / 熟食' : 'Restroom / Deli'}</span>}
              {poi.hasWifi && <span className="popup-spec-pill">📶 Wi-Fi</span>}
            </div>
            {(poi.hours || poi.phone) && (
              <div style={{ fontSize: 11.5, color: '#334155', marginTop: 8, lineHeight: 1.55 }}>
                {poi.hours && <div>🕐 {isZh ? '營業時間：' : 'Hours: '}{poi.hours}</div>}
                {poi.phone && (
                  <div>
                    📞 {isZh ? '聯絡電話：' : 'Tel: '}
                    <a href={`tel:${poi.phone}`} style={{ color: '#0b5cab', fontWeight: 700 }}>{poi.phone}</a>
                  </div>
                )}
              </div>
            )}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 9 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onStartJourneyToPoi?.(poi, 'dest')}>
                🧭 {isZh ? '乘換案內設為目的地' : 'Set as Destination'}
              </button>
              {poi.website && (
                <a href={poi.website} target="_blank" rel="noopener noreferrer" className="btn btn-sm" style={{ textDecoration: 'none' }}>
                  <ExternalLink size={12} /> {isZh ? '官方網站' : 'Website'}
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
                {isZh ? '規劃前往此處車程' : 'Plan Journey'}
              </button>
            </div>
          </div>
        )}

        {/* Nearest Shinkansen & Airports */}
        {nearby.stations.length > 0 && (
          <div className="stat-card">
            <div className="stat-card-label">{isZh ? '最近新幹線車站與機場' : 'Nearest Shinkansen & Airports'}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 6 }}>
              {nearby.stations.map((s) => (
                <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.8 }}>
                  <span>
                    <TrainFront size={11} color="#0066cc" style={{ marginRight: 4, verticalAlign: 'middle' }} />
                    {s.zh}駅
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
                    {a.iata} {isZh ? a.zh : a.en}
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
