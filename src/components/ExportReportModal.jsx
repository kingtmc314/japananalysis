// Achievement Report & Instagram Share Card Generator + JSON Backup/Restore
// Full parity with japan-castle-checkin ExportDialog (JPG, lazy jsPDF A4 PDF, 1080x1080 IG Card,
// Web Share API, Copy Link) + upgraded with real IndexedDB user photos & full JSON backup/restore.
import { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  FileDown,
  FileText,
  Image as ImageIcon,
  Share2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { APP_VERSION } from '../data/changelogData';
import { normalizeLang, tr } from '../utils/i18n';
import { ALL_CHECKIN_MODULES, getHongKongDateKey } from '../utils/jpCheckinStore';
import { importCheckinPhotosMap, loadAllCheckinPhotos } from '../utils/photoDb';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function loadImg(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export default function ExportReportModal({
  lang,
  open,
  visits = [],
  railTravel = { rides: [], favorites: [] },
  moduleCounts = {},
  visitCountsByModule = {},
  onImportBackup,
  onClose,
}) {
  const L = normalizeLang(lang);
  const [tab, setTab] = useState('report'); // 'report' | 'instagram' | 'backup'
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const [mountDate] = useState(() => new Date());
  if (!open) return null;

  const totalUniqueVisited = Object.values(visitCountsByModule).reduce((a, b) => a + b, 0);
  const castleVisited = visitCountsByModule.castles || 0;
  const castleTotal = moduleCounts.castles || 100;
  const visitedPrefs = new Set(visits.map((v) => v.prefecture).filter(Boolean)).size;
  const totalRailKm = (railTravel?.rides || []).reduce((acc, r) => acc + (Number(r.distanceKm) || 0), 0);

  const todayLabel = mountDate.toLocaleDateString(
    L === 'ja' ? 'ja-JP' : L === 'en' ? 'en-US' : 'zh-TW',
    { timeZone: 'Asia/Hong_Kong', year: 'numeric', month: 'long', day: 'numeric' }
  );

  const buildReportCanvas = () => {
    const W = 840;
    const rows = ALL_CHECKIN_MODULES.filter((m) => (moduleCounts[m.key] || 0) > 0);
    const H = 310 + Math.ceil(rows.length / 2) * 52 + 70;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const grad = ctx.createLinearGradient(0, 0, W, 170);
    grad.addColorStop(0, '#1e3a8a');
    grad.addColorStop(0.55, '#4338ca');
    grad.addColorStop(1, '#7c3aed');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, 175);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(tr(L, '日脈通 JP Pulse · 日本旅遊打卡成就報告', '日脈通 JP Pulse · 日本旅行チェックイン記録', 'JP Pulse · Japan Travel Check-in Report'), 32, 52);
    ctx.fillStyle = '#c7d2fe';
    ctx.font = '14px sans-serif';
    ctx.fillText(`${todayLabel} · HKT`, 32, 78);

    const kpis = [
      { val: String(totalUniqueVisited), lbl: tr(L, '總打卡景點', '総チェックイン', 'Check-ins') },
      { val: `${castleVisited}/${castleTotal}`, lbl: tr(L, '日本100名城', '日本100名城', '100 Castles') },
      { val: `${visitedPrefs}/47`, lbl: tr(L, '征服都道府縣', '制覇都道府県', 'Prefectures') },
      { val: `${Math.round(totalRailKm)} km`, lbl: tr(L, '鐵路累積里程', '鉄道乗車距離', 'Rail Distance') },
    ];
    kpis.forEach((k, i) => {
      const x = 32 + i * 198;
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText(k.val, x, 132);
      ctx.fillStyle = '#dbeafe';
      ctx.font = '12px sans-serif';
      ctx.fillText(k.lbl, x, 154);
    });

    ctx.fillStyle = '#475569';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(tr(L, '全 34 模組打卡進度', '全34モジュール進捗', 'ALL 34 MODULES PROGRESS'), 32, 208);

    rows.forEach((mod, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 32 + col * 396;
      const y = 222 + row * 50;
      const tot = moduleCounts[mod.key] || 0;
      const vis = visitCountsByModule[mod.key] || 0;
      const pct = tot > 0 ? Math.min(1, vis / tot) : 0;

      ctx.fillStyle = vis > 0 ? '#eef2ff' : '#f8fafc';
      roundRect(ctx, x, y, 380, 42, 8);
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`${mod.emoji} ${tr(L, mod.zh, mod.ja, mod.en)}`, x + 12, y + 18);

      ctx.fillStyle = vis > 0 ? '#4338ca' : '#64748b';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${vis}/${tot}`, x + 368, y + 18);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#e2e8f0';
      roundRect(ctx, x + 12, y + 26, 356, 7, 4);
      ctx.fill();
      if (pct > 0) {
        ctx.fillStyle = mod.catColor || '#4f46e5';
        roundRect(ctx, x + 12, y + 26, Math.max(8, 356 * pct), 7, 4);
        ctx.fill();
      }
    });

    const fy = H - 24;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, fy - 20, W, 1);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`日脈通 JP Pulse ${APP_VERSION} · ${window.location.host}`, W / 2, fy);
    ctx.textAlign = 'left';
    return canvas;
  };

  const buildInstagramCanvas = async () => {
    const S = 1080;
    const canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, S, S);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.45, '#1e3a8a');
    grad.addColorStop(0.8, '#4c1d95');
    grad.addColorStop(1, '#7c3aed');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, S, S);

    ctx.globalAlpha = 0.07;
    ctx.font = '116px sans-serif';
    ['🗾', '🏯', '⛩️', '🌸', '🗻', '🍜', '🚄', '♨️', '🍶'].forEach((em, i) => {
      ctx.fillText(em, (i % 3) * 360 + 40, Math.floor(i / 3) * 350 + 160);
    });
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    ctx.fillStyle = '#93c5fd';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('JP PULSE · JAPAN TRAVEL CHECK-IN', S / 2, 88);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 58px sans-serif';
    ctx.fillText(tr(L, '我的日本旅遊足跡', '私の日本旅行足跡', 'My Japan Travel Footprint'), S / 2, 162);

    const igStats = [
      { val: String(totalUniqueVisited), lbl: tr(L, '打卡景點', 'スポット', 'Check-ins') },
      { val: `${visitedPrefs}/47`, lbl: tr(L, '都道府縣', '都道府県', 'Prefectures') },
      { val: String(castleVisited), lbl: tr(L, '100名城', '100名城', 'Castles') },
      { val: `${Math.round(totalRailKm)}km`, lbl: tr(L, '鐵道里程', '鉄道距離', 'Rail km') },
    ];
    igStats.forEach((st, i) => {
      const x = 155 + i * 256;
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 68px sans-serif';
      ctx.fillText(st.val, x, 286);
      ctx.fillStyle = '#c4b5fd';
      ctx.font = '24px sans-serif';
      ctx.fillText(st.lbl, x, 326);
    });

    // Draw up to 6 real user IndexedDB photos if present
    const photosMap = await loadAllCheckinPhotos();
    const userPhotoUrls = visits
      .map((v) => (v.photoId && photosMap[v.photoId]) || null)
      .filter(Boolean)
      .slice(0, 6);

    if (userPhotoUrls.length > 0) {
      const imgs = await Promise.all(userPhotoUrls.map(loadImg));
      const valid = imgs.filter(Boolean);
      valid.forEach((img, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const box = 290;
        const x = 80 + col * 315;
        const y = 376 + row * 265;
        ctx.save();
        roundRect(ctx, x, y, box, 240, 18);
        ctx.clip();
        const scale = Math.max(box / img.width, 240 / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, x + (box - w) / 2, y + (240 - h) / 2, w, h);
        ctx.restore();
      });
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      roundRect(ctx, 76, 390, S - 152, 480, 24);
      ctx.fill();
      ctx.fillStyle = '#e0e7ff';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(tr(L, '🗾 走遍日本 47 都道府縣', '🗾 日本全国47都道府県をめぐる旅', '🗾 Exploring All 47 Prefectures'), S / 2, 590);
      ctx.fillStyle = '#c4b5fd';
      ctx.font = '24px sans-serif';
      ctx.fillText(
        tr(L, '打卡並附加照片後，照片拼貼將自動出現在此卡片！', '写真付きチェックインで思い出コラージュが自動生成されます！', 'Attach photos to your check-ins to populate this collage!'),
        S / 2,
        652
      );
    }

    ctx.fillStyle = '#a5b4fc';
    ctx.font = '24px sans-serif';
    ctx.fillText('#日脈通 #JPPulse #日本旅遊 #JapanTravel #日本100名城', S / 2, 976);
    ctx.fillStyle = '#818cf8';
    ctx.font = '19px sans-serif';
    ctx.fillText(`${window.location.host} · ${APP_VERSION} · ${todayLabel}`, S / 2, 1020);
    ctx.textAlign = 'left';
    return canvas;
  };

  const canvasToBlob = (canvas) =>
    new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', 0.94);
    });

  const downloadJpg = async (isIg = false) => {
    setBusy(true);
    try {
      const canvas = isIg ? await buildInstagramCanvas() : buildReportCanvas();
      const blob = await canvasToBlob(canvas);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = isIg ? `jp-pulse-ig-card-${getHongKongDateKey()}.jpg` : `jp-pulse-report-${getHongKongDateKey()}.jpg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast.success(tr(L, 'JPG 報告已下載！', 'JPGをダウンロードしました！', 'JPG downloaded!'));
    } catch {
      toast.error(tr(L, '匯出失敗', '出力に失敗しました', 'Export failed'));
    } finally {
      setBusy(false);
    }
  };

  const downloadPdf = async () => {
    setBusy(true);
    try {
      const canvas = buildReportCanvas();
      const { jsPDF } = await import('jspdf');
      const imgData = canvas.toDataURL('image/jpeg', 0.94);
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = (canvas.height * pdfW) / canvas.width;
      pdf.addImage(imgData, 'JPEG', 0, 0, pdfW, Math.min(pdfH, pdf.internal.pageSize.getHeight()));
      pdf.save(`jp-pulse-report-${getHongKongDateKey()}.pdf`);
      toast.success(tr(L, 'PDF 成就報告已下載！', 'PDFレポートをダウンロードしました！', 'PDF report downloaded!'));
    } catch {
      toast.error(tr(L, 'PDF 匯出失敗', 'PDF出力に失敗しました', 'PDF export failed'));
    } finally {
      setBusy(false);
    }
  };

  const shareNative = async (isIg = false) => {
    setBusy(true);
    try {
      const canvas = isIg ? await buildInstagramCanvas() : buildReportCanvas();
      const blob = await canvasToBlob(canvas);
      const file = new File([blob], `jp-pulse-${getHongKongDateKey()}.jpg`, { type: 'image/jpeg' });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: tr(L, '我的日本旅遊打卡紀錄 — 日脈通 JP Pulse', '私の日本旅行チェックイン — 日脈通 JP Pulse', 'My Japan Travel Check-ins — JP Pulse'),
          files: [file],
        });
      } else {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
      }
    } catch {
      // user cancelled share
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      toast.success(tr(L, '網站連結已複製！', 'リンクをコピーしました！', 'Link copied!'));
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(tr(L, '複製失敗', 'コピーに失敗しました', 'Copy failed'));
    }
  };

  const exportJsonBackup = async () => {
    setBusy(true);
    try {
      const photos = await loadAllCheckinPhotos();
      const payload = {
        app: 'JP Pulse',
        version: APP_VERSION,
        exportedAt: new Date().toISOString(),
        visits,
        railTravel,
        photos,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `jp-pulse-backup-${getHongKongDateKey()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast.success(tr(L, '完整備份檔（含打卡、鐵路里程與照片）已下載！', 'フルバックアップ（記録・鉄道・写真）を保存しました！', 'Full JSON backup downloaded!'));
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed.visits)) throw new Error('Invalid backup format');
      if (parsed.photos) await importCheckinPhotosMap(parsed.photos);
      onImportBackup?.(parsed.visits, parsed.railTravel || { rides: [], favorites: [] });
      toast.success(
        tr(
          L,
          `已成功還原 ${parsed.visits.length} 筆打卡紀錄！`,
          `${parsed.visits.length} 件のチェックイン記録を復元しました！`,
          `Restored ${parsed.visits.length} check-in records!`
        )
      );
      onClose?.();
    } catch {
      toast.error(tr(L, '備份檔案格式不正確', 'バックアップファイルの形式が無効です', 'Invalid backup JSON file'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="jp-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={tr(L, '匯出成就報告', '達成レポート出力', 'Export Achievement Report')}>
      <div className="jp-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 580 }}>
        <header className="jp-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={16} color="#4f46e5" />
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>
              {tr(L, '匯出成就報告・IG 分享卡與資料備份', '達成レポート・IGカード・データバックアップ', 'Export Report, IG Card & Backup')}
            </h3>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '4px 6px' }}>
            <X size={15} />
          </button>
        </header>

        <div className="jp-modal-body">
          <div className="ck-subtabs" style={{ marginBottom: 12 }}>
            <button type="button" className={tab === 'report' ? 'active' : ''} onClick={() => setTab('report')}>
              📊 {tr(L, '成就報告', '達成レポート', 'Report')}
            </button>
            <button type="button" className={tab === 'instagram' ? 'active' : ''} onClick={() => setTab('instagram')}>
              <Camera size={13} /> {tr(L, 'Instagram 分享卡', 'Instagramカード', 'IG Card')}
            </button>
            <button type="button" className={tab === 'backup' ? 'active' : ''} onClick={() => setTab('backup')}>
              💾 {tr(L, 'JSON 備份／還原', 'JSONバックアップ', 'Backup / Restore')}
            </button>
          </div>

          {tab === 'report' && (
            <>
              <div className="exp-preview-banner">
                <div style={{ fontSize: 13, fontWeight: 800 }}>🗾 {tr(L, '日脈通 JP Pulse 旅遊成就總覽', '日脈通 JP Pulse 旅の達成サマリー', 'JP Pulse Travel Achievement')}</div>
                <div style={{ fontSize: 11, opacity: 0.85, marginTop: 2 }}>{todayLabel}</div>
                <div className="exp-preview-grid">
                  <div><strong className="num">{totalUniqueVisited}</strong><span>{tr(L, '總打卡', 'チェックイン', 'Check-ins')}</span></div>
                  <div><strong className="num">{castleVisited}/{castleTotal}</strong><span>{tr(L, '100名城', '100名城', 'Castles')}</span></div>
                  <div><strong className="num">{visitedPrefs}/47</strong><span>{tr(L, '都道府縣', '都道府県', 'Prefs')}</span></div>
                  <div><strong className="num">{Math.round(totalRailKm)} km</strong><span>{tr(L, '鐵道里程', '鉄道距離', 'Rail km')}</span></div>
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                <button type="button" className="btn btn-sm" disabled={busy} onClick={() => downloadJpg(false)}>
                  <ImageIcon size={14} /> {tr(L, '下載 JPG 圖檔', 'JPGをダウンロード', 'Download JPG')}
                </button>
                <button type="button" className="btn btn-sm" disabled={busy} onClick={downloadPdf}>
                  <FileText size={14} /> {tr(L, '下載 A4 PDF', 'PDFをダウンロード', 'Download PDF')}
                </button>
                <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => shareNative(false)}>
                  <Share2 size={14} /> {tr(L, '分享報告', 'シェア', 'Share')}
                </button>
                <button type="button" className="btn btn-sm" onClick={copyLink}>
                  {copied ? <Check size={14} color="#16a34a" /> : <Copy size={14} />}
                  {tr(L, '複製連結', 'リンクコピー', 'Copy Link')}
                </button>
              </div>
            </>
          )}

          {tab === 'instagram' && (
            <div style={{ textAlign: 'center' }}>
              <div className="exp-ig-preview">
                <div style={{ fontSize: 10, letterSpacing: 1.8, color: '#c4b5fd', fontWeight: 700 }}>JP PULSE · JAPAN CHECK-IN</div>
                <div style={{ fontSize: 18, fontWeight: 800, marginTop: 4 }}>{tr(L, '我的日本旅遊足跡', '私の日本旅行足跡', 'My Japan Footprint')}</div>
                <div className="exp-ig-nums">
                  <div><strong>{totalUniqueVisited}</strong><span>{tr(L, '打卡數', 'スポット', 'Spots')}</span></div>
                  <div><strong>{visitedPrefs}/47</strong><span>{tr(L, '縣市', '都道府県', 'Prefs')}</span></div>
                  <div><strong>{castleVisited}</strong><span>{tr(L, '名城', '名城', 'Castles')}</span></div>
                </div>
                <div style={{ fontSize: 10, color: '#a5b4fc', marginTop: 12 }}>
                  #日脈通 #JPPulse #日本旅遊 #日本100名城
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => downloadJpg(true)}>
                  <Download size={14} /> {tr(L, '下載 1080×1080 IG 分享卡', '1080×1080 IGカードを保存', 'Download 1080×1080 IG Card')}
                </button>
                <button type="button" className="btn btn-sm" disabled={busy} onClick={() => shareNative(true)}>
                  <Share2 size={14} /> {tr(L, '直接分享至社群', 'SNSでシェア', 'Share Directly')}
                </button>
              </div>
            </div>
          )}

          {tab === 'backup' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <p style={{ fontSize: 12, color: '#475569', margin: 0, lineHeight: 1.55 }}>
                {tr(
                  L,
                  '所有打卡紀錄、個人鐵路乘車里程與照片皆私密儲存在您的瀏覽器（localStorage + IndexedDB），不需登入即可使用，且絕不上傳至第三方伺服器。隨時可匯出 JSON 備份並在其他裝置一鍵還原。',
                  'チェックイン記録・鉄道乗車距離・写真はすべてお使いのブラウザ（localStorage + IndexedDB）にローカル保存されます。ログイン不要でプライバシーも安全。いつでもJSON出力・他端末への復元が可能です。',
                  'All check-ins, rail ride logs, and compressed photos are stored privately on your device (localStorage + IndexedDB). Export a full JSON backup anytime to transfer between devices.'
                )}
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={exportJsonBackup}>
                  <FileDown size={14} /> {tr(L, '匯出完整 JSON 備份（含照片）', 'フルJSONバックアップ出力（写真含む）', 'Export Full JSON Backup')}
                </button>
                <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                  <Upload size={14} /> {tr(L, '匯入 JSON 備份檔', 'JSONバックアップから復元', 'Restore from JSON')}
                  <input type="file" accept="application/json" onChange={handleImportFile} style={{ display: 'none' }} />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
