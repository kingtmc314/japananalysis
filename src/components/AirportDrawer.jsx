import { useMemo, useState } from 'react';
import { MapPin, Plane, Search, X } from 'lucide-react';
import { ALL_JP_AIRPORTS } from '../data/jpPoisData';

export default function AirportDrawer({
  lang,
  cityLive,
  onFocusPoi,
  onEnableLayer,
  onClose,
}) {
  const isZh = lang === 'zh';
  const [query, setQuery] = useState('');
  const metarMap = cityLive?.airportsMetar || {};

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_JP_AIRPORTS.filter((a) => {
      if (!q) return true;
      return `${a.zh} ${a.en} ${a.iata} ${a.icao}`.toLowerCase().includes(q);
    });
  }, [query]);

  return (
    <aside className="inspector" aria-label="Japan All 45 Airports & Live METAR">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#0369a1', fontWeight: 700 }}>
            <Plane size={13} />
            {isZh ? `全日本 ${ALL_JP_AIRPORTS.length} 機場 & 22 實時 METAR` : `All ${ALL_JP_AIRPORTS.length} JP Airports & Live METAR`}
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
            <X size={14} />
          </button>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16 }}>
          {isZh ? '✈️ 羽田・成田・關西・新千歲・福岡・那霸' : '✈️ Japan Airports & Live METAR'}
        </h2>

        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          <div className="search-wrap" style={{ flex: 1 }}>
            <Search size={13} className="search-icon" />
            <input
              type="text"
              className="search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isZh ? '搜尋 HND / NRT / KIX / CTS / OKA…' : 'Search HND / NRT / KIX…'}
            />
          </div>
          <button type="button" className="btn btn-sm" onClick={() => onEnableLayer?.('airports')}>
            {isZh ? '顯示地圖' : 'Show Map'}
          </button>
        </div>
      </div>

      <div className="inspector-body">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {list.map((ap) => {
            const m = metarMap[ap.icao];
            const fltColor =
              m?.fltCat === 'VFR'
                ? '#15803d'
                : m?.fltCat === 'MVFR'
                ? '#0284c7'
                : m?.fltCat === 'IFR'
                ? '#dc2626'
                : '#64748b';
            return (
              <div key={ap.icao} className="stat-card" style={{ padding: '9px 10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, background: '#0369a1', color: '#fff', padding: '1px 6px', borderRadius: 4 }}>
                    {ap.iata} / {ap.icao}
                  </span>
                  {m?.fltCat ? (
                    <span className="num" style={{ fontSize: 10.5, fontWeight: 800, color: fltColor }}>
                      {m.fltCat} · {m.temp != null ? `${m.temp}°C` : ''} · {m.wspd != null ? `${m.wspd}kt` : ''}
                    </span>
                  ) : (
                    <span className="num" style={{ fontSize: 10.5, color: '#64748b' }}>{ap.paxM}M pax/yr</span>
                  )}
                </div>
                <div style={{ fontSize: 13.2, fontWeight: 700, marginTop: 4, color: '#0f172a' }}>
                  {isZh ? ap.zh : ap.en}
                </div>
                <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>
                  🚆 {isZh ? ap.railZh : ap.railEn}
                </div>
                {m?.rawOb && (
                  <div className="num" style={{ fontSize: 10, color: '#64748b', background: '#f8fafc', padding: '3px 6px', borderRadius: 5, marginTop: 5, wordBreak: 'break-all' }}>
                    {m.rawOb}
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '2px 7px', fontSize: 10.5 }}
                    onClick={() => {
                      onEnableLayer?.('airports');
                      onFocusPoi({ ...ap, category: 'airports', metar: m }, 'airports');
                    }}
                  >
                    <MapPin size={10} /> {isZh ? '定位機場' : 'Locate'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
