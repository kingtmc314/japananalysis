import { useMemo, useState } from 'react';
import { Calendar, Flower2, MapPin, Sparkles, X } from 'lucide-react';
import { JP_PREFECTURES, PREF_BY_ID } from '../data/jpData';
import { ALL_JP_EVENTS } from '../data/jpPoisData';

const CAT_LABELS = [
  { id: 'all', zh: '全部盛事', en: 'All' },
  { id: 'sakura', zh: '🌸 賞櫻', en: 'Sakura' },
  { id: 'koyo', zh: '🍁 紅葉', en: 'Autumn' },
  { id: 'festival', zh: '🏮 祭典', en: 'Festivals' },
  { id: 'fireworks', zh: '🎆 花火', en: 'Fireworks' },
  { id: 'winter', zh: '❄️ 雪祭燈飾', en: 'Winter' },
  { id: 'sports', zh: '🏃 馬拉松/F1', en: 'Sports' },
];

export default function EventsDrawer({
  lang,
  onFocusPoi,
  onEnableLayer,
  onSelectPrefecture,
  onClose,
}) {
  const isZh = lang === 'zh';
  const [tab, setTab] = useState('events'); // 'events' | 'sakura_koyo'
  const [cat, setCat] = useState('all');

  const events = useMemo(
    () => ALL_JP_EVENTS.filter((e) => cat === 'all' || e.cat === cat),
    [cat]
  );

  // Sort prefectures South -> North along Sakura front (Jan Okinawa -> Apr/May Hokkaido)
  const sortedFront = useMemo(
    () => [...JP_PREFECTURES].sort((a, b) => (a.sakuraIdx || 90) - (b.sakuraIdx || 90)),
    []
  );

  return (
    <aside className="inspector" aria-label="Japan Major Events & Sakura Front">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#db2777', fontWeight: 700 }}>
            <Sparkles size={13} />
            {isZh ? `日本祭典・花火・47縣櫻楓前線 (${ALL_JP_EVENTS.length})` : `JP Events & Sakura Front (${ALL_JP_EVENTS.length})`}
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
            <X size={14} />
          </button>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16 }}>
          {isZh ? '🌸 日本四季盛事與櫻花・紅葉前線' : '🌸 Festivals, Sakura & Koyo Front'}
        </h2>

        <div style={{ display: 'flex', gap: 4, marginTop: 8 }}>
          <button type="button" className={`pill-btn ${tab === 'events' ? 'active' : ''}`} onClick={() => setTab('events')}>
            <Calendar size={11} /> {isZh ? `四季盛事 (${ALL_JP_EVENTS.length})` : `Events (${ALL_JP_EVENTS.length})`}
          </button>
          <button type="button" className={`pill-btn ${tab === 'sakura_koyo' ? 'active' : ''}`} onClick={() => setTab('sakura_koyo')}>
            <Flower2 size={11} /> {isZh ? '47縣櫻楓開花日曆' : '47-Pref Sakura/Koyo'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            style={{ marginLeft: 'auto', fontSize: 10.5 }}
            onClick={() => onEnableLayer?.(tab === 'events' ? 'events' : 'sakura_koyo')}
          >
            {isZh ? '顯示圖層' : 'Map Layer'}
          </button>
        </div>
      </div>

      <div className="inspector-body">
        {tab === 'events' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {CAT_LABELS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`pill-btn ${cat === c.id ? 'active' : ''}`}
                  onClick={() => setCat(c.id)}
                  style={{ fontSize: 10.5, padding: '2px 7px' }}
                >
                  {isZh ? c.zh : c.en}
                </button>
              ))}
            </div>
            {events.map((ev) => {
              const pref = PREF_BY_ID[ev.prefId];
              return (
                <div key={ev.id} className="stat-card" style={{ padding: '8px 10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 10, fontWeight: 700, color: '#db2777', background: '#fdf2f8', padding: '1px 6px', borderRadius: 999 }}>
                      {isZh ? ev.seasonZh : ev.seasonEn}
                    </span>
                    <span style={{ fontSize: 10.5, color: '#64748b' }}>{pref?.name_zh}</span>
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4, color: '#0f172a' }}>
                    {isZh ? ev.zh : ev.en}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 5 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '2px 7px', fontSize: 10.5 }}
                      onClick={() => {
                        onEnableLayer?.('events');
                        onFocusPoi({ ...ev, category: 'events' }, 'events');
                      }}
                    >
                      <MapPin size={10} /> {isZh ? '定位會場' : 'Locate'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="stat-card" style={{ fontSize: 11.2, color: '#475569', padding: '7px 10px' }}>
              {isZh
                ? '依開花前線由南（1月沖繩）向北（4月底北海道）排列：顯示各縣平年櫻花開花及紅葉最佳觀賞期。'
                : 'Sorted South-to-North along Japan Sakura & Autumn Koyo fronts across all 47 prefectures.'}
            </div>
            {sortedFront.map((p) => (
              <div
                key={p.id}
                className="stat-card"
                style={{ padding: '7px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
                onClick={() => onSelectPrefecture?.(p.id)}
              >
                <div>
                  <div style={{ fontSize: 12.8, fontWeight: 700 }}>{isZh ? p.name_zh : p.name_en}</div>
                  <div style={{ fontSize: 10.5, color: '#64748b' }}>{p.capital_zh}</div>
                </div>
                <div className="num" style={{ display: 'flex', gap: 6, fontSize: 11 }}>
                  <span style={{ background: '#fdf2f8', color: '#db2777', padding: '2px 7px', borderRadius: 6, fontWeight: 700 }}>
                    🌸 {p.sakuraDate}
                  </span>
                  <span style={{ background: '#fff7ed', color: '#ea580c', padding: '2px 7px', borderRadius: 6, fontWeight: 700 }}>
                    🍁 {p.koyoDate}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
