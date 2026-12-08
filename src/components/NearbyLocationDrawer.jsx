import { useMemo } from 'react';
import { Activity, Hospital, LocateFixed, Plane, TrainFront, X } from 'lucide-react';
import { JP_MAJOR_CITIES } from '../data/jpData';
import { ALL_JP_AIRPORTS, ALL_JP_ATTRACTIONS, ALL_JP_ONSEN_SKI, JP_DISASTER_HOSPITALS } from '../data/jpPoisData';
import { SHINKANSEN_STATION_LIST } from '../data/shinkansenData';
import { getShindoMeta, haversineKm } from '../utils/metrics';

const SIMULATE_CITIES = [
  JP_MAJOR_CITIES[0], // Tokyo
  JP_MAJOR_CITIES[5], // Osaka
  JP_MAJOR_CITIES[6], // Kyoto
  JP_MAJOR_CITIES[13], // Sapporo
  JP_MAJOR_CITIES[22], // Fukuoka
  JP_MAJOR_CITIES[26], // Naha
  JP_MAJOR_CITIES[10], // Kanazawa
  JP_MAJOR_CITIES[16], // Sendai
].filter(Boolean);

export default function NearbyLocationDrawer({
  lang,
  userLocation,
  liveData,
  onSimulateLocation,
  onSelectShinkansenStation,
  onFocusPoi,
  onClose,
}) {
  const isZh = lang === 'zh';

  const nearby = useMemo(() => {
    if (!userLocation) return null;
    const pt = [userLocation.lat, userLocation.lng];
    const sortByDist = (arr) =>
      arr
        .map((it) => ({ ...it, distKm: haversineKm(pt, [it.lat, it.lng]) }))
        .sort((a, b) => a.distKm - b.distKm);

    return {
      stations: sortByDist(SHINKANSEN_STATION_LIST).slice(0, 3),
      airports: sortByDist(ALL_JP_AIRPORTS).slice(0, 2),
      hospitals: sortByDist(JP_DISASTER_HOSPITALS).slice(0, 2),
      quakes: sortByDist(liveData?.quakes || []).slice(0, 3),
      attractions: sortByDist(ALL_JP_ATTRACTIONS).slice(0, 4),
      onsen: sortByDist(ALL_JP_ONSEN_SKI).slice(0, 3),
    };
  }, [userLocation, liveData]);

  return (
    <aside className="inspector" aria-label="My Location & Nearby Japan Facilities">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#0b5cab', fontWeight: 700 }}>
            <LocateFixed size={13} />
            {isZh ? '實時定位 / 模擬日本城市周邊偵測' : 'Live GPS / Simulated JP City Nearby'}
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
            <X size={14} />
          </button>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16 }}>
          {userLocation
            ? userLocation.label || (isZh ? '目前 GPS 座標' : 'Current Location')
            : isZh
            ? '選擇模擬城市或授權定位'
            : 'Pick a City or Enable GPS'}
        </h2>
        {userLocation && (
          <div className="inspector-subtitle num">
            {userLocation.lat.toFixed(4)}, {userLocation.lng.toFixed(4)}
            {userLocation.simulated ? (isZh ? ' · 模擬位置' : ' · Simulated') : ' · GPS'}
          </div>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 8 }}>
          {SIMULATE_CITIES.map((c) => (
            <button
              key={c.id}
              type="button"
              className="pill-btn"
              style={{ fontSize: 10.5, padding: '2px 7px' }}
              onClick={() => onSimulateLocation({ lat: c.lat, lng: c.lng, label: isZh ? c.zh : c.en })}
            >
              📍 {isZh ? c.zh.replace('東京・', '').replace('大阪・', '').replace('沖繩・', '').replace('福岡・', '').replace('京都・', '').replace('札幌・', '') : c.en}
            </button>
          ))}
        </div>
      </div>

      <div className="inspector-body">
        {!nearby ? (
          <div className="stat-card" style={{ fontSize: 12, textAlign: 'center', color: '#64748b' }}>
            {isZh ? '點擊上方日本城市按鈕立即檢視周邊新幹線、防災醫院、地震與景點距離' : 'Tap any city above to inspect nearby transit, hospitals, quakes & sights'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="stat-card">
              <div className="stat-card-label">{isZh ? '最近新幹線車站 & 機場' : 'Nearest Shinkansen & Airports'}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 5 }}>
                {nearby.stations.map((s) => (
                  <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span><TrainFront size={11} color="#0066cc" style={{ marginRight: 4 }} />{s.zh}駅</span>
                    <button type="button" className="btn btn-sm" style={{ padding: '1px 6px', fontSize: 10.5 }} onClick={() => onSelectShinkansenStation(s.id)}>
                      {s.distKm.toFixed(1)} km
                    </button>
                  </div>
                ))}
                {nearby.airports.map((a) => (
                  <div key={a.icao} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span><Plane size={11} color="#0369a1" style={{ marginRight: 4 }} />{a.iata} {isZh ? a.zh : a.en}</span>
                    <button type="button" className="btn btn-sm" style={{ padding: '1px 6px', fontSize: 10.5 }} onClick={() => onFocusPoi({ ...a, category: 'airports' }, 'airports')}>
                      {a.distKm.toFixed(1)} km
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-card-label">{isZh ? '最近基幹災害據點醫院' : 'Nearest Disaster Hospitals'}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 5 }}>
                {nearby.hospitals.map((h) => (
                  <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span><Hospital size={11} color="#b91c1c" style={{ marginRight: 4 }} />{isZh ? h.zh : h.en}</span>
                    <button type="button" className="btn btn-sm" style={{ padding: '1px 6px', fontSize: 10.5 }} onClick={() => onFocusPoi({ ...h, category: 'hospitals' }, 'hospitals')}>
                      {h.distKm.toFixed(1)} km
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {nearby.quakes.length > 0 && (
              <div className="stat-card">
                <div className="stat-card-label">{isZh ? '距離最近近期地震震央' : 'Nearest Recent Earthquakes'}</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 5 }}>
                  {nearby.quakes.map((q) => (
                    <div key={q.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.8 }}>
                      <span><Activity size={11} color="#dc2626" style={{ marginRight: 4 }} />{q.hypocenter} ({getShindoMeta(q.maxScale).zh})</span>
                      <span className="num" style={{ color: '#64748b' }}>{Math.round(q.distKm)} km</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="stat-card">
              <div className="stat-card-label">{isZh ? '周邊名勝・溫泉滑雪勝地' : 'Nearby Sights & Onsen/Ski'}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 5 }}>
                {[...nearby.attractions, ...nearby.onsen].slice(0, 6).map((x) => (
                  <div key={x.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.8 }}>
                    <span>{isZh ? x.zh : x.en}</span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '1px 6px', fontSize: 10.5 }}
                      onClick={() => onFocusPoi({ ...x, category: x.cat === 'onsen' || x.cat === 'ski' ? 'onsen_ski' : 'attractions' }, x.cat === 'onsen' || x.cat === 'ski' ? 'onsen_ski' : 'attractions')}
                    >
                      {x.distKm.toFixed(1)} km
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
