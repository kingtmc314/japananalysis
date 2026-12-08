import { useEffect, useState } from 'react';
import { BookOpen, ExternalLink, History, Sparkles, X } from 'lucide-react';
import {
  APP_RELEASE_DATE,
  APP_VERSION,
  CHANGELOG_RELEASES,
  QUICK_GUIDE_SECTIONS,
} from '../data/changelogData';

const TYPE_STYLE = {
  feat: { zh: '新功能', en: 'Feature', bg: '#dcfce7', color: '#15803d', border: '#86efac' },
  improve: { zh: '優化', en: 'Improve', bg: '#e0f2fe', color: '#0369a1', border: '#7dd3fc' },
  fix: { zh: '修復', en: 'Fix', bg: '#fef3c7', color: '#b45309', border: '#fde68a' },
};

export default function ChangelogModal({
  lang,
  isOpen,
  onClose,
  initialTab = 'changelog',
  liveUpdatedAt,
}) {
  const isZh = lang === 'zh';
  const [tab, setTab] = useState(initialTab);
  const [filterType, setFilterType] = useState('all');

  useEffect(() => {
    if (isOpen) setTab(initialTab || 'changelog');
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="changelog-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isZh ? '版本歷程與使用說明書' : 'Version History & User Guide'}
      onClick={onClose}
    >
      <div className="changelog-modal" onClick={(e) => e.stopPropagation()}>
        <div className="changelog-header">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>
                  JP InfoMap Pro
                </span>
                <span
                  className="num"
                  style={{
                    background: 'var(--accent-primary)',
                    color: '#fff',
                    fontSize: 11,
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 999,
                  }}
                >
                  {APP_VERSION}
                </span>
                <span className="num" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {isZh ? `最新更新：${APP_RELEASE_DATE}` : `Updated ${APP_RELEASE_DATE}`}
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                {isZh
                  ? '日本全能實時地理數據、防災地震與交通監察平台 — 版本更新歷程及操作手冊'
                  : 'Japan Real-Time GIS, Disaster & Transit Monitor — Release Notes & User Guide'}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <a
                href="https://github.com/kingtmc314/japananalysis/commits/main"
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
                style={{ textDecoration: 'none', fontSize: 11 }}
              >
                <ExternalLink size={12} /> GitHub
              </a>
              <button type="button" className="btn btn-sm" onClick={onClose} style={{ padding: '4px 6px' }}>
                <X size={15} />
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={`pill-btn ${tab === 'changelog' ? 'active' : ''}`}
              onClick={() => setTab('changelog')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <History size={12} />
              {isZh ? '更新日誌' : 'Changelog'}
            </button>
            <button
              type="button"
              className={`pill-btn ${tab === 'guide' ? 'active' : ''}`}
              onClick={() => setTab('guide')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <BookOpen size={12} />
              {isZh ? '操作說明書' : 'User Guide'}
            </button>
            {liveUpdatedAt && (
              <span className="num" style={{ marginLeft: 'auto', fontSize: 10.5, color: '#0d9468', fontWeight: 600 }}>
                LIVE: {new Date(liveUpdatedAt).toLocaleTimeString()}
              </span>
            )}
          </div>
        </div>

        <div className="changelog-body">
          {tab === 'changelog' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {['all', 'feat', 'improve', 'fix'].map((ft) => (
                  <button
                    key={ft}
                    type="button"
                    className={`pill-btn ${filterType === ft ? 'active' : ''}`}
                    onClick={() => setFilterType(ft)}
                    style={{ fontSize: 10.5 }}
                  >
                    {ft === 'all' ? (isZh ? '全部變更' : 'All') : isZh ? TYPE_STYLE[ft].zh : TYPE_STYLE[ft].en}
                  </button>
                ))}
              </div>
              {CHANGELOG_RELEASES.map((rel) => {
                const items =
                  filterType === 'all' ? rel.items : rel.items.filter((it) => it.type === filterType);
                if (!items.length) return null;
                return (
                  <div
                    key={rel.version}
                    style={{
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: 10,
                      padding: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                      <span
                        className="num"
                        style={{
                          background: '#0f172a',
                          color: '#fff',
                          padding: '1px 7px',
                          borderRadius: 6,
                          fontSize: 11,
                          fontWeight: 700,
                        }}
                      >
                        {rel.version}
                      </span>
                      <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                        {isZh ? rel.titleZh : rel.titleEn}
                      </span>
                      <span className="num" style={{ marginLeft: 'auto', fontSize: 10.5, color: '#64748b' }}>
                        {rel.date}
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {items.map((it, i) => {
                        const st = TYPE_STYLE[it.type] || TYPE_STYLE.feat;
                        return (
                          <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12 }}>
                            <span
                              style={{
                                background: st.bg,
                                color: st.color,
                                border: `1px solid ${st.border}`,
                                fontSize: 10,
                                fontWeight: 700,
                                padding: '1px 6px',
                                borderRadius: 4,
                                flexShrink: 0,
                                marginTop: 1,
                              }}
                            >
                              {isZh ? st.zh : st.en}
                            </span>
                            <span style={{ color: '#334155', lineHeight: 1.45 }}>{isZh ? it.zh : it.en}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {QUICK_GUIDE_SECTIONS.map((sec, idx) => (
                <div
                  key={idx}
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 10,
                    padding: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 700, color: '#0b5cab', marginBottom: 4 }}>
                    <Sparkles size={14} />
                    <span>{isZh ? sec.titleZh : sec.titleEn}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 12.2, color: '#334155', lineHeight: 1.55 }}>
                    {isZh ? sec.bodyZh : sec.bodyEn}
                  </p>
                </div>
              ))}
              <div style={{ fontSize: 11.5, color: '#64748b', lineHeight: 1.5 }}>
                {isZh
                  ? '資料來源：日本氣象廳 (JMA BOSAI / AMeDAS / 火山 / 降水雷達)、P2P地震情報、NHK 即時新聞 RSS、Yahoo!路線情報、AviationWeather METAR、國土地理院 (GSI)、Open-Meteo。'
                  : 'Data Sources: Japan Meteorological Agency (JMA BOSAI/AMeDAS/Volcano/Radar), P2PQuake, NHK Live RSS, Yahoo Transit, AviationWeather METAR, GSI Maps, Open-Meteo.'}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
