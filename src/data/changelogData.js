// 日脈通 JP Pulse Version & Trilingual Manual Data

export const APP_VERSION = 'v4.1.0';
export const APP_RELEASE_DATE = '2026-12-26';

export const CHANGELOG_RELEASES = [
  {
    version: 'v4.1.0',
    date: '2026-12-26',
    titleZh: '日脈通 JP Pulse v4.1.0 — 全新 2D / 3D 立體地圖視覺化引擎（MapLibre WebGL 地形 DEM・3D 建築・地球儀・47 縣 3D 柱狀圖）＋ 效能整合優化',
    titleJa: '日脈通 JP Pulse v4.1.0 — 新規 2D / 3D 立体マップ可視化エンジン（MapLibre WebGL 地形DEM・3D建物・地球儀・47都道府県3D柱状図）＆最適化',
    titleEn: 'JP Pulse v4.1.0 — User-Selectable 2D / 3D WebGL Map Visualization Engine (MapLibre GL Terrain DEM, 3D Buildings, Globe & 3D Prefecture Prisms) + Codebase Optimizations',
    items: [
      {
        type: 'feat',
        zh: '【2D / 3D 自由切換立體地圖視覺化引擎（100% 開源免費免金鑰 API）】整合 `maplibre-gl` v6 WebGL2 3D 引擎，並採用 `React.lazy`＋獨立 `vendor-maplibre` 分包載入（2D 初始載入 0 KB 負擔）。用戶可隨時於地圖右上角「2D｜3D」膠囊、左側「地圖」分頁、`⌘K` 指令面板或行動端「工具中心」一鍵切換並無縫同步座標與縮放比例；提供 AWS Mapzen Terrarium 真實 3D 地形 DEM（支援 1.0×／1.6×／2.2× 起伏倍率）、OpenFreeMap 3D 擠出建築群與原生 3D 向量都市底圖、3D 地球儀／平面投影切換、360° 環繞自動旋轉、視角傾角與指北控制，以及 7 大日本 3D 經典實景視角快捷飛躍（富士山・東京 3D 建築・大阪梅田・姫路城・櫻島火山・立山阿爾卑斯・全日本 3D）。',
        ja: '【2D / 3D 自由切替立体マップ可視化エンジン（完全オープンソース・無料API）】`maplibre-gl` v6 WebGL2 3Dエンジンを統合し、`React.lazy`＋独立 `vendor-maplibre` チャンク分割により2D初期読込への負荷ゼロを実現。地図右上の「2D｜3D」トグル、左パネル「地図」タブ、`⌘K` コマンドパレット、モバイル「ツール」から座標・ズームを維持したままシームレスに切替可能。AWS Mapzen Terrarium 実測3D地形DEM（1.0×/1.6×/2.2×強調）、OpenFreeMap 3D建物群・3Dベクター都市スタイル、3D地球儀/平面投影、360°自動旋回、チルト・方位リセット、さらに7つの日本名所3Dクイック視点（富士山・東京3D建物・大阪梅田・姫路城・桜島火山・立山アルプス・日本全国3D）を搭載しました。',
        en: 'Added a user-selectable 2D / 3D WebGL Map Engine powered by 100% open-source keyless APIs (MapLibre GL v6 + AWS Mapzen Terrarium 3D Terrain DEM + OpenFreeMap 3D extruded buildings & vector city style), strictly code-split into a lazy vendor-maplibre chunk for zero 2D load overhead. Includes seamless bidirectional camera sync, Terrain exaggeration (1.0x/1.6x/2.2x), 3D Globe vs Mercator projection, auto-orbit, pitch/bearing controls, WebGL fallback, and 7 Japanese 3D landmark camera presets.',
      },
      {
        type: 'feat',
        zh: '【全 65 圖層與 47 縣 3D 柱狀數據立體整合】在 3D 模式下完整同步 47 都道府縣指標（開啟任何統計指標即自動呈現 3D 立體柱狀圖並支援點擊詳情）、國交省／GSI 洪水・海嘯・土石流警戒、GSJ 日本地質圖 V2、JMA 降水雷達與向日葵 9 號雲圖直接貼覆於 3D 山谷地形、新幹線與全國 997 條鐵路、4 項興建／規劃中淺灰虛線、活斷層、日本 100 名城與個人打卡足跡、即時動態列車飛機，以及 335,000+ 筆 OSM 生活設施原生 WebGL GPU 聚合。',
        ja: '【全65レイヤー＆47都道府県3D柱状データ立体統合】3Dモードでも47都道府県の全指標（選択時は3D立体柱状図で高さ可視化）、国交省・GSIの洪水・津波・土砂ハザード、GSJ地質図V2、気象庁降水レーダー・ひまわり9号赤外画像を3D地形へ直接投影。新幹線・全国997路線・建設/計画中の薄灰破線4分類・活断層・日本100名城・マイチェックイン足跡・ライブ列車/航空機、さらに335,000件超のOSM生活施設のWebGL GPUクラスタリングまで完全同期します。',
        en: 'Full 3D integration of JP Pulse data: 47-prefecture 3D extruded metric prisms, draped MLIT/GSI hazards, GSJ Geology V2, JMA Rain Radar & Himawari-9 clouds on 3D mountains, Shinkansen & 997 railways, 4 future dashed corridors, active faults, 100 Castles & personal check-ins, live animated vehicles, and native WebGL GPU clustering for 335k+ OSM amenities.',
      },
      {
        type: 'fix',
        zh: '【系統整合優化與程式碼健檢清理】新增 PWA Workbox 對 OpenFreeMap 與 AWS Terrarium DEM 圖磚離線快取策略；修復 `⌘K` 指令面板套用場景預設的字串 ID 解析；重構多處 React Modal 與 Drawer 狀態初始化與非同步載入模式，大幅消除靜態檢查警告並確保零重複渲染。',
        ja: '【システム最適化・コード品質改善】PWA WorkboxにOpenFreeMapおよびAWS Terrarium DEMタイルのキャッシュ戦略を追加。`⌘K` コマンドパレットからのシナリオ適用ID解決を修正し、複数モーダル・ドロワーの状態初期化と非同期読込を整理してLint警告と不要な再描画を大幅に削減しました。',
        en: 'Added PWA Workbox tile caching for OpenFreeMap & AWS Terrarium DEM, fixed ⌘K Command Palette scenario ID resolution, and refactored modal/drawer state initialization and hooks to eliminate React effect/purity/deps warnings and unnecessary re-renders.',
      },
    ],
  },
  {
    version: 'v4.0.0',
    date: '2026-12-24',
    titleZh: '日脈通 JP Pulse v4.0.0 — 完整整合日本旅遊打卡系統（34 模組・100 名城・鐵路足跡・攝影教學）＋ 9 大 GitHub 開源核心全面升級',
    titleJa: '日脈通 JP Pulse v4.0.0 — 日本旅行チェックイン完全統合（全34モジュール・100名城・鉄道ログ・撮影ガイド）＆9つのオープンソース技術で全面刷新',
    titleEn: 'JP Pulse v4.0.0 — Full Japan Travel Check-in Hub (34 Modules, 100 Castles, Rail Footprint, Photo Guide) + 9 Open-Source Engine Upgrades',
    items: [
      {
        type: 'feat',
        zh: '【完整整合日本旅遊打卡系統 — 6 大領域 34 模組・27,300+ 可打卡據點（總計 65 圖層）】將 `japan-castle-checkin` 全數核心功能無縫整合至全新「📍 日本打卡」工作區及互動地圖（新增「日本 100 名城官方分布」與「我的日本打卡足跡」2 大圖層）：完整收錄日本 100 名城（5 級天守保存狀態分類、官方簡介、地址、開放時間、門票與實景圖片）、26 座世界遺產、17 組跨模組同點自動同步、旅遊攝影小教室（7 大場景 SVG 三分構圖＋男友／女友雙視角）、個人鐵路乘車足跡與里程紀錄、官方核實馬拉松日期、JMA 火山 Lv.2+ 安全防護閘、全日本區域探索、附近自駕補給 GPS、47 縣征服 SVG 地圖＋Chart.js 統計＋9 項成就徽章＋CSV、本機照片牆，以及成就報告 JPG／A4 PDF／1080×1080 IG 分享卡／JSON 備份還原。',
        ja: '【日本旅行チェックインシステム完全統合 — 6分野34モジュール・27,300+スポット（全65レイヤー）】全新「📍 日本チェックイン」ハブおよび地図レイヤー（「日本100名城公式分布」「マイチェックイン足跡」の2層追加）を統合。日本100名城（現存天守・復元・復興など5分類、公式解説・住所・営業時間・料金・写真完備）、世界遺産26件、17組のモジュール横断自動同期、旅行撮影ミニ講座（7シーンSVG構図ガイド＋彼氏/彼女視点切替）、個人鉄道乗車ログ、公式マラソン日程、気象庁火山レベル2以上の安全ガード、全国エリア探索、近くの補給GPS、47都道府県制覇SVGマップ・Chart.js統計・9種実績バッジ・CSV、ローカル写真館、達成レポートJPG/A4 PDF/IGシェアカード/JSONバックアップを完備しました。',
        en: 'Fully integrated all 34 modules of Japan Travel Check-in (27,300+ spots across 6 categories) into a dedicated Check-in Hub + 2 new map layers (65 layers total): 100 Famous Castles with 5-tier preservation breakdown, 26 UNESCO Heritage sites, 17 cross-module canonical sync groups, 7-scene SVG Photography Guide, Personal Rail Ride Logger, Official Race Dates, JMA Volcano Lv.2+ safety guard, Nationwide Area Explorer, GPS Driving Stops, 47-Prefecture SVG Conquest Map + Chart.js Stats + 9 Achievements + CSV, Photo Wall, and JPG/PDF/IG Card/JSON Export.',
      },
      {
        type: 'feat',
        zh: '【9 大 GitHub 開源技術核心升級與效能優化】導入 `mapbox/supercluster` KD-Tree 空間聚合引擎，令 335,000+ 筆 OSM 餐飲／便利店／油站／公廁／酒店在任意縮放比例皆可毫秒級呈現並點擊展開；整合 `pacocoursey/cmdk`＋`krisk/Fuse` 全站 `⌘K / Ctrl+K` 模糊搜尋面板（橫跨 47 縣、65 圖層、34 模組、100 名城、997 鐵路與 9,257 車站）；升級 `jakearchibald/idb-keyval` IndexedDB 壓縮相片儲存、`@tanstack/react-virtual` 60fps 虛擬捲動清單、`parallax/jsPDF` 懶載入 A4 PDF、`emilkowalski/sonner` 提示通知＋`catdad/canvas-confetti` 打卡彩帶特效，以及 `vite-plugin-pwa` 離線快取 PWA 與 React.lazy 分包載入。',
        ja: '【9つのGitHubオープンソース技術による高速化・最適化】`mapbox/supercluster` KD木クラスタリングを導入し、335,000件超のOSM施設を全ズーム域で高速描画・クリック展開可能に刷新。`pacocoursey/cmdk`＋`krisk/Fuse` による `⌘K / Ctrl+K` クイックあいまい検索（47都道府県・65レイヤー・34モジュール・100名城・997路線・9,257駅横断）、`idb-keyval` IndexedDB圧縮写真保存、`@tanstack/react-virtual` 仮想スクロール、`jsPDF` 遅延PDF出力、`sonner`＋`canvas-confetti`、さらに `vite-plugin-pwa` オフライン対応PWAとコード分割を導入しました。',
        en: 'Upgraded the entire platform with 9 battle-tested GitHub OSS libraries: mapbox/supercluster spatial KD-tree clustering for 335k+ OSM POIs, pacocoursey/cmdk + Fuse.js ⌘K fuzzy Command Palette, idb-keyval IndexedDB compressed photo storage, @tanstack/react-virtual 60fps lists, lazy jsPDF A4 export, Sonner toasts + canvas-confetti celebrations, and vite-plugin-pwa + React.lazy code-splitting.',
      },
      {
        type: 'feat',
        zh: '【氣象與地震觀測延伸：9 日預報＋過去 7 日實況＋USGS 7d/30d 地震紀錄】天氣預報抽屜升級支援未來 9 天預報與過去 7 天歷史觀測切換，並明確區分 JMA AMeDAS 實測站點與 Open-Meteo 預報模型；地震與火山抽屜新增「實時 P2P（震度）／USGS 7天（M2.5+）／USGS 30天（M2.5+）」三段時間窗自由切換。',
        ja: '【気象・地震観測を拡張：9日間予報＋過去7日履歴＋USGS 7日/30日アーカイブ】天気ドロワーに9日間予報と過去7日履歴切替を追加し、アメダス実測値とモデル予報を明示分離。地震・火山ドロワーでは「リアルタイムP2P（震度）／USGS 7日間（M2.5+）／USGS 30日間（M2.5+）」の3モードを切り替え可能になりました。',
        en: 'Extended weather & seismic observations: 9-day forecast + past 7-day history toggle with clear JMA AMeDAS vs Open-Meteo labeling, plus Live P2P / USGS 7d / USGS 30d earthquake archive modes.',
      },
    ],
  },
  {
    version: 'v3.2.0',
    date: '2026-12-13',
    titleZh: '日脈通 JP Pulse v3.2.0 — 全日本規劃／興建中道路與鐵路（4大淺灰虛線分類）及 JR 全六社缺漏路線與車站全面補齊',
    titleJa: '日脈通 JP Pulse v3.2.0 — 全国の建設中・計画中鉄道＆道路（薄灰破線4分類）追加＆JR全6社路線・駅データ完全復元',
    titleEn: 'JP Pulse v3.2.0 — Nationwide Planned & Under-Construction Rail/Road Layers (4 Light-Gray Dashed Categories) & Full JR 6-Company Line/Station Restoration',
    items: [
      {
        type: 'feat',
        zh: '【全日本興建中／規劃中道路與鐵路 — 4 大獨立分類淺灰色虛線圖層（總計 63 圖層）】新增「興建中鐵路（38 項）」、「規劃中鐵路（23 項）」、「興建中道路（184 項）」與「規劃中道路（77 項）」共 4 項獨立圖層，全數以淺灰色虛線清楚繪製並支援點擊詳情與全域搜尋。涵蓋磁浮中央新幹線（品川–名古屋／名古屋–新大阪）、北海道新幹線札幌延伸、北陸新幹線敦賀–新大阪、西九州新幹線、難波筋線、羽田機場聯絡線、東京地鐵有樂町線／南北線延伸、大阪單軌南延、多摩單軌延伸、新東名（新秦野–新御殿場）、新名神（大津–高槻）、東京外環道（大泉–東名）、圈央道（多古–松尾橫芝）、首都高日本橋地下化、大阪灣岸道路西延等 OSM 實測與國交省重點工程。',
        ja: '【全国の建設中・計画中鉄道＆道路 — 薄灰破線4分類レイヤー追加（全63レイヤー）】「建設中鉄道（38件）」「計画中鉄道（23件）」「建設中道路（184件）」「計画中道路（77件）」の4カテゴリを独立追加し、すべて見やすい薄灰色破線で描画（ポップアップ詳細＆全文検索対応）。リニア中央新幹線、北海道新幹線札幌延伸、北陸新幹線敦賀〜新大阪、なにわ筋線、羽田空港アクセス線、東京メトロ有楽町線・南北線延伸、大阪モノレール南伸、新東名・新名神・東京外環道・圏央道未開通区間・首都高日本橋地下化など OSM 実測＋国交省主要事業を網羅しました。',
        en: 'Added 4 dedicated light-gray dashed layers (63 layers total): Under-Construction Railways (38), Planned Railways (23), Under-Construction Roads (184), and Planned Roads (77), combining authentic OSM alignments with curated 2026 MLIT/JR/NEXCO flagship corridors (Maglev, Hokkaido/Hokuriku Shinkansen, Naniwasuji, Haneda Access, Metro extensions, Shin-Tomei, Shin-Meishin, Gaikan, Ken-O, Nihonbashi Undergrounding, etc.).',
      },
      {
        type: 'fix',
        zh: '【JR 旅客六社缺漏路線與車站全面補齊（排除已廢線／長期停運區間）】修復並補齊全日本 179 條營運中 JR 在來線與 10 條新幹線之軌道與車站連結：完整恢復博多南線、田澤湖線、奧羽本線、宇都宮線、埼京線、橫須賀線、福北豐線、長崎本線、豐肥本線、關西本線、大和路線、本四備讚線（瀨戶大橋線）、中央本線、中央・總武緩行線、京葉線（補齊舞濱・新浦安・蘇我等 19 站）、大村線（補齊 15 站）、石勝線、鶴見線全支線、南武線、櫻島線、和田岬線等 3,400+ 條車站歸屬，並優化區域縮放層級（Zoom 9–10）的 JR 車站顯示；同時依 2026 年現況嚴格排除已廢止或長期停運／BRT 化區間（留萌本線、美祢線、根室本線富良野–新得、津輕線蟹田–三廐、米坂線今泉–坂町、陸羽東線鳴子溫泉–新庄、久留里線久留里–上總龜山、肥薩線八代–吉松、日田彥山線／大船渡線／氣仙沼線 BRT 區間），並完整保留 2026 年已復駛之陸羽西線、山陰本線全線與肥薩線吉松–隼人段。',
        ja: '【JR旅客6社の欠落路線・駅を完全復元（廃止・長期運休区間は除外）】現役JR在来線179路線＋新幹線10路線の線路・駅紐づけを全面修復。博多南線・田沢湖線・奥羽本線・宇都宮線・埼京線・横須賀線・福北ゆたか線・長崎本線・豊肥本線・関西本線・大和路線・本四備讃線（瀬戸大橋線）・中央本線・京葉線（舞浜・新浦安・蘇我含む全19駅）・大村線（全15駅）・石勝線・鶴見線支線・南武線・桜島線・和田岬線などで3,400件超の駅紐づけを復元し、広域ズーム（Z9〜10）のJR駅表示も改善。2026年現在の廃止・長期運休・BRT転換区間（留萌本線、美祢線、根室本線富良野〜新得、津軽線蟹田〜三厩、米坂線今泉〜坂町、陸羽東線鳴子温泉〜新庄、久留里線久留里〜上総亀山、肥薩線八代〜吉松、BRT各区間）は厳密除外し、再開済みの陸羽西線・山陰本線全線・肥薩線吉松〜隼人は正しく収録しています。',
        en: 'Restored all missing active JR lines and +3,436 station-line links across all 6 JR passenger companies (Hakata-Minami, Tazawako, Ouu, Utsunomiya, Saikyo, Yokosuka, Fukuhoku-Yutaka, Nagasaki, Hohi, Kansai, Yamatoji, Seto-Ohashi, Chuo, Keiyo all 19 stops incl. Maihama, Omura all 15 stops, Sekisho, Tsurumi branches, Nambu, Sakurajima, Wadamisaki) with improved zoom 9–10 JR station visibility, while strictly excluding closed/long-term suspended/BRT JR sections as of Dec 2026.',
      },
    ],
  },
  {
    version: 'v3.1.0',
    date: '2026-12-12',
    titleZh: '日脈通 JP Pulse v3.1.0 — 真實免費日本交通 API 接入、全交通時段與速度校正及 59 圖層全系統稽核',
    titleJa: '日脈通 JP Pulse v3.1.0 — 無料公式リアルタイムAPI連携・運行時間帯＆速度校正・全59レイヤー総点検',
    titleEn: 'JP Pulse v3.1.0 — Live Japan Transit API Integration, Schedule Physics Overhaul & 59-Layer Accuracy Audit',
    items: [
      {
        type: 'feat',
        zh: '【免費無須金鑰實時交通 API 整合與透明標示】新增 Vercel Serverless 實時彙整端點 `/api/jp-transit-live`，同步串接 ADS-B Open Data（日本上空真實航空機 GPS／高度／航向／地速）、JR西日本官方 API v3（關西 10 大幹線實測在線列車與延誤，精確過濾夜間停泊車）及 ODPT 東京都交通局公開 API v4（都營地鐵・荒川線・日暮里舍人線・都營巴士 GPS；GitHub Pages 靜態版自動啟用 CORS 直連），介面明確區分「📡 實時 API 實測」與「🕐 時刻表推算」。',
        ja: '【無料キー不要リアルタイムAPI統合・出典明示】Vercel Serverless 集約エンドポイント `/api/jp-transit-live` を新設し、ADS-B Open Data（日本上空の実測航空機 GPS・高度・方位・対地速度）、JR西日本公式 API v3（近畿主要10路線の実測在線位置・遅延、深夜留置列車除外）、ODPT 都営公開 API v4（都営地下鉄・東京さくらトラム・日暮里舎人ライナー・都営バス GPS）を統合。画面上で「📡 API実測」と「🕐 時刻表推算」を明確に区別表示します。',
        en: 'Integrated 3 free keyless Japan live transit APIs via `/api/jp-transit-live` (ADS-B live aircraft, JR West official v3 Kinki trains with stale-train filtering, and ODPT Public v4 Toei trains & buses with direct CORS fallback on GitHub Pages) with clear "API Live" vs "Schedule Est." badges.',
      },
      {
        type: 'fix',
        zh: '【全交通實時動態與跨夜時刻表徹底修復】導入嚴格 JST 營運時段鎖定引擎：凌晨維護時段不再憑空出現假新幹線、路面電車、登山纜車、水上巴士、觀光巴士及宵禁國內線，僅顯示實時航班、24 小時渡輪（櫻島）與真實夜行巴士／跨夜渡輪（太平洋・新日本海・青函等）；修正渡輪固定 60 分／65 km 與水巴固定 18 km 之不合理參數，並修正 00:00–05:59 期間彈窗誤顯「即將開出」或 29 小時「明日始發」的錯亂，改為精準「今日首班 / 本日始発」與正確倒數。',
        ja: '【全交通リアルタイム位置＆深夜時刻表の抜本修正】JST 運行時間帯に厳密連動し、深夜メンテナンス時間帯に架空の新幹線・路面電車・ロープウェイ・水上バス・夜間飛行制限便が表示されないよう刷新（実測航空機・24時間運航の桜島フェリー・実在する夜行バス/フェリーのみ表示）。フェリー一律60分/65km・水上バス一律18kmの固定値を実測諸元へ置き換え、深夜0時以降の「まもなく」誤表示や29時間表示を解消し「本日始発」へ統一しました。',
        en: 'Overhauled multi-modal scheduling and telemetry to strictly obey JST operating hours (zero overnight ghost Shinkansen/trams/ropeways/daytime buses/curfewed flights), replaced hardcoded ferry/water-bus distances & speeds with real route specs, and fixed post-midnight negative/29h ETAs to accurately display "Today 1st".',
      },
      {
        type: 'fix',
        zh: '【59 圖層全系統準確性稽核與誤開修復】移除開啟「全交通實時動態」時偷偷自動打開新幹線圖層的干擾；「JR 觀光特急」與「都心／機場鐵道」車站改為嚴格對應實際停靠站（消除 931 座普通地方小站與 31 座成田線鄉村站外洩）；恢復輕軌／單軌／纜車圖層的共構轉乘終點站（浜松町・天王寺・廣島等）；土石流警戒圖層補齊「土石流＋急傾斜地」雙 GSI 官方圖層；清除單軌／輕軌中 50+ 條遊樂園過山車與礦坑小火車雜訊，並同步所有圖層與機場數量標記（46 座機場、24 條特急環線）。',
        ja: '【全59レイヤー総点検・誤表示の解消】全交通ライブON時に新幹線レイヤーが勝手に有効化される挙動を撤廃。JR特急・都市空港線レイヤーの駅表示を実停車駅へ厳格化（在来線931駅・成田線31駅の誤混入を解消）し、LRT・モノレール・ロープウェイの乗換ターミナル駅（浜松町・天王寺・広島等）を表示復元。土砂災害ハザードに土石流・急傾斜地の両GSIレイヤーを重畳、遊園地アトラクション50路線超を除外し、全件数バッジ（46空港・24路線等）を実データへ同期しました。',
        en: 'Full 59-layer audit fixes: stopped live_trains from silently toggling shinkansen ON, eliminated 931 leaked local stations on limited_express & 31 rural Narita stops on urban_rail, restored interchange terminals on LRT/monorail/cableway layers, mounted both GSI debris-flow + steep-slope rasters on hazard_landslide, filtered 50+ OSM amusement rides, and synced all UI count badges.',
      },
    ],
  },
  {
    version: 'v3.0.0',
    date: '2026-12-12',
    titleZh: '日脈通 JP Pulse v3.0.0 — 全新響應式介面重構、6大分類59圖層整理與跨裝置體驗升級',
    titleJa: '日脈通 JP Pulse v3.0.0 — レスポンシブUI全面刷新・6分野59レイヤー再整理・マルチデバイス対応強化',
    titleEn: 'JP Pulse v3.0.0 — Complete Responsive Redesign, 6-Domain 59-Layer Hub & Cross-Device Navigation Overhaul',
    items: [
      {
        type: 'feat',
        zh: '【全新品牌「日脈通 JP Pulse」與頂部導航精簡】品牌升級為「日脈通 JP Pulse」，頂欄收斂為 4 個無重複核心分頁（互動地圖 / 交通工具 / 防災・生活 / 戰情分析），整合實時狀態刷新膠囊與三語切換，全面移除舊版重複的圖層切換選單，視覺層次更清晰。',
        ja: '【新ブランド「日脈通 JP Pulse」・トップバー整理】ブランドを「日脈通 JP Pulse」へ刷新し、上部ナビを4項目（地図・交通ツール・防災/生活・分析）へ統合。重複していたレイヤー切替メニューを整理し、ライブ更新ピルと多言語切替をスマートに配置しました。',
        en: 'Rebranded to JP Pulse with a streamlined 4-tab TopBar (Map, Transit Tools, Hazard & Life, Analytics), deduplicating repeated layer toggles and unifying the live status + refresh pill.',
      },
      {
        type: 'feat',
        zh: '【3分頁左側控制工作台＋6大領域59圖層重組】保留全部 59 個地圖圖層並重組為六大清晰領域（鐵道軌道 9・陸海空自駕 12・防災地質 14・氣象海象 5・食住買日常 10・觀光實況 9），採 3×2 圖示格顯示免擠壓；工作台拆分為「圖層 / 場景 / 地圖」三大頁籤，電腦版支援側欄收合與寬版詳情抽屜切換。',
        ja: '【3タブ操作パネル・6分野59レイヤー再編】全59レイヤーを6分野（鉄道軌道9・陸海空ドライブ12・防災地質14・気象海象5・買物生活10・観光実況9）の3×2グリッドへ再分類し、サイドバーを「レイヤー・シナリオ・地図」の3タブに整理。PCではパネル折りたたみと詳細ドロワー幅切替に対応。',
        en: 'Reorganized all 59 layers into 6 clean domains in a 3x2 grid inside a focused 3-tab Explorer sidebar (Layers, Scenarios, Map), with desktop sidebar collapse and wide/standard drawer sizing.',
      },
      {
        type: 'feat',
        zh: '【網頁・平板・手機三端暢通響應式互動】手機與平板配備 5 項底部導航（地圖 / 探索 / 交通 / 資訊 / 戰情）、浮動交通／生活工具彙整抽屜、地圖頂部快捷搜尋膠囊與右側垂直工具塢，所有詳情抽屜全面支援觸控拖曳／一鍵「展開・半屏・收合看地圖」，戰情分析頁面配備頂部子頁切換列與橫向滑動表格。',
        ja: '【PC・タブレット・スマホ全画面シームレス対応】モバイル・タブレット向けに5タブ下部バー（地図・探索・交通・情報・分析）、交通・生活ツールハブシート、地図内クイック検索と右縦ツールバーを導入。全詳細ドロワーで「全画面・標準・地図優先ピーク」切替とスワイプ操作に対応しました。',
        en: 'Full responsive polish for Desktop, Tablet, and Phone: 5-tab mobile/tablet navigation bar, interactive Transit & Life hub sheets, floating map search trigger & right utility dock, interactive peek/half/full bottom sheets, and unified Analytics sub-navigation.',
      },
    ],
  },
  {
    version: 'v2.6.3',
    date: '2026-12-09',
    titleZh: 'JP InfoMap Pro v2.6.3 — 關西空港／成田空港各站精準停靠過濾、通過站去誤與支線時刻修正',
    titleJa: 'JP InfoMap Pro v2.6.3 — 関西空港・成田空港の通過駅誤表示修正、支線別時刻・種別フィルタ刷新',
    titleEn: 'JP InfoMap Pro v2.6.3 — Station-Level Express Stop Filtering & Bypass Fixes Across Kansai & Narita Corridors',
    items: [
      {
        type: 'fix',
        zh: '【關西・成田空港通過站與誤植特快徹底修正】補全「過站不停」站級過濾：Skyliner 不再出現於成田湯川・印旛日本医大・千葉ニュータウン中央・東松戸・京成高砂（動態顯示「成田スカイアクセス線 (アクセス特急)」）；Haruka 標題不再出現於臨空城及阪和線各站（補上臨空城／日根野 JR 普通接駁車及堺市・三国ケ丘・鳳・東岸和田・熊取関空快速）；南海機場急行補回羽衣・泉大津・春木・貝塚並標示為「南海空港線直通 (空港急行)」，同時補上泉佐野–関空区間普通車；四街道加入 N\'EX 部分停靠。',
        ja: '【関西・成田空港の通過駅誤表示・標題修正】スカイライナー通過駅（京成高砂・東松戸・千葉ニュータウン中央・印旛日本医大・成田湯川）の路線表示を「成田スカイアクセス線 (アクセス特急)」へ動的切替。はるか通過駅のりんくうタウン等から「はるか」表記を除去し、JRシャトル普通（日根野・りんくうタウン・関西空港）や阪和線快速停車駅（堺市・三国ケ丘・鳳・東岸和田・熊取）を追加。南海空港急行に羽衣・泉大津・春木・貝塚と空港線普通を追加し、四街道を N\'EX 一部停車駅に対応しました。',
        en: 'Eliminated false express labels at bypass stations: Sky Access stations skipped by Skyliner now dynamically display "Narita Sky Access (Access Express)", Rinku Town and Hanwa stations skipped by Haruka drop "Haruka" and gain the Hineno–KIX JR shuttle + Kanku Rapid intermediate stops, and Nankai Hagoromo/Izumiotsu/Haruki/Kaizuka gain Airport Express without false Rapi:t stops.',
      },
      {
        type: 'fix',
        zh: '【一般路線逐站停靠種別與支線精分】修正中央・総武緩行線、横須賀線（西大井・新川崎・鎌倉等）、北総線、京成金町／松戸／千葉線、阪和線東羽衣支線、南海高師浜線，以及各線純普通車站不再錯誤顯示 N\'EX、しおさい、サザン、サンダーバード、はるか、ライナー與臨時快；成田線動態拆分為千葉・佐倉–成田機場、成田–松岸・銚子、我孫子–成田三支線，後兩支線嚴格僅顯示普通列車。',
        ja: '【在来線の駅別停車種別・支線分岐の精密化】中央・総武緩行線、横須賀線（西大井・新川崎・鎌倉など）、北総線、京成各支線、羽衣線、高師浜線および各駅停車のみの駅で特急・快速・臨時快速の誤表示を解消。成田線を千葉〜成田空港、成田〜銚子、我孫子〜成田の3系統へ動的に分離し、ローカル支線は普通列車のみを表示します。',
        en: 'Applied station-by-station stopping whitelists across Sobu Main, Chuo-Sobu Local, Yokosuka, Keisei Main/Oshiage/branches, Hokuso, Hanwa, Tokaido (JR West Kyoto-Kobe), Osaka Loop, Yamatoji, Nankai Main, and Koya lines; split Narita Line cleanly into Airport, Choshi, and Abiko branches.',
      },
      {
        type: 'fix',
        zh: '【共用路廊車站歸屬修復】修正天王寺・新今宮・JR難波不再誤配 JR東海「関西本線 → 名古屋」而改顯 JR西日本「大和路線」，並為なんば・新今宮・天下茶屋・岸里玉出・和歌山市補回完整「南海本線（なんば ↔ 和歌山市）」，為東京・錦糸町～稲毛補回「総武本線（総武快速線）」歸屬與全線秩序。',
        ja: '【共用区間の路線帰属修正】天王寺・新今宮・JR難波での JR東海「関西本線」誤一致を修正し JR西日本「大和路線」として表示。なんば・新今宮・天下茶屋・岸里玉出・和歌山市に「南海本線（なんば ↔ 和歌山市）」、東京・錦糸町〜稲毛に「総武本線」の帰属と駅順を補完しました。',
        en: 'Fixed shared-corridor station matching so Tennoji/Shin-Imamiya/JR-Namba resolve to JR West Yamatoji Line instead of JR Central Kansai Line, restored Nankai Main Line (Namba–Wakayamashi) trunk links, and added Sobu Rapid trunk links for Kinshicho–Inage and Tokyo.',
      },
    ],
  },
  {
    version: 'v2.6.2',
    date: '2026-12-09',
    titleZh: 'JP InfoMap Pro v2.6.2 — 成田・關西空港鐵路獨立時刻表、N\'EX 新宿＋橫濱雙支線與空港直達強化',
    titleJa: 'JP InfoMap Pro v2.6.2 — 成田・関西空港鉄道の独立時刻表、N\'EX 新宿・横浜2系統化＆空港アクセス強化',
    titleEn: 'JP InfoMap Pro v2.6.2 — Independent Narita & Kansai Airport Timetables, Dual N\'EX Shinjuku/Yokohama Wings & Mode C Scheduling',
    items: [
      {
        type: 'feat',
        zh: '【成田特快 N\'EX 新宿＋橫濱雙支線與實時雙列車】補全 N\'EX 兩條真實運行支線與 OSM 軌道：大船・戶塚・橫濱・武藏小杉 ↔ 品川 ↔ 東京 ↔ 成田機場（含千葉/佐倉/成田停靠班次），以及新宿・澀谷 ↔ 品川 ↔ 東京 ↔ 成田機場；車站與路線時刻表於東京・品川・成田機場分列「新宿方面」與「橫濱・大船方面」，點擊地圖路線與實時列車雙向顯示。',
        ja: '【成田エクスプレス 新宿・横浜2系統化＆リアルタイム2列車運行】大船・戸塚・横浜・武蔵小杉 ↔ 品川 ↔ 東京 ↔ 成田空港と、新宿・渋谷 ↔ 品川 ↔ 東京 ↔ 成田空港の2系統を OSM 実線路で再現し、東京・品川・成田空港の時刻表で方面別に独立表示します。',
        en: 'Added full dual-wing N\'EX routing (Ofuna·Yokohama & Shinjuku·Shibuya converging via Shinagawa & Tokyo to Narita Airport) on real OSM track with dedicated per-branch departure boards and two live vehicles.',
      },
      {
        type: 'fix',
        zh: '【成田空港／關西空港獨立路線修復】拆分 OSM 關西空港聯絡橋複合路線標籤（JR関西空港線；南海電気鉄道空港線）與京成成田空港隧道段（京成成田空港線／京成本線），並補齊關西機場・臨空城・成田機場 T1/T2 的車站營運商歸屬；JR Haruka、南海 Rapi:t、京成 Skyliner、N\'EX 與普通在來線現各自獨立顯示（Haruka 正確跳過臨空城，成田線不再繞往松岸，千歲線修正 12 分鐘間隔）。',
        ja: '【成田空港・関西空港の独立路線修正】関西空港連絡橋の複合タグ（JR関西空港線;南海電気鉄道空港線）および成田空港トンネル区間（京成成田空港線／京成本線）を分離し、関西空港・りんくうタウン・成田空港の各駅へ路線帰属を反映。はるか（りんくうタウン通過）・南海ラピート・スカイライナー・N\'EX・在来線が独立時刻表で正しく表示されます。',
        en: 'Split semicolon-joined Sky Gate Bridge tags (JR Kansai Airport Line & Nankai Airport Line) and Narita terminal tunnel tags (Keisei Sky Access & Keisei Main), fixing station line enrichment and separating Haruka (skipping Rinku Town), Rapi:t, Skyliner, N\'EX, Narita Line (terminating cleanly via Chiba), and Chitose Rapid headways.',
      },
      {
        type: 'feat',
        zh: '【機場詳細抽屜一鍵跳轉軌道】新增 Mode C 精編空港・特快時刻表引擎，點擊全國 16 條都心／空港線與 8 條 JR 特急不再顯示空白時刻或偽方向；機場卡片內新增直達軌道快捷按鈕，一點即啟用軌道圖層並展開該線時刻表。',
        ja: '【空港ドロワー鉄道ワンタッチ連携＆Mode C 精密時刻表】空港・都市路線16本とJR特急8本の時刻表を Mode C 精編エンジンへ刷新し、空港詳細パネルから対応アクセス路線へワンクリックで切り替え可能になりました。',
        en: 'Upgraded all 16 curated airport/urban lines and 8 JR Limited Express routes to Mode C scheduling with accurate stopping patterns and added one-click rail access pills inside every Airport detail drawer.',
      },
    ],
  },
  {
    version: 'v2.6.1',
    date: '2026-12-09',
    titleZh: 'JP InfoMap Pro v2.6.1 — 全國機場聯絡鐵道補全與修正（16 線）、鐵路資料總體檢',
    titleJa: 'JP InfoMap Pro v2.6.1 — 全国空港アクセス鉄道の追加・修正（16路線）と鉄道データ総点検',
    titleEn: 'JP InfoMap Pro v2.6.1 — Complete & Corrected Airport Rail Links (16 lines) + Full Rail Data Audit',
    items: [
      {
        type: 'fix',
        zh: '【機場線補全與拆分】原「N\'EX / 京成 Skyliner」錯誤合併為同一條線，現拆分為 JR 成田特快 N\'EX（經總武本線・成田線）與京成 Skyliner（經成田 Sky Access 線）；新增京急空港線、東京單軌電車（羽田）、南海 Rapi:t（關西機場）、大阪單軌電車（伊丹）、神戶 Port Liner（神戶機場）、仙台機場 Access 線、福岡市地下鐵空港線、JR 宮崎空港線，共 16 線，全部依 OSM 真實軌道逐站路由，並使用各線實際停靠站。',
        ja: '【空港線の追加・分離】誤って1本に統合されていた「N\'EX／京成スカイライナー」を、JR 成田エクスプレス（総武本線・成田線経由）と京成スカイライナー（成田スカイアクセス線経由）に分離。京急空港線・東京モノレール・南海ラピート・大阪モノレール・ポートライナー・仙台空港アクセス線・福岡市地下鉄空港線・JR 宮崎空港線を追加し、計16路線を OSM 実線路に沿って停車駅ごとにルーティングしました。',
        en: 'Split the wrongly merged "N\'EX / Skyliner" into JR Narita Express (Sobu/Narita lines) and Keisei Skyliner (Narita Sky Access), and added Keikyu Airport Line, Tokyo Monorail, Nankai Rapi:t, Osaka Monorail, Kobe Port Liner, Sendai Airport Access, Fukuoka Subway Airport Line and JR Miyazaki Airport Line — 16 lines routed stop-by-stop on real OSM track with their actual stopping patterns.',
      },
      {
        type: 'fix',
        zh: '【營運商・票價・JR Pass 修正】每條機場線改為顯示真實營運商、列車種別（スカイライナー／エアポート快特／空港快速／ラピート等）、班距與 JR Pass 適用與否（舊版把 Yui Rail 標成「都心環狀線」、全部機場線顯示通用 JR 營運商）；Haruka 京都–關西機場指定席票價修正為 ¥3,390，Skyliner ¥2,580、Rapi:t ¥1,670、仙台機場線 ¥680、Port Liner ¥340。',
        ja: '【事業者・運賃・JR Pass の修正】各空港線に実際の事業者・列車種別・運転間隔・JR Pass 可否を表示（旧版はゆいレールを「都心環状線」と誤表示）。はるか 京都–関西空港 指定席 ¥3,390、スカイライナー ¥2,580、ラピート ¥1,670、仙台空港線 ¥680、ポートライナー ¥340 に修正。',
        en: 'Each airport line now shows its real operator, service types, headways and JR Pass validity (Yui Rail was mislabeled as an urban loop); Haruka Kyoto–KIX reserved fare corrected to ¥3,390, Skyliner ¥2,580, Rapi:t ¥1,670, Sendai Airport ¥680, Port Liner ¥340.',
      },
      {
        type: 'fix',
        zh: '【全國鐵路資料總體檢】京成成田空港線原被 OSM 依軌道持有者拆成 3 段（含 0 站幽靈線）現合併為一條；京成電鉄本線／新京成線／名古屋鐵道常滑線（誤掛 JR 東海）／總武緩行線等碎片歸併至正確路線與營運商；修正私鐵特別列車對應（京急與京成、近鐵／名鐵／南海／阪急／阪神／京阪／西鐵各自獨立），JR 東日本的踊り子／あずさ不再錯誤出現在 JR 西日本・JR 東海路線，N\'EX 不再出現在京成線；「快速エアポート成田」更新為現行「快速 成田空港行」；新增神戶機場 (UKB)。',
        ja: '【全国鉄道データ総点検】軌道保有者ごとに3分割されていた京成成田空港線を1本に統合、京成電鉄本線・新京成線・名古屋鉄道常滑線（JR東海と誤登録）・総武緩行線の断片を正しい路線・事業者へ統合。私鉄の特別列車表示を事業者別に分離し、踊り子／あずさが JR西日本・JR東海線に、N\'EX が京成線に表示される誤りを修正。「快速エアポート成田」を現行の「快速 成田空港行」に更新、神戸空港 (UKB) を追加。',
        en: 'Merged the 3-way-split Keisei Narita Airport Line (incl. a 0-station ghost), folded fragments (京成電鉄本線, 新京成線, 名古屋鉄道常滑線 mis-tagged as JR Central, 総武緩行線) into their real lines/operators, separated private-railway special services per operator, stopped JR East services (Odoriko/Azusa/N\'EX) appearing on JR West/Central or Keisei lines, renamed the retired "Rapid Airport Narita", and added Kobe Airport (UKB).',
      },
    ],
  },
  {
    version: 'v2.6.0',
    date: '2026-12-09',
    titleZh: 'JP InfoMap Pro v2.6.0 — 日本全國地質圖、表層地盤增幅率、活斷層帶／海溝震源與未來 30 年地震機率',
    titleJa: 'JP InfoMap Pro v2.6.0 — 日本全国シームレス地質図・表層地盤増幅率・活断層帯／海溝型地震・今後30年地震発生確率',
    titleEn: 'JP InfoMap Pro v2.6.0 — National Seamless Geology, Surface Ground Amplification, Active Faults & 30-Year Earthquake Probability',
    items: [
      {
        type: 'feat',
        zh: '【産総研 GSJ 地質圖 + 防災科研 NIED J-SHIS 地盤與未來 30 年地震機率熱圖 + 單點即時探測】整合產綜研 20 萬分之一無縫地質圖 V2（含岩層分類與純岩層底圖）、防災科研 J-SHIS V4 表層地盤增幅率 (ARV)／微地形分類，以及 J-SHIS Y2024 今後 30 年震度 5 強〜6 強以上超過機率圖層（全地震／活斷層淺震／海溝型地震）；開啟任一圖層後點擊日本陸地任意座標即可即時查詢該點 250m 網格地層年代岩質、AVS30、30 年震度機率及首要威脅震源。',
        ja: '【産総研 GSJ シームレス地質図＋防災科研 J-SHIS 表層地盤増幅率・今後30年地震動予測確率＋任意地点クリック照会】GSJ 20万分の1シームレス地質図V2（詳細地質/14分類/岩相のみ）、J-SHIS V4 表層地盤増幅率(ARV)・微地形区分、J-SHIS Y2024 今後30年震度5強〜6強以上超過確率WMSレイヤーを統合。オン状態で陸上の任意地点をクリックすると250mメッシュの地質・AVS30・30年確率・最大影響震源を即時取得します。',
        en: 'Integrated AIST/GSJ V2 1:200k Seamless Geological Map tiles, NIED J-SHIS V4 surface ground amplification (ARV/AVS30) & Y2024 30-year Shindo exceedance probability WMS 1.3.0 layers, plus live 250m click-anywhere geo-seismic probing.',
      },
      {
        type: 'feat',
        zh: '【全國 149 條主要活斷層帯 + 10 大海溝型特大地震長期評估 (2026 基準) + 都道府縣排行與防災總控台聯動】收錄 J-SHIS 149 條主要活斷層地表跡線、地下斷層面傾斜及 S/A/Z/X 機率分級，搭配地震本部 (HERP 2026-01-01 基準) 南海海槽・首都直下・千島海溝・日向灘等 10 大海溝震源區，「地震火山抽屜」新增「地震機率・斷層」分頁、「詳細抽屜」顯示 47 都道府縣廳地質地盤與 Top3 威脅斷層，並可於 47 都道府縣指標視圖比較各縣 30 年震度 6 弱+ 機率與 ARV。',
        ja: '【全国149主要活断層帯＋海溝型10震源域長期評価(2026年基準)＋47都道府県別ランキング連携】J-SHIS主要活断層149帯の地表トレース・断層面・S/A/Z/Xランクおよび地震本部(2026年1月1日基準)の南海トラフ・首都直下等10海溝震源域を収録。「地震・火山」ドロワーに「地震確率・断層」タブ、都道府県インスペクターに地質・地盤・上位3活断層を追加しました。',
        en: 'Added 149 NIED J-SHIS major active fault traces (with dip planes & S/A/Z/X probability ranks), 10 HERP (Jan 2026) subduction megathrust zones, searchable Quake/Fault drawer tab, 47-prefecture comparison metrics, and prefecture geology cards.',
      },
    ],
  },
  {
    version: 'v2.5.4',
    date: '2026-12-08',
    titleZh: 'JP InfoMap Pro v2.5.4 — 鐵路／新幹線軌道精準貼合修正、複線分裂消除與高崎站接續補正',
    titleJa: 'JP InfoMap Pro v2.5.4 — 新幹線・在来線ポリライン軌道密着補正・複線ズレ解消・高崎駅連続化',
    titleEn: 'JP InfoMap Pro v2.5.4 — Street-Level OSM Rail Track Alignment, Double-Track Split Elimination & Hokuriku Takasaki Fix',
    items: [
      {
        type: 'fix',
        zh: '【鐵路複線錯位分裂與街道級放大對齊修正】修正平行偏移引擎於雙向複線與跨格切換時因切線方向翻轉造成的「一條變兩條・交錯飄移」問題，並改採縮放級別自適應微調，確保街道級放大（z14–16）緊貼真實鐵軌與車站標記；同時整合全 10 條新幹線為單一高精度中心線並補全北陸新幹線高崎站接續軌跡。',
        ja: '【複線ズレ・交差点反転の解消と市街地ズーム密着補正】平行オフセット処理の対向複線方向統一とズーム連動スケーリングを導入し、市街地ズーム (z14–16) でも実路線と駅マーカーに正確に重なるよう補正。全10新幹線を単一中心線化し、北陸新幹線・高崎駅構内の欠損も解消しました。',
        en: 'Canonicalized segment tangents in parallelLines to eliminate opposite-direction double-track splits and sign-flip crossovers, tightened z13–z18 offset scaling onto real OSM rail beds, and exported unified centerlines for all 10 Shinkansen lines including the Takasaki throat.',
      },
    ],
  },
  {
    version: 'v2.5.3',
    date: '2026-12-08',
    titleZh: 'JP InfoMap Pro v2.5.3 — 全國新幹線與在來線精準停靠站資料、通過線隔離及真實運行時間校正',
    titleJa: 'JP InfoMap Pro v2.5.3 — 全新幹線・在来線の停車駅厳密判定・通過線除外・実ダイヤ所要時間補正',
    titleEn: 'JP InfoMap Pro v2.5.3 — Strict Shinkansen/Conventional Stopping Rules, Bypass Isolation & Authentic JR Schedule Durations',
    items: [
      {
        type: 'fix',
        zh: '【杜絕通過線誤顯示（如御徒町・神田・秋葉原・日暮里・有樂町・新橋・那須塩原等）】於 OSM 駅資料與轉乘探索層雙重加入新幹線停靠站名及座標嚴格比對，並隔離東京都市圈高架通過線（如東海道本線／橫須賀線不再誤列於有樂町・浜松町・田町，東北本線／筑波快線不再誤列於御徒町），同時移除熊本動物園遊樂施設「新幹線さくら」。',
        ja: '【通過線・隣接高架線の誤表示を徹底解消（御徒町・神田・秋葉原・日暮里・有楽町・新橋・那須塩原など）】駅データ生成および乗換探索の両層で新幹線停車駅リスト＋座標を厳密照合し、都市部の高架通過線（有楽町等の東海道線、御徒町の東北本線・TX等）と熊本動物園ミニ鉄道「新幹線さくら」を除外。',
        en: 'Prevented bypass/viaduct leaks at Okachimachi, Kanda, Akihabara, Nippori, Yurakucho, Shinbashi, Nasushiobara, and Seiryu-Shin-Iwakuni across both OSM station builds and live transfer discovery, and removed the zoo miniature ride "Shinkansen Sakura".',
      },
      {
        type: 'fix',
        zh: '【全 10 條新幹線真實区間運行時間・停靠規則與營運時段邊界】建立全線 116 組相鄰駅間真實營業距離與直達分速表（分離新幹線本線 270–320 km/h 與山形／秋田ミニ新幹線 130 km/h 區間），修正「こまち」「つばさ」「のぞみ」「はやぶさ」「かもめ」車次時間與なすの終點，並於首班前／末班後嚴格裁剪起終點時刻，杜絕 03:47 或凌晨一點誤發車。',
        ja: '【全10新幹線の実距離・区間別所要時間＆営業時間クランプ】全116駅間ペアの実所要時間テーブルを導入し、本線(最大320km/h)と山形・秋田ミニ新幹線(130km/h)を正確に計算。こまち・つばさ・のぞみ・かもめの所要時間および始発・終電時刻の上下限クランプを実装。',
        en: 'Added 116 real JR inter-station Shinkansen segment timings separating main trunk and Yamagata/Akita mini-Shinkansen speeds, calibrated conventional speeds and >28km disconnected-corridor splits (e.g. Kagoshima/Shinetsu Main Lines), and clamped first/last train origin and terminus bounds.',
      },
    ],
  },
  {
    version: 'v2.5.2',
    date: '2026-12-08',
    titleZh: 'JP InfoMap Pro v2.5.2 — 完整起終點車次停靠站卡片・全域日本標準時 (JST)・三語切換 (繁中/日文/英文) 與 OSM 41 幹線零斷點幾何',
    titleJa: 'JP InfoMap Pro v2.5.2 — 始発〜終着全停車駅カード・全画面 JST 日本標準時統一・三言語 UI (繁中/日本語/英語)・全41幹線 OSM 連続軌道',
    titleEn: 'JP InfoMap Pro v2.5.2 — Full Origin-to-Terminus Stopping Patterns, Unified JST Clock, Full Trilingual UI & Continuous 41-Corridor OSM Geometry',
    items: [
      {
        type: 'feat',
        zh: '【完整始發至終點列車停靠站卡 +「縮細睇地圖」】點擊時刻表或實時載具（含新幹線こだま/のぞみ、在來線、特急及山手線等）即時展開始發至終點所有停靠站與通過計數，清楚標示「上一站」及各站到發時刻，一鍵「縮細地圖」收起詳情保留縮放檢視軌跡；修正全 41 條新幹線／都會線／JR 特急／高速巴士走廊為 100% 連續 OSM 軌跡（門司港不再誤疊 Sonic）。',
        ja: '【始発〜終着 全停車駅詳細カード＋「地図へ」ワンタップ縮小】時刻表やリアルタイム列車をタップすると始発から終着までの全停車駅・「前の駅」ハイライト・通過駅数を表示。門司港でのソニック重複など全41幹線の OSM 軌道を連続補正。',
        en: 'Added TrainRunDetailCard with complete origin-to-terminus stops, Previous-stop highlighting, and Collapse-to-Map across timetables and live vehicles; rebuilt all 41 OSM rail & bus corridors with zero fallback jumps.',
      },
      {
        type: 'fix',
        zh: '【嚴格統一全域日本標準時 (JST / UTC+9)】修正任何海外時區裝置下的時間顯示：氣象廳降雨雷達、向日葵 9 號衛星雲圖、地震震源、火山速報、NHK 即時新聞、東京電力需給、匯率更新時間、乘換案內預設時鐘與歷史紀錄，以及 Open-Meteo 海洋／空氣質素 API 全面採用 JST。',
        ja: '【全タイムスタンプの日本標準時 (JST / Asia/Tokyo) 完全統一】海外端末でも気象庁雨雲レーダー・ひまわり9号・地震・火山・NHKニュース・東電需給・為替・乗換案内クロック／履歴をすべて正確な JST 表示に修正。',
        en: 'Standardized all clocks, radar/satellite frames, quakes, volcanoes, NHK news, TEPCO grid, FX updates, late-night departures, Norikae clock/history, and Open-Meteo requests strictly to Asia/Tokyo (JST).',
      },
      {
        type: 'feat',
        zh: '【全界面繁體中文 / 日本語 / English 三語支援＋模糊站名搜尋】支援「渋谷 / 澁谷」「関西 / 關西」「新千歳 / 新千歲」與假名羅馬字即時跨字體檢索，並將全部圖層清單、面板抽屜與統計分析頁面升級為自然日文／繁中／英文。',
        ja: '【繁体中国語 / 日本語 / 英語 完全三言語対応＋曖昧駅名検索】旧字体・新字体（渋谷/澁谷、関空/關空）・かな・ローマ字の横断検索を全検索バー・乗換案内に統合し、全ドロワーと統計画面を三言語化。',
        en: 'Full trilingual (TC / Japanese / English) UI across every view and drawer plus unified Kanji/Kana/Romaji station & corridor search.',
      },
    ],
  },
  {
    version: 'v2.5.1',
    date: '2026-12-08',
    titleZh: 'JP InfoMap Pro v2.5.1 — 放大站點觸控熱區・鎖定縮放防誤縮・機場/特急實停靠站與顯示優化',
    titleEn: 'JP InfoMap Pro v2.5.1 — Enlarged Station Touch Targets, Zoom-Preserved Cards, Real Airport/Express Stops & Display Polish',
    items: [
      {
        type: 'feat',
        zh: '【放大鐵路站點＋36–38px 觸控熱區與置頂圖層】全面升級新幹線、全日本鐵路、輕軌市電、單軌與停靠站點為高對比可觸控圓點（熱區 36–38px），並確保車站圖層高於密集商店/餐廳圖標，手機與桌面一按即中。',
        en: 'Upgraded Shinkansen, all-Japan rail, LRT/tram, monorail, and route-stop markers to 36–38px touch hitboxes layered above dense commerce POIs.',
      },
      {
        type: 'fix',
        zh: '【防止點擊/關閉資訊卡縮細地圖】重構資訊彈窗與抽屜防穿透、停用觸控雙擊誤縮放，點擊「高亮路線」或搜尋車站保留使用者當前縮放倍率，手機 FitBounds 自動避讓底部卡片與頂部工具列。',
        en: 'Prevented map zoom-out when interacting with popups or drawers by preserving zoom on route highlights and isolating popup touch/scroll propagation.',
      },
      {
        type: 'fix',
        zh: '【都會/機場特急實車站名＋螢幕網格防重疊與介面修復】JR 快速 Airport（札幌⇄新千歲）、成田特快、Haruka、μ-SKY 及 8 大特急補齊真實中途停靠站（消除「JR 起點/終點」顯示）；商業設施密集圖標依螢幕網格自動避讓，同時修正手機頂部工具列截斷、快速場景 7 選 2 欄對齊、單一載具圖示與「即將進站」字距。',
        en: 'Populated real stations for Airport Rapid & Limited Express live trains, added zoom-adaptive POI screen-grid decluttering, and fixed scenario grid alignment, mobile toolbar overflow, and duplicate timetable pills.',
      },
    ],
  },
  {
    version: 'v2.5.0',
    date: '2026-12-08',
    titleZh: 'JP InfoMap Pro v2.5.0 — 全日本商場酒店便利店餐廳 (55 層)・重疊路線並行・全時刻表按方向及特別車次・實時載具鎖定追蹤',
    titleEn: 'JP InfoMap Pro v2.5.0 — 55 Layers w/ All-Japan Commerce POIs, Parallel Tracks, Full Special/Terminus Timetables & Lock-On Live Tracking',
    items: [
      {
        type: 'feat',
        zh: '【全日本商場・酒店・便利店・餐廳・咖啡・藥妝超市實景圖層（總計 55 層）】由全日本 8 地域最新 OpenStreetMap 提取 29.6 萬+ 商業設施：🛍️ 5,992 購物商場/百貨/Outlets（品牌/免稅/樓層）、🏨 18,690 酒店/商務飯店/溫泉旅館（星級/大浴場/Google Hotels）、🏪 47,662 便利商店（7-Eleven/FamilyMart/Lawson/Seicomart 等 ATM/24H/廁所）、🍽️ 130,000 餐廳/居酒屋（22 大菜系/外帶/禁菸/Tabelog）、☕ 42,230 咖啡麵包甜點及 🛒 51,477 超市/藥妝/百元店！支援萬能搜尋直達、Stage-1 氣泡預覽與 Stage-2 詳細資訊及「乘換案內設為目的地」。',
        en: 'Integrated 296,000+ nationwide OSM commercial POIs across 6 dedicated layers (5,992 Malls/Outlets, 18,690 Hotels/Ryokan, 47,662 Konbini, 130,000 Restaurants, 42,230 Cafes/Bakeries, 51,477 Supermarkets/Drugstores/100-Yen shops) with Stage-1/2 details and Norikae destination handoff.',
      },
      {
        type: 'feat',
        zh: '【重疊路線螢幕空間並行繪製＋輕軌／單軌獨立成層】新幹線、在來線、私鐵、輕軌市電（修復札幌/函館/熊本等 16 條市電與過濾遊園地車）、單軌/AGT（リニモ・アストラム・ゆいレール）、高速巴士、國內航線與乘換案內多段路線重疊時，於螢幕空間平順並排繪製，清晰呈現每條路線專屬色。',
        en: 'Zoom-adaptive screen-space parallel polyline engine spreads co-traveling rail, LRT/tram, monorail/AGT, bus, flight, ferry, and multi-leg routes cleanly side-by-side.',
      },
      {
        type: 'feat',
        zh: '【全方向時刻表＋特別／臨時／連結／觀光列車與全終點站・實時鎖定追蹤】時刻表全面補入 [臨時] [特別] [連結] [観光] [直通] [区間] 班次與多終點／區間止／直通停靠站展開（含東京・上越妙高しらゆき・雪月花・はやぶさ・こまち等）；全交通實時動態調校為真實 1x 速度並修正單軌重疊標籤，新增點擊載具即不消失的持久化標記、鎖定鏡頭跟隨與右下／底部追蹤控制列。',
        en: 'Added special/extra/coupled/tourist services with intermediate short-turn and through-running termini across By-Direction boards, calibrated live vehicles to 1x speed without duplicate Yui Rail pins, and added persistent lock-on vehicle camera tracking.',
      },
    ],
  },
  {
    version: 'v2.4.0',
    date: '2026-12-08',
    titleZh: 'JP InfoMap Pro v2.4.0 — 日本乘換案內 Pro・全交通系統實時動態・圖層中心全面重組',
    titleEn: 'JP InfoMap Pro v2.4.0 — Japan Norikae Annai Pro, All-System Live Transit & Reorganized Layer Hub',
    items: [
      {
        type: 'feat',
        zh: '【日本乘換案內 Pro (乗換案内)】整合全國 9,500+ 車站圖、10 條新幹線、新幹線特急＋各停／JR 在來線、高速巴士、國內航線與渡輪！支援「出發／到着／始發／終電」、平日／休日ダイヤ、「＋経由地」指定經由站、「📍 目前位置」、IC 卡與現金票價切換、自由席／指定席／Green 車廂、JR Pass（のぞみ/みずほ切換）、早・安・楽排序、前一班／後一班微調、番線／推薦乘換車廂、通勤定期券參考與地圖多色分層繪製。',
        en: 'Full Japan Norikae Annai Pro multi-modal planner over the 9,500+ OSM rail graph plus Shinkansen, express buses, flights, ferries & drive: depart/arrive/first/last modes, via waypoint, IC/cash/seat/JR Pass options, 早/安/楽 ranking, train shifts, platform/car hints, commuter pass estimates, and multi-colored map legs.',
      },
      {
        type: 'feat',
        zh: '【全交通系統實時動態與新交通圖層（共 47 層）】實時動態位置由新幹線擴展至所有已開啟的交通系統：新幹線（のぞみ/はやぶさ/とき等實時編號）、全國在來線／地鐵／私鐵、纜車與輕軌、16 條全國高速巴士／夜行巴士、18 條日本國內航空幹線、跨海渡輪及 12 條水上巴士／都心觀光循環巴士！點擊任何實時載具可看 Stage-1 速度／海拔／下一站倒數／延誤氣泡，按「詳情 ›」進入 Stage-2 即時遙測儀表板與餘下停靠站時刻。',
        en: 'Expanded live simulation to all active transit modes (Shinkansen, 9,500+ station railways, cableways/LRT, 16 highway buses, 18 domestic flights, ferries, and 12 water/sightseeing buses) with live Stage-1 telemetry popups & Stage-2 dashboards.',
      },
      {
        type: 'feat',
        zh: '【圖層中心與排版全面重組】萬能搜尋直通巴士與航班走廊；新增「乘換案內／全交通動態／全國線搜尋」三大快捷鍵與 6 大一鍵場景；圖層中心加入 47 層即時文字過濾、置頂「全交通實時動態總開關」、每個子群組「全開／全關」與滑動撥鈕開關，並修正桌面／手機地圖浮動標籤與底圖選單防重疊排版。',
        en: 'Reorganized Sidebar Layer Hub with 3 quick-action buttons, pinned Live Transit master card, inline 47-layer filter, subgroup All On/Off controls, sliding toggle switches, plus non-overlapping floating HUD layout.',
      },
    ],
  },
  {
    version: 'v2.3.3',
    date: '2026-12-08',
    titleZh: 'JP InfoMap Pro v2.3.3 — 鐵路路線資訊卡直接顯示最近班次（智能定位最近車站）',
    titleEn: 'JP InfoMap Pro v2.3.3 — Nearest-Station Upcoming Departures Directly on Railway Line Popups',
    items: [
      {
        type: 'feat',
        zh: '【路線資訊卡顯示最近班次】點擊新幹線、JR 在來線、地鐵、私鐵、特急、都心環狀線或纜車／輕軌線條時，自動比對點擊位置最近的停靠車站（如點擊上越線即定位至 五日町駅 等鄰近站），直接在 Stage-1 路線氣泡顯示「🕐 最近班次 · 車站名」與雙方向最近班次（車次・方向・番線・發車時間・倒數），按「詳情 ›」亦同步延續該最近站時刻表。',
        en: 'Clicking any railway line track (Shinkansen, JR, metro, private, limited express, or cable/LRT) automatically locates the nearest station to your tap point and displays upcoming departures (train no., direction, platform, time & ETA) directly inside the Stage-1 line popup, synced with Stage-2 details.',
      },
    ],
  },
  {
    version: 'v2.3.2',
    date: '2026-12-08',
    titleZh: 'JP InfoMap Pro v2.3.2 — 鐵路共同轉乘總覽看板（全線一次顯示＋官方代表色）',
    titleEn: 'JP InfoMap Pro v2.3.2 — Joint Multi-Railway Transfer Timetable Board with Official Line Colors',
    items: [
      {
        type: 'feat',
        zh: '【共同轉乘全線總覽看板（依時間／按路線分組）】開啟任何交會樞紐車站（例如 東京、新宿、渋谷、高崎、京都、名古屋、博多）時，預設於「🔀 全線總覽」一次合併顯示新幹線、JR 在來線、地鐵、私鐵與輕軌所有班次，自由切換「⏱ 依時間總覽」或「🚆 按路線分組」。',
        en: 'Transfer hubs automatically unite Shinkansen, JR, metro, private, and LRT lines in a single "All Lines" board with both chronological ("By Time") and "By Line" grouped views.',
      },
      {
        type: 'feat',
        zh: '【路線・方向・車次・時間・番線＋官方鐵路配色】每班列車統一顯示路線專屬色條與徽章（山手線綠 #80c241、東海道新幹線藍 #0066cc、銀座線橘 #ff9500、總武線黃 #ffd400 等搭配 WCAG 高對比文字）、行駛方向與終點、列車番號／車次（とき309号 / 1011G / A1011）、發車時刻與月台番線；任一檢視模式皆可點擊展開詳細停靠站與地圖顯示路線。',
        en: 'Every departure displays official railway colors with WCAG-contrast labels, direction & destination, train/run numbers, departure time & countdown, and track platform—all clickable to inspect full stop timelines and highlight on the map.',
      },
    ],
  },
  {
    version: 'v2.3.1',
    date: '2026-12-08',
    titleZh: 'JP InfoMap Pro v2.3.1 — 可展開列車詳細停靠路線・全線車站時間軸・地圖直顯班次',
    titleEn: 'JP InfoMap Pro v2.3.1 — Expandable Per-Train Stopping Routes, Full-Line Timelines & Map Highlighting',
    items: [
      {
        type: 'feat',
        zh: '【點擊班次展開詳細停靠路線】新幹線與全國 1,068 條鐵路／纜車／輕軌時刻表每一班次均可點擊展開：顯示該車次完整停靠與通過站、預估到達／出發時間、行車時間與累計里程、轉乘提示、僅看停靠站切換，並可展開始發前段或點擊「地圖顯示路線」直接在 OSM 軌線上高亮停靠／通過站。',
        en: 'Click any departure row across Shinkansen and 1,068 nationwide rail/cable/LRT lines to inspect its full stop/pass sequence, estimated arrival times, cumulative duration & distance, upstream stops, and 1-click OSM map route highlighting.',
      },
      {
        type: 'fix',
        zh: '【真實直通運行與車種終點修正】修正上越「たにがわ」終點至越後湯澤、北陸/上越/山形/秋田/北海道新幹線直通東京車站序列與「のぞみ／かがやき／はやぶさ／とき」等快慢車通過站標記；車站詳情底部的上下站卡片升級為「詳細路線」全線車站時間軸＋全線高亮按鈕。',
        en: 'Fixed authentic Shinkansen through-service corridors (including Tokyo runs and Tanigawa terminating at Echigo-Yuzawa), accurate express passing patterns, and upgraded station drawers with full-line vertical station route diagrams.',
      },
    ],
  },
  {
    version: 'v2.3.0',
    date: '2026-12-08',
    titleZh: 'JP InfoMap Pro v2.3.0 — 全鐵路座標對軌校準・纜車輕軌單軌・道之駅/油站/EV・公廁/飲水站',
    titleEn: 'JP InfoMap Pro v2.3.0 — OSM Rail Calibration, Cable/LRT/Monorail, Michi-no-Eki, Fuel/EV, Toilets & Water',
    items: [
      {
        type: 'feat',
        zh: '【100% OSM 座標精度與名稱校準】全面修正北陸新幹線越前武生等 118 座新幹線車站對齊實測軌線（誤差 ≤25m）、校準 20 大 SA/PA 位置、補齊角島大橋與伊良部大橋真實跨海幾何，並合併「本線／線」分割路線與修正沖繩ゆいレール等路線名稱。',
        en: 'Calibrated all 118 Shinkansen station pins (including Echizen-Takefu) and 20 SA/PA hubs directly onto OSM tracks/highways, added OSM geometry for Tsunoshima & Irabu bridges, and unified split line names.',
      },
      {
        type: 'feat',
        zh: '【新增纜車・輕軌・單軌・其他鐵道 (+沿線車站)】整合全日本空中纜車/登山纜車 (Ropeway/Cable Car)、路面電車/輕軌 (LRT/Tram)、單軌電車/AGT 新交通與觀光小火車為 8 大鐵道分類，維持「有線才有站」連動即時時刻表。',
        en: 'Expanded rail network to 8 categories adding aerial ropeways, funicular cable cars, LRT/trams, monorails, AGTs & guideway buses with line-bound station timetables.',
      },
      {
        type: 'feat',
        zh: '【道之駅・全國油站・EV充電站・公眾廁所・免費水站】全面提取 OSM 全日本設施圖層：道之駅 (停車/溫泉/EV/餐飲)、加油站 (ENEOS/出光等＋參考油價)、EV 快充 (CHAdeMO/Tesla/kW)、公眾廁所 (無障礙/尿布台) 與飲水站/湧泉，一律搭載二段式資訊卡與「詳情 ›」完整抽屜。',
        en: 'Added nationwide OSM Michi-no-Eki, Fuel Stations, EV Chargers, Public Toilets & Drinking Water stations—each with Stage-1 summary cards and full Stage-2 detail drawers.',
      },
    ],
  },
  {
    version: 'v2.2.0',
    date: '2026-12-08',
    titleZh: 'JP InfoMap Pro v2.2.0 — 鐵路面板整合・線站連動資訊卡・即時 JST 發車時刻表',
    titleEn: 'JP InfoMap Pro v2.2.0 — Unified Rail Hub, Line-Bound Stations & Live JST Timetables',
    items: [
      {
        type: 'feat',
        zh: '【路線與車站精準連動（「有線才有站」）】取消獨立車站開關，新幹線、全鐵路網、都市環線或搜尋聚焦單一鐵路線時自動在軌線上載入該線專屬車站與完整基本營運資訊卡；未顯示的路線不顯示孤立車站。',
        en: 'Stations strictly follow visible railway lines: toggling Shinkansen, All Rail, Urban/Express corridors, or focusing any line shows its stops cleanly with zero orphan dots.',
      },
      {
        type: 'feat',
        zh: '【即時日本時間 (JST) 發車時刻表回歸升級】於地圖第一段氣泡卡與「詳情 ›」完整側邊抽屜全面加入 JST 即時發車時刻表（支援新幹線 10 線＋全國鐵路網車站）、雙向終點站切換、月台番線、車種標記與 Yahoo! 延誤狀態連動。',
        en: 'Restored and upgraded live JST departure timetables on both Stage-1 popups and Stage-2 drawers across Shinkansen and nationwide lines, with direction/line tabs, platforms, and Yahoo! disruption status.',
      },
    ],
  },
  {
    version: 'v2.1.0',
    date: '2026-12-08',
    titleZh: 'JP InfoMap Pro v2.1.0 — 全日本 OSM 實測曲線鐵路・排版圖層整理・資料去重校準',
    titleEn: 'JP InfoMap Pro v2.1.0 — Exact OSM Curves, Streamlined Layout & Deduplicated Rail Data',
    items: [
      {
        type: 'feat',
        zh: '【100% OpenStreetMap 實測曲線軌道與高精度里程】全面以 OSM 全日本 8 區提取重建全鐵路網與 55 條高速道路/跨海大橋/長隧道（Polyline5 誤差 ≤2.7m），精準去重新幹線、JR 幹線與私鐵重複碎片並依單線幾何計算真實里程與車站數。',
        en: 'Rebuilt nationwide Japan railways, stations, and expressways/bridges/tunnels directly from OSM Polyline5 (~2.7m) curves with deduplicated lines and single-track km.',
      },
      {
        type: 'feat',
        zh: '【更清爽的版面與 5 類圖層管理中心】精簡導覽列為 5 個主要分頁（收納「戰情分析」下拉選單）與 6 顆核心即時指標膠囊；左側整合啟用中圖層快速關閉列、6 大精選場景與單排 5 標籤圖層分組，並在圖面右上角新增一鍵底圖切換器（地理院淡色 / OSM 街道 / 衛星）。',
        en: 'Consolidated nav tabs into 5 clean entries, trimmed KPI ribbon to 6 core pills, added active-layer chips, 5-tab sub-grouped layer hub, and floating top-right basemap switcher.',
      },
    ],
  },
  {
    version: 'v2.0.0',
    date: '2026-12-08',
    titleZh: 'JP InfoMap Pro v2.0.0 全面超進化 — 39 實時圖層 · 16 專題抽屜 · 戰情分析視圖',
    titleEn: 'JP InfoMap Pro v2.0.0 — 39 Layers, 16 Drawers, Full Analytics Views & 47-Pref Data',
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
        zh: '【旅遊與戶外實用工具】新增即時日圓匯率/10%免稅計算器、JR Pass 試算、全國交通幹線總搜尋、動態移動新幹線列車位置、實時 72h 滑雪粉雪 & 20 海峽浪高海象，以及島波海道/琵琶湖/富士山等單車跑步健行路線與地圖測距尺。',
        en: 'Live JPY FX & 10% Tax-Free calc, JR Pass ROI calc, nationwide route search, live animated Shinkansen trains, 72h ski snowfall & 20-point marine waves, outdoor trails & map measure tool.',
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
    titleZh: '1. 乾淨啟動・3分頁工作台與 6 大分類 59 圖層',
    titleJa: '1. クリーンスタート・3タブパネル＆6分野59レイヤー',
    titleEn: '1. Clean-Start Map, 3-Tab Sidebar & 6-Domain 59 Layers',
    bodyZh: '啟動時維持國土地理院乾淨底圖，右側／左側控制工作台清晰分為「圖層（6大領域 59 層）」、「場景（8種一鍵監察組合＋8地區跳轉）」、「地圖（24項分色指標＋6底圖＋測距工具）」三大分頁；電腦版支援頂欄收合側欄與寬版抽屜切換。',
    bodyJa: '起動時は国土地理院のシンプルな淡色地図を表示。サイドバーは「レイヤー（6分野59種）」「シナリオ（8種プリセット＋8地方ジャンプ）」「地図（24指標色分け＋6背景地図＋距離測定）」の3タブで構成され、PCではサイドバー折りたたみとワイドドロワー切替に対応します。',
    bodyEn: 'Starts on a clean GSI Pale map. The sidebar is structured into 3 tabs: Layers (6 domains, 59 toggles), Scenarios (8 one-click presets + 8 regions), and Map (24 choropleths + 6 basemaps + ruler), with desktop sidebar collapse.',
  },
  {
    titleZh: '2. 桌機・平板・手機三端暢通導航體驗',
    titleJa: '2. PC・タブレット・スマホ全画面レスポンシブ',
    titleEn: '2. Seamless Navigation Across Web, Tablet & Phone',
    bodyZh: '桌面頂欄聚焦 4 大無重複入口（互動地圖 / 交通工具 / 防災・生活 / 戰情分析）；平板採浮動側邊／右側資訊卡設計；手機配備 5 項底部導航（地圖 / 探索 / 交通 / 資訊 / 戰情）、地圖快捷搜尋膠囊與右側垂直工具塢，任何詳情面板皆支援觸控拖曳或一鍵「展開・半屏・收合看地圖」。',
    bodyJa: 'PC上部バーは重複なしの4項目（地図・交通ツール・防災/生活・分析）へ統合。タブレットはフローティング表示、スマホは5タブ下部バー・地図内クイック検索・右ツールバー・スワイプ対応のボトムシート（全画面・標準・ピーク表示）を備えています。',
    bodyEn: 'Desktop TopBar has 4 focused tabs; Tablets use floating side panels; Phones provide a 5-tab bottom bar, map quick-search pill, vertical utility dock, and swipe/tap peek-half-full bottom sheets.',
  },
  {
    titleZh: '3. 全日本鐵道精準時刻表與乘換案內 Pro',
    titleJa: '3. 日本全国精密鉄道時刻表＆乗換案内 Pro',
    titleEn: '3. Accurate Japan Rail Timetables & Norikae Annai Pro',
    bodyZh: '覆蓋 10 條新幹線、16 條都心／空港線、8 條觀光特急及 900+ OSM 在來線與輕軌纜車，採逐站真實停靠過濾（通過站不誤標特急）與全程 JST 時間軸，並可於「乘換案內 Pro」對比早・安・楽轉乘方案及實時載具追蹤。',
    bodyJa: '新幹線10路線・空港/都市線16路線・JR特急8路線・全国900以上のOSM路線に対応。駅別の実停車フィルタにより通過駅への誤表示を防ぎ、JST標準時ベースで「乗換案内 Pro」とリアルタイム車両追跡が利用できます。',
    bodyEn: 'Covers 10 Shinkansen, 16 urban/airport links, 8 Ltd Express routes & 900+ OSM railways with station-level bypass filtering, JST schedules, Norikae Annai Pro & live vehicle lock-on tracking.',
  },
  {
    titleZh: '4. 防災戰情・地質地震機率・觀光實用工具',
    titleJa: '4. 防災戦況・地質地震確率・観光ツールハブ',
    titleEn: '4. Disaster Command, Faults/Geology & Travel Toolkit',
    bodyZh: '整合 P2P 地震、JMA 117 活火山、60 分鐘降水雷達、J-SHIS 30年地震機率與活斷層、匯率 10% 免稅及 JR Pass 試算；點選頂部「戰情分析」或手機底部「戰情」，透過上方子頁列即可流暢切換戰情中心、47縣比較、移居選區與全國排名。',
    bodyJa: 'P2P地震・JMA 117活火山・+60分降水レーダー・J-SHIS 30年地震確率・活断層・免税/JRパス計算を統合。分析ビュー上部のサブナビから「防災本部」「47都道府県比較」「最適地域」「統計ランキング」をワンタップで切替できます。',
    bodyEn: 'Combines P2PQuake, 117 Volcanoes, +60m rain radar, J-SHIS 30-year quake probability, faults, JPY tax-free & JR Pass calculators, plus a unified 4-tab Analytics bar.',
  },
];
