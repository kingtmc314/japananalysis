import { useMemo, useState } from 'react';
import { AlertTriangle, Bus, Compass, MapPin, Plane, Search, Ship, TrainFront, X } from 'lucide-react';
import { ALL_JP_EXPRESSWAYS } from '../data/expresswaysData';
import { JP_LIMITED_EXPRESS } from '../data/jpExtendedData';
import { ALL_JP_AIRPORTS, JP_FERRIES } from '../data/jpPoisData';
import {
  JP_CITY_WATER_TRANSIT,
  JP_DOMESTIC_FLIGHTS,
  JP_HIGHWAY_BUSES,
  buildGeodesicArc,
} from '../data/jpTransitModesData';
import { ALL_SHINKANSEN_LINES, SHINKANSEN_STATIONS, URBAN_RAIL_LINES } from '../data/shinkansenData';
import { getContrastTextColor, resolveOfficialLineColor } from '../utils/jpRailTimetable';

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
  const [mode, setMode] = useState('all'); // 'all' | 'all_rail' | 'lrt_tram' | 'mono_other' | 'cable_ropeway' | 'shinkansen' | 'rail' | 'bus_air_sea' | 'expressway' | 'airport'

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

    JP_HIGHWAY_BUSES.forEach((b) => {
      out.push({
        id: `hbus_${b.id}`,
        mode: 'bus_air_sea',
        subMode: 'highway_buses',
        badge: '高速巴士',
        color: b.color || '#ea580c',
        zh: b.zh,
        en: b.en,
        sub: `${b.operator} · ${b.durationMin ? `${b.durationMin}分` : ''} · ¥${(b.fareJpy || 0).toLocaleString()}`,
        raw: b,
      });
    });

    JP_DOMESTIC_FLIGHTS.forEach((f) => {
      out.push({
        id: `flt_${f.id}`,
        mode: 'bus_air_sea',
        subMode: 'domestic_flights',
        badge: `${f.fromIata}→${f.toIata}`,
        color: f.color || '#0284c7',
        zh: f.zh,
        en: f.en,
        sub: `${f.airlines} · 每日${f.dailyFlights}班 · ¥${(f.fareJpy || 0).toLocaleString()}`,
        raw: f,
      });
    });

    JP_CITY_WATER_TRANSIT.forEach((w) => {
      out.push({
        id: `cw_${w.id}`,
        mode: 'bus_air_sea',
        subMode: 'city_water_transit',
        badge: w.subMode === 'water_bus' ? '水上巴士' : '觀光巴士',
        color: w.color || '#0d9488',
        zh: w.zh,
        en: w.en,
        sub: `${w.operator} · ${w.durationMin ? `${w.durationMin}分` : ''} · ¥${(w.fareJpy || 0).toLocaleString()}`,
        raw: w,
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
        mode: 'bus_air_sea',
        subMode: 'ferries',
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

    const isSpecialPill = mode === 'lrt_tram' || mode === 'mono_other' || mode === 'cable_ropeway';
    if (allRailwaysData?.lines && (mode === 'all_rail' || isSpecialPill || q)) {
      allRailwaysData.lines.forEach((ln) => {
        const railMode =
          ln.c === 'lrt_tram' || ln.c === 'tram_mono'
            ? 'lrt_tram'
            : ln.c === 'mono_other'
            ? 'mono_other'
            : ln.c === 'cable_ropeway'
            ? 'cable_ropeway'
            : 'all_rail';
        out.push({
          id: ln.id,
          mode: 'all_rail',
          railSubCat: railMode,
          badge: ln.o?.replace(/(旅客鉄道|電気鉄道|電鉄|鉄道)$/, '') || ln.c,
          color: resolveOfficialLineColor(ln.n, ln.col, ln.c),
          zh: ln.n,
          en: `${ln.n} (${ln.o})`,
          sub: `${ln.o} · ${ln.st}站 · ${ln.km}km`,
          alias: ln.alias || '',
          raw: ln,
        });
      });
    }

    return out.filter((it) => {
      if (mode === 'lrt_tram' || mode === 'mono_other' || mode === 'cable_ropeway') {
        if (it.railSubCat !== mode) return false;
      } else if (mode !== 'all' && it.mode !== mode) {
        return false;
      }
      if (!q) return true;
      return `${it.zh} ${it.en} ${it.sub} ${it.badge} ${it.alias || ''}`.toLowerCase().includes(q);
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
      const layerKey =
        it.raw.c === 'lrt_tram' || it.raw.c === 'tram_mono'
          ? 'lrt_tram'
          : it.raw.c === 'mono_other'
          ? 'monorail_agt'
          : it.raw.c === 'cable_ropeway'
          ? 'cable_lrt_other'
          : 'all_railways';
      onFocusRouteLine?.({ segments: it.raw.s, color: it.color, layerKey, lineName: it.raw.n, lineObj: it.raw });
    } else if (it.mode === 'expressway') {
      onFocusPoi?.({ ...it.raw, category: 'expressways' }, 'expressways');
    } else if (it.mode === 'bus_air_sea') {
      if (it.subMode === 'domestic_flights') {
        const arc = buildGeodesicArc(it.raw.fromCoords, it.raw.toCoords, 24);
        const mid = arc[Math.floor(arc.length / 2)] || it.raw.fromCoords;
        onFocusPoi?.(
          { ...it.raw, category: 'domestic_flights', lat: mid[0], lng: mid[1], track: arc },
          'domestic_flights'
        );
      } else {
        const coords = it.raw.coords || [];
        const mid = coords[Math.floor(coords.length / 2)] || [35.68, 139.77];
        onFocusPoi?.({ ...it.raw, category: it.subMode, lat: mid[0], lng: mid[1] }, it.subMode);
      }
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
            {isZh ? '全日本交通路線總搜尋 (全鐵路/輕軌/單軌/巴士/渡輪/空港)' : 'Search All Japan Transit Corridors'}
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
            <X size={14} />
          </button>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16 }}>
          {isZh
            ? `🔍 ${allRailwaysData?.lines?.length ? `全日本 ${allRailwaysData.lines.length + 173} 條` : '全日本'}鐵路・輕軌・海陸空檢索`
            : `🔍 Japan ${allRailwaysData?.lines?.length ? `${allRailwaysData.lines.length + 173} ` : ''}Rail & Corridor Search`}
        </h2>

        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          <div className="search-wrap" style={{ flex: 1 }}>
            <Search size={13} className="search-icon" />
            <input
              type="text"
              className="search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isZh ? '搜尋山手線、札幌市電、リニモ、江ノ電、嵐電、東名高速…' : 'Search Yamanote, Linimo, Enoden, E1, HND…'}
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
            { id: 'lrt_tram', zh: '🚊 輕軌/市電', en: 'LRT/Tram' },
            { id: 'mono_other', zh: '🚝 單軌/AGT', en: 'Monorail/AGT' },
            { id: 'cable_ropeway', zh: '🚡 纜車', en: 'Cableway' },
            { id: 'shinkansen', zh: '新幹線(10)', en: 'Shinkansen' },
            { id: 'rail', zh: '特急/環線(15)', en: 'Express/Metro' },
            { id: 'bus_air_sea', zh: '🚌 巴士/船/機', en: 'Bus/Sea/Air' },
            { id: 'expressway', zh: '高速/橋隧(55)', en: 'Expressways' },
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
                <span
                  style={{
                    background: it.color,
                    color: getContrastTextColor(it.color),
                    fontSize: 10,
                    fontWeight: 800,
                    padding: '1px 6px',
                    borderRadius: 4,
                  }}
                >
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
                  {it.subMode === 'ferries' ? (
                    <Ship size={10} />
                  ) : it.mode === 'airport' || it.subMode === 'domestic_flights' ? (
                    <Plane size={10} />
                  ) : it.mode === 'bus_air_sea' ? (
                    <Bus size={10} />
                  ) : it.mode === 'shinkansen' || it.mode === 'rail' || it.mode === 'all_rail' ? (
                    <TrainFront size={10} />
                  ) : (
                    <MapPin size={10} />
                  )}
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
