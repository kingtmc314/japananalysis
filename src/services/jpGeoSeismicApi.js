// Official Japan Geology, Active Faults, Surface Ground Amplification & Future Quake Probability Service
// Live APIs (All direct CORS-enabled):
//   1. AIST / GSJ Seamless Digital Geological Map V2 1.3.1 (tiles & point legend.json)
//   2. NIED J-SHIS Y2024 Probabilistic Seismic Hazard (WMS 1.3.0 & 250m meshinfo + fltsearch)
//   3. NIED J-SHIS V4 Surface Ground Amplification (WMS 1.3.0 & 250m ARV/AVS30 meshinfo)
//   4. GSI Active Fault Map in Urban Areas (afm XYZ tiles)

import { normalizeLang, pickName, tr } from '../utils/i18n';

const JSHIS_BASE = 'https://www.j-shis.bosai.go.jp/map';
const GSJ_V2_BASE = 'https://gbank.gsj.jp/seamless/v2/api/1.3.1';

export const GSJ_GEOLOGY_MODES = {
  glf: {
    id: 'glf',
    zh: '詳細地質・斷層 (GLF)',
    ja: '詳細地質・断層 (GLF)',
    en: 'Detailed Geology & Faults',
  },
  level2: {
    id: 'level2',
    zh: '簡化地層年代 (14分類)',
    ja: '簡易地質区分 (14分類)',
    en: 'Simplified Eras (14-Class)',
  },
  g: {
    id: 'g',
    zh: '純地質岩層底圖 (G)',
    ja: '地質図のみ (G)',
    en: 'Rock Units Only (G)',
  },
};

export function GSJ_TILE_URL(mode = 'glf') {
  if (mode === 'level2') return `${GSJ_V2_BASE}/tiles/{z}/{y}/{x}.png?layer=glf&type=level2`;
  if (mode === 'g') return `${GSJ_V2_BASE}/tiles/{z}/{y}/{x}.png?layer=g`;
  return `${GSJ_V2_BASE}/tiles/{z}/{y}/{x}.png?layer=glf`;
}

export const JSHIS_PROB_MODES = {
  t30_6l: {
    id: 't30_6l',
    layer: 'P-Y2024-MAP-AVR-TTL_MTTL-T30_I55_PS',
    zh: '30年 震度6弱以上 (全地震)',
    ja: '30年 震度6弱以上 (全地震)',
    en: '30-Yr Shindo 6-Lower+ (All)',
  },
  t30_5u: {
    id: 't30_5u',
    layer: 'P-Y2024-MAP-AVR-TTL_MTTL-T30_I50_PS',
    zh: '30年 震度5強以上 (全地震)',
    ja: '30年 震度5強以上 (全地震)',
    en: '30-Yr Shindo 5-Upper+ (All)',
  },
  t30_6u: {
    id: 't30_6u',
    layer: 'P-Y2024-MAP-AVR-TTL_MTTL-T30_I60_PS',
    zh: '30年 震度6強以上 (全地震)',
    ja: '30年 震度6強以上 (全地震)',
    en: '30-Yr Shindo 6-Upper+ (All)',
  },
  lnd_6l: {
    id: 'lnd_6l',
    layer: 'P-Y2024-MAP-AVR-LND_MTTL-T30_I55_PS',
    zh: '30年 震度6弱+ (活斷層淺震)',
    ja: '30年 震度6弱以上 (活断層など)',
    en: '30-Yr Shindo 6-Lower+ (Active Faults)',
  },
  ppe_6l: {
    id: 'ppe_6l',
    layer: 'P-Y2024-MAP-AVR-PPE_MTTL-T30_I55_PS',
    zh: '30年 震度6弱+ (海溝型地震)',
    ja: '30年 震度6弱以上 (海溝型地震)',
    en: '30-Yr Shindo 6-Lower+ (Subduction)',
  },
};

export const JSHIS_GROUND_MODES = {
  arv: {
    id: 'arv',
    layer: 'Z-V4-JAPAN-AMP-VS400_M250-IDARV2',
    zh: '表層地盤增幅率 (ARV)',
    ja: '表層地盤増幅率 (ARV)',
    en: 'Ground Amplification (ARV)',
  },
  jcode: {
    id: 'jcode',
    layer: 'Z-V4-JAPAN-AMP-VS400_M250-JCODE',
    zh: '微地形地盤分類 (沖積/台地)',
    ja: '微地形区分 (地盤分類)',
    en: 'Microtopography Ground Class',
  },
};

export function getFaultRankMeta(rank, lang = 'zh') {
  const L = normalizeLang(lang);
  if (rank === 'S') {
    return {
      rank: 'S',
      label: tr(L, 'S 級 (高 · >=3%)', 'Sランク (高い · 3%以上)', 'Rank S (High >=3%)'),
      shortLabel: tr(L, 'S級 3%+', 'Sランク', 'Rank S'),
      color: '#dc2626',
      bg: '#fef2f2',
      border: '#fecaca',
    };
  }
  if (rank === 'A') {
    return {
      rank: 'A',
      label: tr(L, 'A 級 (稍高 · 0.1–3%)', 'Aランク (やや高い · 0.1〜3%)', 'Rank A (Mod 0.1–3%)'),
      shortLabel: tr(L, 'A級 0.1–3%', 'Aランク', 'Rank A'),
      color: '#ea580c',
      bg: '#fff7ed',
      border: '#fed7aa',
    };
  }
  if (rank === 'Z') {
    return {
      rank: 'Z',
      label: tr(L, 'Z 級 (<0.1% · 仍具活動風險)', 'Zランク (0.1%未満)', 'Rank Z (<0.1%)'),
      shortLabel: tr(L, 'Z級 <0.1%', 'Zランク', 'Rank Z'),
      color: '#d97706',
      bg: '#fffbeb',
      border: '#fde68a',
    };
  }
  return {
    rank: 'X',
    label: tr(L, 'X 級 (不明 · 無法排除隨時活動)', 'Xランク (不明 · 直ちの発生否定不可)', 'Rank X (Unknown)'),
    shortLabel: tr(L, 'X級 不明', 'Xランク', 'Rank X'),
    color: '#7c3aed',
    bg: '#f5f3ff',
    border: '#ddd6fe',
  };
}

export function getProbColor(pct) {
  if (pct == null || Number.isNaN(Number(pct))) return '#64748b';
  const v = Number(pct);
  if (v >= 26) return '#b91c1c';
  if (v >= 6) return '#dc2626';
  if (v >= 3) return '#ea580c';
  if (v >= 0.1) return '#d97706';
  return '#0d9488';
}

export function getArvMeta(arv, lang = 'zh') {
  const L = normalizeLang(lang);
  const v = Number(arv);
  if (!Number.isFinite(v) || v <= 0) {
    return { level: 'unknown', label: tr(L, '無陸上地盤數據', '陸域データなし', 'No Land Data'), color: '#64748b', bg: '#f1f5f9' };
  }
  if (v >= 1.8) {
    return { level: 'very_high', label: tr(L, '極軟弱 (高度震動增幅)', '極めて揺れやすい軟弱地盤', 'Very Soft (High Amp)'), color: '#dc2626', bg: '#fef2f2' };
  }
  if (v >= 1.4) {
    return { level: 'high', label: tr(L, '較軟弱沖積土 (中高度增幅)', '比較的揺れやすい地盤', 'Soft Alluvial (Mod-High Amp)'), color: '#ea580c', bg: '#fff7ed' };
  }
  if (v >= 1.0) {
    return { level: 'moderate', label: tr(L, '標準台地・丘陵地盤', '標準的な台地・丘陵地盤', 'Standard Terrace/Loam'), color: '#d97706', bg: '#fffbeb' };
  }
  return { level: 'firm', label: tr(L, '堅實岩盤・低震動增幅', '揺れにくい硬質地盤・岩盤', 'Firm Rock (Low Amp)'), color: '#15803d', bg: '#f0fdf4' };
}

export function formatFaultProb(val, lang = 'zh') {
  const L = normalizeLang(lang);
  if (val == null || Number.isNaN(Number(val))) {
    return tr(L, '不明 / 無法推定', '不明', 'Unknown');
  }
  const v = Number(val);
  if (v <= 0) return tr(L, '幾乎 0%', 'ほぼ 0%', '~0%');
  if (v < 0.01) return '< 0.01%';
  if (v < 1) return `${v.toFixed(2)}%`;
  if (v < 10) return `${v.toFixed(1)}%`;
  return `${v.toFixed(1)}%`;
}

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function fetchJsonAbort(url, timeoutMs = 7000, retries = 1) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 350));
      }
    } finally {
      clearTimeout(tid);
    }
  }
  throw lastErr;
}

const PROBE_CACHE = new Map();
const PROBE_CACHE_MAX = 80;

function toNum(v) {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function fetchPointGeoSeismic(lat, lng, lang = 'zh') {
  const L = normalizeLang(lang);
  const latStr = Number(lat).toFixed(5);
  const lngStr = Number(lng).toFixed(5);
  const cacheKey = `${latStr},${lngStr},${L}`;
  if (PROBE_CACHE.has(cacheKey)) {
    return PROBE_CACHE.get(cacheKey);
  }

  const gsjUrl = `${GSJ_V2_BASE}/legend.json?point=${latStr},${lngStr}`;
  const pshmUrl = `${JSHIS_BASE}/api/pshm/Y2024/AVR/TTL_MTTL/meshinfo.geojson?position=${lngStr},${latStr}&epsg=4326`;
  const sstrctUrl = `${JSHIS_BASE}/api/sstrct/V4/meshinfo.geojson?position=${lngStr},${latStr}&epsg=4326`;
  const fltUrl = `${JSHIS_BASE}/api/fltsearch?position=${lngStr},${latStr}&epsg=4326&mode=C&version=Y2024&case=AVR&period=P_T30&ijma=55&format=json&lang=${L === 'en' ? 'en' : 'ja'}`;

  const [gsjRes, pshmRes, sstrctRes, fltRes] = await Promise.allSettled([
    fetchJsonAbort(gsjUrl, 8000),
    fetchJsonAbort(pshmUrl, 8000),
    fetchJsonAbort(sstrctUrl, 8000),
    fetchJsonAbort(fltUrl, 8000),
  ]);

  const gsj = gsjRes.status === 'fulfilled' && gsjRes.value && typeof gsjRes.value === 'object' ? gsjRes.value : {};
  const pProps = pshmRes.status === 'fulfilled' ? pshmRes.value?.features?.[0]?.properties || null : null;
  const sProps = sstrctRes.status === 'fulfilled' ? sstrctRes.value?.features?.[0]?.properties || null : null;
  const fltRaw = fltRes.status === 'fulfilled' ? fltRes.value?.Fault || [] : [];

  const pct = (key) => {
    const x = toNum(pProps?.[key]);
    return x != null ? Math.round(x * 1000) / 10 : null;
  };

  const geology =
    gsj.lithology_ja || gsj.formationAge_ja || gsj.group_ja
      ? {
          symbol: gsj.symbol || '',
          ageJa: gsj.formationAge_ja || '',
          ageEn: gsj.formationAge_en || '',
          groupJa: gsj.group_ja || '',
          groupEn: gsj.group_en || '',
          lithologyJa: gsj.lithology_ja || '',
          lithologyEn: gsj.lithology_en || '',
          hex: gsj.value || '',
        }
      : null;

  const ground = sProps
    ? {
        meshcode: sProps.meshcode || '',
        arv: toNum(sProps.ARV),
        avs30: toNum(sProps.AVS),
        jname: sProps.JNAME || '',
        jcode: sProps.JCODE || '',
      }
    : null;

  const prob = pProps
    ? {
        meshcode: pProps.meshcode || '',
        p30_5l: pct('T30_I45_PS'),
        p30_5u: pct('T30_I50_PS'),
        p30_6l: pct('T30_I55_PS'),
        p30_6u: pct('T30_I60_PS'),
        si30_3: toNum(pProps.T30_P03_SI),
        si50_2: toNum(pProps.T50_P02_SI),
      }
    : null;

  const topFaults = (Array.isArray(fltRaw) ? fltRaw : []).slice(0, 5).map((f) => {
    const p = toNum(f.probability);
    const i6l = toNum(f.i55_ps);
    return {
      rank: f.rank,
      code: f.ltecode || '',
      name: f.ltename || '',
      mag: f.magnitude || '',
      prob30: p != null ? Math.round(p * 10000) / 100 : null,
      i55Prob: i6l != null ? Math.round(i6l * 1000) / 10 : null,
      ijma: toNum(f.ijma),
      eqgroup: f.eqgroup || '',
    };
  });

  const payload = {
    id: `probe_${latStr}_${lngStr}`,
    lat: Number(lat),
    lng: Number(lng),
    zh: `${latStr}, ${lngStr}`,
    ja: `${latStr}, ${lngStr}`,
    en: `${latStr}, ${lngStr}`,
    meshcode: prob?.meshcode || ground?.meshcode || '',
    geology,
    ground,
    prob,
    topFaults,
    hasData: Boolean(geology || ground || prob || topFaults.length),
  };

  if (PROBE_CACHE.size >= PROBE_CACHE_MAX) {
    const oldest = PROBE_CACHE.keys().next().value;
    if (oldest) PROBE_CACHE.delete(oldest);
  }
  PROBE_CACHE.set(cacheKey, payload);
  return payload;
}

export function buildFaultPopupHtml(fault, lang = 'zh') {
  const L = normalizeLang(lang);
  const rm = getFaultRankMeta(fault.rank, L);
  const title = L === 'en' ? fault.en || fault.ja : L === 'ja' ? fault.ja : fault.zh || fault.ja;
  const subName = L === 'en' ? fault.ja : fault.en;
  const magText =
    fault.magMin != null
      ? fault.magMax && fault.magMax !== fault.magMin
        ? `${fault.magType || 'Mw'} ${fault.magMin}〜${fault.magMax}`
        : `${fault.magType || 'Mw'} ${fault.magMin}`
      : '—';
  const probMaxStr = formatFaultProb(fault.t30Max, L);
  const probAvrStr = fault.t30Avr != null && fault.t30Avr !== fault.t30Max ? formatFaultProb(fault.t30Avr, L) : null;

  return `<div style="min-width:235px;max-width:290px;font-family:system-ui,-apple-system,sans-serif;line-height:1.45">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px">
      <span style="background:${rm.bg};color:${rm.color};border:1px solid ${rm.border};font-size:10px;font-weight:800;padding:1px 7px;border-radius:999px">${escHtml(rm.label)}</span>
      <span style="font-size:10px;color:#64748b;font-weight:700">${escHtml(fault.id)}</span>
    </div>
    <div style="font-weight:800;font-size:13.5px;color:#0f172a">${escHtml(title)}</div>
    ${subName && subName !== title ? `<div style="font-size:10.5px;color:#64748b;margin-bottom:5px">${escHtml(subName)}</div>` : '<div style="margin-bottom:5px"></div>'}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:7px;padding:6px 8px;font-size:11px">
      <div>
        <div style="font-size:9.5px;color:#64748b">${tr(L, '想定規模', '想定規模', 'Magnitude')}</div>
        <div style="font-weight:800;color:#0f172a">${escHtml(magText)}</div>
      </div>
      <div>
        <div style="font-size:9.5px;color:#64748b">${tr(L, '30年發生機率', '30年発生確率', '30-Yr Prob')}</div>
        <div style="font-weight:800;color:${rm.color}">${escHtml(probMaxStr)}</div>
        ${probAvrStr ? `<div style="font-size:9.5px;color:#64748b">${tr(L, '平均', '平均', 'Avg')} ${escHtml(probAvrStr)}</div>` : ''}
      </div>
      <div>
        <div style="font-size:9.5px;color:#64748b">${tr(L, '斷層長度 / 傾角', '断層長 / 傾斜', 'Length / Dip')}</div>
        <div style="font-weight:700;color:#334155">${fault.lenKm != null ? `${fault.lenKm} km` : '—'}${fault.dip != null ? ` · ${fault.dip}°` : ''}</div>
      </div>
      <div>
        <div style="font-size:9.5px;color:#64748b">${tr(L, '50年發生機率', '50年発生確率', '50-Yr Prob')}</div>
        <div style="font-weight:700;color:#334155">${escHtml(formatFaultProb(fault.t50Max, L))}</div>
      </div>
    </div>
    ${fault.avract ? `<div style="font-size:10.2px;color:#475569;margin-top:4px">${tr(L, `平均活動間隔約 ${fault.avract.toLocaleString()} 年`, `平均活動間隔 約${fault.avract.toLocaleString()}年`, `Mean Recurrence ~${fault.avract.toLocaleString()} yrs`)}${fault.newact ? ` · ${tr(L, `最新約 ${fault.newact.toLocaleString()} 年前`, `最新約${fault.newact.toLocaleString()}年前`, `Last ~${fault.newact.toLocaleString()} yrs ago`)}` : ''}</div>` : ''}
    <div style="font-size:9.5px;color:#64748b;margin-top:4px">${tr(L, '出處：防災科研 J-SHIS / 政府地震本部長期評估', '出典：防災科研 J-SHIS / 地震本部 長期評価', 'Source: NIED J-SHIS / HERP Evaluation')}</div>
  </div>`;
}

export function buildSubductionPopupHtml(zone, lang = 'zh') {
  const L = normalizeLang(lang);
  const title = pickName(zone, L);
  const probStr = L === 'en' ? zone.prob30En : L === 'ja' ? zone.prob30Ja : zone.prob30Zh;
  const intervalStr = L === 'en' ? zone.intervalEn : L === 'ja' ? zone.intervalJa : zone.intervalZh;
  const latestStr = L === 'en' ? zone.latestEn : L === 'ja' ? zone.latestJa : zone.latestZh;
  const noteStr = L === 'en' ? zone.noteEn : L === 'ja' ? zone.noteJa : zone.noteZh;
  const isRank3 = zone.rank === 'III';
  const badgeColor = isRank3 ? '#be123c' : '#d97706';
  const badgeBg = isRank3 ? '#fff1f2' : '#fffbeb';

  return `<div style="min-width:245px;max-width:305px;font-family:system-ui,-apple-system,sans-serif;line-height:1.45">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px">
      <span style="background:${badgeBg};color:${badgeColor};border:1px solid ${badgeColor}44;font-size:10px;font-weight:800;padding:1px 7px;border-radius:999px">
        ${tr(L, `海溝地震 ${zone.rank} 級 (${isRank3 ? '高風險 26%+' : '較高'})`, `海溝型地震 ${zone.rank}ランク`, `Subduction Rank ${zone.rank}`)}
      </span>
      <span style="font-size:11px;font-weight:800;color:#0f172a">${escHtml(zone.mag)}</span>
    </div>
    <div style="font-weight:800;font-size:13.5px;color:#0f172a;margin-bottom:5px">${escHtml(title)}</div>
    <div style="background:${badgeBg};border:1px solid ${badgeColor}33;border-radius:7px;padding:6px 8px;margin-bottom:5px">
      <div style="font-size:9.8px;color:#64748b">${tr(L, '今後 30 年內發生機率 (2026年基準)', '今後30年以内の発生確率 (2026年基準)', '30-Yr Occurrence Probability (Ref 2026)')}</div>
      <div style="font-weight:800;font-size:12.5px;color:${badgeColor}">${escHtml(probStr)}</div>
    </div>
    <div style="font-size:10.8px;color:#334155"><strong>${tr(L, '活動間隔：', '活動間隔：', 'Interval: ')}</strong>${escHtml(intervalStr)}</div>
    <div style="font-size:10.8px;color:#334155;margin-top:2px"><strong>${tr(L, '近期活動：', '最新活動：', 'Latest: ')}</strong>${escHtml(latestStr)}</div>
    <div style="font-size:10.2px;color:#475569;margin-top:4px">${escHtml(noteStr)}</div>
  </div>`;
}

export function buildGeoProbePopupHtml(probe, lang = 'zh') {
  const L = normalizeLang(lang);
  if (!probe || !probe.hasData) {
    return `<div style="min-width:210px;font-family:system-ui,-apple-system,sans-serif;font-size:11.5px;color:#475569">
      <div style="font-weight:800;color:#0f172a;margin-bottom:3px">🪨 ${tr(L, '單點地質・地震探測', '地質・地震ハザード照会', 'Geo-Seismic Probe')}</div>
      <div>${tr(L, '此海域或座標無陸上 250m 網格資料，請點擊日本陸地區域查詢。', '海域等のため陸上250mメッシュ情報がありません。陸地をクリックしてください。', 'Offshore / no onshore 250m mesh data at this point. Click on land.')}</div>
    </div>`;
  }

  const g = probe.geology;
  const gr = probe.ground;
  const pr = probe.prob;
  const arvMeta = getArvMeta(gr?.arv, L);
  const p6l = pr?.p30_6l;
  const p6lColor = getProbColor(p6l);
  const swatch = g?.hex ? `#${g.hex}` : '#cbd5e1';
  const lithoText = L === 'en' ? (g?.lithologyEn || g?.lithologyJa) : g?.lithologyJa;
  const ageText = L === 'en' ? (g?.ageEn || g?.ageJa) : g?.ageJa;
  const grpText = L === 'en' ? (g?.groupEn || g?.groupJa) : g?.groupJa;
  const jnameText = gr?.jname || '—';

  const topFault = probe.topFaults?.[0];

  return `<div style="min-width:250px;max-width:305px;font-family:system-ui,-apple-system,sans-serif;line-height:1.45">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:5px">
      <span style="font-size:11px;font-weight:800;color:#0f172a">🪨 ${tr(L, '實時地質・地震機率探測', '地質・地盤・地震確率照会', 'Live Geo-Seismic Probe')}</span>
      ${probe.meshcode ? `<span style="font-size:9.5px;color:#64748b">Mesh ${escHtml(probe.meshcode)}</span>` : ''}
    </div>

    ${g ? `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:5px 7px;margin-bottom:5px;font-size:10.8px">
      <div style="display:flex;align-items:center;gap:6px;margin-bottom:2px">
        <span style="width:11px;height:11px;border-radius:3px;background:${swatch};border:1px solid #64748b;flex-shrink:0;display:inline-block"></span>
        <strong style="color:#0f172a">${escHtml(grpText || tr(L, '地質單位', '地質区分', 'Geology'))}</strong>
        <span style="font-size:9.5px;color:#64748b">${escHtml(g.symbol)}</span>
      </div>
      <div style="color:#334155">${escHtml(ageText)}</div>
      <div style="color:#0f172a;font-weight:600">${escHtml(lithoText)}</div>
    </div>` : ''}

    ${gr ? `<div style="background:${arvMeta.bg};border:1px solid ${arvMeta.color}33;border-radius:6px;padding:5px 7px;margin-bottom:5px;font-size:10.8px">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <span style="color:#475569">${tr(L, '表層地盤 / ARV 增幅率', '微地形区分 / 増幅率 ARV', 'Ground / ARV Amp')}</span>
        <strong style="color:${arvMeta.color}">${gr.arv != null ? `${gr.arv.toFixed(2)}x` : '—'}</strong>
      </div>
      <div style="font-weight:700;color:#0f172a">${escHtml(jnameText)} <span style="font-weight:500;font-size:10px;color:#475569">(${escHtml(arvMeta.label)})</span></div>
      ${gr.avs30 ? `<div style="font-size:9.8px;color:#64748b">${tr(L, `表層30m平均剪力波速 AVS30: ${gr.avs30} m/s`, `表層平均S波速度 AVS30: ${gr.avs30} m/s`, `AVS30: ${gr.avs30} m/s`)}</div>` : ''}
    </div>` : ''}

    ${pr ? `<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:6px;padding:6px 8px;margin-bottom:5px">
      <div style="font-size:9.8px;color:#64748b">${tr(L, '未來 30 年地震動超越機率 (J-SHIS Y2024)', '今後30年 震度超過確率 (J-SHIS Y2024)', '30-Yr Shindo Exceedance Prob (J-SHIS)')}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;margin-top:3px;text-align:center">
        <div>
          <div style="font-size:9.5px;color:#64748b">${tr(L, '5強以上', '5強以上', '5U+')}</div>
          <div style="font-weight:800;font-size:12px;color:#ea580c">${pr.p30_5u != null ? `${pr.p30_5u}%` : '—'}</div>
        </div>
        <div style="background:#ffffffaa;border-radius:4px">
          <div style="font-size:9.5px;color:#64748b">${tr(L, '6弱以上', '6弱以上', '6L+')}</div>
          <div style="font-weight:900;font-size:13px;color:${p6lColor}">${p6l != null ? `${p6l}%` : '—'}</div>
        </div>
        <div>
          <div style="font-size:9.5px;color:#64748b">${tr(L, '6強以上', '6強以上', '6U+')}</div>
          <div style="font-weight:800;font-size:12px;color:#7f1d1d">${pr.p30_6u != null ? `${pr.p30_6u}%` : '—'}</div>
        </div>
      </div>
    </div>` : ''}

    ${topFault ? `<div style="font-size:10.3px;color:#334155">
      <strong>${tr(L, '首要影響震源：', '最大影響震源：', 'Top Threat: ')}</strong>${escHtml(topFault.name)}
      ${topFault.ijma != null ? ` (${tr(L, '預測震度', '予測震度', 'Est Ijma')} ${topFault.ijma.toFixed(1)})` : ''}
    </div>` : ''}
    <div style="font-size:9.3px;color:#64748b;margin-top:4px">${tr(L, '出處：產綜研 GSJ V2 · 防災科研 J-SHIS Y2024', '出典：産総研 GSJ V2・防災科研 J-SHIS Y2024', 'Source: AIST/GSJ V2 & NIED J-SHIS Y2024')}</div>
  </div>`;
}
