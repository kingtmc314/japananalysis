import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Clock, Compass, MapPin, Plane, TrainFront, X } from 'lucide-react';
import { PREF_BY_ID } from '../data/jpData';
import { JP_AIRPORTS, JP_ATTRACTIONS } from '../data/jpPoisData';
import { SHINKANSEN_LINE_BY_CODE, SHINKANSEN_STATIONS } from '../data/shinkansenData';
import { buildStationTimetable, getRailLineProfile } from '../utils/jpRailTimetable';
import { haversineKm } from '../utils/metrics';

export default function ShinkansenDrawer({
  lang,
  stationId,
  cityLive,
  onSelectStation,
  onStartJourneyFromStation,
  onFocusPoi,
  onClose,
}) {
  const isZh = lang === 'zh';
  const station = SHINKANSEN_STATIONS[stationId];
  const [nowTs, setNowTs] = useState(() => Date.now());
  const [lineSel, setLineSel] = useState({ stationId, code: null });
  const [dirSel, setDirSel] = useState({ stationId, dirId: null });
  const selectedLineCode = lineSel.stationId === stationId ? lineSel.code : null;
  const selectedDirId = dirSel.stationId === stationId ? dirSel.dirId : null;

  useEffect(() => {
    const id = setInterval(() => setNowTs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const matchingAlerts = useMemo(() => {
    if (!station) return [];
    const alerts = cityLive?.railAlerts || [];
    const lineKeywords = station.lines.map((c) => SHINKANSEN_LINE_BY_CODE[c]?.ja || '');
    return alerts.filter((a) => lineKeywords.some((kw) => kw && a.line.includes(kw.replace('新幹線', ''))));
  }, [station, cityLive]);

  const timetable = useMemo(() => {
    if (!station) return null;
    return buildStationTimetable({
      stationName: station.zh,
      shinkansenCodes: station.lines || [],
      railAlerts: cityLive?.railAlerts || [],
      nowDate: new Date(nowTs),
      limitPerDir: 6,
    });
  }, [station, cityLive, nowTs]);

  const nearbyHubs = useMemo(() => {
    if (!station) return { attractions: [], airports: [] };
    const attractions = JP_ATTRACTIONS.map((a) => ({
      ...a,
      distKm: haversineKm([station.lat, station.lng], [a.lat, a.lng]),
    }))
      .sort((a, b) => a.distKm - b.distKm)
      .slice(0, 4);
    const airports = JP_AIRPORTS.map((ap) => ({
      ...ap,
      distKm: haversineKm([station.lat, station.lng], [ap.lat, ap.lng]),
    }))
      .sort((a, b) => a.distKm - b.distKm)
      .slice(0, 2);
    return { attractions, airports };
  }, [station]);

  if (!station) return null;
  const pref = PREF_BY_ID[station.prefId];
  const ttLines = timetable?.lines || [];
  const activeTtLine = ttLines.find((l) => l.code === selectedLineCode) || ttLines[0] || null;
  const activeDir =
    activeTtLine?.directions?.find((d) => d.dirId === selectedDirId) ||
    activeTtLine?.directions?.[0] ||
    null;
  const activeProfile =
    activeTtLine?.profile || getRailLineProfile(SHINKANSEN_LINE_BY_CODE[station.lines[0]], 'shinkansen_line');

  return (
    <aside className="inspector" aria-label="Shinkansen Station Live Hub">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#0066cc', fontWeight: 700 }}>
            <TrainFront size={13} />
            {isZh ? '新幹線車站詳情與時刻表' : 'Shinkansen Station & Timetable'}
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
            <X size={14} />
          </button>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 17 }}>
          🚄 {station.zh}駅 <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-muted)' }}>{station.en}</span>
        </h2>
        <div className="inspector-subtitle">
          {pref ? (isZh ? `${pref.name_zh} · ${pref.name_ja}` : pref.name_en) : ''}
          {station.major ? (isZh ? ' · 主要新幹線大站' : ' · Major Shinkansen Hub') : ''}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 8 }}>
          {station.lines.map((code) => {
            const line = SHINKANSEN_LINE_BY_CODE[code];
            if (!line) return null;
            return (
              <span
                key={code}
                style={{
                  background: line.color,
                  color: '#fff',
                  fontSize: 10.5,
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: 999,
                }}
              >
                {isZh ? line.zh : line.en}
              </span>
            );
          })}
        </div>
      </div>

      <div className="inspector-body">
        {/* Live Rail Operation Status */}
        <div className="stat-card" style={{ marginBottom: 10 }}>
          <div className="stat-card-label">{isZh ? 'Yahoo! 路線情報實時狀態' : 'Live Operation Status'}</div>
          {matchingAlerts.length === 0 ? (
            <div style={{ fontSize: 12.5, fontWeight: 700, color: '#15803d', marginTop: 4 }}>
              ✅ {isZh ? '對應新幹線與區域幹線目前無延誤回報' : 'No active disruptions reported on served lines'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
              {matchingAlerts.map((a) => (
                <div key={a.id} style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 6, padding: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11.5, fontWeight: 700, color: '#dc2626' }}>
                    <AlertTriangle size={12} /> {a.line} · {a.status}
                  </div>
                  {a.detail && <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>{a.detail}</div>}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Live JST Departure Timetable Board */}
        {timetable && activeTtLine && (
          <div className="tt-card">
            <div className="tt-header">
              <div className="stat-card-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Clock size={12} color="#0b5cab" />
                <span>{isZh ? '即時發車時刻表' : 'Live Departure Board'}</span>
              </div>
              <span className="tt-clock-pill num">
                JST {timetable.jst.timeStr} · {isZh ? timetable.jst.dayLabelZh : timetable.jst.dayLabelEn}
              </span>
            </div>

            {ttLines.length > 1 && (
              <div className="tt-line-tabs">
                {ttLines.map((ln) => {
                  const active = ln.code === activeTtLine.code;
                  return (
                    <button
                      key={ln.code}
                      type="button"
                      className={`tt-tab-btn ${active ? 'active' : ''}`}
                      style={active ? { background: ln.color, borderColor: ln.color } : undefined}
                      onClick={() => {
                        setLineSel({ stationId, code: ln.code });
                        setDirSel({ stationId, dirId: null });
                      }}
                    >
                      {ln.lineName.replace('新幹線', '')}
                    </button>
                  );
                })}
              </div>
            )}

            {activeTtLine.directions?.length > 0 && (
              <div className="tt-dir-tabs">
                {activeTtLine.directions.map((dir) => {
                  const active = dir.dirId === activeDir?.dirId;
                  return (
                    <button
                      key={dir.dirId}
                      type="button"
                      className={`tt-tab-btn ${active ? 'active' : ''}`}
                      onClick={() => setDirSel({ stationId, dirId: dir.dirId })}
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
                  const isSusp = activeTtLine.alertStatus === 'suspended';
                  const isDel = activeTtLine.alertStatus === 'delayed';
                  const etaLabel = dep.isNextDay
                    ? isZh
                      ? '明首班'
                      : 'Next day'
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

            {/* Essential Operational Info Grid */}
            <div className="rail-spec-grid">
              <div className="rail-spec-item">
                <div className="rail-spec-lbl">{isZh ? '營運業者' : 'Operator'}</div>
                <div className="rail-spec-val">{activeTtLine.operator}</div>
              </div>
              <div className="rail-spec-item">
                <div className="rail-spec-lbl">{isZh ? '平均班距 · 時速' : 'Headway · Max'}</div>
                <div className="rail-spec-val num">
                  {isZh ? activeProfile.headwayLabelZh : activeProfile.headwayLabelEn} · {activeProfile.maxSpeedKmh}km/h
                </div>
              </div>
              <div className="rail-spec-item">
                <div className="rail-spec-lbl">{isZh ? '首末班時間' : 'Service Hours'}</div>
                <div className="rail-spec-val num">{activeProfile.firstTrain} – {activeProfile.lastTrain}</div>
              </div>
              <div className="rail-spec-item">
                <div className="rail-spec-lbl">{isZh ? '主要車種' : 'Train Types'}</div>
                <div className="rail-spec-val">{(activeProfile.services || []).map((s) => s.short).join('・')}</div>
              </div>
            </div>
            <div style={{ fontSize: 10.8, color: 'var(--text-secondary)', marginTop: 7, lineHeight: 1.45 }}>
              <div><strong>{isZh ? '🎫 票證：' : '🎫 Tickets: '}</strong>{activeProfile.icCardZh}</div>
              <div><strong>{isZh ? '🚄 周遊券：' : '🚄 Pass: '}</strong>{activeProfile.jrPassZh}</div>
            </div>
          </div>
        )}

        {/* Transfers & Operators */}
        <div className="stat-card" style={{ marginBottom: 10 }}>
          <div className="stat-card-label">{isZh ? '轉乘鐵道・機場接駁' : 'Transfers & Rail Connections'}</div>
          <div style={{ fontSize: 12.2, color: '#0f172a', fontWeight: 600, marginTop: 3 }}>
            {station.xfer || (isZh ? '可轉乘 JR 在來線及市區巴士' : 'JR local lines & regional bus connections')}
          </div>
          <div style={{ marginTop: 8, display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onStartJourneyFromStation?.(station)}
            >
              <Compass size={12} /> {isZh ? '從此站規劃全國車程' : 'Plan Journey from Here'}
            </button>
          </div>
        </div>

        {/* Neighboring Stations along lines */}
        <div className="stat-card" style={{ marginBottom: 10 }}>
          <div className="stat-card-label">{isZh ? '同線前後車站快速跳轉' : 'Adjacent Shinkansen Stations'}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
            {station.lines.map((code) => {
              const line = SHINKANSEN_LINE_BY_CODE[code];
              if (!line) return null;
              const idx = line.stationIds.indexOf(station.id);
              const prevSt = idx > 0 ? SHINKANSEN_STATIONS[line.stationIds[idx - 1]] : null;
              const nextSt = idx < line.stationIds.length - 1 ? SHINKANSEN_STATIONS[line.stationIds[idx + 1]] : null;
              return (
                <div key={code} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, fontSize: 11.5 }}>
                  <span style={{ color: line.color, fontWeight: 700 }}>{line.zh.replace('新幹線', '')}</span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {prevSt && (
                      <button type="button" className="pill-btn" style={{ fontSize: 10.5 }} onClick={() => onSelectStation(prevSt.id)}>
                        ‹ {prevSt.zh}
                      </button>
                    )}
                    {nextSt && (
                      <button type="button" className="pill-btn" style={{ fontSize: 10.5 }} onClick={() => onSelectStation(nextSt.id)}>
                        {nextSt.zh} ›
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Nearby Airports & Sights */}
        <div className="stat-card">
          <div className="stat-card-label">{isZh ? '鄰近機場與熱門景點' : 'Nearby Airports & Landmarks'}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
            {nearbyHubs.airports.map((ap) => (
              <div key={ap.icao} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.8 }}>
                <span>
                  <Plane size={11} color="#0369a1" style={{ marginRight: 4, verticalAlign: 'middle' }} />
                  {ap.iata} {isZh ? ap.zh : ap.en}
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ padding: '1px 6px', fontSize: 10.5 }}
                  onClick={() => onFocusPoi({ ...ap, category: 'airports' }, 'airports')}
                >
                  {Math.round(ap.distKm)} km
                </button>
              </div>
            ))}
            {nearbyHubs.attractions.map((att) => (
              <div key={att.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.8 }}>
                <span>
                  <MapPin size={11} color="#2563eb" style={{ marginRight: 4, verticalAlign: 'middle' }} />
                  {isZh ? att.zh : att.en}
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ padding: '1px 6px', fontSize: 10.5 }}
                  onClick={() => onFocusPoi({ ...att, category: 'attractions' }, 'attractions')}
                >
                  {att.distKm.toFixed(1)} km
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
