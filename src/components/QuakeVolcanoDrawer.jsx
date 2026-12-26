import { useEffect, useMemo, useState } from 'react';
import { Activity, Flame, Layers, MapPin, Search, ShieldAlert, X } from 'lucide-react';
import { PREF_BY_ID } from '../data/jpData';
import { JP_NUCLEAR_PLANTS } from '../data/jpPoisData';
import { getShindoMeta, getVolcanoLevelStyle } from '../utils/metrics';
import { normalizeLang, pickName, tr, zhToJaText } from '../utils/i18n';
import { formatIsoToJst } from '../utils/jpRailTimetable';
import { fetchUsgsJapanEarthquakes } from '../services/jpRealtimeApi';
import {
  formatFaultProb,
  getArvMeta,
  getFaultRankMeta,
  getProbColor,
} from '../services/jpGeoSeismicApi';

export default function QuakeVolcanoDrawer({
  lang,
  liveData,
  geoSeismicData = null,
  overlays = {},
  onToggleOverlay,
  onFocusPoi,
  onEnableLayer,
  onClose,
}) {
  const L = normalizeLang(lang);
  const [tab, setTab] = useState('quakes'); // 'quakes' | 'volcanoes' | 'nuclear' | 'prob_faults'
  const [quakeRange, setQuakeRange] = useState('live'); // 'live' | 'usgs7' | 'usgs30'
  const [usgsState, setUsgsState] = useState({ range: 'live', list: [] });
  const [minShindo, setMinShindo] = useState(0);
  const [volcLevelOnly, setVolcLevelOnly] = useState(false);
  const [faultRankFilter, setFaultRankFilter] = useState('ALL');
  const [faultQuery, setFaultQuery] = useState('');

  useEffect(() => {
    if (quakeRange === 'live') return undefined;
    let active = true;
    fetchUsgsJapanEarthquakes(quakeRange === 'usgs30' ? 30 : 7)
      .then((list) => {
        if (active) setUsgsState({ range: quakeRange, list });
      })
      .catch(() => {
        if (active) setUsgsState({ range: quakeRange, list: [] });
      });
    return () => {
      active = false;
    };
  }, [quakeRange]);

  const usgsQuakes = usgsState.range === quakeRange ? usgsState.list : [];
  const loadingUsgs = quakeRange !== 'live' && usgsState.range !== quakeRange;

  const quakes = useMemo(
    () => (liveData?.quakes || []).filter((q) => (q.maxScale || 0) >= minShindo),
    [liveData, minShindo]
  );

  const volcanoes = useMemo(() => {
    const list = liveData?.volcanoes || [];
    const filtered = volcLevelOnly ? list.filter((v) => v.alertLevel >= 2) : list;
    return [...filtered].sort((a, b) => b.alertLevel - a.alertLevel);
  }, [liveData, volcLevelOnly]);

  const subductionZones = useMemo(() => geoSeismicData?.subductionZones || [], [geoSeismicData]);

  const filteredFaults = useMemo(() => {
    const all = geoSeismicData?.activeFaults || [];
    const q = faultQuery.trim().toLowerCase();
    return all.filter((f) => {
      if (faultRankFilter !== 'ALL' && f.rank !== faultRankFilter) return false;
      if (!q) return true;
      const hay = `${f.id} ${f.zh || ''} ${f.ja || ''} ${f.en || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [geoSeismicData, faultRankFilter, faultQuery]);

  const prefProbRank = useMemo(() => {
    const map = geoSeismicData?.prefProb47 || {};
    return Object.entries(map)
      .map(([pidStr, info]) => {
        const pid = Number(pidStr);
        return { id: pid, pref: PREF_BY_ID[pid], ...info };
      })
      .filter((x) => x.pref)
      .sort((a, b) => (b.p30_6l ?? -1) - (a.p30_6l ?? -1));
  }, [geoSeismicData]);

  const tsunamis = liveData?.tsunamis || [];

  return (
    <aside className="inspector" aria-label="Japan Seismic, Volcano & Nuclear Monitor">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#dc2626', fontWeight: 700 }}>
            <Activity size={13} />
            {tr(L, 'P2P地震情報 · USGS歷史目錄 · 氣象廳火山', 'P2P地震情報・USGS履歴・気象庁火山', 'P2PQuake · USGS Archive · JMA Volcanoes')}
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
            <X size={14} />
          </button>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16 }}>
          {tr(L, '🌋 日本地震・火山・核安實況中心', '🌋 地震・火山・原子力モニター', '🌋 Seismic, Volcano & Nuclear Monitor')}
        </h2>

        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 8 }}>
          {[
            { id: 'quakes', zh: `地震速報 (${liveData?.quakes?.length || 0})`, ja: `地震速報 (${liveData?.quakes?.length || 0})`, en: `Quakes (${liveData?.quakes?.length || 0})` },
            { id: 'volcanoes', zh: `活火山 (${liveData?.volcanoes?.length || 0})`, ja: `活火山 (${liveData?.volcanoes?.length || 0})`, en: `Volcanoes (${liveData?.volcanoes?.length || 0})` },
            { id: 'nuclear', zh: '核電廠 (17)', ja: '原子力発電所 (17)', en: 'Nuclear (17)' },
            { id: 'prob_faults', zh: '🎯 地震機率・斷層', ja: '🎯 地震確率・断層', en: '🎯 Prob & Faults' },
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
        </div>
      </div>

      <div className="inspector-body">
        {tsunamis.length > 0 && (
          <div
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: 8,
              padding: '7px 10px',
              marginBottom: 8,
              fontSize: 11.5,
              color: '#991b1b',
            }}
          >
            <strong>🌊 {tr(L, '海嘯預報紀錄：', '津波予報：', 'Tsunami Feed: ')}</strong>
            {tsunamis[0]?.cancelled
              ? tr(L, '目前海嘯預報已解除 / 無警報', '現在、津波警報・注意報は解除されています', 'Tsunami alerts cleared')
              : tr(L, '請留意最新沿岸海嘯資訊', '最新の沿岸津波情報にご注意ください', 'Monitor coastal tsunami alerts')}
          </div>
        )}

        {tab === 'quakes' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {/* Source / Timeframe Toggle: Live P2P vs USGS 7d / 30d */}
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {[
                { id: 'live', zh: '即時 P2P (含震度)', ja: '即時 P2P (震度付)', en: 'Live P2P (Shindo)' },
                { id: 'usgs7', zh: 'USGS 近 7 日 (M2.5+)', ja: 'USGS 過去7日 (M2.5+)', en: 'USGS 7d (M2.5+)' },
                { id: 'usgs30', zh: 'USGS 近 30 日 (M2.5+)', ja: 'USGS 過去30日 (M2.5+)', en: 'USGS 30d (M2.5+)' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`pill-btn ${quakeRange === m.id ? 'active' : ''}`}
                  onClick={() => setQuakeRange(m.id)}
                  style={{ fontSize: 10.5, padding: '2px 7px' }}
                >
                  {tr(L, m.zh, m.ja, m.en)}
                </button>
              ))}
            </div>

            {quakeRange === 'live' ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {[
                      { val: 0, zh: '全部', ja: 'すべて', en: 'All' },
                      { val: 20, zh: '震度 2+', ja: '震度 2+', en: '2+' },
                      { val: 30, zh: '震度 3+', ja: '震度 3+', en: '3+' },
                      { val: 40, zh: '震度 4+', ja: '震度 4+', en: '4+' },
                    ].map((f) => (
                      <button
                        key={f.val}
                        type="button"
                        className={`pill-btn ${minShindo === f.val ? 'active' : ''}`}
                        onClick={() => setMinShindo(f.val)}
                        style={{ fontSize: 10.5, padding: '2px 7px' }}
                      >
                        {tr(L, f.zh, f.ja, f.en)}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ fontSize: 10.5, padding: '2px 8px' }}
                    onClick={() => onEnableLayer?.('earthquakes')}
                  >
                    {tr(L, '在地圖顯示全部震央', '震源を地図表示', 'Show on Map')}
                  </button>
                </div>

                {quakes.length === 0 ? (
                  <div className="stat-card" style={{ fontSize: 12, textAlign: 'center', color: 'var(--text-muted)' }}>
                    {tr(L, '無符合此震度門檻的近期地震', '該当する震度の最近の地震はありません', 'No recent earthquakes matching filter')}
                  </div>
                ) : (
                  quakes.map((q) => {
                    const sm = getShindoMeta(q.maxScale);
                    return (
                      <div key={q.id} className="stat-card" style={{ padding: '9px 10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <span style={{ background: sm.bg, color: sm.color, fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 999 }}>
                            {tr(L, sm.zh, sm.ja || sm.zh, sm.en)}
                          </span>
                          <span className="num" style={{ fontSize: 10.5, color: '#64748b' }}>
                            {formatIsoToJst(q.time, { withDate: true })}
                          </span>
                        </div>
                        <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 5, color: '#0f172a' }}>
                          {q.hypocenter} <span className="num" style={{ color: '#dc2626' }}>M{q.magnitude?.toFixed(1)}</span>
                        </div>
                        <div style={{ fontSize: 11.2, color: '#475569', marginTop: 2 }}>
                          {tr(
                            L,
                            `震源深度 ${q.depthKm} km · 海嘯風險: ${q.tsunami === 'None' ? '無海嘯顧慮' : q.tsunami}`,
                            `震源の深さ ${q.depthKm} km · 津波の心配: ${q.tsunami === 'None' ? 'なし' : q.tsunami}`,
                            `Depth ${q.depthKm} km · Tsunami: ${q.tsunami}`
                          )}
                        </div>
                        {q.points?.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 5 }}>
                            {q.points.slice(0, 4).map((pt, idx) => (
                              <span key={idx} style={{ fontSize: 10, background: '#f1f5f9', padding: '1px 5px', borderRadius: 4, color: '#334155' }}>
                                {pt.addr} ({getShindoMeta(pt.scale).label})
                              </span>
                            ))}
                          </div>
                        )}
                        <div style={{ marginTop: 6, display: 'flex', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: '2px 8px', fontSize: 10.5 }}
                            onClick={() => {
                              onEnableLayer?.('earthquakes');
                              onFocusPoi({ ...q, category: 'earthquakes', zh: `${q.hypocenter} M${q.magnitude}` }, 'earthquakes');
                            }}
                          >
                            <MapPin size={10} /> {tr(L, '飛往震央', '震源へ移動', 'Fly to Epicenter')}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </>
            ) : (
              <>
                <div style={{ fontSize: 10.8, color: '#475569', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '6px 9px' }}>
                  🌐 {tr(L, 'USGS 日本範圍規模 M≥2.5 歷史地震目錄（不代表 JMA 實測震度或海嘯警報）', 'USGS 日本周辺 M2.5以上 履歴カタログ（気象庁実測震度ではありません）', 'USGS Japan M≥2.5 archive (catalog magnitude, not observed JMA Shindo)')}
                </div>
                {loadingUsgs ? (
                  <div className="stat-card" style={{ fontSize: 12, textAlign: 'center', color: '#64748b' }}>
                    {tr(L, '正在查詢 USGS 地震目錄…', 'USGSカタログを取得中…', 'Fetching USGS catalog…')}
                  </div>
                ) : (
                  usgsQuakes.slice(0, 80).map((uq) => (
                    <div key={uq.id} className="stat-card" style={{ padding: '8px 10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="num" style={{ background: uq.magnitude >= 5 ? '#fef2f2' : '#f1f5f9', color: uq.magnitude >= 5 ? '#dc2626' : '#0f172a', fontWeight: 800, fontSize: 11, padding: '2px 7px', borderRadius: 999 }}>
                          M{uq.magnitude.toFixed(1)} · USGS
                        </span>
                        <span className="num" style={{ fontSize: 10.5, color: '#64748b' }}>
                          {uq.time ? formatIsoToJst(uq.time, { withDate: true }) : ''}
                        </span>
                      </div>
                      <div style={{ fontSize: 12.8, fontWeight: 700, color: '#0f172a', marginTop: 4 }}>{uq.hypocenter}</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                        <span style={{ fontSize: 11, color: '#64748b' }}>{tr(L, `深度 ${uq.depthKm} km`, `深さ ${uq.depthKm} km`, `Depth ${uq.depthKm} km`)}</span>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: '2px 7px', fontSize: 10.5 }}
                          onClick={() => onFocusPoi({ ...uq, category: 'earthquakes', zh: `${uq.hypocenter} M${uq.magnitude.toFixed(1)}` }, 'earthquakes')}
                        >
                          <MapPin size={10} /> {tr(L, '定位', '地図表示', 'Locate')}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </>
            )}
          </div>
        )}

        {tab === 'volcanoes' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className={`pill-btn ${volcLevelOnly ? 'active' : ''}`}
                onClick={() => setVolcLevelOnly((v) => !v)}
                style={{ fontSize: 10.5 }}
              >
                {tr(L, '僅看警戒 Lv2 以上', '噴火警戒Lv2以上のみ', 'Alert Lv2+ Only')}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{ fontSize: 10.5 }}
                onClick={() => onEnableLayer?.('volcanoes')}
              >
                {tr(L, '地圖顯示 117 火山', '117火山を地図表示', 'Show Volcanoes')}
              </button>
            </div>
            {volcanoes.slice(0, 60).map((v) => {
              const vs = getVolcanoLevelStyle(v.alertLevel);
              return (
                <div key={v.id} className="stat-card" style={{ padding: '8px 10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>{v.zh} ({v.en})</span>
                    <span style={{ background: vs.bg, color: vs.color, fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 999 }}>
                      {tr(L, vs.zh, vs.ja || vs.zh, vs.en)}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: '#475569', marginTop: 3 }}>
                    {v.statusName} · {v.condition}
                    {v.reportDatetime ? ` · ${formatIsoToJst(v.reportDatetime, { withDate: true })}` : ''}
                  </div>
                  <div style={{ marginTop: 5, display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '2px 8px', fontSize: 10.5 }}
                      onClick={() => {
                        onEnableLayer?.('volcanoes');
                        onFocusPoi({ ...v, category: 'volcanoes' }, 'volcanoes');
                      }}
                    >
                      <Flame size={10} /> {tr(L, '定位', '地図表示', 'Locate')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'nuclear' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {tr(L, '日本原子力規制委員會 (NRA) 17 處站點', '原子力規制委員会 (NRA) 監視17施設', '17 Nuclear Sites (NRA Monitored)')}
              </span>
              <button
                type="button"
                className="btn btn-sm"
                style={{ fontSize: 10.5 }}
                onClick={() => onEnableLayer?.('nuclear')}
              >
                {tr(L, '在地圖顯示', '地図表示', 'Show on Map')}
              </button>
            </div>
            {JP_NUCLEAR_PLANTS.map((np) => {
              const badgeColor =
                np.status === 'operating'
                  ? { bg: '#dcfce7', c: '#15803d', zh: '運轉中', ja: '稼働中', en: 'Operating' }
                  : np.status === 'decommissioning'
                  ? { bg: '#fef2f2', c: '#dc2626', zh: '廢爐中', ja: '廃炉中', en: 'Decommissioning' }
                  : { bg: '#fef3c7', c: '#b45309', zh: '停機點檢', ja: '停止点検中', en: 'Offline' };
              return (
                <div key={np.id} className="stat-card" style={{ padding: '8px 10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 13, fontWeight: 700 }}>{pickName(np, L)}</span>
                    <span style={{ background: badgeColor.bg, color: badgeColor.c, fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 999 }}>
                      {tr(L, badgeColor.zh, badgeColor.ja, badgeColor.en)}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>
                    {np.operator} · {np.units}{tr(L, ' 機組', '基', ' units')} · {tr(L, '空間線量參考', '空間線量', 'Ref')} {np.ambientUSv} μSv/h
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                    {tr(L, np.noteZh, np.noteJa || zhToJaText(np.noteZh), np.noteEn)}
                  </div>
                  <div style={{ marginTop: 5, display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '2px 8px', fontSize: 10.5 }}
                      onClick={() => {
                        onEnableLayer?.('nuclear');
                        onFocusPoi({ ...np, category: 'nuclear' }, 'nuclear');
                      }}
                    >
                      <ShieldAlert size={10} /> {tr(L, '定位監測', '施設を定位', 'Locate')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'prob_faults' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 9, padding: '8px 9px' }}>
              <div style={{ fontSize: 11.2, fontWeight: 800, color: '#0f172a', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
                <Layers size={12} color="#0b5cab" />
                {tr(L, '一鍵開關地圖圖層 (點擊陸地可即時單點探測)', '地質・地盤・地震確率レイヤー (地図クリック照会対応)', 'Quick Map Layers (Click land to probe 250m)')}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
                {[
                  { key: 'seismic_prob', zh: '🎯 30年地震機率熱圖', ja: '🎯 30年地震確率', en: '🎯 30-Yr Prob Map', c: '#be123c', bg: '#fff1f2' },
                  { key: 'active_faults', zh: '⚡ 活斷層・海溝震源', ja: '⚡ 活断層・海溝', en: '⚡ Faults & Trenches', c: '#dc2626', bg: '#fef2f2' },
                  { key: 'geology_map', zh: '🪨 全國無縫地質圖', ja: '🪨 全国地質図', en: '🪨 Geology Map', c: '#0f766e', bg: '#f0fdfa' },
                  { key: 'ground_amplification', zh: '📊 地盤增幅率 (ARV)', ja: '📊 表層地盤 (ARV)', en: '📊 Ground Amp (ARV)', c: '#b45309', bg: '#fffbeb' },
                ].map((btn) => {
                  const isOn = Boolean(overlays?.[btn.key]);
                  return (
                    <button
                      key={btn.key}
                      type="button"
                      className="btn btn-sm"
                      style={{
                        justifyContent: 'space-between',
                        padding: '5px 8px',
                        fontSize: 10.8,
                        fontWeight: 700,
                        background: isOn ? btn.c : btn.bg,
                        color: isOn ? '#fff' : btn.c,
                        borderColor: `${btn.c}44`,
                      }}
                      onClick={() => (onToggleOverlay ? onToggleOverlay(btn.key) : onEnableLayer?.(btn.key))}
                    >
                      <span>{tr(L, btn.zh, btn.ja, btn.en)}</span>
                      <span style={{ fontSize: 9.5 }}>{isOn ? 'ON' : 'OFF'}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 10 Subduction Megathrust Zones (HERP 2026-01-01) */}
            <div>
              <div style={{ fontSize: 11.8, fontWeight: 800, color: '#9f1239', marginBottom: 5 }}>
                🌊 {tr(L, `政府地震本部 海溝型地震長期評估 (${subductionZones.length} 震源域 · 2026 基準)`, `地震本部 海溝型地震 長期評価 (${subductionZones.length}震源域 · 2026年基準)`, `HERP Subduction Zones (${subductionZones.length} · Ref 2026)`)}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {subductionZones.map((sz) => {
                  const isR3 = sz.rank === 'III';
                  const bc = isR3 ? '#be123c' : '#d97706';
                  return (
                    <div
                      key={sz.id}
                      style={{
                        border: `1px solid ${bc}33`,
                        borderLeft: `4px solid ${bc}`,
                        borderRadius: 8,
                        padding: '7px 9px',
                        background: isR3 ? '#fff1f244' : '#fffbeb55',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <strong style={{ fontSize: 12, color: '#0f172a' }}>{pickName(sz, L)}</strong>
                        <span className="num" style={{ fontSize: 10.5, fontWeight: 800, color: bc }}>
                          {sz.mag} · {sz.rank}{tr(L, '級', 'ランク', '')}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: bc, marginTop: 3 }}>
                        {tr(L, '30年機率：', '30年確率：', '30-Yr Prob: ')}
                        {L === 'en' ? sz.prob30En : L === 'ja' ? sz.prob30Ja : sz.prob30Zh}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginTop: 4 }}>
                        <span style={{ fontSize: 10, color: '#64748b' }}>
                          {L === 'en' ? sz.latestEn : L === 'ja' ? sz.latestJa : sz.latestZh}
                        </span>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: '2px 7px', fontSize: 10, flexShrink: 0 }}
                          onClick={() => {
                            onEnableLayer?.('active_faults');
                            const poiObj = { ...sz, category: 'subduction_zones', lat: sz.center?.[0], lng: sz.center?.[1] };
                            onFocusPoi?.(poiObj, 'active_faults');
                          }}
                        >
                          <MapPin size={10} /> {tr(L, '定位', '表示', 'Locate')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 149 Major Active Faults (J-SHIS Y2024) */}
            <div>
              <div style={{ fontSize: 11.8, fontWeight: 800, color: '#0f172a', marginBottom: 5 }}>
                ⚡ {tr(L, `NIED J-SHIS 主要活斷層帶 (${filteredFaults.length}/${geoSeismicData?.activeFaults?.length || 0})`, `NIED J-SHIS 主要活断層帯 (${filteredFaults.length}/${geoSeismicData?.activeFaults?.length || 0})`, `NIED J-SHIS Active Faults (${filteredFaults.length}/${geoSeismicData?.activeFaults?.length || 0})`)}
              </div>
              <div style={{ position: 'relative', marginBottom: 6 }}>
                <Search size={12} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
                <input
                  type="text"
                  value={faultQuery}
                  onChange={(e) => setFaultQuery(e.target.value)}
                  placeholder={tr(L, '搜尋活斷層名 / 代碼 (例：糸魚川、中央構造線…)', '断層名・コードで検索 (例: 糸魚川、中央構造線…)', 'Search active faults (e.g. Nobi, Rokko…)')}
                  style={{ width: '100%', padding: '5px 8px 5px 26px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 11.5 }}
                />
              </div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 6 }}>
                {['ALL', 'S', 'A', 'Z', 'X'].map((rk) => (
                  <button
                    key={rk}
                    type="button"
                    className={`pill-btn ${faultRankFilter === rk ? 'active' : ''}`}
                    style={{ fontSize: 10.2, padding: '2px 7px' }}
                    onClick={() => setFaultRankFilter(rk)}
                  >
                    {rk === 'ALL' ? tr(L, '全部', 'すべて', 'All') : rk === 'S' ? 'S (3%+)' : rk === 'A' ? 'A (0.1–3%)' : rk === 'Z' ? 'Z (<0.1%)' : 'X (?)'}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 280, overflowY: 'auto' }}>
                {filteredFaults.slice(0, 60).map((f) => {
                  const rm = getFaultRankMeta(f.rank, L);
                  return (
                    <div
                      key={f.id}
                      style={{
                        border: '1px solid #e2e8f0',
                        borderLeft: `4px solid ${rm.color}`,
                        borderRadius: 7,
                        padding: '6px 8px',
                        background: '#fff',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <strong style={{ fontSize: 11.8, color: '#0f172a' }}>
                          {L === 'en' ? (f.en || f.ja) : L === 'ja' ? f.ja : (f.zh || f.ja)}
                        </strong>
                        <span style={{ background: rm.bg, color: rm.color, border: `1px solid ${rm.border}`, fontSize: 9.8, fontWeight: 800, padding: '1px 6px', borderRadius: 999, flexShrink: 0 }}>
                          {rm.shortLabel}
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginTop: 3 }}>
                        <span className="num" style={{ fontSize: 10.5, color: '#475569' }}>
                          {f.magMin != null ? `M${f.magMin}${f.magMax && f.magMax !== f.magMin ? `〜${f.magMax}` : ''}` : '—'}
                          {f.lenKm != null ? ` · ${f.lenKm}km` : ''} · {tr(L, '30年', '30年', '30y')} {formatFaultProb(f.t30Max, L)}
                        </span>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: '1px 7px', fontSize: 10 }}
                          onClick={() => {
                            onEnableLayer?.('active_faults');
                            const poiObj = { ...f, category: 'active_faults', lat: f.center?.[0], lng: f.center?.[1] };
                            onFocusPoi?.(poiObj, 'active_faults');
                          }}
                        >
                          <MapPin size={10} /> {tr(L, '定位', '表示', 'Locate')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 47-Prefecture Capitals Probability & Ground ARV Ranking */}
            <div>
              <div style={{ fontSize: 11.8, fontWeight: 800, color: '#0f172a', marginBottom: 5 }}>
                📊 {tr(L, '47 都道府縣廳 30 年震度 6 弱+ 機率與地盤增幅排行', '都道府県庁所在地別 30年震度6弱以上確率順位', '47 Capitals 30-Yr Shindo 6L+ Prob & ARV Rank')}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 260, overflowY: 'auto' }}>
                {prefProbRank.map((r, idx) => {
                  const pc = getProbColor(r.p30_6l);
                  const am = getArvMeta(r.arv, L);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        onEnableLayer?.('seismic_prob');
                        const poiObj = {
                          id: `pref_geo_${r.id}`,
                          category: 'geo_seismic_probe',
                          zh: `${r.pref.zh} (${r.pref.capZh || ''})`,
                          ja: r.pref.ja,
                          en: r.pref.en,
                          lat: r.pref.lat,
                          lng: r.pref.lng,
                          meshcode: r.mesh,
                          geology: r.geoLithJa ? {
                            symbol: r.geoSym,
                            ageJa: r.geoAgeJa,
                            ageEn: r.geoAgeEn,
                            groupJa: r.geoGroupJa,
                            groupEn: r.geoGroupEn,
                            lithologyJa: r.geoLithJa,
                            lithologyEn: r.geoLithEn,
                            hex: r.geoHex,
                          } : null,
                          ground: { arv: r.arv, avs30: r.avs30, jname: r.jname, jcode: r.jcode },
                          prob: { p30_5l: r.p30_5l, p30_5u: r.p30_5u, p30_6l: r.p30_6l, p30_6u: r.p30_6u },
                          topFaults: r.topFaults || [],
                        };
                        onFocusPoi?.(poiObj, 'seismic_prob');
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                        width: '100%',
                        textAlign: 'left',
                        background: '#fff',
                        border: '1px solid #e2e8f0',
                        borderRadius: 7,
                        padding: '5px 8px',
                        cursor: 'pointer',
                      }}
                    >
                      <span style={{ fontSize: 11.2, fontWeight: 700, color: '#0f172a' }}>
                        <span className="num" style={{ color: '#64748b', marginRight: 5 }}>#{idx + 1}</span>
                        {pickName(r.pref, L)}
                      </span>
                      <span className="num" style={{ fontSize: 11, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ color: am.color, fontSize: 10 }}>ARV {r.arv != null ? `${r.arv.toFixed(2)}x` : '—'}</span>
                        <span style={{ color: pc, minWidth: 42, textAlign: 'right' }}>{r.p30_6l != null ? `${r.p30_6l}%` : '—'}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div style={{ fontSize: 10, color: '#64748b', marginTop: 6 }}>
                {tr(
                  L,
                  '資料來源：防災科研 NIED J-SHIS (Y2024/V4)・地震本部・產綜研 GSJ V2',
                  '出典：防災科研 NIED J-SHIS (Y2024/V4)・地震本部・産総研 GSJ V2',
                  'Sources: NIED J-SHIS Y2024/V4, HERP (2026), AIST GSJ V2'
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
