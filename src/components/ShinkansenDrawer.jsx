import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Compass, MapPin, Plane, TrainFront, X } from 'lucide-react';
import { PREF_BY_ID } from '../data/jpData';
import { JP_AIRPORTS, JP_ATTRACTIONS } from '../data/jpPoisData';
import { SHINKANSEN_LINE_BY_CODE, SHINKANSEN_STATIONS } from '../data/shinkansenData';
import { buildStationTimetable, getContrastTextColor, getRailLineProfile } from '../utils/jpRailTimetable';
import { haversineKm } from '../utils/metrics';
import TrainTimetableBoard, { LineRouteDiagram } from './TrainTimetableBoard';

export default function ShinkansenDrawer({
  lang,
  stationId,
  cityLive,
  allRailwaysData,
  allStationsData,
  loadingAllRail = false,
  onSelectStation,
  onSelectRailStation,
  onFocusRailLine,
  onStartJourneyFromStation,
  onFocusPoi,
  onHighlightTrainRoute,
  onClose,
}) {
  const isZh = lang === 'zh';
  const station = SHINKANSEN_STATIONS[stationId];
  const [nowTs, setNowTs] = useState(() => Date.now());
  const [lineSel, setLineSel] = useState({ stationId, key: null });
  const [dirSel, setDirSel] = useState({ stationId, dirId: null });
  const [diagSel, setDiagSel] = useState({ stationId, key: null });

  useEffect(() => {
    const id = setInterval(() => setNowTs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const timetable = useMemo(() => {
    if (!station) return null;
    return buildStationTimetable({
      stationName: station.zh,
      stationId: station.id,
      lat: station.lat,
      lng: station.lng,
      shinkansenCodes: station.lines || [],
      allRailwaysData,
      allStationsData,
      railAlerts: cityLive?.railAlerts || [],
      nowDate: new Date(nowTs),
      limitPerDir: 6,
      includeTransfers: true,
    });
  }, [station, allRailwaysData, allStationsData, cityLive, nowTs]);

  const ttLines = timetable?.lines || [];
  const defaultLineKey = ttLines.length >= 2 ? '__ALL__' : ttLines[0]?.code || ttLines[0]?.lineName || null;
  const selectedLineKey = lineSel.stationId === stationId && lineSel.key ? lineSel.key : defaultLineKey;
  const isAllSelected = selectedLineKey === '__ALL__' && ttLines.length >= 2;

  const activeTtLine = isAllSelected
    ? null
    : ttLines.find((l) => (l.code || l.lineName) === selectedLineKey) || ttLines[0] || null;
  const selectedDirId = dirSel.stationId === stationId ? dirSel.dirId : null;
  const activeDir =
    activeTtLine?.directions?.find((d) => d.dirId === selectedDirId) ||
    activeTtLine?.directions?.[0] ||
    null;

  const diagKey = diagSel.stationId === stationId ? diagSel.key : null;
  const diagramLine =
    activeTtLine ||
    ttLines.find((l) => (l.code || l.lineName) === diagKey) ||
    ttLines[0] ||
    null;
  const activeSpecLine = activeTtLine || diagramLine || null;
  const activeProfile =
    activeSpecLine?.profile || getRailLineProfile(SHINKANSEN_LINE_BY_CODE[station?.lines?.[0]], 'shinkansen_line');

  const matchingAlerts = useMemo(() => {
    if (!station) return [];
    const alerts = cityLive?.railAlerts || [];
    const keywords = new Set();
    (station.lines || []).forEach((c) => {
      const ja = SHINKANSEN_LINE_BY_CODE[c]?.ja;
      if (ja) keywords.add(ja.replace('新幹線', ''));
    });
    (timetable?.lines || []).forEach((ln) => {
      if (ln.lineName) keywords.add(ln.lineName.replace(/\s*\(.*?\)/g, '').replace('新幹線', ''));
    });
    const kwList = [...keywords].filter((k) => k.length >= 2);
    return alerts.filter((a) => kwList.some((kw) => a.line?.includes(kw)));
  }, [station, timetable, cityLive]);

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

  const handleJumpToStop = (stop) => {
    if (!stop || stop.isVirtualHub) return;
    if (stop.id && SHINKANSEN_STATIONS[stop.id]) {
      onSelectStation?.(stop.id);
      return;
    }
    if (stop.id && onSelectRailStation) {
      onSelectRailStation(stop, true);
    }
  };

  return (
    <aside className="inspector" aria-label="Shinkansen Station Live Hub">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#0066cc', fontWeight: 700 }}>
            <TrainFront size={13} />
            {ttLines.length >= 2
              ? isZh
                ? '新幹線・鐵路共同轉乘總覽'
                : 'Shinkansen & Transfer Hub'
              : isZh
              ? '新幹線車站詳情與時刻表'
              : 'Shinkansen Station & Timetable'}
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
          {station.major ? (isZh ? ' · 主要鐵路樞紐' : ' · Major Rail Hub') : ''}
          {ttLines.length >= 2 ? (isZh ? ` · ${ttLines.length} 路線共同轉乘` : ` · ${ttLines.length} lines`) : ''}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 8 }}>
          {ttLines.length > 0
            ? ttLines.map((ln) => {
                const lnKey = ln.code || ln.lineName;
                const isActive = !isAllSelected && (activeTtLine?.code || activeTtLine?.lineName) === lnKey;
                const txtColor = ln.textColor || getContrastTextColor(ln.color);
                return (
                  <button
                    key={lnKey}
                    type="button"
                    onClick={() => {
                      if (isActive && ttLines.length >= 2) {
                        setLineSel({ stationId, key: '__ALL__' });
                      } else {
                        setLineSel({ stationId, key: lnKey });
                        setDiagSel({ stationId, key: lnKey });
                      }
                      setDirSel({ stationId, dirId: null });
                    }}
                    style={{
                      background: ln.color,
                      color: txtColor,
                      fontSize: 10.3,
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: 999,
                      border: isActive ? '2px solid #0f172a' : '1px solid rgba(15,23,42,0.12)',
                      cursor: 'pointer',
                    }}
                  >
                    {ln.code ? (isZh ? SHINKANSEN_LINE_BY_CODE[ln.code]?.zh || ln.lineName : SHINKANSEN_LINE_BY_CODE[ln.code]?.en || ln.lineName) : ln.lineName}
                  </button>
                );
              })
            : station.lines.map((code) => {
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

        {/* Interactive Live JST Departure Timetable + Unified Multi-Line Joint Transfer Board */}
        {timetable && ttLines.length > 0 && (
          <TrainTimetableBoard
            isZh={isZh}
            titleZh="即時發車時刻表（點擊班次看停靠站）"
            titleEn="Live Departures (Click train for stops)"
            jst={timetable.jst}
            lines={ttLines}
            unifiedDepartures={timetable.unifiedDepartures || []}
            activeLine={activeTtLine}
            isAllSelected={isAllSelected}
            loadingTransferLines={loadingAllRail && !allRailwaysData}
            onSelectLine={(ln) => {
              if (!ln) {
                setLineSel({ stationId, key: '__ALL__' });
              } else {
                const k = ln.code || ln.lineName;
                setLineSel({ stationId, key: k });
                setDiagSel({ stationId, key: k });
              }
              setDirSel({ stationId, dirId: null });
            }}
            activeDir={activeDir}
            onSelectDir={(dirId) => setDirSel({ stationId, dirId })}
            resetKey={`${stationId}_${selectedLineKey || 'none'}`}
            formatLineTab={(ln) => (ln.code ? ln.lineName.replace('新幹線', '') : ln.lineName)}
            onJumpToStation={handleJumpToStop}
            onHighlightTrainOnMap={(lineInfo, dep) => onHighlightTrainRoute?.(lineInfo, dep)}
          >
            {/* Essential Operational Info Grid */}
            {activeSpecLine && (
              <>
                <div className="rail-spec-grid">
                  <div className="rail-spec-item">
                    <div className="rail-spec-lbl">
                      {isZh ? `營運業者 (${activeSpecLine.lineName})` : `Operator (${activeSpecLine.lineName})`}
                    </div>
                    <div className="rail-spec-val">{activeSpecLine.operator}</div>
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
              </>
            )}
          </TrainTimetableBoard>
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

        {/* Full Corridor Detailed Route Timeline + Line Switcher in All Mode */}
        {isAllSelected && ttLines.length >= 2 && (
          <div className="tt-line-tabs" style={{ marginBottom: 6 }}>
            {ttLines.map((ln) => {
              const lnKey = ln.code || ln.lineName;
              const isAct = (diagramLine?.code || diagramLine?.lineName) === lnKey;
              const txt = ln.textColor || getContrastTextColor(ln.color);
              return (
                <button
                  key={`diag_${lnKey}`}
                  type="button"
                  className={`tt-tab-btn ${isAct ? 'active' : ''}`}
                  style={
                    isAct
                      ? { background: ln.color, borderColor: ln.color, color: txt }
                      : { borderLeftWidth: 3, borderLeftColor: ln.color }
                  }
                  onClick={() => setDiagSel({ stationId, key: lnKey })}
                >
                  {!isAct && <span className="tt-tab-dot" style={{ background: ln.color }} />}
                  <span>{ln.code ? ln.lineName.replace('新幹線', '') : ln.lineName}</span>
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
            onJumpToStation={handleJumpToStop}
            onHighlightFullLine={() => {
              if (!diagramLine.code && diagramLine.lineObj?.s?.length && onFocusRailLine) {
                onFocusRailLine(diagramLine.lineObj);
              } else {
                onHighlightTrainRoute?.(diagramLine, null);
              }
            }}
          />
        )}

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
