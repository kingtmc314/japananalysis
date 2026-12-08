import { useEffect, useState } from 'react';
import { CloudRain, CloudSun, Flame, MapPin, RefreshCw, Snowflake, Wind, X } from 'lucide-react';
import { JP_PREFECTURES, PREF_BY_ID } from '../data/jpData';
import { fetchPrefectureForecast, wmoCodeLabel } from '../services/jpRealtimeApi';
import { getAqiBadgeStyle } from '../utils/metrics';

export default function WeatherForecastDrawer({
  lang,
  liveData,
  overlays,
  onToggleRainRadar,
  onRefreshWeather,
  onFocusPoi,
  onClose,
}) {
  const isZh = lang === 'zh';
  const [tab, setTab] = useState('forecast'); // 'forecast' | 'extremes' | 'warnings'
  const [selectedPrefId, setSelectedPrefId] = useState(13);
  const [forecast, setForecast] = useState(null);
  const [loadingFc, setLoadingFc] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingFc(true);
    fetchPrefectureForecast(selectedPrefId)
      .then((d) => {
        if (active) setForecast(d);
      })
      .finally(() => {
        if (active) setLoadingFc(false);
      });
    return () => {
      active = false;
    };
  }, [selectedPrefId]);

  const pref = PREF_BY_ID[selectedPrefId] || PREF_BY_ID[13];
  const amedasPref = liveData?.amedas?.byPref?.[selectedPrefId];
  const aqiPref = liveData?.aqiByPref?.[selectedPrefId];
  const aqiBadge = getAqiBadgeStyle(aqiPref?.usAqi);
  const extremes = liveData?.amedas?.extremes || {};

  const warningsList = Object.values(liveData?.warningsByPref || {})
    .filter((w) => (w.special?.length || 0) + (w.warnings?.length || 0) > 0)
    .sort((a, b) => b.maxSev - a.maxSev);

  return (
    <aside className="inspector" aria-label="JMA Weather Forecast & AMeDAS Extremes">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#0284c7', fontWeight: 700 }}>
            <CloudSun size={13} />
            {isZh ? '日本氣象廳 JMA · AMeDAS 實況 & 7 日預報' : 'JMA AMeDAS & 7-Day Forecast'}
          </span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" className="btn btn-sm" onClick={onRefreshWeather} style={{ padding: '2px 6px' }} title="Refresh">
              <RefreshCw size={12} />
            </button>
            <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
              <X size={14} />
            </button>
          </div>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16 }}>
          {isZh ? '🌦️ 日本實時氣象、雷達與一週預報' : '🌦️ Japan Weather, Radar & Forecast'}
        </h2>

        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 8, alignItems: 'center' }}>
          {[
            { id: 'forecast', zh: '47縣7日預報', en: '7-Day Forecast' },
            { id: 'extremes', zh: '全國極值榜', en: 'Extremes' },
            { id: 'warnings', zh: `警報一覽 (${warningsList.length})`, en: `Warnings (${warningsList.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              className={`pill-btn ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
              style={{ fontSize: 10.8, padding: '2px 8px' }}
            >
              {isZh ? t.zh : t.en}
            </button>
          ))}
          <button
            type="button"
            className={`pill-btn ${overlays?.rain_radar ? 'active' : ''}`}
            onClick={onToggleRainRadar}
            style={{
              marginLeft: 'auto',
              fontSize: 10.5,
              padding: '2px 8px',
              borderColor: overlays?.rain_radar ? '#0284c7' : undefined,
              color: overlays?.rain_radar ? '#0284c7' : undefined,
            }}
          >
            <CloudRain size={10} /> {overlays?.rain_radar ? (isZh ? '雷達 ON' : 'Radar ON') : (isZh ? '開降水雷達' : 'Rain Radar')}
          </button>
        </div>
      </div>

      <div className="inspector-body">
        {tab === 'forecast' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <select
                className="slot-select"
                value={selectedPrefId}
                onChange={(e) => setSelectedPrefId(Number(e.target.value))}
                style={{ flex: 1 }}
              >
                {JP_PREFECTURES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} {isZh ? `${p.name_zh}（${p.capital_zh}）` : `${p.name_en} (${p.capital_en})`}
                  </option>
                ))}
              </select>
            </div>

            {/* Live AMeDAS + AQI snapshot card */}
            <div className="stat-grid">
              <div className="stat-card">
                <div className="stat-card-label">{isZh ? '實時氣溫 (AMeDAS)' : 'Live Temp'}</div>
                <div className="stat-card-val num">
                  {amedasPref?.temp != null ? `${amedasPref.temp.toFixed(1)}°C` : '—'}
                </div>
                <div className="stat-card-meta">{amedasPref?.kjName || pref.capital_zh}</div>
              </div>
              <div className="stat-card">
                <div className="stat-card-label">{isZh ? '1h雨量 / 風速' : 'Rain 1h / Wind'}</div>
                <div className="stat-card-val num" style={{ fontSize: 14 }}>
                  {amedasPref?.rain1h != null ? `${amedasPref.rain1h.toFixed(1)}mm` : '0mm'} ·{' '}
                  {amedasPref?.wind != null ? `${amedasPref.wind.toFixed(1)}m/s` : '—'}
                </div>
                <div className="stat-card-meta">
                  {amedasPref?.snow != null && amedasPref.snow > 0 ? `積雪 ${amedasPref.snow}cm` : 'AMeDAS LIVE'}
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-card-label">{isZh ? '空氣質素 (AQI / PM2.5)' : 'Air Quality'}</div>
                <div className="stat-card-val num" style={{ fontSize: 14 }}>
                  <span style={{ background: aqiBadge.bg, color: aqiBadge.color, padding: '1px 6px', borderRadius: 6, fontSize: 12 }}>
                    {aqiBadge.label}
                  </span>
                </div>
                <div className="stat-card-meta">
                  PM2.5: {aqiPref?.pm25 != null ? `${aqiPref.pm25.toFixed(1)} µg/m³` : '—'}
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-card-label">{isZh ? 'JMA 預報摘要' : 'JMA Outlook'}</div>
                <div style={{ fontSize: 11.5, fontWeight: 600, color: '#0f172a', marginTop: 2 }}>
                  {forecast?.jmaHeadline || (loadingFc ? '載入中…' : `${pref.capital_zh} 氣象台`)}
                </div>
              </div>
            </div>

            {/* 7-day forecast grid */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {(forecast?.daily || []).map((day, idx) => {
                const wm = wmoCodeLabel(day.weatherCode, isZh);
                return (
                  <div
                    key={day.date}
                    className="stat-card"
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 10px' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 18 }}>{wm.icon}</span>
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>
                          {idx === 0 ? (isZh ? '今日' : 'Today') : day.date.slice(5)} · {isZh ? wm.zh : wm.en}
                        </div>
                        <div className="num" style={{ fontSize: 10.5, color: '#64748b' }}>
                          💧 {day.popMax ?? 0}% · 💨 {day.windMax != null ? `${Math.round(day.windMax)} km/h` : '—'}
                        </div>
                      </div>
                    </div>
                    <div className="num" style={{ fontSize: 12.5, fontWeight: 700 }}>
                      <span style={{ color: '#0284c7' }}>{day.tMin != null ? Math.round(day.tMin) : '—'}°</span>
                      <span style={{ color: '#94a3b8' }}> / </span>
                      <span style={{ color: '#dc2626' }}>{day.tMax != null ? Math.round(day.tMax) : '—'}°C</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'extremes' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[
              { titleZh: '🔥 全國最高溫 Top 5', titleEn: '🔥 Hottest Stations', list: extremes.hottest, val: (s) => `${s.temp?.toFixed(1)}°C`, icon: Flame, color: '#dc2626' },
              { titleZh: '❄️ 全國最低溫 Top 5', titleEn: '❄️ Coldest Stations', list: extremes.coldest, val: (s) => `${s.temp?.toFixed(1)}°C`, icon: Snowflake, color: '#0284c7' },
              { titleZh: '🌧️ 全國1小時強降雨 Top 5', titleEn: '🌧️ Wettest (1h)', list: extremes.wettest, val: (s) => `${s.rain1h?.toFixed(1)} mm`, icon: CloudRain, color: '#1d4ed8' },
              { titleZh: '⛄ 全國積雪深度 Top 5', titleEn: '⛄ Deepest Snow', list: extremes.snowiest, val: (s) => `${Math.round(s.snow)} cm`, icon: Snowflake, color: '#4f46e5' },
              { titleZh: '💨 全國強風觀測 Top 5', titleEn: '💨 Windiest Stations', list: extremes.windiest, val: (s) => `${s.wind?.toFixed(1)} m/s`, icon: Wind, color: '#0d9488' },
            ].map((grp) => (
              <div key={grp.titleZh} className="stat-card" style={{ padding: '9px 10px' }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: grp.color, marginBottom: 6 }}>
                  {isZh ? grp.titleZh : grp.titleEn}
                </div>
                {!grp.list?.length ? (
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    {isZh ? '目前無顯著降雨 / 積雪紀錄' : 'No significant readings at this hour'}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {grp.list.map((st, idx) => (
                      <div key={st.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
                        <span>
                          <strong className="num" style={{ color: '#64748b' }}>#{idx + 1}</strong> {st.kjName} ({st.enName})
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span className="num" style={{ fontWeight: 700, color: grp.color }}>{grp.val(st)}</span>
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: '1px 5px', fontSize: 10 }}
                            onClick={() => onFocusPoi({ ...st, category: 'amedas', zh: st.kjName }, 'amedas')}
                          >
                            <MapPin size={10} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === 'warnings' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {warningsList.length === 0 ? (
              <div className="stat-card" style={{ textAlign: 'center', fontSize: 12, color: '#15803d' }}>
                ✅ {isZh ? '目前全國無特別警報或警報級氣象威脅' : 'All 47 prefectures free of severe warnings'}
              </div>
            ) : (
              warningsList.map((w) => {
                const p = PREF_BY_ID[w.prefId];
                if (!p) return null;
                return (
                  <div key={w.prefId} className="stat-card" style={{ padding: '8px 10px' }}>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>{isZh ? p.name_zh : p.name_en}</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                      {w.special.map((s) => (
                        <span key={s.code} style={{ background: '#7f1d1d', color: '#fff', fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 4 }}>
                          {s.label}
                        </span>
                      ))}
                      {w.warnings.map((s) => (
                        <span key={s.code} style={{ background: '#fef2f2', color: '#dc2626', fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 4 }}>
                          {s.label}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
