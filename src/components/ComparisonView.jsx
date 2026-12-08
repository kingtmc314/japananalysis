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
import { normalizeLang, tr, zhToJaText } from '../utils/i18n';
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
  const L = normalizeLang(lang);

  const entities = useMemo(
    () => compareIds.map((id) => prefectures.find((p) => p.id === id)).filter(Boolean),
    [compareIds, prefectures]
  );

  const prefNameOf = (p) => (L === 'en' ? p.name_en : L === 'ja' ? zhToJaText(p.name_zh) : p.name_zh);

  const radarData = useMemo(() => {
    const maxIncome = Math.max(...prefectures.map((p) => p.medianIncome));
    const maxTour = Math.max(...prefectures.map((p) => p.inboundTourists));
    return {
      labels:
        L === 'en'
          ? ['Livability', 'Rail Score', 'Income', 'Forest %', 'Medical', 'Tourism']
          : L === 'ja'
          ? ['住みやすさ', '鉄道アクセス', '世帯年収', '森林率', '医療病床', '観光人気']
          : ['宜居綜合', '鐵路新幹線', '家戶年收', '森林綠化', '醫療病床', '觀光熱度'],
      datasets: entities.map((e, i) => ({
        label: L === 'en' ? e.name_en : L === 'ja' ? zhToJaText(e.name_zh) : e.name_zh,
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
  }, [entities, prefectures, L]);

  const barData = useMemo(
    () => ({
      labels: entities.map((e) => (L === 'en' ? e.name_en : L === 'ja' ? zhToJaText(e.name_zh) : e.name_zh)),
      datasets: [
        {
          label: tr(L, '1LDK 月租 (千円)', '1LDK 家賃 (千円)', '1LDK Rent (k JPY)'),
          data: entities.map((e) => Math.round(e.rent1LDK / 1000)),
          backgroundColor: '#7c3aed',
        },
        {
          label: tr(L, '家戶年收 (萬円)', '世帯年収 (万円)', 'Income (10k JPY)'),
          data: entities.map((e) => e.medianIncome),
          backgroundColor: '#0b5cab',
        },
        {
          label: tr(L, '地震風險指數', '地震リスク指数', 'Seismic Risk'),
          data: entities.map((e) => e.seismicRisk),
          backgroundColor: '#dc2626',
        },
      ],
    }),
    [entities, L]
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
            <h2 className="page-title">{tr(L, '47 都道府縣多維度對比分析', '47都道府県 多角的比較分析', 'Multi-Prefecture Comparison')}</h2>
            <p className="page-desc">
              {tr(
                L,
                '自由切換東京、大阪、北海道、京都、福岡或任何縣市，比較實時氣象、交通、物價與防災指標。',
                '東京・大阪・北海道・京都・福岡など、気象・交通・家賃・防災指標を比較できます。',
                'Compare demographics, rent, transit, seismic risk & live weather across Japanese prefectures.'
              )}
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
              + {tr(L, '新增對比縣市', '都道府県を追加', 'Add Prefecture')}
            </button>
          )}
        </div>

        <div className="compare-slots">
          {compareIds.map((pid, idx) => {
            const p = prefectures.find((x) => x.id === pid);
            const reg = p ? REGION_BY_ID[p.regionId] : null;
            return (
              <div key={`${pid}-${idx}`} className="compare-slot" style={{ borderTop: `3px solid ${COMPARE_COLORS[idx % COMPARE_COLORS.length]}` }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <select className="slot-select" value={pid} onChange={(e) => updateSlot(idx, e.target.value)}>
                    {prefectures.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.code} {prefNameOf(pr)}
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
                    <span>{reg ? (L === 'en' ? reg.name_en : L === 'ja' ? zhToJaText(reg.name_zh) : reg.name_zh) : ''} · {p.liveTemp != null ? `${p.liveTemp.toFixed(1)}°C` : '—'}</span>
                    <button type="button" className="btn btn-sm" style={{ padding: '2px 7px', fontSize: 10.5 }} onClick={() => onInspectOnMap(p.id)}>
                      <MapPin size={10} /> {tr(L, '地圖', '地図', 'Map')}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="charts-two-col">
          <div className="panel">
            <div className="panel-header">
              <div className="panel-title">{tr(L, '六維宜居與基建雷達圖', '6軸 住みやすさ・インフラ レーダー', '6-Axis Composite Radar')}</div>
            </div>
            <div className="chart-box">
              <Radar data={radarData} options={{ responsive: true, maintainAspectRatio: false, scales: { r: { min: 0, max: 100 } } }} />
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div className="panel-title">{tr(L, '年收・租金・地震警戒對比', '年収・家賃・地震リスク比較', 'Income, Rent & Seismic Risk')}</div>
            </div>
            <div className="chart-box">
              <Bar data={barData} options={{ responsive: true, maintainAspectRatio: false }} />
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{tr(L, '指標項目', '指標項目', 'Indicator')}</th>
                  {entities.map((e) => (
                    <th key={e.id}>{prefNameOf(e)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{tr(L, '實時氣溫 / AQI', '現在気温 / AQI', 'Live Temp / AQI')}</td>
                  {entities.map((e) => (
                    <td key={e.id} className="num">
                      {e.liveTemp != null ? `${e.liveTemp.toFixed(1)}°C` : '—'} / {e.liveAqi != null ? Math.round(e.liveAqi) : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>{tr(L, '總人口', '総人口', 'Population')}</td>
                  {entities.map((e) => <td key={e.id} className="num">{(e.population / 10000).toFixed(1)}{tr(L, '萬', '万', '0k')}</td>)}
                </tr>
                <tr>
                  <td>{tr(L, '家戶年收中位', '世帯年収中央値', 'Median Income')}</td>
                  {entities.map((e) => <td key={e.id} className="num">¥{e.medianIncome}{tr(L, '萬', '万円', '0k')}</td>)}
                </tr>
                <tr>
                  <td>{tr(L, '1LDK 月租行情', '1LDK 家賃', '1LDK Rent')}</td>
                  {entities.map((e) => <td key={e.id} className="num">{formatJpy(e.rent1LDK)}</td>)}
                </tr>
                <tr>
                  <td>{tr(L, '住宅地價平均', '住宅地価平均', 'Land Price')}</td>
                  {entities.map((e) => <td key={e.id} className="num">¥{e.landPrice}{tr(L, '萬/m²', '万円/m²', '0k/m²')}</td>)}
                </tr>
                <tr>
                  <td>{tr(L, '高齡化率 (65+)', '高齢化率 (65+)', 'Aging Rate')}</td>
                  {entities.map((e) => <td key={e.id} className="num">{e.agingRate}%</td>)}
                </tr>
                <tr>
                  <td>{tr(L, '鐵路便利 / 宜居分', '鉄道利便 / 住みやすさ', 'Rail / Livability')}</td>
                  {entities.map((e) => <td key={e.id} className="num">{e.railScore} / {e.livabilityScore}</td>)}
                </tr>
                <tr>
                  <td>{tr(L, '地震警戒指數', '地震警戒指数', 'Seismic Risk')}</td>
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
