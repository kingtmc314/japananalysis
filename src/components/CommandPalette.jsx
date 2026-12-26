// Global Command Palette (⌘K / Ctrl+K) powered by pacocoursey/cmdk + krisk/Fuse
// Fuzzy-searches across 47 prefectures, 65 map layers, 10 Shinkansen & 997 railways,
// 9,257 stations, all 34 check-in modules, 100 Famous Castles, and quick actions.
import { useEffect, useMemo, useState } from 'react';
import { Command } from 'cmdk';
import Fuse from 'fuse.js';
import {
  Award,
  Box,
  Camera,
  CheckCircle2,
  Compass,
  Download,
  Globe,
  Layers,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Mountain,
  Search,
  Sparkles,
  TrainFront,
  X,
} from 'lucide-react';
import { JP_PREFECTURES } from '../data/jpData';
import { ALL_SHINKANSEN_LINES, SHINKANSEN_STATION_LIST } from '../data/shinkansenData';
import { normalizeLang, pickName, tr } from '../utils/i18n';
import { ALL_CHECKIN_MODULES } from '../utils/jpCheckinStore';
import { MAP_3D_PRESETS } from '../utils/map3dPresets';
import { LAYER_META } from './LeftControlPanel';

export default function CommandPalette({
  lang,
  open,
  onClose,
  overlays = {},
  onToggleOverlay,
  onSelectPrefecture,
  onSelectShinkansenStation,
  onSelectRailStation,
  onFocusRailLine,
  onFocusCheckinSpot,
  onOpenCheckinTab,
  onOpenCheckinModule,
  onOpenExportModal,
  onOpenRideModal,
  onOpenJourneyPlanner,
  onApplyScenario,
  onSwitchView,
  onSetLang,
  mapMode = '2d',
  onSetMapMode,
  onFly3DPreset,
  checkinCatalog,
  allRailwaysData,
  allStationsData,
  onEnsureSearchDataLoaded,
  onEnsureCheckinCatalogLoaded,
}) {
  const L = normalizeLang(lang);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    onEnsureSearchDataLoaded?.();
    onEnsureCheckinCatalogLoaded?.();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onEnsureSearchDataLoaded, onEnsureCheckinCatalogLoaded, onClose]);

  // Build Fuse.js fuzzy index over Prefectures, Layers, Check-in Modules, Castles/Spots, Shinkansen & Railways
  const fuseIndex = useMemo(() => {
    const docs = [];

    // 1. 47 Prefectures
    JP_PREFECTURES.forEach((p) => {
      docs.push({
        kind: 'pref',
        id: `pref_${p.id}`,
        title: L === 'en' ? p.name_en : L === 'ja' ? p.name_ja : p.name_zh,
        sub: L === 'en' ? p.capital_en : L === 'ja' ? p.capital_ja || p.capital_zh : p.capital_zh,
        search: `${p.name_zh} ${p.name_ja} ${p.name_en} ${p.capital_zh} ${p.capital_en}`,
        item: p,
      });
    });

    // 2. 65 Map Layers
    Object.entries(LAYER_META).forEach(([key, meta]) => {
      docs.push({
        kind: 'layer',
        id: `layer_${key}`,
        layerKey: key,
        title: tr(L, meta.zh, meta.ja, meta.en),
        sub: overlays[key] ? tr(L, '已開啟（點擊關閉）', '表示中（クリックでOFF）', 'Active (click to hide)') : tr(L, '點擊切換圖層', 'クリックでレイヤー表示', 'Toggle map layer'),
        search: `${meta.zh} ${meta.ja} ${meta.en} ${meta.shortZh || ''} ${key}`,
        dot: meta.dot,
      });
    });

    // 3. 34 Check-in Modules
    ALL_CHECKIN_MODULES.forEach((m) => {
      docs.push({
        kind: 'checkin_mod',
        id: `cmod_${m.key}`,
        modKey: m.key,
        emoji: m.emoji,
        title: tr(L, m.zh, m.ja, m.en),
        sub: tr(L, '打卡模組 · 瀏覽全部據點', 'チェックインモジュールを開く', 'Open Check-in Module'),
        search: `${m.zh} ${m.ja} ${m.en} ${m.key}`,
      });
    });

    // 4. Shinkansen Lines & 118 Stations
    ALL_SHINKANSEN_LINES.forEach((sh) => {
      docs.push({
        kind: 'shk_line',
        id: `shkl_${sh.code}`,
        title: pickName(sh, L),
        sub: `${sh.opZh || 'JR'} · ${tr(L, '新幹線幹線', '新幹線', 'Shinkansen')}`,
        search: `${sh.zh} ${sh.ja} ${sh.en} ${sh.code}`,
        item: sh,
      });
    });
    SHINKANSEN_STATION_LIST.forEach((st) => {
      docs.push({
        kind: 'shk_st',
        id: `shks_${st.id}`,
        title: `${pickName(st, L)}${L === 'en' ? '' : '駅'}`,
        sub: tr(L, '新幹線車站時刻表', '新幹線駅・時刻表', 'Shinkansen Station Timetable'),
        search: `${st.zh} ${st.en} ${st.id}`,
        item: st,
      });
    });

    // 5. All Curated Check-in Spots (100 Famous Castles + 675 iconic spots)
    if (checkinCatalog?.modules) {
      for (const [mod, list] of Object.entries(checkinCatalog.modules)) {
        for (const sp of list) {
          docs.push({
            kind: 'checkin_spot',
            id: `cspot_${mod}_${sp.id}`,
            title: L === 'en' ? sp.name_en : L === 'ja' ? sp.name_ja : sp.name_zh,
            sub: `${sp.prefecture || ''} · ${mod === 'castles' ? `No.${sp.number}` : mod}`,
            search: `${sp.name_zh} ${sp.name_ja} ${sp.name_en} ${sp.prefecture || ''} ${sp.region || ''}`,
            item: sp,
          });
        }
      }
    }

    // 6. OSM Railways (up to 997)
    if (allRailwaysData?.lines?.length) {
      for (const ln of allRailwaysData.lines) {
        docs.push({
          kind: 'osm_line',
          id: `osml_${ln.n}_${ln.op || ''}`,
          title: ln.n,
          sub: `${ln.op || ''} · ${tr(L, '全國鐵路路線', '全国鉄道路線', 'Japan Railway')}`,
          search: `${ln.n} ${ln.op || ''}`,
          item: ln,
        });
      }
    }

    // 7. OSM Stations (all 9,257)
    if (allStationsData?.stations?.length) {
      for (const st of allStationsData.stations) {
        docs.push({
          kind: 'osm_st',
          id: `osms_${st.id}`,
          title: `${L === 'en' ? st.en || st.n : st.n}${L === 'en' ? '' : '駅'}`,
          sub: (st.lines || []).slice(0, 3).join(' · '),
          search: `${st.n} ${st.en || ''} ${(st.lines || []).slice(0, 2).join(' ')}`,
          item: st,
        });
      }
    }

    return new Fuse(docs, {
      keys: ['title', 'search'],
      threshold: 0.34,
      ignoreLocation: true,
      minMatchCharLength: 1,
    });
  }, [L, overlays, checkinCatalog, allRailwaysData, allStationsData]);

  const results = useMemo(() => {
    const q = query.trim();
    if (!q) return [];
    return fuseIndex.search(q, { limit: 28 }).map((r) => r.item);
  }, [fuseIndex, query]);

  if (!open) return null;

  const run = (fn) => {
    onClose?.();
    fn?.();
  };

  return (
    <div className="cmdk-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Command Palette">
      <div className="cmdk-shell" onClick={(e) => e.stopPropagation()}>
        <Command shouldFilter={false} loop>
          <div className="cmdk-input-row">
            <Search size={16} color="#6366f1" />
            <Command.Input
              autoFocus
              value={query}
              onValueChange={setQuery}
              placeholder={tr(
                L,
                '輸入關鍵字模糊搜尋：100名城、車站、997鐵路、47縣、65圖層或快捷工具…',
                'キーワード検索：100名城・駅・997路線・47都道府県・65レイヤー・ツール…',
                'Fuzzy search 100 Castles, 9,257 stations, 997 rail lines, 47 prefs, 65 layers…'
              )}
            />
            <kbd className="cmdk-kbd">ESC</kbd>
            <button type="button" className="cmdk-close" onClick={onClose} aria-label="Close">
              <X size={15} />
            </button>
          </div>

          <Command.List className="cmdk-list">
            {!query.trim() ? (
              <>
                <Command.Group heading={tr(L, '📍 日本旅遊打卡系統（全 34 模組）', '📍 日本旅行チェックイン（全34モジュール）', '📍 Japan Check-in Hub (34 Modules)')}>
                  <Command.Item onSelect={() => run(() => onOpenCheckinTab?.('overview'))}>
                    <Sparkles size={14} color="#f97316" />
                    <span>{tr(L, '開啟日本旅遊打卡總覽（34 模組・27,000+ 據點）', '日本チェックイン総合ハブ（34モジュール）', 'Open Japan Check-in Hub (34 Modules)')}</span>
                  </Command.Item>
                  <Command.Item onSelect={() => run(() => onOpenCheckinTab?.('castles'))}>
                    <Award size={14} color="#d97706" />
                    <span>{tr(L, '🏯 日本 100 名城專區（現存天守分類・攝影教學）', '🏯 日本100名城特集（現存天守分類・撮影ガイド）', '🏯 Japan 100 Famous Castles Explorer')}</span>
                  </Command.Item>
                  <Command.Item onSelect={() => run(() => onOpenCheckinTab?.('area'))}>
                    <Globe size={14} color="#7c3aed" />
                    <span>{tr(L, '🗾 全日本區域探索（9地區・47縣・跨模組搜尋）', '🗾 全国エリア探索（9地方・47都道府県・横断検索）', '🗾 Nationwide Area Explorer (Cross-Module)')}</span>
                  </Command.Item>
                  <Command.Item onSelect={() => run(() => onOpenCheckinTab?.('driving'))}>
                    <LocateFixed size={14} color="#0d9488" />
                    <span>{tr(L, '⛽ 附近自駕補給站 GPS（道之駅・油站・EV充電）', '⛽ 近くの補給スポット GPS（道の駅・給油・EV）', '⛽ Nearby Driving Stops GPS (Michi-no-Eki / Fuel / EV)')}</span>
                  </Command.Item>
                  <Command.Item onSelect={() => run(() => onOpenCheckinTab?.('rail'))}>
                    <TrainFront size={14} color="#4f46e5" />
                    <span>{tr(L, '🚄 個人鐵路乘車足跡與里程紀錄', '🚄 鉄道乗車ログ・走行距離記録', '🚄 Personal Rail Travel Footprint & Rides')}</span>
                  </Command.Item>
                  <Command.Item onSelect={() => run(() => onOpenCheckinTab?.('progress'))}>
                    <CheckCircle2 size={14} color="#16a34a" />
                    <span>{tr(L, '📊 我的旅遊進度・47 縣征服地圖與成就徽章', '📊 旅の進捗・47都道府県制覇マップ・実績バッジ', '📊 Progress Dashboard, 47-Pref Map & Badges')}</span>
                  </Command.Item>
                  <Command.Item onSelect={() => run(() => onOpenCheckinTab?.('photos'))}>
                    <Camera size={14} color="#db2777" />
                    <span>{tr(L, '📸 個人旅遊照片牆（本機 IndexedDB 相簿）', '📸 フォトウォール（ローカルIndexedDB保存）', '📸 Personal Travel Photo Wall')}</span>
                  </Command.Item>
                  <Command.Item onSelect={() => run(() => onOpenExportModal?.())}>
                    <Download size={14} color="#2563eb" />
                    <span>{tr(L, '📤 匯出成就報告（JPG / A4 PDF / IG 分享卡 / JSON 備份）', '📤 達成レポート出力（JPG / PDF / IGカード / JSON）', '📤 Export Report (JPG / PDF / IG Card / JSON Backup)')}</span>
                  </Command.Item>
                </Command.Group>

                <Command.Group heading={tr(L, '🧊 3D 立體地圖與實景視角 (Open Source WebGL)', '🧊 3D立体マップ・名所ビュー (Open Source WebGL)', '🧊 3D Map Engine & Landmark Views (WebGL)')}>
                  {onSetMapMode && (
                    <Command.Item
                      onSelect={() =>
                        run(() => {
                          onSwitchView?.('map');
                          onSetMapMode(mapMode === '3d' ? '2d' : '3d');
                        })
                      }
                    >
                      <Box size={14} color="#4f46e5" />
                      <span>
                        {mapMode === '3d'
                          ? tr(L, '切換回 2D 平面高精度地圖 (Leaflet)', '2D平面地図へ切替 (Leaflet)', 'Switch Back to 2D Flat Map (Leaflet)')
                          : tr(L, '啟用 3D 立體地形與都市建築地圖 (MapLibre WebGL)', '3D立体地形・建物マップを起動 (MapLibre WebGL)', 'Switch to 3D Terrain & Buildings Map (MapLibre WebGL)')}
                      </span>
                    </Command.Item>
                  )}
                  {onFly3DPreset &&
                    MAP_3D_PRESETS.slice(0, 5).map((pr) => (
                      <Command.Item
                        key={pr.id}
                        onSelect={() =>
                          run(() => {
                            onSwitchView?.('map');
                            onFly3DPreset(pr);
                          })
                        }
                      >
                        <Mountain size={14} color="#0284c7" />
                        <span>
                          {pr.emoji} {tr(L, `3D 飛往 ${pr.zh}（${pr.descZh}）`, `3D移動：${pr.ja}（${pr.descJa}）`, `3D Fly to ${pr.en} (${pr.descEn})`)}
                        </span>
                      </Command.Item>
                    ))}
                </Command.Group>

                <Command.Group heading={tr(L, '⚡ 快捷導覽與情境預設', '⚡ クイック操作・プリセット', '⚡ Quick Navigation & Scenarios')}>
                  <Command.Item onSelect={() => run(() => onOpenRideModal?.())}>
                    <TrainFront size={14} color="#0284c7" />
                    <span>{tr(L, '＋ 快速新增一筆鐵路乘車里程紀錄', '＋ 鉄道乗車記録を追加', '+ Log a New Japan Rail Ride')}</span>
                  </Command.Item>
                  <Command.Item onSelect={() => run(() => { onSwitchView?.('map'); onOpenJourneyPlanner?.(); })}>
                    <Compass size={14} color="#1d4ed8" />
                    <span>{tr(L, '🧭 開啟日本乘換案內 Pro（早・安・楽）', '🧭 乗換案内 Pro を開く', '🧭 Open Japan Norikae Annai Pro')}</span>
                  </Command.Item>
                  <Command.Item onSelect={() => run(() => { onSwitchView?.('map'); onApplyScenario?.('rail_hub'); })}>
                    <MapIcon size={14} color="#059669" />
                    <span>{tr(L, '🚄 套用「鐵路全網轉乘」圖層預設', '🚄 プリセット「全国鉄道乗換」を適用', '🚄 Apply "All Japan Rail" Scenario')}</span>
                  </Command.Item>
                  <Command.Item onSelect={() => run(() => { onSwitchView?.('map'); onApplyScenario?.('disaster'); })}>
                    <Layers size={14} color="#dc2626" />
                    <span>{tr(L, '🌋 套用「防災與氣象」圖層預設', '🌋 プリセット「防災・気象監視」を適用', '🌋 Apply "Hazard & Radar" Scenario')}</span>
                  </Command.Item>
                  <Command.Item onSelect={() => run(() => onSetLang?.(L === 'zh' ? 'ja' : L === 'ja' ? 'en' : 'zh'))}>
                    <Globe size={14} color="#64748b" />
                    <span>{tr(L, '🌐 切換語言（繁中 → 日本語 → EN）', '🌐 言語切替（日本語 → EN → 繁中）', '🌐 Cycle Language (EN → 繁中 → 日本語)')}</span>
                  </Command.Item>
                </Command.Group>
              </>
            ) : results.length === 0 ? (
              <div className="cmdk-empty">
                {tr(L, '找不到符合條件的地點、路線或圖層，試試看「姫路城」「東京」「新幹線」「道之駅」…', '一致する結果が見つかりません。「姫路城」「東京」「新幹線」などでお試しください。', 'No matching places, lines, or layers. Try "Himeji", "Tokyo", "Shinkansen"…')}
              </div>
            ) : (
              <Command.Group heading={tr(L, `模糊搜尋結果（${results.length} 筆 · Fuse.js）`, `検索結果（${results.length} 件 · Fuse.js）`, `Fuzzy Results (${results.length} · Fuse.js)`)}>
                {results.map((doc) => (
                  <Command.Item
                    key={doc.id}
                    value={doc.id}
                    onSelect={() => {
                      run(() => {
                        if (doc.kind === 'pref') {
                          onSwitchView?.('map');
                          onSelectPrefecture?.(doc.item.id);
                        } else if (doc.kind === 'layer') {
                          onSwitchView?.('map');
                          onToggleOverlay?.(doc.layerKey);
                        } else if (doc.kind === 'checkin_mod') {
                          onOpenCheckinModule?.(doc.modKey);
                        } else if (doc.kind === 'checkin_spot') {
                          onFocusCheckinSpot?.(doc.item);
                        } else if (doc.kind === 'shk_st') {
                          onSwitchView?.('map');
                          onSelectShinkansenStation?.(doc.item.id);
                        } else if (doc.kind === 'shk_line') {
                          onSwitchView?.('map');
                          onToggleOverlay?.('shinkansen', true);
                        } else if (doc.kind === 'osm_line') {
                          onSwitchView?.('map');
                          onFocusRailLine?.(doc.item);
                        } else if (doc.kind === 'osm_st') {
                          onSwitchView?.('map');
                          onSelectRailStation?.(doc.item, true);
                        }
                      });
                    }}
                  >
                    <span className="cmdk-item-icon">
                      {doc.kind === 'layer' ? (
                        <span style={{ width: 9, height: 9, borderRadius: '50%', background: doc.dot || '#4f46e5', display: 'inline-block' }} />
                      ) : doc.kind === 'checkin_mod' ? (
                        doc.emoji
                      ) : doc.kind === 'checkin_spot' ? (
                        '📍'
                      ) : doc.kind === 'shk_st' || doc.kind === 'shk_line' ? (
                        '🚄'
                      ) : doc.kind === 'osm_line' || doc.kind === 'osm_st' ? (
                        '🚃'
                      ) : (
                        <MapPin size={13} color="#1d4ed8" />
                      )}
                    </span>
                    <div className="cmdk-item-copy">
                      <strong>{doc.title}</strong>
                      <span>{doc.sub}</span>
                    </div>
                    <span className="cmdk-item-tag">
                      {doc.kind === 'layer'
                        ? overlays[doc.layerKey] ? 'ON' : 'LAYER'
                        : doc.kind === 'checkin_spot'
                        ? tr(L, '打卡景點', 'スポット', 'SPOT')
                        : doc.kind === 'checkin_mod'
                        ? tr(L, '模組', 'モジュール', 'MOD')
                        : doc.kind === 'pref'
                        ? tr(L, '都道府縣', '都道府県', 'PREF')
                        : tr(L, '鐵道', '鉄道', 'RAIL')}
                    </span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}
          </Command.List>
          <footer className="cmdk-footer">
            <span>↑↓ {tr(L, '選擇', '移動', 'Navigate')} · Enter {tr(L, '開啟', '決定', 'Select')} · ESC {tr(L, '關閉', '閉じる', 'Close')}</span>
            <span>Powered by cmdk + Fuse.js</span>
          </footer>
        </Command>
      </div>
    </div>
  );
}
