// Cartographic Metric Definitions (18 Japan Indicators), Color Ramps & Utilities

export const METRICS = [
  // Real-Time Live Layers (6 Live Japan Metrics)
  {
    key: 'liveTemp',
    group: 'realtime',
    label_en: 'Live Temperature (JMA AMeDAS)',
    label_zh: '實時氣溫 (氣象廳 AMeDAS)',
    unit_en: '°C',
    unit_zh: '°C',
    format: (v) => (v == null ? '—' : `${Number(v).toFixed(1)}°C`),
    palette: ['#bae6fd', '#38bdf8', '#fde047', '#fb923c', '#dc2626'],
    isLive: true,
  },
  {
    key: 'liveRain1h',
    group: 'realtime',
    label_en: 'Live 1h Rainfall (JMA)',
    label_zh: '實時 1 小時雨量 (氣象廳)',
    unit_en: 'mm',
    unit_zh: '毫米',
    format: (v) => (v == null ? '—' : `${Number(v).toFixed(1)} mm`),
    palette: ['#f1f5f9', '#bae6fd', '#38bdf8', '#0284c7', '#1e3a8a'],
    isLive: true,
  },
  {
    key: 'liveWind',
    group: 'realtime',
    label_en: 'Live Wind Speed (JMA)',
    label_zh: '實時風速 (氣象廳)',
    unit_en: 'm/s',
    unit_zh: 'm/s',
    format: (v) => (v == null ? '—' : `${Number(v).toFixed(1)} m/s`),
    palette: ['#ecfeff', '#67e8f9', '#22d3ee', '#0284c7', '#4f46e5'],
    isLive: true,
  },
  {
    key: 'liveSnow',
    group: 'realtime',
    label_en: 'Live Snow Depth (JMA)',
    label_zh: '實時積雪深度 (氣象廳)',
    unit_en: 'cm',
    unit_zh: 'cm',
    format: (v) => (v == null ? '—' : `${Math.round(v)} cm`),
    palette: ['#f8fafc', '#e0f2fe', '#7dd3fc', '#2563eb', '#4338ca'],
    isLive: true,
  },
  {
    key: 'liveAqi',
    group: 'realtime',
    label_en: 'Live Air Quality (US AQI)',
    label_zh: '實時空氣質素 (AQI)',
    unit_en: 'AQI',
    unit_zh: 'AQI',
    format: (v) => (v == null ? '—' : `${Math.round(v)}`),
    palette: ['#22c55e', '#84cc16', '#eab308', '#f97316', '#dc2626'],
    isLive: true,
  },
  {
    key: 'liveAlertLevel',
    group: 'realtime',
    label_en: 'Active JMA Warning Severity',
    label_zh: '當前氣象警報等級 (JMA)',
    unit_en: 'lvl',
    unit_zh: '級',
    format: (v) => (v == null ? '無' : v >= 3 ? '特別警報' : v === 2 ? '警報' : v === 1 ? '注意報' : '正常'),
    palette: ['#dcfce7', '#fef08a', '#f97316', '#dc2626', '#7f1d1d'],
    isLive: true,
  },

  // Demographics & Society
  {
    key: 'population',
    group: 'demographics',
    label_en: 'Population',
    label_zh: '總人口',
    unit_en: '',
    unit_zh: '人',
    format: (v) => (v == null ? '—' : `${(v / 10000).toFixed(1)}萬`),
    palette: ['#eff6ff', '#bfdbfe', '#60a5fa', '#2563eb', '#1e3a8a'],
  },
  {
    key: 'density',
    group: 'demographics',
    label_en: 'Population Density',
    label_zh: '人口密度',
    unit_en: '/km²',
    unit_zh: '人/km²',
    format: (v) => (v == null ? '—' : `${Math.round(v).toLocaleString()}/km²`),
    palette: ['#fff7ed', '#fed7aa', '#fb923c', '#ea580c', '#9a3412'],
  },
  {
    key: 'agingRate',
    group: 'demographics',
    label_en: 'Aging Rate (65+ %)',
    label_zh: '高齡化率 (65歲以上%)',
    unit_en: '%',
    unit_zh: '%',
    format: (v) => (v == null ? '—' : `${Number(v).toFixed(1)}%`),
    palette: ['#f0fdf4', '#bbf7d0', '#fde047', '#f97316', '#b91c1c'],
  },

  // Economy, Property & Tourism
  {
    key: 'medianIncome',
    group: 'economy',
    label_en: 'Household Income (10k JPY/yr)',
    label_zh: '家戶年收中位 (萬円)',
    unit_en: '萬¥',
    unit_zh: '萬円',
    format: (v) => (v == null ? '—' : `¥${Math.round(v)}萬`),
    palette: ['#ecfdf5', '#6ee7b7', '#10b981', '#047857', '#064e3b'],
  },
  {
    key: 'landPrice',
    group: 'economy',
    label_en: 'Residential Land Price (10k JPY/m²)',
    label_zh: '住宅地價平均 (萬円/m²)',
    unit_en: '萬¥/m²',
    unit_zh: '萬円/m²',
    format: (v) => (v == null ? '—' : `¥${Number(v).toFixed(1)}萬`),
    palette: ['#fef2f2', '#fecaca', '#f87171', '#dc2626', '#7f1d1d'],
  },
  {
    key: 'rent1LDK',
    group: 'economy',
    label_en: 'Typical 1LDK Monthly Rent (JPY)',
    label_zh: '1LDK 月租行情 (円)',
    unit_en: '¥/mo',
    unit_zh: '円/月',
    format: (v) => (v == null ? '—' : `¥${Math.round(v).toLocaleString()}`),
    palette: ['#faf5ff', '#e9d5ff', '#c084fc', '#9333ea', '#581c87'],
  },
  {
    key: 'inboundTourists',
    group: 'economy',
    label_en: 'Inbound Tourism Volume (10k/yr)',
    label_zh: '訪日旅客熱度 (萬人次)',
    unit_en: '萬人',
    unit_zh: '萬人',
    format: (v) => (v == null ? '—' : `${Math.round(v).toLocaleString()}萬`),
    palette: ['#fdf2f8', '#fbcfe8', '#f472b6', '#db2777', '#831843'],
  },

  // Safety, Infrastructure & Environment
  {
    key: 'seismicRisk',
    group: 'environment',
    label_en: 'Seismic Hazard Preparedness Index',
    label_zh: '地震・海嘯警戒指數',
    unit_en: '/100',
    unit_zh: '分',
    format: (v) => (v == null ? '—' : `${Math.round(v)}`),
    palette: ['#fefce8', '#fde047', '#fb923c', '#ef4444', '#7f1d1d'],
  },
  {
    key: 'railScore',
    group: 'environment',
    label_en: 'Rail & Shinkansen Connectivity',
    label_zh: '鐵路 / 新幹線便利度',
    unit_en: '/100',
    unit_zh: '分',
    format: (v) => (v == null ? '—' : `${Math.round(v)}`),
    palette: ['#f0f9ff', '#bae6fd', '#38bdf8', '#0284c7', '#1e3a8a'],
  },
  {
    key: 'hospitalBeds',
    group: 'environment',
    label_en: 'Hospital Beds per 10k Residents',
    label_zh: '每萬人病床數 (醫療量能)',
    unit_en: '/10k',
    unit_zh: '床/萬人',
    format: (v) => (v == null ? '—' : `${Math.round(v)}`),
    palette: ['#ecfdf5', '#a7f3d0', '#34d399', '#059669', '#065f46'],
  },
  {
    key: 'greenForestPct',
    group: 'environment',
    label_en: 'Forest & Green Coverage (%)',
    label_zh: '森林自然覆蓋率 (%)',
    unit_en: '%',
    unit_zh: '%',
    format: (v) => (v == null ? '—' : `${Math.round(v)}%`),
    palette: ['#f7fee7', '#bef264', '#4ade80', '#16a34a', '#14532d'],
  },
  {
    key: 'livabilityScore',
    group: 'environment',
    label_en: 'Overall Livability Composite',
    label_zh: '綜合宜居指數',
    unit_en: '/100',
    unit_zh: '分',
    format: (v) => (v == null ? '—' : `${Math.round(v)}`),
    palette: ['#eef2ff', '#c7d2fe', '#818cf8', '#4f46e5', '#312e81'],
  },
  // Expanded National Climate, Economy & Coastal Metrics (Total 24)
  {
    key: 'liveWaveHeight',
    group: 'realtime',
    label_en: 'Live Coastal Wave Height (Open-Meteo)',
    label_zh: '實時沿岸浪高 (海象觀測)',
    unit_en: 'm',
    unit_zh: 'm',
    format: (v) => (v == null ? '—' : `${Number(v).toFixed(2)} m`),
    palette: ['#ecfeff', '#67e8f9', '#06b6d4', '#0284c7', '#1e3a8a'],
    isLive: true,
  },
  {
    key: 'gdpPerCapita',
    group: 'economy',
    label_en: 'Prefectural GDP per Capita (10k JPY)',
    label_zh: '人均縣民生產總值 (萬円)',
    unit_en: '萬¥',
    unit_zh: '萬円',
    format: (v) => (v == null ? '—' : `¥${Math.round(v)}萬`),
    palette: ['#f0fdf4', '#86efac', '#22c55e', '#15803d', '#14532d'],
  },
  {
    key: 'tourDensity',
    group: 'economy',
    label_en: 'Tourism Intensity Index',
    label_zh: '觀光密度指數',
    unit_en: 'idx',
    unit_zh: '',
    format: (v) => (v == null ? '—' : `${Number(v).toFixed(1)}`),
    palette: ['#fff1f2', '#fecdd3', '#fb7185', '#e11d48', '#881337'],
  },
  {
    key: 'sunshineHrs',
    group: 'environment',
    label_en: 'Annual Sunshine Hours',
    label_zh: '年日照時數 (小時)',
    unit_en: 'hrs',
    unit_zh: '小時',
    format: (v) => (v == null ? '—' : `${Math.round(v).toLocaleString()} h`),
    palette: ['#fefce8', '#fef08a', '#facc15', '#eab308', '#ca8a04'],
  },
  {
    key: 'annualSnowCm',
    group: 'environment',
    label_en: 'Annual Cumulative Snowfall (cm)',
    label_zh: '年累積降雪量 (cm)',
    unit_en: 'cm',
    unit_zh: 'cm',
    format: (v) => (v == null ? '—' : `${Math.round(v)} cm`),
    palette: ['#f8fafc', '#e0f2fe', '#93c5fd', '#3b82f6', '#1d4ed8'],
  },
  {
    key: 'sakuraIdx',
    group: 'demographics',
    label_en: 'Sakura Front Opening Day (DOY)',
    label_zh: '櫻花前線開花日序 (南→北)',
    unit_en: 'DOY',
    unit_zh: '日',
    format: (v) => (v == null ? '—' : `第 ${Math.round(v)} 日`),
    palette: ['#db2777', '#f472b6', '#f9a8d4', '#fbcfe8', '#fdf2f8'],
  },
];

export const METRIC_BY_KEY = Object.fromEntries(METRICS.map((m) => [m.key, m]));

/**
 * Haversine distance in km.
 * IMPORTANT: Takes two [lat, lng] arrays (matching HK InfoMap Pro SKILL.md invariant).
 */
export function haversineKm([lat1, lon1], [lat2, lon2]) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function getColorForValue(val, min, max, palette) {
  if (val == null || Number.isNaN(val) || !palette?.length) return '#cbd5e1';
  if (max <= min) return palette[Math.floor(palette.length / 2)];
  const ratio = Math.max(0, Math.min(1, (val - min) / (max - min)));
  const idx = Math.min(palette.length - 1, Math.floor(ratio * palette.length));
  return palette[idx];
}

export function getShindoMeta(scale) {
  // P2PQuake scale: 10=1, 20=2, 30=3, 40=4, 45=5-, 50=5+, 55=6-, 60=6+, 70=7
  if (scale >= 70) return { label: '7', zh: '震度 7', en: 'Shindo 7', bg: '#701a75', color: '#ffffff' };
  if (scale >= 60) return { label: '6強', zh: '震度 6強', en: 'Shindo 6+', bg: '#991b1b', color: '#ffffff' };
  if (scale >= 55) return { label: '6弱', zh: '震度 6弱', en: 'Shindo 6-', bg: '#dc2626', color: '#ffffff' };
  if (scale >= 50) return { label: '5強', zh: '震度 5強', en: 'Shindo 5+', bg: '#ea580c', color: '#ffffff' };
  if (scale >= 45) return { label: '5弱', zh: '震度 5弱', en: 'Shindo 5-', bg: '#f59e0b', color: '#0f172a' };
  if (scale >= 40) return { label: '4', zh: '震度 4', en: 'Shindo 4', bg: '#eab308', color: '#0f172a' };
  if (scale >= 30) return { label: '3', zh: '震度 3', en: 'Shindo 3', bg: '#0284c7', color: '#ffffff' };
  if (scale >= 20) return { label: '2', zh: '震度 2', en: 'Shindo 2', bg: '#0ea5e9', color: '#ffffff' };
  if (scale >= 10) return { label: '1', zh: '震度 1', en: 'Shindo 1', bg: '#64748b', color: '#ffffff' };
  return { label: '—', zh: '微震', en: 'Micro', bg: '#94a3b8', color: '#ffffff' };
}

export function getAqiBadgeStyle(aqi) {
  if (aqi == null) return { label: '—', bg: '#f1f5f9', color: '#475569' };
  if (aqi <= 50) return { label: `${Math.round(aqi)} 良好`, bg: '#dcfce7', color: '#15803d' };
  if (aqi <= 100) return { label: `${Math.round(aqi)} 中等`, bg: '#fef9c3', color: '#a16207' };
  if (aqi <= 150) return { label: `${Math.round(aqi)} 偏高`, bg: '#ffedd5', color: '#c2410c' };
  return { label: `${Math.round(aqi)} 甚高`, bg: '#fee2e2', color: '#b91c1c' };
}

export function getVolcanoLevelStyle(level) {
  if (level >= 5) return { zh: 'Lv5 避難', en: 'Lv5 Evacuate', bg: '#7f1d1d', color: '#ffffff' };
  if (level === 4) return { zh: 'Lv4 高齡者避難', en: 'Lv4 Prep Evac', bg: '#b91c1c', color: '#ffffff' };
  if (level === 3) return { zh: 'Lv3 入山規制', en: 'Lv3 No Mountain', bg: '#ea580c', color: '#ffffff' };
  if (level === 2) return { zh: 'Lv2 火口周邊規制', en: 'Lv2 Crater Restricted', bg: '#d97706', color: '#ffffff' };
  return { zh: 'Lv1 留意活火山', en: 'Lv1 Normal', bg: '#0d9488', color: '#ffffff' };
}

export function formatJpy(amount) {
  if (amount == null || Number.isNaN(amount)) return '—';
  return `¥${Math.round(amount).toLocaleString()}`;
}
