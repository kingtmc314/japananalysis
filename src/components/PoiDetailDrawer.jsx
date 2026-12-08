import { useMemo } from 'react';
import { ExternalLink, MapPin, Plane, TrainFront, X } from 'lucide-react';
import { PREF_BY_ID } from '../data/jpData';
import { ALL_JP_AIRPORTS } from '../data/jpPoisData';
import { SHINKANSEN_STATION_LIST } from '../data/shinkansenData';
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
  onSelectShinkansenStation,
  onStartJourneyToPoi,
  onClose,
}) {
  const isZh = lang === 'zh';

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

        {poi.category === 'all_railways' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
              <span style={{ background: poi.col || '#0b5cab', color: '#fff', fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 999 }}>
                {poi.catLabelZh || poi.c}
              </span>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>{poi.o}</span>
            </div>
            <div className="num" style={{ fontSize: 12, color: '#334155' }}>
              🚉 {poi.st || 0} {isZh ? '站' : 'stns'} · 📏 {poi.km || 0} km
            </div>
            <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
              {isZh ? 'OpenStreetMap (OSM) 高精度實測曲線軌道' : 'OpenStreetMap (OSM) High-Precision Curved Track Geometry'}
            </div>
          </div>
        )}

        {poi.category === 'all_rail_stations' && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a', marginBottom: 5 }}>
              {isZh ? `停靠路線 (${poi.lines?.length || 0} 條)` : `Serving Lines (${poi.lines?.length || 0})`}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {(poi.lines || []).map((ln, idx) => (
                <span key={idx} style={{ background: '#eff6ff', color: '#1d4ed8', fontSize: 11, fontWeight: 700, padding: '2px 7px', borderRadius: 6 }}>
                  {ln}
                </span>
              ))}
            </div>
            {poi.ops?.length > 0 && (
              <div style={{ fontSize: 11.2, color: '#475569', marginTop: 6 }}>
                🏢 {poi.ops.join(' · ')}
              </div>
            )}
          </div>
        )}

        {(poi.category === 'shinkansen_line' || poi.category === 'urban_rail') && (
          <div className="stat-card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <span style={{ background: poi.color || '#0066cc', color: '#fff', fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 999 }}>
                {poi.operator || (poi.category === 'shinkansen_line' ? '新幹線' : '都市鐵道')}
              </span>
              {poi.maxSpeedKmh && <span className="num" style={{ fontSize: 11.5, fontWeight: 700 }}>{poi.maxSpeedKmh} km/h</span>}
            </div>
            <div style={{ fontSize: 12, color: '#334155' }}>
              {poi.routeZh || poi.trains || poi.en}
            </div>
          </div>
        )}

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
