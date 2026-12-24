// Interactive 47-Prefecture & 9-Region SVG Conquest Choropleth Map
// Renders directly from local public/data/jp-47-prefectures.geojson with Okinawa inset box
// (Zero external storage dependency; full parity with japan-castle-checkin JapanMapSVG).
import { useMemo, useState } from 'react';
import { JP_PREFECTURES } from '../data/jpData';
import { normalizeLang, tr } from '../utils/i18n';
import { PREF_TO_REGION9 } from '../utils/jpCheckinStore';

const PREF_BY_ID = Object.fromEntries(JP_PREFECTURES.map((p) => [p.id, p]));

function tierColor(count, isHovered) {
  if (count <= 0) return isHovered ? '#dbeafe' : '#eef2f7';
  if (count === 1) return isHovered ? '#fde68a' : '#fef3c7';
  if (count <= 3) return isHovered ? '#fbbf24' : '#fcd34d';
  if (count <= 7) return isHovered ? '#fb923c' : '#fdba74';
  if (count <= 15) return isHovered ? '#34d399' : '#6ee7b7';
  return isHovered ? '#047857' : '#10b981';
}

function projectRing(ring, isOkinawa) {
  // Mainland Japan bbox: lng 128.5..146.2, lat 30.0..45.8 -> viewBox 500 x 520
  // Okinawa inset box: lng 122.8..131.4, lat 24.0..28.5 -> mapped into bottom-left (16..158, 372..502)
  const parts = [];
  for (let i = 0; i < ring.length; i++) {
    const [lng, lat] = ring[i];
    let x;
    let y;
    if (isOkinawa) {
      x = 18 + ((lng - 122.8) / (131.4 - 122.8)) * 138;
      y = 502 - ((lat - 24.0) / (28.5 - 24.0)) * 126;
    } else {
      x = 24 + ((lng - 128.5) / (146.2 - 128.5)) * 456;
      y = 500 - ((lat - 30.0) / (45.8 - 30.0)) * 476;
    }
    parts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return `${parts.join('')}Z`;
}

function geomToPath(geom, isOkinawa) {
  if (!geom) return '';
  if (geom.type === 'Polygon') {
    return (geom.coordinates || []).map((r) => projectRing(r, isOkinawa)).join(' ');
  }
  if (geom.type === 'MultiPolygon') {
    return (geom.coordinates || [])
      .map((poly) => poly.map((r) => projectRing(r, isOkinawa)).join(' '))
      .join(' ');
  }
  return '';
}

export default function JapanConquestSvgMap({
  lang,
  prefGeoJson,
  visitedByPref = {}, // { '東京都': 5, ... }
  onSelectPrefectureName,
}) {
  const L = normalizeLang(lang);
  const [hovered, setHovered] = useState(null);

  const shapes = useMemo(() => {
    const feats = prefGeoJson?.features || [];
    return feats.map((f, idx) => {
      const pid = Number(f.properties?.id ?? f.properties?.jis ?? f.id);
      const pMeta = PREF_BY_ID[pid];
      const nameJa = pMeta?.name_ja || f.properties?.nam_ja || f.properties?.name || '';
      const nameZh = pMeta?.name_zh || nameJa;
      const nameEn = pMeta?.name_en || f.properties?.nam || nameJa;
      const isOkinawa = pid === 47 || /沖縄|沖繩|Okinawa/i.test(nameJa);
      return {
        key: `${pid || idx}_${nameJa}`,
        pid,
        nameJa,
        nameZh,
        nameEn,
        region: PREF_TO_REGION9[nameJa] || '',
        d: geomToPath(f.geometry, isOkinawa),
      };
    });
  }, [prefGeoJson]);

  const conqueredCount = Object.values(visitedByPref).filter((n) => n > 0).length;

  return (
    <div className="conquest-map-card">
      <div className="conquest-map-hdr">
        <div>
          <strong>🗾 {tr(L, '47 都道府縣征服進度地圖', '47都道府県 制覇マップ', '47-Prefecture Conquest Map')}</strong>
          <span className="num" style={{ marginLeft: 8, fontSize: 12, fontWeight: 700, color: '#059669' }}>
            {conqueredCount} / 47
          </span>
        </div>
        <div className="conquest-legend">
          {[
            { c: '#eef2f7', t: '0' },
            { c: '#fef3c7', t: '1' },
            { c: '#fcd34d', t: '2-3' },
            { c: '#fdba74', t: '4-7' },
            { c: '#6ee7b7', t: '8-15' },
            { c: '#10b981', t: '16+' },
          ].map((it) => (
            <span key={it.t} className="conquest-legend-item">
              <i style={{ background: it.c }} />
              {it.t}
            </span>
          ))}
        </div>
      </div>

      {!shapes.length ? (
        <div style={{ height: 320, display: 'grid', placeItems: 'center', fontSize: 12.5, color: '#64748b' }}>
          {tr(L, '正在載入 47 都道府縣邊界…', '47都道府県の境界データを読み込み中…', 'Loading 47-prefecture boundaries…')}
        </div>
      ) : (
        <div className="conquest-svg-wrap">
          <svg viewBox="0 0 500 520" className="conquest-svg" role="img" aria-label={tr(L, '日本 47 都道府縣征服地圖', '日本47都道府県制覇マップ', 'Japan 47 Prefecture Conquest Map')}>
            <rect width="500" height="520" fill="#f0f9ff" rx="12" />
            {/* Okinawa inset frame */}
            <rect x="12" y="366" width="152" height="142" rx="8" fill="#e0f2fe" stroke="#93c5fd" strokeDasharray="4 3" />
            <text x="20" y="382" fontSize="10" fill="#0369a1" fontWeight="700">
              {tr(L, '沖繩縣', '沖縄県', 'Okinawa')}
            </text>
            {shapes.map((s) => {
              const count = visitedByPref[s.nameJa] || visitedByPref[s.nameZh] || 0;
              const isHov = hovered?.key === s.key;
              return (
                <path
                  key={s.key}
                  d={s.d}
                  fill={tierColor(count, isHov)}
                  stroke={isHov ? '#1e3a8a' : '#94a3b8'}
                  strokeWidth={isHov ? 1.5 : 0.6}
                  style={{ cursor: 'pointer', transition: 'fill 150ms' }}
                  onMouseEnter={() => setHovered({ ...s, count })}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => onSelectPrefectureName?.(s.nameJa, s.pid)}
                />
              );
            })}
          </svg>
          {hovered && (
            <div className="conquest-tooltip">
              <strong>{L === 'en' ? hovered.nameEn : L === 'ja' ? hovered.nameJa : hovered.nameZh}</strong>
              <span>
                {hovered.region} ·{' '}
                <b className="num" style={{ color: hovered.count > 0 ? '#059669' : '#64748b' }}>
                  {hovered.count} {tr(L, '次打卡', '件チェックイン', 'check-ins')}
                </b>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
