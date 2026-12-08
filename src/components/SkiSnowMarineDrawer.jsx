import { useMemo, useState } from 'react';
import { Flame, MapPin, Snowflake, Waves, X } from 'lucide-react';
import { PREF_BY_ID } from '../data/jpData';
import { JP_MARINE_POINTS } from '../data/jpExtendedData';
import { ALL_JP_ONSEN_SKI } from '../data/jpPoisData';

export default function SkiSnowMarineDrawer({
  lang,
  skiSnowLive,
  marineLive,
  onFocusPoi,
  onEnableLayer,
  onClose,
}) {
  const isZh = lang === 'zh';
  const [tab, setTab] = useState('ski'); // 'ski' | 'onsen' | 'marine'

  const skiList = useMemo(
    () =>
      ALL_JP_ONSEN_SKI.filter((x) => x.cat === 'ski')
        .map((sk) => ({ ...sk, snow: skiSnowLive?.[sk.id] || null }))
        .sort((a, b) => (b.snow?.snow72h ?? -1) - (a.snow?.snow72h ?? -1)),
    [skiSnowLive]
  );

  const onsenList = useMemo(() => ALL_JP_ONSEN_SKI.filter((x) => x.cat === 'onsen'), []);

  const marineList = useMemo(
    () =>
      JP_MARINE_POINTS.map((pt) => ({
        ...pt,
        live: marineLive?.[pt.id] || null,
      })).sort((a, b) => (b.live?.waveHeightM ?? -1) - (a.live?.waveHeightM ?? -1)),
    [marineLive]
  );

  return (
    <aside className="inspector" aria-label="Japan Live Ski Powder, Onsen & Marine Wave Monitor">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#0284c7', fontWeight: 700 }}>
            <Snowflake size={13} />
            {isZh ? '實時粉雪降雪預報 · 名湯溫泉 · 沿岸浪高海象' : 'Live Ski Powder · Onsen · Marine Waves'}
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
            <X size={14} />
          </button>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16 }}>
          {isZh ? '🎿 日本粉雪・名湯溫泉與海洋浪高監測' : '🎿 Ski Powder, Onsen & Marine Waves'}
        </h2>

        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 8 }}>
          <button type="button" className={`pill-btn ${tab === 'ski' ? 'active' : ''}`} onClick={() => setTab('ski')}>
            <Snowflake size={11} /> {isZh ? `滑雪場 (${skiList.length})` : `Ski (${skiList.length})`}
          </button>
          <button type="button" className={`pill-btn ${tab === 'onsen' ? 'active' : ''}`} onClick={() => setTab('onsen')}>
            <Flame size={11} /> {isZh ? `溫泉鄉 (${onsenList.length})` : `Onsen (${onsenList.length})`}
          </button>
          <button type="button" className={`pill-btn ${tab === 'marine' ? 'active' : ''}`} onClick={() => setTab('marine')}>
            <Waves size={11} /> {isZh ? `海峽浪高 (${marineList.length})` : `Marine (${marineList.length})`}
          </button>
        </div>
      </div>

      <div className="inspector-body">
        {tab === 'ski' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#64748b' }}>
              <span>{isZh ? '按 72 小時預期新降雪量 (Open-Meteo) 排序' : 'Sorted by 72h Forecast Snowfall'}</span>
              <button type="button" className="btn btn-sm" style={{ padding: '1px 6px', fontSize: 10.5 }} onClick={() => onEnableLayer?.('onsen_ski')}>
                {isZh ? '顯示地圖' : 'Map'}
              </button>
            </div>
            {skiList.map((sk) => (
              <div key={sk.id} className="stat-card" style={{ padding: '8px 10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: '#0284c7' }}>
                    {PREF_BY_ID[sk.prefId]?.name_zh}
                  </span>
                  {sk.snow ? (
                    <span className="num" style={{ background: sk.snow.snow72h >= 15 ? '#dbeafe' : '#f1f5f9', color: sk.snow.snow72h >= 15 ? '#1d4ed8' : '#334155', fontSize: 10.5, fontWeight: 800, padding: '1px 7px', borderRadius: 999 }}>
                      ❄️ 72h {sk.snow.snow72h}cm · {sk.snow.minTempC != null ? `${Math.round(sk.snow.minTempC)}°C` : ''}
                    </span>
                  ) : (
                    <span style={{ fontSize: 10, color: '#94a3b8' }}>Live loading…</span>
                  )}
                </div>
                <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4 }}>{isZh ? sk.zh : sk.en}</div>
                <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>{isZh ? sk.noteZh : sk.noteEn}</div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 5 }}>
                  <button type="button" className="btn btn-sm" style={{ padding: '2px 7px', fontSize: 10.5 }} onClick={() => onFocusPoi({ ...sk, category: 'onsen_ski' }, 'onsen_ski')}>
                    <MapPin size={10} /> {isZh ? '定位' : 'Locate'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'onsen' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {onsenList.map((on) => (
              <div key={on.id} className="stat-card" style={{ padding: '8px 10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: '#db2777' }}>{PREF_BY_ID[on.prefId]?.name_zh}</span>
                  <button type="button" className="btn btn-sm" style={{ padding: '1px 6px', fontSize: 10.5 }} onClick={() => onFocusPoi({ ...on, category: 'onsen_ski' }, 'onsen_ski')}>
                    <MapPin size={10} /> {isZh ? '定位' : 'Locate'}
                  </button>
                </div>
                <div style={{ fontSize: 13, fontWeight: 700, marginTop: 3 }}>{isZh ? on.zh : on.en}</div>
                <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>{isZh ? on.noteZh : on.noteEn}</div>
              </div>
            ))}
          </div>
        )}

        {tab === 'marine' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#64748b' }}>
              <span>{isZh ? '實時沿岸浪高、湧浪週期與海水溫度 (Open-Meteo Marine)' : 'Live Coastal Wave Height & Sea Temp'}</span>
              <button type="button" className="btn btn-sm" style={{ padding: '1px 6px', fontSize: 10.5 }} onClick={() => onEnableLayer?.('marine_buoys')}>
                {isZh ? '海象圖層' : 'Map'}
              </button>
            </div>
            {marineList.map((m) => {
              const w = m.live?.waveHeightM;
              const rough = w != null && w >= 2.5;
              return (
                <div key={m.id} className="stat-card" style={{ padding: '8px 10px', borderLeft: `4px solid ${rough ? '#dc2626' : '#0284c7'}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13, fontWeight: 700 }}>{isZh ? m.zh : m.en}</span>
                    <span className="num" style={{ fontSize: 12, fontWeight: 800, color: rough ? '#dc2626' : '#0284c7' }}>
                      {w != null ? `${w.toFixed(2)} m` : '—'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                    <span className="num" style={{ fontSize: 11, color: '#475569' }}>
                      {m.live?.wavePeriodS != null ? `週期 ${m.live.wavePeriodS.toFixed(1)}s` : ''}
                      {m.live?.seaTempC != null ? ` · 海溫 ${m.live.seaTempC.toFixed(1)}°C` : ''}
                    </span>
                    <button type="button" className="btn btn-sm" style={{ padding: '1px 6px', fontSize: 10.5 }} onClick={() => onFocusPoi({ ...m, ...(m.live || {}), category: 'marine_buoys' }, 'marine_buoys')}>
                      <MapPin size={10} /> {isZh ? '定位' : 'Locate'}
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
