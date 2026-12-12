import { ArrowLeft, BarChart3, GitCompareArrows, ShieldAlert, Sliders } from 'lucide-react';
import { normalizeLang, tr } from '../utils/i18n';

const ANALYTICS_TABS = [
  {
    id: 'command',
    icon: ShieldAlert,
    color: '#dc2626',
    zh: '防災戰情中心',
    ja: '防災モニター本部',
    en: 'Disaster Command',
  },
  {
    id: 'compare',
    icon: GitCompareArrows,
    color: '#1d4ed8',
    zh: '47縣橫向比較',
    ja: '47都道府県比較',
    en: '47-Pref Compare',
  },
  {
    id: 'finder',
    icon: Sliders,
    color: '#059669',
    zh: '智能移居選區',
    ja: '最適地域診断',
    en: 'Smart Finder',
  },
  {
    id: 'analytics',
    icon: BarChart3,
    color: '#7c3aed',
    zh: '全國統計排名',
    ja: '全国統計・ランキング',
    en: 'Analytics & Rank',
  },
];

export default function AnalyticsNavBar({ lang, activeView, setActiveView, compareCount = 0 }) {
  const L = normalizeLang(lang);

  return (
    <nav className="analytics-subnav" aria-label={tr(L, '戰情分析切換列', '分析ビュー切替', 'Analytics Sub-Navigation')}>
      <div className="analytics-subnav-tabs">
        {ANALYTICS_TABS.map((t) => {
          const Icon = t.icon;
          const active = activeView === t.id;
          return (
            <button
              key={t.id}
              id={`subnav-${t.id}`}
              type="button"
              className={`analytics-subtab ${active ? 'active' : ''}`}
              onClick={() => setActiveView(t.id)}
            >
              <Icon size={14} color={active ? '#ffffff' : t.color} />
              <span>{tr(L, t.zh, t.ja, t.en)}</span>
              {t.id === 'compare' && compareCount > 0 && (
                <span className={`analytics-subtab-badge num ${active ? 'active' : ''}`}>
                  {compareCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        className="analytics-back-map-btn"
        onClick={() => setActiveView('map')}
      >
        <ArrowLeft size={14} />
        <span>{tr(L, '返回地圖', '地図に戻る', 'Back to Map')}</span>
      </button>
    </nav>
  );
}
