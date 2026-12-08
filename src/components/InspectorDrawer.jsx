import {
  Activity,
  Check,
  GitCompareArrows,
  LocateFixed,
  Plus,
  TrainFront,
  X,
} from 'lucide-react';
import { REGION_BY_ID } from '../data/jpData';
import { SHINKANSEN_STATION_LIST } from '../data/shinkansenData';
import { formatJpy, getAqiBadgeStyle, getShindoMeta } from '../utils/metrics';

export default function InspectorDrawer({
  lang,
  entity,
  prefectures,
  compareIds,
  onToggleCompare,
  onSelectPrefecture,
  onSelectShinkansenStation,
  onSimulateLocation,
  onOpenWeatherForPref,
  onOpenCompareView,
  onClose,
  liveData,
}) {
  const isZh = lang === 'zh';
  if (!entity) return null;

  const prefId = entity.id;
  const isCompared = compareIds.includes(prefId);
  const region = REGION_BY_ID[entity.regionId];
  const aqiBadge = getAqiBadgeStyle(entity.liveAqi);
  const warnings = liveData?.warningsByPref?.[prefId];
  const stations = SHINKANSEN_STATION_LIST.filter((s) => s.prefId === prefId);
  const recentQuakes = (liveData?.quakes || []).filter((q) => q.prefIds?.includes(prefId)).slice(0, 3);

  const getRank = (field) => {
    if (entity[field] == null) return null;
    const sorted = [...prefectures].filter((p) => p[field] != null).sort((a, b) => b[field] - a[field]);
    const idx = sorted.findIndex((p) => p.id === prefId);
    return idx >= 0 ? `#${idx + 1}/47` : null;
  };

  return (
    <aside className="inspector" aria-label="Japan Prefecture Inspector">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ color: region?.color || '#0b5cab', fontWeight: 700 }}>
            {region ? (isZh ? `${region.name_zh}地區` : region.name_en) : ''} · JIS {entity.code}
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
            <X size={14} />
          </button>
        </div>

        <h2 className="inspector-title">
          {isZh ? entity.name_zh : entity.name_en}{' '}
          <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-muted)' }}>
            ({isZh ? `縣廳：${entity.capital_zh}` : entity.capital_en})
          </span>
        </h2>
        <div className="inspector-subtitle">{isZh ? entity.highlights_zh : entity.highlights_en}</div>

        <div className="inspector-actions">
          <button
            type="button"
            className={`btn btn-sm ${isCompared ? 'btn-active' : 'btn-primary'}`}
            onClick={() => onToggleCompare(prefId)}
          >
            {isCompared ? <Check size={12} /> : <Plus size={12} />}
            <span>{isCompared ? (isZh ? '已加入比較' : 'Compared') : isZh ? '加入比較' : 'Compare'}</span>
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onSimulateLocation?.({ lat: entity.lat, lng: entity.lng, label: entity.name_zh })}
          >
            <LocateFixed size={12} /> {isZh ? '模擬在此位置' : 'Simulate Here'}
          </button>
          <button type="button" className="btn btn-sm" onClick={onOpenCompareView}>
            <GitCompareArrows size={12} /> {isZh ? '比較頁' : 'Compare View'}
          </button>
        </div>
      </div>

      <div className="inspector-body">
        {/* Live Weather & Warnings */}
        <div className="live-strip" style={{ marginBottom: 10 }}>
          <div className="live-card">
            <div className="live-card-label">{isZh ? '實時氣溫' : 'Temp'}</div>
            <div className="live-card-value num">
              {entity.liveTemp != null ? `${entity.liveTemp.toFixed(1)}°C` : '—'}
            </div>
          </div>
          <div className="live-card">
            <div className="live-card-label">{isZh ? '1h雨/積雪' : 'Rain/Snow'}</div>
            <div className="live-card-value num" style={{ fontSize: 13 }}>
              {entity.liveRain1h != null ? `${entity.liveRain1h.toFixed(1)}mm` : '0mm'}
              {entity.liveSnow > 0 ? ` / ${Math.round(entity.liveSnow)}cm` : ''}
            </div>
          </div>
          <div className="live-card">
            <div className="live-card-label">AQI</div>
            <div className="live-card-value">
              <span style={{ background: aqiBadge.bg, color: aqiBadge.color, padding: '1px 6px', borderRadius: 5, fontSize: 11 }}>
                {aqiBadge.label}
              </span>
            </div>
          </div>
        </div>

        {/* Active JMA Warnings for this Prefecture */}
        {warnings && ((warnings.special?.length || 0) + (warnings.warnings?.length || 0) > 0) && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: 8, marginBottom: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#dc2626', marginBottom: 4 }}>
              ⚠️ {isZh ? '氣象廳生效警報' : 'Active JMA Warnings'}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {warnings.special.map((s) => (
                <span key={s.code} style={{ background: '#7f1d1d', color: '#fff', fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 4 }}>
                  {s.label}
                </span>
              ))}
              {warnings.warnings.map((s) => (
                <span key={s.code} style={{ background: '#fee2e2', color: '#dc2626', fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 4 }}>
                  {s.label}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Core Prefecture Stats */}
        <div className="stat-grid">
          <div className="stat-card">
            <div className="stat-card-label">{isZh ? '總人口' : 'Population'}</div>
            <div className="stat-card-val num">{(entity.population / 10000).toFixed(1)}萬</div>
            <div className="stat-card-meta">全國 {getRank('population')}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">{isZh ? '人口密度' : 'Density'}</div>
            <div className="stat-card-val num">{entity.density.toLocaleString()}/km²</div>
            <div className="stat-card-meta">面積 {entity.areaKm2.toLocaleString()} km²</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">{isZh ? '家戶年收中位' : 'Household Income'}</div>
            <div className="stat-card-val num">¥{entity.medianIncome}萬</div>
            <div className="stat-card-meta">全國 {getRank('medianIncome')}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">{isZh ? '1LDK 月租行情' : '1LDK Rent'}</div>
            <div className="stat-card-val num">{formatJpy(entity.rent1LDK)}</div>
            <div className="stat-card-meta">住宅地價 ¥{entity.landPrice}萬/m²</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">{isZh ? '地震警戒指數' : 'Seismic Index'}</div>
            <div className="stat-card-val num" style={{ color: entity.seismicRisk >= 75 ? '#dc2626' : '#0f172a' }}>
              {entity.seismicRisk}/100
            </div>
            <div className="stat-card-meta">高齡化 {entity.agingRate}%</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">{isZh ? '宜居綜合分數' : 'Livability'}</div>
            <div className="stat-card-val num" style={{ color: '#0b5cab' }}>{entity.livabilityScore}/100</div>
            <div className="stat-card-meta">全國 {getRank('livabilityScore')}</div>
          </div>
        </div>

        {/* Recent Earthquakes affecting this prefecture */}
        {recentQuakes.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <div className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <Activity size={12} color="#dc2626" /> {isZh ? '近期波及此縣市地震' : 'Recent Quakes in Prefecture'}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {recentQuakes.map((q) => {
                const sm = getShindoMeta(q.maxScale);
                return (
                  <div key={q.id} className="stat-card" style={{ padding: '6px 9px', display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                    <span>{q.hypocenter} (M{q.magnitude})</span>
                    <span style={{ background: sm.bg, color: sm.color, padding: '0 6px', borderRadius: 999, fontWeight: 700, fontSize: 10 }}>
                      {sm.zh}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Shinkansen Stations in Prefecture */}
        {stations.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <div className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <TrainFront size={12} color="#0066cc" /> {isZh ? `縣內新幹線車站 (${stations.length})` : `Shinkansen Stations (${stations.length})`}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {stations.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="pill-btn"
                  style={{ fontSize: 11 }}
                  onClick={() => onSelectShinkansenStation(s.id)}
                >
                  🚄 {s.zh}
                </button>
              ))}
            </div>
          </div>
        )}

        <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button type="button" className="btn btn-sm" onClick={() => onOpenWeatherForPref?.(prefId)}>
            {isZh ? '查看 7 天預報' : '7-Day Forecast'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onSelectPrefecture(prefId === 13 ? 27 : 13)}
          >
            {isZh ? (prefId === 13 ? '切換至大阪府' : '快速跳轉東京都') : 'Switch Tokyo/Osaka'}
          </button>
        </div>
      </div>
    </aside>
  );
}
