// Travel Photo Mini-Class (旅遊攝影小教室) ported & unified from japan-castle-checkin
// Supports 7 contexts (architecture, scenery, food, event, culture, wellness, sport)
// and 2 framing styles (Boyfriend portrait-first / Girlfriend story-first) with SVG rule-of-thirds guide.
import { useMemo, useState } from 'react';
import { Camera, ChevronDown, ChevronUp, Lightbulb, Sparkles, UsersRound } from 'lucide-react';
import { normalizeLang, tr } from '../utils/i18n';

const CONTEXT_LABELS = {
  architecture: { zh: '建築輪廓', ja: '建築の輪郭', en: 'architecture' },
  scenery: { zh: '自然景色', ja: '自然の風景', en: 'natural scenery' },
  food: { zh: '料理與質感', ja: '料理の質感', en: 'food and texture' },
  event: { zh: '現場氣氛', ja: '会場の空気感', en: 'event atmosphere' },
  culture: { zh: '文化細節', ja: '文化の細部', en: 'cultural detail' },
  wellness: { zh: '放鬆氛圍', ja: 'くつろぎの空気', en: 'a relaxed atmosphere' },
  sport: { zh: '動感瞬間', ja: '躍動感', en: 'movement' },
};

export function getPhotographyContext(moduleOrCat = '') {
  const m = String(moduleOrCat || '');
  if (['castles', 'towers', 'airports', 'bus_hubs', 'railway_stations', 'ports', 'michi_no_eki', 'fuel_stations', 'ev_charging', 'shinkansen_line', 'all_rail_stations'].includes(m)) return 'architecture';
  if (['scenery', 'nightviews', 'mountains', 'lakes', 'sakura_sites', 'foliage_sites', 'volcanoes', 'sakura_koyo', 'outdoor_trails'].includes(m)) return 'scenery';
  if (['local_food', 'wagyu', 'sake', 'fruits', 'vegetables', 'cafes', 'yakiniku', 'hotpot', 'gourmet_markets', 'restaurants_dining', 'cafes_sweets'].includes(m)) return 'food';
  if (['fireworks', 'cultural_festivals', 'shopping_streets', 'events', 'shopping_districts'].includes(m)) return 'event';
  if (['amusement', 'marathon', 'trail_running'].includes(m)) return 'sport';
  if (['onsen', 'onsen_ski'].includes(m)) return 'wellness';
  return 'culture';
}

function buildPhotoTips(lang, context, landmark) {
  const settingObj = CONTEXT_LABELS[context] || CONTEXT_LABELS.culture;
  const setting = tr(lang, settingObj.zh, settingObj.ja, settingObj.en);
  if (lang === 'en') {
    return {
      personSteps: [
        `Find a clean background where "${landmark}" still reads clearly.`,
        'Place your companion on a rule-of-thirds intersection, body angled ~45° toward the scene.',
        'Use the 1× lens and shoot 3 frames: looking away, turning back, then taking one slow step.',
      ],
      storySteps: [
        `Start with a wide frame of "${landmark}" that captures the ${setting}.`,
        'Step two paces closer for a tactile detail: hands, ticket, dish, or pathway.',
        'Finish with interaction: walk into frame, point toward the view, or look back naturally.',
      ],
      personComp: 'Rule of thirds: put the person on one third and the landmark opposite; leave breathing room above the head.',
      storyComp: 'Foreground + subject + background: use railings, blossoms, a table edge, or a path to lead the eye.',
      personExample: `Step back 4–6 paces at "${landmark}". Place your companion on the left and the ${setting} in the upper right; no need to stare at the lens.`,
      storyExample: `Let "${landmark}" be the hero: pair one wide establishing shot with one close-up detail for a complete travel story.`,
      personTip: 'Avoid shooting sharply upward; hold your phone between chest and eye level for natural proportions.',
      storyTip: 'In harsh sunlight, shoot a side profile or silhouette so light traces the outline softly.',
    };
  }
  if (lang === 'ja') {
    return {
      personSteps: [
        `「${landmark}」が見え、背景がすっきりする位置を探します。`,
        '同行者を三分割の交点に立たせ、スポット側へ体を約45°向けてもらいます。',
        '1×レンズで3枚連写：遠くを見る・振り返る・ゆっくり一歩歩く。',
      ],
      storySteps: [
        `「${landmark}」を入れた広めの一枚で、${setting}をしっかり残します。`,
        '二歩近づき、手元・チケット・器・小道などのディテールを一枚撮ります。',
        '最後は歩いて入る・指差す・自然に振り返るなどの動きを残しましょう。',
      ],
      personComp: '三分割構図：人物を左右どちらかの三分の一に置き、反対側にスポットを配置。頭上に少し余白を。',
      storyComp: '前景＋主役＋背景：柵・花・テーブル・遊歩道などを前景にして視線を導きます。',
      personExample: `「${landmark}」では4〜6歩ほど下がり、同行者を左側に。${setting}は右上に置き、カメラ目線にせず自然に。`,
      storyExample: `「${landmark}」を主役に、全景一枚と細部一枚をセットで残すと旅の物語が伝わります。`,
      personTip: '下からの見上げは避け、胸〜目の高さで構えると人物比率が自然になります。',
      storyTip: '光が強い時は横顔や後ろ姿に。輪郭に沿う光の方が柔らかく写ります。',
    };
  }
  return {
    personSteps: [
      `先找一個背景較乾淨、能清晰看見「${landmark}」的位置。`,
      '請同行者站在九宮格交叉點，身體朝景點轉約 45°。',
      '用 1× 鏡頭連拍 3 張：看遠方、自然回頭、慢慢邁出一步。',
    ],
    storySteps: [
      `先拍一張帶有「${landmark}」的完整環境照，保留 ${setting}。`,
      '再向前走兩步，拍一張手部、票根、餐具或步道等細節。',
      '最後留一張互動畫面：同行者走入畫面、指向景點或自然回望。',
    ],
    personComp: '三分法構圖：人物放在左／右三分之一，景點留在對側，頭頂保留適量呼吸空間。',
    storyComp: '前景＋主體＋背景：善用欄杆、花草、桌面或步道當前景，把視線帶向景點。',
    personExample: `在「${landmark}」前退後 4–6 步，讓同行者站左側；把 ${setting} 放在右上方，人物不必直視鏡頭。`,
    storyExample: `以「${landmark}」作主角，先拍大景再補局部特寫，兩張並排就有完整旅遊故事感。`,
    personTip: '避免低角度由下往上拍；手機維持胸口至視平線高度，人物比例更自然。',
    storyTip: '陽光太強時改拍側面或背影，讓光線勾勒輪廓，比正面強光柔和許多。',
  };
}

function ScenePath({ context }) {
  if (context === 'food') return <path d="M95 76c20-31 59-31 79 0H95Zm12 0c8-16 45-16 54 0m-82 10h112" />;
  if (context === 'sport' || context === 'event') return <path d="M85 76c18-18 42-30 66-30 23 0 42 12 60 30M76 76h120M110 62l6-8m24 8 6-8" />;
  if (context === 'wellness') return <path d="M92 78c12-15 29-19 48-10 22-15 47-8 63 10M88 78h120M105 57c-6-8 8-11 3-20m19 18c-6-8 8-11 3-20m20 21c-6-8 8-11 3-20" />;
  if (context === 'scenery') return <path d="M80 82l37-42 22 23 22-33 42 52M75 82h133" />;
  if (context === 'culture') return <path d="M82 81h116M96 81V55h88v26M88 55h104l-13-15h-78L88 55Zm24 0v-15m32 15v-15" />;
  return <path d="M82 82h112M99 82V56h20V42h38v14h20v26m-62-26h47M120 42l18-17 18 17" />;
}

export default function PhotographyGuide({ lang, landmarkName, context = 'culture', defaultOpen = false }) {
  const L = normalizeLang(lang);
  const [open, setOpen] = useState(defaultOpen);
  const [mode, setMode] = useState('person'); // 'person' | 'story'

  const tips = useMemo(() => buildPhotoTips(L, context, landmarkName || ''), [L, context, landmarkName]);
  const isPerson = mode === 'person';
  const personX = isPerson ? 75 : 171;
  const personY = isPerson ? 88 : 105;

  return (
    <div className="photo-guide-box">
      <button
        type="button"
        className="photo-guide-toggle"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 12 }}>
          <Camera size={14} color="#7c3aed" />
          {tr(L, '旅遊攝影小教室（男朋友／女朋友視覺構圖）', '旅フォト・ミニ講座（彼氏／彼女目線ガイド）', 'Travel Photo Mini-Class (Framing Guide)')}
        </span>
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>

      {open && (
        <div className="photo-guide-body">
          <p className="photo-guide-desc">
            {tr(
              L,
              '兩種取景偏好，任何人都可自由使用；跟著三步驟把同行者與景點拍得自然有故事。',
              '誰でも使える2つの構図スタイル。3ステップで同行者とスポットを自然に撮影できます。',
              'Two framing directions anyone can use—capture both your companion and the scene naturally.'
            )}
          </p>

          <div className="photo-guide-modes">
            <button
              type="button"
              className={`photo-guide-mode-btn ${isPerson ? 'active' : ''}`}
              onClick={() => setMode('person')}
            >
              <UsersRound size={13} />
              <div>
                <strong>{tr(L, '男朋友視覺', '彼氏目線', 'Boyfriend View')}</strong>
                <span>{tr(L, '人物優先・自然出鏡', '人物優先・自然になじむ', 'Portrait first')}</span>
              </div>
            </button>
            <button
              type="button"
              className={`photo-guide-mode-btn ${!isPerson ? 'active' : ''}`}
              onClick={() => setMode('story')}
            >
              <Sparkles size={13} />
              <div>
                <strong>{tr(L, '女朋友視覺', '彼女目線', 'Girlfriend View')}</strong>
                <span>{tr(L, '故事優先・光影細節', '物語優先・光と細部', 'Story & detail first')}</span>
              </div>
            </button>
          </div>

          <div className="photo-guide-diagram">
            <svg viewBox="0 0 250 156" role="img" aria-label="Rule of thirds composition">
              <defs>
                <linearGradient id={`pg-sky-${context}`} x1="0" y1="0" x2="1" y2="1">
                  <stop stopColor="#dbeafe" />
                  <stop offset="0.5" stopColor="#fefce8" />
                  <stop offset="1" stopColor="#ede9fe" />
                </linearGradient>
              </defs>
              <rect width="250" height="156" fill={`url(#pg-sky-${context})`} />
              <circle cx="208" cy="30" r="13" fill="#fde68a" opacity="0.92" />
              <g stroke="#ffffff" strokeWidth="1" opacity="0.78" strokeDasharray="4 3">
                <path d="M83 8V148M166 8V148M10 52H240M10 104H240" />
              </g>
              <g fill="none" stroke="#475569" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity="0.86">
                <ScenePath context={context} />
              </g>
              <path d="M0 122C47 111 77 129 120 116s84-12 130 8v32H0Z" fill="#bbf7d0" opacity="0.72" />
              {!isPerson && (
                <path d="M0 125c55-30 71 22 127-1 41-17 82 4 123-13" fill="none" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" opacity="0.82" />
              )}
              <g transform={`translate(${personX} ${personY})`}>
                <circle cx="0" cy="-13" r="8" fill="#4f46e5" />
                <path d="M0-4v25m0-18-11 11M0 3l12 8m-12 10-8 14m8-14 10 14" fill="none" stroke="#4f46e5" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
              </g>
              <rect x="7" y="7" width="236" height="142" rx="8" fill="none" stroke="#334155" strokeWidth="2" opacity="0.55" />
            </svg>
            <div className="photo-guide-tags">
              <span>{tr(L, '前景', '前景', 'Foreground')}</span>
              <span className="subj">{tr(L, '同行者', '同行者', 'Companion')}</span>
              <span>{tr(L, '景點', 'スポット', 'Landmark')}</span>
            </div>
          </div>

          <div className="photo-guide-steps">
            <div className="photo-guide-label">{tr(L, '三步拍好', '3ステップ', '3 Easy Steps')}</div>
            <ol>
              {(isPerson ? tips.personSteps : tips.storySteps).map((st, idx) => (
                <li key={idx}>
                  <span className="pg-num">{idx + 1}</span>
                  <span>{st}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="photo-guide-cards">
            <div>
              <strong>{tr(L, '構圖重點', '構図のポイント', 'Composition')}</strong>
              <p>{isPerson ? tips.personComp : tips.storyComp}</p>
            </div>
            <div>
              <strong>{tr(L, '拍攝範例', '撮影例', 'Example')}</strong>
              <p>{isPerson ? tips.personExample : tips.storyExample}</p>
            </div>
          </div>

          <div className="photo-guide-tip">
            <Lightbulb size={13} color="#d97706" style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{isPerson ? tips.personTip : tips.storyTip}</span>
          </div>
        </div>
      )}
    </div>
  );
}
