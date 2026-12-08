import { useMemo, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import {
  ALL_JP_EXPRESSWAYS,
  EXPRESSWAY_CATS,
  evaluateExpresswayLive,
} from '../data/expresswaysData';
import { normalizeLang, pickName, tr, zhToJaText } from '../utils/i18n';
import { jpSearchIncludes } from '../utils/jpSearch';
import { formatJpy } from '../utils/metrics';

export default function ExpresswaysDrawer({
  lang,
  liveData,
  cityLive,
  onFocusCorridor,
  onEnableLayer,
  onClose,
}) {
  const L = normalizeLang(lang);
  const [catFilter, setCatFilter] = useState('all');
  const [query, setQuery] = useState('');

  const enriched = useMemo(
    () =>
      ALL_JP_EXPRESSWAYS.map((item) => ({
        ...item,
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
    return enriched.filter((it) => {
      if (catFilter !== 'all' && it.cat !== catFilter) return false;
      if (q) {
        const hay = `${it.zh} ${it.ja || ''} ${it.en} ${it.routeCode} ${it.connectsZh} ${it.connectsEn}`;
        if (!jpSearchIncludes(hay, q)) return false;
      }
      return true;
    });
  }, [enriched, catFilter, query]);

  const alertCount = enriched.filter(
    (x) => x.live.flowKey === 'incident' || x.live.flowKey === 'congested'
  ).length;

  return (
    <aside className="inspector" aria-label="Japan Expressways, Bridges & Tunnels">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ color: '#0f766e', fontWeight: 700 }}>
            🛣️ {tr(L, `全日本高速道路・大橋・長隧道 (${ALL_JP_EXPRESSWAYS.length})`, `高速道路・大橋・トンネル (${ALL_JP_EXPRESSWAYS.length})`, `JP Expressways & Bridges (${ALL_JP_EXPRESSWAYS.length})`)}
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
            <X size={14} />
          </button>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16 }}>
          {tr(L, '高速幹線・跨海大橋・ETC 收費實況', '高速幹線・海峡大橋・ETC料金情報', 'Expressway Live Flow & ETC Tolls')}
        </h2>

        <div style={{ display: 'flex', gap: 6, marginTop: 8, alignItems: 'center' }}>
          <div className="search-wrap" style={{ flex: 1 }}>
            <Search size={13} className="search-icon" />
            <input
              type="text"
              className="search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr(L, '搜尋 E1 東名、首都高、明石大橋…', 'E1 東名・首都高・明石大橋 を検索…', 'Search E1, Shuto, Akashi…')}
            />
          </div>
          <button
            type="button"
            className="btn btn-sm"
            style={{ fontSize: 10.5 }}
            onClick={() => onEnableLayer?.('expressways')}
          >
            {tr(L, '開路況線', '道路線表示', 'Show Lines')}
          </button>
        </div>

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
      </div>

      <div className="inspector-body">
        <div
          className="stat-card"
          style={{
            marginBottom: 8,
            padding: '7px 10px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 11.5,
          }}
        >
          <span>{tr(L, '受氣象警報／地震／繁忙影響路段', '気象警報・地震・渋滞影響区間', 'Corridors with Weather/Traffic Alerts')}</span>
          <strong className="num" style={{ color: alertCount > 0 ? '#dc2626' : '#15803d' }}>
            {alertCount} / {enriched.length}
          </strong>
        </div>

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
                  {L === 'en' ? it.live.en : L === 'ja' ? zhToJaText(it.live.zh) : it.live.zh}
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
      </div>
    </aside>
  );
}
