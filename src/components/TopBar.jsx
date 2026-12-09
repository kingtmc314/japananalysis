import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  ChevronDown,
  CloudSun,
  Coins,
  Compass,
  GitCompareArrows,
  Globe,
  History,
  Map as MapIcon,
  Menu,
  Newspaper,
  RefreshCw,
  ShieldAlert,
  Sliders,
  Sparkles,
  TrainFront,
} from 'lucide-react';
import { APP_VERSION } from '../data/changelogData';
import { getShindoMeta } from '../utils/metrics';
import { tr } from '../utils/i18n';

const LANG_OPTIONS = [
  { id: 'zh', label: '繁體中文', short: '繁中' },
  { id: 'ja', label: '日本語', short: '日本語' },
  { id: 'en', label: 'English', short: 'EN' },
];

export default function TopBar({
  lang,
  onSetLang,
  onToggleLang,
  activeView,
  setActiveView,
  compareCount,
  activeDrawer,
  sidebarOpen,
  onToggleSidebar,
  liveData,
  cityLive,
  jpyRates,
  loadingLive,
  onRefreshLive,
  hasUnreadVersion,
  onOpenChangelog,
  onOpenAlertsDrawer,
  onOpenQuakeDrawer,
  onOpenWeatherDrawer,
  onOpenJourneyPlanner,
  onOpenRouteSearch,
  onOpenExpresswaysDrawer,
  onOpenAirportDrawer,
  onOpenEventsDrawer,
  onOpenToolkitDrawer,
  onOpenOutdoorDrawer,
  onOpenSkiMarineDrawer,
  onLocateMe,
  overlays,
  setOverlays,
}) {
  const [openMenu, setOpenMenu] = useState(null); // null | 'disaster' | 'transit' | 'explore' | 'analytics' | 'lang'
  const navRef = useRef(null);
  const langRef = useRef(null);

  useEffect(() => {
    const onDocDown = (e) => {
      const inNav = navRef.current && navRef.current.contains(e.target);
      const inLang = langRef.current && langRef.current.contains(e.target);
      if (!inNav && !inLang) setOpenMenu(null);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('touchstart', onDocDown, { passive: true });
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('touchstart', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const quakes = liveData?.quakes || [];
  const latestQuake = quakes[0] || null;
  const maxRecentScale = quakes.slice(0, 6).reduce((mx, q) => Math.max(mx, q.maxScale || 0), 0);
  const shindoMeta = getShindoMeta(latestQuake?.maxScale || 0);
  const shindoText = tr(lang, shindoMeta.zh, shindoMeta.ja, shindoMeta.en);

  const elevatedVolcanoes = (liveData?.volcanoes || []).filter((v) => v.alertLevel >= 2);
  const warningsArr = Object.values(liveData?.warningsByPref || {});
  const specialPrefCount = warningsArr.filter((w) => w.special?.length > 0).length;
  const warningPrefCount = warningsArr.filter((w) => w.warnings?.length > 0).length;
  const typhoons = liveData?.typhoons || [];

  const tokyoTemp = liveData?.amedas?.byPref?.[13]?.temp;
  const tokyoAqi = liveData?.aqiByPref?.[13]?.usAqi;
  const newsCount = cityLive?.liveNews?.length || 0;
  const railAlertsCount = cityLive?.railAlerts?.length || 0;
  const metarCount = Object.keys(cityLive?.airportsMetar || {}).length;
  const tepco = cityLive?.tepcoPower;
  const hkdPer100Jpy = (jpyRates?.rates?.HKD || cityLive?.jpyRates?.rates?.HKD)
    ? ((jpyRates?.rates?.HKD || cityLive?.jpyRates?.rates?.HKD) * 100).toFixed(2)
    : null;

  const liveSourceCount =
    (liveData?.status?.p2pquake ? 1 : 0) +
    (liveData?.status?.jmaWarnings ? 1 : 0) +
    (liveData?.status?.jmaAmedas ? 1 : 0) +
    (liveData?.status?.jmaVolcano ? 1 : 0) +
    (liveData?.status?.openMeteoAqi ? 1 : 0) +
    (liveData?.status?.himawari ? 1 : 0) +
    (newsCount > 0 ? 1 : 0) +
    (metarCount > 0 ? 1 : 0) +
    (tepco ? 1 : 0);

  const runNavAction = (fn) => {
    setOpenMenu(null);
    if (activeView !== 'map') setActiveView('map');
    fn?.();
  };

  const toggleOverlay = (key) => {
    setOpenMenu(null);
    if (activeView !== 'map') setActiveView('map');
    setOverlays?.((p) => ({ ...p, [key]: !p[key] }));
  };

  const disasterActive = ['alerts', 'quake', 'weather'].includes(activeDrawer);
  const transitActive = ['journey', 'route_search', 'expressways', 'airport', 'nearby', 'shinkansen'].includes(activeDrawer);
  const exploreActive = ['events', 'toolkit', 'outdoor', 'ski_marine'].includes(activeDrawer);

  const bannerPills = [];
  if (specialPrefCount > 0) {
    bannerPills.push({
      key: 'special',
      text: `🚨 ${tr(
        lang,
        `氣象廳特別警報生效中（${specialPrefCount} 都道府縣）`,
        `気象庁特別警報発令中（${specialPrefCount} 都道府県）`,
        `JMA Emergency Warning (${specialPrefCount} Prefs)`
      )}`,
    });
  }
  if (warningPrefCount > 0) {
    bannerPills.push({
      key: 'warning',
      text: `🌩️ ${tr(
        lang,
        `JMA 氣象警報發布中（${warningPrefCount} 縣）`,
        `気象庁 警報発表中（${warningPrefCount} 都道府県）`,
        `JMA Active Warnings (${warningPrefCount} Prefs)`
      )}`,
    });
  }
  if (maxRecentScale >= 40 && latestQuake) {
    bannerPills.push({
      key: 'quake',
      text: `🌋 ${latestQuake.hypocenter} M${latestQuake.magnitude?.toFixed(1)} · ${shindoText}`,
    });
  }
  if (typhoons.length > 0) {
    bannerPills.push({
      key: 'typhoon',
      text: `🌀 ${tr(lang, `台風情報監測中 (${typhoons.length})`, `台風情報監視中 (${typhoons.length})`, `Typhoon Watch (${typhoons.length})`)}`,
    });
  }
  const volcanoLv4 = elevatedVolcanoes.filter((v) => v.alertLevel >= 4);
  if (volcanoLv4.length > 0) {
    bannerPills.push({
      key: 'volcano',
      text: `⛰️ ${tr(lang, `火山警戒 Lv4+ (${volcanoLv4.length})`, `噴火警戒レベル4以上 (${volcanoLv4.length})`, `Volcano Alert Lv4+ (${volcanoLv4.length})`)}`,
    });
  }

  const currentLangMeta = LANG_OPTIONS.find((o) => o.id === lang) || LANG_OPTIONS[0];

  return (
    <>
      <header className="topbar">
        <div className="brand">
          <button
            id="btn-toggle-sidebar"
            className="btn btn-sm mobile-toggle-btn"
            onClick={onToggleSidebar}
            aria-label={tr(lang, '切換側欄', 'メニュー切替', 'Toggle controls')}
            aria-expanded={Boolean(sidebarOpen)}
          >
            <Menu size={16} />
          </button>
          <div className="brand-mark" style={{ background: 'linear-gradient(135deg, #0b5cab 0%, #b91c1c 100%)' }}>
            JP
          </div>
          <div>
            <h1 className="brand-title">
              {tr(lang, '日本全能地理與實時監察平台', '日本全国リアルタイム地理・防災プラットフォーム', 'JP InfoMap Pro')}
            </h1>
            <div className="brand-subtitle">
              {tr(
                lang,
                '47都道府縣 · OSM實測鐵路 · 防災氣象實況',
                '47都道府県 · OSM実測鉄道 · 防災・気象リアルタイム',
                '47 Prefs · OSM Exact Rail · Live Hazards'
              )}
            </div>
          </div>
        </div>

        <nav className="nav-tabs" ref={navRef} aria-label="Main Navigation">
          <button
            id="tab-map"
            type="button"
            className={`nav-tab ${activeView === 'map' && !disasterActive && !transitActive && !exploreActive ? 'active' : ''}`}
            onClick={() => {
              setOpenMenu(null);
              setActiveView('map');
            }}
          >
            <MapIcon size={14} />
            <span>{tr(lang, '互動地圖', 'インタラクティブ地図', 'Map')}</span>
          </button>

          {/* Disaster & Weather Dropdown */}
          <div className="nav-dropdown-wrap">
            <button
              id="tab-disaster-menu"
              type="button"
              className={`nav-tab ${openMenu === 'disaster' || disasterActive ? 'active' : ''}`}
              onClick={() => setOpenMenu((m) => (m === 'disaster' ? null : 'disaster'))}
              aria-expanded={openMenu === 'disaster'}
            >
              <Activity size={14} />
              <span>{tr(lang, '防災氣象', '防災・気象', 'Disaster')}</span>
              {(specialPrefCount > 0 || maxRecentScale >= 40) && (
                <span className="nav-tab-badge-alert">{specialPrefCount || shindoMeta.label}</span>
              )}
              <ChevronDown size={12} />
            </button>
            {openMenu === 'disaster' && (
              <div className="nav-dropdown-menu" role="menu">
                <button type="button" className={`nav-dropdown-item ${activeDrawer === 'quake' ? 'active' : ''}`} onClick={() => runNavAction(onOpenQuakeDrawer)}>
                  <span>🌋 {tr(lang, '地震震度 & 117 活火山警戒', '地震情報 & 117 活火山警戒', 'Earthquakes & 117 Volcanoes')}</span>
                  <span className={`nav-dropdown-badge ${maxRecentScale >= 40 ? 'alert' : ''}`}>{quakes.length}</span>
                </button>
                <button type="button" className={`nav-dropdown-item ${activeDrawer === 'alerts' ? 'active' : ''}`} onClick={() => runNavAction(() => onOpenAlertsDrawer('news'))}>
                  <span>📰 {tr(lang, 'NHK 即時新聞 · 鐵路延誤', 'NHKニュース・列車運行情報', 'NHK Live News & Rail Alerts')}</span>
                  {newsCount > 0 && <span className="nav-dropdown-badge on">{newsCount}</span>}
                </button>
                <button type="button" className={`nav-dropdown-item ${activeDrawer === 'weather' ? 'active' : ''}`} onClick={() => runNavAction(onOpenWeatherDrawer)}>
                  <span>🌦️ {tr(lang, 'JMA 一週預報 · AMeDAS 極值', '気象庁 週間予報・アメダス極値', 'JMA 7-Day & AMeDAS')}</span>
                  {warningPrefCount > 0 && <span className="nav-dropdown-badge alert">{tr(lang, `${warningPrefCount}縣`, `${warningPrefCount}`, `${warningPrefCount}`)}</span>}
                </button>
                <button type="button" className={`nav-dropdown-item ${overlays?.rain_radar ? 'active' : ''}`} onClick={() => toggleOverlay('rain_radar')}>
                  <span>🌧️ {tr(lang, 'JMA 動態 +60分降水雷達', '気象庁 高解像度降水ナウキャスト (+60分)', 'JMA +60m Rain Radar')}</span>
                  <span className={`nav-dropdown-badge ${overlays?.rain_radar ? 'on' : ''}`}>{overlays?.rain_radar ? 'ON' : 'OFF'}</span>
                </button>
                <button type="button" className={`nav-dropdown-item ${overlays?.himawari ? 'active' : ''}`} onClick={() => toggleOverlay('himawari')}>
                  <span>🛰️ {tr(lang, '向日葵9號 衛星紅外雲圖', 'ひまわり9号 赤外雲画像', 'Himawari-9 Satellite IR')}</span>
                  <span className={`nav-dropdown-badge ${overlays?.himawari ? 'on' : ''}`}>{overlays?.himawari ? 'ON' : 'OFF'}</span>
                </button>
                <button type="button" className={`nav-dropdown-item ${overlays?.hazard_tsunami ? 'active' : ''}`} onClick={() => toggleOverlay('hazard_tsunami')}>
                  <span>🌊 {tr(lang, '國土地理院 官方海嘯浸水風險圖', '国土地理院 津波浸水想定図', 'GSI Official Tsunami Hazard')}</span>
                  <span className={`nav-dropdown-badge ${overlays?.hazard_tsunami ? 'on' : ''}`}>{overlays?.hazard_tsunami ? 'ON' : 'OFF'}</span>
                </button>
                <button type="button" className={`nav-dropdown-item ${overlays?.hazard_flood ? 'active' : ''}`} onClick={() => toggleOverlay('hazard_flood')}>
                  <span>💧 {tr(lang, '國土地理院 官方洪水・土石流風險圖', '国土地理院 洪水・土砂災害ハザード', 'GSI Official Flood Hazard')}</span>
                  <span className={`nav-dropdown-badge ${overlays?.hazard_flood ? 'on' : ''}`}>{overlays?.hazard_flood ? 'ON' : 'OFF'}</span>
                </button>
                <button type="button" className={`nav-dropdown-item ${overlays?.seismic_prob ? 'active' : ''}`} onClick={() => toggleOverlay('seismic_prob')}>
                  <span>🎯 {tr(lang, '未來30年地震機率熱圖 (J-SHIS)', '今後30年地震発生確率 (J-SHIS)', '30-Yr Quake Probability (J-SHIS)')}</span>
                  <span className={`nav-dropdown-badge ${overlays?.seismic_prob ? 'on' : ''}`}>{overlays?.seismic_prob ? 'ON' : 'OFF'}</span>
                </button>
                <button type="button" className={`nav-dropdown-item ${overlays?.active_faults ? 'active' : ''}`} onClick={() => toggleOverlay('active_faults')}>
                  <span>⚡ {tr(lang, '全國活斷層與海溝震源 (149+10)', '全国活断層・海溝型震源域', 'Active Faults & Subduction')}</span>
                  <span className={`nav-dropdown-badge ${overlays?.active_faults ? 'on' : ''}`}>{overlays?.active_faults ? 'ON' : 'OFF'}</span>
                </button>
                <button type="button" className={`nav-dropdown-item ${overlays?.geology_map ? 'active' : ''}`} onClick={() => toggleOverlay('geology_map')}>
                  <span>🪨 {tr(lang, '日本全國無縫地質圖 (產綜研)', '全国シームレス地質図 (産総研)', 'National Geology (AIST GSJ)')}</span>
                  <span className={`nav-dropdown-badge ${overlays?.geology_map ? 'on' : ''}`}>{overlays?.geology_map ? 'ON' : 'OFF'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Transit Dropdown */}
          <div className="nav-dropdown-wrap">
            <button
              id="tab-transit-menu"
              type="button"
              className={`nav-tab ${openMenu === 'transit' || transitActive ? 'active' : ''}`}
              onClick={() => setOpenMenu((m) => (m === 'transit' ? null : 'transit'))}
              aria-expanded={openMenu === 'transit'}
            >
              <Compass size={14} />
              <span>{tr(lang, '交通出行', '交通・乗換', 'Transit')}</span>
              <ChevronDown size={12} />
            </button>
            {openMenu === 'transit' && (
              <div className="nav-dropdown-menu" role="menu">
                <button type="button" className={`nav-dropdown-item ${activeDrawer === 'route_search' ? 'active' : ''}`} onClick={() => runNavAction(onOpenRouteSearch)}>
                  <span>🔍 {tr(lang, '搜尋全國鐵路・高速・海空路線', '全国鉄道・高速・空海路検索', 'Search All JP Rail & Corridors')}</span>
                </button>
                <button type="button" className={`nav-dropdown-item ${activeDrawer === 'journey' ? 'active' : ''}`} onClick={() => runNavAction(onOpenJourneyPlanner)}>
                  <span>🧭 {tr(lang, '日本乘換案內 Pro (早・安・楽)', '乗換案内 Pro (早・安・楽)', 'Japan Norikae Annai Pro')}</span>
                </button>
                <button type="button" className={`nav-dropdown-item ${overlays?.live_trains ? 'active' : ''}`} onClick={() => toggleOverlay('live_trains')}>
                  <span>🌐 {tr(lang, '全交通實時動態 (鐵路/巴士/船/機)', '全交通ライブ (鉄道・バス・フェリー・空路)', 'All-System Live Transit')}</span>
                  <span className={`nav-dropdown-badge ${overlays?.live_trains ? 'on' : ''}`}>{overlays?.live_trains ? 'ON' : 'OFF'}</span>
                </button>
                <button type="button" className={`nav-dropdown-item ${activeDrawer === 'expressways' ? 'active' : ''}`} onClick={() => runNavAction(() => onOpenExpresswaysDrawer('expressways'))}>
                  <span>🛣️ {tr(lang, '高速公路・跨海大橋・隧道 (55段)', '高速道路・海峡大橋・トンネル (55区間)', 'Expressways, Bridges & Tunnels (55)')}</span>
                  <span className="nav-dropdown-badge on">LIVE</span>
                </button>
                <button type="button" className={`nav-dropdown-item ${activeDrawer === 'airport' ? 'active' : ''}`} onClick={() => runNavAction(onOpenAirportDrawer)}>
                  <span>✈️ {tr(lang, '全日本 45 機場＋22 實時 METAR', '全国45空港 + 22リアルタイムMETAR', 'All 45 Airports & 22 METAR')}</span>
                  {metarCount > 0 && <span className="nav-dropdown-badge on">{metarCount}</span>}
                </button>
                <button type="button" className={`nav-dropdown-item ${activeDrawer === 'nearby' ? 'active' : ''}`} onClick={() => runNavAction(onLocateMe)}>
                  <span>📍 {tr(lang, '我的位置 / 模擬日本城市定位', '現在地 / 日本主要都市をシミュレート', 'My Location / Simulate JP City')}</span>
                </button>
              </div>
            )}
          </div>

          {/* Travel & Lifestyle Dropdown */}
          <div className="nav-dropdown-wrap">
            <button
              id="tab-explore-menu"
              type="button"
              className={`nav-tab ${openMenu === 'explore' || exploreActive ? 'active' : ''}`}
              onClick={() => setOpenMenu((m) => (m === 'explore' ? null : 'explore'))}
              aria-expanded={openMenu === 'explore'}
            >
              <Sparkles size={14} />
              <span>{tr(lang, '觀光工具', '観光・生活', 'Toolkit')}</span>
              <ChevronDown size={12} />
            </button>
            {openMenu === 'explore' && (
              <div className="nav-dropdown-menu" role="menu">
                <button type="button" className={`nav-dropdown-item ${activeDrawer === 'toolkit' ? 'active' : ''}`} onClick={() => runNavAction(onOpenToolkitDrawer)}>
                  <span>💴 {tr(lang, '日圓匯率免稅・JR Pass・東電油價', '円為替・免税・JRパス・東電・燃料価格', 'JPY FX · JR Pass · Power/Fuel')}</span>
                  {hkdPer100Jpy && <span className="nav-dropdown-badge on">HK${hkdPer100Jpy}</span>}
                </button>
                <button type="button" className={`nav-dropdown-item ${activeDrawer === 'events' ? 'active' : ''}`} onClick={() => runNavAction(onOpenEventsDrawer)}>
                  <span>🌸 {tr(lang, '日本四季盛事 & 47縣櫻楓前線', '四季の祭り & 47都道府県 桜・紅葉前線', 'Festivals & 47-Pref Sakura Front')}</span>
                </button>
                <button type="button" className={`nav-dropdown-item ${activeDrawer === 'ski_marine' ? 'active' : ''}`} onClick={() => runNavAction(onOpenSkiMarineDrawer)}>
                  <span>🎿 {tr(lang, '72h 粉雪降雪・溫泉・20海峽浪高', '72時間降雪・名湯温泉・20海峡波浪', 'Ski Snowfall · Onsen · Marine')}</span>
                  <span className="nav-dropdown-badge on">LIVE</span>
                </button>
                <button type="button" className={`nav-dropdown-item ${activeDrawer === 'outdoor' ? 'active' : ''}`} onClick={() => runNavAction(onOpenOutdoorDrawer)}>
                  <span>🚴 {tr(lang, '島波海道/琵琶湖/富士山 單車健行', 'しまなみ海道・琵琶湖・富士山ルート', 'Cycling, Running & Hiking Trails')}</span>
                </button>
              </div>
            )}
          </div>

          {/* Analytics & Command Dropdown */}
          <div className="nav-dropdown-wrap">
            <button
              id="tab-analytics-menu"
              type="button"
              className={`nav-tab ${openMenu === 'analytics' || ['command', 'compare', 'finder', 'analytics'].includes(activeView) ? 'active' : ''}`}
              onClick={() => setOpenMenu((m) => (m === 'analytics' ? null : 'analytics'))}
              aria-expanded={openMenu === 'analytics'}
            >
              <BarChart3 size={14} />
              <span>{tr(lang, '戰情分析', 'データ分析', 'Analytics')}</span>
              {compareCount > 0 && <span className="tab-badge">{compareCount}</span>}
              <ChevronDown size={12} />
            </button>
            {openMenu === 'analytics' && (
              <div className="nav-dropdown-menu" role="menu">
                <button
                  id="tab-command"
                  type="button"
                  className={`nav-dropdown-item ${activeView === 'command' ? 'active' : ''}`}
                  onClick={() => {
                    setOpenMenu(null);
                    setActiveView('command');
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <ShieldAlert size={13} color="#dc2626" />
                    {tr(lang, '防災戰情中心', '防災モニター本部', 'Disaster Command')}
                  </span>
                </button>
                <button
                  id="tab-compare"
                  type="button"
                  className={`nav-dropdown-item ${activeView === 'compare' ? 'active' : ''}`}
                  onClick={() => {
                    setOpenMenu(null);
                    setActiveView('compare');
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <GitCompareArrows size={13} color="#0b5cab" />
                    {tr(lang, '47縣市橫向比較', '47都道府県比較', '47-Pref Compare')}
                  </span>
                  {compareCount > 0 && <span className="nav-dropdown-badge on">{compareCount}</span>}
                </button>
                <button
                  id="tab-finder"
                  type="button"
                  className={`nav-dropdown-item ${activeView === 'finder' ? 'active' : ''}`}
                  onClick={() => {
                    setOpenMenu(null);
                    setActiveView('finder');
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Sliders size={13} color="#059669" />
                    {tr(lang, '智能移居選區', '最適地域ファインダー', 'Smart Finder')}
                  </span>
                </button>
                <button
                  id="tab-analytics"
                  type="button"
                  className={`nav-dropdown-item ${activeView === 'analytics' ? 'active' : ''}`}
                  onClick={() => {
                    setOpenMenu(null);
                    setActiveView('analytics');
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <BarChart3 size={13} color="#7c3aed" />
                    {tr(lang, '全國數據分析', '全国データ統計・ランキング', 'National Analytics')}
                  </span>
                </button>
              </div>
            )}
          </div>
        </nav>

        <div className="topbar-actions">
          <div className="live-indicator" title={`${liveSourceCount} live feeds active`}>
            <span className="live-dot" />
            <span className="num">{liveSourceCount} LIVE</span>
          </div>

          <button
            id="btn-version-history"
            type="button"
            className="btn btn-sm ver-badge-btn"
            onClick={() => onOpenChangelog('changelog')}
            title={tr(
              lang,
              `查看版本歷程 (${APP_VERSION}) 及使用說明書`,
              `更新履歴 (${APP_VERSION})・操作ガイド`,
              `Changelog (${APP_VERSION}) & User Guide`
            )}
          >
            <History size={13} />
            <span className="num">{APP_VERSION}</span>
            {hasUnreadVersion && <span className="ver-unread-dot" />}
          </button>

          <button
            id="btn-refresh-live"
            type="button"
            className="btn btn-sm"
            onClick={onRefreshLive}
            disabled={loadingLive}
            title={tr(lang, '立即刷新實時數據', 'リアルタイムデータを更新', 'Refresh Live Data')}
            style={{ padding: '4px 7px' }}
          >
            <RefreshCw size={13} className={loadingLive ? 'spin' : ''} />
          </button>

          <div className="lang-dropdown-wrap" ref={langRef}>
            <button
              id="btn-lang-toggle"
              type="button"
              className="btn btn-sm"
              onClick={() => setOpenMenu((m) => (m === 'lang' ? null : 'lang'))}
              title={tr(lang, '切換語言', '言語切替', 'Switch Language')}
              aria-expanded={openMenu === 'lang'}
            >
              <Globe size={13} />
              <span>{currentLangMeta.short}</span>
            </button>
            {openMenu === 'lang' && (
              <div className="lang-dropdown-menu" role="menu" aria-label="Language">
                {LANG_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    id={`lang-opt-${opt.id}`}
                    type="button"
                    className={`lang-dropdown-item ${lang === opt.id ? 'active' : ''}`}
                    onClick={() => {
                      if (onSetLang) onSetLang(opt.id);
                      else onToggleLang?.();
                      setOpenMenu(null);
                    }}
                  >
                    <span>{opt.label}</span>
                    {lang === opt.id && <span>✓</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Streamlined Live KPI Chip Ribbon: 5 core mobile chips + 1 FX/TEPCO desktop chip */}
      <div className="kpi-ribbon" aria-label="Japan Live KPI Ribbon">
        {/* 1. Core: Tokyo Temp (+ inline AQI on desktop) */}
        <button type="button" className="kpi-chip" onClick={() => runNavAction(onOpenWeatherDrawer)}>
          <CloudSun size={12} color="#0284c7" />
          <span className="kpi-label">{tr(lang, '東京氣溫', '東京気温', 'Tokyo')}</span>
          <span className="kpi-value num">{tokyoTemp != null ? `${tokyoTemp.toFixed(1)}°C` : '—'}</span>
          {tokyoAqi != null && (
            <span className="kpi-sub kpi-desktop-only num" style={{ color: '#15803d' }}>
              · AQI {Math.round(tokyoAqi)}
            </span>
          )}
        </button>

        {/* 2. Core: Quake / Volcano */}
        <button
          type="button"
          className={`kpi-chip ${maxRecentScale >= 40 ? 'kpi-chip-warn' : ''}`}
          onClick={() => runNavAction(onOpenQuakeDrawer)}
          style={activeDrawer === 'quake' ? { borderColor: '#dc2626', background: '#fef2f2' } : undefined}
        >
          <Activity size={12} color={maxRecentScale >= 30 ? '#dc2626' : '#0f766e'} />
          <span className="kpi-label">{tr(lang, '地震/火山', '地震/火山', 'Quake')}</span>
          <span className="kpi-value num" style={{ color: maxRecentScale >= 30 ? '#dc2626' : '#0f766e' }}>
            {maxRecentScale >= 40 && latestQuake
              ? `M${latestQuake.magnitude?.toFixed(1)} ${shindoText}`
              : latestQuake
              ? shindoText
              : tr(lang, '正常', '地震なし', 'Normal')}
          </span>
        </button>

        {/* 3. Core: JMA Warnings */}
        <button
          type="button"
          className={`kpi-chip ${specialPrefCount > 0 || warningPrefCount > 0 ? 'kpi-chip-warn' : ''}`}
          onClick={() => runNavAction(() => onOpenAlertsDrawer('warnings'))}
        >
          <AlertTriangle size={12} color={specialPrefCount > 0 ? '#dc2626' : warningPrefCount > 0 ? '#d97706' : '#0f766e'} />
          <span className="kpi-label">{tr(lang, '氣象警報', '気象警報', 'Warn')}</span>
          <span className="kpi-value num" style={{ color: specialPrefCount > 0 ? '#dc2626' : warningPrefCount > 0 ? '#d97706' : '#0f766e' }}>
            {specialPrefCount > 0
              ? tr(lang, `${specialPrefCount}特別`, `${specialPrefCount}特別`, `${specialPrefCount} Emerg`)
              : warningPrefCount > 0
              ? tr(lang, `${warningPrefCount}縣`, `${warningPrefCount}件`, `${warningPrefCount} Pref`)
              : tr(lang, '無警報', '警報なし', 'Clear')}
          </span>
        </button>

        {/* 4. Core: Rail / Expressway */}
        <button
          type="button"
          className="kpi-chip"
          onClick={() => runNavAction(() => onOpenExpresswaysDrawer(railAlertsCount > 0 ? 'rail' : 'expressways'))}
          style={activeDrawer === 'expressways' ? { borderColor: '#0b5cab', background: '#eff6ff' } : undefined}
        >
          <TrainFront size={12} color="#0b5cab" />
          <span className="kpi-label">{tr(lang, '鐵路/高速', '鉄道/高速', 'Transit')}</span>
          <span className="kpi-value num" style={{ color: railAlertsCount > 0 ? '#ea580c' : '#0f766e' }}>
            {railAlertsCount > 0
              ? tr(lang, `${railAlertsCount}延`, `${railAlertsCount}件遅延`, `${railAlertsCount} Delay`)
              : tr(lang, '順暢', '平常運転', 'Clear')}
          </span>
        </button>

        {/* 5. Core: NHK Live News */}
        <button
          type="button"
          className="kpi-chip"
          onClick={() => runNavAction(() => onOpenAlertsDrawer('news'))}
          style={activeDrawer === 'alerts' ? { borderColor: '#4f46e5', background: '#eef2ff' } : undefined}
        >
          <Newspaper size={12} color="#4f46e5" />
          <span className="kpi-label">{tr(lang, '即時新聞', '速報ニュース', 'News')}</span>
          <span className="kpi-value num" style={{ color: '#4f46e5' }}>{newsCount}</span>
        </button>

        {/* 6. Desktop-only: JPY FX (+ TEPCO Load) */}
        <button type="button" className="kpi-chip kpi-desktop-only" onClick={() => runNavAction(onOpenToolkitDrawer)}>
          <Coins size={12} color="#0b5cab" />
          <span className="kpi-label">¥100</span>
          <span className="kpi-value num" style={{ color: '#0b5cab' }}>
            {hkdPer100Jpy ? `HK$${hkdPer100Jpy}` : 'FX'}
          </span>
          {tepco && (
            <span className="kpi-sub num" style={{ color: (tepco?.usagePct || 0) >= 92 ? '#dc2626' : '#0f766e' }}>
              · {tr(lang, '東電', '東電', 'Grid')} {tepco.usagePct}%
            </span>
          )}
        </button>
      </div>

      {/* High-Visibility Active Japan Disaster / Weather Banner */}
      {bannerPills.length > 0 && (
        <div
          role="button"
          tabIndex={0}
          onClick={() => runNavAction(maxRecentScale >= 40 ? onOpenQuakeDrawer : () => onOpenAlertsDrawer('warnings'))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              runNavAction(maxRecentScale >= 40 ? onOpenQuakeDrawer : () => onOpenAlertsDrawer('warnings'));
            }
          }}
          className="weather-alert-banner"
          style={{
            background:
              specialPrefCount > 0 || maxRecentScale >= 50
                ? 'linear-gradient(90deg, #7f1d1d 0%, #dc2626 100%)'
                : 'linear-gradient(90deg, #b45309 0%, #d97706 100%)',
          }}
        >
          <span className="weather-alert-pulse">⚠️</span>
          <div className="weather-alert-items">
            {bannerPills.map((pill) => (
              <span key={pill.key} className="weather-alert-pill">
                {pill.text}
              </span>
            ))}
          </div>
          <span className="weather-alert-cta">{tr(lang, '詳情 ›', '詳細 ›', 'Details ›')}</span>
        </div>
      )}
    </>
  );
}
