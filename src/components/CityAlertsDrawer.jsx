import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ExternalLink,
  Flame,
  MapPin,
  Newspaper,
  RefreshCw,
  TrainFront,
  X,
} from 'lucide-react';
import { PREF_BY_ID } from '../data/jpData';
import { getShindoMeta, getVolcanoLevelStyle } from '../utils/metrics';
import { normalizeLang, tr } from '../utils/i18n';
import { formatIsoToJst } from '../utils/jpRailTimetable';

const NEWS_CAT_META = {
  disaster: { zh: '地震/防災', ja: '地震・防災', en: 'Disaster', bg: '#fef2f2', color: '#dc2626' },
  weather: { zh: '氣象警報', ja: '気象警報', en: 'Weather', bg: '#eff6ff', color: '#0284c7' },
  transit: { zh: '交通新幹線', ja: '鉄道・新幹線', en: 'Transit', bg: '#fff7ed', color: '#ea580c' },
  economy: { zh: '日本經濟', ja: '経済', en: 'Economy', bg: '#f0fdf4', color: '#15803d' },
  civic: { zh: '日本綜合', ja: '総合', en: 'General', bg: '#f8fafc', color: '#475569' },
};

export default function CityAlertsDrawer({
  lang,
  initialTab = 'news',
  cityLive,
  liveData,
  onFocusPoi,
  onRefreshAll,
  onClose,
}) {
  const L = normalizeLang(lang);
  const [tabState, setTabState] = useState({ init: initialTab, val: initialTab || 'news' });
  const tab = tabState.init === initialTab ? tabState.val : initialTab || 'news';
  const setTab = (next) => setTabState({ init: initialTab, val: next });
  const [newsLocOnly, setNewsLocOnly] = useState(false);

  const liveNews = cityLive?.liveNews || [];
  const geoNewsCount = liveNews.filter((n) => n.hasLocation && Number.isFinite(n.lat)).length;
  const shownNews = newsLocOnly ? liveNews.filter((n) => n.hasLocation && Number.isFinite(n.lat)) : liveNews;

  const quakes = liveData?.quakes || [];
  const railAlerts = cityLive?.railAlerts || [];
  const warningsList = Object.values(liveData?.warningsByPref || {})
    .filter((w) => (w.special?.length || 0) + (w.warnings?.length || 0) > 0)
    .sort((a, b) => b.maxSev - a.maxSev);
  const elevatedVolcanoes = (liveData?.volcanoes || []).filter((v) => v.alertLevel >= 2);

  return (
    <aside className="inspector" aria-label="Japan Live News, Earthquakes, Rail Alerts & Warnings">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#0f172a', fontWeight: 700 }}>
            <Newspaper size={13} color="#4f46e5" />
            {tr(
              L,
              '日本即時速報 · 地震 · 鐵路延誤 · 氣象警報',
              '日本速報・地震・運行情報・気象警報',
              'Japan Live News · Quakes · Rail & Warnings'
            )}
          </span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" className="btn btn-sm" onClick={onRefreshAll} style={{ padding: '2px 6px' }} title={tr(L, '重新整理', '更新', 'Refresh')}>
              <RefreshCw size={12} />
            </button>
            <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
              <X size={14} />
            </button>
          </div>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16 }}>
          {tr(L, '日本即時新聞與城市突發', '日本ライブニュース・警報', 'Japan Live News & Alerts')}
        </h2>

        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 8 }}>
          {[
            { id: 'news', zh: `NHK新聞 (${liveNews.length})`, ja: `NHKニュース (${liveNews.length})`, en: `News (${liveNews.length})` },
            { id: 'quakes', zh: `地震 (${quakes.length})`, ja: `地震 (${quakes.length})`, en: `Quakes (${quakes.length})` },
            { id: 'rail', zh: `鐵路延誤 (${railAlerts.length})`, ja: `鉄道遅延 (${railAlerts.length})`, en: `Rail (${railAlerts.length})` },
            { id: 'warnings', zh: `氣象警報 (${warningsList.length})`, ja: `気象警報 (${warningsList.length})`, en: `JMA (${warningsList.length})` },
            { id: 'volcanoes', zh: `火山警戒 (${elevatedVolcanoes.length})`, ja: `火山警戒 (${elevatedVolcanoes.length})`, en: `Volc (${elevatedVolcanoes.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              className={`pill-btn ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
              style={{ fontSize: 10.6, padding: '2px 8px' }}
            >
              {tr(L, t.zh, t.ja, t.en)}
            </button>
          ))}
        </div>
      </div>

      <div className="inspector-body">
        {tab === 'news' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className={`pill-btn ${!newsLocOnly ? 'active' : ''}`}
                  onClick={() => setNewsLocOnly(false)}
                  style={{ fontSize: 10.5, padding: '2px 8px' }}
                >
                  {tr(L, `全部 (${liveNews.length})`, `すべて (${liveNews.length})`, `All (${liveNews.length})`)}
                </button>
                <button
                  type="button"
                  className={`pill-btn ${newsLocOnly ? 'active' : ''}`}
                  onClick={() => setNewsLocOnly(true)}
                  style={{ fontSize: 10.5, padding: '2px 8px', display: 'inline-flex', alignItems: 'center', gap: 3 }}
                >
                  <MapPin size={10} />
                  {tr(L, `有地圖位置 (${geoNewsCount})`, `位置情報あり (${geoNewsCount})`, `On Map (${geoNewsCount})`)}
                </button>
              </div>
              <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                {tr(L, '來源：NHK News RSS', '提供：NHK News RSS', 'NHK News RSS')}
              </span>
            </div>

            {shownNews.length === 0 ? (
              <div className="stat-card" style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
                {tr(L, '正在載入 NHK 日本即時新聞…', 'NHKニュースを読み込み中…', 'Loading live NHK news…')}
              </div>
            ) : (
              shownNews.map((n) => {
                const cm = NEWS_CAT_META[n.cat] || NEWS_CAT_META.civic;
                const canLocate = Boolean(n.hasLocation && Number.isFinite(n.lat) && Number.isFinite(n.lng));
                return (
                  <div key={n.id} className="stat-card" style={{ padding: '9px 10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', marginBottom: 4 }}>
                      <span style={{ background: cm.bg, color: cm.color, fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 4 }}>
                        {tr(L, cm.zh, cm.ja, cm.en)}
                      </span>
                      <span style={{ fontSize: 10, color: '#64748b' }}>{n.source}</span>
                      {n.locationZh && (
                        <span style={{ fontSize: 10, fontWeight: 700, color: '#0b5cab', background: '#eff6ff', padding: '1px 6px', borderRadius: 999 }}>
                          📍 {n.locationZh}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a', lineHeight: 1.4 }}>{n.title}</div>
                    {n.desc && (
                      <div style={{ fontSize: 11.2, color: '#475569', marginTop: 3, lineHeight: 1.4 }}>{n.desc}</div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, gap: 6 }}>
                      <span className="num" style={{ fontSize: 10, color: '#64748b' }}>
                        {n.pubDate ? formatIsoToJst(n.pubDate, { withDate: true }) : ''}
                      </span>
                      <div style={{ display: 'flex', gap: 5 }}>
                        {canLocate && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: '2px 7px', fontSize: 10.5 }}
                            onClick={() => onFocusPoi({ ...n, category: 'live_news', zh: n.title }, 'live_news')}
                          >
                            <MapPin size={10} /> {tr(L, '定位', '地図で見る', 'Locate')}
                          </button>
                        )}
                        {n.link && (
                          <a
                            href={n.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-sm"
                            style={{ padding: '2px 7px', fontSize: 10.5, textDecoration: 'none' }}
                          >
                            <ExternalLink size={10} /> NHK
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'quakes' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {quakes.map((q) => {
              const sm = getShindoMeta(q.maxScale);
              return (
                <div key={q.id} className="stat-card" style={{ padding: '9px 10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span style={{ background: sm.bg, color: sm.color, fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 999 }}>
                      {tr(L, sm.zh, sm.ja || sm.zh, sm.en)}
                    </span>
                    <span className="num" style={{ fontSize: 10.5, color: '#64748b' }}>
                      {formatIsoToJst(q.time, { withDate: true })}
                    </span>
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 700, marginTop: 5, color: '#0f172a' }}>
                    {q.hypocenter} · M{q.magnitude?.toFixed(1)}
                  </div>
                  <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>
                    {tr(
                      L,
                      `震源深度 ${q.depthKm} km · 海嘯風險: ${q.tsunami === 'None' ? '無' : q.tsunami}`,
                      `震源の深さ ${q.depthKm} km · 津波の心配: ${q.tsunami === 'None' ? 'なし' : q.tsunami}`,
                      `Depth ${q.depthKm} km · Tsunami: ${q.tsunami}`
                    )}
                  </div>
                  <div style={{ marginTop: 6, display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '2px 8px', fontSize: 10.8 }}
                      onClick={() => onFocusPoi({ ...q, category: 'earthquakes', zh: `${q.hypocenter} M${q.magnitude}` }, 'earthquakes')}
                    >
                      <Activity size={11} /> {tr(L, '定位震央', '震源地へ移動', 'Locate Epicenter')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'rail' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {railAlerts.length === 0 ? (
              <div className="stat-card" style={{ textAlign: 'center', fontSize: 12, color: '#15803d' }}>
                ✅ {tr(L, '目前日本主要新幹線及鐵路運行大致正常', '新幹線・主要鉄道は概ね平常通りです', 'No active major rail disruptions reported')}
              </div>
            ) : (
              railAlerts.map((r) => (
                <div key={r.id} className="stat-card" style={{ padding: '9px 10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span
                      style={{
                        background: r.severity === 'suspended' ? '#fef2f2' : '#fff7ed',
                        color: r.severity === 'suspended' ? '#dc2626' : '#ea580c',
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: 4,
                      }}
                    >
                      {r.status}
                    </span>
                    <span style={{ fontSize: 10, color: '#64748b' }}>{r.area}</span>
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4, color: '#0f172a' }}>{r.line}</div>
                  {r.detail && <div style={{ fontSize: 11.2, color: '#475569', marginTop: 2 }}>{r.detail}</div>}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 5, marginTop: 6 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '2px 8px', fontSize: 10.5 }}
                      onClick={() => onFocusPoi({ ...r, category: 'rail_alerts', zh: r.line }, 'rail_alerts')}
                    >
                      <TrainFront size={11} /> {tr(L, '地圖定位', '地図で見る', 'Locate')}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'warnings' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {warningsList.length === 0 ? (
              <div className="stat-card" style={{ textAlign: 'center', fontSize: 12, color: '#15803d' }}>
                ✅ {tr(L, '目前全國無特別警報或警報級氣象威脅', '現在、全国で特別警報・警報は発表されていません', 'No active JMA warnings or emergency alerts')}
              </div>
            ) : (
              warningsList.map((w) => {
                const pref = PREF_BY_ID[w.prefId];
                if (!pref) return null;
                const pName = L === 'en' ? pref.name_en : L === 'ja' ? pref.name_ja || pref.name_zh : pref.name_zh;
                return (
                  <div key={w.prefId} className="stat-card" style={{ padding: '9px 10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                        {pName}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ padding: '2px 7px', fontSize: 10.5 }}
                        onClick={() =>
                          onFocusPoi(
                            {
                              id: `warn_${pref.id}`,
                              category: 'jma_warnings',
                              zh: `${pref.name_zh} 氣象警報`,
                              ja: `${pref.name_ja || pref.name_zh} 気象警報`,
                              en: `${pref.name_en} JMA Warning`,
                              lat: pref.lat,
                              lng: pref.lng,
                              prefId: pref.id,
                              warningInfo: w,
                            },
                            'jma_warnings'
                          )
                        }
                      >
                        <AlertTriangle size={10} /> {tr(L, '查看', '確認', 'Focus')}
                      </button>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 5 }}>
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

        {tab === 'volcanoes' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {elevatedVolcanoes.map((v) => {
              const vs = getVolcanoLevelStyle(v.alertLevel);
              return (
                <div key={v.id} className="stat-card" style={{ padding: '9px 10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13, fontWeight: 700 }}>{v.zh} ({v.en})</span>
                    <span style={{ background: vs.bg, color: vs.color, fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 999 }}>
                      {tr(L, vs.zh, vs.ja || vs.zh, vs.en)}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.2, color: '#475569', marginTop: 3 }}>
                    {v.statusName} · {v.condition}
                    {v.reportDatetime ? ` · ${formatIsoToJst(v.reportDatetime, { withDate: true })}` : ''}
                  </div>
                  <div style={{ marginTop: 5, display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '2px 8px', fontSize: 10.5 }}
                      onClick={() => onFocusPoi({ ...v, category: 'volcanoes' }, 'volcanoes')}
                    >
                      <Flame size={10} /> {tr(L, '定位火山', '火山位置へ', 'Locate')}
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
