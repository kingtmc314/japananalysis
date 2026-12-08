import { useMemo, useState } from 'react';
import { Chart as ChartJS, Legend, LinearScale, PointElement, Tooltip } from 'chart.js';
import { Scatter } from 'react-chartjs-2';
import { ArrowUpDown, MapPin } from 'lucide-react';
import { REGION_BY_ID } from '../data/jpData';
import { normalizeLang, tr, zhToJaText } from '../utils/i18n';
import { METRICS, getAqiBadgeStyle } from '../utils/metrics';

ChartJS.register(LinearScale, PointElement, Tooltip, Legend);

export default function AnalyticsView({
  lang,
  regions,
  prefectures,
  onInspectOnMap,
  onAddToCompare,
}) {
  const L = normalizeLang(lang);
  const [sortKey, setSortKey] = useState('medianIncome');
  const [sortDir, setSortDir] = useState('desc');
  const [xMetric, setXMetric] = useState('medianIncome');
  const [yMetric, setYMetric] = useState('rent1LDK');

  const sortedRows = useMemo(
    () =>
      [...prefectures].sort((a, b) => {
        const av = a[sortKey] ?? -Infinity;
        const bv = b[sortKey] ?? -Infinity;
        return sortDir === 'desc' ? bv - av : av - bv;
      }),
    [prefectures, sortKey, sortDir]
  );

  const handleSort = (key) => {
    if (sortKey === key) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const labelOfMetric = (m) => (L === 'en' ? m.label_en : L === 'ja' ? (m.label_ja || zhToJaText(m.label_zh)) : m.label_zh);

  const scatterData = useMemo(
    () => ({
      datasets: regions.map((reg) => ({
        label: L === 'en' ? reg.name_en : L === 'ja' ? zhToJaText(reg.name_zh) : reg.name_zh,
        backgroundColor: reg.color,
        pointRadius: 7,
        pointHoverRadius: 10,
        data: prefectures
          .filter((p) => p.regionId === reg.id && p[xMetric] != null && p[yMetric] != null)
          .map((p) => ({
            x: p[xMetric],
            y: p[yMetric],
            label: L === 'en' ? p.name_en : L === 'ja' ? zhToJaText(p.name_zh) : p.name_zh,
          })),
      })),
    }),
    [regions, prefectures, xMetric, yMetric, L]
  );

  const xDef = METRICS.find((m) => m.key === xMetric) || METRICS[9];
  const yDef = METRICS.find((m) => m.key === yMetric) || METRICS[11];

  return (
    <div className="page-scroll">
      <div className="page-container">
        <div className="page-header">
          <div>
            <h2 className="page-title">{tr(L, '47 都道府縣實時與社經統計分析', '47都道府県 気象・社会経済統計分析', '47-Prefecture Statistical & Live Analytics')}</h2>
            <p className="page-desc">
              {tr(
                L,
                '探索日本 8 地區 47 都道府縣之實時氣溫、AQI、家戶收入、1LDK租金、高齡化與震災指標分布。',
                '8地方47都道府県の気温・AQI・年収・1LDK家賃・高齢化率・地震リスクの相関分布を分析。',
                'Scatter correlation & sortable table across all 47 Japanese prefectures.'
              )}
            </p>
          </div>
        </div>

        <div className="panel" style={{ padding: 14 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginBottom: 12 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600 }}>
              <span>{tr(L, 'X軸：', 'X軸：', 'X:')}</span>
              <select className="slot-select" value={xMetric} onChange={(e) => setXMetric(e.target.value)} style={{ width: 'auto', minWidth: 168 }}>
                {METRICS.map((m) => (
                  <option key={m.key} value={m.key}>{labelOfMetric(m)}</option>
                ))}
              </select>
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600 }}>
              <span>{tr(L, 'Y軸：', 'Y軸：', 'Y:')}</span>
              <select className="slot-select" value={yMetric} onChange={(e) => setYMetric(e.target.value)} style={{ width: 'auto', minWidth: 168 }}>
                {METRICS.map((m) => (
                  <option key={m.key} value={m.key}>{labelOfMetric(m)}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="chart-box">
            <Scatter
              data={scatterData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  tooltip: {
                    callbacks: {
                      label: (ctx) => `${ctx.raw.label}: ${xDef.format(ctx.raw.x)} | ${yDef.format(ctx.raw.y)}`,
                    },
                  },
                },
                scales: {
                  x: { title: { display: true, text: labelOfMetric(xDef) } },
                  y: { title: { display: true, text: labelOfMetric(yDef) } },
                },
              }}
            />
          </div>
        </div>

        <div className="panel">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{tr(L, '都道府縣', '都道府県', 'Prefecture')}</th>
                  <th onClick={() => handleSort('liveTemp')}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>{tr(L, '實時氣溫', '現在気温', 'Temp')} <ArrowUpDown size={11} /></span></th>
                  <th onClick={() => handleSort('liveAqi')}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>AQI <ArrowUpDown size={11} /></span></th>
                  <th onClick={() => handleSort('population')}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>{tr(L, '人口', '人口', 'Pop')} <ArrowUpDown size={11} /></span></th>
                  <th onClick={() => handleSort('medianIncome')}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>{tr(L, '年收(萬¥)', '年収(万¥)', 'Income')} <ArrowUpDown size={11} /></span></th>
                  <th onClick={() => handleSort('rent1LDK')}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>{tr(L, '1LDK租金', '1LDK家賃', 'Rent')} <ArrowUpDown size={11} /></span></th>
                  <th onClick={() => handleSort('agingRate')}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>{tr(L, '高齡%', '高齢化%', 'Aging%')} <ArrowUpDown size={11} /></span></th>
                  <th onClick={() => handleSort('seismicRisk')}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>{tr(L, '震災分', '地震リスク', 'Seismic')} <ArrowUpDown size={11} /></span></th>
                  <th onClick={() => handleSort('livabilityScore')}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>{tr(L, '宜居分', '住みやすさ', 'Livability')} <ArrowUpDown size={11} /></span></th>
                  <th>{tr(L, '操作', '操作', 'Action')}</th>
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((p) => {
                  const ab = getAqiBadgeStyle(p.liveAqi);
                  const reg = REGION_BY_ID[p.regionId];
                  return (
                    <tr key={p.id}>
                      <td>
                        <strong>{L === 'en' ? p.name_en : L === 'ja' ? zhToJaText(p.name_zh) : p.name_zh}</strong>
                        <span style={{ fontSize: 10.5, color: '#64748b', marginLeft: 5 }}>
                          {reg ? (L === 'en' ? reg.name_en : L === 'ja' ? zhToJaText(reg.name_zh) : reg.name_zh) : ''}
                        </span>
                      </td>
                      <td className="num">{p.liveTemp != null ? `${p.liveTemp.toFixed(1)}°C` : '—'}</td>
                      <td>
                        <span style={{ background: ab.bg, color: ab.color, padding: '1px 5px', borderRadius: 4, fontSize: 10.5, fontWeight: 700 }}>
                          {ab.label}
                        </span>
                      </td>
                      <td className="num">{(p.population / 10000).toFixed(1)}{tr(L, '萬', '万', '0k')}</td>
                      <td className="num">¥{p.medianIncome}{tr(L, '萬', '万', '0k')}</td>
                      <td className="num">¥{p.rent1LDK.toLocaleString()}</td>
                      <td className="num">{p.agingRate}%</td>
                      <td className="num">{p.seismicRisk}</td>
                      <td className="num"><strong>{p.livabilityScore}</strong></td>
                      <td>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button type="button" className="btn btn-sm" style={{ padding: '2px 6px', fontSize: 10.5 }} onClick={() => onInspectOnMap(p.id)}>
                            <MapPin size={10} />
                          </button>
                          <button type="button" className="btn btn-sm" style={{ padding: '2px 6px', fontSize: 10.5 }} onClick={() => onAddToCompare(p.id)}>
                            +{tr(L, '對比', '比較', 'Cmp')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
