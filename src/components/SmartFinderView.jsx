import { useMemo, useState } from 'react';
import { Calculator, GitCompareArrows, MapPin, Sliders, Sparkles } from 'lucide-react';
import { REGION_BY_ID } from '../data/jpData';
import { normalizeLang, pickName, tr, zhToJaText } from '../utils/i18n';
import { formatJpy, haversineKm } from '../utils/metrics';

const WORK_HUBS = [
  { id: 'tokyo', zh: '東京丸之內 / 新宿', ja: '東京丸の内・新宿', en: 'Tokyo Core', lat: 35.6812, lng: 139.7671 },
  { id: 'osaka', zh: '大阪梅田 / 關西', ja: '大阪梅田・関西', en: 'Osaka / Kansai', lat: 34.7025, lng: 135.4959 },
  { id: 'nagoya', zh: '名古屋 / 中部', ja: '名古屋・中部', en: 'Nagoya / Chubu', lat: 35.1709, lng: 136.8815 },
  { id: 'fukuoka', zh: '福岡博多 / 九州', ja: '福岡博多・九州', en: 'Fukuoka / Kyushu', lat: 33.5902, lng: 130.4207 },
  { id: 'sapporo', zh: '札幌 / 北海道', ja: '札幌・北海道', en: 'Sapporo / Hokkaido', lat: 43.0618, lng: 141.3545 },
];

export default function SmartFinderView({
  lang,
  prefectures,
  onInspectOnMap,
  onCompareTop,
}) {
  const L = normalizeLang(lang);
  const [mode, setMode] = useState('calc'); // 'calc' | 'weights'
  const [rentBudget, setRentBudget] = useState(85000); // JPY/month 1LDK
  const [workHubId, setWorkHubId] = useState('tokyo');
  const [maxSeismic, setMaxSeismic] = useState(85);

  const [weights, setWeights] = useState({
    affordability: 75,
    rail: 85,
    income: 60,
    nature: 65,
    medical: 60,
    safety: 80,
  });

  const presets = [
    { id: 'career', zh: '🚅 首都圈/都會通勤', ja: '🚅 都市圏通勤', en: 'Urban Career', w: { affordability: 45, rail: 100, income: 95, nature: 25, medical: 55, safety: 60 } },
    { id: 'value', zh: '💴 高性價比低租金', ja: '💴 家賃コスパ', en: 'Best Value', w: { affordability: 100, rail: 70, income: 55, nature: 60, medical: 65, safety: 70 } },
    { id: 'remote', zh: '🌲 自然溫泉慢活/遠距', ja: '🌲 自然・リモート', en: 'Nature & Remote', w: { affordability: 80, rail: 50, income: 40, nature: 100, medical: 75, safety: 85 } },
    { id: 'medical', zh: '🏥 安心醫療低震災', ja: '🏥 医療・防災安心', en: 'Low Quake & Med', w: { affordability: 65, rail: 65, income: 55, nature: 70, medical: 95, safety: 100 } },
  ];

  const hub = WORK_HUBS.find((h) => h.id === workHubId) || WORK_HUBS[0];

  const ranked = useMemo(() => {
    const maxInc = Math.max(...prefectures.map((p) => p.medianIncome));
    const minRent = Math.min(...prefectures.map((p) => p.rent1LDK));
    const maxRent = Math.max(...prefectures.map((p) => p.rent1LDK));

    return prefectures
      .map((p) => {
        const distKm = haversineKm([p.lat, p.lng], [hub.lat, hub.lng]);
        const afford = 100 - ((p.rent1LDK - minRent) / (maxRent - minRent)) * 100;
        const incNorm = (p.medianIncome / maxInc) * 100;
        const medNorm = Math.min(100, (p.hospitalBeds / 250) * 100);
        const safetyNorm = 100 - p.seismicRisk;

        if (mode === 'calc') {
          const rentDiff = rentBudget - p.rent1LDK;
          const budgetFit = rentDiff >= 0 ? 100 : Math.max(0, 100 + rentDiff / 500);
          const hubProx = Math.max(0, 100 - distKm * 0.12);
          const riskPenalty = p.seismicRisk > maxSeismic ? (p.seismicRisk - maxSeismic) * 2.5 : 0;
          const score = Math.max(
            0,
            Math.round(budgetFit * 0.42 + hubProx * 0.25 + p.railScore * 0.2 + p.livabilityScore * 0.13 - riskPenalty)
          );
          return { ...p, score, distKm, rentDiff };
        }

        const wSum = Object.values(weights).reduce((s, v) => s + v, 0) || 1;
        const score = Math.round(
          (afford * weights.affordability +
            p.railScore * weights.rail +
            incNorm * weights.income +
            p.greenForestPct * weights.nature +
            medNorm * weights.medical +
            safetyNorm * weights.safety) /
            wSum
        );
        return { ...p, score, distKm, rentDiff: rentBudget - p.rent1LDK };
      })
      .sort((a, b) => b.score - a.score);
  }, [prefectures, mode, rentBudget, hub, maxSeismic, weights]);

  return (
    <div className="page-scroll">
      <div className="page-container">
        <div className="page-header">
          <div>
            <h2 className="page-title">{tr(L, '日本智能選區與居住預算配對', '日本スマート居住エリア診断', 'Japan Smart Prefecture Finder')}</h2>
            <p className="page-desc">
              {tr(
                L,
                '依據日圓租金預算、核心工作圈距離、耐震安全與個人偏好權重，即時為全 47 都道府縣評分。',
                '家賃予算・主要都市圏との距離・耐震性・重視項目から全47都道府県を採点。',
                'Score all 47 prefectures by JPY rent budget, hub proximity, seismic risk & custom weights.'
              )}
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button type="button" className={`btn btn-sm ${mode === 'calc' ? 'btn-primary' : ''}`} onClick={() => setMode('calc')}>
              <Calculator size={13} /> {tr(L, '預算與距離配對', '家賃予算診断', 'Budget Calc')}
            </button>
            <button type="button" className={`btn btn-sm ${mode === 'weights' ? 'btn-primary' : ''}`} onClick={() => setMode('weights')}>
              <Sliders size={13} /> {tr(L, '偏好權重滑桿', '重み付け調整', 'Weights')}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => onCompareTop(ranked.slice(0, 3).map((r) => r.id))}>
              <GitCompareArrows size={13} /> {tr(L, '比較前3名', '上位3件を比較', 'Compare Top 3')}
            </button>
          </div>
        </div>

        <div className="panel" style={{ padding: 14 }}>
          {mode === 'calc' ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                  {tr(L, `1LDK 月租上限：${formatJpy(rentBudget)}`, `1LDK 家賃上限：${formatJpy(rentBudget)}`, `Max 1LDK Rent: ${formatJpy(rentBudget)}`)}
                </div>
                <input type="range" min={45000} max={140000} step={5000} value={rentBudget} onChange={(e) => setRentBudget(Number(e.target.value))} style={{ width: '100%' }} />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>{tr(L, '優先通勤核心圈', '希望都市圏', 'Target Core Hub')}</div>
                <select className="slot-select" value={workHubId} onChange={(e) => setWorkHubId(e.target.value)}>
                  {WORK_HUBS.map((h) => (
                    <option key={h.id} value={h.id}>{pickName(h, L)}</option>
                  ))}
                </select>
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                  {tr(L, `地震警戒容許上限：${maxSeismic}`, `許容地震リスク上限：${maxSeismic}`, `Max Seismic Index: ${maxSeismic}`)}
                </div>
                <input type="range" min={50} max={95} step={5} value={maxSeismic} onChange={(e) => setMaxSeismic(Number(e.target.value))} style={{ width: '100%' }} />
              </div>
            </div>
          ) : (
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                {presets.map((pr) => (
                  <button key={pr.id} type="button" className="pill-btn" onClick={() => setWeights(pr.w)}>
                    <Sparkles size={11} /> {pickName(pr, L)}
                  </button>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
                {[
                  ['affordability', '低租金負擔', '家賃の安さ', 'Affordability'],
                  ['rail', '新幹線/鐵路網', '新幹線・鉄道網', 'Rail Access'],
                  ['income', '薪資收入水準', '所得水準', 'Income'],
                  ['nature', '森林自然綠化', '森林・自然', 'Nature'],
                  ['medical', '醫療病床量能', '医療体制', 'Medical'],
                  ['safety', '低地震風險', '地震安全性', 'Low Seismic'],
                ].map(([k, zh, ja, en]) => (
                  <div key={k}>
                    <div style={{ fontSize: 11.5, fontWeight: 600 }}>{tr(L, zh, ja, en)}: {weights[k]}%</div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={weights[k]}
                      onChange={(e) => setWeights((prev) => ({ ...prev, [k]: Number(e.target.value) }))}
                      style={{ width: '100%' }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
          {ranked.slice(0, 12).map((p, idx) => {
            const reg = REGION_BY_ID[p.regionId];
            return (
              <div key={p.id} className="panel" style={{ padding: 12, display: 'flex', flexDirection: 'column', height: '100%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="num" style={{ fontSize: 11, fontWeight: 800, color: idx < 3 ? '#0b5cab' : '#64748b' }}>
                    #{idx + 1} · {reg ? (L === 'en' ? reg.name_en : L === 'ja' ? zhToJaText(reg.name_zh) : reg.name_zh) : ''}
                  </span>
                  <span className="num" style={{ background: '#eff6ff', color: '#0b5cab', fontWeight: 800, fontSize: 12, padding: '2px 8px', borderRadius: 999 }}>
                    {p.score} {tr(L, '分', '点', 'pts')}
                  </span>
                </div>
                <div style={{ fontSize: 15, fontWeight: 800, marginTop: 4 }}>
                  {L === 'en' ? p.name_en : L === 'ja' ? zhToJaText(p.name_zh) : p.name_zh}
                </div>
                <div style={{ fontSize: 11.5, color: '#475569', marginTop: 2 }}>
                  {L === 'en' ? p.highlights_en : L === 'ja' ? zhToJaText(p.highlights_zh) : p.highlights_zh}
                </div>
                <div className="num" style={{ fontSize: 11, color: '#334155', marginTop: 6 }}>
                  1LDK {formatJpy(p.rent1LDK)} · {tr(L, '鐵路', '鉄道', 'Rail')} {p.railScore} · {tr(L, '震災', '地震', 'Seismic')} {p.seismicRisk}
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'auto', paddingTop: 10 }}>
                  <button type="button" className="btn btn-sm" onClick={() => onInspectOnMap(p.id)}>
                    <MapPin size={11} /> {tr(L, '在地圖檢視', '地図で確認', 'Inspect on Map')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
