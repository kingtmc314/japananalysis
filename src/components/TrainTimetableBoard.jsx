import { useState } from 'react';
import { ChevronDown, ChevronRight, Clock, MapPin } from 'lucide-react';
import { haversineKm } from '../utils/metrics';

export function LineRouteDiagram({
  isZh,
  lineName,
  lineColor = '#0b5cab',
  orderedStations = [],
  currentIdx = -1,
  onJumpToStation,
  onHighlightFullLine,
}) {
  if (!orderedStations?.length || orderedStations.length < 2) return null;

  const curSt = currentIdx >= 0 && currentIdx < orderedStations.length ? orderedStations[currentIdx] : null;
  const prevSt = currentIdx > 0 ? orderedStations[currentIdx - 1] : null;
  const nextSt = currentIdx >= 0 && currentIdx < orderedStations.length - 1 ? orderedStations[currentIdx + 1] : null;

  return (
    <div className="stat-card" style={{ marginBottom: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
        <div className="stat-card-label" style={{ margin: 0 }}>
          {isZh
            ? `詳細路線 · ${lineName} (${orderedStations.length} 站)`
            : `Full Route · ${lineName} (${orderedStations.length} stns)`}
        </div>
        {onHighlightFullLine && (
          <button
            type="button"
            className="pill-btn"
            style={{ fontSize: 10.5, fontWeight: 700, color: '#0b5cab', borderColor: '#bfdbfe', background: '#eff6ff' }}
            onClick={onHighlightFullLine}
          >
            <MapPin size={10} style={{ marginRight: 2, verticalAlign: 'middle' }} />
            {isZh ? '高亮全線' : 'Show Line'}
          </button>
        )}
      </div>

      {(prevSt || nextSt) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, marginTop: 6 }}>
          {prevSt ? (
            <button
              type="button"
              className="pill-btn"
              style={{ fontSize: 10.8 }}
              onClick={() => onJumpToStation?.(prevSt)}
            >
              ‹ {prevSt.name}
            </button>
          ) : (
            <span />
          )}
          {nextSt && (
            <button
              type="button"
              className="pill-btn"
              style={{ fontSize: 10.8 }}
              onClick={() => onJumpToStation?.(nextSt)}
            >
              {nextSt.name} ›
            </button>
          )}
        </div>
      )}

      <div className="line-route-scroll">
        <div className="tt-stop-timeline" style={{ '--line-color': lineColor || '#0b5cab' }}>
          {orderedStations.map((st, idx) => {
            const isCur = idx === currentIdx;
            const isTerm = idx === 0 || idx === orderedStations.length - 1;
            const xferLines = (st.lines || []).filter((ln) => ln !== lineName).slice(0, 2);
            const approxKm =
              !isCur && curSt && Number.isFinite(curSt.lat) && Number.isFinite(st.lat)
                ? (haversineKm([curSt.lat, curSt.lng], [st.lat, st.lng]) * 1.15).toFixed(1)
                : null;

            return (
              <div
                key={st.id || `${st.name}_${idx}`}
                className={`tt-stop-item ${isCur ? 'is-current' : ''}`}
              >
                <span className={`tt-stop-dot ${isCur ? 'current' : isTerm ? 'terminus' : 'stop'}`} />
                <button
                  type="button"
                  className="tt-stop-btn"
                  disabled={isCur || !onJumpToStation}
                  onClick={() => !isCur && onJumpToStation?.(st)}
                >
                  <span className="tt-stop-main">
                    <span className="tt-stop-title">
                      <span className="num" style={{ fontSize: 10, color: '#64748b', marginRight: 4 }}>
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>{st.name.endsWith('駅') ? st.name : `${st.name}駅`}</span>
                      {isCur && (
                        <span className="tt-cur-pill">{isZh ? '目前位置' : 'Current'}</span>
                      )}
                      {!isCur && idx === 0 && (
                        <span className="tt-term-pill">{isZh ? '起點' : 'Origin'}</span>
                      )}
                      {!isCur && idx === orderedStations.length - 1 && (
                        <span className="tt-term-pill">{isZh ? '終點' : 'End'}</span>
                      )}
                    </span>
                    {(st.xfer || xferLines.length > 0) && (
                      <span className="tt-stop-sub">
                        {st.xfer || `${isZh ? '轉乘' : 'Xfer'}: ${xferLines.join('・')}`}
                      </span>
                    )}
                  </span>
                  <span className="tt-stop-meta num">
                    {approxKm ? `${approxKm} km` : isCur ? '●' : ''}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function TrainTimetableBoard({
  isZh,
  titleZh = '即時發車時刻表',
  titleEn = 'Live Departure Board',
  jst,
  lines = [],
  activeLine,
  onSelectLine,
  activeDir,
  onSelectDir,
  resetKey,
  onJumpToStation,
  onHighlightTrainOnMap,
  showLineTabs = true,
  formatLineTab,
  children,
}) {
  const [expandedSel, setExpandedSel] = useState({ key: resetKey, rowKey: null });
  const [showPass, setShowPass] = useState(true);
  const [beforeSel, setBeforeSel] = useState({ key: resetKey, rowKey: null });

  const expandedRowKey = expandedSel.key === resetKey ? expandedSel.rowKey : null;
  const showBeforeRowKey = beforeSel.key === resetKey ? beforeSel.rowKey : null;

  if (!activeLine) return null;

  return (
    <div className="tt-card">
      <div className="tt-header">
        <div className="stat-card-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <Clock size={12} color="#0b5cab" />
          <span>{isZh ? titleZh : titleEn}</span>
        </div>
        {jst && (
          <span className="tt-clock-pill num">
            JST {jst.timeStr} · {isZh ? jst.dayLabelZh : jst.dayLabelEn}
          </span>
        )}
      </div>

      {showLineTabs && lines.length > 1 && (
        <div className="tt-line-tabs">
          {lines.map((ln) => {
            const key = ln.code || ln.lineName;
            const activeKey = activeLine.code || activeLine.lineName;
            const active = key === activeKey;
            const label = formatLineTab ? formatLineTab(ln) : ln.lineName;
            return (
              <button
                key={key}
                type="button"
                className={`tt-tab-btn ${active ? 'active' : ''}`}
                style={active ? { background: ln.color, borderColor: ln.color } : undefined}
                onClick={() => onSelectLine?.(ln)}
              >
                {label}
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
                onClick={() => onSelectDir?.(dir.dirId)}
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

            const rowKey = `${activeLine.code || activeLine.lineName || 'line'}_${activeDir.dirId}_${idx}`;
            const hasRoute = Boolean(dep.route?.stops?.length >= 2);
            const isExpanded = hasRoute && expandedRowKey === rowKey;
            const showBefore = showBeforeRowKey === rowKey;
            const route = dep.route;
            const lastRouteStop = route?.stops?.[route.stops.length - 1] || null;
            const visibleStops = route
              ? route.stops.filter((s) => {
                  if (s.relPos === 'before' && !showBefore) return false;
                  if (!showPass && !s.isStop && !s.isCurrent && s !== lastRouteStop) return false;
                  return true;
                })
              : [];

            return (
              <div key={rowKey} className={`tt-dep-item ${isExpanded ? 'expanded' : ''}`}>
                <button
                  type="button"
                  className={`tt-row-btn ${isExpanded ? 'expanded' : ''}`}
                  disabled={!hasRoute}
                  onClick={() => {
                    if (!hasRoute) return;
                    setExpandedSel({
                      key: resetKey,
                      rowKey: isExpanded ? null : rowKey,
                    });
                  }}
                >
                  <span className="tt-time num">{dep.timeStr}</span>
                  <span className="tt-svc" style={{ background: dep.serviceColor }}>{dep.service}</span>
                  <span className="tt-dest">{dep.destination}{isZh ? '行' : ''}</span>
                  <span className="tt-right">
                    <span className="tt-plat num">{dep.platform}</span>
                    <span className={`tt-eta num ${(isSusp || isDel) && !dep.isNextDay ? 'delayed' : ''}`}>
                      {etaLabel}
                    </span>
                    {hasRoute && (
                      <span className="tt-chevron" aria-hidden="true">
                        {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                      </span>
                    )}
                  </span>
                </button>

                {isExpanded && route && (
                  <div className="tt-route-panel">
                    <div className="tt-route-summary num">
                      <span>
                        {isZh
                          ? `停靠 ${route.afterStopCount} 站${route.afterPassCount > 0 ? ` · 通過 ${route.afterPassCount} 站` : ''}`
                          : `${route.afterStopCount} stops${route.afterPassCount > 0 ? ` · ${route.afterPassCount} pass` : ''}`}
                      </span>
                      <span>
                        {isZh
                          ? `約 ${route.totalAfterMin} 分 · ${route.totalAfterKm} km`
                          : `~${route.totalAfterMin}m · ${route.totalAfterKm} km`}
                      </span>
                    </div>

                    <div className="tt-route-actions">
                      {route.afterPassCount > 0 && (
                        <button
                          type="button"
                          className={`pill-btn ${!showPass ? 'active' : ''}`}
                          style={{ fontSize: 10.2, padding: '2px 7px' }}
                          onClick={() => setShowPass((p) => !p)}
                        >
                          {showPass
                            ? isZh
                              ? '僅看停靠站'
                              : 'Stops only'
                            : isZh
                            ? `顯示通過站 (+${route.afterPassCount})`
                            : `Show pass (+${route.afterPassCount})`}
                        </button>
                      )}
                      {onHighlightTrainOnMap && (
                        <button
                          type="button"
                          className="pill-btn"
                          style={{
                            fontSize: 10.2,
                            padding: '2px 8px',
                            color: '#0b5cab',
                            borderColor: '#bfdbfe',
                            background: '#eff6ff',
                            fontWeight: 700,
                          }}
                          onClick={() => onHighlightTrainOnMap(activeLine, dep)}
                        >
                          <MapPin size={10} style={{ marginRight: 2, verticalAlign: 'middle' }} />
                          {isZh ? '地圖顯示路線' : 'Show Route on Map'}
                        </button>
                      )}
                    </div>

                    {route.beforeCount > 0 && (
                      <button
                        type="button"
                        className="tt-upstream-btn"
                        onClick={() =>
                          setBeforeSel({
                            key: resetKey,
                            rowKey: showBefore ? null : rowKey,
                          })
                        }
                      >
                        {showBefore
                          ? isZh
                            ? `▼ 收合始發前段 (${route.beforeCount} 站)`
                            : `▼ Hide upstream (${route.beforeCount})`
                          : isZh
                          ? `▲ 始發前段：${route.originName} → … (${route.beforeCount} 站)`
                          : `▲ From ${route.originName} (+${route.beforeCount} stops)`}
                      </button>
                    )}

                    <div
                      className="tt-stop-timeline"
                      style={{ '--line-color': dep.serviceColor || activeLine.color || '#0b5cab' }}
                    >
                      {visibleStops.map((s, sIdx) => {
                        const isTerminus = s === lastRouteStop;
                        const dotCls = s.isCurrent
                          ? 'current'
                          : !s.isStop
                          ? 'pass'
                          : isTerminus
                          ? 'terminus'
                          : 'stop';
                        const xferHint =
                          s.xfer ||
                          (s.lines || []).filter((ln) => ln !== activeLine.lineName).slice(0, 2).join('・');
                        const timeSuffix = s.isCurrent
                          ? isZh
                            ? '發'
                            : 'dep'
                          : s.isStop
                          ? isZh
                            ? '着'
                            : 'arr'
                          : isZh
                          ? '通'
                          : 'pass';

                        return (
                          <div
                            key={`${s.id || s.name}_${sIdx}`}
                            className={`tt-stop-item ${s.isCurrent ? 'is-current' : ''} ${!s.isStop ? 'is-pass' : ''}`}
                          >
                            <span className={`tt-stop-dot ${dotCls}`} />
                            <button
                              type="button"
                              className="tt-stop-btn"
                              disabled={s.isCurrent || !onJumpToStation}
                              onClick={() => !s.isCurrent && onJumpToStation?.(s)}
                            >
                              <span className="tt-stop-main">
                                <span className="tt-stop-title">
                                  <span>{s.name.endsWith('駅') || s.name.includes('環狀一周') ? s.name : `${s.name}駅`}</span>
                                  {s.isCurrent && (
                                    <span className="tt-cur-pill">{isZh ? '本站出發' : 'Here'}</span>
                                  )}
                                  {isTerminus && (
                                    <span className="tt-term-pill">{isZh ? '終點' : 'Dest'}</span>
                                  )}
                                  {!s.isStop && (
                                    <span className="tt-pass-pill">{isZh ? '通過' : 'Pass'}</span>
                                  )}
                                </span>
                                {s.isStop && xferHint && (
                                  <span className="tt-stop-sub">{xferHint}</span>
                                )}
                              </span>
                              <span className="tt-stop-meta num">
                                <span style={{ fontWeight: s.isStop ? 700 : 500, color: s.isStop ? '#0f172a' : '#94a3b8' }}>
                                  {s.timeStr} {timeSuffix}
                                </span>
                                {!s.isCurrent && (
                                  <span style={{ fontSize: 9.8, color: '#64748b' }}>
                                    {s.relPos === 'before'
                                      ? `${s.offsetMin}${isZh ? '分' : 'm'}`
                                      : `+${s.offsetMin}${isZh ? '分' : 'm'} · ${s.distKm}km`}
                                  </span>
                                )}
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {children}
    </div>
  );
}
