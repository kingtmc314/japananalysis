// Japanese Expressways, Urban Ring Expressways, Cross-Sea Bridges & Mega-Tunnels
// Rendered as Google-Maps-style colored road polylines across 4 live states:
// incident (#dc2626), congested (#ea580c), moderate (#f59e0b), smooth (#16a34a)

export const EXPRESSWAY_CATS = [
  { id: 'all', zh: '全部走廊', ja: 'すべて', en: 'All Corridors' },
  { id: 'expressway', zh: '高速自動車道', ja: '高速自動車国道', en: 'National Expressways' },
  { id: 'urban_exp', zh: '都市高速', ja: '都市高速', en: 'Urban Expressways' },
  { id: 'bridge', zh: '跨海大橋', ja: '海峡大橋', en: 'Cross-Sea Bridges' },
  { id: 'tunnel', zh: '長大隧道', ja: '長大トンネル', en: 'Mega Tunnels' },
];

export const FLOW_STYLE_MAP = {
  incident: { color: '#dc2626', zh: '氣象/事故警戒', ja: '気象・事故警戒', en: 'Alert / Incident', bg: '#fef2f2' },
  congested: { color: '#ea580c', zh: '車多擠塞', ja: '渋滞・混雑', en: 'Congested', bg: '#fff7ed' },
  moderate: { color: '#f59e0b', zh: '車流偏忙', ja: 'やや混雑', en: 'Moderate', bg: '#fefce8' },
  smooth: { color: '#16a34a', zh: '行車暢順', ja: '順調', en: 'Smooth', bg: '#f0fdf4' },
};

const E = (
  id,
  routeCode,
  cat,
  regionId,
  prefIds,
  zh,
  en,
  connectsZh,
  connectsEn,
  lengthKm,
  tollEtcJpy,
  tollCashJpy,
  coords
) => ({
  id,
  routeCode,
  cat,
  regionId,
  prefIds,
  zh,
  en,
  connectsZh,
  connectsEn,
  lengthKm,
  tollEtcJpy,
  tollCashJpy,
  coords,
  lat: coords[Math.floor(coords.length / 2)][0],
  lng: coords[Math.floor(coords.length / 2)][1],
});

export const JP_EXPRESSWAYS = [
  E('e1_tomei', 'E1', 'expressway', 'chubu', [13, 14, 22, 23], 'E1 東名高速道路', 'E1 Tomei Expressway', '東京 IC ↔ 橫濱 ↔ 靜岡 ↔ 名古屋', 'Tokyo – Yokohama – Shizuoka – Nagoya', 346.7, 7380, 7380, [[35.629, 139.626], [35.512, 139.488], [35.335, 139.152], [35.145, 138.685], [34.992, 138.385], [34.745, 137.732], [35.181, 137.026]]),
  E('e1a_shintomei', 'E1A', 'expressway', 'chubu', [14, 22, 23], 'E1A 新東名高速道路', 'E1A Shin-Tomei Expressway', '海老名南 ↔ 富士 ↔ 靜岡 ↔ 豐田東', 'Ebina – Fuji – Shizuoka – Toyota', 253.2, 6250, 6250, [[35.425, 139.381], [35.352, 138.985], [35.195, 138.645], [35.032, 138.342], [34.812, 137.768], [35.052, 137.212]]),
  E('e1_meishin', 'E1', 'expressway', 'kinki', [23, 21, 25, 26, 27, 28], 'E1 名神高速道路', 'E1 Meishin Expressway', '小牧 ↔ 滋賀草津 ↔ 京都 ↔ 吹田 ↔ 西宮', 'Komaki – Shiga – Kyoto – Osaka – Nishinomiya', 189.3, 4560, 4560, [[35.291, 136.912], [35.318, 136.685], [35.242, 136.256], [35.012, 135.955], [34.948, 135.752], [34.805, 135.524], [34.742, 135.356]]),
  E('e1a_shinmeishin', 'E1A', 'expressway', 'kinki', [23, 24, 25, 26, 27, 28], 'E1A 新名神高速道路', 'E1A Shin-Meishin Expressway', '四日市 ↔ 甲賀土山 ↔ 高槻 ↔ 神戶', 'Yokkaichi – Koka – Takatsuki – Kobe', 148.5, 3890, 3890, [[34.992, 136.565], [34.938, 136.285], [34.885, 135.845], [34.868, 135.595], [34.855, 135.225]]),
  E('e2_sanyo', 'E2', 'expressway', 'chugoku', [28, 33, 34, 35], 'E2 山陽自動車道', 'E2 Sanyo Expressway', '神戶 ↔ 岡山 ↔ 廣島 ↔ 山口', 'Kobe – Okayama – Hiroshima – Yamaguchi', 418.7, 9450, 9450, [[34.835, 135.145], [34.852, 134.675], [34.725, 133.925], [34.515, 133.372], [34.432, 132.478], [34.148, 131.515]]),
  E('e2a_chugoku', 'E2A', 'expressway', 'chugoku', [27, 28, 33, 34, 35], 'E2A 中國自動車道', 'E2A Chugoku Expressway', '吹田 ↔ 津山 ↔ 三次 ↔ 山口 ↔ 下關', 'Suita – Tsuyama – Miyoshi – Shimonoseki', 540.1, 10850, 10850, [[34.805, 135.524], [34.945, 134.892], [35.065, 134.012], [34.805, 132.852], [34.155, 131.462], [33.988, 130.945]]),
  E('e3_kyushu', 'E3', 'expressway', 'kyushu', [40, 41, 43, 46], 'E3 九州自動車道', 'E3 Kyushu Expressway', '門司 ↔ 福岡 ↔ 鳥栖 ↔ 熊本 ↔ 鹿兒島', 'Moji – Fukuoka – Tosu – Kumamoto – Kagoshima', 346.2, 7450, 7450, [[33.945, 130.962], [33.625, 130.482], [33.385, 130.525], [32.805, 130.768], [32.165, 130.655], [31.605, 130.512]]),
  E('e4_tohoku', 'E4', 'expressway', 'tohoku', [11, 9, 7, 4, 3, 2], 'E4 東北自動車道', 'E4 Tohoku Expressway', '川口 ↔ 宇都宮 ↔ 郡山 ↔ 仙台 ↔ 盛岡 ↔ 青森', 'Tokyo/Kawaguchi – Sendai – Morioka – Aomori', 679.5, 14120, 14120, [[35.845, 139.732], [36.565, 139.805], [37.412, 140.325], [38.255, 140.785], [39.685, 141.105], [40.785, 140.725]]),
  E('e5_doo', 'E5', 'expressway', 'hokkaido', [1], 'E5 道央自動車道', 'E5 Do-O Expressway', '大沼 ↔ 苫小牧 ↔ 札幌 ↔ 旭川 ↔ 士別', 'Hakodate/Onuma – Sapporo – Asahikawa – Shibetsu', 451.8, 9240, 9240, [[42.025, 140.665], [42.565, 141.365], [42.665, 141.615], [43.055, 141.455], [43.785, 142.385]]),
  E('e6_joban', 'E6', 'expressway', 'tohoku', [11, 12, 8, 7, 4], 'E6 常磐自動車道', 'E6 Joban Expressway', '三鄉 ↔ 水戶 ↔ 磐城 ↔ 福島浜通 ↔ 亘理', 'Tokyo/Misato – Mito – Iwaki – Soma – Sendai', 300.4, 6820, 6820, [[35.845, 139.865], [36.365, 140.385], [37.045, 140.865], [37.425, 140.985], [38.015, 140.865]]),
  E('e8_hokuriku', 'E8', 'expressway', 'chubu', [25, 18, 17, 16, 15], 'E8 北陸自動車道', 'E8 Hokuriku Expressway', '米原 ↔ 福井 ↔ 金澤 ↔ 富山 ↔ 上越 ↔ 新潟', 'Maibara – Fukui – Kanazawa – Toyama – Niigata', 476.5, 10200, 10200, [[35.314, 136.289], [36.065, 136.255], [36.585, 136.685], [36.685, 137.245], [37.135, 138.255], [37.885, 139.045]]),
  E('e17_kanetsu', 'E17', 'expressway', 'chubu', [13, 11, 10, 15], 'E17 關越自動車道', 'E17 Kan-Etsu Expressway', '練馬 ↔ 高崎 ↔ 湯澤 ↔ 長岡', 'Nerima – Takasaki – Yuzawa – Nagaoka', 246.3, 5940, 5940, [[35.752, 139.612], [36.125, 139.325], [36.325, 139.055], [36.935, 138.805], [37.435, 138.875]]),
  E('e19_chuo', 'E20', 'expressway', 'chubu', [13, 19, 20, 21, 23], 'E20/E19 中央自動車道', 'E20/E19 Chuo Expressway', '高井戶 ↔ 八王子 ↔ 甲府 ↔ 諏訪 ↔ 小牧', 'Tokyo – Kofu – Suwa – Nagoya/Komaki', 344.9, 7620, 7620, [[35.678, 139.612], [35.655, 139.295], [35.635, 138.565], [36.025, 138.125], [35.465, 137.455], [35.291, 136.912]]),
  E('e27_maizuru', 'E27', 'expressway', 'kinki', [28, 26, 18], 'E27 舞鶴若狹自動車道', 'E27 Maizuru-Wakasa Exp', '吉川 ↔ 舞鶴 ↔ 小濱 ↔ 敦賀', 'Hyogo – Maizuru – Obama – Tsuruga', 161.8, 3680, 3680, [[34.885, 135.125], [35.455, 135.335], [35.495, 135.755], [35.645, 136.076]]),
  E('e28_kobe_awaji', 'E28', 'expressway', 'kinki', [28, 36], 'E28 神戶淡路鳴門道', 'E28 Kobe-Awaji-Naruto Exp', '神戶西 ↔ 明石大橋 ↔ 淡路島 ↔ 鳴門', 'Kobe – Awaji Island – Naruto', 89.0, 2370, 3810, [[34.675, 135.045], [34.618, 135.022], [34.345, 134.885], [34.238, 134.651], [34.185, 134.595]]),
  E('e30_setochuo', 'E30', 'expressway', 'shikoku', [33, 37], 'E30 瀨戶中央自動車道', 'E30 Seto-Chuo Exp', '早島 ↔ 倉敷 ↔ 瀨戶大橋 ↔ 坂出', 'Kurashiki – Seto Ohashi – Sakaide', 37.3, 2180, 3670, [[34.602, 133.825], [34.462, 133.812], [34.378, 133.815], [34.312, 133.845]]),
  E('e76_shimanami', 'E76', 'expressway', 'shikoku', [34, 38], 'E76 西瀨戶自動車道 (島波海道)', 'E76 Shimanami Kaido', '尾道 ↔ 因島 ↔ 大三島 ↔ 今治', 'Onomichi – Islands – Imabari', 59.4, 2940, 4880, [[34.415, 133.195], [34.315, 133.165], [34.245, 133.035], [34.145, 133.015], [34.065, 132.995]]),
  E('e32_takamatsu', 'E32', 'expressway', 'shikoku', [36, 37, 38, 39], 'E32/E11 四國高松・高知貫通線', 'Shikoku Corridor (Takamatsu–Kochi–Matsuyama)', '高松 ↔ 德島 ↔ 高知 ↔ 松山', 'Takamatsu – Tokushima – Kochi – Matsuyama', 210.0, 5200, 5200, [[34.312, 134.065], [34.145, 134.425], [33.885, 133.765], [33.585, 133.545], [33.815, 132.795]]),
  E('e58_okinawa', 'E58', 'expressway', 'kyushu', [47], 'E58 沖繩自動車道', 'E58 Okinawa Expressway', '那霸 IC ↔ 沖繩北 ↔ 許田 (名護)', 'Naha – Okinawa City – Nago (Kyoda)', 57.3, 1040, 1040, [[26.205, 127.732], [26.325, 127.795], [26.445, 127.845], [26.555, 127.965]]),
  E('e34_oita', 'E34', 'expressway', 'kyushu', [40, 41, 44], 'E34 長崎・大分自動車道', 'E34 Nagasaki / Oita Expressway', '長崎 ↔ 鳥栖 ↔ 湯布院 ↔ 別府 ↔ 大分', 'Nagasaki – Tosu – Yufuin – Beppu – Oita', 240.0, 5600, 5600, [[32.755, 129.905], [33.185, 130.085], [33.385, 130.525], [33.275, 131.345], [33.265, 131.545]]),
  E('e51_higashikanto', 'E51', 'expressway', 'kanto', [13, 12, 8], 'E51 東關東自動車道 (成田空港線)', 'E51 Higashi-Kanto Expressway', '首都高灣岸 ↔ 千葉 ↔ 成田機場 ↔ 潮來', 'Tokyo Bay – Chiba – Narita Airport – Itako', 74.5, 2240, 2240, [[35.665, 139.885], [35.635, 140.075], [35.755, 140.355], [35.935, 140.535]]),
  E('e38_doto', 'E38', 'expressway', 'hokkaido', [1], 'E38 道東自動車道', 'E38 Doto Expressway', '千歲東 ↔ 占冠 ↔ 帶廣 ↔ 阿寒', 'Chitose – Tomamu – Obihiro – Akan', 245.0, 5120, 5120, [[42.815, 141.725], [43.025, 142.415], [42.935, 143.165], [43.085, 144.045]]),

  // Urban Expressways
  E('shuto_c1', 'C1', 'urban_exp', 'kanto', [13], '首都高速 都心環狀線 (C1)', 'Shuto Expressway Inner Circular C1', '銀座 ↔ 江戶橋 ↔ 竹橋 ↔ 霞關 ↔ 濱崎橋', 'Ginza – Edobashi – Kasumigaseki Loop', 14.8, 1320, 1950, [[35.668, 139.772], [35.685, 139.778], [35.694, 139.756], [35.676, 139.742], [35.656, 139.755], [35.668, 139.772]]),
  E('shuto_b', 'B', 'urban_exp', 'kanto', [14, 13, 12], '首都高速 灣岸線 (B)', 'Shuto Bayshore Route B', '橫濱鶴見 ↔ 羽田機場 ↔ 台場彩虹大橋 ↔ 浦安', 'Yokohama – Haneda – Odaiba – Chiba', 62.1, 1320, 1950, [[35.465, 139.695], [35.545, 139.775], [35.622, 139.782], [35.642, 139.855], [35.645, 139.945]]),
  E('hanshin_1', '1', 'urban_exp', 'kinki', [27], '阪神高速 1號環狀線', 'Hanshin Expressway Route 1 Loop', '中之島 ↔ 本町 ↔ 難波 ↔ 阿倍野 ↔ 森之宮', 'Nakanoshima – Namba – Morinomiya Loop', 10.3, 1320, 1320, [[34.696, 135.495], [34.695, 135.518], [34.670, 135.515], [34.663, 135.495], [34.682, 135.489], [34.696, 135.495]]),
  E('nagoya_c1', 'R', 'urban_exp', 'chubu', [23], '名古屋高速 都心環狀線', 'Nagoya Expressway Ring Route', '丸之內 ↔ 東別院 ↔ 鶴舞南 ↔ 錦橋', 'Central Nagoya Elevated Ring', 10.3, 780, 780, [[35.178, 136.895], [35.175, 136.918], [35.154, 136.915], [35.155, 136.894], [35.178, 136.895]]),
  E('fukuoka_exp', '環', 'urban_exp', 'kyushu', [40], '福岡高速 環狀線', 'Fukuoka Expressway Circular', '博多站東 ↔ 福岡機場 ↔ 天神北 ↔ 百道', 'Hakata – Fukuoka Airport – Tenjin – Momochi', 35.2, 630, 630, [[33.598, 130.402], [33.595, 130.445], [33.562, 130.435], [33.568, 130.368], [33.592, 130.352], [33.598, 130.402]]),

  // Iconic Cross-Sea Bridges
  E('aqualine', 'CA', 'bridge', 'kanto', [14, 12], '東京灣 Aqua-Line (跨海大橋＋海底隧道)', 'Tokyo Bay Aqua-Line (Bridge + Tunnel)', '川崎浮島 ↔ 海螢PA ↔ 千葉木更津', 'Kawasaki – Umihotaru – Kisarazu', 15.1, 800, 3140, [[35.518, 139.792], [35.464, 139.874], [35.434, 139.955]]),
  E('akashi_bridge', 'E28', 'bridge', 'kinki', [28], '明石海峽大橋 (Pearl Bridge)', 'Akashi Kaikyo Bridge', '神戶舞子 ↔ 淡路松帆 (主跨 1,991m)', 'Kobe Maiko – Awaji Island', 3.9, 910, 2410, [[34.629, 135.033], [34.606, 135.012]]),
  E('seto_ohashi', 'E30', 'bridge', 'shikoku', [33, 37], '瀨戶大橋 (鐵公路雙用橋群)', 'Seto Ohashi Bridge System', '岡山兒島 ↔ 與島 ↔ 香川坂出', 'Kojima – Yoshima – Sakaide', 13.1, 2180, 3670, [[34.442, 133.812], [34.382, 133.815], [34.335, 133.828]]),
  E('rainbow_bridge', '11', 'bridge', 'kanto', [13], '東京・彩虹大橋', 'Rainbow Bridge (Tokyo)', '芝浦 ↔ 台場', 'Shibaura – Odaiba', 1.7, 300, 1320, [[35.639, 139.756], [35.634, 139.772]]),
  E('yokohama_bay', 'B', 'bridge', 'kanto', [14], '橫濱海灣大橋', 'Yokohama Bay Bridge', '本牧埠頭 ↔ 大黑埠頭', 'Honmoku – Daikoku', 0.86, 400, 1320, [[35.451, 139.671], [35.457, 139.680]]),
  E('kanmon_bridge', 'E2A', 'bridge', 'kyushu', [35, 40], '關門橋 (本州 ↔ 九州)', 'Kanmon Bridge (Honshu–Kyushu)', '下關壇之浦 ↔ 北九州門司', 'Shimonoseki – Moji', 1.07, 350, 350, [[33.964, 130.954], [33.954, 130.958]]),
  E('kansai_bridge', 'E71', 'bridge', 'kinki', [27], '關西國際機場聯絡橋 (Sky Gate Bridge)', 'Kansai Intl Airport Sky Gate Bridge', '泉佐野臨空城 ↔ 關西機場人工島', 'Rinku Town – Kansai Airport Island', 3.75, 940, 940, [[34.416, 135.295], [34.434, 135.252]]),
  E('tsunoshima_bridge', '県276', 'bridge', 'chugoku', [35], '角島大橋', 'Tsunoshima Bridge', '下關豐北 ↔ 角島 (絕景跨海免收費)', 'Toyokita – Tsunoshima Island', 1.78, 0, 0, [[34.348, 130.885], [34.354, 130.865]]),
  E('irabu_bridge', '県252', 'bridge', 'kyushu', [47], '沖繩・伊良部大橋', 'Irabu Ohashi Bridge (Miyakojima)', '宮古島 ↔ 伊良部島 (日本最長免費橋 3,540m)', 'Miyako Island – Irabu Island', 3.54, 0, 0, [[24.802, 125.258], [24.818, 125.224]]),

  // Mega Tunnels
  E('seikan_tunnel', '新幹線/在來', 'tunnel', 'hokkaido', [2, 1], '青函隧道 (世界最長海底鐵路隧道)', 'Seikan Undersea Tunnel (53.85 km)', '青森今別 ↔ 津輕海峽海底 ↔ 北海道知內', 'Aomori – Tsugaru Strait – Hokkaido', 53.85, 0, 0, [[41.185, 140.475], [41.325, 140.395], [41.515, 140.345]]),
  E('yamate_tunnel', 'C2', 'tunnel', 'kanto', [13], '首都高 山手隧道 (日本最長道路隧道)', 'Yamate Tunnel (18.2 km)', '品川大井 ↔ 澀谷 ↔ 新宿 ↔ 池袋板橋', 'Ooi – Shibuya – Shinjuku – Itabashi', 18.2, 1320, 1950, [[35.612, 139.748], [35.642, 139.692], [35.692, 139.685], [35.748, 139.706]]),
  E('kanetsu_tunnel', 'E17', 'tunnel', 'chubu', [10, 15], '關越隧道 (貫通上信越豪雪國境)', 'Kan-Etsu Tunnel (11.05 km)', '群馬水上 ↔ 谷川岳地下 ↔ 新潟湯澤', 'Minakami – Mt. Tanigawa – Yuzawa', 11.05, 860, 860, [[36.795, 138.942], [36.875, 138.865]]),
  E('hida_tunnel', 'E41', 'tunnel', 'chubu', [21], '飛驒隧道 (東海北陸道)', 'Hida Tunnel (10.71 km)', '白川鄉 ↔ 飛驒清見', 'Shirakawa-go – Hida Kiyomi', 10.71, 790, 790, [[36.225, 136.935], [36.145, 137.015]]),
];

export function evaluateExpresswayLive(corridor, activeWarningsMap = {}, quakes = [], liveNews = []) {
  const prefIds = corridor.prefIds || [];
  let hasSpecial = false;
  let hasWeatherWarn = false;
  let warnNames = [];

  for (const pid of prefIds) {
    const w = activeWarningsMap[pid];
    if (!w) continue;
    if (w.special?.length) {
      hasSpecial = true;
      warnNames.push(...w.special.map((x) => x.label));
    }
    if (w.warnings?.length) {
      hasWeatherWarn = true;
      warnNames.push(...w.warnings.map((x) => x.label));
    }
  }

  // Check if recent strong earthquake (>= Shindo 4 / scale >= 40) hits same prefecture
  const strongQuake = (quakes || []).find(
    (q) => q.maxScale >= 40 && prefIds.some((pid) => q.prefIds?.includes(pid))
  );

  // Check if NHK transit/disaster news specifically mentions expressway / 通行止め
  const roadNews = (liveNews || []).find(
    (n) =>
      n.cat === 'transit' &&
      /高速|通行止め|渋滞|橋|トンネル/.test(n.title || '') &&
      prefIds.includes(n.prefId)
  );

  if (hasSpecial || strongQuake || roadNews) {
    return {
      flowKey: 'incident',
      ...FLOW_STYLE_MAP.incident,
      reasonZh: strongQuake
        ? `地震警戒 (${strongQuake.hypocenter})`
        : roadNews
        ? roadNews.title.slice(0, 24)
        : `氣象特別警報 (${[...new Set(warnNames)].slice(0, 2).join('・')})`,
      reasonEn: strongQuake
        ? `Quake check (${strongQuake.hypocenter})`
        : 'Weather / Road Alert',
    };
  }

  if (hasWeatherWarn) {
    const uniq = [...new Set(warnNames)].slice(0, 2).join('・');
    return {
      flowKey: 'congested',
      ...FLOW_STYLE_MAP.congested,
      reasonZh: `警報減速 (${uniq})`,
      reasonEn: `Weather advisory (${uniq})`,
    };
  }

  // Urban ring expressways during JST daytime rush are typically moderate
  const jstHour = new Date(Date.now() + 9 * 3600 * 1000).getUTCHours();
  const isRush = (jstHour >= 7 && jstHour <= 9) || (jstHour >= 17 && jstHour <= 20);
  if (corridor.cat === 'urban_exp' && isRush) {
    return {
      flowKey: 'moderate',
      ...FLOW_STYLE_MAP.moderate,
      reasonZh: '都市繁忙時段車多',
      reasonEn: 'Urban rush-hour flow',
    };
  }

  return {
    flowKey: 'smooth',
    ...FLOW_STYLE_MAP.smooth,
    reasonZh: '全線行車暢順',
    reasonEn: 'Normal traffic flow',
  };
}

import { JP_EXTRA_EXPRESSWAYS } from './jpExtendedData';
export const ALL_JP_EXPRESSWAYS = [...JP_EXPRESSWAYS, ...JP_EXTRA_EXPRESSWAYS];

