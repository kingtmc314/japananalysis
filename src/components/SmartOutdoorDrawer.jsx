import { useMemo, useState } from 'react';
import { Bike, Footprints, Mountain, Route, X } from 'lucide-react';
import { PREF_BY_ID } from '../data/jpData';
import { JP_OUTDOOR_TRAILS } from '../data/jpExtendedData';

export default function SmartOutdoorDrawer({
  lang,
  onSelectTrailOverlay,
  onEnableLayer,
  onClose,
}) {
  const isZh = lang === 'zh';
  const [cat, setCat] = useState('all'); // 'all' | 'cycling' | 'running' | 'hiking'

  const filtered = useMemo(
    () => JP_OUTDOOR_TRAILS.filter((t) => cat === 'all' || t.cat === cat),
    [cat]
  );

  return (
    <aside className="inspector" aria-label="Japan Smart Cycling, Running & Hiking Trails">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#15803d', fontWeight: 700 }}>
            <Footprints size={13} />
            {isZh ? `日本單車・跑步・百名山健行路線 (${JP_OUTDOOR_TRAILS.length})` : `Japan Outdoor Trails (${JP_OUTDOOR_TRAILS.length})`}
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
            <X size={14} />
          </button>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16 }}>
          {isZh ? '🚴 島波海道 / 琵琶湖 / 皇居跑 / 富士山登頂' : '🚴 Japan Cycling, Running & Hiking'}
        </h2>

        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 8 }}>
          {[
            { id: 'all', zh: '全部 (15)', en: 'All' },
            { id: 'cycling', zh: '🚴 單車道', en: 'Cycling' },
            { id: 'running', zh: '🏃 跑步路線', en: 'Running' },
            { id: 'hiking', zh: '🥾 登山古道', en: 'Hiking' },
          ].map((c) => (
            <button
              key={c.id}
              type="button"
              className={`pill-btn ${cat === c.id ? 'active' : ''}`}
              onClick={() => setCat(c.id)}
              style={{ fontSize: 10.5, padding: '2px 8px' }}
            >
              {isZh ? c.zh : c.en}
            </button>
          ))}
          <button
            type="button"
            className="btn btn-sm"
            style={{ marginLeft: 'auto', fontSize: 10.3 }}
            onClick={() => onEnableLayer?.('outdoor_trails')}
          >
            {isZh ? '全線圖層' : 'All Trails'}
          </button>
        </div>
      </div>

      <div className="inspector-body">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filtered.map((tr) => {
            const pref = PREF_BY_ID[tr.prefId];
            const color = tr.cat === 'cycling' ? '#0284c7' : tr.cat === 'running' ? '#ea580c' : '#15803d';
            const Icon = tr.cat === 'cycling' ? Bike : tr.cat === 'running' ? Footprints : Mountain;
            return (
              <div key={tr.id} className="stat-card" style={{ padding: '9px 10px', borderLeft: `4px solid ${color}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, fontWeight: 700, color }}>
                    <Icon size={12} /> {tr.cat.toUpperCase()} · {tr.diff}
                  </span>
                  <span className="num" style={{ fontSize: 11, fontWeight: 700, color: '#0f172a' }}>
                    {tr.distKm} km · ↑{tr.elevGainM}m
                  </span>
                </div>
                <div style={{ fontSize: 13.2, fontWeight: 700, marginTop: 4, color: '#0f172a' }}>
                  {isZh ? tr.zh : tr.en}
                </div>
                <div style={{ fontSize: 11.2, color: '#475569', marginTop: 2 }}>
                  {pref?.name_zh} · {tr.seasonZh} · {tr.noteZh}
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ background: color, borderColor: color, padding: '2px 8px', fontSize: 10.8 }}
                    onClick={() => {
                      onEnableLayer?.('outdoor_trails');
                      onSelectTrailOverlay?.({
                        coords: tr.coords,
                        color,
                        title: isZh ? tr.zh : tr.en,
                      });
                    }}
                  >
                    <Route size={11} /> {isZh ? '在地圖繪製路線' : 'Show Trail'}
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
