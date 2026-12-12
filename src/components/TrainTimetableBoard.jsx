import { useState } from 'react';
import { ChevronDown, ChevronRight, Clock, Layers, MapPin } from 'lucide-react';
import { haversineKm } from '../utils/metrics';
import { getContrastTextColor } from '../utils/jpRailTimetable';
import { normalizeLang, tr } from '../utils/i18n';
import TrainRunDetailCard from './TrainRunDetailCard';

export function LineRouteDiagram({
  lang,
  isZh,
  lineName,
  lineColor = '#0b5cab',
  orderedStations = [],
  currentIdx = -1,
  onJumpToStation,
  onHighlightFullLine,
}) {
  const L = normalizeLang(lang ?? isZh);
  if (!orderedStations?.length || orderedStations.length < 2) return null;

  const curSt = currentIdx >= 0 && currentIdx < orderedStations.length ? orderedStations[currentIdx] : null;
  const prevSt = currentIdx > 0 ? orderedStations[currentIdx - 1] : null;
  const nextSt = currentIdx >= 0 && currentIdx < orderedStations.length - 1 ? orderedStations[currentIdx + 1] : null;

  const fmtStName = (st) => {
    if (!st) return '';
    if (L === 'en' && st.nameEn) return st.nameEn;
    return st.name.endsWith('駅') ? st.name : `${st.name}駅`;
  };

  return (
    <div className="stat-card" style={{ marginBottom: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
        <div className="stat-card-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <span className="tt-tab-dot" style={{ background: lineColor || '#0b5cab' }} />
          <span>
            {tr(
              L,
              `詳細路線 · ${lineName} (${orderedStations.length} 站)`,
              `路線詳細 · ${lineName} (${orderedStations.length}駅)`,
              `Full Route · ${lineName} (${orderedStations.length} stns)`
            )}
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
            {tr(L, '高亮全線', '全線表示', 'Show Line')}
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
              ‹ {fmtStName(prevSt)}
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
              {fmtStName(nextSt)} ›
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
                      <span>{fmtStName(st)}</span>
                      {isCur && (
                        <span className="tt-cur-pill">{tr(L, '目前位置', '現在駅', 'Current')}</span>
                      )}
                      {!isCur && idx === 0 && (
                        <span className="tt-term-pill">{tr(L, '起點', '始発', 'Origin')}</span>
                      )}
                      {!isCur && idx === orderedStations.length - 1 && (
                        <span className="tt-term-pill">{tr(L, '終點', '終着', 'End')}</span>
                      )}
                    </span>
                    {(st.xfer || xferLines.length > 0) && (
                      <span className="tt-stop-sub">
                        {st.xfer || `${tr(L, '轉乘', '乗換', 'Xfer')}: ${xferLines.join('・')}`}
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

function formatDirAndDest(dep, lang) {
  const L = normalizeLang(lang);
  const baseDest = dep.destination || '';
  const through = dep.throughDest || '';
  const dest = through
    ? (through.includes('直通') || through.includes('連結') || through.startsWith(baseDest))
      ? through
      : `${baseDest} (${through}直通)`
    : baseDest;
  const dirZh = dep.directionLabelZh || '';
  const dirEn = dep.directionLabelEn || '';
  if (L === 'en') {
    if (dest && dirEn && !dirEn.toLowerCase().includes(dest.toLowerCase())) {
      return `For ${dest} (${dirEn})`;
    }
    return dest ? `For ${dest}` : dirEn || 'Bound';
  }
  const destTerm = dest
    ? /(方面|方向|外回り|内回り|）|\)|直通|行|行き)$/.test(dest)
      ? dest
      : L === 'ja'
      ? `${dest}行`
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
  lang,
  isZh,
  stationName = '',
  titleZh = '即時發車時刻表',
  titleJa = 'リアルタイム発車時刻表',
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
  onCollapseToMap,
  onCloseDrawer,
  showLineTabs = true,
  formatLineTab,
  children,
}) {
  const L = normalizeLang(lang ?? isZh);
  const [allViewMode, setAllViewMode] = useState('time'); // 'time' | 'grouped' | 'direction'
  const [dirFilterSel, setDirFilterSel] = useState({ key: resetKey, dirKey: 'ALL' });
  const [singleAllDirsSel, setSingleAllDirsSel] = useState({ key: resetKey, active: false });
  const [onlySpecialSel, setOnlySpecialSel] = useState({ key: resetKey, active: false });
  const [expandedSel, setExpandedSel] = useState({ key: resetKey, rowKey: null });

  const activeDirFilter = dirFilterSel.key === resetKey ? dirFilterSel.dirKey : 'ALL';
  const singleAllDirs = singleAllDirsSel.key === resetKey ? singleAllDirsSel.active : false;
  const onlySpecial = onlySpecialSel.key === resetKey ? onlySpecialSel.active : false;
  const isSpecialDep = (d) => Boolean(d?.isSpecial || d?.isShortTurn || d?.throughDest || d?.specialTag);
  const expandedRowKey = expandedSel.key === resetKey ? expandedSel.rowKey : null;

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

    const etaLabel = dep.isTodayFirst
      ? tr(L, '今首班', '本日始発', 'Today 1st')
      : dep.isNextDay
      ? tr(L, '明首班', '翌始発', 'Next day')
      : isSusp
      ? tr(L, '停駛注意', '見合わせ', 'Check')
      : isDel
      ? tr(L, '可能延誤', '遅延あり', 'Delayed')
      : dep.waitMin <= 1
      ? tr(L, '即將進站', 'まもなく', 'Due')
      : L === 'en'
      ? `${dep.waitMin}m`
      : L === 'ja'
      ? `${dep.waitMin}分後`
      : `${dep.waitMin}分後`;

    const svcColor = dep.serviceColor || lineColor;
    const svcText = getContrastTextColor(svcColor);
    const platRaw = String(dep.platform || '').replace(/番線$/, '');
    const platDisplay = L === 'en' ? `P${platRaw}` : `${platRaw}番線`;
    const dirDestLabel = formatDirAndDest(dep, L);

    const hasRoute = Boolean(dep.route?.stops?.length >= 2);
    const isExpanded = hasRoute && expandedRowKey === rowKey;
    const route = dep.route;
    const ownLineName = dep.lineName || resolvedLine.lineName || '';

    const totStopCount = route ? (route.totalStopCount ?? route.afterStopCount) : 0;
    const totRunMin = route ? (route.totalRunMin ?? route.totalAfterMin) : 0;

    let detailProps = null;
    if (isExpanded && route) {
      const rStops = route.stops;
      const firstStop = rStops[0];
      const lastStop = rStops[rStops.length - 1];
      const curIdx = rStops.findIndex((s) => s.isCurrent);
      let lastPrevStopIdx = -1;
      for (let i = curIdx - 1; i >= 0; i--) {
        if (rStops[i].isStop !== false) {
          lastPrevStopIdx = i;
          break;
        }
      }
      const mappedStops = rStops.map((s, sIdx) => {
        const stStatus = s.isCurrent
          ? 'current'
          : sIdx === lastPrevStopIdx
          ? 'prev'
          : curIdx >= 0 && sIdx < curIdx
          ? 'passed'
          : 'upcoming';
        const elapsedMin = Math.max(0, (s.offsetMin ?? 0) - (firstStop?.offsetMin ?? 0));
        const xfer = s.xfer || (s.lines || []).filter((ln) => ln !== ownLineName).slice(0, 2).join('・');
        return {
          ...s,
          name: L !== 'en' && s.name.includes('環狀一周') ? tr(L, s.name, s.name.replace('環狀一周', '環状一周'), s.name) : s.name,
          isOrigin: sIdx === 0,
          isTerminus: sIdx === rStops.length - 1,
          status: stStatus,
          elapsedMin,
          platNum: platRaw || undefined,
          platform: platDisplay,
          xfer,
        };
      });
      const totalPass = route.totalPassCount ?? mappedStops.filter((s) => s.isStop === false).length;
      const cleanSt = stationName ? String(stationName).replace(/(駅|站)$/, '') : '';
      detailProps = {
        corridorTitle: ownLineName || lineDisplay,
        scheduleBadge: jst ? (L === 'ja' ? jst.dayLabelJa : L === 'en' ? jst.dayLabelEn : jst.dayLabelZh) : undefined,
        trainTitle: dep.trainLabel || `${dep.service || ''} ${dep.trainNo || ''}`.trim(),
        stopPatternBadge: totalPass === 0 ? tr(L, '各駅停靠', '各駅停車', 'Local Stops') : `${dep.service || ''}`,
        directionLabel: `${route.originName} → ${route.destinationName}`,
        timeRangeStr: `${route.originTimeStr || firstStop?.timeStr || dep.timeStr} – ${route.terminusTimeStr || lastStop?.timeStr || ''}`,
        totalDurationMin: totRunMin,
        stopCount: totStopCount,
        passCount: totalPass,
        stops: mappedStops,
        backLabel: cleanSt ? tr(L, `返回 ${cleanSt}駅`, `${cleanSt}駅に戻る`, `Back to ${cleanSt}`) : tr(L, '收合班次', '閉じる', 'Close'),
      };
    }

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
                  {L === 'en' ? `${totStopCount}st·${totRunMin}m` : L === 'ja' ? `${totStopCount}駅·${totRunMin}分` : `停${totStopCount}站·${totRunMin}分`}
                </span>
              )}
              <span className="tt-plat-colored num" style={{ '--plat-color': lineColor }}>
                {platDisplay}
              </span>
            </span>
          </div>
        </button>

        {isExpanded && detailProps && (
          <div className="tt-route-panel" style={{ padding: 6 }}>
            <TrainRunDetailCard
              lang={L}
              accentColor={svcColor || lineColor}
              {...detailProps}
              onBack={() => setExpandedSel({ key: resetKey, rowKey: null })}
              onCollapseToMap={onCollapseToMap}
              onClose={onCloseDrawer}
              onLocateOnMap={onHighlightTrainOnMap ? () => onHighlightTrainOnMap(resolvedLine, dep) : undefined}
              onJumpToStation={onJumpToStation}
            />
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
              ? tr(L, '共同轉乘總覽時刻表', '乗換総合発車案内', 'Joint Transfer Board')
              : tr(L, titleZh, titleJa, titleEn)}
          </span>
          {loadingTransferLines && (
            <span className="tt-loading-pill">{tr(L, '讀取轉乘線…', '乗換路線読込中…', 'Loading lines…')}</span>
          )}
        </div>
        {jst && (
          <span className="tt-clock-pill num">
            JST {jst.timeStr} · {L === 'ja' ? (jst.dayLabelJa || jst.dayLabelZh) : L === 'en' ? jst.dayLabelEn : jst.dayLabelZh}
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
              {tr(L, `🔀 全線總覽 (${lines.length}線)`, `🔀 全路線 (${lines.length})`, `🔀 All Lines (${lines.length})`)}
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
            const rawLabel = L === 'en'
              ? dir.labelEn || `For ${dir.destination}`
              : L === 'ja'
              ? dir.labelJa || (dir.destination ? `${dir.destination}方面` : dir.labelZh)
              : dir.labelZh || `往 ${dir.destination}`;
            const platTxt = dir.platform
              ? L === 'en'
                ? `P${String(dir.platform).replace(/番線$/, '')}`
                : `${String(dir.platform).replace(/番線$/, '')}番線`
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
                  {tr(L, `⏱ 依時間 (${baseUnified.length})`, `⏱ 時刻順 (${baseUnified.length})`, `⏱ Time (${baseUnified.length})`)}
                </button>
                <button
                  type="button"
                  className={`tt-tab-btn ${allViewMode === 'grouped' ? 'active' : ''}`}
                  onClick={() => setAllViewMode('grouped')}
                >
                  {tr(L, `🚆 按路線 (${lines.length})`, `🚆 路線別 (${lines.length})`, `🚆 By Line (${lines.length})`)}
                </button>
                <button
                  type="button"
                  className={`tt-tab-btn ${allViewMode === 'direction' ? 'active' : ''}`}
                  onClick={() => setAllViewMode('direction')}
                >
                  {tr(L, `🧭 按方向 (${dirCards.length})`, `🧭 方面別 (${dirCards.length})`, `🧭 By Dir (${dirCards.length})`)}
                </button>
              </div>
              {hasAnySpecialAll && (
                <button
                  type="button"
                  className={`tt-dir-chip ${onlySpecial ? 'active' : ''}`}
                  style={onlySpecial ? { background: '#b45309', borderColor: '#b45309', color: '#ffffff' } : undefined}
                  onClick={() => setOnlySpecialSel({ key: resetKey, active: !onlySpecial })}
                >
                  ★ {tr(L, '僅看特別・臨時/他終點', '臨時・他終点のみ', 'Special / Alt Termini')}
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
                      {tr(L, `全方向 (${baseUnified.length})`, `全方面 (${baseUnified.length})`, `All Dirs (${baseUnified.length})`)}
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
                          {tr(L, '單線全班次 ›', '全時刻 ›', 'All ›')}
                        </button>
                      </div>
                      <div className="tt-list">
                        {lnDirs.map((dir) => {
                          const dTitle = L === 'en'
                            ? dir.labelEn || `For ${dir.destination}`
                            : L === 'ja'
                            ? dir.labelJa || (dir.destination ? `${dir.destination}方面` : dir.labelZh)
                            : dir.labelZh || `往 ${dir.destination}`;
                          const pNum = dir.platform ? (L === 'en' ? `P${String(dir.platform).replace(/番線$/, '')}` : `${String(dir.platform).replace(/番線$/, '')}番線`) : '';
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
                        {tr(L, '單線 ›', '路線 ›', 'Line ›')}
                      </button>
                    </div>
                    {dc.terminiSummary && (
                      <div className="tt-dir-termini-pill" title={dc.terminiSummary}>
                        {tr(L, `終點：${dc.terminiSummary}`, `終着：${dc.terminiSummary}`, `Termini: ${dc.terminiSummary}`)}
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
                    {tr(L, '🧭 全方向分組', '🧭 全方面別', '🧭 All Dirs')}
                  </button>
                )}
                {(activeLine.directions || []).map((dir) => {
                  const active = !singleAllDirs && dir.dirId === activeDir?.dirId;
                  const dirLbl = L === 'en'
                    ? `${dir.labelEn} (P${dir.platform})`
                    : `${dir.labelJa || dir.labelZh} (${dir.platform}番線)`;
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
                      {dirLbl}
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
                    ★ {tr(L, '僅看特別・臨時/他終點', '臨時・他終点のみ', 'Special / Alt Termini')}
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
                            ▸ {L === 'en' ? dir.labelEn : dir.labelJa || dir.labelZh}
                          </span>
                          {dir.platform && (
                            <span className="tt-plat num" style={{ borderColor: lineCol, color: getContrastTextColor(lineCol) === '#0f172a' ? '#334155' : lineCol }}>
                              {L === 'en' ? `P${dir.platform}` : `${dir.platform}番線`}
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

