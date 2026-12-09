import { useMemo, useState } from 'react';
import { MapPin, Search, TrainFront, X } from 'lucide-react';
import {
  ALL_JP_EXPRESSWAYS,
  EXPRESSWAY_CATS,
  evaluateExpresswayLive,
} from '../data/expresswaysData';
import { normalizeLang, pickName, tr, zhToJaText } from '../utils/i18n';
import { jpSearchIncludes } from '../utils/jpSearch';
import { formatJpy } from '../utils/metrics';

const FLOW_PRIORITY = { incident: 0, congested: 1, moderate: 2, smooth: 3 };

export default function ExpresswaysDrawer({
  lang,
  initialTab = 'expressways',
  liveData,
  cityLive,
  onFocusCorridor,
  onFocusPoi,
  onEnableLayer,
  onClose,
}) {
  const L = normalizeLang(lang);
  const railAlerts = useMemo(() => cityLive?.railAlerts || [], [cityLive?.railAlerts]);
  const [tab, setTab] = useState(initialTab); // 'rail' | 'expressways'
  const [railSevFilter, setRailSevFilter] = useState('all'); // 'all' | 'suspended' | 'delay'
  const [catFilter, setCatFilter] = useState('all');
  const [alertsOnly, setAlertsOnly] = useState(false);
  const [query, setQuery] = useState('');

  const suspendedCount = useMemo(
    () => railAlerts.filter((r) => r.severity === 'suspended').length,
    [railAlerts]
  );

  const filteredRailAlerts = useMemo(() => {
    const q = query.trim();
    return railAlerts.filter((r) => {
      if (railSevFilter === 'suspended' && r.severity !== 'suspended') return false;
      if (railSevFilter === 'delay' && r.severity === 'suspended') return false;
      if (q) {
        const hay = `${r.line || ''} ${r.area || ''} ${r.status || ''} ${r.detail || ''}`;
        if (!jpSearchIncludes(hay, q)) return false;
      }
      return true;
    });
  }, [railAlerts, railSevFilter, query]);

  const enriched = useMemo(
    () =>
      ALL_JP_EXPRESSWAYS.map((item, idx) => ({
        ...item,
        _idx: idx,
        live: evaluateExpresswayLive(
          item,
          liveData?.warningsByPref,
          liveData?.quakes,
          cityLive?.liveNews
        ),
      })),
    [liveData, cityLive]
  );

  const filtered = useMemo(() => {
    const q = query.trim();
    const list = enriched.filter((it) => {
      if (catFilter !== 'all' && it.cat !== catFilter) return false;
      if (alertsOnly && it.live.flowKey !== 'incident' && it.live.flowKey !== 'congested') return false;
      if (q) {
        const hay = `${it.zh} ${it.ja || ''} ${it.en} ${it.routeCode} ${it.connectsZh} ${it.connectsEn}`;
        if (!jpSearchIncludes(hay, q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      const pa = FLOW_PRIORITY[a.live.flowKey] ?? 9;
      const pb = FLOW_PRIORITY[b.live.flowKey] ?? 9;
      return pa !== pb ? pa - pb : a._idx - b._idx;
    });
  }, [enriched, catFilter, alertsOnly, query]);

  const alertCount = enriched.filter(
    (x) => x.live.flowKey === 'incident' || x.live.flowKey === 'congested'
  ).length;

  return (
    <aside className="inspector" aria-label="Japan Rail Delays & Expressways">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ color: '#0b5cab', fontWeight: 700 }}>
            🚆 {tr(
              L,
              `鐵路實時運行 (${railAlerts.length}延) · 高速 (${ALL_JP_EXPRESSWAYS.length}段)`,
              `鉄道遅延・高速道路 (${railAlerts.length}件 / ${ALL_JP_EXPRESSWAYS.length}区間)`,
              `Rail Alerts (${railAlerts.length}) · Expressways (${ALL_JP_EXPRESSWAYS.length})`
            )}
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
            <X size={14} />
          </button>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16 }}>
          {tr(L, '鐵路運行延誤・高速幹線實況', '鉄道運行情報・高速道路状況', 'Rail Delays & Expressway Live Flow')}
        </h2>

        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 7 }}>
          <button
            type="button"
            className={`pill-btn ${tab === 'rail' ? 'active' : ''}`}
            onClick={() => setTab('rail')}
            style={{ fontSize: 11, padding: '3px 9px', fontWeight: 700 }}
          >
            🚆 {tr(L, `鐵路延誤 (${railAlerts.length})`, `鉄道遅延 (${railAlerts.length})`, `Rail Delays (${railAlerts.length})`)}
          </button>
          <button
            type="button"
            className={`pill-btn ${tab === 'expressways' ? 'active' : ''}`}
            onClick={() => setTab('expressways')}
            style={{ fontSize: 11, padding: '3px 9px', fontWeight: 700 }}
          >
            🛣️ {tr(
              L,
              `高速路況 (${ALL_JP_EXPRESSWAYS.length}${alertCount > 0 ? ` · ${alertCount}警` : ''})`,
              `高速道路 (${ALL_JP_EXPRESSWAYS.length}${alertCount > 0 ? ` · ${alertCount}件` : ''})`,
              `Expressways (${ALL_JP_EXPRESSWAYS.length}${alertCount > 0 ? ` · ${alertCount}` : ''})`
            )}
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6, marginTop: 7, alignItems: 'center' }}>
          <div className="search-wrap" style={{ flex: 1 }}>
            <Search size={13} className="search-icon" />
            <input
              type="text"
              className="search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                tab === 'rail'
                  ? tr(L, '搜尋路線・地區・延誤原因…', '路線名・エリア・原因で検索…', 'Search line, region or cause…')
                  : tr(L, '搜尋 E1 東名、首都高、明石大橋…', 'E1 東名・首都高・明石大橋 を検索…', 'Search E1, Shuto, Akashi…')
              }
            />
          </div>
          <button
            type="button"
            className="btn btn-sm"
            style={{ fontSize: 10.5 }}
            onClick={() => onEnableLayer?.(tab === 'rail' ? 'rail_alerts' : 'expressways')}
          >
            {tab === 'rail'
              ? tr(L, '開延誤標記', '遅延マーカー', 'Show Markers')
              : tr(L, '開路況線', '道路線表示', 'Show Lines')}
          </button>
        </div>

        {tab === 'rail' ? (
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 7 }}>
            {[
              { id: 'all', zh: `全部 (${railAlerts.length})`, ja: `すべて (${railAlerts.length})`, en: `All (${railAlerts.length})` },
              { id: 'suspended', zh: `停駛/見合 (${suspendedCount})`, ja: `運転見合わせ (${suspendedCount})`, en: `Suspended (${suspendedCount})` },
              { id: 'delay', zh: `延誤/其他 (${railAlerts.length - suspendedCount})`, ja: `遅延・その他 (${railAlerts.length - suspendedCount})`, en: `Delays (${railAlerts.length - suspendedCount})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                className={`pill-btn ${railSevFilter === f.id ? 'active' : ''}`}
                onClick={() => setRailSevFilter(f.id)}
                style={{ fontSize: 10.5, padding: '2px 8px' }}
              >
                {tr(L, f.zh, f.ja, f.en)}
              </button>
            ))}
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 7 }}>
            {EXPRESSWAY_CATS.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`pill-btn ${catFilter === c.id ? 'active' : ''}`}
                onClick={() => setCatFilter(c.id)}
                style={{ fontSize: 10.5, padding: '2px 8px' }}
              >
                {pickName(c, L)}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="inspector-body">
        {tab === 'rail' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {filteredRailAlerts.length === 0 ? (
              <div className="stat-card" style={{ textAlign: 'center', fontSize: 12, color: '#15803d' }}>
                ✅ {tr(L, '目前無符合條件之鐵路延誤／停駛資訊', '該当する鉄道の遅延・見合わせ情報はありません', 'No matching rail disruptions reported')}
              </div>
            ) : (
              filteredRailAlerts.map((r) => (
                <div
                  key={r.id}
                  className="stat-card"
                  style={{
                    padding: '9px 10px',
                    borderLeft: `4px solid ${r.severity === 'suspended' ? '#dc2626' : '#ea580c'}`,
                  }}
                >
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
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '2px 8px', fontSize: 10.5 }}
                      onClick={() => onFocusPoi?.({ ...r, category: 'rail_alerts', zh: r.line }, 'rail_alerts')}
                    >
                      <TrainFront size={11} /> {tr(L, '地圖定位', '地図で見る', 'Locate')}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <>
            <button
              type="button"
              className="stat-card"
              onClick={() => setAlertsOnly((v) => !v)}
              style={{
                width: '100%',
                marginBottom: 8,
                padding: '7px 10px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 6,
                fontSize: 11.5,
                cursor: 'pointer',
                textAlign: 'left',
                background: alertsOnly ? '#fef2f2' : undefined,
                borderColor: alertsOnly ? '#f87171' : undefined,
              }}
            >
              <span>
                {tr(L, '受氣象警報／地震／繁忙影響路段', '気象警報・地震・渋滞影響区間', 'Corridors with Weather/Traffic Alerts')}
                <span style={{ fontSize: 10, color: alertsOnly ? '#dc2626' : '#64748b', marginLeft: 6, fontWeight: 600 }}>
                  {alertsOnly
                    ? tr(L, '已篩選 · 點擊顯示全部', '絞り込み中 · タップで全件表示', 'Filtered · Tap for All')
                    : tr(L, '點擊只看受影響', 'タップで影響区間のみ', 'Tap to Filter')}
                </span>
              </span>
              <strong className="num" style={{ color: alertCount > 0 ? '#dc2626' : '#15803d', flexShrink: 0 }}>
                {alertCount} / {enriched.length}
              </strong>
            </button>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {filtered.map((it) => (
                <div key={it.id} className="stat-card" style={{ padding: '9px 10px', borderLeft: `4px solid ${it.live.color}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 11, fontWeight: 800, background: '#0f172a', color: '#fff', padding: '1px 6px', borderRadius: 4 }}>
                      {it.routeCode}
                    </span>
                    <span
                      style={{
                        background: it.live.bg,
                        color: it.live.color,
                        fontSize: 10.5,
                        fontWeight: 700,
                        padding: '1px 7px',
                        borderRadius: 999,
                      }}
                    >
                      {L === 'en' ? it.live.en : L === 'ja' ? (it.live.ja || zhToJaText(it.live.zh)) : it.live.zh}
                    </span>
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4, color: '#0f172a' }}>
                    {pickName(it, L)}
                  </div>
                  <div style={{ fontSize: 11.2, color: '#475569', marginTop: 2 }}>
                    {L === 'en' ? it.connectsEn : L === 'ja' ? zhToJaText(it.connectsZh) : it.connectsZh} · {it.lengthKm} km
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
                    <span className="num" style={{ fontSize: 11, color: '#334155' }}>
                      ETC: {it.tollEtcJpy ? formatJpy(it.tollEtcJpy) : tr(L, '免費 / 鐵路', '無料 / 鉄道', 'Free')} ·{' '}
                      <span style={{ color: it.live.color }}>{L === 'en' ? it.live.reasonEn : L === 'ja' ? zhToJaText(it.live.reasonZh) : it.live.reasonZh}</span>
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '2px 7px', fontSize: 10.5 }}
                      onClick={() => {
                        onEnableLayer?.('expressways');
                        onFocusCorridor(it);
                      }}
                    >
                      <MapPin size={10} /> {tr(L, '查看', '詳細', 'Focus')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
