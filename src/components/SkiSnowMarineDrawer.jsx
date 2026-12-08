import { useMemo, useState } from 'react';
import { Flame, MapPin, Snowflake, Waves, X } from 'lucide-react';
import { PREF_BY_ID } from '../data/jpData';
import { JP_MARINE_POINTS } from '../data/jpExtendedData';
import { ALL_JP_ONSEN_SKI } from '../data/jpPoisData';
import { normalizeLang, pickName, tr, zhToJaText } from '../utils/i18n';

export default function SkiSnowMarineDrawer({
  lang,
  skiSnowLive,
  marineLive,
  onFocusPoi,
  onEnableLayer,
  onClose,
}) {
  const L = normalizeLang(lang);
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

  const prefNameOf = (id) => {
    const p = PREF_BY_ID[id];
    if (!p) return '';
    return L === 'en' ? p.name_en : L === 'ja' ? zhToJaText(p.name_zh) : p.name_zh;
  };

  return (
    <aside className="inspector" aria-label="Japan Live Ski Powder, Onsen & Marine Wave Monitor">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#0284c7', fontWeight: 700 }}>
            <Snowflake size={13} />
            {tr(L, '實時粉雪降雪預報 · 名湯溫泉 · 沿岸浪高海象', 'リアルタイム降雪予報・名湯温泉・沿岸波浪', 'Live Ski Powder · Onsen · Marine Waves')}
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
            <X size={14} />
          </button>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16 }}>
          {tr(L, '🎿 日本粉雪・名湯溫泉與海洋浪高監測', '🎿 パウダースノー・温泉・沿岸波浪モニター', '🎿 Ski Powder, Onsen & Marine Waves')}
        </h2>

        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 8 }}>
          <button type="button" className={`pill-btn ${tab === 'ski' ? 'active' : ''}`} onClick={() => setTab('ski')}>
            <Snowflake size={11} /> {tr(L, `滑雪場 (${skiList.length})`, `スキー場 (${skiList.length})`, `Ski (${skiList.length})`)}
          </button>
          <button type="button" className={`pill-btn ${tab === 'onsen' ? 'active' : ''}`} onClick={() => setTab('onsen')}>
            <Flame size={11} /> {tr(L, `溫泉鄉 (${onsenList.length})`, `温泉地 (${onsenList.length})`, `Onsen (${onsenList.length})`)}
          </button>
          <button type="button" className={`pill-btn ${tab === 'marine' ? 'active' : ''}`} onClick={() => setTab('marine')}>
            <Waves size={11} /> {tr(L, `海峽浪高 (${marineList.length})`, `沿岸波浪 (${marineList.length})`, `Marine (${marineList.length})`)}
          </button>
        </div>
      </div>

      <div className="inspector-body">
        {tab === 'ski' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#64748b' }}>
              <span>{tr(L, '按 72 小時預期新降雪量 (Open-Meteo) 排序', '72時間予想降雪量順 (Open-Meteo)', 'Sorted by 72h Forecast Snowfall')}</span>
              <button type="button" className="btn btn-sm" style={{ padding: '1px 6px', fontSize: 10.5 }} onClick={() => onEnableLayer?.('onsen_ski')}>
                {tr(L, '顯示地圖', '地図表示', 'Map')}
              </button>
            </div>
            {skiList.map((sk) => (
              <div key={sk.id} className="stat-card" style={{ padding: '8px 10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: '#0284c7' }}>
                    {prefNameOf(sk.prefId)}
                  </span>
                  {sk.snow ? (
                    <span className="num" style={{ background: sk.snow.snow72h >= 15 ? '#dbeafe' : '#f1f5f9', color: sk.snow.snow72h >= 15 ? '#1d4ed8' : '#334155', fontSize: 10.5, fontWeight: 800, padding: '1px 7px', borderRadius: 999 }}>
                      ❄️ 72h {sk.snow.snow72h}cm · {sk.snow.minTempC != null ? `${Math.round(sk.snow.minTempC)}°C` : ''}
                    </span>
                  ) : (
                    <span style={{ fontSize: 10, color: '#94a3b8' }}>Live loading…</span>
                  )}
                </div>
                <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4 }}>{pickName(sk, L)}</div>
                <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>
                  {L === 'en' ? sk.noteEn : L === 'ja' ? zhToJaText(sk.noteZh) : sk.noteZh}
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 5 }}>
                  <button type="button" className="btn btn-sm" style={{ padding: '2px 7px', fontSize: 10.5 }} onClick={() => onFocusPoi({ ...sk, category: 'onsen_ski' }, 'onsen_ski')}>
                    <MapPin size={10} /> {tr(L, '定位', '表示', 'Locate')}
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
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: '#db2777' }}>{prefNameOf(on.prefId)}</span>
                  <button type="button" className="btn btn-sm" style={{ padding: '1px 6px', fontSize: 10.5 }} onClick={() => onFocusPoi({ ...on, category: 'onsen_ski' }, 'onsen_ski')}>
                    <MapPin size={10} /> {tr(L, '定位', '表示', 'Locate')}
                  </button>
                </div>
                <div style={{ fontSize: 13, fontWeight: 700, marginTop: 3 }}>{pickName(on, L)}</div>
                <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>
                  {L === 'en' ? on.noteEn : L === 'ja' ? zhToJaText(on.noteZh) : on.noteZh}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'marine' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#64748b' }}>
              <span>{tr(L, '實時沿岸浪高、湧浪週期與海水溫度 (Open-Meteo Marine)', 'リアルタイム波高・周期・海面水温 (Open-Meteo)', 'Live Coastal Wave Height & Sea Temp')}</span>
              <button type="button" className="btn btn-sm" style={{ padding: '1px 6px', fontSize: 10.5 }} onClick={() => onEnableLayer?.('marine_buoys')}>
                {tr(L, '海象圖層', '波浪図', 'Map')}
              </button>
            </div>
            {marineList.map((m) => {
              const w = m.live?.waveHeightM;
              const rough = w != null && w >= 2.5;
              return (
                <div key={m.id} className="stat-card" style={{ padding: '8px 10px', borderLeft: `4px solid ${rough ? '#dc2626' : '#0284c7'}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13, fontWeight: 700 }}>{pickName(m, L)}</span>
                    <span className="num" style={{ fontSize: 12, fontWeight: 800, color: rough ? '#dc2626' : '#0284c7' }}>
                      {w != null ? `${w.toFixed(2)} m` : '—'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                    <span className="num" style={{ fontSize: 11, color: '#475569' }}>
                      {m.live?.wavePeriodS != null ? `${tr(L, '週期', '周期', 'Period')} ${m.live.wavePeriodS.toFixed(1)}s` : ''}
                      {m.live?.seaTempC != null ? ` · ${tr(L, '海溫', '水温', 'SST')} ${m.live.seaTempC.toFixed(1)}°C` : ''}
                    </span>
                    <button type="button" className="btn btn-sm" style={{ padding: '1px 6px', fontSize: 10.5 }} onClick={() => onFocusPoi({ ...m, ...(m.live || {}), category: 'marine_buoys' }, 'marine_buoys')}>
                      <MapPin size={10} /> {tr(L, '定位', '表示', 'Locate')}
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
