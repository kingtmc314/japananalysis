// Personal Japan Rail Ride Recorder (RideRecordDialog parity)
// Wired to ALL 10 Shinkansen lines + ALL 997 OSM railway lines & 9,257 stations in JP Pulse.
import { useEffect, useMemo, useState } from 'react';
import { Calendar, Gauge, Search, TrainFront, X } from 'lucide-react';
import { toast } from 'sonner';
import { ALL_SHINKANSEN_LINES, SHINKANSEN_STATIONS } from '../data/shinkansenData';
import { normalizeLang, pickName, tr } from '../utils/i18n';
import { getHongKongDateKey } from '../utils/jpCheckinStore';
import { getOrderedStationsForLine } from '../utils/jpRailTimetable';
import { haversineKm } from '../utils/metrics';

export default function RideRecordModal({
  lang,
  open,
  initialLine = null, // { lineKey, lineName, color, shinkansenCode, osmLine }
  allRailwaysData,
  allStationsData,
  onEnsureAllRailLoaded,
  onClose,
  onSaveRide,
}) {
  const L = normalizeLang(lang);
  const [lineQuery, setLineQuery] = useState('');
  const [selectedLineKey, setSelectedLineKey] = useState('');
  const [originIdx, setOriginIdx] = useState('');
  const [destIdx, setDestIdx] = useState('');
  const [rodeOn, setRodeOn] = useState(() => getHongKongDateKey());
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    onEnsureAllRailLoaded?.();
    if (initialLine?.lineKey) {
      setSelectedLineKey(initialLine.lineKey);
    } else {
      setSelectedLineKey('SHK:TOKAIDO');
    }
    setLineQuery('');
    setOriginIdx('');
    setDestIdx('');
    setRodeOn(getHongKongDateKey());
    setNotes('');
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, initialLine, onEnsureAllRailLoaded, onClose]);

  const allLineChoices = useMemo(() => {
    const out = ALL_SHINKANSEN_LINES.map((sh) => ({
      lineKey: `SHK:${sh.code}`,
      name: pickName(sh, L),
      nameJa: sh.ja || sh.zh,
      color: sh.color || '#0066cc',
      operator: sh.opZh || 'JR',
      isShk: true,
      shk: sh,
    }));
    const osmLines = allRailwaysData?.lines || [];
    for (const ln of osmLines) {
      if (ln.cat === 'shinkansen') continue;
      out.push({
        lineKey: `OSM:${ln.n}`,
        name: ln.n,
        nameJa: ln.n,
        color: ln.col || '#059669',
        operator: ln.op || '',
        isShk: false,
        osmLine: ln,
      });
    }
    return out;
  }, [allRailwaysData, L]);

  const filteredLines = useMemo(() => {
    const q = lineQuery.trim().toLowerCase();
    if (!q) return allLineChoices.slice(0, 80);
    return allLineChoices
      .filter((x) => `${x.name} ${x.nameJa} ${x.operator}`.toLowerCase().includes(q))
      .slice(0, 80);
  }, [allLineChoices, lineQuery]);

  const activeLine = useMemo(
    () => allLineChoices.find((x) => x.lineKey === selectedLineKey) || allLineChoices[0] || null,
    [allLineChoices, selectedLineKey]
  );

  const orderedStations = useMemo(() => {
    if (!activeLine) return [];
    if (activeLine.isShk && activeLine.shk?.stationIds?.length) {
      return activeLine.shk.stationIds
        .map((sid) => SHINKANSEN_STATIONS[sid])
        .filter(Boolean)
        .map((st, idx) => ({
          idx,
          id: st.id,
          name: pickName(st, L),
          nameJa: st.zh,
          lat: st.lat,
          lng: st.lng,
        }));
    }
    if (activeLine.osmLine && allStationsData) {
      const list = getOrderedStationsForLine(activeLine.osmLine, allStationsData);
      return list.map((st, idx) => ({
        idx,
        id: st.id || `${activeLine.lineKey}_${idx}`,
        name: L === 'en' ? st.nameEn || st.name : st.name,
        nameJa: st.name,
        lat: st.lat,
        lng: st.lng,
      }));
    }
    return [];
  }, [activeLine, allStationsData, L]);

  const estimatedDistanceKm = useMemo(() => {
    const a = Number(originIdx);
    const b = Number(destIdx);
    if (originIdx === '' || destIdx === '' || !Number.isFinite(a) || !Number.isFinite(b) || a === b) return null;
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    if (!orderedStations[lo] || !orderedStations[hi]) return null;
    let sum = 0;
    for (let i = lo; i < hi; i++) {
      const s1 = orderedStations[i];
      const s2 = orderedStations[i + 1];
      if (s1 && s2 && Number.isFinite(s1.lat) && Number.isFinite(s2.lat)) {
        // Apply 1.12x track curvature factor between consecutive stops for realistic rail distance
        sum += haversineKm([s1.lat, s1.lng], [s2.lat, s2.lng]) * 1.12;
      }
    }
    return Math.max(0.5, Number(sum.toFixed(1)));
  }, [originIdx, destIdx, orderedStations]);

  if (!open) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!activeLine || originIdx === '' || destIdx === '' || originIdx === destIdx || estimatedDistanceKm == null) {
      toast.error(tr(L, '請選擇不同的上車站與下車站', '異なる乗車駅・降車駅を選択してください', 'Please choose different origin & destination stations'));
      return;
    }
    const oSt = orderedStations[Number(originIdx)];
    const dSt = orderedStations[Number(destIdx)];
    onSaveRide?.({
      id: `ride_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      lineKey: activeLine.lineKey,
      lineName: activeLine.name,
      lineColor: activeLine.color,
      operator: activeLine.operator,
      originName: oSt.name,
      destinationName: dSt.name,
      stopsCount: Math.abs(Number(destIdx) - Number(originIdx)),
      distanceKm: estimatedDistanceKm,
      rodeOn: rodeOn || null,
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    });
    toast.success(
      tr(
        L,
        `已記錄乘車足跡：${oSt.name} → ${dSt.name}（${estimatedDistanceKm} km）🚄`,
        `乗車記録を保存：${oSt.name} → ${dSt.name}（${estimatedDistanceKm} km）🚄`,
        `Ride saved: ${oSt.name} → ${dSt.name} (${estimatedDistanceKm} km) 🚄`
      )
    );
    onClose?.();
  };

  return (
    <div className="jp-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={tr(L, '記錄鐵路乘車里程', '乗車記録を追加', 'Record Rail Ride')}>
      <div className="jp-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
        <header className="jp-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <TrainFront size={16} color="#4f46e5" />
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>
              {tr(L, '記錄鐵路乘車路線與里程', '鉄道乗車記録・距離ログ', 'Record Japan Rail Ride')}
            </h3>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '4px 6px' }}>
            <X size={15} />
          </button>
        </header>

        <form className="jp-modal-body" onSubmit={handleSubmit}>
          {/* Search & pick railway line */}
          <div className="ck-field">
            <div className="ck-label">
              <Search size={13} /> {tr(L, '選擇鐵道路線（支援全部 10 新幹線＋997 全國路線）', '鉄道路線を選択（新幹線10＋全国997路線対応）', 'Select Railway Line (10 Shinkansen + 997 Lines)')}
            </div>
            <input
              type="text"
              className="ck-input"
              value={lineQuery}
              onChange={(e) => setLineQuery(e.target.value)}
              placeholder={tr(L, '搜尋路線名（如 東海道新幹線、山手線、江ノ電…）', '路線名で検索（例：東海道新幹線・山手線…）', 'Filter line name (e.g. Tokaido, Yamanote...)')}
              style={{ marginBottom: 6 }}
            />
            <select
              className="ck-input"
              value={selectedLineKey}
              onChange={(e) => {
                setSelectedLineKey(e.target.value);
                setOriginIdx('');
                setDestIdx('');
              }}
            >
              {filteredLines.map((ln) => (
                <option key={ln.lineKey} value={ln.lineKey}>
                  {ln.isShk ? '🚄 ' : '🚃 '}
                  {ln.name} {ln.operator ? `(${ln.operator})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Origin & Destination */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div className="ck-field">
              <div className="ck-label">{tr(L, '上車站', '乗車駅', 'Origin Station')}</div>
              <select className="ck-input" value={originIdx} onChange={(e) => setOriginIdx(e.target.value)}>
                <option value="">{tr(L, '請選擇…', '選択…', 'Select…')}</option>
                {orderedStations.map((st) => (
                  <option key={st.idx} value={st.idx}>
                    {st.idx + 1}. {st.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="ck-field">
              <div className="ck-label">{tr(L, '下車站', '降車駅', 'Destination')}</div>
              <select className="ck-input" value={destIdx} onChange={(e) => setDestIdx(e.target.value)}>
                <option value="">{tr(L, '請選擇…', '選択…', 'Select…')}</option>
                {orderedStations.map((st) => (
                  <option key={st.idx} value={st.idx}>
                    {st.idx + 1}. {st.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {estimatedDistanceKm != null && (
            <div className="ck-distance-banner">
              <Gauge size={18} color="#4f46e5" />
              <div>
                <div style={{ fontSize: 11, color: '#4338ca' }}>
                  {tr(L, '推算路線里程（含區間軌道曲率）', '推定乗車距離（駅間曲線補正）', 'Estimated Route Distance')}
                </div>
                <div className="num" style={{ fontSize: 20, fontWeight: 800, color: '#312e81' }}>
                  {estimatedDistanceKm.toFixed(1)} km{' '}
                  <span style={{ fontSize: 12, fontWeight: 600 }}>
                    ({Math.abs(Number(destIdx) - Number(originIdx))} {tr(L, '區間', '区間', 'stops')})
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="ck-field">
            <div className="ck-label">
              <Calendar size={13} /> {tr(L, '乘搭日期（可選）', '乗車日（任意）', 'Ride Date (optional)')}
            </div>
            <input type="date" className="ck-input" value={rodeOn} onChange={(e) => setRodeOn(e.target.value)} />
          </div>

          <div className="ck-field">
            <div className="ck-label">{tr(L, '備註（車型／座位／風景）', 'メモ（車両・車窓など）', 'Notes (train type / scenery)')}</div>
            <textarea
              className="ck-textarea"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={tr(L, '例如：N700S 綠色車廂・右側看富士山', '例：N700S E席から富士山が見えた', 'e.g. N700S Seat E view of Mt. Fuji')}
            />
          </div>

          <div className="jp-modal-footer">
            <button type="button" className="btn btn-sm" onClick={onClose}>
              {tr(L, '取消', 'キャンセル', 'Cancel')}
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={estimatedDistanceKm == null}>
              🚄 {tr(L, '儲存乘車紀錄', '乗車記録を保存', 'Save Ride')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
