// JP InfoMap Pro Version & Bilingual Manual Data

export const APP_VERSION = 'v2.0.0';
export const APP_RELEASE_DATE = '2026-12-08';

export const CHANGELOG_RELEASES = [
  {
    version: 'v2.0.0',
    date: '2026-12-08',
    titleZh: 'JP InfoMap Pro v2.0.0 全面超進化 — 35 實時圖層 · 16 專題抽屜 · 4 大戰情分析視圖',
    titleEn: 'JP InfoMap Pro v2.0.0 — 35 Layers, 16 Drawers, 4 Full Views & Complete 47-Prefecture Data',
    items: [
      {
        type: 'feat',
        zh: '【全國防災戰情中心 & 國土災防圖層】新增 4 頁全屏「防災戰情」中心、國土地理院官方洪水／海嘯／土石流災害 Raster 圖層，以及日本氣象廳「向日葵 9 號」衛星紅外雲圖與未來 60 分鐘動態降水雷達播放條。',
        en: 'New Disaster Command Center view, official MLIT/GSI Flood/Tsunami/Landslide hazard maps, JMA Himawari-9 satellite & animated +60m rain radar playback.',
      },
      {
        type: 'feat',
        zh: '【全面覆蓋 47 都道府縣完整資料庫】擴展至全部 26 項日本世界遺產、全部現存 12 天守、全部 34 座國立公園、45 座商用機場、55 條高速道路/跨海大橋/隧道、47 縣災害醫院/廣域避難所/名門大學/美食市場/櫻楓前線、24 處實景攝影機及 10 大地域電網 (含東電即時 CSV 需給)。',
        en: 'Complete 47-prefecture coverage: all 26 UNESCO sites, 12 original castles, 34 National Parks, 45 airports, 55 expressways, 47 evacuation/university/gourmet/sakura hubs, 24 webcams & 10 power grids.',
      },
      {
        type: 'feat',
        zh: '【旅遊與戶外實用工具】新增即時日圓匯率/10%免稅計算器、JR Pass 試算、全國 140+ 交通幹線總搜尋、動態移動新幹線列車位置、實時 72h 滑雪粉雪 & 20 海峽浪高海象，以及島波海道/琵琶湖/富士山等單車跑步健行路線與地圖測距尺。',
        en: 'Live JPY FX & 10% Tax-Free calc, JR Pass ROI calc, 140+ route search, live animated Shinkansen trains, 72h ski snowfall & 20-point marine waves, outdoor trails & map measure tool.',
      },
    ],
  },
  {
    version: 'v1.0.0',
    date: '2026-12-08',
    titleZh: '日本全能實時地理、防災與交通監察平台上線 (JP InfoMap Pro)',
    titleEn: 'JP InfoMap Pro Initial Launch — Japan Real-Time GIS, Disaster & Transit Monitor',
    items: [
      {
        type: 'feat',
        zh: '【全日本 8 地區 47 都道府縣架構】完整簡化版日本國土地理多邊形、人口密度、高齡化率、家戶年收、住宅地價、地震風險與宜居指標。',
        en: 'All 8 Regions & 47 Prefectures GeoJSON choropleth + demographic, economic, seismic & livability indicators.',
      },
      {
        type: 'feat',
        zh: '【防災即時實況】直連 P2PQuake 地震震度情報、日本氣象廳 (JMA) 117 座活火山警戒、全國特別警報/警報 Map、JMA 高解析降水雷達與 AMeDAS 氣象觀測網。',
        en: 'Live P2PQuake seismic feed, JMA 117 Volcano warnings, Prefectural Weather Warnings, JMA Rain Radar tiles & AMeDAS live stations.',
      },
    ],
  },
];

export const QUICK_GUIDE_SECTIONS = [
  {
    titleZh: '1. 乾淨啟動與 35 圖層自由疊加',
    titleEn: '1. Clean-Start Map & 35 On-Demand Layers',
    bodyZh: '啟動時保持國土地理院乾淨底圖，左側「圖層中心」分類提供 35 個實時與基礎設施圖層（含官方海嘯/洪水風險圖、向日葵衛星、新幹線動態列車、250+ AMeDAS、溫泉滑雪與實景鏡頭），並支援 8 種一鍵場景與「清空圖層」。',
    bodyEn: 'Starts on a clean GSI Pale map. Toggle 35 vector/raster layers across 6 tabs, apply 8 quick scenarios, or clear all in 1 tap.',
  },
  {
    titleZh: '2. 通用二段式地圖資訊卡 & 測距尺',
    titleEn: '2. Universal 2-Stage Map Info Card & Measure Tool',
    bodyZh: '點擊地圖上任何向量圖示都會先顯示氣泡卡片，點「詳情 ›」才開啟完整側邊抽屜；右上角工具列新增「測距」模式，點擊地圖可連續測量城市距離與覆蓋半徑。',
    bodyEn: 'Every map marker opens a summary popup first with a pinned "Details ›" button; use the top-right Measure tool to calculate geodesic distances & radius circles.',
  },
  {
    titleZh: '3. 防災戰情中心 & 動態預報雷達',
    titleEn: '3. Disaster Command Center & +60m Forecast Radar',
    bodyZh: '點擊導航列「防災戰情」可一覽 47 都道府縣實時戰情格點、核電廠狀態與東電需給率；開啟「降水雷達」圖層可使用地圖底部時間軸播放未來 60 分鐘降雨預測。',
    bodyEn: 'Open Disaster Command view for the 47-prefecture live tile matrix, TEPCO grid load & 17 nuclear sites; scrub the radar playback bar from Now to +60m.',
  },
  {
    titleZh: '4. 新幹線 / 匯率免稅 / JR Pass / 粉雪海象',
    titleEn: '4. Shinkansen, JPY FX, JR Pass & Ski/Marine',
    bodyZh: '在「交通出行」與「觀光工具」內整合全國 140+ 路線搜尋、新幹線/航空/高速車程車資對比、即時匯率 10% 免稅試算、JR Pass 划算度分析及 72 小時滑雪新雪/沿岸浪高監測。',
    bodyEn: 'Compare Shinkansen vs Flights vs Driving, calculate 10% Tax-Free shopping & JR Pass break-even ROI, and check 72h ski powder & coastal waves.',
  },
];
