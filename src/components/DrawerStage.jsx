import { useRef } from 'react';
import { Columns2, Maximize2, Minimize2, PanelBottomClose } from 'lucide-react';
import { normalizeLang, tr } from '../utils/i18n';

export default function DrawerStage({
  lang,
  drawerKey,
  sheetMode = 'normal',
  setSheetMode,
  onClose,
  children,
}) {
  const L = normalizeLang(lang);
  const touchStartYRef = useRef(null);

  if (!children) return null;

  const handleTouchStart = (e) => {
    touchStartYRef.current = e.touches?.[0]?.clientY ?? null;
  };

  const handleTouchEnd = (e) => {
    const startY = touchStartYRef.current;
    touchStartYRef.current = null;
    if (startY == null) return;
    const endY = e.changedTouches?.[0]?.clientY;
    if (endY == null) return;
    const deltaY = endY - startY;
    if (deltaY < -36) {
      if (sheetMode === 'peek') setSheetMode?.('normal');
      else if (sheetMode === 'normal') setSheetMode?.('expanded');
    } else if (deltaY > 36) {
      if (sheetMode === 'expanded') setSheetMode?.('normal');
      else if (sheetMode === 'normal') setSheetMode?.('peek');
      else onClose?.();
    }
  };

  const handleTapPill = () => {
    if (sheetMode === 'normal') setSheetMode?.('expanded');
    else if (sheetMode === 'expanded') setSheetMode?.('peek');
    else setSheetMode?.('normal');
  };

  return (
    <>
      {sheetMode !== 'peek' && (
        <div
          className="drawer-backdrop"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <div
        className={`drawer-stage sheet-${sheetMode}`}
        data-drawer-key={drawerKey || 'drawer'}
      >
        <div
          className="drawer-stage-bar"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div className="drawer-stage-mobile-controls">
            <button
              type="button"
              className="drawer-drag-pill-btn"
              onClick={handleTapPill}
              aria-label={tr(L, '切換抽屜高度', 'シート高さを切替', 'Toggle sheet height')}
            >
              <span className="drawer-drag-pill" />
            </button>
            <div className="drawer-height-btns">
              <button
                type="button"
                className={`drawer-mode-btn ${sheetMode === 'expanded' ? 'active' : ''}`}
                onClick={() => setSheetMode?.(sheetMode === 'expanded' ? 'normal' : 'expanded')}
                title={tr(L, '全螢幕展開', '全画面表示', 'Expand')}
              >
                <Maximize2 size={11} />
                <span>{tr(L, '展開', '全画面', 'Full')}</span>
              </button>
              <button
                type="button"
                className={`drawer-mode-btn ${sheetMode === 'normal' ? 'active' : ''}`}
                onClick={() => setSheetMode?.('normal')}
                title={tr(L, '標準半屏', '標準サイズ', 'Half')}
              >
                <span>{tr(L, '半屏', '標準', 'Half')}</span>
              </button>
              <button
                type="button"
                className={`drawer-mode-btn ${sheetMode === 'peek' ? 'active' : ''}`}
                onClick={() => setSheetMode?.(sheetMode === 'peek' ? 'normal' : 'peek')}
                title={tr(L, '收合看地圖', '地図を見る', 'Peek Map')}
              >
                <PanelBottomClose size={11} />
                <span>{tr(L, '看地圖', '地図へ', 'Map')}</span>
              </button>
            </div>
          </div>

          <div className="drawer-stage-desktop-controls">
            <button
              type="button"
              className={`drawer-mode-btn ${sheetMode === 'expanded' ? 'active' : ''}`}
              onClick={() => setSheetMode?.(sheetMode === 'expanded' ? 'normal' : 'expanded')}
              title={
                sheetMode === 'expanded'
                  ? tr(L, '切換回標準欄寬', '標準幅に戻す', 'Standard width')
                  : tr(L, '加寬資訊面板以利閱讀', '広いパネル幅へ切替', 'Wide panel view')
              }
            >
              {sheetMode === 'expanded' ? <Minimize2 size={11} /> : <Columns2 size={11} />}
              <span>
                {sheetMode === 'expanded'
                  ? tr(L, '標準欄寬', '標準幅', 'Compact')
                  : tr(L, '寬版顯示', 'ワイド表示', 'Wide View')}
              </span>
            </button>
          </div>
        </div>

        <div className="drawer-stage-inner">
          {children}
        </div>
      </div>
    </>
  );
}
