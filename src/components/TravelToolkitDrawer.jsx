import { useMemo, useState } from 'react';
import { Calculator, Coins, Fuel, MapPin, TrainFront, X, Zap } from 'lucide-react';
import { JP_POWER_GRIDS } from '../data/jpData';
import { REGIONAL_FUEL_PRICES } from '../data/jpExtendedData';
import { formatJpy } from '../utils/metrics';
import { normalizeLang, pickName, tr } from '../utils/i18n';
import { formatIsoToJst } from '../utils/jpRailTimetable';

const CURRENCIES = [
  { code: 'HKD', symbol: 'HK$', labelZh: '港幣 HKD', labelJa: '香港ドル HKD', labelEn: 'HKD' },
  { code: 'TWD', symbol: 'NT$', labelZh: '台幣 TWD', labelJa: '台湾ドル TWD', labelEn: 'TWD' },
  { code: 'USD', symbol: '$', labelZh: '美元 USD', labelJa: '米ドル USD', labelEn: 'USD' },
  { code: 'CNY', symbol: '¥', labelZh: '人民幣 CNY', labelJa: '人民元 CNY', labelEn: 'CNY' },
  { code: 'SGD', symbol: 'S$', labelZh: '新加坡幣 SGD', labelJa: 'シンガポールドル SGD', labelEn: 'SGD' },
  { code: 'EUR', symbol: '€', labelZh: '歐元 EUR', labelJa: 'ユーロ EUR', labelEn: 'EUR' },
  { code: 'KRW', symbol: '₩', labelZh: '韓元 KRW', labelJa: '韓国ウォン KRW', labelEn: 'KRW' },
  { code: 'GBP', symbol: '£', labelZh: '英鎊 GBP', labelJa: '英ポンド GBP', labelEn: 'GBP' },
];

const JR_LEGS = [
  { id: 'tyo_kyo', zh: '東京 ↔ 京都 (單程)', ja: '東京 ↔ 京都 (片道)', en: 'Tokyo – Kyoto', jpy: 14170 },
  { id: 'tyo_osa', zh: '東京 ↔ 新大阪 (單程)', ja: '東京 ↔ 新大阪 (片道)', en: 'Tokyo – Shin-Osaka', jpy: 14720 },
  { id: 'osa_hir', zh: '新大阪 ↔ 廣島 (單程)', ja: '新大阪 ↔ 広島 (片道)', en: 'Osaka – Hiroshima', jpy: 10630 },
  { id: 'osa_fuk', zh: '新大阪 ↔ 博多 (單程)', ja: '新大阪 ↔ 博多 (片道)', en: 'Osaka – Hakata', jpy: 15600 },
  { id: 'tyo_sdj', zh: '東京 ↔ 仙台 (單程)', ja: '東京 ↔ 仙台 (片道)', en: 'Tokyo – Sendai', jpy: 11410 },
  { id: 'tyo_hkd', zh: '東京 ↔ 新函館北斗 (單程)', ja: '東京 ↔ 新函館北斗 (片道)', en: 'Tokyo – Shin-Hakodate', jpy: 23430 },
  { id: 'tyo_knz', zh: '東京 ↔ 金澤 (單程)', ja: '東京 ↔ 金沢 (片道)', en: 'Tokyo – Kanazawa', jpy: 14380 },
  { id: 'fuk_kgj', zh: '博多 ↔ 鹿兒島中央 (單程)', ja: '博多 ↔ 鹿児島中央 (片道)', en: 'Hakata – Kagoshima', jpy: 10640 },
  { id: 'nrt_tyo', zh: "成田機場 N'EX (來回)", ja: "成田空港 N'EX (往復)", en: 'Narita Express Roundtrip', jpy: 6140 },
  { id: 'kix_kyo', zh: '關空特急 Haruka (大阪/京都單程)', ja: '関空特急はるか (片道)', en: 'Haruka Express', jpy: 3440 },
];

export default function TravelToolkitDrawer({
  lang,
  jpyRates,
  cityLive,
  onFocusPoi,
  onEnableLayer,
  onClose,
}) {
  const L = normalizeLang(lang);
  const [tab, setTab] = useState('fx'); // 'fx' | 'jrpass' | 'power_fuel'
  const [jpyAmount, setJpyAmount] = useState(22000);
  const [taxIncluded, setTaxIncluded] = useState(true);
  const [targetCurr, setTargetCurr] = useState('HKD');
  const [selectedLegs, setSelectedLegs] = useState(['tyo_osa', 'tyo_osa', 'osa_hir', 'osa_hir']);

  const fxSource = jpyRates?.rates ? jpyRates : cityLive?.jpyRates;
  const rates = fxSource?.rates || {};
  const fxUpdatedJst = fxSource?.updatedAt ? formatIsoToJst(fxSource.updatedAt, { withDate: true }) : '';
  const rate = rates[targetCurr] || (targetCurr === 'HKD' ? 0.05 : targetCurr === 'TWD' ? 0.21 : 0.0065);
  const currMeta = CURRENCIES.find((c) => c.code === targetCurr) || CURRENCIES[0];

  const taxFreeEligible = jpyAmount >= 5500;
  const taxFreeJpy = taxIncluded && taxFreeEligible ? Math.round(jpyAmount / 1.1) : jpyAmount;
  const convertedGross = (jpyAmount * rate).toFixed(2);
  const convertedTaxFree = (taxFreeJpy * rate).toFixed(2);

  const singleTotalJpy = useMemo(
    () =>
      selectedLegs.reduce((sum, lid) => {
        const leg = JR_LEGS.find((l) => l.id === lid);
        return sum + (leg ? leg.jpy : 0);
      }, 0),
    [selectedLegs]
  );

  const tepco = cityLive?.tepcoPower;

  return (
    <aside className="inspector" aria-label="Japan Travel, FX, JR Pass & Power Grid Toolkit">
      <div className="sheet-handle" />
      <div className="inspector-header">
        <div className="inspector-breadcrumb">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#0b5cab', fontWeight: 700 }}>
            <Calculator size={13} />
            {tr(L, '日圓匯率免稅 · JR Pass 試算 · 全國電力油價', '円換算免税・JRパス試算・電力・燃価', 'JPY FX · JR Pass ROI · Power & Fuel')}
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '2px 5px' }}>
            <X size={14} />
          </button>
        </div>

        <h2 className="inspector-title" style={{ fontSize: 16 }}>
          {tr(L, '💴 日本實用工具箱（匯率・Pass・電力油價）', '💴 日本トラベルツール（為替・JRパス・電力）', '💴 Japan Live Toolkit (FX · JR · Grid)')}
        </h2>

        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 8 }}>
          {[
            { id: 'fx', zh: '匯率/10%免稅', ja: '為替・10%免税', en: 'FX & Tax-Free' },
            { id: 'jrpass', zh: 'JR Pass 划不划算', ja: 'JRパス損益', en: 'JR Pass ROI' },
            { id: 'power_fuel', zh: '電力電網 & 油價', ja: '電力網・ガソリン', en: 'Power & Fuel' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              className={`pill-btn ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
              style={{ fontSize: 10.6, padding: '2px 8px' }}
            >
              {tr(L, t.zh, t.ja, t.en)}
            </button>
          ))}
        </div>
      </div>

      <div className="inspector-body">
        {tab === 'fx' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="stat-card" style={{ padding: 11 }}>
              <div className="stat-card-label">{tr(L, '即時輸入日圓消費額 (JPY)', '日本円金額を入力 (JPY)', 'Enter JPY Amount')}</div>
              <input
                type="number"
                className="search-input"
                style={{ paddingLeft: 10, marginTop: 5, fontWeight: 700 }}
                value={jpyAmount}
                onChange={(e) => setJpyAmount(Math.max(0, Number(e.target.value) || 0))}
              />
              <div style={{ display: 'flex', gap: 6, marginTop: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <select className="slot-select" value={targetCurr} onChange={(e) => setTargetCurr(e.target.value)} style={{ flex: 1 }}>
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {tr(L, c.labelZh, c.labelJa, c.labelEn)}
                    </option>
                  ))}
                </select>
                <label style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <input type="checkbox" checked={taxIncluded} onChange={(e) => setTaxIncluded(e.target.checked)} />
                  {tr(L, '輸入為含稅價(10%)', '税込価格(10%)として入力', 'Tax-Incl (10%)')}
                </label>
              </div>
            </div>

            <div className="stat-grid">
              <div className="stat-card">
                <div className="stat-card-label">{tr(L, '一般含稅折合', '税込換算', 'Standard Total')}</div>
                <div className="stat-card-val num">
                  {currMeta.symbol} {convertedGross}
                </div>
                <div className="stat-card-meta num">100 JPY ≈ {(100 * rate).toFixed(2)} {targetCurr}</div>
              </div>
              <div className="stat-card" style={{ borderColor: taxFreeEligible ? '#86efac' : '#e2e8f0', background: taxFreeEligible ? '#f0fdf4' : '#ffffff' }}>
                <div className="stat-card-label">{tr(L, '免稅實付 (滿¥5,500)', '免税実払 (¥5,500〜)', 'Tax-Free (Min ¥5,500)')}</div>
                <div className="stat-card-val num" style={{ color: taxFreeEligible ? '#15803d' : '#64748b' }}>
                  {currMeta.symbol} {convertedTaxFree}
                </div>
                <div className="stat-card-meta">
                  {taxFreeEligible
                    ? tr(
                        L,
                        `¥${taxFreeJpy.toLocaleString()} (省 ¥${(jpyAmount - taxFreeJpy).toLocaleString()})`,
                        `¥${taxFreeJpy.toLocaleString()} (¥${(jpyAmount - taxFreeJpy).toLocaleString()}お得)`,
                        `¥${taxFreeJpy.toLocaleString()} (saves ¥${(jpyAmount - taxFreeJpy).toLocaleString()})`
                      )
                    : tr(L, '未達免稅門檻', '免税対象額未満', 'Below ¥5,500')}
                </div>
              </div>
            </div>

            <div className="stat-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <div className="stat-card-label" style={{ margin: 0 }}>
                  <Coins size={11} style={{ verticalAlign: 'middle' }} />{' '}
                  {tr(L, '主要貨幣即時匯率 (每 ¥1,000)', '主要通貨為替レート (¥1,000あたり)', 'Live Rates per ¥1,000')}
                </div>
                {fxUpdatedJst && <span className="num" style={{ fontSize: 10, color: '#64748b' }}>{fxUpdatedJst}</span>}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6, marginTop: 6 }}>
                {CURRENCIES.map((c) => (
                  <div key={c.code} className="num" style={{ fontSize: 11.5, display: 'flex', justifyContent: 'space-between', background: '#f8fafc', padding: '4px 7px', borderRadius: 5 }}>
                    <span>{c.code}</span>
                    <strong>{rates[c.code] ? `${c.symbol}${(rates[c.code] * 1000).toFixed(2)}` : '—'}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'jrpass' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="stat-card" style={{ padding: 10 }}>
              <div className="stat-card-label">{tr(L, '點選行程段數（可重複加入代表來回）', '乗車区間を選択（複数回クリックで往復計算）', 'Add Rail Legs to Estimate')}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                {JR_LEGS.map((leg) => (
                  <button
                    key={leg.id}
                    type="button"
                    className="pill-btn"
                    style={{ fontSize: 10.5 }}
                    onClick={() => setSelectedLegs((prev) => [...prev, leg.id])}
                  >
                    + {tr(L, leg.zh.replace(' (單程)', ''), leg.ja.replace(' (片道)', ''), leg.en)}
                  </button>
                ))}
              </div>
            </div>

            <div className="stat-card" style={{ padding: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 700 }}>
                  {tr(L, `已選 ${selectedLegs.length} 程總單買票價`, `${selectedLegs.length}区間合計運賃`, `${selectedLegs.length} Legs Total`)}
                </span>
                <button type="button" className="btn btn-sm" style={{ padding: '1px 6px', fontSize: 10.5 }} onClick={() => setSelectedLegs([])}>
                  {tr(L, '清空', 'クリア', 'Clear')}
                </button>
              </div>
              <div className="num" style={{ fontSize: 20, fontWeight: 800, color: '#0b5cab', marginTop: 4 }}>
                {formatJpy(singleTotalJpy)}
              </div>
              <div style={{ fontSize: 11.8, fontWeight: 700, marginTop: 5, color: singleTotalJpy >= 50000 ? '#15803d' : '#b45309' }}>
                {singleTotalJpy >= 50000
                  ? tr(
                      L,
                      `✅ 超過全國版 7 日券 (¥50,000)，可省 ¥${(singleTotalJpy - 50000).toLocaleString()}（建議搭配區域 Pass 更省！）`,
                      `✅ 全国版JRパス7日間(¥50,000)より ¥${(singleTotalJpy - 50000).toLocaleString()} お得です！`,
                      `Worth 7-Day JR Pass (saves ¥${(singleTotalJpy - 50000).toLocaleString()})`
                    )
                  : tr(
                      L,
                      `💡 單買車票或買區域 JR Pass 比全國 7 日券 (¥50,000) 更省 ¥${(50000 - singleTotalJpy).toLocaleString()}`,
                      `💡 個別購入または地域パスの方が全国7日間(¥50,000)より ¥${(50000 - singleTotalJpy).toLocaleString()} 安くなります`,
                      `Single tickets / Regional Pass cheaper than 7-Day Pass (¥50,000) by ¥${(50000 - singleTotalJpy).toLocaleString()}`
                    )}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 7 }}>
                {selectedLegs.map((lid, idx) => {
                  const leg = JR_LEGS.find((l) => l.id === lid);
                  return (
                    <button
                      key={`${lid}-${idx}`}
                      type="button"
                      className="pill-btn active"
                      style={{ fontSize: 10 }}
                      onClick={() => setSelectedLegs((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <TrainFront size={10} /> {tr(L, leg?.zh.split(' ')[0], leg?.ja.split(' ')[0], leg?.en)} ✕
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {tab === 'power_fuel' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {tepco && (
              <div className="stat-card" style={{ borderLeft: '4px solid #eab308' }}>
                <div className="stat-card-label">
                  <Zap size={11} style={{ verticalAlign: 'middle' }} />{' '}
                  {tr(L, '東京電力 TEPCO 實時電力需給', '東京電力TEPCO 電力需給状況', 'TEPCO Grid Demand')} ({formatIsoToJst(tepco.updatedAt, { withDate: true })})
                </div>
                <div className="stat-grid" style={{ marginTop: 6 }}>
                  <div>
                    <div style={{ fontSize: 10.5, color: '#64748b' }}>ピーク供給力 / 予想最大</div>
                    <div className="num" style={{ fontSize: 14, fontWeight: 800 }}>
                      {tepco.peakSupplyManKw} / {tepco.peakDemandManKw} {tr(L, '萬kW', '万kW', '0k kW')}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 10.5, color: '#64748b' }}>{tr(L, '使用率 / 預備率', '使用率 / 予備率', 'Usage / Reserve')}</div>
                    <div className="num" style={{ fontSize: 14, fontWeight: 800, color: tepco.usagePct >= 92 ? '#dc2626' : '#15803d' }}>
                      {tepco.usagePct}% ({tr(L, `餘 ${tepco.reservePct}%`, `予備 ${tepco.reservePct}%`, `${tepco.reservePct}% res`)})
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="stat-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span className="stat-card-label">{tr(L, '日本 10 大地域電網 (50Hz/60Hz)', '全国10電力エリア (50Hz/60Hz)', '10 Regional Power Grids')}</span>
                <button type="button" className="btn btn-sm" style={{ padding: '1px 6px', fontSize: 10 }} onClick={() => onEnableLayer?.('power_grid')}>
                  {tr(L, '顯示地圖', '地図表示', 'Map')}
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {JP_POWER_GRIDS.map((g) => (
                  <div key={g.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5 }}>
                    <span>
                      <strong>{pickName(g, L)}</strong>{' '}
                      <span className="num" style={{ fontSize: 10, background: g.freq === '50 Hz' ? '#eff6ff' : '#fff7ed', color: g.freq === '50 Hz' ? '#0b5cab' : '#ea580c', padding: '0 4px', borderRadius: 4 }}>
                        {g.freq}
                      </span>
                    </span>
                    <button type="button" className="btn btn-sm" style={{ padding: '1px 6px', fontSize: 10 }} onClick={() => onFocusPoi({ ...g, category: 'power_grid' }, 'power_grid')}>
                      <MapPin size={10} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-card-label">
                <Fuel size={11} style={{ verticalAlign: 'middle' }} /> {tr(L, '日本八大地區參考油價 (JPY/公升)', '地域別ガソリン参考価格 (円/L)', 'Regional Petrol Benchmark (JPY/L)')}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 5, marginTop: 6 }}>
                {Object.entries(REGIONAL_FUEL_PRICES).map(([reg, pr]) => (
                  <div key={reg} className="num" style={{ fontSize: 11, background: '#f8fafc', padding: '4px 6px', borderRadius: 5 }}>
                    <strong>{reg.toUpperCase()}</strong>: Reg ¥{pr.reg} / Hi ¥{pr.hi}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
