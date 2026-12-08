import { useMemo } from 'react';
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  RadialLinearScale,
  Tooltip,
} from 'chart.js';
import { Bar, Radar } from 'react-chartjs-2';
import { MapPin, X } from 'lucide-react';
import { REGION_BY_ID } from '../data/jpData';
import { formatJpy } from '../utils/metrics';

ChartJS.register(RadialLinearScale, PointElement, LineElement, Filler, Tooltip, Legend, CategoryScale, LinearScale, BarElement);

const COMPARE_COLORS = ['#0b5cab', '#dc2626', '#0d9488', '#7c3aed'];

export default function ComparisonView({
  lang,
  prefectures,
  compareIds,
  setCompareIds,
  onInspectOnMap,
}) {
  const isZh = lang === 'zh';

  const entities = useMemo(
    () => compareIds.map((id) => prefectures.find((p) => p.id === id)).filter(Boolean),
    [compareIds, prefectures]
  );

  const radarData = useMemo(() => {
    const maxIncome = Math.max(...prefectures.map((p) => p.medianIncome));
    const maxTour = Math.max(...prefectures.map((p) => p.inboundTourists));
    return {
      labels: isZh
        ? ['宜居綜合', '鐵路新幹線', '家戶年收', '森林綠化', '醫療病床', '觀光熱度']
        : ['Livability', 'Rail Score', 'Income', 'Forest %', 'Medical', 'Tourism'],
      datasets: entities.map((e, i) => ({
        label: isZh ? e.name_zh : e.name_en,
        borderColor: COMPARE_COLORS[i % COMPARE_COLORS.length],
        backgroundColor: `${COMPARE_COLORS[i % COMPARE_COLORS.length]}22`,
        borderWidth: 2,
        data: [
          e.livabilityScore,
          e.railScore,
          Math.round((e.medianIncome / maxIncome) * 100),
          e.greenForestPct,
          Math.min(100, Math.round((e.hospitalBeds / 260) * 100)),
          Math.round((e.inboundTourists / maxTour) * 100),
        ],
      })),
    };
  }, [entities, prefectures, isZh]);

  const barData = useMemo(
    () => ({
      labels: entities.map((e) => (isZh ? e.name_zh : e.name_en)),
      datasets: [
        {
          label: isZh ? '1LDK 月租 (千円)' : '1LDK Rent (k JPY)',
          data: entities.map((e) => Math.round(e.rent1LDK / 1000)),
          backgroundColor: '#7c3aed',
        },
        {
          label: isZh ? '家戶年收 (萬円)' : 'Income (10k JPY)',
          data: entities.map((e) => e.medianIncome),
          backgroundColor: '#0b5cab',
        },
        {
          label: isZh ? '地震風險指數' : 'Seismic Risk',
          data: entities.map((e) => e.seismicRisk),
          backgroundColor: '#dc2626',
        },
      ],
    }),
    [entities, isZh]
  );

  const updateSlot = (idx, nextId) => {
    const val = Number(nextId);
    setCompareIds((prev) => prev.map((id, i) => (i === idx ? val : id)));
  };

  return (
    <div className="page-scroll">
      <div className="page-container">
        <div className="page-header">
          <div>
            <h2 className="page-title">{isZh ? '47 都道府縣多維度對比分析' : 'Multi-Prefecture Comparison'}</h2>
            <p className="page-desc">
              {isZh ? '自由切換東京、大阪、北海道、京都、福岡或任何縣市，比較實時氣象、交通、物價與防災指標。' : 'Compare demographics, rent, transit, seismic risk & live weather across Japanese prefectures.'}
            </p>
          </div>
          {compareIds.length < 4 && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                const candidate = prefectures.find((p) => !compareIds.includes(p.id));
                if (candidate) setCompareIds((prev) => [...prev, candidate.id]);
              }}
            >
              + {isZh ? '新增對比縣市' : 'Add Prefecture'}
            </button>
          )}
        </div>

        <div className="compare-slots">
          {compareIds.map((pid, idx) => {
            const p = prefectures.find((x) => x.id === pid);
            return (
              <div key={`${pid}-${idx}`} className="compare-slot" style={{ borderTop: `3px solid ${COMPARE_COLORS[idx % COMPARE_COLORS.length]}` }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <select className="slot-select" value={pid} onChange={(e) => updateSlot(idx, e.target.value)}>
                    {prefectures.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.code} {isZh ? pr.name_zh : pr.name_en}
                      </option>
                    ))}
                  </select>
                  {compareIds.length > 2 && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '4px 6px' }}
                      onClick={() => setCompareIds((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
                {p && (
                  <div style={{ marginTop: 8, fontSize: 11.5, color: '#475569', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>{REGION_BY_ID[p.regionId]?.name_zh} · {p.liveTemp != null ? `${p.liveTemp.toFixed(1)}°C` : '—'}</span>
                    <button type="button" className="btn btn-sm" style={{ padding: '2px 7px', fontSize: 10.5 }} onClick={() => onInspectOnMap(p.id)}>
                      <MapPin size={10} /> {isZh ? '地圖' : 'Map'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="charts-two-col">
          <div className="panel chart-box">
            <div className="panel-header">
              <div className="panel-title">{isZh ? '六維宜居與基建雷達圖' : '6-Axis Composite Radar'}</div>
            </div>
            <div style={{ height: 300 }}>
              <Radar data={radarData} options={{ responsive: true, maintainAspectRatio: false, scales: { r: { min: 0, max: 100 } } }} />
            </div>
          </div>

          <div className="panel chart-box">
            <div className="panel-header">
              <div className="panel-title">{isZh ? '年收・租金・地震警戒對比' : 'Income, Rent & Seismic Risk'}</div>
            </div>
            <div style={{ height: 300 }}>
              <Bar data={barData} options={{ responsive: true, maintainAspectRatio: false }} />
            </div>
          </div>
        </div>

        <div className="panel" style={{ marginTop: 14 }}>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isZh ? '指標項目' : 'Indicator'}</th>
                  {entities.map((e) => (
                    <th key={e.id}>{isZh ? e.name_zh : e.name_en}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{isZh ? '實時氣溫 / AQI' : 'Live Temp / AQI'}</td>
                  {entities.map((e) => (
                    <td key={e.id} className="num">
                      {e.liveTemp != null ? `${e.liveTemp.toFixed(1)}°C` : '—'} / {e.liveAqi != null ? Math.round(e.liveAqi) : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>{isZh ? '總人口' : 'Population'}</td>
                  {entities.map((e) => <td key={e.id} className="num">{(e.population / 10000).toFixed(1)}萬</td>)}
                </tr>
                <tr>
                  <td>{isZh ? '家戶年收中位' : 'Median Income'}</td>
                  {entities.map((e) => <td key={e.id} className="num">¥{e.medianIncome}萬</td>)}
                </tr>
                <tr>
                  <td>{isZh ? '1LDK 月租行情' : '1LDK Rent'}</td>
                  {entities.map((e) => <td key={e.id} className="num">{formatJpy(e.rent1LDK)}</td>)}
                </tr>
                <tr>
                  <td>{isZh ? '住宅地價平均' : 'Land Price'}</td>
                  {entities.map((e) => <td key={e.id} className="num">¥{e.landPrice}萬/m²</td>)}
                </tr>
                <tr>
                  <td>{isZh ? '高齡化率 (65+)' : 'Aging Rate'}</td>
                  {entities.map((e) => <td key={e.id} className="num">{e.agingRate}%</td>)}
                </tr>
                <tr>
                  <td>{isZh ? '鐵路便利 / 宜居分' : 'Rail / Livability'}</td>
                  {entities.map((e) => <td key={e.id} className="num">{e.railScore} / {e.livabilityScore}</td>)}
                </tr>
                <tr>
                  <td>{isZh ? '地震警戒指數' : 'Seismic Risk'}</td>
                  {entities.map((e) => <td key={e.id} className="num">{e.seismicRisk}/100</td>)}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
