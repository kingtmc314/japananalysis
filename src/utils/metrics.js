// Cartographic Metric Definitions (18 Japan Indicators), Color Ramps & Utilities

export const METRICS = [
  // Real-Time Live Layers (6 Live Japan Metrics)
  {
    key: 'liveTemp',
    group: 'realtime',
    label_en: 'Live Temperature (JMA AMeDAS)',
    label_zh: '實時氣溫 (氣象廳 AMeDAS)',
    label_ja: 'リアルタイム気温 (気象庁 AMeDAS)',
    unit_en: '°C',
    unit_zh: '°C',
    unit_ja: '°C',
    format: (v) => (v == null ? '—' : `${Number(v).toFixed(1)}°C`),
    palette: ['#bae6fd', '#38bdf8', '#fde047', '#fb923c', '#dc2626'],
    isLive: true,
  },
  {
    key: 'liveRain1h',
    group: 'realtime',
    label_en: 'Live 1h Rainfall (JMA)',
    label_zh: '實時 1 小時雨量 (氣象廳)',
    label_ja: 'リアルタイム1時間降水量 (気象庁)',
    unit_en: 'mm',
    unit_zh: '毫米',
    unit_ja: 'mm',
    format: (v) => (v == null ? '—' : `${Number(v).toFixed(1)} mm`),
    palette: ['#f1f5f9', '#bae6fd', '#38bdf8', '#0284c7', '#1e3a8a'],
    isLive: true,
  },
  {
    key: 'liveWind',
    group: 'realtime',
    label_en: 'Live Wind Speed (JMA)',
    label_zh: '實時風速 (氣象廳)',
    label_ja: 'リアルタイム風速 (気象庁)',
    unit_en: 'm/s',
    unit_zh: 'm/s',
    unit_ja: 'm/s',
    format: (v) => (v == null ? '—' : `${Number(v).toFixed(1)} m/s`),
    palette: ['#ecfeff', '#67e8f9', '#22d3ee', '#0284c7', '#4f46e5'],
    isLive: true,
  },
  {
    key: 'liveSnow',
    group: 'realtime',
    label_en: 'Live Snow Depth (JMA)',
    label_zh: '實時積雪深度 (氣象廳)',
    label_ja: 'リアルタイム積雪深 (気象庁)',
    unit_en: 'cm',
    unit_zh: 'cm',
    unit_ja: 'cm',
    format: (v) => (v == null ? '—' : `${Math.round(v)} cm`),
    palette: ['#f8fafc', '#e0f2fe', '#7dd3fc', '#2563eb', '#4338ca'],
    isLive: true,
  },
  {
    key: 'liveAqi',
    group: 'realtime',
    label_en: 'Live Air Quality (US AQI)',
    label_zh: '實時空氣質素 (AQI)',
    label_ja: 'リアルタイム空気質 (US AQI)',
    unit_en: 'AQI',
    unit_zh: 'AQI',
    unit_ja: 'AQI',
    format: (v) => (v == null ? '—' : `${Math.round(v)}`),
    palette: ['#22c55e', '#84cc16', '#eab308', '#f97316', '#dc2626'],
    isLive: true,
  },
  {
    key: 'liveAlertLevel',
    group: 'realtime',
    label_en: 'Active JMA Warning Severity',
    label_zh: '當前氣象警報等級 (JMA)',
    label_ja: '現在の気象警報レベル (気象庁)',
    unit_en: 'lvl',
    unit_zh: '級',
    unit_ja: '段階',
    format: (v, lang = 'zh') => {
      if (v == null) return lang === 'ja' ? 'なし' : lang === 'en' ? 'None' : '無';
      if (lang === 'ja') return v >= 3 ? '特別警報' : v === 2 ? '警報' : v === 1 ? '注意報' : '平常';
      if (lang === 'en') return v >= 3 ? 'Emergency' : v === 2 ? 'Warning' : v === 1 ? 'Advisory' : 'Normal';
      return v >= 3 ? '特別警報' : v === 2 ? '警報' : v === 1 ? '注意報' : '正常';
    },
    palette: ['#dcfce7', '#fef08a', '#f97316', '#dc2626', '#7f1d1d'],
    isLive: true,
  },

  // Demographics & Society
  {
    key: 'population',
    group: 'demographics',
    label_en: 'Population',
    label_zh: '總人口',
    label_ja: '総人口',
    unit_en: '',
    unit_zh: '人',
    unit_ja: '人',
    format: (v, lang = 'zh') => (v == null ? '—' : `${(v / 10000).toFixed(1)}${lang === 'ja' ? '万' : lang === 'en' ? '0k' : '萬'}`),
    palette: ['#eff6ff', '#bfdbfe', '#60a5fa', '#2563eb', '#1e3a8a'],
  },
  {
    key: 'density',
    group: 'demographics',
    label_en: 'Population Density',
    label_zh: '人口密度',
    label_ja: '人口密度',
    unit_en: '/km²',
    unit_zh: '人/km²',
    unit_ja: '人/km²',
    format: (v) => (v == null ? '—' : `${Math.round(v).toLocaleString()}/km²`),
    palette: ['#fff7ed', '#fed7aa', '#fb923c', '#ea580c', '#9a3412'],
  },
  {
    key: 'agingRate',
    group: 'demographics',
    label_en: 'Aging Rate (65+ %)',
    label_zh: '高齡化率 (65歲以上%)',
    label_ja: '高齢化率 (65歳以上%)',
    unit_en: '%',
    unit_zh: '%',
    unit_ja: '%',
    format: (v) => (v == null ? '—' : `${Number(v).toFixed(1)}%`),
    palette: ['#f0fdf4', '#bbf7d0', '#fde047', '#f97316', '#b91c1c'],
  },

  // Economy, Property & Tourism
  {
    key: 'medianIncome',
    group: 'economy',
    label_en: 'Household Income (10k JPY/yr)',
    label_zh: '家戶年收中位 (萬円)',
    label_ja: '世帯年収中央値 (万円)',
    unit_en: '10k¥',
    unit_zh: '萬円',
    unit_ja: '万円',
    format: (v, lang = 'zh') => (v == null ? '—' : `¥${Math.round(v)}${lang === 'ja' ? '万' : lang === 'en' ? '0k' : '萬'}`),
    palette: ['#ecfdf5', '#6ee7b7', '#10b981', '#047857', '#064e3b'],
  },
  {
    key: 'landPrice',
    group: 'economy',
    label_en: 'Residential Land Price (10k JPY/m²)',
    label_zh: '住宅地價平均 (萬円/m²)',
    label_ja: '住宅地平均地価 (万円/m²)',
    unit_en: '10k¥/m²',
    unit_zh: '萬円/m²',
    unit_ja: '万円/m²',
    format: (v, lang = 'zh') => (v == null ? '—' : `¥${Number(v).toFixed(1)}${lang === 'ja' ? '万' : lang === 'en' ? '0k' : '萬'}`),
    palette: ['#fef2f2', '#fecaca', '#f87171', '#dc2626', '#7f1d1d'],
  },
  {
    key: 'rent1LDK',
    group: 'economy',
    label_en: 'Typical 1LDK Monthly Rent (JPY)',
    label_zh: '1LDK 月租行情 (円)',
    label_ja: '1LDK 家賃相場 (円/月)',
    unit_en: '¥/mo',
    unit_zh: '円/月',
    unit_ja: '円/月',
    format: (v) => (v == null ? '—' : `¥${Math.round(v).toLocaleString()}`),
    palette: ['#faf5ff', '#e9d5ff', '#c084fc', '#9333ea', '#581c87'],
  },
  {
    key: 'inboundTourists',
    group: 'economy',
    label_en: 'Inbound Tourism Volume (10k/yr)',
    label_zh: '訪日旅客熱度 (萬人次)',
    label_ja: '訪日外国人延べ宿泊数 (万人)',
    unit_en: '10k/yr',
    unit_zh: '萬人',
    unit_ja: '万人',
    format: (v, lang = 'zh') => (v == null ? '—' : `${Math.round(v).toLocaleString()}${lang === 'ja' ? '万' : lang === 'en' ? '0k' : '萬'}`),
    palette: ['#fdf2f8', '#fbcfe8', '#f472b6', '#db2777', '#831843'],
  },

  // Safety, Infrastructure & Environment
  {
    key: 'seismicRisk',
    group: 'environment',
    label_en: 'Seismic Hazard Preparedness Index',
    label_zh: '地震・海嘯警戒指數',
    label_ja: '地震・津波警戒指数',
    unit_en: '/100',
    unit_zh: '分',
    unit_ja: '点',
    format: (v) => (v == null ? '—' : `${Math.round(v)}`),
    palette: ['#fefce8', '#fde047', '#fb923c', '#ef4444', '#7f1d1d'],
  },
  {
    key: 'quakeProb30y',
    group: 'environment',
    label_en: '30-Yr Shindo 6-Lower+ Prob (J-SHIS Y2024)',
    label_zh: '未來30年震度6弱+機率 (J-SHIS Y2024)',
    label_ja: '今後30年 震度6弱以上確率 (J-SHIS)',
    unit_en: '%',
    unit_zh: '%',
    unit_ja: '%',
    format: (v) => (v == null ? '—' : `${Number(v).toFixed(1)}%`),
    palette: ['#fefce8', '#fde047', '#fb923c', '#ef4444', '#7f1d1d'],
  },
  {
    key: 'groundAmpArv',
    group: 'environment',
    label_en: 'Surface Ground Amplification ARV (J-SHIS V4)',
    label_zh: '表層地盤增幅率 ARV (J-SHIS V4)',
    label_ja: '表層地盤増幅率 ARV (J-SHIS V4)',
    unit_en: 'x',
    unit_zh: 'x',
    unit_ja: 'x',
    format: (v) => (v == null ? '—' : `${Number(v).toFixed(2)}x`),
    palette: ['#ecfdf5', '#a7f3d0', '#fde047', '#f97316', '#b91c1c'],
  },
  {
    key: 'railScore',
    group: 'environment',
    label_en: 'Rail & Shinkansen Connectivity',
    label_zh: '鐵路 / 新幹線便利度',
    label_ja: '鉄道・新幹線利便性スコア',
    unit_en: '/100',
    unit_zh: '分',
    unit_ja: '点',
    format: (v) => (v == null ? '—' : `${Math.round(v)}`),
    palette: ['#f0f9ff', '#bae6fd', '#38bdf8', '#0284c7', '#1e3a8a'],
  },
  {
    key: 'hospitalBeds',
    group: 'environment',
    label_en: 'Hospital Beds per 10k Residents',
    label_zh: '每萬人病床數 (醫療量能)',
    label_ja: '人口1万人あたり病床数',
    unit_en: '/10k',
    unit_zh: '床/萬人',
    unit_ja: '床/万人',
    format: (v) => (v == null ? '—' : `${Math.round(v)}`),
    palette: ['#ecfdf5', '#a7f3d0', '#34d399', '#059669', '#065f46'],
  },
  {
    key: 'greenForestPct',
    group: 'environment',
    label_en: 'Forest & Green Coverage (%)',
    label_zh: '森林自然覆蓋率 (%)',
    label_ja: '森林率・自然被覆率 (%)',
    unit_en: '%',
    unit_zh: '%',
    unit_ja: '%',
    format: (v) => (v == null ? '—' : `${Math.round(v)}%`),
    palette: ['#f7fee7', '#bef264', '#4ade80', '#16a34a', '#14532d'],
  },
  {
    key: 'livabilityScore',
    group: 'environment',
    label_en: 'Overall Livability Composite',
    label_zh: '綜合宜居指數',
    label_ja: '総合住みやすさ指数',
    unit_en: '/100',
    unit_zh: '分',
    unit_ja: '点',
    format: (v) => (v == null ? '—' : `${Math.round(v)}`),
    palette: ['#eef2ff', '#c7d2fe', '#818cf8', '#4f46e5', '#312e81'],
  },
  // Expanded National Climate, Economy & Coastal Metrics (Total 24)
  {
    key: 'liveWaveHeight',
    group: 'realtime',
    label_en: 'Live Coastal Wave Height (Open-Meteo)',
    label_zh: '實時沿岸浪高 (海象觀測)',
    label_ja: 'リアルタイム沿岸波高 (海象観測)',
    unit_en: 'm',
    unit_zh: 'm',
    unit_ja: 'm',
    format: (v) => (v == null ? '—' : `${Number(v).toFixed(2)} m`),
    palette: ['#ecfeff', '#67e8f9', '#06b6d4', '#0284c7', '#1e3a8a'],
    isLive: true,
  },
  {
    key: 'gdpPerCapita',
    group: 'economy',
    label_en: 'Prefectural GDP per Capita (10k JPY)',
    label_zh: '人均縣民生產總值 (萬円)',
    label_ja: '1人当たり県民所得 (万円)',
    unit_en: '10k¥',
    unit_zh: '萬円',
    unit_ja: '万円',
    format: (v, lang = 'zh') => (v == null ? '—' : `¥${Math.round(v)}${lang === 'ja' ? '万' : lang === 'en' ? '0k' : '萬'}`),
    palette: ['#f0fdf4', '#86efac', '#22c55e', '#15803d', '#14532d'],
  },
  {
    key: 'tourDensity',
    group: 'economy',
    label_en: 'Tourism Intensity Index',
    label_zh: '觀光密度指數',
    label_ja: '観光集積密度指数',
    unit_en: 'idx',
    unit_zh: '',
    unit_ja: '',
    format: (v) => (v == null ? '—' : `${Number(v).toFixed(1)}`),
    palette: ['#fff1f2', '#fecdd3', '#fb7185', '#e11d48', '#881337'],
  },
  {
    key: 'sunshineHrs',
    group: 'environment',
    label_en: 'Annual Sunshine Hours',
    label_zh: '年日照時數 (小時)',
    label_ja: '年間日照時間 (時間)',
    unit_en: 'hrs',
    unit_zh: '小時',
    unit_ja: '時間',
    format: (v) => (v == null ? '—' : `${Math.round(v).toLocaleString()} h`),
    palette: ['#fefce8', '#fef08a', '#facc15', '#eab308', '#ca8a04'],
  },
  {
    key: 'annualSnowCm',
    group: 'environment',
    label_en: 'Annual Cumulative Snowfall (cm)',
    label_zh: '年累積降雪量 (cm)',
    label_ja: '年間累積降雪量 (cm)',
    unit_en: 'cm',
    unit_zh: 'cm',
    unit_ja: 'cm',
    format: (v) => (v == null ? '—' : `${Math.round(v)} cm`),
    palette: ['#f8fafc', '#e0f2fe', '#93c5fd', '#3b82f6', '#1d4ed8'],
  },
  {
    key: 'sakuraIdx',
    group: 'demographics',
    label_en: 'Sakura Front Opening Day (DOY)',
    label_zh: '櫻花前線開花日序 (南→北)',
    label_ja: '桜前線・開花日 (年間通算日)',
    unit_en: 'DOY',
    unit_zh: '日',
    unit_ja: '日目',
    format: (v, lang = 'zh') => (v == null ? '—' : lang === 'en' ? `Day ${Math.round(v)}` : `第 ${Math.round(v)} 日`),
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
  if (scale >= 70) return { label: '7', zh: '震度 7', ja: '震度7', en: 'Shindo 7', bg: '#701a75', color: '#ffffff' };
  if (scale >= 60) return { label: '6強', zh: '震度 6強', ja: '震度6強', en: 'Shindo 6+', bg: '#991b1b', color: '#ffffff' };
  if (scale >= 55) return { label: '6弱', zh: '震度 6弱', ja: '震度6弱', en: 'Shindo 6-', bg: '#dc2626', color: '#ffffff' };
  if (scale >= 50) return { label: '5強', zh: '震度 5強', ja: '震度5強', en: 'Shindo 5+', bg: '#ea580c', color: '#ffffff' };
  if (scale >= 45) return { label: '5弱', zh: '震度 5弱', ja: '震度5弱', en: 'Shindo 5-', bg: '#f59e0b', color: '#0f172a' };
  if (scale >= 40) return { label: '4', zh: '震度 4', ja: '震度4', en: 'Shindo 4', bg: '#eab308', color: '#0f172a' };
  if (scale >= 30) return { label: '3', zh: '震度 3', ja: '震度3', en: 'Shindo 3', bg: '#0284c7', color: '#ffffff' };
  if (scale >= 20) return { label: '2', zh: '震度 2', ja: '震度2', en: 'Shindo 2', bg: '#0ea5e9', color: '#ffffff' };
  if (scale >= 10) return { label: '1', zh: '震度 1', ja: '震度1', en: 'Shindo 1', bg: '#64748b', color: '#ffffff' };
  return { label: '—', zh: '微震', ja: '地震なし', en: 'Micro', bg: '#94a3b8', color: '#ffffff' };
}

export function getAqiBadgeStyle(aqi, lang = 'zh') {
  if (aqi == null) return { label: '—', bg: '#f1f5f9', color: '#475569' };
  const isJa = lang === 'ja';
  const isEn = lang === 'en';
  if (aqi <= 50) return { label: `${Math.round(aqi)} ${isEn ? 'Good' : '良好'}`, bg: '#dcfce7', color: '#15803d' };
  if (aqi <= 100) return { label: `${Math.round(aqi)} ${isJa ? '普通' : isEn ? 'Moderate' : '中等'}`, bg: '#fef9c3', color: '#a16207' };
  if (aqi <= 150) return { label: `${Math.round(aqi)} ${isJa ? 'やや悪化' : isEn ? 'Unhealthy' : '偏高'}`, bg: '#ffedd5', color: '#c2410c' };
  return { label: `${Math.round(aqi)} ${isJa ? '悪化' : isEn ? 'Very High' : '甚高'}`, bg: '#fee2e2', color: '#b91c1c' };
}

export function getVolcanoLevelStyle(level) {
  if (level >= 5) return { zh: 'Lv5 避難', ja: 'レベル5 (避難)', en: 'Lv5 Evacuate', bg: '#7f1d1d', color: '#ffffff' };
  if (level === 4) return { zh: 'Lv4 高齡者避難', ja: 'レベル4 (高齢者等避難)', en: 'Lv4 Prep Evac', bg: '#b91c1c', color: '#ffffff' };
  if (level === 3) return { zh: 'Lv3 入山規制', ja: 'レベル3 (入山規制)', en: 'Lv3 No Mountain', bg: '#ea580c', color: '#ffffff' };
  if (level === 2) return { zh: 'Lv2 火口周邊規制', ja: 'レベル2 (火口周辺規制)', en: 'Lv2 Crater Restricted', bg: '#d97706', color: '#ffffff' };
  return { zh: 'Lv1 留意活火山', ja: 'レベル1 (活火山であることに留意)', en: 'Lv1 Normal', bg: '#0d9488', color: '#ffffff' };
}

export function formatJpy(amount) {
  if (amount == null || Number.isNaN(amount)) return '—';
  return `¥${Math.round(amount).toLocaleString()}`;
}
