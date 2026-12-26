import { useEffect, useState } from 'react';
import { CloudRain, CloudSun, MapPin, RefreshCw, X } from 'lucide-react';
import { JP_PREFECTURES, PREF_BY_ID } from '../data/jpData';
import { fetchPrefectureForecast, wmoCodeLabel } from '../services/jpRealtimeApi';
import { getAqiBadgeStyle } from '../utils/metrics';
import { normalizeLang, tr } from '../utils/i18n';
import { formatIsoToJst } from '../utils/jpRailTimetable';

export default function WeatherForecastDrawer({
  lang,
  liveData,
  overlays,
  onToggleRainRadar,
  onRefreshWeather,
  onFocusPoi,
  onClose,
}) {
  const L = normalizeLang(lang);
  const [tab, setTab] = useState('forecast'); // 'forecast' | 'extremes' | 'warnings'
  const [selectedPrefId, setSelectedPrefId] = useState(13);
  const [forecastState, setForecastState] = useState({ prefId: null, data: null });

  useEffect(() => {
    let active = true;
    fetchPrefectureForecast(selectedPrefId)
      .then((d) => {
        if (active) setForecastState({ prefId: selectedPrefId, data: d });
      })
      .catch(() => {
        if (active) setForecastState({ prefId: selectedPrefId, data: null });
      });
    return () => {
      active = false;
    };
  }, [selectedPrefId]);

  const forecast = forecastState.prefId === selectedPrefId ? forecastState.data : null;
  const loadingFc = forecastState.prefId !== selectedPrefId;

  const pref = PREF_BY_ID[selectedPrefId] || PREF_BY_ID[13];
  const amedasPref = liveData?.amedas?.byPref?.[selectedPrefId];
  const aqiPref = liveData?.aqiByPref?.[selectedPrefId];
  const aqiBadge = getAqiBadgeStyle(aqiPref?.usAqi);
  const extremes = liveData?.amedas?.extremes || {};
  const amedasTimeJst = liveData?.status?.amedasTime
    ? formatIsoToJst(liveData.status.amedasTime, { withDate: false })
    : '';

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
            {tr(L, '日本氣象廳 JMA · AMeDAS 實況 & 7 日預報', '気象庁 JMA・アメダス実況＆週間予報', 'JMA AMeDAS & 7-Day Forecast')}
            {amedasTimeJst && <span className="num" style={{ fontSize: 10, opacity: 0.85 }}>({amedasTimeJst})</span>}
          </span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" className="btn btn-sm" onClick={onRefreshWeather} style={{ padding: '2px 6px' }} title={tr(L, '重新整理', '更新', 'Refresh')}>
              <RefreshCw size={12} />
            </button>
            <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
              <X size={14} />
            </button>
          </div>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16 }}>
          {tr(L, '🌦️ 日本實時氣象、雷達與一週預報', '🌦️ 日本の天気実況・レーダー・週間予報', '🌦️ Japan Weather, Radar & Forecast')}
        </h2>

        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 8, alignItems: 'center' }}>
          {[
            { id: 'forecast', zh: '47縣9日預報', ja: '47都道府県9日予報', en: '9-Day Forecast' },
            { id: 'history', zh: '過去7日歷史', ja: '過去7日履歴', en: 'Past 7 Days' },
            { id: 'extremes', zh: '全國極值榜', ja: '全国極値ランキング', en: 'Extremes' },
            { id: 'warnings', zh: `警報 (${warningsList.length})`, ja: `警報 (${warningsList.length})`, en: `Warnings (${warningsList.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              className={`pill-btn ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
              style={{ fontSize: 10.8, padding: '2px 8px' }}
            >
              {tr(L, t.zh, t.ja, t.en)}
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
            }}
          >
            <CloudRain size={10} />{' '}
            {overlays?.rain_radar
              ? tr(L, '雷達 ON', 'レーダー ON', 'Radar ON')
              : tr(L, '開降水雷達', '降水レーダー', 'Rain Radar')}
          </button>
        </div>
      </div>

      <div className="inspector-body">
        {(tab === 'forecast' || tab === 'history') && (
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
                    {p.code}{' '}
                    {L === 'en'
                      ? `${p.name_en} (${p.capital_en})`
                      : L === 'ja'
                      ? `${p.name_ja || p.name_zh}（${p.capital_ja || p.capital_zh}）`
                      : `${p.name_zh}（${p.capital_zh}）`}
                  </option>
                ))}
              </select>
            </div>

            {tab === 'forecast' && (
              <>
                {/* Live AMeDAS + AQI snapshot card */}
                <div className="stat-grid">
                  <div className="stat-card">
                    <div className="stat-card-label">{tr(L, 'JMA 測站實測 (AMeDAS)', '気象庁 実測値 (AMeDAS)', 'JMA Measured')}</div>
                    <div className="stat-card-val num">
                      {amedasPref?.temp != null ? `${amedasPref.temp.toFixed(1)}°C` : '—'}
                    </div>
                    <div className="stat-card-meta">
                      {amedasPref?.kjName || (L === 'ja' ? pref.capital_ja || pref.capital_zh : pref.capital_zh)}
                      {amedasTimeJst ? ` · ${amedasTimeJst}` : ''}
                    </div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-card-label">{tr(L, '1h雨量 / 風速', '1時間降水量・風速', 'Rain 1h / Wind')}</div>
                    <div className="stat-card-val num" style={{ fontSize: 14 }}>
                      {amedasPref?.rain1h != null ? `${amedasPref.rain1h.toFixed(1)}mm` : '0mm'} ·{' '}
                      {amedasPref?.wind != null ? `${amedasPref.wind.toFixed(1)}m/s` : '—'}
                    </div>
                    <div className="stat-card-meta">
                      {amedasPref?.snow != null && amedasPref.snow > 0
                        ? `${tr(L, '積雪', '積雪', 'Snow')} ${amedasPref.snow}cm`
                        : amedasTimeJst || 'AMeDAS LIVE'}
                    </div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-card-label">{tr(L, '空氣質素 (AQI / PM2.5)', '大気質 (AQI / PM2.5)', 'Air Quality')}</div>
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
                    <div className="stat-card-label">{tr(L, 'JMA 預報摘要', '気象庁概況', 'JMA Outlook')}</div>
                    <div style={{ fontSize: 11.5, fontWeight: 600, color: '#0f172a', marginTop: 2 }}>
                      {forecast?.jmaHeadline || (loadingFc ? tr(L, '載入中…', '読込中…', 'Loading…') : `${pref.capital_zh} ${tr(L, '氣象台', '気象台', 'Obs')}`)}
                    </div>
                  </div>
                </div>

                {/* 9-day forecast grid */}
                <div style={{ fontSize: 10.5, color: '#64748b' }}>
                  {tr(L, '來源區分：上方溫度為 JMA AMeDAS 實測；下方 9 日預報為 Open-Meteo 數值模式。', '出典区分：上段は気象庁AMeDAS実測値、下段の9日予報はOpen-Meteo数値モデル。', 'Source distinction: top card is JMA AMeDAS measured; 9-day cards are Open-Meteo model forecast.')}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {(forecast?.daily || []).map((day, idx) => {
                    const wm = wmoCodeLabel(day.weatherCode);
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
                              {idx === 0 ? tr(L, '今日', '今日', 'Today') : `D+${idx} · ${day.date.slice(5)}`} · {tr(L, wm.zh, wm.ja || wm.zh, wm.en)}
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
              </>
            )}

            {tab === 'history' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 11, color: '#475569', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '6px 9px' }}>
                  📆 {tr(L, '過去 7 日氣象紀錄（Open-Meteo 近期模式再分析，非測站實測）', '過去7日間の気象履歴（Open-Meteo モデル解析・測站実測ではありません）', 'Past 7-day weather history (Open-Meteo model archive, not station gauge)')}
                </div>
                {(forecast?.history || []).map((day) => {
                  const wm = wmoCodeLabel(day.weatherCode);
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
                            {day.date} · {tr(L, wm.zh, wm.ja || wm.zh, wm.en)}
                          </div>
                          <div className="num" style={{ fontSize: 10.5, color: '#64748b' }}>
                            🌧️ {day.rainSum != null ? `${day.rainSum.toFixed(1)} mm` : '0 mm'} · 💨 {day.windMax != null ? `${Math.round(day.windMax)} km/h` : '—'}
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
            )}
          </div>
        )}

        {tab === 'extremes' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[
              { titleZh: '🔥 全國最高溫 Top 5', titleJa: '🔥 全国最高気温 Top 5', titleEn: '🔥 Hottest Stations', list: extremes.hottest, val: (s) => `${s.temp?.toFixed(1)}°C`, color: '#dc2626' },
              { titleZh: '❄️ 全國最低溫 Top 5', titleJa: '❄️ 全国最低気温 Top 5', titleEn: '❄️ Coldest Stations', list: extremes.coldest, val: (s) => `${s.temp?.toFixed(1)}°C`, color: '#0284c7' },
              { titleZh: '🌧️ 全國1小時強降雨 Top 5', titleJa: '🌧️ 1時間降水量 Top 5', titleEn: '🌧️ Wettest (1h)', list: extremes.wettest, val: (s) => `${s.rain1h?.toFixed(1)} mm`, color: '#1d4ed8' },
              { titleZh: '⛄ 全國積雪深度 Top 5', titleJa: '⛄ 積雪深 Top 5', titleEn: '⛄ Deepest Snow', list: extremes.snowiest, val: (s) => `${Math.round(s.snow)} cm`, color: '#4f46e5' },
              { titleZh: '💨 全國強風觀測 Top 5', titleJa: '💨 最大風速 Top 5', titleEn: '💨 Windiest Stations', list: extremes.windiest, val: (s) => `${s.wind?.toFixed(1)} m/s`, color: '#0d9488' },
            ].map((grp) => (
              <div key={grp.titleZh} className="stat-card" style={{ padding: '9px 10px' }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: grp.color, marginBottom: 6 }}>
                  {tr(L, grp.titleZh, grp.titleJa, grp.titleEn)}
                </div>
                {!grp.list?.length ? (
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    {tr(L, '目前無顯著降雨 / 積雪紀錄', '現在、特筆すべき観測記録はありません', 'No significant readings at this hour')}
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
                ✅ {tr(L, '目前全國無特別警報或警報級氣象威脅', '現在、全国で特別警報・警報は発表されていません', 'All 47 prefectures free of severe warnings')}
              </div>
            ) : (
              warningsList.map((w) => {
                const p = PREF_BY_ID[w.prefId];
                if (!p) return null;
                return (
                  <div key={w.prefId} className="stat-card" style={{ padding: '8px 10px' }}>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>
                      {L === 'en' ? p.name_en : L === 'ja' ? p.name_ja || p.name_zh : p.name_zh}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                      {w.special.map((s) => (
                        <span key={s.code} style={{ background: '#7f1d1d', color: '#fff', fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 4 }}>
                          {L === 'en' ? s.en || s.label : s.label}
                        </span>
                      ))}
                      {w.warnings.map((s) => (
                        <span key={s.code} style={{ background: '#fef2f2', color: '#dc2626', fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 4 }}>
                          {L === 'en' ? s.en || s.label : s.label}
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
