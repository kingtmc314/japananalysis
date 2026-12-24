// Check-in / Edit Visit Dialog — full parity with japan-castle-checkin CheckinDialog
// Enhanced with IndexedDB compressed photo attachment (idb-keyval), canvas-confetti & Sonner toasts.
import { useEffect, useState } from 'react';
import { Calendar, Camera, Plus, Star, Trash2, Users, X } from 'lucide-react';
import confetti from 'canvas-confetti';
import { toast } from 'sonner';
import { normalizeLang, tr } from '../utils/i18n';
import { getHongKongDateKey, CHECKIN_MODULE_BY_KEY } from '../utils/jpCheckinStore';
import { deleteCheckinPhoto, getCheckinPhoto, saveCheckinPhoto } from '../utils/photoDb';

export default function CheckinModal({
  lang,
  open,
  spot,
  existingVisit = null,
  onClose,
  onSave,
}) {
  const L = normalizeLang(lang);
  const isEdit = Boolean(existingVisit);

  const [hasDate, setHasDate] = useState(true);
  const [visitedDate, setVisitedDate] = useState(() => getHongKongDateKey());
  const [rating, setRating] = useState(null);
  const [companions, setCompanions] = useState([]);
  const [compInput, setCompInput] = useState('');
  const [notes, setNotes] = useState('');
  const [photoPreview, setPhotoPreview] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [removedPhoto, setRemovedPhoto] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setHasDate(existingVisit ? Boolean(existingVisit.visitedDate) : true);
    setVisitedDate(existingVisit?.visitedDate || getHongKongDateKey());
    setRating(existingVisit?.rating ?? null);
    setCompanions(Array.isArray(existingVisit?.companions) ? [...existingVisit.companions] : []);
    setCompInput('');
    setNotes(existingVisit?.notes || '');
    setPhotoFile(null);
    setRemovedPhoto(false);
    setPhotoPreview(null);
    if (existingVisit?.photoId) {
      getCheckinPhoto(existingVisit.photoId).then((url) => {
        if (url) setPhotoPreview(url);
      });
    }
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, existingVisit, spot, onClose]);

  if (!open || !spot) return null;

  const modMeta = CHECKIN_MODULE_BY_KEY[spot.module] || { emoji: '📍', zh: '景點', ja: 'スポット', en: 'Spot' };
  const spotTitle =
    L === 'en'
      ? spot.name_en || spot.en || spot.name_zh || spot.zh || ''
      : L === 'ja'
      ? spot.name_ja || spot.ja || spot.name_zh || spot.zh || ''
      : spot.name_zh || spot.zh || spot.name_ja || '';

  const addCompanion = () => {
    const val = compInput.trim();
    if (!val || companions.includes(val)) {
      setCompInput('');
      return;
    }
    setCompanions((p) => [...p, val]);
    setCompInput('');
  };

  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setRemovedPhoto(false);
    const reader = new FileReader();
    reader.onload = () => setPhotoPreview(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      let photoId = existingVisit?.photoId || null;
      if (removedPhoto && photoId) {
        await deleteCheckinPhoto(photoId);
        photoId = null;
      }
      if (photoFile) {
        photoId = `ph_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        await saveCheckinPhoto(photoId, photoFile);
      }

      const payload = {
        spotId: spot.id,
        module: spot.module,
        spotNameZh: spot.name_zh || spot.zh || spotTitle,
        spotNameJa: spot.name_ja || spot.ja || spotTitle,
        spotNameEn: spot.name_en || spot.en || spotTitle,
        prefecture: spot.prefecture || '',
        region: spot.region || '',
        lat: spot.lat,
        lng: spot.lng,
        visitedDate: hasDate ? visitedDate : null,
        companions,
        notes: notes.trim(),
        rating,
        photoId,
        imageUrl: spot.image_url || null,
        canonicalKey: spot.canonicalKey || null,
      };

      const res = onSave?.(payload, existingVisit);
      const synced = res?.syncedCount || 0;

      if (!isEdit) {
        confetti({
          particleCount: 95,
          spread: 72,
          origin: { y: 0.62 },
          colors: ['#f59e0b', '#ef4444', '#8b5cf6', '#10b981', '#3b82f6'],
        });
        toast.success(
          synced > 0
            ? tr(
                L,
                `打卡成功！並自動同步 ${synced} 個關聯模組景點 🎉`,
                `チェックイン完了！関連スポット ${synced} 件も同期しました 🎉`,
                `Checked in! Synced ${synced} related place${synced > 1 ? 's' : ''} 🎉`
              )
            : tr(L, `已完成「${spotTitle}」打卡！🎉`, `「${spotTitle}」にチェックインしました！🎉`, `Checked in to ${spotTitle}! 🎉`)
        );
      } else {
        toast.success(tr(L, '打卡紀錄已更新 ✨', 'チェックイン記録を更新しました ✨', 'Visit record updated ✨'));
      }
      onClose?.();
    } catch (err) {
      toast.error(err?.message || tr(L, '儲存失敗', '保存に失敗しました', 'Failed to save check-in'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="jp-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={tr(L, '日本旅遊打卡', '日本旅行チェックイン', 'Japan Travel Check-in')}>
      <div className="jp-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
        <header className="jp-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <span className="jp-modal-pill">
              {modMeta.emoji} {spot.number ? `No.${spot.number}` : tr(L, modMeta.zh, modMeta.ja, modMeta.en)}
            </span>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {isEdit ? tr(L, '編輯打卡', '記録編集', 'Edit Visit') : tr(L, '打卡紀錄', 'チェックイン', 'Check In')} · {spotTitle}
            </h3>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '4px 6px' }}>
            <X size={15} />
          </button>
        </header>

        <form className="jp-modal-body" onSubmit={handleSubmit}>
          {/* Optional date */}
          <div className="ck-field">
            <label className="ck-check-row">
              <input type="checkbox" checked={hasDate} onChange={(e) => setHasDate(e.target.checked)} />
              <Calendar size={14} color="#4f46e5" />
              <span>{tr(L, '記錄造訪日期（可選）', '訪問日を記録する（任意）', 'Record visit date (optional)')}</span>
            </label>
            {hasDate && (
              <input
                type="date"
                className="ck-input"
                value={visitedDate}
                onChange={(e) => setVisitedDate(e.target.value)}
                style={{ marginTop: 6 }}
              />
            )}
          </div>

          {/* 1-5 Star Rating */}
          <div className="ck-field">
            <div className="ck-label">{tr(L, '推薦評分', 'おすすめ度', 'Rating')}</div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`ck-star-btn ${(rating || 0) >= n ? 'on' : ''}`}
                  onClick={() => setRating((r) => (r === n ? null : n))}
                  aria-label={`${n} stars`}
                >
                  <Star size={18} fill={(rating || 0) >= n ? '#f59e0b' : 'none'} color={(rating || 0) >= n ? '#f59e0b' : '#cbd5e1'} />
                </button>
              ))}
              {rating && (
                <span className="num" style={{ fontSize: 12, fontWeight: 700, color: '#d97706', marginLeft: 4 }}>
                  {rating}.0 / 5
                </span>
              )}
            </div>
          </div>

          {/* Companions */}
          <div className="ck-field">
            <div className="ck-label">
              <Users size={13} /> {tr(L, '同行旅伴', '同行者', 'Companions')}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type="text"
                className="ck-input"
                value={compInput}
                onChange={(e) => setCompInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCompanion();
                  }
                }}
                placeholder={tr(L, '輸入姓名後按 Enter 或 +', '名前を入力して Enter', 'Type name & press Enter')}
              />
              <button type="button" className="btn btn-sm" onClick={addCompanion} style={{ flexShrink: 0 }}>
                <Plus size={14} />
              </button>
            </div>
            {companions.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
                {companions.map((c) => (
                  <span key={c} className="ck-chip">
                    {c}
                    <button
                      type="button"
                      onClick={() => setCompanions((p) => p.filter((x) => x !== c))}
                      aria-label={`Remove ${c}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Photo upload to IndexedDB */}
          <div className="ck-field">
            <div className="ck-label">
              <Camera size={13} /> {tr(L, '附加現場照片（儲存於本機 IndexedDB，顯示於照片牆）', '写真を添付（ローカルIndexedDB保存・フォトウォール表示）', 'Attach Travel Photo (Stored in IndexedDB for Photo Wall)')}
            </div>
            {photoPreview ? (
              <div className="ck-photo-preview-wrap">
                <img src={photoPreview} alt={spotTitle} className="ck-photo-preview" />
                <button
                  type="button"
                  className="ck-photo-remove"
                  onClick={() => {
                    setPhotoPreview(null);
                    setPhotoFile(null);
                    setRemovedPhoto(true);
                  }}
                >
                  <Trash2 size={13} /> {tr(L, '移除照片', '写真を削除', 'Remove')}
                </button>
              </div>
            ) : (
              <label className="ck-photo-drop">
                <Camera size={16} color="#6366f1" />
                <span>{tr(L, '點擊選擇或拍攝旅遊照片（自動壓縮省空間）', 'タップして旅行写真を選択（自動圧縮）', 'Tap to attach a travel photo (auto-compressed)')}</span>
                <input type="file" accept="image/*" onChange={handlePhotoSelect} style={{ display: 'none' }} />
              </label>
            )}
          </div>

          {/* Notes */}
          <div className="ck-field">
            <div className="ck-label">{tr(L, '遊記與心得備註', '旅メモ・感想', 'Travel Notes')}</div>
            <textarea
              className="ck-textarea"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={tr(L, '寫下今日的天氣、美食、交通或心情…', '天気・グルメ・感想などを記録…', 'Record weather, memories, food or tips…')}
            />
          </div>

          {spot.canonicalKey && !isEdit && (
            <div className="ck-sync-hint">
              🔗 {tr(L, '此地標支援跨模組「同一地點自動同步」：打卡一次將同步更新關聯模組。', '同一スポット自動同期対応：関連モジュールも同時にチェックインされます。', 'Canonical Same-Place Sync: related modules for this landmark will sync automatically.')}
            </div>
          )}

          <div className="jp-modal-footer">
            <button type="button" className="btn btn-sm" onClick={onClose}>
              {tr(L, '取消', 'キャンセル', 'Cancel')}
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              {saving
                ? tr(L, '儲存中…', '保存中…', 'Saving…')
                : isEdit
                ? tr(L, '更新紀錄', '更新する', 'Update Visit')
                : tr(L, '🎉 確認打卡', '🎉 チェックイン完了', '🎉 Complete Check-in')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
