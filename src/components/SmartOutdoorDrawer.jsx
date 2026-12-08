import { useMemo, useState } from 'react';
import { Bike, Footprints, Mountain, Route, X } from 'lucide-react';
import { PREF_BY_ID } from '../data/jpData';
import { JP_OUTDOOR_TRAILS } from '../data/jpExtendedData';
import { normalizeLang, pickName, tr, zhToJaText } from '../utils/i18n';

export default function SmartOutdoorDrawer({
  lang,
  onSelectTrailOverlay,
  onEnableLayer,
  onClose,
}) {
  const L = normalizeLang(lang);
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
            {tr(L, `日本單車・跑步・百名山健行路線 (${JP_OUTDOOR_TRAILS.length})`, `日本サイクリング・ランニング・登山道 (${JP_OUTDOOR_TRAILS.length})`, `Japan Outdoor Trails (${JP_OUTDOOR_TRAILS.length})`)}
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
            <X size={14} />
          </button>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16 }}>
          {tr(L, '🚴 島波海道 / 琵琶湖 / 皇居跑 / 富士山登頂', '🚴 しまなみ海道 / ビワイチ / 皇居ラン / 富士山', '🚴 Japan Cycling, Running & Hiking')}
        </h2>

        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 8 }}>
          {[
            { id: 'all', zh: `全部 (${JP_OUTDOOR_TRAILS.length})`, ja: `すべて (${JP_OUTDOOR_TRAILS.length})`, en: 'All' },
            { id: 'cycling', zh: '🚴 單車道', ja: '🚴 サイクリング', en: 'Cycling' },
            { id: 'running', zh: '🏃 跑步路線', ja: '🏃 ランニング', en: 'Running' },
            { id: 'hiking', zh: '🥾 登山古道', ja: '🥾 登山道・古道', en: 'Hiking' },
          ].map((c) => (
            <button
              key={c.id}
              type="button"
              className={`pill-btn ${cat === c.id ? 'active' : ''}`}
              onClick={() => setCat(c.id)}
              style={{ fontSize: 10.5, padding: '2px 8px' }}
            >
              {pickName(c, L)}
            </button>
          ))}
          <button
            type="button"
            className="btn btn-sm"
            style={{ marginLeft: 'auto', fontSize: 10.3 }}
            onClick={() => onEnableLayer?.('outdoor_trails')}
          >
            {tr(L, '全線圖層', '全線表示', 'All Trails')}
          </button>
        </div>
      </div>

      <div className="inspector-body">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filtered.map((trail) => {
            const pref = PREF_BY_ID[trail.prefId];
            const color = trail.cat === 'cycling' ? '#0284c7' : trail.cat === 'running' ? '#ea580c' : '#15803d';
            const Icon = trail.cat === 'cycling' ? Bike : trail.cat === 'running' ? Footprints : Mountain;
            const prefName = pref ? (L === 'en' ? pref.name_en : L === 'ja' ? zhToJaText(pref.name_zh) : pref.name_zh) : '';
            return (
              <div key={trail.id} className="stat-card" style={{ padding: '9px 10px', borderLeft: `4px solid ${color}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, fontWeight: 700, color }}>
                    <Icon size={12} /> {trail.cat.toUpperCase()} · {trail.diff}
                  </span>
                  <span className="num" style={{ fontSize: 11, fontWeight: 700, color: '#0f172a' }}>
                    {trail.distKm} km · ↑{trail.elevGainM}m
                  </span>
                </div>
                <div style={{ fontSize: 13.2, fontWeight: 700, marginTop: 4, color: '#0f172a' }}>
                  {pickName(trail, L)}
                </div>
                <div style={{ fontSize: 11.2, color: '#475569', marginTop: 2 }}>
                  {prefName} · {L === 'en' ? (trail.seasonEn || trail.seasonZh) : L === 'ja' ? zhToJaText(trail.seasonZh) : trail.seasonZh} · {L === 'en' ? (trail.noteEn || trail.noteZh) : L === 'ja' ? zhToJaText(trail.noteZh) : trail.noteZh}
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ background: color, borderColor: color, padding: '2px 8px', fontSize: 10.8 }}
                    onClick={() => {
                      onEnableLayer?.('outdoor_trails');
                      onSelectTrailOverlay?.({
                        coords: trail.coords,
                        color,
                        title: pickName(trail, L),
                      });
                    }}
                  >
                    <Route size={11} /> {tr(L, '在地圖繪製路線', '地図にルート描画', 'Show Trail')}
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
