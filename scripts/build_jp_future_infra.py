#!/usr/bin/env python3
"""
Build public/data/jp-future-infra.json — ALL planned & under-construction roads and railways
across Japan, strictly categorized into 4 layers:
  1. rail_construction  (興建中鐵路 / 建設中鉄道 / Under-Construction Railways)
  2. rail_planned       (規劃中鐵路 / 計画中鉄道 / Planned Railways)
  3. road_construction  (興建中道路 / 建設中道路 / Under-Construction Roads & Expressways)
  4. road_planned       (規劃中道路 / 計画中道路 / Planned Roads & Expressways)

Combines:
  - Source A: Authentic OSM curved geometries (railway=construction/proposed,
              highway=construction/proposed) from scratch/osm/*.geojsonseq + *-rels.opl
  - Source B: Curated 2026-verified national MLIT / JR / NEXCO flagship projects
              (augmenting partial OSM tunnel/bridge fragments with complete corridors
              and trilingual zh/ja/en metadata + expected opening schedules).
"""

import collections
import gzip
import json
import math
import os
import re
import time

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OSM_DIR = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/c766b532-5748-41e7-97d3-9f75f9f5d5f2/scratch/osm'
OUT_FILE = os.path.join(ROOT_DIR, 'public', 'data', 'jp-future-infra.json')

REGIONS = ['shikoku', 'hokkaido', 'chugoku', 'tohoku', 'kyushu', 'kansai', 'chubu', 'kanto']

REGION_LABELS = {
    'hokkaido': ('北海道', '北海道', 'Hokkaido'),
    'tohoku': ('東北', '東北', 'Tohoku'),
    'kanto': ('關東', '関東', 'Kanto'),
    'chubu': ('中部', '中部', 'Chubu'),
    'kansai': ('關西', '関西', 'Kansai'),
    'chugoku': ('中國地方', '中国地方', 'Chugoku'),
    'shikoku': ('四國', '四国', 'Shikoku'),
    'kyushu': ('九州・沖繩', '九州・沖縄', 'Kyushu & Okinawa'),
}


def haversine_km(a, b):
    r = 6371.0
    la1, lo1 = math.radians(a[0]), math.radians(a[1])
    la2, lo2 = math.radians(b[0]), math.radians(b[1])
    dla, dlo = la2 - la1, lo2 - lo1
    h = math.sin(dla / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin(dlo / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(h)))


def encode_polyline(points, precision=1e5):
    out = []
    prev_lat, prev_lng = 0, 0
    for lat, lng in points:
        ilat = int(round(lat * precision))
        ilng = int(round(lng * precision))
        for val in (ilat - prev_lat, ilng - prev_lng):
            v = ~(val << 1) if val < 0 else (val << 1)
            while v >= 0x20:
                out.append(chr((0x20 | (v & 0x1F)) + 63))
                v >>= 5
            out.append(chr(v + 63))
        prev_lat, prev_lng = ilat, ilng
    return ''.join(out)


def rdp(pts, eps):
    if len(pts) <= 2:
        return pts
    a, b = pts[0], pts[-1]
    dx, dy = b[0] - a[0], b[1] - a[1]
    l2 = dx * dx + dy * dy
    max_d = -1.0
    idx = 0
    for i in range(1, len(pts) - 1):
        p = pts[i]
        if l2 < 1e-18:
            d = math.hypot(p[0] - a[0], p[1] - a[1])
        else:
            t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2))
            d = math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))
        if d > max_d:
            max_d = d
            idx = i
    if max_d > eps:
        left = rdp(pts[: idx + 1], eps)
        right = rdp(pts[idx:], eps)
        return left[:-1] + right
    return [a, b]


def fast_stitch(segs, prec=5):
    """Merge endpoint-connected linestrings cleanly."""
    if not segs:
        return []
    def key(pt):
        return (round(pt[0], prec), round(pt[1], prec))

    adj = collections.defaultdict(list)
    active = []
    for s in segs:
        if len(s) >= 2:
            idx = len(active)
            active.append(list(s))
            adj[key(s[0])].append((idx, 0))
            adj[key(s[-1])].append((idx, 1))

    used = [False] * len(active)
    chains = []
    for i in range(len(active)):
        if used[i]:
            continue
        used[i] = True
        chain = list(active[i])
        # extend forward
        while True:
            k = key(chain[-1])
            nxt = None
            for cand, end in adj[k]:
                if not used[cand]:
                    nxt = (cand, end)
                    break
            if nxt is None:
                break
            cand, end = nxt
            used[cand] = True
            seg = active[cand]
            if end == 1:
                seg = list(reversed(seg))
            chain.extend(seg[1:])
        # extend backward
        while True:
            k = key(chain[0])
            nxt = None
            for cand, end in adj[k]:
                if not used[cand]:
                    nxt = (cand, end)
                    break
            if nxt is None:
                break
            cand, end = nxt
            used[cand] = True
            seg = active[cand]
            if end == 0:
                seg = list(reversed(seg))
            chain = seg[:-1] + chain
        chains.append(chain)
    return chains


def chain_km(pts):
    return sum(haversine_km(pts[i - 1], pts[i]) for i in range(1, len(pts)))


def chains_route_km(chains):
    """Deduplicate parallel dual-carriageway/double-track segments with ~100m grid."""
    ordered = sorted(chains, key=chain_km, reverse=True)
    occ = set()
    tot = 0.0
    for c in ordered:
        new_cells = []
        for i in range(1, len(c)):
            a, b = c[i - 1], c[i]
            skm = haversine_km(a, b)
            if skm <= 0:
                continue
            steps = max(1, int(math.ceil(skm / 0.1)))
            step_km = skm / steps
            for k in range(steps):
                t = (k + 0.5) / steps
                la = a[0] + (b[0] - a[0]) * t
                lo = a[1] + (b[1] - a[1]) * t
                cx, cy = int(math.floor(la * 900)), int(math.floor(lo * 900))
                if not any((cx + dx, cy + dy) in occ for dx in (-1, 0, 1) for dy in (-1, 0, 1)):
                    tot += step_km
                new_cells.append((cx, cy))
        occ.update(new_cells)
    return tot


def decode_opl(s):
    if '%' not in s:
        return s
    return re.sub(r'%([0-9a-fA-F]+)%', lambda m: chr(int(m.group(1), 16)), s)


def parse_opl_way_names(path):
    """Map OSM way id ('w123') -> relation name & operator from .opl file."""
    way_info = {}
    if not os.path.exists(path):
        return way_info
    with open(path, 'r', encoding='utf-8', errors='replace') as fh:
        for line in fh:
            if not line.startswith('r'):
                continue
            t_idx = line.find(' T')
            m_idx = line.find(' M', t_idx if t_idx >= 0 else 0)
            if t_idx < 0 or m_idx < 0:
                continue
            t_str = line[t_idx + 2:m_idx]
            tags = {}
            for kv in t_str.split(','):
                if '=' in kv:
                    k, v = kv.split('=', 1)
                    tags[decode_opl(k)] = decode_opl(v)
            rname = (tags.get('name') or tags.get('name:ja') or '').strip()
            rop = (tags.get('operator') or '').strip()
            if not rname:
                continue
            m_str = line[m_idx + 2:].strip()
            for mem in m_str.split(','):
                if mem.startswith('w'):
                    wid = mem.split('@', 1)[0]
                    if wid not in way_info:
                        way_info[wid] = (rname, rop)
    return way_info


def clean_project_name(raw):
    if not raw:
        return ''
    s = raw.replace('\u3000', ' ').strip()
    s = re.sub(r';.*$', '', s).strip()
    s = re.sub(r'\s*[（(](上り|下り|内回り|外回り|北行|南行|東行|西行|掘削済|仮称|計画中|建設中)[）)]\s*$', '', s).strip()
    return s


# Filter out tiny depot tracks / sidings / platform numbers from OSM rail construction/proposed
SKIP_RAIL_SUBSTRS = (
    '番線', '引上線', '留置線', '保守線', '回送線', '車庫', '基地線', '側線', '渡り線', 'platform',
)

SKIP_HW_SUBTYPES = {'footway', 'path', 'cycleway', 'steps', 'pedestrian', 'service', 'track', 'residential', 'living_street'}


# -----------------------------------------------------------------------------
# CURATED 2026 NATIONWIDE FLAGSHIP PROJECTS (MLIT / JR / NEXCO / Metro)
# Each entry provides verified trilingual metadata, opening schedule, and
# smooth multi-waypoint corridor geometry; if OSM has matching ways (via osmMatch),
# authentic OSM curves are merged/preferred and deduplicated cleanly!
# -----------------------------------------------------------------------------
CURATED_PROJECTS = {
    'rail_construction': [
        {
            'id': 'rc_chuo_maglev_ngy',
            'ja': 'リニア中央新幹線（品川〜名古屋）',
            'zh': '磁浮中央新幹線（品川–名古屋）',
            'en': 'Chuo Shinkansen Maglev (Shinagawa–Nagoya)',
            'o': 'JR東海',
            'sec': '品川〜橋本〜甲府〜飯田〜中津川〜名古屋',
            'open': '2034年以降（静岡工区調整中）',
            'openJa': '2034年以降（調整中）',
            'openEn': '2034+ (Shizuoka tunnel under adjustment)',
            'km': 285.6,
            'osmMatch': ['中央新幹線'],
            'sumZh': '日本首條超導磁浮幹線，最高時速 505 km/h，品川至名古屋僅需約 40 分鐘，全線約 86% 為深層隧道。',
            'sumJa': '最高時速505km/hの超電導リニア新幹線。品川〜名古屋間を約40分で結ぶ国家プロジェクト。',
            'sumEn': 'Superconducting Maglev line (505 km/h) linking Shinagawa and Nagoya in ~40 min; ~86% underground tunnels.',
            'coords': [
                [35.6285, 139.7388], [35.6050, 139.6150], [35.5950, 139.3450],
                [35.5880, 139.0450], [35.5750, 138.8050], [35.5950, 138.5730],
                [35.5800, 138.3000], [35.5450, 138.1200], [35.5150, 137.8480],
                [35.4850, 137.5050], [35.4200, 137.3350], [35.3350, 137.1300],
                [35.2450, 136.9950], [35.1709, 136.8815],
            ],
        },
        {
            'id': 'rc_hokkaido_shk_sap',
            'ja': '北海道新幹線（新函館北斗〜札幌）',
            'zh': '北海道新幹線（新函館北斗–札幌）',
            'en': 'Hokkaido Shinkansen Extension (Shin-Hakodate-Hokuto–Sapporo)',
            'o': 'JR北海道 / JRTT',
            'sec': '新函館北斗〜新八雲〜長万部〜倶知安〜新小樽〜札幌',
            'open': '2038年度目標（工期精査中）',
            'openJa': '2038年度頃（精査中）',
            'openEn': 'Target ~FY2038 (under schedule review)',
            'km': 211.5,
            'osmMatch': ['北海道新幹線'],
            'sumZh': '貫通渡島半島至札幌市中心，全線約 80% 採長大隧道穿越羊蹄山與後志山區，完工後東京至札幌約 4.5 小時。',
            'sumJa': '新函館北斗から長万部・倶知安・新小樽を経て札幌へ延伸する整備新幹線。全線の約8割がトンネル区間。',
            'sumEn': '211.5 km northern Shinkansen extension via Oshamanbe, Kutchan & Shin-Otaru into Sapporo (~80% tunnels).',
            'coords': [
                [41.9046, 140.6484], [42.0600, 140.5300], [42.2480, 140.2680],
                [42.5125, 140.3750], [42.7350, 140.5950], [42.9016, 140.7453],
                [43.0550, 140.9200], [43.1660, 141.0150], [43.1450, 141.1850],
                [43.0950, 141.2950], [43.0686, 141.3508],
            ],
        },
        {
            'id': 'rc_naniwasuji',
            'ja': 'なにわ筋線（大阪〜JR難波・新今宮）',
            'zh': '難波筋線（大阪–JR難波・新今宮）',
            'en': 'Naniwasuji Line (Osaka Umekita–JR Namba / Shin-Imamiya)',
            'o': '関西高速鉄道 / JR西日本・南海電鉄',
            'sec': '大阪（うめきた）〜中之島〜西本町〜南海新難波〜JR難波・新今宮',
            'open': '2031年春開業予定',
            'openJa': '2031年春開業予定',
            'openEn': 'Expected Spring 2031',
            'km': 7.2,
            'osmMatch': ['なにわ筋線'],
            'sumZh': '南北貫通大阪都心新地下鐵路，連接梅田直達關西機場（JR遙號與南海Rapi:t直通，大幅縮短往返關空時間）。',
            'sumJa': '大阪駅（うめきた）とJR難波・南海新今宮を結ぶ地下新線。関空特急「はるか」「ラピート」が梅田へ直通。',
            'sumEn': 'Underground Osaka north-south rail corridor linking Umekita directly with JR Namba & Nankai KIX Airport expresses.',
            'coords': [
                [34.7042, 135.4932], [34.6915, 135.4895], [34.6822, 135.4930],
                [34.6675, 135.4955], [34.6645, 135.4962], [34.6502, 135.5006],
            ],
        },
        {
            'id': 'rc_haneda_access_east',
            'ja': '羽田空港アクセス線（東山手ルート）',
            'zh': '羽田機場聯絡線（東山手路線）',
            'en': 'JR Haneda Airport Access Line (East Yamate Route)',
            'o': 'JR東日本',
            'sec': '田町〜東京貨物ターミナル〜羽田空港新駅',
            'open': '2031年度開業予定',
            'openJa': '2031年度開業予定',
            'openEn': 'Expected FY2031',
            'km': 12.4,
            'osmMatch': ['羽田空港アクセス線'],
            'sumZh': 'JR東日本直通羽田機場第1・2航廈的新線，東京站至羽田機場最快約 18 分鐘，免轉乘直達宇都宮線・高崎線・常磐線。',
            'sumJa': '東京駅から羽田空港新駅へ乗換なし約18分で結ぶJR東日本の空港アクセス新線（大汐線改修＋海底トンネル）。',
            'sumEn': 'Direct JR East line from Tamachi/Tokyo to new Haneda Airport terminal station (~18 min from Tokyo Stn).',
            'coords': [
                [35.6457, 139.7476], [35.6290, 139.7520], [35.6030, 139.7515],
                [35.5865, 139.7570], [35.5680, 139.7660], [35.5520, 139.7760],
                [35.5494, 139.7848],
            ],
        },
        {
            'id': 'rc_metro_yurakucho',
            'ja': '東京メトロ有楽町線延伸（豊洲〜住吉）',
            'zh': '東京メトロ有樂町線延伸（豐洲–住吉）',
            'en': 'Tokyo Metro Yurakucho Line Extension (Toyosu–Sumiyoshi)',
            'o': '東京メトロ',
            'sec': '豊洲〜枝川〜東陽町〜千石〜住吉',
            'open': '2030年代半ば開業予定',
            'openJa': '2030年代半ば開業予定',
            'openEn': 'Expected mid-2030s',
            'km': 4.8,
            'osmMatch': ['有楽町線豊洲〜住吉延伸', '東京メトロ有楽町線'],
            'sumZh': '貫通江東區南北的 8 號線支線，串聯豐洲臨海副都心、東陽町與半藏門線住吉站，紓解東西線擁擠。',
            'sumJa': '豊洲と住吉を結ぶ約4.8kmの地下鉄延伸工事。東陽町で東西線、住吉で半蔵門線・都営新宿線に接続。',
            'sumEn': '4.8 km Tokyo Metro branch linking Toyosu, Toyocho and Sumiyoshi across Koto Ward.',
            'coords': [
                [35.6550, 139.7962], [35.6612, 139.8085], [35.6695, 139.8174],
                [35.6798, 139.8165], [35.6892, 139.8157],
            ],
        },
        {
            'id': 'rc_metro_namboku',
            'ja': '東京メトロ南北線延伸（白金高輪〜品川）',
            'zh': '東京メトロ南北線延伸（白金高輪–品川）',
            'en': 'Tokyo Metro Namboku Line Extension (Shirokane-Takanawa–Shinagawa)',
            'o': '東京メトロ',
            'sec': '白金高輪〜品川',
            'open': '2030年代半ば開業予定',
            'openJa': '2030年代半ば開業予定',
            'openEn': 'Expected mid-2030s',
            'km': 2.5,
            'osmMatch': ['東京メトロ南北線分岐線', '南北線延伸'],
            'sumZh': '連接白金高輪與品川（リニア中央新幹線起點），強化六本木・赤坂至品川及羽田機場的軌道連通。',
            'sumJa': '白金高輪からリニア始発駅となる品川駅へ直結する約2.5kmの地下鉄延伸事業。',
            'sumEn': '2.5 km subway branch connecting Shirokane-Takanawa directly to Shinagawa (Maglev terminal).',
            'coords': [
                [35.6431, 139.7341], [35.6365, 139.7358], [35.6285, 139.7388],
            ],
        },
        {
            'id': 'rc_osaka_mono_south',
            'ja': '大阪モノレール南伸（門真市〜瓜生堂）',
            'zh': '大阪單軌電車南延（門真市–瓜生堂）',
            'en': 'Osaka Monorail South Extension (Kadoma-shi–Uryudo)',
            'o': '大阪モノレール',
            'sec': '門真市〜門真南〜鴻池新田〜荒本〜瓜生堂',
            'open': '2033年開業目標',
            'openJa': '2033年開業目標',
            'openEn': 'Target 2033',
            'km': 8.9,
            'osmMatch': ['大阪モノレール本線'],
            'sumZh': '沿中央環狀線向南延伸 8.9 公里，新增 4 站串聯長堀鶴見綠地線、JR學研都市線、中央線與近鐵奈良線。',
            'sumJa': '門真市から東大阪市の瓜生堂（仮称）まで8.9km延伸し、JR学研都市線・中央線・近鉄奈良線と結節。',
            'sumEn': '8.9 km southward monorail extension with 4 new stations linking Osaka eastern radial rail lines.',
            'coords': [
                [34.7376, 135.5784], [34.7160, 135.5955], [34.7024, 135.6033],
                [34.6824, 135.5988], [34.6634, 135.6020],
            ],
        },
        {
            'id': 'rc_tama_mono_ext',
            'ja': '多摩都市モノレール延伸（上北台〜箱根ケ崎）',
            'zh': '多摩都市單軌延伸（上北台–箱根ケ崎）',
            'en': 'Tama Monorail Extension (Kamikitadai–Hakonegasaki)',
            'o': '多摩都市モノレール',
            'sec': '上北台〜武蔵村山〜箱根ケ崎',
            'open': '2030年代半ば目標',
            'openJa': '2030年代半ば目標',
            'openEn': 'Target mid-2030s',
            'km': 7.0,
            'osmMatch': ['多摩都市モノレール'],
            'sumZh': '沿新青梅街道向西延伸 7 公里，解決東京都唯一無鐵路市「武藏村山市」的軌道空白並接駁 JR 八高線。',
            'sumJa': '上北台から武蔵村山市内を経てJR八高線箱根ケ崎駅まで約7.0km延伸（7駅新設予定）。',
            'sumEn': '7.0 km westward extension along Shin-Ome Kaido bringing rail transit to Musashimurayama and JR Hachiko Line.',
            'coords': [
                [35.7457, 139.4158], [35.7495, 139.3940], [35.7540, 139.3735],
                [35.7628, 139.3545], [35.7713, 139.3468],
            ],
        },
    ],

    'rail_planned': [
        {
            'id': 'rp_hokuriku_osaka',
            'ja': '北陸新幹線（敦賀〜小浜・京都〜新大阪）',
            'zh': '北陸新幹線（敦賀–小濱・京都–新大阪）',
            'en': 'Hokuriku Shinkansen Extension (Tsuruga–Obama–Kyoto–Shin-Osaka)',
            'o': 'JR西日本 / JRTT',
            'sec': '敦賀〜東小浜〜京都〜松井山手〜新大阪',
            'open': '計画中（環境アセス・詳細ルート検討）',
            'openJa': '計画中（詳細ルート・着工調整中）',
            'openEn': 'Planned (EIA & route finalization)',
            'km': 140.0,
            'osmMatch': ['北陸新幹線', '小浜市附近'],
            'sumZh': '北陸新幹線最終延伸段，採小濱・京都ルート方案銜接關西樞紐新大阪，實現東京—金澤—大阪環狀新幹線網。',
            'sumJa': '敦賀から小浜・京都・松井山手を経て新大阪へ至る整備新幹線計画区間。',
            'sumEn': 'Planned 140 km final leg of Hokuriku Shinkansen linking Tsuruga to Kyoto and Shin-Osaka.',
            'coords': [
                [35.6448, 136.0764], [35.5600, 135.9100], [35.4835, 135.7640],
                [35.2900, 135.7400], [35.0900, 135.7550], [34.9858, 135.7588],
                [34.8350, 135.7220], [34.7750, 135.6100], [34.7335, 135.5002],
            ],
        },
        {
            'id': 'rp_chuo_maglev_osaka',
            'ja': 'リニア中央新幹線（名古屋〜新大阪）',
            'zh': '磁浮中央新幹線（名古屋–新大阪）',
            'en': 'Chuo Shinkansen Maglev Phase 2 (Nagoya–Shin-Osaka)',
            'o': 'JR東海',
            'sec': '名古屋〜三重県〜奈良市付近〜新大阪',
            'open': '計画中（名古屋開業後に着工予定）',
            'openJa': '計画中（環境調査・ルート選定中）',
            'openEn': 'Planned (environmental survey phase)',
            'km': 152.0,
            'osmMatch': [],
            'sumZh': '磁浮中央新幹線第二期，經三重縣龜山附近與奈良市附近直達新大阪，東京至大阪僅約 67 分鐘。',
            'sumJa': '名古屋から三重・奈良を経て新大阪へ延伸するリニア2期区間。品川〜新大阪間を約67分で結ぶ計画。',
            'sumEn': 'Second phase of Chuo Shinkansen Maglev via Mie & Nara to Shin-Osaka (Tokyo–Osaka in ~67 min).',
            'coords': [
                [35.1709, 136.8815], [35.0400, 136.6600], [34.8800, 136.4400],
                [34.7500, 136.1400], [34.6850, 135.8150], [34.7150, 135.6400],
                [34.7335, 135.5002],
            ],
        },
        {
            'id': 'rp_nishikyushu_gap',
            'ja': '西九州新幹線（新鳥栖〜武雄温泉 計画区間）',
            'zh': '西九州新幹線（新鳥栖–武雄溫泉 規劃段）',
            'en': 'Nishi-Kyushu Shinkansen Planned Link (Shin-Tosu–Takeo-Onsen)',
            'o': 'JR九州 / 国土交通省',
            'sec': '新鳥栖〜佐賀〜武雄温泉',
            'open': '計画中（整備方式協議中）',
            'openJa': '計画中（整備方式協議中）',
            'openEn': 'Planned (alignment/gauge talks ongoing)',
            'km': 51.0,
            'osmMatch': [],
            'sumZh': '銜接九州新幹線新鳥栖與已通車的武雄溫泉–長崎段之未整備區間，目前就全線標準軌與路線方案協商中。',
            'sumJa': '博多方面と武雄温泉〜長崎間を結ぶ西九州新幹線の未整備区間。佐賀県・国交省・JR九州で協議中。',
            'sumEn': 'Planned 51 km missing link connecting Hakata/Shin-Tosu directly to Takeo-Onsen & Nagasaki.',
            'coords': [
                [33.3701, 130.4910], [33.3150, 130.3800], [33.2643, 130.2974],
                [33.2420, 130.1550], [33.1966, 130.0235],
            ],
        },
        {
            'id': 'rp_rinkai_subway',
            'ja': '都心部・臨海地域地下鉄（東京〜有明）',
            'zh': '東京都心・臨海地域地鐵（東京–有明）',
            'en': 'Tokyo Rinkai Waterfront Subway (Tokyo–Ariake)',
            'o': '東京都 / 鉄道・運輸機構',
            'sec': '東京〜新銀座〜新築地〜勝どき〜晴海〜豊洲市場〜有明',
            'open': '2040年頃開業目標',
            'openJa': '2040年頃開業目標',
            'openEn': 'Target ~2040',
            'km': 6.1,
            'osmMatch': [],
            'sumZh': '連結東京站、築地再開發區、勝鬨、晴海與有明臨海副都心的新地鐵線，預留直通筑波快線與羽田之構想。',
            'sumJa': '東京駅から銀座・築地・勝どき・晴海・豊洲市場を経て有明・東京ビッグサイトを結ぶ新地下鉄計画。',
            'sumEn': 'Planned 6.1 km waterfront subway connecting Tokyo Station, Tsukiji, Harumi & Ariake.',
            'coords': [
                [35.6812, 139.7671], [35.6708, 139.7685], [35.6642, 139.7715],
                [35.6589, 139.7768], [35.6525, 139.7825], [35.6442, 139.7842],
                [35.6345, 139.7932],
            ],
        },
        {
            'id': 'rp_haneda_west_rinkai',
            'ja': '羽田空港アクセス線（西山手・臨海部ルート）',
            'zh': '羽田機場聯絡線（西山手・臨海部路線）',
            'en': 'JR Haneda Airport Access Line (West Yamate & Rinkai Routes)',
            'o': 'JR東日本',
            'sec': '新宿・大崎 / 新木場・東京テレポート〜羽田空港新駅',
            'open': '計画中（東山手開業後に順次整備）',
            'openJa': '計画中（東山手ルートに続き整備予定）',
            'openEn': 'Planned (following East Yamate opening)',
            'km': 16.5,
            'osmMatch': ['羽田空港アクセス線（臨海部ルート）'],
            'sumZh': '串聯新宿・澀谷（埼京線・臨海線）及新木場・台場直達羽田機場新站的兩條後續聯絡支線。',
            'sumJa': '新宿・渋谷方面（西山手ルート）および新木場・お台場方面（臨海部ルート）から羽田空港へ直結する計画線。',
            'sumEn': 'Planned western (Shinjuku/Osaki) and waterfront (Shin-Kiba) JR feeder branches into Haneda Airport.',
            'coords': [
                [35.6197, 139.7286], [35.6050, 139.7485], [35.5865, 139.7570],
                [35.6272, 139.7791], [35.6060, 139.7680], [35.5865, 139.7570],
            ],
            'multi': [
                [[35.6197, 139.7286], [35.6065, 139.7450], [35.5865, 139.7570]],
                [[35.6272, 139.7791], [35.6070, 139.7685], [35.5865, 139.7570]],
            ],
        },
        {
            'id': 'rp_kamakama',
            'ja': '新空港線（蒲蒲線：矢口渡〜蒲田〜京急蒲田）',
            'zh': '新空港線（蒲蒲線：蒲田–京急蒲田）',
            'en': 'Shin-Kuko Line (Kamakama Link: Kamata–Keikyu-Kamata)',
            'o': '羽田エアポートライン / 東急・大田区',
            'sec': '矢口渡〜蒲田〜京急蒲田',
            'open': '2040年代前半目標（事業計画推進中）',
            'openJa': '計画中（都市鉄道利便増進事業）',
            'openEn': 'Planned (first phase Kamata–Keikyu-Kamata)',
            'km': 0.8,
            'osmMatch': [],
            'sumZh': '打通東急多摩川線蒲田站與京急蒲田站之間的 800 公尺斷點，強化澀谷・自由之丘往羽田機場的軌道轉乘。',
            'sumJa': '東急多摩川線蒲田駅と京急蒲田駅を結ぶ短絡新線。渋谷・中目黒方面からの羽田空港アクセスを大幅に改善。',
            'sumEn': '0.8 km underground connector linking Tokyu Kamata and Keikyu-Kamata for faster western-Tokyo access to Haneda.',
            'coords': [
                [35.5625, 139.7160], [35.5618, 139.7202], [35.5613, 139.7242],
            ],
        },
        {
            'id': 'rp_yokohama_blue_ext',
            'ja': '横浜市営地下鉄ブルーライン延伸（あざみ野〜新百合ヶ丘）',
            'zh': '橫濱市營地鐵藍線延伸（薊野–新百合丘）',
            'en': 'Yokohama Subway Blue Line Extension (Azamino–Shin-Yurigaoka)',
            'o': '横浜市交通局',
            'sec': 'あざみ野〜嶮山〜すすき野〜王禅寺〜新百合ヶ丘',
            'open': '計画中（事業化推進）',
            'openJa': '計画中（2030年代開業目指す）',
            'openEn': 'Planned (~6.5 km extension)',
            'km': 6.5,
            'osmMatch': ['横浜市営地下鉄ブルーライン延伸'],
            'sumZh': '自東急田園都市線薊野站向北延伸 6.5 公里直抵小田急線新百合丘站，串聯橫濱北部與川崎麻生區。',
            'sumJa': 'あざみ野から川崎市麻生区の新百合ヶ丘まで約6.5km延伸し、小田急線と新横浜を結ぶ計画。',
            'sumEn': '6.5 km Blue Line extension from Azamino to Odakyu Shin-Yurigaoka linking Shin-Yokohama and Kawasaki.',
            'coords': [
                [35.5685, 139.5535], [35.5765, 139.5355], [35.5845, 139.5205],
                [35.5930, 139.5125], [35.6038, 139.5076],
            ],
        },
        {
            'id': 'rp_saitama_iwatsuki',
            'ja': '埼玉高速鉄道延伸（浦和美園〜岩槻）',
            'zh': '埼玉高速鐵道延伸（浦和美園–岩槻）',
            'en': 'Saitama Railway Extension (Urawa-Misono–Iwatsuki)',
            'o': '埼玉高速鉄道 / さいたま市',
            'sec': '浦和美園〜中間駅〜岩槻',
            'open': '計画中（2041年度目標検討）',
            'openJa': '計画中（鉄道事業許可申請へ検討中）',
            'openEn': 'Planned (targeting ~FY2041)',
            'km': 7.2,
            'osmMatch': [],
            'sumZh': '延伸埼玉高速鐵道（直通東京メトロ南北線）至東武野田線岩槻站，完善埼玉東部南北動脈。',
            'sumJa': '浦和美園から東武アーバンパークライン岩槻駅まで約7.2km延伸する地下鉄7号線延伸計画。',
            'sumEn': '7.2 km northern extension of Saitama Rapid Railway from Urawa-Misono to Iwatsuki.',
            'coords': [
                [35.8935, 139.7285], [35.9180, 139.7215], [35.9360, 139.7080],
                [35.9502, 139.6932],
            ],
        },
        {
            'id': 'rp_sotetsu_izumino',
            'ja': '相鉄いずみ野線延伸（湘南台〜倉見）',
            'zh': '相鐵泉野線延伸（湘南台–倉見）',
            'en': 'Sotetsu Izumino Line Extension (Shonandai–Kurami)',
            'o': '相模鉄道 / 神奈川県',
            'sec': '湘南台〜慶応大学（SFC）〜倉見',
            'open': '計画中（慶応大学まで優先検討）',
            'openJa': '計画中（慶応大学まで優先検討中）',
            'openEn': 'Planned (SFC Campus phase prioritized)',
            'km': 6.6,
            'osmMatch': [],
            'sumZh': '自湘南台經慶應義塾大學湘南藤澤校區（SFC）延伸至 JR 相模線倉見站（東海道新幹線新站構想地）。',
            'sumJa': '湘南台から慶応義塾大学SFCを経てJR相模線倉見駅へ結ぶ計画路線。',
            'sumEn': '6.6 km planned extension via Keio SFC campus to JR Sagami Line Kurami Station.',
            'coords': [
                [35.3964, 139.4666], [35.3885, 139.4275], [35.3820, 139.3785],
            ],
        },
        {
            'id': 'rp_hankyu_shinosaka',
            'ja': '阪急新大阪連絡線・なにわ筋連絡線',
            'zh': '阪急新大阪聯絡線・難波筋聯絡線',
            'en': 'Hankyu Shin-Osaka & Naniwasuji Connector Lines',
            'o': '阪急電鉄',
            'sec': '新大阪〜十三〜大阪（うめきた）',
            'open': '計画中（2031年以降の開業目指す）',
            'openJa': '計画中（事業化へ協議中）',
            'openEn': 'Planned (post-2031 target)',
            'km': 5.6,
            'osmMatch': ['阪急新大阪線'],
            'sumZh': '從阪急樞紐十三站興建兩條地下聯絡線，分別直達新幹線新大阪站及難波筋線大阪站，貫通關空與京都・神戶。',
            'sumJa': '十三から新大阪と大阪駅（うめきた）を結ぶ阪急電鉄の地下連絡線計画。',
            'sumEn': 'Planned underground Hankyu links connecting Juso directly to Shin-Osaka and Umekita/Naniwasuji Line.',
            'multi': [
                [[34.7335, 135.5002], [34.7260, 135.4905], [34.7200, 135.4832]],
                [[34.7200, 135.4832], [34.7120, 135.4880], [34.7042, 135.4932]],
            ],
        },
        {
            'id': 'rp_utsunomiya_lrt_west',
            'ja': '宇都宮ライトレール西側延伸（JR宇都宮駅西口〜教育会館前）',
            'zh': '宇都宮輕軌西側延伸（宇都宮站西口–教育會館前）',
            'en': 'Utsunomiya Lightline West Extension',
            'o': '宇都宮ライトレール / 宇都宮市',
            'sec': 'JR宇都宮駅西口〜東武宇都宮〜教育会館前',
            'open': '2030年代前半開業目標',
            'openJa': '2030年代前半開業目標',
            'openEn': 'Target early 2030s',
            'km': 5.0,
            'osmMatch': ['宇都宮西ライトレール線'],
            'sumZh': '穿過 JR 宇都宮站向西延伸至東武宇都宮與大谷方向，成為貫通宇都宮東西中心街區的完整 LRT 幹線。',
            'sumJa': '芳賀・宇都宮LRTをJR宇都宮駅から西口大通り・東武宇都宮方面へ約5km延伸する計画。',
            'sumEn': '5.0 km westward LRT extension through downtown Utsunomiya toward Tobu-Utsunomiya & Kyoikukaikan.',
            'coords': [
                [36.5590, 139.8984], [36.5608, 139.8860], [36.5612, 139.8740],
                [36.5625, 139.8550], [36.5635, 139.8400],
            ],
        },
        {
            'id': 'rp_astram_ext',
            'ja': 'アストラムライン延伸（西風新都線：広域公園前〜西広島）',
            'zh': '廣島 Astram Line 延伸（西風新都線：廣域公園前–西廣島）',
            'en': 'Hiroshima Astram Line Extension (Seifu-Shinto–Nishi-Hiroshima)',
            'o': '広島高速交通 / 広島市',
            'sec': '広域公園前〜五月が丘〜己斐上〜JR西広島',
            'open': '2030年代後半目標',
            'openJa': '2030年代後半開業目標',
            'openEn': 'Target late 2030s',
            'km': 7.1,
            'osmMatch': ['西風新都線'],
            'sumZh': '延伸廣島新交通系統形成都心環狀網，連結廣域公園前至 JR 山陽本線西廣島站。',
            'sumJa': '広域公園前から西風新都・己斐地区を経てJR西広島駅へ結ぶ環状化延伸計画（約7.1km）。',
            'sumEn': '7.1 km AGT extension completing Hiroshima urban rail loop to JR Nishi-Hiroshima Station.',
            'coords': [
                [34.4415, 132.4085], [34.4265, 132.3990], [34.4140, 132.4110],
                [34.4040, 132.4215], [34.3976, 132.4280],
            ],
        },
        {
            'id': 'rp_shikoku_shk',
            'ja': '四国新幹線（基本計画路線：岡山〜高松・松山・徳島・高知）',
            'zh': '四國新幹線（基本計畫路線）',
            'en': 'Shikoku Shinkansen (Basic Plan Corridors)',
            'o': '基本計画路線（国土交通省）',
            'sec': '岡山〜高松〜松山 / 徳島〜高知（基本計画）',
            'open': '基本計画（整備計画格上げ要望中）',
            'openJa': '基本計画路線（法定調査検討中）',
            'openEn': 'Basic Plan (feasibility studies)',
            'km': 320.0,
            'osmMatch': [],
            'sumZh': '連結本州岡山經瀨戶大橋串聯四國四縣首府（高松・松山・德島・高知）的基本計畫高速鐵路構想。',
            'sumJa': '瀬戸大橋経由で高松・松山・徳島・高知の四国4県都を結ぶ基本計画新幹線。',
            'sumEn': 'Basic-plan Shinkansen vision linking Okayama across Seto-Ohashi to Takamatsu, Matsuyama, Tokushima & Kochi.',
            'multi': [
                [[34.6663, 133.9185], [34.3130, 133.8568], [34.3506, 134.0466], [34.0746, 134.5513]],
                [[34.3130, 133.8568], [34.0000, 133.5500], [33.9500, 133.2800], [33.8400, 132.7515]],
                [[34.2300, 133.7900], [33.9500, 133.7800], [33.5670, 133.5435]],
            ],
        },
        {
            'id': 'rp_tx_tokyo',
            'ja': 'つくばエクスプレス都心延伸（秋葉原〜東京）',
            'zh': '筑波快線都心延伸（秋葉原–東京）',
            'en': 'Tsukuba Express Extension (Akihabara–Tokyo Station)',
            'o': '首都圏新都市鉄道',
            'sec': '秋葉原〜東京（臨海地下鉄接続構想）',
            'open': '計画構想（都心・臨海地下鉄接続検討）',
            'openJa': '計画構想（臨海地下鉄との接続検討）',
            'openEn': 'Planned concept (linking with Rinkai Subway)',
            'km': 2.0,
            'osmMatch': [],
            'sumZh': '將筑波快線由秋葉原往南延伸至東京站，並評估與都心・臨海地域地鐵直通運轉。',
            'sumJa': '秋葉原駅から東京駅方面へ延伸し、都心部・臨海地域地下鉄との接続を目指す構想。',
            'sumEn': 'Planned 2 km southward extension of Tsukuba Express to Tokyo Station with possible Rinkai Subway through-service.',
            'coords': [
                [35.6984, 139.7731], [35.6905, 139.7705], [35.6812, 139.7671],
            ],
        },
        {
            'id': 'rp_okinawa_rail',
            'ja': '沖縄鉄軌道（那覇〜名護 計画構想）',
            'zh': '沖繩鐵軌道（那霸–名護 規劃構想）',
            'en': 'Okinawa Main Island Rail Corridor (Naha–Nago Plan)',
            'o': '沖縄県（計画検討中）',
            'sec': '那覇〜浦添〜沖縄市〜うるま〜恩納〜名護',
            'open': '計画検討中（導入ルート選定）',
            'openJa': '計画検討中',
            'openEn': 'Planned (corridor study)',
            'km': 70.0,
            'osmMatch': [],
            'sumZh': '縱貫沖繩本島南北約 70 公里的新型軌道交通構想，連結那霸至名護，緩解國道 58 號與沖繩自動車道壅塞。',
            'sumJa': '那覇から沖縄市・恩納村を経て名護まで沖縄本島を縦断する約70kmの新鉄軌道計画。',
            'sumEn': 'Planned ~70 km spine railway connecting Naha, Okinawa City & Nago across Okinawa Main Island.',
            'coords': [
                [26.2144, 127.6791], [26.2560, 127.7160], [26.3344, 127.8056],
                [26.4300, 127.8450], [26.5000, 127.8550], [26.5915, 127.9775],
            ],
        },
    ],

    'road_construction': [
        {
            'id': 'rdc_shin_tomei',
            'ja': 'E1A 新東名高速道路（新秦野IC〜新御殿場IC）',
            'zh': 'E1A 新東名高速公路（新秦野IC–新御殿場IC）',
            'en': 'E1A Shin-Tomei Expressway (Shin-Hadano–Shin-Gotemba)',
            'o': 'NEXCO中日本',
            'sec': '新秦野IC〜山北スマートIC〜小山PA〜新御殿場IC',
            'open': '2028年度以降（高松トンネル難工事中）',
            'openJa': '2028年度以降（高松トンネル掘削中）',
            'openEn': 'FY2028+ (Takamatsu Tunnel excavation ongoing)',
            'km': 25.2,
            'osmMatch': ['新東名高速道路'],
            'sumZh': '新東名最後未開通關鍵段（25.2km），全線貫通後將徹底分流東名高速大井松田–御殿場瓶頸路段。',
            'sumJa': '新東名高速道路の最終未開通区間（約25km）。31橋中26橋完成、高松トンネル掘削工事が進行中。',
            'sumEn': 'Final 25.2 km missing gap of Shin-Tomei Expressway bypassing steep Tomei mountain bottleneck.',
            'coords': [
                [35.3772, 139.1745], [35.3710, 139.1150], [35.3670, 139.0620],
                [35.3645, 139.0050], [35.3510, 138.9650], [35.3352, 138.9438],
            ],
        },
        {
            'id': 'rdc_gaikan_west',
            'ja': 'C3 東京外かく環状道路（大泉JCT〜東名JCT）',
            'zh': 'C3 東京外環道（大泉JCT–東名JCT）',
            'en': 'C3 Tokyo Gaikan Expressway (Oizumi JCT–Tomei JCT)',
            'o': 'NEXCO東日本・中日本 / 国土交通省',
            'sec': '大泉JCT〜青梅街道IC〜中央JCT〜東名JCT',
            'open': '建設中（大深度地下シールド工事）',
            'openJa': '建設中（大深度地下トンネル工事中）',
            'openEn': 'Under construction (deep underground twin-bore tunnels)',
            'km': 16.2,
            'osmMatch': ['東京外かく環状道路', '外環道'],
            'sumZh': '連接關越道、中央道與東名高速的 16.2 公里大深度地下高速隧道，完工後將大幅減輕首都高速環狀線負擔。',
            'sumJa': '関越道・中央道・東名高速を地下40m以深の大断面シールドトンネルで直結する16.2kmの環状高速道路。',
            'sumEn': '16.2 km deep-underground expressway linking Kan-Etsu, Chuo and Tomei Expressways west of central Tokyo.',
            'coords': [
                [35.7582, 139.5968], [35.7240, 139.5895], [35.6915, 139.5842],
                [35.6615, 139.5855], [35.6272, 139.5930],
            ],
        },
        {
            'id': 'rdc_keno_chiba',
            'ja': 'C4 圏央道（多古IC〜松尾横芝IC）',
            'zh': 'C4 圈央道（多古IC–松尾橫芝IC）',
            'en': 'C4 Ken-O Expressway (Tako IC–Matsuo-Yokoshiba IC)',
            'o': 'NEXCO東日本 / 国土交通省',
            'sec': '多古IC〜松尾横芝IC（圏央道最終未開通区間）',
            'open': '2026〜2027年度開通予定',
            'openJa': '建設中（大栄〜多古は2026年11月開通済）',
            'openEn': 'Under construction (Daiei–Tako opened Nov 2026)',
            'km': 9.4,
            'osmMatch': ['首都圏中央連絡自動車道', '圏央道'],
            'sumZh': '大榮JCT–多古IC已於 2026 年 11 月先行通車，剩餘多古IC–松尾橫芝IC（9.4km）完成後圈央道千葉段將全線貫通。',
            'sumJa': '2026年11月開通の大栄JCT〜多古ICに続き、圏央道一周完成へ向けた最終建設区間（9.4km）。',
            'sumEn': 'Final 9.4 km construction segment completing the 300 km Greater Tokyo Ken-O Expressway ring.',
            'coords': [
                [35.7365, 140.4645], [35.7020, 140.4670], [35.6645, 140.4715],
            ],
        },
        {
            'id': 'rdc_shin_meishin',
            'ja': 'E1A 新名神高速道路（大津JCT〜城陽JCT / 八幡京田辺〜高槻）',
            'zh': 'E1A 新名神高速公路（大津JCT–城陽JCT・八幡京田邊–高槻）',
            'en': 'E1A Shin-Meishin Expressway (Otsu–Joyo & Yawata–Takatsuki)',
            'o': 'NEXCO西日本',
            'sec': '大津JCT〜宇治田原IC〜城陽JCT / 八幡京田辺JCT〜高槻JCT',
            'open': '2028年度以降順次開通予定',
            'openJa': '建設中（2028年度以降順次開通予定）',
            'openEn': 'Under construction (phased 2028+)',
            'km': 35.8,
            'osmMatch': ['新名神高速道路'],
            'sumZh': '新名神最後兩段未開通工程（合計 35.8km），完工後將與名神高速形成雙線備援，徹底緩解京滋路段塞車。',
            'sumJa': '大津〜城陽間（25.1km）および八幡京田辺〜高槻間（10.7km）の建設区間。',
            'sumEn': 'Remaining 35.8 km under-construction sections completing the Nagoya–Kobe Shin-Meishin Expressway.',
            'multi': [
                [[34.9600, 135.9950], [34.9180, 135.9150], [34.8680, 135.8450], [34.8485, 135.7855]],
                [[34.8475, 135.7380], [34.8550, 135.6750], [34.8665, 135.6190]],
            ],
        },
        {
            'id': 'rdc_shuto_nihonbashi',
            'ja': '首都高速都心環状線 日本橋区間地下化・新京橋連結路',
            'zh': '首都高速都心環狀線 日本橋區間地下化工程',
            'en': 'Shuto Expressway Nihonbashi Undergrounding & Shin-Kyobashi Link',
            'o': '首都高速道路',
            'sec': '神田橋JCT〜江戸橋JCT（日本橋地下ルート）〜新京橋',
            'open': '2035年地下ルート開通目標',
            'openJa': '2035年地下ルート開通・2040年高架撤去目標',
            'openEn': 'Target 2035 underground opening / 2040 viaduct removal',
            'km': 1.8,
            'osmMatch': ['首都高速八重洲線'],
            'sumZh': '將覆蓋名勝日本橋上空逾 60 年的高架高速改建為地下隧道，重現日本橋天際線並新建京橋地下連結路。',
            'sumJa': '名橋・日本橋の上空を覆う首都高高架を地下トンネル化する大規模更新事業（約1.8km）。',
            'sumEn': '1.8 km landmark undergrounding project replacing the elevated Shuto Expressway viaduct over historic Nihonbashi Bridge.',
            'coords': [
                [35.6895, 139.7640], [35.6860, 139.7720], [35.6838, 139.7785],
                [35.6775, 139.7780],
            ],
        },
        {
            'id': 'rdc_osaka_wangan_west',
            'ja': '大阪湾岸道路西伸部（六甲アイランド北〜駒栄）',
            'zh': '大阪灣岸道路西延段（六甲人工島北–駒榮）',
            'en': 'Osaka Bay Route West Extension (Rokko Island–Komae)',
            'o': '国土交通省 / 阪神高速道路',
            'sec': '六甲アイランド北〜ポートアイランド〜和田岬〜駒栄',
            'open': '建設中（海上長大橋・沈埋トンネル）',
            'openJa': '建設中（神戸港長大橋・海上ルート）',
            'openEn': 'Under construction (Kobe Port bridges & seabed tunnel)',
            'km': 14.5,
            'osmMatch': ['大阪湾岸道路西伸部'],
            'sumZh': '橫跨神戶港航道與港灣人工島的 14.5 公里海上高速，打通阪神高速灣岸線直達明石海峽大橋與山陽道。',
            'sumJa': '六甲アイランドとポートアイランド・駒栄を結ぶ14.5kmの湾岸高速道路建設区間。',
            'sumEn': '14.5 km offshore expressway across Kobe Port linking Hanshin Bay Route directly to Akashi Kaikyo Bridge.',
            'coords': [
                [34.7020, 135.2680], [34.6770, 135.2350], [34.6610, 135.2060],
                [34.6510, 135.1770], [34.6550, 135.1460],
            ],
        },
        {
            'id': 'rdc_higashi_kanto_mito',
            'ja': 'E51 東関東自動車道水戸線（潮来IC〜鉾田IC）',
            'zh': 'E51 東關東自動車道水戶線（潮來IC–鉾田IC）',
            'en': 'E51 Higashi-Kanto Expressway Mito Line (Itako–Hokota)',
            'o': 'NEXCO東日本 / 国土交通省',
            'sec': '潮来IC〜麻生IC〜北浦IC〜鉾田IC',
            'open': '2026〜2027年度開通予定',
            'openJa': '2026〜2027年度開通予定',
            'openEn': 'Expected FY2026–2027',
            'km': 30.9,
            'osmMatch': ['東関東自動車道'],
            'sumZh': '串聯鹿行地域與茨城機場・水戶的 30.9 公里南北高速新線，完工後千葉成田至水戶全線高速直達。',
            'sumJa': '潮来ICから霞ヶ浦・北浦沿いを北上し鉾田ICへ直結する30.9kmの建設区間。',
            'sumEn': '30.9 km expressway extension linking Itako to Hokota, completing the Tokyo–Narita–Mito eastern corridor.',
            'coords': [
                [35.9485, 140.5785], [36.0250, 140.5280], [36.1100, 140.5250],
                [36.1850, 140.5220], [36.2215, 140.5140],
            ],
        },
        {
            'id': 'rdc_chubu_odan_yatsugatake',
            'ja': 'E52 中部横断自動車道（長坂JCT〜八千穂高原IC）',
            'zh': 'E52 中部橫斷自動車道（長坂JCT–八千穗高原IC）',
            'en': 'E52 Chubu-Odan Expressway (Nagasaka–Yachiho-Kogen)',
            'o': '国土交通省',
            'sec': '長坂JCT〜清里〜野辺山〜八千穂高原IC',
            'open': '建設中・事業中（八ヶ岳山麓ルート）',
            'openJa': '事業中・建設中',
            'openEn': 'Under construction / funded corridor',
            'km': 34.0,
            'osmMatch': ['中部横断自動車道'],
            'sumZh': '串聯山梨中央道與長野上信越道的最後山岳段，貫通靜岡太平洋至日本海橫斷動脈。',
            'sumJa': '中央道長坂JCTと八千穂高原ICを結ぶ中部横断道の未開通区間（約34km）。',
            'sumEn': '34 km highland expressway across Yatsugatake foothills connecting Chuo and Joshin-Etsu Expressways.',
            'coords': [
                [35.8180, 138.3740], [35.9150, 138.4450], [36.0100, 138.4750],
                [36.1220, 138.4780],
            ],
        },
        {
            'id': 'rdc_tokai_kanjo_west',
            'ja': 'C3 東海環状自動車道（西回り未開通区間）',
            'zh': 'C3 東海環狀自動車道（西環未開通段）',
            'en': 'C3 Tokai-Kanjo Expressway (Western Construction Gaps)',
            'o': 'NEXCO中日本 / 国土交通省',
            'sec': '養老IC〜北勢IC / 山県IC〜本巣IC',
            'open': '2026〜2027年度順次開通予定',
            'openJa': '建設中（養老〜北勢など順次開通予定）',
            'openEn': 'Under construction (phased FY2026–2027)',
            'km': 28.0,
            'osmMatch': ['東海環状自動車道'],
            'sumZh': '環繞名古屋廣域圈 153 公里外環高速的最終建設區間，連接三重北勢、岐阜西濃與中濃。',
            'sumJa': '中京圏外縁を一周する東海環状自動車道の西回り建設区間（養老トンネル等）。',
            'sumEn': 'Final western construction segments completing the 153 km Greater Nagoya ring expressway.',
            'coords': [
                [35.2910, 136.5650], [35.2350, 136.5350], [35.1740, 136.5190],
            ],
        },
        {
            'id': 'rdc_meigi_road',
            'ja': '名岐道路（一宮JCT〜一宮木曽川IC 高架事業）',
            'zh': '名岐道路（一宮–一宮木曾川 事業中）',
            'en': 'Meigi Expressway (Ichinomiya Elevated Urban Link)',
            'o': '国土交通省 / NEXCO中日本',
            'sec': '名神一宮IC〜東海北陸道一宮木曽川IC',
            'open': '事業中（2025年度新規事業化）',
            'openJa': '事業中（都市計画決定・事業化済）',
            'openEn': 'Funded / Construction prep (authorized FY2025)',
            'km': 10.2,
            'osmMatch': ['名岐道路'],
            'sumZh': '貫通國道 22 號上空的名古屋—岐阜核心高架高速道路，消除一宮JCT長期嚴重壅塞。',
            'sumJa': '国道22号上空に整備される一宮〜一宮木曽川間の自動車専用道路（約10.2km）。',
            'sumEn': '10.2 km elevated expressway over Route 22 relieving chronic Ichinomiya JCT congestion.',
            'coords': [
                [35.2660, 136.8260], [35.3080, 136.8150], [35.3510, 136.7980],
            ],
        },
    ],

    'road_planned': [
        {
            'id': 'rdp_gaikan_south',
            'ja': 'C3 東京外かく環状道路（東名JCT〜湾岸道路 計画区間）',
            'zh': 'C3 東京外環道（東名JCT–灣岸道路 規劃段）',
            'en': 'C3 Tokyo Gaikan South Extension (Tomei JCT–Tokyo Bay)',
            'o': '国土交通省',
            'sec': '東名JCT〜第三京浜〜東京湾岸道路',
            'open': '計画中（概略ルート検討中）',
            'openJa': '計画中（計画段階評価・概略検討中）',
            'openEn': 'Planned (corridor alignment evaluation)',
            'km': 18.0,
            'osmMatch': [],
            'sumZh': '東京外環道南段規劃線，預計從東名JCT向南延伸銜接第三京濱、羽田機場與東京灣岸道路。',
            'sumJa': '東名JCTから南進し第三京浜・湾岸道路へ接続する外環道南側の計画区間。',
            'sumEn': 'Planned southern 18 km leg of Tokyo Gaikan linking Tomei JCT down to Tokyo Bay/Haneda.',
            'coords': [
                [35.6272, 139.5930], [35.5880, 139.6380], [35.5520, 139.6900],
                [35.5280, 139.7480],
            ],
        },
        {
            'id': 'rdp_second_tokyo_bay',
            'ja': '第二東京湾岸道路・東京湾口道路（構想路線）',
            'zh': '第二東京灣岸道路・東京灣口道路（規劃構想）',
            'en': '2nd Tokyo Bay Shore Road & Tokyo Bay Mouth Crossing Plan',
            'o': '国土交通省',
            'sec': '浦安〜船橋〜千葉港 / 横須賀〜富津（構想）',
            'open': '計画・構想路線',
            'openJa': '計画・構想中',
            'openEn': 'Long-term strategic plan',
            'km': 42.0,
            'osmMatch': ['東京湾岸道路'],
            'sumZh': '紓解國道 357 號與東關東道壅塞的千葉新灣岸高速構想，以及連結三浦半島與房總半島的東京灣口跨越構想。',
            'sumJa': '湾岸エリアの慢性渋滞を解消する第二東京湾岸道路と、横須賀〜富津を結ぶ東京湾口道路構想。',
            'sumEn': 'Strategic Chiba waterfront relief corridor and Yokosuka–Futtsu bay-mouth crossing plan.',
            'multi': [
                [[35.6310, 139.8800], [35.6560, 139.9650], [35.6350, 140.0450], [35.5950, 140.0980]],
                [[35.2520, 139.7280], [35.2750, 139.7950], [35.3020, 139.8350]],
            ],
        },
        {
            'id': 'rdp_kii_anchor',
            'ja': 'E42 紀伊半島アンカールート（近畿道紀勢線 計画区間）',
            'zh': 'E42 紀伊半島環狀高速（近畿道紀勢線 規劃段）',
            'en': 'E42 Kii Peninsula Anchor Route (Planned Kisei Expressway Gaps)',
            'o': '国土交通省',
            'sec': '串本〜那智勝浦〜新宮〜紀宝〜熊野〜尾鷲',
            'open': '計画中・段階的事業化推進',
            'openJa': '計画中・一部事業化推進',
            'openEn': 'Planned / phased authorization',
            'km': 78.0,
            'osmMatch': [],
            'sumZh': '環繞紀伊半島南岸的防災命脈高速規劃，串聯和歌山串本、新宮至三重熊野・尾鷲，強化南海海槽地震韌性。',
            'sumJa': '南海トラフ地震対策・紀伊半島一周の命の道として整備計画が進む近畿自動車道紀勢線の未開通計画区間。',
            'sumEn': 'Resilience expressway corridor completing the Kii Peninsula coastal ring (Kushimoto–Shingu–Kumano–Owase).',
            'coords': [
                [33.4760, 135.7800], [33.5800, 135.9150], [33.7250, 135.9910],
                [33.8350, 136.0580], [33.9020, 136.1050], [34.0650, 136.1910],
            ],
        },
        {
            'id': 'rdp_shin_yamanashi',
            'ja': '新山梨環状道路（北部区間 計画中）',
            'zh': '新山梨環狀道路（北部規劃段）',
            'en': 'Shin-Yamanashi Ring Road (Northern Planned Section)',
            'o': '国土交通省 / 山梨県',
            'sec': '甲斐IC〜甲府北部〜桜井JCT',
            'open': '計画中（都市計画・環境調査中）',
            'openJa': '計画中（都市計画手続き推進中）',
            'openEn': 'Planned (urban planning & EIA)',
            'km': 15.0,
            'osmMatch': [],
            'sumZh': '銜接甲府盆地北側完成 43 公里環狀高規格道路，分流中央道與國道 20 號並直結甲府リニア站。',
            'sumJa': '甲府盆地を一周する地域高規格道路の北部計画区間（約15km）。',
            'sumEn': '15 km northern planned section completing the 43 km Kofu Basin regional expressway loop.',
            'coords': [
                [35.6760, 138.4980], [35.6950, 138.5650], [35.6710, 138.6250],
            ],
        },
        {
            'id': 'rdp_izu_jukan',
            'ja': 'E70 伊豆縦貫自動車道（河津〜下田 計画区間）',
            'zh': 'E70 伊豆縱貫自動車道（河津–下田 規劃段）',
            'en': 'E70 Izu-Jukan Expressway (Kawazu–Shimoda Plan)',
            'o': '国土交通省',
            'sec': '天城峠〜河津逆川IC〜下田IC',
            'open': '計画中（一部事業中・河津下田道路）',
            'openJa': '計画中（河津下田道路整備推進）',
            'openEn': 'Planned / phased construction',
            'km': 24.0,
            'osmMatch': ['伊豆縦貫自動車道'],
            'sumZh': '縱貫伊豆半島南北約 60 公里高規格道路之南段，強化沼津至河津・下田觀光與防災運輸。',
            'sumJa': '東名沼津から天城峠・河津を経て下田へ至る伊豆縦貫自動車道の未開通計画区間。',
            'sumEn': '24 km southern planned corridor extending Izu-Jukan Expressway through Amagi Pass to Shimoda.',
            'coords': [
                [34.8880, 138.9260], [34.8120, 138.9480], [34.7490, 138.9720],
                [34.6820, 138.9460],
            ],
        },
        {
            'id': 'rdp_nagoya_mikawa',
            'ja': '名古屋三河道路（西知多〜岡崎・蒲郡 計画路線）',
            'zh': '名古屋三河道路（西知多–岡崎・蒲郡 規劃路線）',
            'en': 'Nagoya-Mikawa Expressway (Planned Corridor)',
            'o': '国土交通省 / 愛知県',
            'sec': '西知多道路〜碧南〜西尾〜蒲郡',
            'open': '計画中（ルート帯検討中）',
            'openJa': '計画中（計画段階評価推進）',
            'openEn': 'Planned (corridor evaluation)',
            'km': 40.0,
            'osmMatch': [],
            'sumZh': '連結中部國際機場、知多半島與西三河・東三河產業帶的沿海高規格道路規劃。',
            'sumJa': '知多半島・中部国際空港と三河地域を直結する高規格道路計画。',
            'sumEn': '40 km planned coastal expressway linking Chubu Centrair Airport/Chita Peninsula with Mikawa.',
            'coords': [
                [34.9600, 136.8550], [34.8820, 136.9950], [34.8550, 137.0950],
                [34.8350, 137.2250],
            ],
        },
        {
            'id': 'rdp_sanin_plan',
            'ja': 'E9 山陰自動車道（未事業化・計画区間）',
            'zh': 'E9 山陰自動車道（未開通規劃段）',
            'en': 'E9 San-in Expressway (Planned Gaps)',
            'o': '国土交通省',
            'sec': '益田〜萩〜長門〜下関 / 京都北部〜兵庫北部',
            'open': '計画中（段階的事業化中）',
            'openJa': '計画中（ミッシングリンク解消推進）',
            'openEn': 'Planned (closing missing links)',
            'km': 95.0,
            'osmMatch': [],
            'sumZh': '串聯日本海側京都・兵庫・鳥取・島根・山口的山陰軸高規格幹線之剩餘規劃缺口。',
            'sumJa': '鳥取・島根・山口の日本海沿岸を結ぶ山陰道の未事業化・計画区間。',
            'sumEn': 'Planned missing links completing the Sea of Japan coastal E9 San-in Expressway.',
            'multi': [
                [[34.6750, 131.8420], [34.5200, 131.6200], [34.4100, 131.4000], [34.3750, 131.1850], [34.1800, 130.9800]],
                [[35.5900, 134.8200], [35.5650, 134.9900], [35.5850, 135.1400]],
            ],
        },
        {
            'id': 'rdp_nakakyushu',
            'ja': 'E77 中九州横断道路（大津〜竹田・計画区間）',
            'zh': 'E77 中九州橫斷道路（大津–竹田 規劃段）',
            'en': 'E77 Naka-Kyushu Odan Expressway (Ozu–Taketa Plan)',
            'o': '国土交通省',
            'sec': '熊本北〜大津〜阿蘇〜竹田',
            'open': '計画中・一部事業中',
            'openJa': '計画中（阿蘇・滝室坂等整備推進）',
            'openEn': 'Planned / partially funded',
            'km': 62.0,
            'osmMatch': ['中九州横断道路'],
            'sumZh': '東西貫通熊本、阿蘇火山外輪山至大分竹田的高規格高速道路，強化九州中部物流與半導體聚落交通。',
            'sumJa': '熊本市・大津（菊陽エリア）から阿蘇を経て大分県竹田・大分市を結ぶ九州横断高規格道路。',
            'sumEn': '62 km trans-Kyushu expressway corridor linking Kumamoto/Kikuyo semiconductor belt, Aso & Oita.',
            'coords': [
                [32.8780, 130.8650], [32.9250, 131.0250], [32.9560, 131.1580],
                [32.9720, 131.3850],
            ],
        },
        {
            'id': 'rdp_higashi_kyushu_south',
            'ja': 'E78 東九州自動車道（日南〜志布志 計画区間）',
            'zh': 'E78 東九州自動車道（日南–志布志 規劃段）',
            'en': 'E78 Higashi-Kyushu Expressway (Nichinan–Shibushi Plan)',
            'o': '国土交通省',
            'sec': '油津IC〜南郷IC〜串間〜志布志IC',
            'open': '計画中（日南志布志道路整備推進）',
            'openJa': '計画中・段階的事業化中',
            'openEn': 'Planned / phased construction',
            'km': 42.0,
            'osmMatch': [],
            'sumZh': '打通東九州自動車道南端最後缺口，串聯宮崎日南海岸與鹿兒島志布志港・大隅半島。',
            'sumJa': '東九州自動車道の南部ミッシングリンク（日南〜串間〜志布志間）の整備計画区間。',
            'sumEn': '42 km planned southern link closing the Higashi-Kyushu Expressway gap between Nichinan and Shibushi.',
            'coords': [
                [31.5920, 131.3920], [31.5250, 131.3450], [31.4640, 131.2280],
                [31.4820, 131.0950],
            ],
        },
        {
            'id': 'rdp_hokkaido_north_south',
            'ja': 'E5 北海道縦貫自動車道（七飯〜大沼 / 士別剣淵〜名寄 計画区間）',
            'zh': 'E5 北海道縱貫自動車道（七飯–大沼 / 士別–名寄 規劃段）',
            'en': 'E5 Hokkaido Expressway Extensions (Nanae–Onuma & Shibetsu–Nayoro)',
            'o': '国土交通省北海道開発局 / NEXCO東日本',
            'sec': '七飯IC〜大沼公園IC / 士別剣淵IC〜多寄IC〜名寄',
            'open': '計画中・段階的整備中',
            'openJa': '計画中・一部建設推進',
            'openEn': 'Planned / phased expansion',
            'km': 34.0,
            'osmMatch': [],
            'sumZh': '延伸道央自動車道向南直抵函館圈、向北推進至名寄・稚內方向，補強北海道縱貫高規格幹線。',
            'sumJa': '函館新道と道央道を結ぶ七飯〜大沼間、および道北延伸となる士別剣淵〜名寄間の整備計画区間。',
            'sumEn': 'Planned northern (Shibetsu–Nayoro) and southern (Nanae–Onuma) extensions of the E5 Hokkaido Expressway.',
            'multi': [
                [[41.8950, 140.6880], [41.9580, 140.6780], [42.0180, 140.6650]],
                [[44.1420, 142.3680], [44.2450, 142.4250], [44.3550, 142.4600]],
            ],
        },
        {
            'id': 'rdp_shikoku_south',
            'ja': 'E55・E56 四国8の字ネットワーク（阿南〜安芸・宿毛〜内海 計画区間）',
            'zh': 'E55・E56 四國8字高速網（阿南–安藝・宿毛–內海 規劃段）',
            'en': 'E55/E56 Shikoku Figure-8 Expressway Plan (Anan–Aki & Sukumo–Uchiumi)',
            'o': '国土交通省',
            'sec': '阿南〜海陽〜奈半利 / 宿毛〜愛南〜津島',
            'open': '計画中（一部事業中・防災命脈路線）',
            'openJa': '計画中（四国8の字ネットワーク）',
            'openEn': 'Planned (Shikoku Figure-8 resilience network)',
            'km': 105.0,
            'osmMatch': [],
            'sumZh': '四國太平洋沿岸阿南安藝自動車道及南予—幡多高規格高速規劃，建構南海海槽地震後替代救援幹線。',
            'sumJa': '徳島南部〜室戸〜高知東部および宇和島〜宿毛を結ぶ四国8の字ネットワークの計画区間。',
            'sumEn': 'Planned coastal links completing the Shikoku Figure-8 resilience expressway network.',
            'multi': [
                [[33.8900, 134.6400], [33.6600, 134.4000], [33.5300, 134.2800], [33.4200, 134.0200]],
                [[32.9400, 132.7250], [32.9680, 132.5650], [33.0400, 132.5150], [33.1200, 132.5350]],
            ],
        },
        {
            'id': 'rdp_okinawa_west',
            'ja': '沖縄西海岸道路（読谷〜恩納・那覇北 計画区間）',
            'zh': '沖繩西海岸道路（讀谷–恩納・那霸北 規劃段）',
            'en': 'Okinawa West Coast Arterial Road (Planned Sections)',
            'o': '内閣府沖縄総合事務局',
            'sec': '浦添北〜宜野湾〜北谷〜読谷',
            'open': '計画中・段階的整備',
            'openJa': '計画中・一部事業推進中',
            'openEn': 'Planned / phased development',
            'km': 22.0,
            'osmMatch': [],
            'sumZh': '沿沖繩本島西海岸興建的臨海高規格動脈，大幅減輕國道 58 號交通負荷並串聯那霸機場與中北部渡假區。',
            'sumJa': '那覇空港から浦添・宜野湾・北谷・読谷へ抜ける沖縄西海岸道路の未開通計画区間。',
            'sumEn': '22 km planned coastal bypass relieving Route 58 congestion between Naha Airport, Chatan and Yomitan.',
            'coords': [
                [26.2750, 127.7160], [26.3060, 127.7420], [26.3520, 127.7520],
                [26.4120, 127.7400],
            ],
        },
    ],
}


def build():
    t0 = time.time()
    print('=== Building Japan Planned & Under-Construction Roads & Railways (4 Categories) ===')

    # 1. Parse OSM relation names for ways
    rail_rel_names = {}
    hw_rel_names = {}
    for r in REGIONS:
        rail_rel_names.update(parse_opl_way_names(os.path.join(OSM_DIR, f'{r}-rail-v23-rels.opl')))
        hw_rel_names.update(parse_opl_way_names(os.path.join(OSM_DIR, f'{r}-hw-rels.opl')))

    # 2. Extract OSM construction / proposed ways grouped by (category, name)
    osm_groups = {
        'rail_construction': collections.defaultdict(list),
        'rail_planned': collections.defaultdict(list),
        'road_construction': collections.defaultdict(list),
        'road_planned': collections.defaultdict(list),
    }
    osm_meta = {}  # (cat, name) -> {'op': Counter, 'reg': Counter, 'sub': Counter, 'open': Counter}
    seen_ids = set()

    # 2a. Railways
    for r in REGIONS:
        fp = os.path.join(OSM_DIR, f'{r}-rail-v23.geojsonseq')
        if not os.path.exists(fp):
            continue
        with open(fp, 'r', encoding='utf-8', errors='replace') as fh:
            for line_s in fh:
                if '"construction"' not in line_s and '"proposed"' not in line_s:
                    continue
                line_s = line_s.lstrip('\x1e').strip()
                if not line_s:
                    continue
                try:
                    feat = json.loads(line_s)
                except Exception:
                    continue
                fid = feat.get('id', '')
                if fid in seen_ids:
                    continue
                geom = feat.get('geometry') or {}
                gtype = geom.get('type')
                if gtype not in ('LineString', 'MultiLineString'):
                    continue
                props = feat.get('properties') or {}
                rw = props.get('railway', '')
                if rw not in ('construction', 'proposed'):
                    continue
                sub = props.get('construction' if rw == 'construction' else 'proposed', '')
                if sub in ('platform', 'razed', 'abandoned', 'disused', 'miniature'):
                    continue
                cat = 'rail_construction' if rw == 'construction' else 'rail_planned'
                rel_nm, rel_op = rail_rel_names.get(fid, ('', ''))
                raw_nm = props.get('name') or props.get('name:ja') or rel_nm or ''
                nm = clean_project_name(raw_nm)
                if any(sk in nm for sk in SKIP_RAIL_SUBSTRS):
                    continue
                op = (props.get('operator') or rel_op or '').split(';')[0].strip()
                if not nm:
                    zh_r, ja_r, _en_r = REGION_LABELS[r]
                    nm = f'{ja_r} 鉄道建設区間' if cat == 'rail_construction' else f'{ja_r} 鉄道計画区間'
                seen_ids.add(fid)
                seqs = [geom['coordinates']] if gtype == 'LineString' else geom['coordinates']
                for seq in seqs:
                    if len(seq) >= 2:
                        osm_groups[cat][nm].append([[pt[1], pt[0]] for pt in seq])
                m = osm_meta.setdefault((cat, nm), {
                    'op': collections.Counter(), 'reg': collections.Counter(),
                    'sub': collections.Counter(), 'open': collections.Counter(),
                })
                if op:
                    m['op'][op] += 1
                m['reg'][r] += 1
                if sub:
                    m['sub'][sub] += 1
                od = props.get('opening_date') or props.get('start_date') or ''
                if od:
                    m['open'][od] += 1

    # 2b. Roads / Expressways
    for r in REGIONS:
        fp = os.path.join(OSM_DIR, f'{r}-hw.geojsonseq')
        if not os.path.exists(fp):
            continue
        with open(fp, 'r', encoding='utf-8', errors='replace') as fh:
            for line_s in fh:
                if '"construction"' not in line_s and '"proposed"' not in line_s:
                    continue
                line_s = line_s.lstrip('\x1e').strip()
                if not line_s:
                    continue
                try:
                    feat = json.loads(line_s)
                except Exception:
                    continue
                fid = feat.get('id', '')
                if fid in seen_ids:
                    continue
                geom = feat.get('geometry') or {}
                gtype = geom.get('type')
                if gtype not in ('LineString', 'MultiLineString'):
                    continue
                props = feat.get('properties') or {}
                hw = props.get('highway', '')
                if hw not in ('construction', 'proposed'):
                    continue
                sub = props.get('construction' if hw == 'construction' else 'proposed', '')
                if sub in SKIP_HW_SUBTYPES:
                    continue
                cat = 'road_construction' if hw == 'construction' else 'road_planned'
                rel_nm, rel_op = hw_rel_names.get(fid, ('', ''))
                raw_nm = props.get('name') or props.get('name:ja') or rel_nm or props.get('ref') or ''
                nm = clean_project_name(raw_nm)
                # Drop pure numeric-only unnamed ref stubs unless major motorway/trunk
                if nm and nm.isdigit():
                    if sub in ('motorway', 'trunk', 'primary'):
                        nm = f'国道{nm}号（建設・バイパス）' if cat == 'road_construction' else f'国道{nm}号（計画）'
                    else:
                        nm = ''
                op = (props.get('operator') or rel_op or '').split(';')[0].strip()
                if not nm:
                    # Keep unnamed motorway / trunk construction & proposed grouped by region
                    if sub not in ('motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'secondary', ''):
                        continue
                    _zh_r, ja_r, _en_r = REGION_LABELS[r]
                    nm = f'{ja_r} 高速・幹線道路建設区間' if cat == 'road_construction' else f'{ja_r} 幹線道路計画区間'
                seen_ids.add(fid)
                seqs = [geom['coordinates']] if gtype == 'LineString' else geom['coordinates']
                for seq in seqs:
                    if len(seq) >= 2:
                        osm_groups[cat][nm].append([[pt[1], pt[0]] for pt in seq])
                m = osm_meta.setdefault((cat, nm), {
                    'op': collections.Counter(), 'reg': collections.Counter(),
                    'sub': collections.Counter(), 'open': collections.Counter(),
                })
                if op:
                    m['op'][op] += 1
                m['reg'][r] += 1
                if sub:
                    m['sub'][sub] += 1
                od = props.get('opening_date') or props.get('start_date') or ''
                if od:
                    m['open'][od] += 1

    # 3. Assemble final 4-category output: Curated flagship projects first (augmented with OSM geometry),
    #    then all remaining OSM projects nationwide!
    out = {
        'meta': {
            'source': 'OpenStreetMap Japan + MLIT / JR / NEXCO (2026)',
            'counts': {},
            'kmTotals': {},
        },
        'rail_construction': [],
        'rail_planned': [],
        'road_construction': [],
        'road_planned': [],
    }

    for cat in ('rail_construction', 'rail_planned', 'road_construction', 'road_planned'):
        consumed_osm = set()
        items = []

        # 3a. Curated national flagship projects
        for proj in CURATED_PROJECTS[cat]:
            osm_segs = []
            for mkw in proj.get('osmMatch', []):
                for oname, osegs in osm_groups[cat].items():
                    if mkw in oname:
                        osm_segs.extend(osegs)
                        consumed_osm.add(oname)
            cur_chains = proj.get('multi') or ([proj['coords']] if proj.get('coords') else [])
            # Use authentic OSM curves when they cover >= 40% of the corridor; also include full
            # planned/construction alignment so there are zero missing gaps between tunnel portals!
            all_chains = []
            osm_km = 0.0
            if osm_segs:
                stitched_osm = [rdp(c, 0.00008) for c in fast_stitch(osm_segs, prec=5) if len(c) >= 2]
                stitched_osm = [c for c in stitched_osm if len(c) >= 2 and chain_km(c) >= 0.15]
                osm_km = chains_route_km(stitched_osm)
                all_chains.extend(stitched_osm)
            # Always keep curated corridor alignment if OSM covers < 75% of official project km
            if osm_km < proj['km'] * 0.75:
                all_chains.extend(cur_chains)
            if not all_chains:
                continue
            enc = [encode_polyline(c, 1e5) for c in all_chains if len(c) >= 2]
            la0 = min(p[0] for c in all_chains for p in c)
            la1 = max(p[0] for c in all_chains for p in c)
            lo0 = min(p[1] for c in all_chains for p in c)
            lo1 = max(p[1] for c in all_chains for p in c)
            items.append({
                'id': proj['id'],
                'n': proj['ja'],
                'zh': proj['zh'],
                'ja': proj['ja'],
                'en': proj['en'],
                'o': proj['o'],
                'sec': proj['sec'],
                'open': proj['open'],
                'openJa': proj['openJa'],
                'openEn': proj['openEn'],
                'km': round(proj['km'], 1),
                'major': True,
                'src': 'osm+mlit' if osm_segs else 'mlit',
                'sumZh': proj['sumZh'],
                'sumJa': proj['sumJa'],
                'sumEn': proj['sumEn'],
                'bb': [round(la0, 4), round(lo0, 4), round(la1, 4), round(lo1, 4)],
                'p': enc,
            })

        # 3b. All remaining OSM construction/proposed projects nationwide
        prefix = {'rail_construction': 'rc_osm', 'rail_planned': 'rp_osm', 'road_construction': 'rdc_osm', 'road_planned': 'rdp_osm'}[cat]
        osm_idx = 0
        for oname, osegs in sorted(osm_groups[cat].items(), key=lambda x: -len(x[1])):
            if oname in consumed_osm:
                continue
            stitched = [rdp(c, 0.00008) for c in fast_stitch(osegs, prec=5) if len(c) >= 2]
            stitched = [c for c in stitched if len(c) >= 2 and chain_km(c) >= 0.12]
            if not stitched:
                continue
            km_val = chains_route_km(stitched)
            # Filter tiny fragments (< 0.25 km for rail, < 0.35 km for road)
            min_km = 0.25 if cat.startswith('rail') else 0.35
            if km_val < min_km:
                continue
            m = osm_meta.get((cat, oname), {})
            dom_op = m['op'].most_common(1)[0][0] if m.get('op') else ''
            dom_reg = m['reg'].most_common(1)[0][0] if m.get('reg') else 'kanto'
            dom_open = m['open'].most_common(1)[0][0] if m.get('open') else ''
            zh_r, ja_r, en_r = REGION_LABELS.get(dom_reg, ('日本', '日本', 'Japan'))
            if not dom_op:
                if cat.startswith('rail'):
                    dom_op = '鉄道事業者 (OSM)'
                else:
                    dom_op = '国土交通省 / NEXCO / 自治体'

            is_con = cat.endswith('construction')
            is_rail = cat.startswith('rail')
            default_open_zh = dom_open if dom_open else ('興建中（工期進行中）' if is_con else '規劃中（計畫檢討中）')
            default_open_ja = dom_open if dom_open else ('建設中' if is_con else '計画中')
            default_open_en = dom_open if dom_open else ('Under construction' if is_con else 'Planned')

            enc = [encode_polyline(c, 1e5) for c in stitched]
            la0 = min(p[0] for c in stitched for p in c)
            la1 = max(p[0] for c in stitched for p in c)
            lo0 = min(p[1] for c in stitched for p in c)
            lo1 = max(p[1] for c in stitched for p in c)
            osm_idx += 1
            items.append({
                'id': f'{prefix}_{osm_idx:03d}',
                'n': oname,
                'zh': oname,
                'ja': oname,
                'en': f'{oname} ({en_r})',
                'o': dom_op,
                'sec': f'{ja_r}エリア',
                'open': default_open_zh,
                'openJa': default_open_ja,
                'openEn': default_open_en,
                'km': round(km_val, 1),
                'major': km_val >= (5.0 if not is_rail else 3.0),
                'src': 'osm',
                'sumZh': f'{zh_r}地區{"興建中" if is_con else "規劃中"}{"鐵路" if is_rail else "道路"}工程（OpenStreetMap 實測線位，約 {km_val:.1f} km）。',
                'sumJa': f'{ja_r}エリアの{"建設中" if is_con else "計画中"}{"鉄道" if is_rail else "道路"}区間（OSM実測、約{km_val:.1f}km）。',
                'sumEn': f'{"Under-construction" if is_con else "Planned"} {"railway" if is_rail else "road"} project in {en_r} (~{km_val:.1f} km, OSM geometry).',
                'bb': [round(la0, 4), round(lo0, 4), round(la1, 4), round(lo1, 4)],
                'p': enc,
            })

        out[cat] = items
        out['meta']['counts'][cat] = len(items)
        out['meta']['kmTotals'][cat] = round(sum(x['km'] for x in items), 1)
        print(f'  [{cat:18s}] {len(items):3d} projects, {out["meta"]["kmTotals"][cat]:7.1f} km total')

    raw = json.dumps(out, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    with open(OUT_FILE, 'wb') as f:
        f.write(raw)
    gz = len(gzip.compress(raw, 9))
    print(f'Wrote {OUT_FILE}: {len(raw)/1024:.1f} KB (gzip {gz/1024:.1f} KB) in {time.time() - t0:.1f}s')


if __name__ == '__main__':
    build()
