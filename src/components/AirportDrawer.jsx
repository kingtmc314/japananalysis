import { useMemo, useState } from 'react';
import { MapPin, Plane, Search, X } from 'lucide-react';
import { ALL_JP_AIRPORTS } from '../data/jpPoisData';
import { normalizeLang, pickName, tr, zhToJaText } from '../utils/i18n';
import { jpSearchIncludes } from '../utils/jpSearch';

export default function AirportDrawer({
  lang,
  cityLive,
  onFocusPoi,
  onEnableLayer,
  onClose,
}) {
  const L = normalizeLang(lang);
  const [query, setQuery] = useState('');
  const metarMap = cityLive?.airportsMetar || {};

  const list = useMemo(() => {
    const q = query.trim();
    return ALL_JP_AIRPORTS.filter((a) => {
      if (!q) return true;
      return jpSearchIncludes(`${a.zh} ${a.ja || ''} ${a.en} ${a.iata} ${a.icao}`, q);
    });
  }, [query]);

  return (
    <aside className="inspector" aria-label="Japan All 45 Airports & Live METAR">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#0369a1', fontWeight: 700 }}>
            <Plane size={13} />
            {tr(L, `全日本 ${ALL_JP_AIRPORTS.length} 機場 & 22 實時 METAR`, `日本全国 ${ALL_JP_AIRPORTS.length}空港・22実況 METAR`, `All ${ALL_JP_AIRPORTS.length} JP Airports & Live METAR`)}
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
            <X size={14} />
          </button>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16 }}>
          {tr(L, '✈️ 羽田・成田・關西・新千歲・福岡・那霸', '✈️ 羽田・成田・関西・新千歳・福岡・那覇空港', '✈️ Japan Airports & Live METAR')}
        </h2>

        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          <div className="search-wrap" style={{ flex: 1 }}>
            <Search size={13} className="search-icon" />
            <input
              type="text"
              className="search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr(L, '搜尋 HND / NRT / KIX / 関空 / 新千歳…', 'HND / NRT / KIX / 関空 / 新千歳 を検索…', 'Search HND / NRT / KIX…')}
            />
          </div>
          <button type="button" className="btn btn-sm" onClick={() => onEnableLayer?.('airports')}>
            {tr(L, '顯示地圖', '地図表示', 'Show Map')}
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
                    <span className="num" style={{ fontSize: 10.5, color: '#64748b' }}>{ap.paxM}M {tr(L, '旅客/年', '人/年', 'pax/yr')}</span>
                  )}
                </div>
                <div style={{ fontSize: 13.2, fontWeight: 700, marginTop: 4, color: '#0f172a' }}>
                  {pickName(ap, L)}
                </div>
                <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>
                  🚆 {L === 'en' ? ap.railEn : L === 'ja' ? zhToJaText(ap.railZh) : ap.railZh}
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
                    <MapPin size={10} /> {tr(L, '定位機場', '空港を表示', 'Locate')}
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
