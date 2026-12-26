import { useState } from 'react';
import {
  Activity,
  Bike,
  Box,
  CloudSun,
  Coins,
  Compass,
  History,
  LocateFixed,
  Navigation,
  Newspaper,
  Plane,
  Radio,
  Search,
  Snowflake,
  Sparkles,
  TrainFront,
  X,
} from 'lucide-react';
import { normalizeLang, tr } from '../utils/i18n';

export default function ToolsHubSheet({
  lang,
  mode,
  onClose,
  overlays,
  onToggleLiveTrains,
  liveData,
  cityLive,
  jpyRates,
  mapMode = '2d',
  onSetMapMode,
  onOpenCommandPalette,
  onOpenJourneyPlanner,
  onOpenRouteSearch,
  onOpenExpresswaysDrawer,
  onOpenAirportDrawer,
  onLocateMe,
  onOpenQuakeDrawer,
  onOpenAlertsDrawer,
  onOpenWeatherDrawer,
  onOpenToolkitDrawer,
  onOpenEventsDrawer,
  onOpenSkiMarineDrawer,
  onOpenOutdoorDrawer,
  onOpenChangelog,
}) {
  const L = normalizeLang(lang);
  const [innerTab, setInnerTab] = useState('transit');
  if (!mode) return null;

  const activeSection = mode === 'tools' ? innerTab : mode;

  const quakesCount = liveData?.quakes?.length || 0;
  const newsCount = cityLive?.liveNews?.length || 0;
  const railAlertsCount = cityLive?.railAlerts?.length || 0;
  const metarCount = Object.keys(cityLive?.airportsMetar || {}).length;
  const warningPrefCount = Object.values(liveData?.warningsByPref || {}).filter((w) => w.warnings?.length > 0).length;
  const hkdPer100Jpy = (jpyRates?.rates?.HKD || cityLive?.jpyRates?.rates?.HKD)
    ? ((jpyRates?.rates?.HKD || cityLive?.jpyRates?.rates?.HKD) * 100).toFixed(2)
    : null;

  const runAction = (fn) => {
    onClose?.();
    fn?.();
  };

  return (
    <>
      <div className="tools-hub-backdrop" onClick={onClose} aria-hidden="true" />
      <section
        className="tools-hub-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={
          activeSection === 'transit'
            ? tr(L, '交通工具中心', '交通ツールハブ', 'Transit Tools Hub')
            : tr(L, '防災・生活資訊中心', '防災・生活ハブ', 'Hazard & Life Hub')
        }
      >
        <div className="tools-hub-handle-row">
          <span className="drawer-drag-pill" />
        </div>
        <header className="tools-hub-hdr">
          <div className="tools-hub-title-wrap">
            {activeSection === 'transit' ? <TrainFront size={18} color="#1d4ed8" /> : <Sparkles size={18} color="#ea580c" />}
            <div>
              <h2 className="tools-hub-title">
                {activeSection === 'transit'
                  ? tr(L, '交通工具與路線檢索', '交通・乗換ツール', 'Transit & Navigation')
                  : tr(L, '防災速報與生活觀光', '防災・気象・観光ツール', 'Hazards, Weather & Toolkit')}
              </h2>
              <p className="tools-hub-sub">
                {activeSection === 'transit'
                  ? tr(L, '新幹線・在來線・高速道路・46機場・乘換案內', '新幹線・在来線・高速・46空港・乗換案内', 'Shinkansen, OSM Rail, Expressways, Airports & Routing')
                  : tr(L, '即時地震警報・9日預報・匯率免稅・四季祭典粉雪', '地震速報・9日間予報・為替免税・祭り・積雪波浪', 'Quakes, Warnings, Forecasts, JPY FX, Events & Outdoor')}
              </p>
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '5px 8px' }}>
            <X size={15} />
          </button>
        </header>

        {mode === 'tools' && (
          <div style={{ display: 'flex', gap: 6, padding: '0 14px 10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${activeSection === 'transit' ? 'btn-primary' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => setInnerTab('transit')}
            >
              <TrainFront size={13} /> {tr(L, '交通工具', '交通ツール', 'Transit')}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${activeSection === 'life' ? 'btn-primary' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => setInnerTab('life')}
            >
              <Sparkles size={13} /> {tr(L, '防災・生活', '防災・生活', 'Hazard & Life')}
              {newsCount > 0 && <span className="tab-badge" style={{ marginLeft: 4 }}>{newsCount}</span>}
            </button>
            {onSetMapMode && (
              <button
                type="button"
                className={`btn btn-sm ${mapMode === '3d' ? 'btn-active' : ''}`}
                onClick={() => runAction(() => onSetMapMode(mapMode === '3d' ? '2d' : '3d'))}
                title={tr(L, '切換 2D / 3D 立體地圖', '2D / 3D地図切替', 'Toggle 2D / 3D Map')}
              >
                <Box size={13} /> {mapMode === '3d' ? '2D' : '3D'}
              </button>
            )}
            {onOpenCommandPalette && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => runAction(onOpenCommandPalette)}
                title={tr(L, '開啟全站模糊搜尋 (⌘K)', 'サイト全体検索 (⌘K)', 'Open Global Fuzzy Search')}
              >
                <Search size={13} /> ⌘K
              </button>
            )}
          </div>
        )}

        <div className="tools-hub-body">
          {activeSection === 'transit' ? (
            <>
              <button
                type="button"
                className={`tools-hub-live-banner ${overlays?.live_trains ? 'on' : ''}`}
                onClick={onToggleLiveTrains}
              >
                <div className="tools-hub-live-left">
                  <Radio size={18} color={overlays?.live_trains ? '#dc2626' : '#475569'} />
                  <div>
                    <div className="tools-hub-live-title">
                      {tr(L, '全交通實時動態總開關', '全交通リアルタイム車両表示', 'All-System Live Vehicles')}
                    </div>
                    <div className="tools-hub-live-desc">
                      {overlays?.live_trains
                        ? tr(L, '已開啟實時定位追蹤（點擊暫停）', 'ライブ追跡ON（タップでOFF）', 'Live tracking active (Tap to pause)')
                        : tr(L, '整合實時 API 與時刻表，依 JST 營運時段顯示載具', '公式APIと時刻表を統合し、JST運行時間帯に表示', 'Show live API & in-service transit vehicles on map')}
                    </div>
                  </div>
                </div>
                <span className={`nav-dropdown-badge ${overlays?.live_trains ? 'on' : ''}`}>
                  {overlays?.live_trains ? 'LIVE ON' : 'OFF'}
                </span>
              </button>

              <div className="tools-hub-grid">
                <button type="button" className="tools-hub-card" onClick={() => runAction(onOpenJourneyPlanner)}>
                  <div className="tools-hub-icon" style={{ background: '#eff6ff', color: '#1d4ed8' }}>
                    <Compass size={18} />
                  </div>
                  <div className="tools-hub-card-text">
                    <strong>{tr(L, '乘換案內 Pro', '乗換案内 Pro', 'Norikae Pro')}</strong>
                    <span>{tr(L, '早・安・楽 最佳路線比較', '早・安・楽 ルート検索', 'Best Rail & Bus Routes')}</span>
                  </div>
                </button>

                <button type="button" className="tools-hub-card" onClick={() => runAction(onOpenRouteSearch)}>
                  <div className="tools-hub-icon" style={{ background: '#f0fdfa', color: '#0f766e' }}>
                    <Search size={18} />
                  </div>
                  <div className="tools-hub-card-text">
                    <strong>{tr(L, '全國路線檢索', '全国路線検索', 'All-Line Search')}</strong>
                    <span>{tr(L, '970+ 鐵路・高速・渡輪', '970+ 鉄道・高速・フェリー', '970+ Rail & Sea Lines')}</span>
                  </div>
                </button>

                <button
                  type="button"
                  className="tools-hub-card"
                  onClick={() => runAction(() => onOpenExpresswaysDrawer(railAlertsCount > 0 ? 'rail' : 'expressways'))}
                >
                  <div className="tools-hub-icon" style={{ background: '#fff7ed', color: '#ea580c' }}>
                    <Navigation size={18} />
                  </div>
                  <div className="tools-hub-card-text">
                    <strong>{tr(L, '高速道路・鐵路運行', '高速・列車運行情報', 'Highways & Delays')}</strong>
                    <span>
                      {railAlertsCount > 0
                        ? tr(L, `${railAlertsCount} 條延誤警報`, `${railAlertsCount}件遅延あり`, `${railAlertsCount} rail alerts`)
                        : tr(L, '55 條高速・大橋・隧道', '55高速・海峡大橋・トンネル', '55 Corridors & Bridges')}
                    </span>
                  </div>
                </button>

                <button type="button" className="tools-hub-card" onClick={() => runAction(onOpenAirportDrawer)}>
                  <div className="tools-hub-icon" style={{ background: '#f0f9ff', color: '#0369a1' }}>
                    <Plane size={18} />
                  </div>
                  <div className="tools-hub-card-text">
                    <strong>{tr(L, '全日本 46 機場', '全国 46 空港・METAR', 'All 46 Airports')}</strong>
                    <span>
                      {metarCount > 0
                        ? tr(L, `${metarCount} 座實時 METAR`, `${metarCount}空港 METAR実況`, `${metarCount} Live METAR`)
                        : tr(L, '航廈與空港聯絡軌道', 'アクセス鉄道ワンタッチ', 'Terminals & Rail Links')}
                    </span>
                  </div>
                </button>

                <button type="button" className="tools-hub-card tools-hub-card-wide" onClick={() => runAction(onLocateMe)}>
                  <div className="tools-hub-icon" style={{ background: '#f5f3ff', color: '#6d28d9' }}>
                    <LocateFixed size={18} />
                  </div>
                  <div className="tools-hub-card-text">
                    <strong>{tr(L, '我的位置・模擬城市定位', '現在地・主要都市シミュレート', 'My Location / Simulate JP City')}</strong>
                    <span>{tr(L, '一鍵搜尋周邊車站、醫院、便利店與氣象實況', '周辺駅・災害病院・コンビニ・天気を即座に確認', 'Inspect nearest stations, hospitals & live weather')}</span>
                  </div>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="tools-hub-sec-label">{tr(L, '防災與即時氣象', '防災・リアルタイム気象', 'Disasters & Weather')}</div>
              <div className="tools-hub-grid">
                <button type="button" className="tools-hub-card" onClick={() => runAction(onOpenQuakeDrawer)}>
                  <div className="tools-hub-icon" style={{ background: '#fef2f2', color: '#dc2626' }}>
                    <Activity size={18} />
                  </div>
                  <div className="tools-hub-card-text">
                    <strong>{tr(L, '地震・活火山・斷層', '地震・火山・活断層', 'Quakes & Volcanoes')}</strong>
                    <span className="num">{tr(L, `近 ${quakesCount} 震 / 117 火山`, `直近${quakesCount}件 / 117火山`, `${quakesCount} quakes / 117 volc`)}</span>
                  </div>
                </button>

                <button type="button" className="tools-hub-card" onClick={() => runAction(() => onOpenAlertsDrawer('news'))}>
                  <div className="tools-hub-icon" style={{ background: '#eef2ff', color: '#4f46e5' }}>
                    <Newspaper size={18} />
                  </div>
                  <div className="tools-hub-card-text">
                    <strong>{tr(L, 'NHK 速報與警報', 'NHKニュース・気象警報', 'News & Warnings')}</strong>
                    <span className="num">{tr(L, `${newsCount} 則速報 · ${warningPrefCount} 縣警報`, `${newsCount}件速報 · ${warningPrefCount}都道府県`, `${newsCount} news · ${warningPrefCount} warn`)}</span>
                  </div>
                </button>

                <button type="button" className="tools-hub-card tools-hub-card-wide" onClick={() => runAction(onOpenWeatherDrawer)}>
                  <div className="tools-hub-icon" style={{ background: '#e0f2fe', color: '#0284c7' }}>
                    <CloudSun size={18} />
                  </div>
                  <div className="tools-hub-card-text">
                    <strong>{tr(L, 'JMA 一週天氣預報・AMeDAS 極值', '気象庁 週間予報・アメダス観測', 'JMA 7-Day Forecast & AMeDAS')}</strong>
                    <span>{tr(L, '47 都道府縣逐日氣溫降水預報與 +60 分雷達開關', '全国の週間予報・極値ランキング・降水レーダー連動', '47-Prefecture forecast & +60m rain radar quick toggle')}</span>
                  </div>
                </button>
              </div>

              <div className="tools-hub-sec-label" style={{ marginTop: 12 }}>{tr(L, '旅遊工具與戶外探索', '観光ツール・季節・アウトドア', 'Travel Toolkit & Lifestyle')}</div>
              <div className="tools-hub-grid">
                <button type="button" className="tools-hub-card" onClick={() => runAction(onOpenToolkitDrawer)}>
                  <div className="tools-hub-icon" style={{ background: '#ecfdf5', color: '#059669' }}>
                    <Coins size={18} />
                  </div>
                  <div className="tools-hub-card-text">
                    <strong>{tr(L, '匯率免稅・JR Pass', '円為替・免税・JRパス', 'FX & JR Pass')}</strong>
                    <span className="num">{hkdPer100Jpy ? `¥100 ≈ HK$${hkdPer100Jpy}` : tr(L, '10% 免稅試算・油價', '10%免税・電力燃料', '10% Tax-Free & Power')}</span>
                  </div>
                </button>

                <button type="button" className="tools-hub-card" onClick={() => runAction(onOpenEventsDrawer)}>
                  <div className="tools-hub-icon" style={{ background: '#fdf2f8', color: '#db2777' }}>
                    <Sparkles size={18} />
                  </div>
                  <div className="tools-hub-card-text">
                    <strong>{tr(L, '祭典 & 櫻楓前線', '祭り・桜・紅葉前線', 'Festivals & Sakura')}</strong>
                    <span>{tr(L, '42 大祭典・47 縣花期', '全国祭り・47都道府県開花', '42 Events & 47-Pref Blooms')}</span>
                  </div>
                </button>

                <button type="button" className="tools-hub-card" onClick={() => runAction(onOpenSkiMarineDrawer)}>
                  <div className="tools-hub-icon" style={{ background: '#f0f9ff', color: '#0284c7' }}>
                    <Snowflake size={18} />
                  </div>
                  <div className="tools-hub-card-text">
                    <strong>{tr(L, '粉雪・溫泉・浪高', '積雪・温泉・波浪LIVE', 'Ski, Onsen & Marine')}</strong>
                    <span>{tr(L, '72h 新雪與 20 海峽實測', '72h降雪・名湯・海象実況', '72h Snowfall & 20 Straits')}</span>
                  </div>
                </button>

                <button type="button" className="tools-hub-card" onClick={() => runAction(onOpenOutdoorDrawer)}>
                  <div className="tools-hub-icon" style={{ background: '#f0fdf4', color: '#16a34a' }}>
                    <Bike size={18} />
                  </div>
                  <div className="tools-hub-card-text">
                    <strong>{tr(L, '單車與登山步道', 'サイクリング・登山道', 'Outdoor Trails')}</strong>
                    <span>{tr(L, '島波海道・琵琶湖・富士山', 'しまなみ海道・琵琶湖等15選', '15 Cycling & Hiking Routes')}</span>
                  </div>
                </button>
              </div>

              {onOpenChangelog && (
                <button
                  type="button"
                  className="tools-hub-footer-btn"
                  onClick={() => runAction(() => onOpenChangelog('guide'))}
                >
                  <History size={14} color="#1d4ed8" />
                  <span>{tr(L, '查看操作說明書與更新歷程', '操作ガイド・更新履歴を見る', 'Open User Guide & Release Notes')}</span>
                </button>
              )}
            </>
          )}
        </div>
      </section>
    </>
  );
}
