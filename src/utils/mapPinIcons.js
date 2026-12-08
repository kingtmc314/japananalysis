// Modern Minimalist Geometric Vector SVG Map Markers (NO traditional OS emoji pins on the map)

const SVG_GLYPHS = {
  quake:
    '<polyline points="2.5 12 6.5 12 9 5.5 12 18.5 15 9 17.5 14.5 19.5 12 21.5 12" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
  volcano:
    '<path d="M3 19.5L9.2 8.5h5.6L21 19.5H3Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M10.2 6c.4-1.4 1.2-2.2 1.8-2.8M13.8 6c.4-1 1-1.8 1.5-2.3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  warning:
    '<path d="M12 3.5L21 19H3L12 3.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><line x1="12" y1="9.5" x2="12" y2="14" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><circle cx="12" cy="16.8" r="1.1" fill="currentColor"/>',
  rain:
    '<path d="M6.5 14.5h11a3.5 3.5 0 0 0 .5-6.95A5 5 0 0 0 8.2 6.8a3.8 3.8 0 0 0-1.7 7.7Z" fill="none" stroke="currentColor" stroke-width="1.9"/><line x1="9" y1="17.5" x2="8" y2="20" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><line x1="13" y1="17.5" x2="12" y2="20" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><line x1="17" y1="17.5" x2="16" y2="20" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  wind:
    '<path d="M3.5 9.5h12a2.5 2.5 0 1 0-2.5-2.5M3.5 14h15a2.5 2.5 0 1 1-2.5 2.5M3.5 18h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  rail_alert:
    '<rect x="5.5" y="4" width="13" height="13.5" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><line x1="5.5" y1="11.5" x2="18.5" y2="11.5" stroke="currentColor" stroke-width="1.8"/><circle cx="9" cy="14.5" r="1.1" fill="currentColor"/><circle cx="15" cy="14.5" r="1.1" fill="currentColor"/><path d="M8 17.5L6 20.5M16 17.5l2 3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  shinkansen:
    '<path d="M4 15.5h15.5c1.2 0 1.8-.9 1.2-2-1.4-2.5-4.3-5.5-8.7-5.5H5.5A1.5 1.5 0 0 0 4 9.5v6Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><line x1="3" y1="18.5" x2="21" y2="18.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  train_live:
    '<path d="M3.5 15h16.2c1.1 0 1.6-.8 1-1.8-1.3-2.2-4-4.7-7.9-4.7H5A1.5 1.5 0 0 0 3.5 10v5Z" fill="currentColor"/><line x1="2.5" y1="18" x2="21.5" y2="18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  news:
    '<rect x="4" y="4.5" width="16" height="15" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><line x1="8" y1="9" x2="16" y2="9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><line x1="8" y1="12.5" x2="14" y2="12.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><line x1="8" y1="15.8" x2="12" y2="15.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  breaking:
    '<circle cx="12" cy="12" r="2.4" fill="currentColor"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.8 4.8a10.2 10.2 0 0 0 0 14.4M19.2 4.8a10.2 10.2 0 0 1 0 14.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  expressway:
    '<path d="M8 3.5L4.5 20.5M16 3.5l3.5 17M12 5v3M12 11v3M12 17v3" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',
  bridge:
    '<path d="M3 16h18M6.5 6.5v11.5M17.5 6.5v11.5M3 11.5c1.8 0 3.5-2.5 3.5-5M17.5 6.5c0 2.5 1.7 5 3.5 5M6.5 6.5c1.8 4.5 9.2 4.5 11 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  tunnel:
    '<path d="M4 19V11a8 8 0 0 1 16 0v8" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><path d="M8.5 19v-6.5a3.5 3.5 0 0 1 7 0V19" fill="none" stroke="currentColor" stroke-width="1.9"/><line x1="2.5" y1="19" x2="21.5" y2="19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  airport:
    '<path d="M12 3.5v17M4.5 13l7.5-4.2L19.5 13M8.5 19l3.5-2 3.5 2" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
  nuclear:
    '<circle cx="12" cy="12" r="2.2" fill="currentColor"/><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="4 2.5"/><path d="M12 4v3M5.1 16l2.6-1.5M18.9 16l-2.6-1.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  hospital:
    '<rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>',
  attraction:
    '<path d="M4 7.5h16M6 11.5h12M7.5 7.5v11M16.5 7.5v11" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',
  castle:
    '<path d="M5 19.5h14l-1.5-5H6.5L5 19.5ZM7.5 14.5l1-4h7l1 4M9.5 10.5l2.5-5 2.5 5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>',
  park:
    '<path d="M12 3.5L6.5 12h3.5L5.5 18.5h13L14 12h3.5L12 3.5Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><line x1="12" y1="18.5" x2="12" y2="21" stroke="currentColor" stroke-width="2"/>',
  onsen:
    '<path d="M8.5 4.5c-.8 1.4.8 2.4 0 3.8M12 4c-.8 1.5.8 2.6 0 4.2M15.5 4.5c-.8 1.4.8 2.4 0 3.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M4.5 13.5c0 3 3.4 5 7.5 5s7.5-2 7.5-5H4.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  ski:
    '<path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  mountain:
    '<path d="M3 18.5L9.5 7l4.2 6.8L16.5 10l4.5 8.5H3Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  ferry:
    '<path d="M4 14l2 4.5h12l2-4.5H4Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M7 14V8.5h10V14M12 8.5V5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  cruise:
    '<path d="M3.5 15l2 4h13l2-4H3.5ZM6 15V9.5h12V15M9 9.5V6h6v3.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>',
  event:
    '<path d="M12 3l2.3 5.7L20 11l-5.7 2.3L12 19l-2.3-5.7L4 11l5.7-2.3L12 3Z" fill="currentColor"/>',
  temp:
    '<path d="M12 14.5V5.5a2 2 0 1 0-4 0v9a3.8 3.8 0 1 0 4 0Z" transform="translate(2,0)" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="16.8" r="1.4" fill="currentColor"/>',
  camera:
    '<rect x="3.5" y="7" width="13.5" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M17 10l3.8-2.2v8.4L17 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  university:
    '<path d="M2.5 9.5L12 5l9.5 4.5L12 14 2.5 9.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M6.5 11.5v5c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5v-5" fill="none" stroke="currentColor" stroke-width="2"/>',
  shopping:
    '<path d="M6 8h12l-1 11.5H7L6 8Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8" fill="none" stroke="currentColor" stroke-width="2"/>',
  gourmet:
    '<circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
  ev:
    '<path d="M13 3L6.5 13h5l-1 8L17.5 11h-5l.5-8Z" fill="currentColor"/>',
  trail:
    '<path d="M4 18.5c4-6 4-10 8-10s4 4 8-3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="4" cy="18.5" r="1.8" fill="currentColor"/><circle cx="20" cy="5.5" r="1.8" fill="currentColor"/>',
  sakura:
    '<circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M12 3.5c1.8 2.2 1.8 4.8 0 6.5-1.8-1.7-1.8-4.3 0-6.5ZM20.5 12c-2.2 1.8-4.8 1.8-6.5 0 1.7-1.8 4.3-1.8 6.5 0ZM12 20.5c-1.8-2.2-1.8-4.8 0-6.5 1.8 1.7 1.8 4.3 0 6.5ZM3.5 12c2.2-1.8 4.8-1.8 6.5 0-1.7 1.8-4.3 1.8-6.5 0Z" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  power:
    '<polygon points="13 2.5 5 13.5 11.5 13.5 10.5 21.5 19 10.5 12.5 10.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>',
  shelter:
    '<path d="M3.5 11L12 4l8.5 7v8.5h-17V11Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9.5 19.5v-5h5v5" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  wave:
    '<path d="M3 10.5c2.2-2 4.3-2 6.5 0s4.3 2 6.5 0 3.5-1.5 5 0M3 16c2.2-2 4.3-2 6.5 0s4.3 2 6.5 0 3.5-1.5 5 0" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',
  sapa:
    '<rect x="4" y="5" width="16" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9.5 16V8.5h3.2a2.3 2.3 0 0 1 0 4.6H9.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  michi_no_eki:
    '<path d="M3.5 10.5L12 4.5l8.5 6v9h-17v-9Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 19.5v-5.5h6v5.5M8 10h8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  fuel:
    '<rect x="4.5" y="4.5" width="9.5" height="15" rx="1.8" fill="none" stroke="currentColor" stroke-width="2"/><rect x="7" y="7" width="4.5" height="4" fill="currentColor"/><path d="M14 9l3.5-2.5v8.8a1.7 1.7 0 0 1-3.5 0V12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  ev_charger:
    '<rect x="4.5" y="4.5" width="10" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><polygon points="10.2 7 7.5 11.8 9.8 11.8 9.1 16.5 12.2 11.2 9.8 11.2" fill="currentColor"/><path d="M14.5 9.5H17v6a1.5 1.5 0 0 0 3 0v-4l-1.5-2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  toilet:
    '<circle cx="7.5" cy="5.5" r="1.6" fill="currentColor"/><path d="M5.5 9.5h4l-.5 5h-3l-.5-5ZM7.5 14.5V19" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><line x1="12" y1="5" x2="12" y2="19" stroke="currentColor" stroke-width="1.6" opacity="0.65"/><circle cx="16.5" cy="5.5" r="1.6" fill="currentColor"/><path d="M14.2 14l1.3-4.5h2l1.3 4.5h-4.6ZM16.5 14v5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  water:
    '<path d="M12 3.5C8.5 8.5 6.5 11.5 6.5 14.5a5.5 5.5 0 0 0 11 0c0-3-2-6-5.5-11Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><path d="M9.5 15a2.5 2.5 0 0 0 2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  cable_car:
    '<line x1="3" y1="6.5" x2="21" y2="3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><line x1="12" y1="5" x2="12" y2="9" stroke="currentColor" stroke-width="2"/><rect x="6" y="9" width="12" height="10" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><line x1="6" y1="14" x2="18" y2="14" stroke="currentColor" stroke-width="1.6"/><line x1="12" y1="9" x2="12" y2="14" stroke="currentColor" stroke-width="1.6"/>',
  bus:
    '<rect x="4.5" y="5" width="15" height="13" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><line x1="4.5" y1="12.5" x2="19.5" y2="12.5" stroke="currentColor" stroke-width="1.8"/><circle cx="8" cy="15.5" r="1.1" fill="currentColor"/><circle cx="16" cy="15.5" r="1.1" fill="currentColor"/><line x1="7" y1="18" x2="7" y2="20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><line x1="17" y1="18" x2="17" y2="20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  tram:
    '<line x1="8" y1="3" x2="12" y2="6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><line x1="16" y1="3" x2="12" y2="6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><rect x="5.5" y="6" width="13" height="12" rx="2.8" fill="none" stroke="currentColor" stroke-width="2"/><line x1="5.5" y1="12" x2="18.5" y2="12" stroke="currentColor" stroke-width="1.7"/><circle cx="8.8" cy="15" r="1.1" fill="currentColor"/><circle cx="15.2" cy="15" r="1.1" fill="currentColor"/><line x1="4" y1="20.5" x2="20" y2="20.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  water_bus:
    '<path d="M3.5 13.5h17l-2 4.5H5.5l-2-4.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M6.5 13.5l1.5-4h8l1.5 4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M3 20c2-1.2 4-1.2 6 0s4 1.2 6 0 4-1.2 6 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  mall:
    '<path d="M4.5 9h15l-1.2 10.5H5.7L4.5 9Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8.5 9V6.8a3.5 3.5 0 0 1 7 0V9" fill="none" stroke="currentColor" stroke-width="2"/><line x1="9" y1="13.5" x2="15" y2="13.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  hotel:
    '<path d="M3.5 18.5v-10M3.5 14h17v4.5M20.5 14v-3.5a2.5 2.5 0 0 0-2.5-2.5H10.5v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="7" cy="10.5" r="1.6" fill="currentColor"/>',
  konbini:
    '<path d="M3.5 8.5L5 4.5h14l1.5 4H3.5Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M4.5 8.5V19.5h15V8.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><rect x="8.5" y="13" width="7" height="6.5" fill="none" stroke="currentColor" stroke-width="1.7"/>',
  restaurant:
    '<path d="M7 4v7.5a2.5 2.5 0 0 0 5 0V4M9.5 4v16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M16.5 4c2 0 2.5 3 2.5 5.5s-.8 3.5-2.5 3.5V20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  cafe:
    '<path d="M5 10h11v4.5a5 5 0 0 1-10 0V10Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M16 11h2a2 2 0 0 1 0 4h-2" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M8.5 5.5c-.5 1 .5 1.8 0 2.6M12.5 5.5c-.5 1 .5 1.8 0 2.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  drug_super:
    '<rect x="4" y="4.5" width="16" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8.2v7.6M8.2 12h7.6" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>',
  notice:
    '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><line x1="12" y1="10.5" x2="12" y2="16" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><circle cx="12" cy="7.5" r="1.2" fill="currentColor"/>',
};

export function renderSvgGlyph(type = 'notice', size = 14) {
  const path = SVG_GLYPHS[type] || SVG_GLYPHS.notice;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" style="display:block;flex-shrink:0" aria-hidden="true">${path}</svg>`;
}

export function buildVectorPinHtml({
  type = 'notice',
  bg = '#0f172a',
  textColor = '#ffffff',
  size = 26,
  pulse = false,
  label = '',
}) {
  const glyphSize = Math.round(size * 0.56);
  const pulseRing = pulse
    ? `<span style="position:absolute;inset:-4px;border-radius:999px;border:2px solid ${bg};opacity:0.45;animation:jpPinPulse 1.8s ease-out infinite;pointer-events:none;"></span>`
    : '';
  const iconBg = textColor === '#ffffff' ? 'rgba(255,255,255,0.2)' : 'rgba(15,23,42,0.12)';

  const innerHtml = label
    ? `<div style="position:relative;display:inline-flex;align-items:center;gap:4px;background:${bg};color:${textColor};padding:3px 8px 3px 5px;border-radius:999px;border:2px solid #ffffff;box-shadow:0 3px 10px rgba(15,23,42,0.28);font-family:Inter,'Noto Sans TC',sans-serif;font-size:10.5px;font-weight:800;white-space:nowrap;line-height:1;">
      ${pulseRing}
      <span style="display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:999px;background:${iconBg};">${renderSvgGlyph(type, 11)}</span>
      <span>${label}</span>
    </div>`
    : `<div style="position:relative;width:${size}px;height:${size}px;border-radius:${Math.round(size * 0.34)}px;background:${bg};color:${textColor};display:flex;align-items:center;justify-content:center;border:2px solid #ffffff;box-shadow:0 3px 10px rgba(15,23,42,0.32);">
    ${pulseRing}
    ${renderSvgGlyph(type, glyphSize)}
  </div>`;

  return `<div class="jp-pin-hit" style="transform:translate(-50%,-50%);display:inline-flex;align-items:center;justify-content:center;min-width:28px;min-height:28px;pointer-events:auto;cursor:pointer;">${innerHtml}</div>`;
}

export function buildStationPinHtml({
  color = '#0066cc',
  size = 12,
  hitSize = 36,
  isMajor = false,
  isTransfer = false,
  isCurrent = false,
  isPass = false,
}) {
  const fill = isCurrent ? '#ffffff' : isPass ? '#f8fafc' : color;
  const borderCol = isCurrent || isPass ? (isPass ? '#94a3b8' : color) : '#ffffff';
  const borderW = isCurrent ? 3.5 : isPass ? 1.5 : 2.2;
  const innerDot =
    isMajor && !isPass
      ? `<span style="width:${Math.max(4, Math.round(size * 0.36))}px;height:${Math.max(4, Math.round(size * 0.36))}px;border-radius:999px;background:#ffffff;display:block;"></span>`
      : '';
  const ringStyle =
    isTransfer && !isMajor && !isPass
      ? `box-shadow:0 0 0 1.5px ${color}40, 0 2px 5px rgba(15,23,42,0.35);`
      : `box-shadow:0 2px 6px rgba(15,23,42,0.34);`;
  const dotHtml = `<span class="jp-st-dot" style="width:${size}px;height:${size}px;border-radius:999px;background:${fill};border:${borderW}px solid ${borderCol};${ringStyle}display:flex;align-items:center;justify-content:center;box-sizing:border-box;">${innerDot}</span>`;
  return `<div class="jp-st-hit" style="width:${hitSize}px;height:${hitSize}px;transform:translate(-50%,-50%);">${dotHtml}</div>`;
}
