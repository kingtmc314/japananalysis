import { useMemo, useState } from 'react';
import { Activity, Flame, MapPin, ShieldAlert, X } from 'lucide-react';
import { JP_NUCLEAR_PLANTS } from '../data/jpPoisData';
import { getShindoMeta, getVolcanoLevelStyle } from '../utils/metrics';
import { normalizeLang, pickName, tr, zhToJaText } from '../utils/i18n';
import { formatIsoToJst } from '../utils/jpRailTimetable';

export default function QuakeVolcanoDrawer({
  lang,
  liveData,
  onFocusPoi,
  onEnableLayer,
  onClose,
}) {
  const L = normalizeLang(lang);
  const [tab, setTab] = useState('quakes'); // 'quakes' | 'volcanoes' | 'nuclear'
  const [minShindo, setMinShindo] = useState(0);
  const [volcLevelOnly, setVolcLevelOnly] = useState(false);

  const quakes = useMemo(
    () => (liveData?.quakes || []).filter((q) => (q.maxScale || 0) >= minShindo),
    [liveData, minShindo]
  );

  const volcanoes = useMemo(() => {
    const list = liveData?.volcanoes || [];
    const filtered = volcLevelOnly ? list.filter((v) => v.alertLevel >= 2) : list;
    return [...filtered].sort((a, b) => b.alertLevel - a.alertLevel);
  }, [liveData, volcLevelOnly]);

  const tsunamis = liveData?.tsunamis || [];

  return (
    <aside className="inspector" aria-label="Japan Seismic, Volcano & Nuclear Monitor">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#dc2626', fontWeight: 700 }}>
            <Activity size={13} />
            {tr(L, 'P2P地震情報 · 氣象廳火山 & 核電監測', 'P2P地震情報・気象庁火山・原発監視', 'P2PQuake · JMA Volcanoes & Nuclear')}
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
      </div>
    </aside>
  );
}
