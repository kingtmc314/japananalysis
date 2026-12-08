import { useMemo, useState } from 'react';
import { ArrowLeft, Clock, Crosshair, Map as MapIcon, MapPin, TrainFront, X } from 'lucide-react';
import { normalizeLang, tr } from '../utils/i18n';
import { getContrastTextColor } from '../utils/jpRailTimetable';

function formatRunDuration(mins, lang) {
  const m = Math.max(0, Math.round(mins || 0));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (lang === 'en') return h > 0 ? `${h}h ${rem}m` : `${rem}m`;
  if (lang === 'ja') return h > 0 ? `${h}時間${rem}分` : `${rem}分`;
  return h > 0 ? `${h}小時${rem}分` : `${rem}分`;
}

function formatOffsetLabel(elapsedMin, lang) {
  const m = Math.max(0, Math.round(elapsedMin || 0));
  if (m === 0) return '';
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (lang === 'en') return h > 0 ? `+${h}h ${rem}m` : `+${rem}m`;
  if (lang === 'ja') return h > 0 ? `+${h}時間${rem}分` : `+${rem}分`;
  return h > 0 ? `+${h}小時${rem}分` : `+${rem}分`;
}

export default function TrainRunDetailCard({
  lang: langProp = 'zh',
  accentColor = '#ea580c',
  corridorTitle,
  scheduleBadge,
  trainTitle,
  stopPatternBadge,
  directionLabel,
  timeRangeStr,
  totalDurationMin,
  stopCount,
  passCount = 0,
  stops = [],
  backLabel,
  onBack,
  onCollapseToMap,
  onClose,
  onLocateOnMap,
  locateLabel,
  extraActionNode,
  onJumpToStation,
}) {
  const lang = normalizeLang(langProp);
  const [showPass, setShowPass] = useState(false);

  const visibleStops = useMemo(() => {
    if (showPass || passCount === 0) return stops;
    return stops.filter((s) => s.isStop !== false);
  }, [stops, showPass, passCount]);

  const effectiveStopCount = Number.isFinite(stopCount)
    ? stopCount
    : stops.filter((s) => s.isStop !== false).length;

  const safeAccent = accentColor || '#ea580c';
  const heroTextCol = getContrastTextColor(safeAccent) === '#0f172a' ? '#0f172a' : '#ffffff';
  const isLightHeroText = heroTextCol === '#ffffff';
  const pillBg = isLightHeroText ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.12)';
  const subTextCol = isLightHeroText ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.85)';

  return (
    <div className="trd-container" style={{ '--trd-color': safeAccent }}>
      {(onBack || onCollapseToMap || onClose) && (
        <div className="trd-topbar">
          <div className="trd-topbar-left">
            {onBack && (
              <button type="button" className="trd-back-btn" onClick={onBack}>
                <ArrowLeft size={12} />
                <span>{backLabel || tr(lang, '返回車站', '駅に戻る', 'Back')}</span>
              </button>
            )}
            <span className="trd-topbar-title">
              <TrainFront size={13} color="#0b5cab" />
              <span>{tr(lang, '車次完整詳情', '列車詳細・停車駅', 'Train Full Details')}</span>
            </span>
          </div>
          <div className="trd-topbar-right">
            {onCollapseToMap && (
              <button type="button" className="trd-map-btn" onClick={onCollapseToMap}>
                <MapIcon size={12} />
                <span>{tr(lang, '縮細睇地圖', '地図を見る', 'Map View')}</span>
              </button>
            )}
            {onClose && (
              <button
                type="button"
                className="trd-close-btn"
                onClick={onClose}
                aria-label={tr(lang, '關閉', '閉じる', 'Close')}
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      )}

      <div
        className="trd-hero"
        style={{
          background: `linear-gradient(135deg, ${safeAccent} 0%, ${safeAccent}dd 100%)`,
          color: heroTextCol,
        }}
      >
        <div className="trd-hero-row1">
          <span className="trd-hero-corridor" style={{ color: subTextCol }}>
            {corridorTitle}
          </span>
          <span className="trd-hero-pill" style={{ background: pillBg, color: heroTextCol }}>
            {scheduleBadge || tr(lang, '官方運行時刻', '運行時刻表', 'Official Schedule')}
          </span>
        </div>

        <div className="trd-hero-row2">
          <span className="trd-hero-train">{trainTitle}</span>
          {stopPatternBadge && (
            <span className="trd-hero-pill" style={{ background: pillBg, color: heroTextCol }}>
              {stopPatternBadge}
            </span>
          )}
        </div>

        <div className="trd-hero-row3" style={{ color: subTextCol }}>
          <span>{directionLabel}</span>
          {timeRangeStr && <span className="trd-hero-timerange num">{timeRangeStr}</span>}
        </div>
      </div>

      <div className="trd-meta-row">
        {Number.isFinite(totalDurationMin) && (
          <span className="trd-meta-pill num">
            <Clock size={11} color="#475569" />
            <span>{formatRunDuration(totalDurationMin, lang)}</span>
          </span>
        )}
        <span className="trd-meta-pill num">
          <span>
            🚉 {tr(lang, `停靠 ${effectiveStopCount} 站`, `停車 ${effectiveStopCount} 駅`, `${effectiveStopCount} stops`)}
          </span>
        </span>
        <span className="trd-meta-pill">
          <span>
            📍{' '}
            {passCount === 0
              ? tr(lang, '各站停靠', '各駅停車', 'All Stops')
              : tr(lang, `通過 ${passCount} 站`, `通過 ${passCount} 駅`, `${passCount} pass`)}
          </span>
        </span>
        {passCount > 0 && (
          <button
            type="button"
            className={`trd-pass-toggle ${showPass ? 'active' : ''}`}
            onClick={() => setShowPass((p) => !p)}
          >
            {showPass
              ? tr(lang, '僅看停靠站', '停車駅のみ', 'Stops only')
              : tr(lang, `顯示通過站 (+${passCount})`, `通過駅表示 (+${passCount})`, `Show pass (+${passCount})`)}
          </button>
        )}
      </div>

      {(onLocateOnMap || extraActionNode) && (
        <div className="trd-cta-row">
          {onLocateOnMap && (
            <button type="button" className="trd-locate-btn" onClick={onLocateOnMap}>
              <Crosshair size={12} />
              <span>{locateLabel || tr(lang, '地圖定位此班次', '地図でこの列車を定位', 'Locate Train on Map')}</span>
            </button>
          )}
          {extraActionNode}
        </div>
      )}

      <div className="trd-timeline">
        {visibleStops.map((s, idx) => {
          const isPass = s.isStop === false;
          const isOrigin = Boolean(s.isOrigin || idx === 0);
          const isTerminus = Boolean(s.isTerminus || idx === visibleStops.length - 1);
          const st = s.status || 'upcoming';
          const isPrev = st === 'prev';
          const isActive = st === 'next' || st === 'current';
          const isPassed = st === 'passed';

          const cardCls = [
            'trd-stop-card',
            isPassed ? 'is-passed' : '',
            isPrev ? 'is-prev' : '',
            isActive ? 'is-active' : '',
            isPass ? 'is-pass' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const dotCls = [
            'trd-dot',
            isActive ? 'solid' : 'hollow',
            isPassed ? 'passed' : '',
            isOrigin ? 'origin' : '',
            isTerminus ? 'terminus' : '',
            isPass ? 'pass' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const displayName =
            lang === 'en' && s.nameEn
              ? s.nameEn
              : s.name;
          const offsetTxt = formatOffsetLabel(s.elapsedMin, lang);
          const timeSuffix = isPass
            ? tr(lang, '通', '通', 'pass')
            : isTerminus
            ? tr(lang, '抵', '着', 'arr')
            : tr(lang, '發', '発', 'dep');

          const rawPlat = s.platNum != null
            ? lang === 'en'
              ? `P${s.platNum}`
              : `${s.platNum}番線`
            : s.platform || '';

          return (
            <div key={s.id || `${s.name}_${idx}`} className="trd-stop-row">
              <span className={dotCls} />
              <button
                type="button"
                className={cardCls}
                disabled={!onJumpToStation || !Number.isFinite(s.lat)}
                onClick={() => Number.isFinite(s.lat) && onJumpToStation?.(s)}
              >
                <div className="trd-card-main">
                  <div className="trd-card-title">
                    <span className="trd-st-name">{displayName}</span>
                    {isOrigin && (
                      <span className="trd-pill origin">{tr(lang, '起點', '始発', 'Origin')}</span>
                    )}
                    {isTerminus && (
                      <span className="trd-pill terminus">{tr(lang, '終點', '終着', 'Terminus')}</span>
                    )}
                    {isPrev && (
                      <span className="trd-pill prev">{tr(lang, '上一站', '前の駅', 'Prev')}</span>
                    )}
                    {st === 'next' && (
                      <span className="trd-pill next">{tr(lang, '下一站', '次の駅', 'Next')}</span>
                    )}
                    {st === 'current' && (
                      <span className="trd-pill next">{tr(lang, '本站', '当駅', 'Here')}</span>
                    )}
                    {isPassed && !isOrigin && (
                      <span className="trd-pill passed">{tr(lang, '已過站', '通過済', 'Passed')}</span>
                    )}
                    {isPass && (
                      <span className="trd-pill pass">{tr(lang, '通過', '通過', 'Pass')}</span>
                    )}
                  </div>
                  {(rawPlat || offsetTxt || s.xfer) && (
                    <div className="trd-card-sub">
                      {!isPass && rawPlat && <span className="trd-plat-pill num">{rawPlat}</span>}
                      {offsetTxt && <span className="trd-offset num">{offsetTxt}</span>}
                      {!isPass && s.xfer && !offsetTxt && <span className="trd-xfer">{s.xfer}</span>}
                    </div>
                  )}
                </div>

                <div className="trd-time-col num">
                  <span className="trd-time-val">{s.timeStr}</span>
                  <span className="trd-time-sfx">{timeSuffix}</span>
                </div>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
