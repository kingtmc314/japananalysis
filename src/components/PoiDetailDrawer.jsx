import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Clock, ExternalLink, MapPin, Plane, TrainFront, X } from 'lucide-react';
import { PREF_BY_ID } from '../data/jpData';
import { ALL_JP_AIRPORTS } from '../data/jpPoisData';
import { SHINKANSEN_STATIONS, SHINKANSEN_STATION_LIST } from '../data/shinkansenData';
import {
  buildLineDirectionLabels,
  buildStationTimetable,
  getOrderedStationsForLine,
  getRailLineProfile,
  matchRailAlertsForLine,
} from '../utils/jpRailTimetable';
import { formatJpy, getShindoMeta, getVolcanoLevelStyle, haversineKm } from '../utils/metrics';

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
  all_rail_stations: { zh: '日本鐵路車站 (OSM 實測點)', en: 'Japan Rail Station (OSM)', color: '#0f766e' },
  limited_express: { zh: 'JR 特急・觀光列車走廊', en: 'JR Limited Express', color: '#7c3aed' },
  expressways: { zh: '高速道路 / 大橋 / 隧道', en: 'Expressway / Crossing', color: '#0d9488' },
  sa_pa: { zh: '高速公路服務區 SA / PA', en: 'Expressway SA / PA', color: '#0f766e' },
  airports: { zh: '日本空港 & METAR 氣象', en: 'Airport & METAR', color: '#0369a1' },
  ferries: { zh: '渡輪航線', en: 'Maritime Ferry', color: '#0284c7' },
  cruise_ports: { zh: '國際郵輪與出入境港', en: 'Cruise & Maritime Port', color: '#1d4ed8' },
  ev_energy: { zh: 'EV 快充與加油油價樞紐', en: 'EV & Fuel Benchmark', color: '#10b981' },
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
};

export default function PoiDetailDrawer({
  lang,
  poi,
  cityLive,
  allRailwaysData,
  allStationsData,
  onFocusRailLine,
  onSelectRailStation,
  onSelectShinkansenStation,
  onStartJourneyToPoi,
  onClose,
}) {
  const isZh = lang === 'zh';
  const [nowTs, setNowTs] = useState(() => Date.now());
  const poiKey = `${poi?.category || ''}_${poi?.id || ''}_${poi?.n || poi?.zh || poi?.code || ''}`;
  const [lineSel, setLineSel] = useState({ poiKey, lineName: null });
  const [dirSel, setDirSel] = useState({ poiKey, dirId: null });
  const selectedLineName = lineSel.poiKey === poiKey ? lineSel.lineName : null;
  const selectedDirId = dirSel.poiKey === poiKey ? dirSel.dirId : null;

  const isRailLinePoi = Boolean(
    poi && ['all_railways', 'shinkansen_line', 'urban_rail', 'limited_express'].includes(poi.category)
  );
  const isRailStationPoi = Boolean(poi && poi.category === 'all_rail_stations');

  useEffect(() => {
    if (!isRailLinePoi && !isRailStationPoi) return undefined;
    const id = setInterval(() => setNowTs(Date.now()), 30000);
    return () => clearInterval(id);
  }, [isRailLinePoi, isRailStationPoi]);

  const railInfo = useMemo(() => {
    if (!poi || (!isRailLinePoi && !isRailStationPoi)) return null;
    const alerts = cityLive?.railAlerts || [];
    const nowDate = new Date(nowTs);

    if (isRailStationPoi) {
      const cleanName = String(poi.zh || poi.name || '').replace(/駅$/, '').trim();
      const tt = buildStationTimetable({
        stationName: cleanName,
        lineNames: poi.lines || [],
        operators: poi.ops || [],
        allRailwaysData,
        allStationsData,
        railAlerts: alerts,
        nowDate,
        limitPerDir: 6,
      });
      return { mode: 'station', cleanName, tt };
    }

    // Line POI
    const lineName = poi.n || poi.zh || '';
    const profile = getRailLineProfile(poi, poi.category);
    const matchedOsmLine =
      poi.category === 'all_railways'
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

    const dirLabels = buildLineDirectionLabels({
      lineName: matchedOsmLine?.n || lineName,
      routeZh: poi.routeZh || profile.routeZh,
      orderedStations,
    });
    const lineAlerts = matchRailAlertsForLine(lineName, alerts);

    // Representative station timetable along this line (major midpoint or start station)
    const repStation =
      orderedStations[Math.floor(orderedStations.length / 2)] ||
      orderedStations[0] ||
      null;
    const repTt =
      poi.category === 'shinkansen_line'
        ? buildStationTimetable({
            stationName: repStation?.name || '東京',
            shinkansenCodes: poi.code ? [poi.code] : ['TOKAIDO'],
            railAlerts: alerts,
            nowDate,
            limitPerDir: 4,
          })
        : buildStationTimetable({
            stationName: repStation?.name || dirLabels.dirB || lineName,
            lineNames: [matchedOsmLine?.n || lineName],
            operators: [matchedOsmLine?.o || profile.operator],
            allRailwaysData,
            allStationsData,
            railAlerts: alerts,
            nowDate,
            limitPerDir: 4,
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

      <div className="inspector-body">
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
                <div className="tt-card">
                  <div className="tt-header">
                    <div className="stat-card-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Clock size={12} color="#0b5cab" />
                      <span>
                        {isZh
                          ? `代表站時刻 (${repStation?.name || railInfo.lineName})`
                          : `Departures (${repStation?.name || railInfo.lineName})`}
                      </span>
                    </div>
                    <span className="tt-clock-pill num">
                      JST {repTt.jst.timeStr} · {isZh ? repTt.jst.dayLabelZh : repTt.jst.dayLabelEn}
                    </span>
                  </div>

                  {activeLine.directions?.length > 0 && (
                    <div className="tt-dir-tabs">
                      {activeLine.directions.map((dir) => {
                        const active = dir.dirId === activeDir?.dirId;
                        return (
                          <button
                            key={dir.dirId}
                            type="button"
                            className={`tt-tab-btn ${active ? 'active' : ''}`}
                            onClick={() => setDirSel({ poiKey, dirId: dir.dirId })}
                          >
                            {isZh ? dir.labelZh : dir.labelEn}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="tt-list">
                    {activeDir.departures.map((dep, idx) => (
                      <div key={`${dep.timeStr}_${idx}`} className="tt-row">
                        <span className="tt-time num">{dep.timeStr}</span>
                        <span className="tt-svc" style={{ background: dep.serviceColor }}>{dep.service}</span>
                        <span className="tt-dest">{dep.destination}{isZh ? '行' : ''}</span>
                        <div className="tt-right">
                          <span className="tt-plat num">{dep.platform}</span>
                          <span className="tt-eta num">
                            {dep.isNextDay
                              ? isZh
                                ? '明首班'
                                : 'Next'
                              : dep.waitMin <= 1
                              ? isZh
                                ? '即將進站'
                                : 'Due'
                              : isZh
                              ? `${dep.waitMin}分後`
                              : `${dep.waitMin}m`}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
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
                          <span style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>{st.name}駅</span>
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
          const activeLine = ttLines.find((l) => l.lineName === selectedLineName) || ttLines[0] || null;
          const activeDir =
            activeLine?.directions?.find((d) => d.dirId === selectedDirId) ||
            activeLine?.directions?.[0] ||
            null;
          const allLinesList = poi.allLines?.length ? poi.allLines : poi.lines || [];
          const ord = activeLine?.orderedStations || [];
          const curIdx = ord.findIndex((s) => s.name === railInfo.cleanName);
          const prevSt = curIdx > 0 ? ord[curIdx - 1] : null;
          const nextSt = curIdx >= 0 && curIdx < ord.length - 1 ? ord[curIdx + 1] : null;

          return (
            <>
              <div className="stat-card" style={{ marginBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 5 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>
                    {isZh ? `停靠與轉乘路線 (${allLinesList.length} 條)` : `Serving Lines (${allLinesList.length})`}
                  </div>
                  {activeLine && (
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 800,
                        padding: '1px 7px',
                        borderRadius: 999,
                        background: activeLine.alertStatus === 'on_time' ? '#ecfdf5' : '#fef2f2',
                        color: activeLine.alertStatus === 'on_time' ? '#059669' : '#dc2626',
                        border: `1px solid ${activeLine.alertStatus === 'on_time' ? '#a7f3d0' : '#fecaca'}`,
                      }}
                    >
                      {activeLine.alertStatus === 'on_time'
                        ? isZh
                          ? '● 正常運行'
                          : '● Normal'
                        : activeLine.alerts?.[0]?.status || (isZh ? '● 延誤影響' : '● Delayed')}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {allLinesList.map((ln, idx) => {
                    const matched = allRailwaysData?.lines?.find((x) => x.n === ln);
                    const isFocused = activeLine?.lineName === ln;
                    return (
                      <button
                        key={idx}
                        type="button"
                        className="pill-btn"
                        style={{
                          fontSize: 11,
                          padding: '2px 8px',
                          background: isFocused ? matched?.col || '#0b5cab' : '#eff6ff',
                          color: isFocused ? '#ffffff' : '#1d4ed8',
                          borderColor: isFocused ? matched?.col || '#0b5cab' : '#bfdbfe',
                          fontWeight: 700,
                        }}
                        onClick={() => {
                          if (ttLines.some((t) => t.lineName === ln)) {
                            setLineSel({ poiKey, lineName: ln });
                            setDirSel({ poiKey, dirId: null });
                          } else if (matched) {
                            onFocusRailLine?.(matched);
                          }
                        }}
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

                {activeLine?.lineObj?.s?.length > 0 && (
                  <div style={{ marginTop: 7 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onFocusRailLine?.(activeLine.lineObj)}
                    >
                      🚆 {isZh ? `在地圖高亮顯示「${activeLine.lineName}」全線` : `Highlight ${activeLine.lineName}`}
                    </button>
                  </div>
                )}
              </div>

              {tt && activeLine && (
                <div className="tt-card">
                  <div className="tt-header">
                    <div className="stat-card-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Clock size={12} color="#0b5cab" />
                      <span>{isZh ? '即時發車時刻表' : 'Live Departure Board'}</span>
                    </div>
                    <span className="tt-clock-pill num">
                      JST {tt.jst.timeStr} · {isZh ? tt.jst.dayLabelZh : tt.jst.dayLabelEn}
                    </span>
                  </div>

                  {ttLines.length > 1 && (
                    <div className="tt-line-tabs">
                      {ttLines.map((ln) => {
                        const active = ln.lineName === activeLine.lineName;
                        return (
                          <button
                            key={ln.lineName}
                            type="button"
                            className={`tt-tab-btn ${active ? 'active' : ''}`}
                            style={active ? { background: ln.color, borderColor: ln.color } : undefined}
                            onClick={() => {
                              setLineSel({ poiKey, lineName: ln.lineName });
                              setDirSel({ poiKey, dirId: null });
                            }}
                          >
                            {ln.lineName}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {activeLine.directions?.length > 0 && (
                    <div className="tt-dir-tabs">
                      {activeLine.directions.map((dir) => {
                        const active = dir.dirId === activeDir?.dirId;
                        return (
                          <button
                            key={dir.dirId}
                            type="button"
                            className={`tt-tab-btn ${active ? 'active' : ''}`}
                            onClick={() => setDirSel({ poiKey, dirId: dir.dirId })}
                          >
                            {isZh ? `${dir.labelZh} (${dir.platform}番線)` : `${dir.labelEn} (P${dir.platform})`}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {activeDir && (
                    <div className="tt-list">
                      {activeDir.departures.map((dep, idx) => {
                        const isSusp = activeLine.alertStatus === 'suspended';
                        const isDel = activeLine.alertStatus === 'delayed';
                        const etaLabel = dep.isNextDay
                          ? isZh
                            ? '明首班'
                            : 'Next'
                          : isSusp
                          ? isZh
                            ? '停駛注意'
                            : 'Check'
                          : isDel
                          ? isZh
                            ? '可能延誤'
                            : 'Delayed'
                          : dep.waitMin <= 1
                          ? isZh
                            ? '即將進站'
                            : 'Due'
                          : isZh
                          ? `${dep.waitMin}分後`
                          : `${dep.waitMin}m`;
                        return (
                          <div key={`${dep.timeStr}_${idx}`} className="tt-row">
                            <span className="tt-time num">{dep.timeStr}</span>
                            <span className="tt-svc" style={{ background: dep.serviceColor }}>{dep.service}</span>
                            <span className="tt-dest">{dep.destination}{isZh ? '行' : ''}</span>
                            <div className="tt-right">
                              <span className="tt-plat num">{dep.platform}</span>
                              <span className={`tt-eta num ${(isSusp || isDel) && !dep.isNextDay ? 'delayed' : ''}`}>
                                {etaLabel}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {activeLine.profile && (
                    <>
                      <div className="rail-spec-grid">
                        <div className="rail-spec-item">
                          <div className="rail-spec-lbl">{isZh ? '路線全線終點' : 'Corridor'}</div>
                          <div className="rail-spec-val">{activeLine.terminiZh || activeLine.lineName}</div>
                        </div>
                        <div className="rail-spec-item">
                          <div className="rail-spec-lbl">{isZh ? '首末班 · 班距' : 'Hours · Headway'}</div>
                          <div className="rail-spec-val num">
                            {activeLine.profile.firstTrain}–{activeLine.profile.lastTrain} · {isZh ? activeLine.profile.headwayLabelZh : activeLine.profile.headwayLabelEn}
                          </div>
                        </div>
                      </div>
                      <div style={{ fontSize: 10.8, color: 'var(--text-secondary)', marginTop: 6, lineHeight: 1.45 }}>
                        <div><strong>{isZh ? '🎫 票證：' : '🎫 Tickets: '}</strong>{activeLine.profile.icCardZh}</div>
                        <div><strong>{isZh ? '🚄 周遊券：' : '🚄 Pass: '}</strong>{activeLine.profile.jrPassZh}</div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {(prevSt || nextSt) && (
                <div className="stat-card" style={{ marginBottom: 10 }}>
                  <div className="stat-card-label">
                    {isZh ? `${activeLine?.lineName || ''} 相鄰車站跳轉` : 'Adjacent Stations'}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, marginTop: 6 }}>
                    {prevSt ? (
                      <button
                        type="button"
                        className="pill-btn"
                        onClick={() => onSelectRailStation?.(prevSt, true)}
                      >
                        ‹ {prevSt.name}駅
                      </button>
                    ) : <span />}
                    {nextSt && (
                      <button
                        type="button"
                        className="pill-btn"
                        onClick={() => onSelectRailStation?.(nextSt, true)}
                      >
                        {nextSt.name}駅 ›
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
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
