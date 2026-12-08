import { useMemo, useState } from 'react';
import { ArrowLeftRight, Car, Compass, Plane, TrainFront, X } from 'lucide-react';
import { JP_MAJOR_CITIES } from '../data/jpData';
import { SHINKANSEN_STATION_LIST } from '../data/shinkansenData';
import { planJapanJourney } from '../utils/jpJourneyPlanner';
import { formatJpy } from '../utils/metrics';

export default function JourneyPlannerDrawer({
  lang,
  initialOrigin,
  onSelectRouteOverlay,
  onClose,
}) {
  const isZh = lang === 'zh';

  const places = useMemo(() => {
    const map = new Map();
    JP_MAJOR_CITIES.forEach((c) => {
      map.set(c.id, { id: c.id, zh: c.zh, en: c.en, lat: c.lat, lng: c.lng });
    });
    SHINKANSEN_STATION_LIST.filter((s) => s.major).forEach((s) => {
      const k = `st_${s.id}`;
      if (!map.has(k)) {
        map.set(k, { id: k, zh: `${s.zh}站 (新幹線)`, en: `${s.en} Stn`, lat: s.lat, lng: s.lng });
      }
    });
    return [...map.values()];
  }, []);

  const [originId, setOriginId] = useState(initialOrigin?.id ? (places.some((p) => p.id === initialOrigin.id) ? initialOrigin.id : 'tokyo_st') : 'tokyo_st');
  const [destId, setDestId] = useState('osaka_umeda');

  const origin = useMemo(() => places.find((p) => p.id === originId) || places[0], [places, originId]);
  const dest = useMemo(() => places.find((p) => p.id === destId) || places[5], [places, destId]);

  const options = useMemo(() => planJapanJourney(origin, dest), [origin, dest]);

  const swap = () => {
    setOriginId(destId);
    setDestId(originId);
  };

  return (
    <aside className="inspector" aria-label="Japan Multimodal Journey & Fare Planner">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#0b5cab', fontWeight: 700 }}>
            <Compass size={13} />
            {isZh ? '全日本交通路線與車資估算' : 'Japan Multimodal Route & Fare Planner'}
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
            <X size={14} />
          </button>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16 }}>
          {isZh ? '🚄 新幹線 / 國內航班 / 高速車程計算' : '🚄 Shinkansen · Air · Drive Planner'}
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
          <select className="slot-select" value={originId} onChange={(e) => setOriginId(e.target.value)}>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {isZh ? `出發：${p.zh}` : `From: ${p.en}`}
              </option>
            ))}
          </select>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <select className="slot-select" value={destId} onChange={(e) => setDestId(e.target.value)} style={{ flex: 1 }}>
              {places.map((p) => (
                <option key={p.id} value={p.id}>
                  {isZh ? `目的：${p.zh}` : `To: ${p.en}`}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn-sm" onClick={swap} title="Swap Origin & Destination">
              <ArrowLeftRight size={13} />
            </button>
          </div>
        </div>
      </div>

      <div className="inspector-body">
        {originId === destId ? (
          <div className="stat-card" style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
            {isZh ? '請選擇不同的出發地與目的地' : 'Select different origin and destination'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {options.map((opt) => {
              const Icon = opt.mode === 'rail' ? TrainFront : opt.mode === 'flight' ? Plane : Car;
              const hrs = Math.floor(opt.totalMins / 60);
              const mins = opt.totalMins % 60;
              const durLabel = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
              return (
                <div key={opt.id} className="stat-card" style={{ padding: 10, borderColor: `${opt.color}40` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        background: `${opt.color}18`,
                        color: opt.color,
                        fontSize: 10.5,
                        fontWeight: 800,
                        padding: '2px 8px',
                        borderRadius: 999,
                      }}
                    >
                      <Icon size={12} /> {isZh ? opt.badgeZh : opt.badgeEn}
                    </span>
                    <span className="num" style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
                      {durLabel} · {formatJpy(opt.fareJpy)}
                    </span>
                  </div>

                  <div style={{ fontSize: 13, fontWeight: 700, marginTop: 6, color: '#0f172a' }}>
                    {isZh ? opt.titleZh : opt.titleEn}
                  </div>
                  <div style={{ fontSize: 11, color: '#475569', marginTop: 3 }}>
                    {opt.distanceKm} km · {isZh ? opt.noteZh : opt.noteEn}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 7, paddingLeft: 8, borderLeft: `2px solid ${opt.color}` }}>
                    {opt.segments.map((seg, i) => (
                      <div key={i} style={{ fontSize: 11.2, color: '#334155' }}>
                        <strong>{Math.round(seg.mins)}分</strong> · {isZh ? seg.zh : seg.en}
                      </div>
                    ))}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ background: opt.color, borderColor: opt.color }}
                      onClick={() => onSelectRouteOverlay?.(opt)}
                    >
                      {isZh ? '在地圖繪製路線' : 'Show Route on Map'}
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
