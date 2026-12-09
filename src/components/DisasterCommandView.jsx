import { Activity, AlertTriangle, CloudRain, Flame, Plane, Satellite, ShieldAlert, Waves, Zap } from 'lucide-react';
import { JP_NUCLEAR_PLANTS } from '../data/jpPoisData';
import { normalizeLang, pickName, tr, zhToJaText } from '../utils/i18n';
import { formatIsoToJst } from '../utils/jpRailTimetable';
import { getShindoMeta, getVolcanoLevelStyle } from '../utils/metrics';

export default function DisasterCommandView({
  lang,
  prefectures,
  liveData,
  geoSeismicData,
  cityLive,
  onInspectOnMap,
  onOpenHazardMap,
}) {
  const L = normalizeLang(lang);
  const quakes = liveData?.quakes || [];
  const latestQuake = quakes[0];
  const elevatedVolcanoes = (liveData?.volcanoes || []).filter((v) => v.alertLevel >= 2);
  const warningsArr = Object.values(liveData?.warningsByPref || {});
  const warnPrefs = warningsArr.filter((w) => (w.special?.length || 0) + (w.warnings?.length || 0) > 0);
  const railAlerts = cityLive?.railAlerts || [];
  const tepco = cityLive?.tepcoPower;
  const metarMap = cityLive?.airportsMetar || {};
  const ifrCount = Object.values(metarMap).filter((m) => m.fltCat === 'IFR' || m.fltCat === 'LIFR').length;

  return (
    <div className="page-scroll">
      <div className="page-container">
        <div className="page-header">
          <div>
            <h2 className="page-title">
              {tr(L, '🇯🇵 日本全國防災・基礎設施實時戰情中心', '🇯🇵 日本全国 防災・インフラ リアルタイム戦況センター', '🇯🇵 Japan Disaster & Infrastructure Command Center')}
            </h2>
            <p className="page-desc">
              {tr(
                L,
                '整合 P2P地震情報、氣象廳 117 活火山、47 都道府縣氣象特別警報、17 核電廠、東京電力需給與 22 大機場 METAR 狀態。',
                'P2P地震情報、気象庁 117活火山、47都道府県 警報、17原発、東京電力需給、主要空港 METAR を統合監視。',
                'Nationwide Command Center: P2PQuake, 117 Volcanoes, JMA Warnings, 17 Nuclear Sites, TEPCO Grid & 22 Airport METAR.'
              )}
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button type="button" className="btn btn-sm" onClick={() => onOpenHazardMap('hazard_tsunami')}>
              <Waves size={12} color="#0284c7" /> {tr(L, '國土地理院 海嘯浸水圖', '国土地理院 津波浸水図', 'GSI Tsunami Map')}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => onOpenHazardMap('hazard_flood')}>
              <CloudRain size={12} color="#2563eb" /> {tr(L, '國土地理院 洪水災害圖', '国土地理院 洪水ハザード', 'GSI Flood Map')}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => onOpenHazardMap('himawari')}>
              <Satellite size={12} color="#7c3aed" /> {tr(L, '向日葵9號 衛星雲圖', 'ひまわり9号 衛星画像', 'Himawari-9 Sat')}
            </button>
            <button type="button" className="btn btn-sm" style={{ background: '#fff1f2', color: '#be123c', borderColor: '#fecdd3' }} onClick={() => onOpenHazardMap('seismic_prob')}>
              🎯 {tr(L, '30年地震機率熱圖', '30年地震確率図', '30-Yr Quake Prob')}
            </button>
            <button type="button" className="btn btn-sm" style={{ background: '#fef2f2', color: '#dc2626', borderColor: '#fecaca' }} onClick={() => onOpenHazardMap('active_faults')}>
              ⚡ {tr(L, '活斷層・海溝帶', '活断層・海溝域', 'Faults & Trenches')}
            </button>
            <button type="button" className="btn btn-sm" style={{ background: '#f0fdfa', color: '#0f766e', borderColor: '#99f6e4' }} onClick={() => onOpenHazardMap('geology_map')}>
              🪨 {tr(L, '全國地質圖', '全国地質図', 'Geology Map')}
            </button>
          </div>
        </div>

        {/* Top Live KPI Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 10 }}>
          <div className="panel" style={{ padding: 12, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 4 }}>
            <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Activity size={12} color="#dc2626" /> <span>{tr(L, '最新最大震度', '最新 最大震度', 'Latest Quake')}</span>
            </div>
            <div className="num" style={{ fontSize: 20, fontWeight: 800, color: '#dc2626' }}>
              {latestQuake
                ? `${L === 'en' ? getShindoMeta(latestQuake.maxScale).en : L === 'ja' ? zhToJaText(getShindoMeta(latestQuake.maxScale).zh) : getShindoMeta(latestQuake.maxScale).zh} (M${latestQuake.magnitude?.toFixed(1)})`
                : '—'}
            </div>
            <div style={{ fontSize: 11, color: '#475569' }}>
              {latestQuake?.hypocenter || tr(L, '待機中', '待機中', 'Standby')}
              {latestQuake?.time ? ` · ${formatIsoToJst(latestQuake.time)}` : ''}
            </div>
          </div>

          <div className="panel" style={{ padding: 12, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 4 }}>
            <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Flame size={12} color="#ea580c" /> <span>{tr(L, '火山噴火警戒 Lv2+', '噴火警戒レベル2以上', 'Volcanoes Lv2+')}</span>
            </div>
            <div className="num" style={{ fontSize: 20, fontWeight: 800, color: '#ea580c' }}>
              {elevatedVolcanoes.length} / {liveData?.volcanoes?.length || 117}
            </div>
            <div style={{ fontSize: 11, color: '#475569' }}>
              {elevatedVolcanoes.slice(0, 2).map((v) => pickName(v, L)).join('・') || tr(L, '監測正常', '異常なし', 'Normal')}
            </div>
          </div>

          <div className="panel" style={{ padding: 12, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 4 }}>
            <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
              <AlertTriangle size={12} color="#d97706" /> <span>{tr(L, '氣象廳警報縣市', '気象警報発令数', 'JMA Alert Prefs')}</span>
            </div>
            <div className="num" style={{ fontSize: 20, fontWeight: 800, color: warnPrefs.length > 0 ? '#d97706' : '#15803d' }}>
              {warnPrefs.length} / 47 {tr(L, '縣', '都道府県', '')}
            </div>
            <div style={{ fontSize: 11, color: '#475569' }}>
              {railAlerts.length} {tr(L, '條鐵路延誤回報', '路線 運行乱れ', 'rail alerts')}
            </div>
          </div>

          <div className="panel" style={{ padding: 12, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 4 }}>
            <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Zap size={12} color="#eab308" /> <span>{tr(L, '東京電力供電使用率', '東電 電力使用率', 'TEPCO Grid Usage')}</span>
            </div>
            <div className="num" style={{ fontSize: 20, fontWeight: 800, color: (tepco?.usagePct || 0) >= 92 ? '#dc2626' : '#0f766e' }}>
              {tepco ? `${tepco.usagePct}%` : '—'}
            </div>
            <div style={{ fontSize: 11, color: '#475569' }}>
              {tepco
                ? tr(L, `預備率 ${tepco.reservePct}% · ${tepco.peakDemandManKw}萬kW`, `予備率 ${tepco.reservePct}% · ${tepco.peakDemandManKw}万kW`, `Reserve ${tepco.reservePct}%`)
                : tr(L, '50Hz 東日本電網', '50Hz 東日本エリア', '50Hz East Grid')}
            </div>
          </div>

          <div className="panel" style={{ padding: 12, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 4 }}>
            <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Plane size={12} color="#0369a1" /> <span>{tr(L, '全國 22 機場天氣', '主要 22空港天候', '22 Airport METAR')}</span>
            </div>
            <div className="num" style={{ fontSize: 20, fontWeight: 800, color: ifrCount > 0 ? '#dc2626' : '#0369a1' }}>
              {ifrCount > 0 ? `${ifrCount} IFR` : tr(L, '全數 VFR/MVFR', '全港 VFR/MVFR', 'All VFR/MVFR')}
            </div>
            <div style={{ fontSize: 11, color: '#475569' }}>{tr(L, 'AviationWeather 實時觀測', 'AviationWeather 実況', 'AviationWeather Live')}</div>
          </div>
        </div>

        {/* 47-Prefecture Live Status Tile Matrix */}
        <div className="panel" style={{ padding: 14 }}>
          <div className="panel-header" style={{ padding: '0 0 10px' }}>
            <div className="panel-title">
              {tr(L, '47 都道府縣實時氣象・警報・AQI 戰情總覽（點擊跳轉地圖）', '47都道府県 気象・警報・AQI 戦況一覧（クリックで地図へ）', '47-Prefecture Live Status Matrix')}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))', gap: 6 }}>
            {prefectures.map((p) => {
              const sev = p.liveAlertLevel || 0;
              const bg = sev >= 3 ? '#fef2f2' : sev === 2 ? '#fff7ed' : sev === 1 ? '#fefce8' : '#f8fafc';
              const border = sev >= 3 ? '#dc2626' : sev === 2 ? '#f97316' : sev === 1 ? '#eab308' : '#e2e8f0';
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onInspectOnMap(p.id)}
                  style={{
                    textAlign: 'left',
                    background: bg,
                    border: `1px solid ${border}`,
                    borderRadius: 8,
                    padding: '6px 8px',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 12, color: '#0f172a' }}>
                      {L === 'en' ? p.name_en : L === 'ja' ? zhToJaText(p.name_zh) : p.name_zh}
                    </strong>
                    <span className="num" style={{ fontSize: 11, fontWeight: 700, color: '#0284c7' }}>
                      {p.liveTemp != null ? `${p.liveTemp.toFixed(1)}°` : '—'}
                    </span>
                  </div>
                  <div className="num" style={{ fontSize: 10, color: '#475569', marginTop: 2 }}>
                    AQI {p.liveAqi != null ? Math.round(p.liveAqi) : '—'} · {tr(L, '震風險', '地震リスク', 'Quake')} {p.seismicRisk}
                  </div>
                  {p.quakeProb30y != null && (
                    <span className="num" style={{ fontSize: 10, fontWeight: 700, color: p.quakeProb30y >= 26 ? '#b91c1c' : p.quakeProb30y >= 6 ? '#dc2626' : '#d97706' }}>
                      {tr(L, `30年${p.quakeProb30y}%`, `30年${p.quakeProb30y}%`, `30y ${p.quakeProb30y}%`)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Two-column Bottom Detail: Nuclear Plants & Quake/Volcano Watchlist */}
        <div className="charts-two-col">
          <div className="panel" style={{ padding: 14 }}>
            <div className="panel-title" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
              <ShieldAlert size={14} color="#ca8a04" /> <span>{tr(L, '全國 17 座核電廠安全監測態勢', '全国 17 原子力発電所 モニター状況', '17 Nuclear Power Plants Status')}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 280, overflowY: 'auto' }}>
              {JP_NUCLEAR_PLANTS.map((np) => (
                <div key={np.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.8, padding: '4px 6px', background: '#f8fafc', borderRadius: 6 }}>
                  <span><strong>{pickName(np, L)}</strong> ({np.operator})</span>
                  <span className="num" style={{ fontSize: 10.5, fontWeight: 700, color: np.status === 'operating' ? '#15803d' : np.status === 'decommissioning' ? '#dc2626' : '#b45309' }}>
                    {np.status.toUpperCase()} · {np.ambientUSv} μSv/h
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="panel" style={{ padding: 14 }}>
            <div className="panel-title" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Flame size={14} color="#ea580c" /> <span>{tr(L, '重點活火山與最近 6 次地震速報', '主要活火山・直近6回の地震速報', 'Elevated Volcanoes & Recent Quakes')}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 280, overflowY: 'auto' }}>
              {elevatedVolcanoes.map((v) => {
                const vs = getVolcanoLevelStyle(v.alertLevel);
                return (
                  <div key={v.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, padding: '4px 6px', background: '#fff7ed', borderRadius: 6 }}>
                    <span>🌋 {pickName(v, L)}</span>
                    <span style={{ background: vs.bg, color: vs.color, fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 999 }}>
                      {L === 'en' ? vs.en : L === 'ja' ? zhToJaText(vs.zh) : vs.zh}
                    </span>
                  </div>
                );
              })}
              {quakes.slice(0, 6).map((q) => (
                <div key={q.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 11.5, padding: '4px 6px', background: '#f8fafc', borderRadius: 6 }}>
                  <span>
                    {q.hypocenter} (M{q.magnitude?.toFixed(1)})
                    {q.time ? <span style={{ color: '#64748b', marginLeft: 5, fontSize: 10 }}>{formatIsoToJst(q.time)}</span> : null}
                  </span>
                  <span className="num" style={{ fontWeight: 700, color: '#dc2626', flexShrink: 0 }}>
                    {L === 'en' ? getShindoMeta(q.maxScale).en : L === 'ja' ? zhToJaText(getShindoMeta(q.maxScale).zh) : getShindoMeta(q.maxScale).zh}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
