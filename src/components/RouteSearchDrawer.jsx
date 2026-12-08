import { useMemo, useState } from 'react';
import { AlertTriangle, Compass, MapPin, Plane, Search, Ship, TrainFront, X } from 'lucide-react';
import { ALL_JP_EXPRESSWAYS } from '../data/expresswaysData';
import { JP_LIMITED_EXPRESS } from '../data/jpExtendedData';
import { ALL_JP_AIRPORTS, JP_FERRIES } from '../data/jpPoisData';
import { ALL_SHINKANSEN_LINES, SHINKANSEN_STATIONS, URBAN_RAIL_LINES } from '../data/shinkansenData';

export default function RouteSearchDrawer({
  lang,
  cityLive,
  allRailwaysData,
  railGeo,
  onSelectShinkansenLine,
  onFocusPoi,
  onFocusRouteLine,
  onOpenJourneyPlanner,
  onClose,
}) {
  const isZh = lang === 'zh';
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('all'); // 'all' | 'all_rail' | 'shinkansen' | 'rail' | 'expressway' | 'ferry' | 'airport'

  const railAlerts = useMemo(() => cityLive?.railAlerts || [], [cityLive?.railAlerts]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = [];

    ALL_SHINKANSEN_LINES.forEach((l) => {
      const hasAlert = railAlerts.some((a) => a.line.includes(l.ja.replace('新幹線', '')));
      out.push({
        id: `shk_${l.code}`,
        mode: 'shinkansen',
        badge: '新幹線',
        color: l.color,
        zh: l.zh,
        en: l.en,
        sub: `${l.routeZh} · ${l.maxSpeedKmh}km/h · ${l.stationIds.length}站`,
        alert: hasAlert,
        raw: l,
      });
    });

    URBAN_RAIL_LINES.forEach((u) => {
      out.push({
        id: `urb_${u.code}`,
        mode: 'rail',
        badge: '都市/機場線',
        color: u.color,
        zh: u.zh,
        en: u.en,
        sub: u.en,
        raw: u,
      });
    });

    JP_LIMITED_EXPRESS.forEach((lx) => {
      out.push({
        id: lx.id,
        mode: 'rail',
        badge: 'JR 特急',
        color: lx.color,
        zh: lx.zh,
        en: lx.en,
        sub: lx.en,
        raw: lx,
      });
    });

    ALL_JP_EXPRESSWAYS.forEach((ex) => {
      out.push({
        id: `exp_${ex.id}`,
        mode: 'expressway',
        badge: ex.routeCode,
        color: '#0d9488',
        zh: ex.zh,
        en: ex.en,
        sub: `${ex.connectsZh} · ${ex.lengthKm}km`,
        raw: ex,
      });
    });

    JP_FERRIES.forEach((f) => {
      out.push({
        id: `fer_${f.id}`,
        mode: 'ferry',
        badge: '渡輪',
        color: '#0284c7',
        zh: f.zh,
        en: f.en,
        sub: `${f.operator} · ${f.duration} · ¥${f.fareJpy.toLocaleString()}`,
        raw: f,
      });
    });

    ALL_JP_AIRPORTS.forEach((ap) => {
      out.push({
        id: `ap_${ap.icao}`,
        mode: 'airport',
        badge: ap.iata,
        color: '#0369a1',
        zh: `${ap.zh} (${ap.iata})`,
        en: `${ap.en} (${ap.iata})`,
        sub: ap.railZh,
        raw: ap,
      });
    });

    if (allRailwaysData?.lines && (mode === 'all_rail' || q)) {
      allRailwaysData.lines.forEach((ln) => {
        out.push({
          id: ln.id,
          mode: 'all_rail',
          badge: ln.o?.replace(/(旅客鉄道|電気鉄道|電鉄|鉄道)$/, '') || ln.c,
          color: ln.col || '#15803d',
          zh: ln.n,
          en: `${ln.n} (${ln.o})`,
          sub: `${ln.o} · ${ln.st}站 · ${ln.km}km`,
          raw: ln,
        });
      });
    }

    return out.filter((it) => {
      if (mode !== 'all' && it.mode !== mode) return false;
      if (!q) return true;
      return `${it.zh} ${it.en} ${it.sub} ${it.badge}`.toLowerCase().includes(q);
    });
  }, [query, mode, railAlerts, allRailwaysData]);

  const handleSelectItem = (it) => {
    if (it.mode === 'shinkansen') {
      onSelectShinkansenLine?.(it.raw.code);
      const midSt = SHINKANSEN_STATIONS[it.raw.stationIds[Math.floor(it.raw.stationIds.length / 2)]];
      const segs = railGeo?.shinkansen?.[it.raw.code]?.segments;
      const fallback = it.raw.stationIds.map((id) => [SHINKANSEN_STATIONS[id]?.lat, SHINKANSEN_STATIONS[id]?.lng]).filter((c) => c[0]);
      if (midSt || segs) {
        onFocusRouteLine?.({ segments: segs, coords: fallback, color: it.raw.color, zoom: 7, lineName: it.raw.zh, lineObj: it.raw });
      }
    } else if (it.mode === 'rail') {
      const segs = railGeo?.urban?.[it.raw.code]?.segments || railGeo?.limited_express?.[it.raw.id]?.segments;
      onFocusRouteLine?.({
        segments: segs,
        coords: it.raw.coords,
        color: it.raw.color,
        zoom: 8,
        layerKey: it.id.startsWith('urb_') ? 'urban_rail' : 'limited_express',
        lineName: it.raw.zh,
        lineObj: it.raw,
      });
    } else if (it.mode === 'all_rail') {
      onFocusRouteLine?.({ segments: it.raw.s, color: it.raw.col, layerKey: 'all_railways', lineName: it.raw.n, lineObj: it.raw });
    } else if (it.mode === 'expressway') {
      onFocusPoi?.({ ...it.raw, category: 'expressways' }, 'expressways');
    } else if (it.mode === 'ferry') {
      const mid = it.raw.coords[Math.floor(it.raw.coords.length / 2)];
      onFocusPoi?.({ ...it.raw, category: 'ferries', lat: mid[0], lng: mid[1] }, 'ferries');
    } else if (it.mode === 'airport') {
      onFocusPoi?.({ ...it.raw, category: 'airports' }, 'airports');
    }
  };

  return (
    <aside className="inspector" aria-label="Japan All-Mode Route Search">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#0b5cab', fontWeight: 700 }}>
            <Search size={13} />
            {isZh ? '全日本交通路線總搜尋 (全鐵路/新幹線/高速/渡輪/空港)' : 'Search All Japan Transit Corridors'}
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
            <X size={14} />
          </button>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16 }}>
          {isZh
            ? `🔍 ${allRailwaysData?.lines?.length ? `全日本 ${allRailwaysData.lines.length + 127} 條` : '全日本'}鐵路・高速・海空幹線檢索`
            : `🔍 Japan ${allRailwaysData?.lines?.length ? `${allRailwaysData.lines.length + 127} ` : ''}Rail & Corridor Search`}
        </h2>

        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          <div className="search-wrap" style={{ flex: 1 }}>
            <Search size={13} className="search-icon" />
            <input
              type="text"
              className="search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isZh ? '搜尋山手線、小田急、銀座線、東名高速、羽田…' : 'Search Yamanote, Odakyu, Ginza, E1, HND…'}
            />
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onOpenJourneyPlanner}>
            <Compass size={12} /> {isZh ? '算車程' : 'Plan'}
          </button>
        </div>

        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 7 }}>
          {[
            { id: 'all', zh: '全部', en: 'All' },
            { id: 'all_rail', zh: `全部鐵路(${allRailwaysData?.lines?.length || '全線'})`, en: `All Rail (${allRailwaysData?.lines?.length || 'All'})` },
            { id: 'shinkansen', zh: '新幹線(10)', en: 'Shinkansen' },
            { id: 'rail', zh: '特急/環線(15)', en: 'Express/Metro' },
            { id: 'expressway', zh: '高速/橋隧(55)', en: 'Expressways' },
            { id: 'ferry', zh: '渡輪(12)', en: 'Ferries' },
            { id: 'airport', zh: '空港(45)', en: 'Airports' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              className={`pill-btn ${mode === m.id ? 'active' : ''}`}
              onClick={() => setMode(m.id)}
              style={{ fontSize: 10.3, padding: '2px 7px' }}
            >
              {isZh ? m.zh : m.en}
            </button>
          ))}
        </div>
        {items.length > 80 && (
          <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 6 }}>
            {isZh ? `符合 ${items.length} 條路線，顯示前 80 條（可輸入關鍵字縮小範圍）` : `${items.length} matches, showing first 80`}
          </div>
        )}
      </div>

      <div className="inspector-body">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {items.slice(0, 80).map((it) => (
            <div key={it.id} className="stat-card" style={{ padding: '8px 10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span style={{ background: it.color, color: '#fff', fontSize: 10, fontWeight: 800, padding: '1px 6px', borderRadius: 4 }}>
                  {it.badge}
                </span>
                {it.alert && (
                  <span style={{ background: '#fef2f2', color: '#dc2626', fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 999 }}>
                    <AlertTriangle size={10} style={{ verticalAlign: 'middle' }} /> Yahoo延誤注意
                  </span>
                )}
              </div>
              <div style={{ fontSize: 12.8, fontWeight: 700, color: '#0f172a', marginTop: 4 }}>
                {isZh ? it.zh : it.en}
              </div>
              <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>{it.sub}</div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 5 }}>
                <button type="button" className="btn btn-sm" style={{ padding: '2px 7px', fontSize: 10.5 }} onClick={() => handleSelectItem(it)}>
                  {it.mode === 'ferry' ? <Ship size={10} /> : it.mode === 'airport' ? <Plane size={10} /> : it.mode === 'shinkansen' || it.mode === 'rail' || it.mode === 'all_rail' ? <TrainFront size={10} /> : <MapPin size={10} />}
                  <span>{isZh ? '地圖顯示' : 'Show on Map'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
