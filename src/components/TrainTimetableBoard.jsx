import { useState } from 'react';
import { ChevronDown, ChevronRight, Clock, Layers, MapPin } from 'lucide-react';
import { haversineKm } from '../utils/metrics';
import { getContrastTextColor } from '../utils/jpRailTimetable';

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
        <div className="stat-card-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <span className="tt-tab-dot" style={{ background: lineColor || '#0b5cab' }} />
          <span>
            {isZh
              ? `詳細路線 · ${lineName} (${orderedStations.length} 站)`
              : `Full Route · ${lineName} (${orderedStations.length} stns)`}
          </span>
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

function formatDirAndDest(dep, isZh) {
  const baseDest = dep.destination || '';
  const through = dep.throughDest || '';
  const dest = through
    ? (through.includes('直通') || through.includes('連結') || through.startsWith(baseDest))
      ? through
      : `${baseDest} (${through}直通)`
    : baseDest;
  const dirZh = dep.directionLabelZh || '';
  const dirEn = dep.directionLabelEn || '';
  if (!isZh) {
    if (dest && dirEn && !dirEn.toLowerCase().includes(dest.toLowerCase())) {
      return `For ${dest} (${dirEn})`;
    }
    return dest ? `For ${dest}` : dirEn || 'Bound';
  }
  const destTerm = dest
    ? /(方面|方向|外回り|内回り|）|\)|直通|行)$/.test(dest)
      ? dest
      : `${dest}行`
    : '';
  const compactDir = dirZh.replace(/^往\s*/, '').replace(/\s*方面$/, '方向');
  if (dest && dirZh) {
    if (dirZh === `往 ${dest} 方面` || dirZh === `${dest}方面` || dirZh === `往 ${dest} 方向`) {
      return `${dest}方面 · ${destTerm}`;
    }
    if (dirZh.includes('外回り') || dirZh.includes('内回り') || dirZh.includes('方向')) {
      return destTerm && !dirZh.includes(dest) ? `${compactDir} · ${destTerm}` : compactDir;
    }
    return `${compactDir} → ${destTerm}`;
  }
  return destTerm || compactDir || '';
}

export default function TrainTimetableBoard({
  isZh,
  titleZh = '即時發車時刻表',
  titleEn = 'Live Departure Board',
  jst,
  lines = [],
  unifiedDepartures = [],
  activeLine,
  onSelectLine,
  isAllSelected = false,
  loadingTransferLines = false,
  activeDir,
  onSelectDir,
  resetKey,
  onJumpToStation,
  onHighlightTrainOnMap,
  showLineTabs = true,
  formatLineTab,
  children,
}) {
  const [allViewMode, setAllViewMode] = useState('time'); // 'time' | 'grouped' | 'direction'
  const [dirFilterSel, setDirFilterSel] = useState({ key: resetKey, dirKey: 'ALL' });
  const [singleAllDirsSel, setSingleAllDirsSel] = useState({ key: resetKey, active: false });
  const [onlySpecialSel, setOnlySpecialSel] = useState({ key: resetKey, active: false });
  const [expandedSel, setExpandedSel] = useState({ key: resetKey, rowKey: null });
  const [showPass, setShowPass] = useState(true);
  const [beforeSel, setBeforeSel] = useState({ key: resetKey, rowKey: null });

  const activeDirFilter = dirFilterSel.key === resetKey ? dirFilterSel.dirKey : 'ALL';
  const singleAllDirs = singleAllDirsSel.key === resetKey ? singleAllDirsSel.active : false;
  const onlySpecial = onlySpecialSel.key === resetKey ? onlySpecialSel.active : false;
  const isSpecialDep = (d) => Boolean(d?.isSpecial || d?.isShortTurn || d?.throughDest || d?.specialTag);
  const expandedRowKey = expandedSel.key === resetKey ? expandedSel.rowKey : null;
  const showBeforeRowKey = beforeSel.key === resetKey ? beforeSel.rowKey : null;

  const inAllMode = Boolean((isAllSelected || !activeLine) && lines.length >= 2);
  if (!inAllMode && !activeLine) return null;

  const renderDepItem = (dep, lineObj, rowKey, showLineBadge = true) => {
    const resolvedLine = lineObj || dep.lineRef || activeLine || {};
    const lineColor = dep.lineColor || resolvedLine.color || '#0b5cab';
    const lineTextColor = dep.lineTextColor || resolvedLine.textColor || getContrastTextColor(lineColor);
    const lineDisplay = dep.lineShort || dep.lineName || resolvedLine.lineName || '';
    const alertStatus = dep.alertStatus || resolvedLine.alertStatus || 'normal';
    const isSusp = alertStatus === 'suspended';
    const isDel = alertStatus === 'delayed';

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

    const svcColor = dep.serviceColor || lineColor;
    const svcText = getContrastTextColor(svcColor);
    const platDisplay = isZh
      ? String(dep.platform || '').includes('番線')
        ? dep.platform
        : `${dep.platform}番線`
      : `P${String(dep.platform || '').replace(/番線$/, '')}`;
    const dirDestLabel = formatDirAndDest(dep, isZh);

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

    const ownLineName = dep.lineName || resolvedLine.lineName || '';

    return (
      <div
        key={rowKey}
        className={`tt-dep-item ${isExpanded ? 'expanded' : ''}`}
        style={{ '--row-line-color': lineColor }}
      >
        <button
          type="button"
          className={`tt-row-btn tt-row-rich ${isExpanded ? 'expanded' : ''}`}
          disabled={!hasRoute}
          onClick={() => {
            if (!hasRoute) return;
            setExpandedSel({
              key: resetKey,
              rowKey: isExpanded ? null : rowKey,
            });
          }}
        >
          <div className="tt-row-top">
            <span className="tt-time num">{dep.timeStr}</span>
            {showLineBadge && lineDisplay && (
              <span
                className="tt-line-pill"
                style={{ background: lineColor, color: lineTextColor }}
                title={ownLineName}
              >
                {lineDisplay}
              </span>
            )}
            <span className="tt-svc" style={{ background: svcColor, color: svcText }}>
              {dep.service}
            </span>
            {dep.trainNo && <span className="tt-train-no num">{dep.trainNo}</span>}
            {dep.specialTag &&
              dep.specialTag !== dep.service &&
              !String(dep.service || '').includes(dep.specialTag) && (
                <span className={`tt-special-tag tag-${dep.specialKind || 'extra'}`}>
                  {dep.specialTag}
                </span>
              )}
            <span className="tt-top-right">
              <span className={`tt-eta num ${(isSusp || isDel) && !dep.isNextDay ? 'delayed' : ''}`}>
                {etaLabel}
              </span>
              {hasRoute && (
                <span className="tt-chevron" aria-hidden="true">
                  {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                </span>
              )}
            </span>
          </div>

          <div className="tt-row-bot">
            <span className="tt-dest" title={dirDestLabel}>
              {dirDestLabel}
            </span>
            <span className="tt-bot-right">
              {route && (
                <span className="tt-stops-mini num">
                  {isZh ? `停${route.afterStopCount}站·${route.totalAfterMin}分` : `${route.afterStopCount}st·${route.totalAfterMin}m`}
                </span>
              )}
              <span className="tt-plat-colored num" style={{ '--plat-color': lineColor }}>
                {platDisplay}
              </span>
            </span>
          </div>
        </button>

        {isExpanded && route && (
          <div className="tt-route-panel">
            <div className="tt-route-summary num">
              <span>
                {isZh
                  ? `${dep.trainLabel || `${dep.service} ${dep.trainNo || ''}`.trim()} · 停靠 ${route.afterStopCount} 站${
                      route.afterPassCount > 0 ? ` · 通過 ${route.afterPassCount} 站` : ''
                    }`
                  : `${dep.trainLabel || dep.service} · ${route.afterStopCount} stops${
                      route.afterPassCount > 0 ? ` · ${route.afterPassCount} pass` : ''
                    }`}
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
                  onClick={() => onHighlightTrainOnMap(resolvedLine, dep)}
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
              style={{ '--line-color': lineColor }}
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
                  (s.lines || []).filter((ln) => ln !== ownLineName).slice(0, 2).join('・');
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
  };

  return (
    <div className="tt-card">
      <div className="tt-header">
        <div className="stat-card-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          {lines.length >= 2 ? <Layers size={12} color="#0b5cab" /> : <Clock size={12} color="#0b5cab" />}
          <span>
            {lines.length >= 2
              ? isZh
                ? '共同轉乘總覽時刻表'
                : 'Joint Transfer Board'
              : isZh
              ? titleZh
              : titleEn}
          </span>
          {loadingTransferLines && (
            <span className="tt-loading-pill">{isZh ? '讀取轉乘線…' : 'Loading lines…'}</span>
          )}
        </div>
        {jst && (
          <span className="tt-clock-pill num">
            JST {jst.timeStr} · {isZh ? jst.dayLabelZh : jst.dayLabelEn}
          </span>
        )}
      </div>

      {showLineTabs && (lines.length > 1 || loadingTransferLines) && (
        <div className="tt-line-tabs">
          {lines.length >= 2 && (
            <button
              type="button"
              className={`tt-tab-btn tt-tab-all ${inAllMode ? 'active' : ''}`}
              onClick={() => onSelectLine?.(null)}
            >
              {isZh ? `🔀 全線總覽 (${lines.length}線)` : `🔀 All Lines (${lines.length})`}
            </button>
          )}
          {lines.map((ln) => {
            const key = ln.code || ln.lineName;
            const activeKey = activeLine ? activeLine.code || activeLine.lineName : null;
            const active = !inAllMode && key === activeKey;
            const label = formatLineTab ? formatLineTab(ln) : ln.lineName;
            const txtColor = ln.textColor || getContrastTextColor(ln.color);
            return (
              <button
                key={key}
                type="button"
                className={`tt-tab-btn ${active ? 'active' : ''}`}
                style={
                  active
                    ? { background: ln.color, borderColor: ln.color, color: txtColor }
                    : { borderLeftWidth: 3, borderLeftColor: ln.color }
                }
                onClick={() => onSelectLine?.(ln)}
              >
                {!active && <span className="tt-tab-dot" style={{ background: ln.color }} />}
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      )}

      {inAllMode && (() => {
        const cmpDeps = (a, b) => {
          const na = a.isNextDay ? 1 : 0;
          const nb = b.isNextDay ? 1 : 0;
          if (na !== nb) return na - nb;
          return (a.waitMin ?? a.depMin ?? 9999) - (b.waitMin ?? b.depMin ?? 9999);
        };
        const baseUnified = onlySpecial ? unifiedDepartures.filter(isSpecialDep) : unifiedDepartures;
        const hasAnySpecialAll = unifiedDepartures.some(isSpecialDep) || lines.some((ln) => (ln.directions || []).some((d) => (d.departures || []).some(isSpecialDep)));
        const dirCards = [];
        lines.forEach((ln) => {
          const lnKey = ln.code || ln.lineName;
          const lnTxt = ln.textColor || getContrastTextColor(ln.color);
          (ln.directions || []).forEach((dir) => {
            const rawDeps = (dir.departures || []).map((d, dIdx) => ({
              ...d,
              dirId: dir.dirId,
              dirLabelZh: d.dirLabelZh || dir.labelZh,
              dirLabelEn: d.dirLabelEn || dir.labelEn,
              dIdx,
              lineKey: lnKey,
              lineName: ln.lineName,
              lineShort: ln.code ? ln.lineName.replace('新幹線', '新') : ln.lineName,
              lineColor: ln.color,
              lineTextColor: lnTxt,
              alertStatus: ln.alertStatus,
              lineRef: ln,
            }));
            if (!rawDeps.length) return;
            const terminiSet = [];
            rawDeps.forEach((d) => {
              const t = d.throughDest ? d.throughDest : d.destination;
              if (t && !terminiSet.includes(t)) terminiSet.push(t);
            });
            const dDeps = onlySpecial ? rawDeps.filter(isSpecialDep) : rawDeps;
            if (!dDeps.length) return;
            dDeps.sort(cmpDeps);
            const key = `${lnKey}__${dir.dirId || dir.labelZh || dir.destination}`;
            const rawLabel = isZh
              ? dir.labelZh || `往 ${dir.destination}`
              : dir.labelEn || `For ${dir.destination}`;
            const platTxt = dir.platform
              ? isZh
                ? `${String(dir.platform).replace(/番線$/, '')}番線`
                : `P${String(dir.platform).replace(/番線$/, '')}`
              : '';
            dirCards.push({
              key,
              line: ln,
              lineKey: lnKey,
              lineShort: ln.code ? ln.lineName.replace('新幹線', '新') : ln.lineName,
              color: ln.color || '#0b5cab',
              txtColor: lnTxt,
              dirId: dir.dirId,
              dirLabel: rawLabel,
              platTxt,
              terminiSummary: terminiSet.slice(0, 5).join('・'),
              deps: dDeps,
            });
          });
        });

        const dirFilteredUnified =
          activeDirFilter === 'ALL'
            ? baseUnified
            : baseUnified.filter(
                (dep) => `${dep.lineKey || dep.lineName}__${dep.dirId || dep.dirLabelZh || dep.destination}` === activeDirFilter
              );

        return (
          <>
            <div className="tt-mode-bar">
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`tt-tab-btn ${allViewMode === 'time' ? 'active' : ''}`}
                  onClick={() => setAllViewMode('time')}
                >
                  {isZh ? `⏱ 依時間 (${baseUnified.length})` : `⏱ Time (${baseUnified.length})`}
                </button>
                <button
                  type="button"
                  className={`tt-tab-btn ${allViewMode === 'grouped' ? 'active' : ''}`}
                  onClick={() => setAllViewMode('grouped')}
                >
                  {isZh ? `🚆 按路線 (${lines.length})` : `🚆 By Line (${lines.length})`}
                </button>
                <button
                  type="button"
                  className={`tt-tab-btn ${allViewMode === 'direction' ? 'active' : ''}`}
                  onClick={() => setAllViewMode('direction')}
                >
                  {isZh ? `🧭 按方向 (${dirCards.length})` : `🧭 By Dir (${dirCards.length})`}
                </button>
              </div>
              {hasAnySpecialAll && (
                <button
                  type="button"
                  className={`tt-dir-chip ${onlySpecial ? 'active' : ''}`}
                  style={onlySpecial ? { background: '#b45309', borderColor: '#b45309', color: '#ffffff' } : undefined}
                  onClick={() => setOnlySpecialSel({ key: resetKey, active: !onlySpecial })}
                >
                  ★ {isZh ? '僅看特別・臨時/他終點' : 'Special / Alt Termini'}
                </button>
              )}
            </div>

            {allViewMode === 'time' && (
              <>
                {dirCards.length >= 2 && (
                  <div className="tt-dir-filter-strip">
                    <button
                      type="button"
                      className={`tt-dir-chip ${activeDirFilter === 'ALL' ? 'active' : ''}`}
                      onClick={() => setDirFilterSel({ key: resetKey, dirKey: 'ALL' })}
                    >
                      {isZh ? `全方向 (${baseUnified.length})` : `All Dirs (${baseUnified.length})`}
                    </button>
                    {dirCards.map((dc) => {
                      const on = activeDirFilter === dc.key;
                      const shortDir = dc.dirLabel.replace(/^往\s*/, '').replace(/\s*方面$/, '方面');
                      return (
                        <button
                          key={dc.key}
                          type="button"
                          className={`tt-dir-chip ${on ? 'active' : ''}`}
                          style={on ? { background: dc.color, borderColor: dc.color, color: dc.txtColor } : undefined}
                          onClick={() => setDirFilterSel({ key: resetKey, dirKey: on ? 'ALL' : dc.key })}
                          title={`${dc.line.lineName} ${dc.dirLabel}`}
                        >
                          {!on && <span className="tt-tab-dot" style={{ background: dc.color }} />}
                          <span>{dc.lineShort} · {shortDir}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="tt-unified-scroll">
                  <div className="tt-list">
                    {dirFilteredUnified.map((dep, idx) =>
                      renderDepItem(
                        dep,
                        dep.lineRef,
                        `unified_${dep.lineKey || dep.lineName || 'line'}_${dep.dirId || 'd'}_${idx}`,
                        true
                      )
                    )}
                  </div>
                </div>
              </>
            )}

            {allViewMode === 'grouped' && (
              <div className="tt-unified-scroll">
                {lines.map((ln) => {
                  const lnKey = ln.code || ln.lineName;
                  const lnTxt = ln.textColor || getContrastTextColor(ln.color);
                  const lnDirs = (ln.directions || [])
                    .map((d) => ({
                      ...d,
                      visDeps: onlySpecial ? (d.departures || []).filter(isSpecialDep) : (d.departures || []),
                    }))
                    .filter((d) => d.visDeps.length > 0);
                  if (!lnDirs.length) return null;

                  return (
                    <div key={lnKey} className="tt-line-group">
                      <div className="tt-line-group-hdr" style={{ background: ln.color, color: lnTxt }}>
                        <span className="tt-line-group-title">
                          <span>{ln.lineName}</span>
                          {ln.operator && <span className="tt-line-group-op">{ln.operator}</span>}
                        </span>
                        <button
                          type="button"
                          className="tt-group-more-btn"
                          style={{ color: lnTxt, borderColor: `${lnTxt}55` }}
                          onClick={() => onSelectLine?.(ln)}
                        >
                          {isZh ? '單線全班次 ›' : 'All ›'}
                        </button>
                      </div>
                      <div className="tt-list">
                        {lnDirs.map((dir) => {
                          const dTitle = isZh ? dir.labelZh || `往 ${dir.destination}` : dir.labelEn || `For ${dir.destination}`;
                          const pNum = dir.platform ? (isZh ? `${String(dir.platform).replace(/番線$/, '')}番線` : `P${String(dir.platform).replace(/番線$/, '')}`) : '';
                          return (
                            <div key={`${lnKey}_${dir.dirId}`}>
                              <div className="tt-dir-subhdr">
                                <span>▸ {dTitle}</span>
                                {pNum && <span className="num">{pNum}</span>}
                              </div>
                              {dir.visDeps.slice(0, 3).map((d, dIdx) =>
                                renderDepItem(
                                  {
                                    ...d,
                                    dirId: dir.dirId,
                                    dirLabelZh: d.dirLabelZh || dir.labelZh,
                                    dirLabelEn: d.dirLabelEn || dir.labelEn,
                                    lineKey: lnKey,
                                    lineName: ln.lineName,
                                    lineShort: ln.code ? ln.lineName.replace('新幹線', '新') : ln.lineName,
                                    lineColor: ln.color,
                                    lineTextColor: lnTxt,
                                    alertStatus: ln.alertStatus,
                                    lineRef: ln,
                                  },
                                  ln,
                                  `grp_${lnKey}_${dir.dirId}_${dIdx}`,
                                  false
                                )
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {allViewMode === 'direction' && (
              <div className="tt-unified-scroll">
                {dirCards.map((dc) => (
                  <div key={dc.key} className="tt-dir-group-card">
                    <div className="tt-dir-group-hdr" style={{ borderLeftColor: dc.color }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flexWrap: 'wrap' }}>
                        <span
                          className="tt-badge"
                          style={{ background: dc.color, color: dc.txtColor, fontSize: 10 }}
                        >
                          {dc.line.lineName}
                        </span>
                        <span style={{ fontWeight: 800, color: '#0f172a', fontSize: 12 }}>
                          ▸ {dc.dirLabel}
                        </span>
                        {dc.platTxt && (
                          <span className="tt-plat num" style={{ borderColor: dc.color, color: getContrastTextColor(dc.color) === '#0f172a' ? '#334155' : dc.color }}>
                            {dc.platTxt}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="tt-group-more-btn"
                        style={{ color: '#0b5cab', borderColor: '#bfdbfe', background: '#eff6ff' }}
                        onClick={() => onSelectLine?.(dc.line)}
                      >
                        {isZh ? '單線 ›' : 'Line ›'}
                      </button>
                    </div>
                    {dc.terminiSummary && (
                      <div className="tt-dir-termini-pill" title={dc.terminiSummary}>
                        {isZh ? `終點：${dc.terminiSummary}` : `Termini: ${dc.terminiSummary}`}
                      </div>
                    )}
                    <div className="tt-list">
                      {dc.deps.slice(0, 4).map((dep, idx) =>
                        renderDepItem(
                          dep,
                          dc.line,
                          `dirgrp_${dc.key}_${idx}`,
                          false
                        )
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        );
      })()}

      {!inAllMode && activeLine && (() => {
        const hasSingleSpecial = (activeLine.directions || []).some((d) => (d.departures || []).some(isSpecialDep));
        return (
          <>
            {(activeLine.directions?.length > 0 || hasSingleSpecial) && (
              <div className="tt-dir-tabs">
                {activeLine.directions?.length >= 2 && (
                  <button
                    type="button"
                    className={`tt-tab-btn ${singleAllDirs ? 'active' : ''}`}
                    style={
                      singleAllDirs
                        ? {
                            background: activeLine.color || '#0f172a',
                            borderColor: activeLine.color || '#0f172a',
                            color: activeLine.textColor || getContrastTextColor(activeLine.color),
                          }
                        : undefined
                    }
                    onClick={() => setSingleAllDirsSel({ key: resetKey, active: !singleAllDirs })}
                  >
                    {isZh ? '🧭 全方向分組' : '🧭 All Dirs'}
                  </button>
                )}
                {(activeLine.directions || []).map((dir) => {
                  const active = !singleAllDirs && dir.dirId === activeDir?.dirId;
                  return (
                    <button
                      key={dir.dirId}
                      type="button"
                      className={`tt-tab-btn ${active ? 'active' : ''}`}
                      style={
                        active
                          ? {
                              background: activeLine.color || '#0f172a',
                              borderColor: activeLine.color || '#0f172a',
                              color: activeLine.textColor || getContrastTextColor(activeLine.color),
                            }
                          : undefined
                      }
                      onClick={() => {
                        setSingleAllDirsSel({ key: resetKey, active: false });
                        onSelectDir?.(dir.dirId);
                      }}
                    >
                      {isZh ? `${dir.labelZh} (${dir.platform}番線)` : `${dir.labelEn} (P${dir.platform})`}
                    </button>
                  );
                })}
                {hasSingleSpecial && (
                  <button
                    type="button"
                    className={`tt-dir-chip ${onlySpecial ? 'active' : ''}`}
                    style={onlySpecial ? { background: '#b45309', borderColor: '#b45309', color: '#ffffff' } : undefined}
                    onClick={() => setOnlySpecialSel({ key: resetKey, active: !onlySpecial })}
                  >
                    ★ {isZh ? '僅看特別・臨時/他終點' : 'Special / Alt Termini'}
                  </button>
                )}
              </div>
            )}

            {singleAllDirs ? (
              <div className="tt-unified-scroll">
                {(activeLine.directions || []).map((dir) => {
                  const lineCol = activeLine.color || '#0b5cab';
                  const lineTxt = activeLine.textColor || getContrastTextColor(lineCol);
                  const dirDeps = onlySpecial ? (dir.departures || []).filter(isSpecialDep) : (dir.departures || []);
                  if (!dirDeps.length) return null;
                  return (
                    <div key={`sall_${dir.dirId}`} className="tt-dir-group-card">
                      <div className="tt-dir-group-hdr" style={{ borderLeftColor: lineCol }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className="tt-badge" style={{ background: lineCol, color: lineTxt, fontSize: 10 }}>
                            {activeLine.lineName}
                          </span>
                          <span style={{ fontWeight: 800, color: '#0f172a', fontSize: 12 }}>
                            ▸ {isZh ? dir.labelZh : dir.labelEn}
                          </span>
                          {dir.platform && (
                            <span className="tt-plat num" style={{ borderColor: lineCol, color: getContrastTextColor(lineCol) === '#0f172a' ? '#334155' : lineCol }}>
                              {isZh ? `${dir.platform}番線` : `P${dir.platform}`}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="tt-list">
                        {dirDeps.map((dep, idx) =>
                          renderDepItem(
                            {
                              ...dep,
                              lineName: dep.lineName || activeLine.lineName,
                              lineShort: dep.lineShort || (activeLine.code ? activeLine.lineName.replace('新幹線', '新') : activeLine.lineName),
                              lineColor: dep.lineColor || activeLine.color,
                              lineTextColor: dep.lineTextColor || activeLine.textColor,
                            },
                            activeLine,
                            `singleall_${activeLine.code || activeLine.lineName || 'line'}_${dir.dirId}_${idx}`,
                            true
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              activeDir && (
                <div className="tt-list">
                  {(onlySpecial ? activeDir.departures.filter(isSpecialDep) : activeDir.departures).map((dep, idx) =>
                    renderDepItem(
                      {
                        ...dep,
                        lineName: dep.lineName || activeLine.lineName,
                        lineShort: dep.lineShort || (activeLine.code ? activeLine.lineName.replace('新幹線', '新') : activeLine.lineName),
                        lineColor: dep.lineColor || activeLine.color,
                        lineTextColor: dep.lineTextColor || activeLine.textColor,
                      },
                      activeLine,
                      `single_${activeLine.code || activeLine.lineName || 'line'}_${activeDir.dirId}_${idx}`,
                      true
                    )
                  )}
                </div>
              )
            )}
          </>
        );
      })()}

      {children}
    </div>
  );
}

